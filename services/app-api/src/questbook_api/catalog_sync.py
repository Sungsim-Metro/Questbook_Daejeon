# 한국 날짜 기준으로 하루 한 번 공용 관광지·퀘스트 카탈로그를 갱신하는 독립 실행기다.
from __future__ import annotations

import argparse
from collections.abc import Callable, Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
import json
import os
import signal
from threading import Event
from typing import Any

from questbook_api.application.quest_generation import build_catalog_quest
from questbook_api.domain.onnuri import load_onnuri_directory
from questbook_api.domain.ontong import load_ontong_directory, parse_road_address
from questbook_api.domain.shop_awards import (
    AwardEntry, AwardShop, address_text, link_places, link_spots, load_bundled_entries, load_bundled_spots, locate,
    merge_entries, split_awards,
)
from questbook_api.domain.shop_license import judge_shop
from questbook_api.infrastructure.repository import QuestbookRepository
from questbook_api.integrations.naver_maps.geocode import GeocodeClient, GeocodeError
from questbook_api.integrations.onnuri.client import fetch_onnuri_directory
from questbook_api.integrations.ontong.client import OntongApiError, fetch_ontong_directory
from questbook_api.integrations.shop_awards.client import AWARD_DATASETS, fetch_award_entries
from questbook_api.integrations.shop_license.client import ShopLicenseClient, ShopLicenseError, TooManyLicenses
from questbook_api.integrations.tourapi.catalog import fetch_catalog
from questbook_api.integrations.tourapi.client import TourApiClient, normalize_match_text
from questbook_api.integrations.tourapi.photos import PlacePhotoClient
from questbook_api.integrations.translation.client import TranslationClient
from questbook_api.settings import AppSettings


# 변수 의미: 외부 타임존 데이터 설치 없이 한국 날짜를 계산하는 UTC+9 시간대다.
KOREA_TIMEZONE = timezone(timedelta(hours=9))
# 변수 의미: 원천 응답이나 예외 원문 대신 기록할 수 있는 고정된 상태값이다.
SAFE_SOURCE_STATUSES = frozenset({
    "live", "cancelled", "error:not_configured", "error:invalid_page_limit",
    "error:upstream_result", "error:upstream_error", "incomplete:changed_total",
    "incomplete:wrong_page", "incomplete:row_count", "incomplete:invalid_item",
    "incomplete:duplicate_id", "incomplete:page_limit",
})
# 변수 의미: 한 번의 일일 실행에서 관광사진 정보를 조회할 최대 장소 수다. 개발계정 일일 한도를 아낀다.
MAX_GALLERY_LOOKUPS_PER_RUN = 100
# 변수 의미: 사진이 없던 장소를 다시 찾아보기까지 기다리는 기간이다. 관광공사 사진은 계속 늘어난다.
IMAGE_RETRY_INTERVAL = timedelta(days=7)

# 변수 의미: 한 번의 일일 실행에서 언어별로 기계번역할 최대 장소명 수다. 무료 번역 한도를 아낀다.
MAX_MACHINE_NAMES_PER_RUN = 500
# 변수 의미: 좌표를 못 찾은 주소를 다시 물어보기까지 기다리는 날수다.
GEOCODE_RETRY_DAYS = 30
# 변수 의미: 좌표 요청이 이만큼 잇달아 실패하면 한도나 장애로 보고 그날은 그만둔다.
MAX_GEOCODE_FAILURES = 3
# 변수 의미: 영업 상태를 확인할 세부 종류다. 관광공사 음식점(39)은 종류를 몰라도 확인한다.
FOOD_PLACE_KINDS = frozenset({"food", "cafe", "bread"})
# 변수 의미: 영업 허가를 함께 찾을 연결 수와, 그만두기까지 잇달아 실패해도 되는 횟수다.
LICENSE_WORKERS = 6
MAX_LICENSE_FAILURES = 12

# 변수 의미: 영문 외에 장소명을 미리 확보하는 언어다.
LOCALIZED_NAME_LANGUAGES = ("jpn", "chs")


class CatalogDatabaseUnavailable(RuntimeError):
    """
    입력: 인증값을 포함하지 않는 고정 오류 설명.
    출력: 일일 프로세스 종료가 필요한 DB 연결 오류.
    역할: 재사용 불가능한 연결을 일반적인 일일 실행 실패와 구별한다.
    호출 예시: raise CatalogDatabaseUnavailable("Catalog database connection unavailable")
    """


def _raise_if_database_unavailable(repository: QuestbookRepository) -> None:
    """
    입력: 카탈로그 작업 전용 저장소.
    출력: 없음. 연결이 닫히거나 손상된 경우 안전한 예외를 발생시킨다.
    역할: 죽은 연결을 보유한 일일 루프를 종료해 프로세스 재시작으로 복구한다.
    호출 예시: _raise_if_database_unavailable(repository)
    """
    if repository._connection.closed or repository._connection.broken:
        raise CatalogDatabaseUnavailable(
            "Catalog database connection unavailable",
        ) from None


def sync_place_name_translations(
    repository: QuestbookRepository,
    client: TourApiClient,
    translation_client: TranslationClient | None,
    places: list,
) -> None:
    """
    입력: 저장소, TourAPI 클라이언트, 번역 클라이언트(없을 수 있음), 이번 관측의 전체 장소.
    출력: 없음. place_name_translations 캐시를 갱신한다.
    역할: 퀘스트 제목/설명은 영문 템플릿 + 장소명 조합으로 요청 시점에 재조립하므로(
          quest_generation.build_localized_quest_text), 매일 배치에서 장소명만 1회 영문화해
          캐싱해 두면 매 사용자 요청마다 재번역할 필요가 없다. TourAPI EngService2에 이미
          영문명이 있으면 그걸 우선 쓰고(무료, 호출량 제한 없음), 없을 때만 Google Translate를
          아주 조금만 호출한다(무료 할당량을 아끼기 위함).
    호출 예시: sync_place_name_translations(repository, client, translation_client, places)
    """
    # 변수 의미: 국문명이 바뀌지 않은 이미 번역된 장소는 다시 번역하지 않기 위한 기존 캐시다.
    existing = repository.get_place_name_translations([place.content_id for place in places])
    # 변수 의미: 새로 번역해야 하는 장소(신규 또는 국문명이 바뀐 장소)다.
    stale_places = [
        place for place in places
        if existing.get(place.content_id, {}).get("nameKor") != place.title
    ]
    # 변수 의미: 이번에 새로 확정한 (contentId, 국문명, 영문명, 출처) 행이다.
    translated_rows: list[tuple[str, str, str, str]] = []
    for place in stale_places:
        english_name = None
        try:
            english_name = client.find_english_place_name(place.title, place.latitude, place.longitude)
        except Exception:
            english_name = None
        if english_name:
            translated_rows.append((place.content_id, place.title, english_name, "tourapi"))
            continue
        if translation_client is None or not translation_client.is_configured():
            continue
        machine_translated = translation_client.translate_text(place.title, "eng")
        if machine_translated:
            translated_rows.append((place.content_id, place.title, machine_translated, "machine"))
    if translated_rows:
        repository.upsert_place_name_translations(translated_rows)


def sync_place_name_localizations(
    repository: QuestbookRepository,
    client: TourApiClient,
    translation_client: TranslationClient | None,
    places: list,
    max_machine_names: int = MAX_MACHINE_NAMES_PER_RUN,
) -> None:
    """
    입력: 저장소, TourAPI 클라이언트, 번역 클라이언트(없을 수 있음), 전체 장소, 언어별 최대 기계번역 수.
    출력: 없음. place_name_localizations 캐시를 갱신한다.
    역할: 일문·중문 서비스의 대전 목록을 한 번에 읽어 국문명으로 짝을 맞추고, 짝이 없는 이름만
          기계번역한다. 한도를 넘은 장소는 다음 날로 넘기며 그동안 화면은 영문명을 쓴다.
    호출 예시: sync_place_name_localizations(repository, client, translation_client, places)
    """
    for language in LOCALIZED_NAME_LANGUAGES:
        existing = repository.get_place_name_localizations([place.content_id for place in places], language)
        # 변수 의미: 신규이거나 국문명이 바뀌어 이름을 새로 확보할 장소다.
        stale_places = [
            place for place in places
            if existing.get(place.content_id, {}).get("nameKor") != place.title
        ]
        if not stale_places:
            continue
        # 변수 의미: 해당 언어 서비스가 제공하는 국문명별 공식 이름이다.
        official_names = client.fetch_localized_place_names(language)
        # 변수 의미: 이번에 확정한 (contentId, 국문명, 해당 언어 이름, 출처) 행이다.
        rows: list[tuple[str, str, str, str]] = []
        machine_count = 0
        for place in stale_places:
            official_name = official_names.get(normalize_match_text(place.title))
            if official_name:
                rows.append((place.content_id, place.title, official_name, "tourapi"))
                continue
            if translation_client is None or machine_count >= max_machine_names:
                continue
            machine_count += 1
            machine_name = translation_client.translate_text(place.title, language)
            if machine_name:
                rows.append((place.content_id, place.title, machine_name, "machine"))
        repository.upsert_place_name_localizations(language, rows)


def sync_place_images(
    repository: QuestbookRepository,
    photo_client: PlacePhotoClient,
    places: list,
    max_lookups: int = MAX_GALLERY_LOOKUPS_PER_RUN,
) -> None:
    """
    입력: 저장소, 장소 사진 클라이언트, 이번 관측의 전체 장소, 이번 실행의 최대 조회 수.
    출력: 없음. place_images 캐시를 갱신한다.
    역할: 대부분의 장소는 목록 응답의 대표 사진(firstimage)을 그대로 쓰므로 호출이 필요 없다.
          대표 사진이 없는 장소만 관광사진과 음식점 메뉴 사진에서 찾아 캐싱한다.
          찾아봤지만 없던 장소는 IMAGE_RETRY_INTERVAL이 지나면 다시 찾는다.
          일일 호출 한도를 아끼려고 실행마다 max_lookups개까지만 찾고 나머지는 다음 날로 넘긴다.
          호출 자체가 실패한 장소는 캐싱하지 않아 다음 실행에서 다시 시도한다.
    호출 예시: sync_place_images(repository, PlacePhotoClient(service_key), places)
    """
    # 변수 의미: 대표 사진이 없어 관광사진으로 보충해야 하는 장소다.
    missing_places = [place for place in places if not place.image_url]
    if not missing_places:
        return
    # 변수 의미: 이미 찾았거나 최근에 찾아본 장소는 다시 찾지 않기 위한 기존 캐시다.
    existing = repository.get_place_images(
        [place.content_id for place in missing_places],
        empty_since=datetime.now(timezone.utc) - IMAGE_RETRY_INTERVAL,
    )
    # 변수 의미: 이번에 새로 찾은 (contentId, 사진 URL 또는 빈 문자열) 행이다.
    found_rows: list[tuple[str, str]] = []
    for place in [place for place in missing_places if place.content_id not in existing][:max_lookups]:
        image_url = photo_client.find_cover(place.content_id, place.title, place.content_type_id)
        if image_url is not None:
            found_rows.append((place.content_id, image_url))
    repository.upsert_place_images(found_rows)


def sync_ontong_places(
    repository: QuestbookRepository, places: list, service_key: str = "", stop_event: Event | None = None,
) -> set[str]:
    """
    입력: 저장소와 이번 관측의 전체 장소, 공공데이터포털 서비스 키, 종료 이벤트.
    출력: 온통대전 가맹점으로 확인된 contentId 집합.
    역할: 공개 API로 받은 대전시 가맹점 목록과 이름·주소를 대조해 결과를 저장한다.
          API가 실패하면 앱에 넣어 둔 파일을 쓰고, 파일도 없으면 지난 결과를 그대로 둔다.
          키와 파일이 모두 없으면 표시를 모두 지운다.
    호출 예시: ontong_ids = sync_ontong_places(repository, places, service_key)
    """
    try:
        directory = fetch_ontong_directory(service_key, stop_event) or load_ontong_directory()
    except OntongApiError as error:
        # 요청 주소에는 키가 있으므로 고정된 문구만 남긴다.
        print(json.dumps({"status": "warning:ontong_api", "reason": str(error)}), flush=True)
        directory = load_ontong_directory()
        if directory is None:
            return set(repository.get_ontong_places([place.content_id for place in places]))
    rows = [] if directory is None else [
        (place.content_id, merchant) for place in places
        if (merchant := directory.find_merchant(place)) is not None
    ]
    repository.replace_ontong_places(rows, directory.as_of if directory is not None else "")
    return {content_id for content_id, _merchant in rows}


def sync_onnuri_places(
    repository: QuestbookRepository, places: list, service_key: str = "", stop_event: Event | None = None,
) -> set[str]:
    """
    입력: 저장소와 이번 관측의 전체 장소, 공공데이터포털 서비스 키, 종료 이벤트.
    출력: 온누리상품권을 쓸 수 있는 contentId 집합.
    역할: 전국 가맹점 목록에서 대전 가게와 시장을 찾아 저장한다. 키가 없거나 API가 실패하면
          앱에 넣어 둔 파일을 쓴다. 파일이 없거나 지난 결과보다 오래됐으면 지난 결과를 그대로 둔다.
    호출 예시: onnuri_ids = sync_onnuri_places(repository, places, service_key)
    """
    try:
        directory = fetch_onnuri_directory(service_key, stop_event)
    except OntongApiError as error:
        # 요청 주소에는 키가 있으므로 고정된 문구만 남긴다.
        print(json.dumps({"status": "warning:onnuri_api", "reason": str(error)}), flush=True)
        directory = None
    if directory is None:
        directory = load_onnuri_directory()
        # 변수 의미: 지난 수집에서 저장한 대조 결과다.
        stored = repository.get_onnuri_places([place.content_id for place in places])
        if directory is None or any(item["asOf"] > directory.as_of for item in stored.values()):
            return set(stored)
    rows = [(place.content_id, match) for place in places if (match := directory.find(place)) is not None]
    repository.replace_onnuri_places(rows, directory.as_of)
    return {content_id for content_id, _match in rows}


def find_award_coordinates(
    repository: QuestbookRepository, geocoder: GeocodeClient | None, entries: list[AwardEntry],
    stop_event: Event | None = None,
) -> list[AwardEntry]:
    """
    입력: 저장소, 좌표 클라이언트(없을 수 있음), 좌표를 채울 가게, 종료 이벤트.
    출력: 좌표를 채운 가게 목록. 끝내 못 찾은 곳은 좌표가 None이다.
    역할: 한 번 찾은 주소는 저장해 두고 새 주소만 묻는다. 첫날에만 수백 번 부른다.
    호출 예시: entries = find_award_coordinates(repository, geocoder, entries)
    """
    addresses = list(dict.fromkeys(address_text(entry.address) for entry in entries if entry.latitude is None))
    known = repository.get_award_coordinates(addresses, GEOCODE_RETRY_DAYS)
    failures = 0
    if geocoder is not None and geocoder.is_configured():
        for address in addresses:
            if address in known:
                continue
            if failures >= MAX_GEOCODE_FAILURES or (stop_event is not None and stop_event.is_set()):
                break
            try:
                known[address] = geocoder.find(address)
            except GeocodeError:
                failures += 1
                continue
            failures = 0
            repository.save_award_coordinates(address, known[address])
    if failures:
        print(json.dumps({"status": "warning:award_geocode"}), flush=True)
    return [entry if entry.latitude is not None else locate(entry, known) for entry in entries]


def sync_award_shops(
    repository: QuestbookRepository, places: list, service_key: str = "", geocoder: GeocodeClient | None = None,
    stop_event: Event | None = None,
) -> list[AwardShop]:
    """
    입력: 저장소, 이번 관측의 전체 장소, 공공데이터포털 서비스 키, 좌표 클라이언트, 종료 이벤트.
    출력: 저장한 추천·인증 가게와 관광지.
    역할: 앱에 넣어 둔 책자 자료와 API로 받은 백년가게, 착한가격업소를 묶어 저장한다.
          API가 실패하거나 키가 없으면 그 인증만 지난 결과를 그대로 쓴다.
    호출 예시: shops = sync_award_shops(repository, places, service_key, geocoder)
    """
    stored = repository.list_award_shops()
    entries = list(load_bundled_entries())
    for award in AWARD_DATASETS:
        try:
            fetched = fetch_award_entries(award, service_key, stop_event)
        except OntongApiError as error:
            # 요청 주소에는 키가 있으므로 고정된 문구만 남긴다.
            print(json.dumps({"status": f"warning:{award}_api", "reason": str(error)}), flush=True)
            fetched = None
        entries.extend(split_awards(stored, award) if fetched is None
                       else find_award_coordinates(repository, geocoder, fetched, stop_event))
    shops = merge_entries(entries)
    link_places(shops, places)
    spots = load_bundled_spots()
    link_spots(spots, places)
    shops.extend(spots)
    repository.replace_award_shops(shops)
    return shops


def sync_shop_statuses(
    repository: QuestbookRepository, places: list, client: ShopLicenseClient, today: date, stop_event: Event | None = None,
) -> int:
    """
    입력: 저장소, 관광공사 장소와 추천·인증 가게, 영업 허가 클라이언트, 오늘 날짜, 종료 이벤트.
    출력: 이번에 확인한 가게 수.
    역할: 먹을 곳마다 그 주소의 영업 허가를 확인하고, 영업 중인 허가가 없을 때만 이름으로 옮긴 곳을 찾는다.
          활용신청을 하지 않았거나 서비스가 멈춰 계속 실패하면 그만두고 지난 결과를 남긴다.
    호출 예시: checked = sync_shop_statuses(repository, places, ShopLicenseClient(key), date.today())
    """
    shops = [
        place for place in places
        if (place.content_type_id == "39" or place.place_kind in FOOD_PLACE_KINDS) and parse_road_address(place.address)
    ]
    if not shops or not client.is_configured():
        return 0
    failures = 0

    def check(place) -> tuple[bool, dict | None]:
        nonlocal failures
        if failures >= MAX_LICENSE_FAILURES or (stop_event is not None and stop_event.is_set()):
            return False, None
        try:
            address = address_text(place.address)
            licenses = client.find_at(address)
            status = judge_shop(place.title, address, licenses, today)
            if status is None or status["code"] == "closed":
                status = judge_shop(place.title, address, [*licenses, *client.find_named(place.title)], today)
        except TooManyLicenses:
            return False, None
        except ShopLicenseError:
            failures += 1
            return False, None
        failures = 0
        return True, None if status is None else {**status, "asOf": today.isoformat()}

    with ThreadPoolExecutor(LICENSE_WORKERS) as executor:
        results = list(executor.map(check, shops))
    found = {shop.content_id: status for shop, (is_checked, status) in zip(shops, results) if is_checked}
    if len(found) < len(shops):
        print(json.dumps({"status": "warning:shop_license_api", "missed": len(shops) - len(found)}), flush=True)
    repository.save_shop_statuses(found)
    return len(found)


def run_catalog_sync(
    repository: QuestbookRepository,
    client: TourApiClient,
    *,
    now: datetime | None = None,
    missing_grace_days: int = 7,
    force: bool = False,
    stop_event: Event | None = None,
    translation_client: TranslationClient | None = None,
    ontong_service_key: str = "",
    geocoder: GeocodeClient | None = None,
) -> dict[str, Any]:
    """
    입력: 별도 연결의 저장소와 클라이언트, 관측 시각·누락 유예일·수동 강제·종료 이벤트.
    출력: 한국 실행 날짜와 안전한 상태·집계. 손상된 DB 연결이면 안전한 예외.
    역할: 잠금과 영구 실행 기록을 확보한 뒤 완결된 원천만 원자적으로 동기화한다.
    호출 예시: result = run_catalog_sync(repository, client, missing_grace_days=7)
    """
    # 변수 의미: 이번 수집의 기준 UTC 시각이다.
    observed_at = now or datetime.now(timezone.utc)
    if observed_at.tzinfo is None:
        observed_at = observed_at.replace(tzinfo=timezone.utc)
    # 변수 의미: 사용자와 운영자가 이해하는 한국 기준 실행 날짜다.
    run_date = observed_at.astimezone(KOREA_TIMEZONE).date()
    # 변수 의미: 저장 가능한 고정 상태와 집계만 포함하는 실행 결과다.
    result: dict[str, Any] = {
        "runDate": run_date.isoformat(), "status": "error:sync_failed", "stats": {},
    }
    if (
        isinstance(missing_grace_days, bool)
        or not isinstance(missing_grace_days, int)
        or missing_grace_days < 1
    ):
        result["status"] = "error:invalid_grace_days"
        return result
    try:
        with repository.catalog_sync_lock() as acquired:
            if not acquired:
                result["status"] = "skipped:locked"
                return result
            if not repository.claim_catalog_run(run_date, force=force):
                result["status"] = "skipped:already_attempted"
                return result
            try:
                # 변수 의미: 완결성 검사를 통과한 전체 장소와 원천 상태다.
                places, source_status = fetch_catalog(client, stop_event=stop_event)
                result["status"] = (
                    source_status if source_status in SAFE_SOURCE_STATUSES
                    else "error:incomplete_scan"
                )
                if stop_event is not None and stop_event.is_set():
                    result["status"] = "cancelled"
                if result["status"] == "live":
                    # 변수 의미: 국문명이 바뀌었거나 신규인 장소만 영문명을 새로 확보해 캐싱한다.
                    sync_place_name_translations(repository, client, translation_client, places)
                    # 일문·중문 이름과 사진 보충은 부가 기능이라 실패해도 카탈로그 동기화 자체를 막지 않는다.
                    try:
                        sync_place_name_localizations(repository, client, translation_client, places)
                    except Exception:
                        _raise_if_database_unavailable(repository)
                    try:
                        sync_place_images(repository, PlacePhotoClient(client.service_key), places)
                    except Exception:
                        _raise_if_database_unavailable(repository)
                    # 변수 의미: 대전관광공사와 대전시가 추천하거나 정부·지자체가 인증한 가게와 관광지다. 실패하면 지난 목록이 그대로 남는다.
                    award_shops: list[AwardShop] = []
                    try:
                        award_shops = sync_award_shops(repository, places, ontong_service_key, geocoder, stop_event)
                    except Exception:
                        _raise_if_database_unavailable(repository)
                    # 변수 의미: 상품권을 쓸 수 있는지 확인할 장소다. 관광공사에 없는 추천·인증 가게도 함께 본다.
                    payable_places = [*places, *(shop.to_candidate() for shop in award_shops if not shop.place_content_id)]
                    try:
                        sync_shop_statuses(
                            repository, payable_places, ShopLicenseClient(ontong_service_key),
                            run_date, stop_event,
                        )
                    except Exception:
                        _raise_if_database_unavailable(repository)
                    # 변수 의미: 온통대전 가맹점 퀘스트로 바꿔 만들 장소 ID다. 실패하면 일반 퀘스트를 만든다.
                    ontong_ids: set[str] = set()
                    try:
                        ontong_ids = sync_ontong_places(repository, payable_places, ontong_service_key, stop_event)
                    except Exception:
                        _raise_if_database_unavailable(repository)
                    # 변수 의미: 온누리상품권 사용처 퀘스트로 바꿔 만들 장소 ID다.
                    onnuri_ids: set[str] = set()
                    try:
                        onnuri_ids = sync_onnuri_places(repository, payable_places, ontong_service_key, stop_event)
                    except Exception:
                        _raise_if_database_unavailable(repository)
                    # 변수 의미: 사용자를 지정하지 않는 공용 재사용 퀘스트 정의 목록이다.
                    quest_definitions: list[dict[str, Any]] = []
                    # 변수 의미: 지원되는 테마인지 확인하며 생성할 현재 관광지다.
                    for place in places:
                        # 변수 의미: 지원되지 않는 카테고리이면 None인 공용 퀘스트다.
                        definition = build_catalog_quest(
                            place, place.content_id in ontong_ids, place.content_id in onnuri_ids,
                        )
                        if definition is not None:
                            quest_definitions.append(definition)
                    result["stats"] = repository.sync_catalog(
                        places, quest_definitions, observed_at=observed_at,
                        missing_grace_days=missing_grace_days,
                    )
                    result["stats"]["ontong_places"] = len(ontong_ids)
                    result["stats"]["onnuri_places"] = len(onnuri_ids)
                    result["stats"]["award_shops"] = len(award_shops)
            except Exception:
                _raise_if_database_unavailable(repository)
                # DB와 외부 예외에는 인증 정보가 들어갈 수 있으므로 원문을 출력하지 않는다.
                result["status"] = "error:sync_failed"
                result["stats"] = {}
            repository.finish_catalog_run(
                run_date, "completed" if result["status"] == "live" else "failed",
                {**result["stats"], "source_status": result["status"]},
            )
    except Exception:
        _raise_if_database_unavailable(repository)
        result["status"] = "error:sync_failed"
        result["stats"] = {}
    return result


def run_daily(
    repository: QuestbookRepository,
    client: TourApiClient,
    *,
    missing_grace_days: int = 7,
    stop_event: Event | None = None,
    clock: Callable[[], datetime] | None = None,
    translation_client: TranslationClient | None = None,
    ontong_service_key: str = "",
    geocoder: GeocodeClient | None = None,
) -> None:
    """
    입력: 독립 저장소·클라이언트·유예일과 종료 이벤트, 선택적 시계, 선택적 번역 클라이언트.
    출력: 없음. 날짜별 실행 결과는 한 줄 JSON으로 기록한다.
    역할: 시작 시 오늘 실행을 확인하고 한국 날짜가 바뀔 때만 다시 확인한다.
    호출 예시: run_daily(repository, client, stop_event=shutdown_event)
    """
    # 변수 의미: SIGTERM 또는 호출자가 전달하는 정상 종료 요청이다.
    shutdown_event = stop_event if stop_event is not None else Event()
    # 변수 의미: 이 프로세스가 마지막으로 영구 실행 여부를 확인한 날짜다.
    checked_date: date | None = None
    while not shutdown_event.is_set():
        # 변수 의미: 실행 여부와 관측 시각에 공통으로 사용하는 현재 시각이다.
        current_time = clock() if clock is not None else datetime.now(timezone.utc)
        if current_time.tzinfo is None:
            current_time = current_time.replace(tzinfo=timezone.utc)
        # 변수 의미: 현재 한국 날짜다.
        current_date = current_time.astimezone(KOREA_TIMEZONE).date()
        if current_date != checked_date:
            # 변수 의미: 전체 동기화 또는 영구 중복 방지에 따른 결과다.
            result = run_catalog_sync(
                repository, client, now=current_time,
                missing_grace_days=missing_grace_days, stop_event=shutdown_event,
                translation_client=translation_client, ontong_service_key=ontong_service_key, geocoder=geocoder,
            )
            print(json.dumps(result, ensure_ascii=False, sort_keys=True), flush=True)
            checked_date = current_date
        shutdown_event.wait(60)


def main(argv: Sequence[str] | None = None) -> int:
    """
    입력: 선택적 CLI 인자 목록과 프로세스 환경 변수.
    출력: 성공·정상 종료 0, 실행 실패 1, 잘못된 설정 2.
    역할: 웹 서버와 별도 연결을 열어 단발 또는 일일 카탈로그 작업을 실행한다.
    호출 예시: python -m questbook_api.catalog_sync --once --force
    """
    # 변수 의미: 단발·일일 실행을 명시적으로 선택하는 CLI 파서다.
    parser = argparse.ArgumentParser(description="대전 관광지와 공용 퀘스트 카탈로그 동기화")
    # 변수 의미: 동시에 선택할 수 없는 실행 모드 그룹이다.
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--once", action="store_true", help="오늘 동기화를 한 번 시도하고 종료")
    mode.add_argument("--daily", action="store_true", help="한국 날짜 기준으로 매일 실행")
    parser.add_argument("--force", action="store_true", help="--once에서 오늘 실행 기록을 무시")
    # 변수 의미: 검증한 사용자 실행 인자다.
    arguments = parser.parse_args(argv)
    if arguments.force and not arguments.once:
        parser.error("--force는 --once와 함께 사용해야 합니다")
    try:
        # 변수 의미: 완결 조회에서 사라진 장소를 비활성화하기 전 유예하는 일수다.
        missing_grace_days = int(os.getenv("QUESTBOOK_CATALOG_MISSING_GRACE_DAYS", "7"))
        if missing_grace_days < 1:
            raise ValueError("Invalid grace period")
    except ValueError:
        print(json.dumps({"status": "error:invalid_grace_days"}), flush=True)
        return 2
    # 변수 의미: 컨테이너 또는 실행 환경에서만 읽고 출력하지 않는 DB 접속 값이다.
    database_url = os.getenv("QUESTBOOK_DATABASE_URL", "").strip()
    if not database_url:
        print(json.dumps({"status": "error:database_not_configured"}), flush=True)
        return 2
    # 변수 의미: SIGTERM과 SIGINT에서 설정하는 종료 이벤트다.
    shutdown_event = Event()
    # 변수 의미: 웹 API와 연결 및 외부 호출 상태를 공유하지 않는 저장소다.
    repository: QuestbookRepository | None = None
    # 변수 의미: 초기화와 자원 정리까지 끝난 뒤 반환할 종료 코드다.
    exit_code = 1

    def stop(_signal_number: int, _frame: Any) -> None:
        """
        입력: 운영체제 신호와 현재 프레임.
        출력: 없음.
        역할: 대기를 즉시 깨우고 진행 중 조회는 현재 페이지 후 취소한다.
        호출 예시: signal.signal(signal.SIGTERM, stop)
        """
        shutdown_event.set()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    try:
        repository = QuestbookRepository(database_url)
        repository.initialize()
        # 변수 의미: 환경에 주입된 키를 가진 백그라운드 전용 TourAPI 클라이언트다.
        client = TourApiClient(os.getenv("TOURAPI_SERVICE_KEY", ""))
        # 변수 의미: 온통대전 가맹점 API도 같은 공공데이터포털 계정 키를 쓴다. 활용신청은 따로 해야 한다.
        ontong_service_key = os.getenv("TOURAPI_SERVICE_KEY", "")
        # 변수 의미: 장소명 영문화 배치가 쓸 번역 클라이언트다. 키가 없어도 TourAPI 영문
        # 매칭만으로 일부는 채워지므로, 미설정이어도 배치 자체는 계속 진행한다.
        settings = AppSettings.from_env()
        translation_client = TranslationClient(settings)
        # 변수 의미: 백년가게와 착한가격업소 주소의 좌표를 찾는 클라이언트다. 지도와 같은 키를 쓴다.
        geocoder = GeocodeClient(settings.naver_maps_key_id, settings.naver_maps_key)
        if arguments.daily:
            run_daily(
                repository, client, missing_grace_days=missing_grace_days,
                stop_event=shutdown_event, translation_client=translation_client,
                ontong_service_key=ontong_service_key, geocoder=geocoder,
            )
            exit_code = 0
        else:
            # 변수 의미: 수동 단발 실행의 안전한 상태와 집계다.
            result = run_catalog_sync(
                repository, client, missing_grace_days=missing_grace_days,
                force=arguments.force, stop_event=shutdown_event,
                translation_client=translation_client, ontong_service_key=ontong_service_key, geocoder=geocoder,
            )
            print(json.dumps(result, ensure_ascii=False, sort_keys=True), flush=True)
            exit_code = 0 if result["status"] in {
                "live", "cancelled", "skipped:locked", "skipped:already_attempted",
            } else 1
    except CatalogDatabaseUnavailable:
        print(json.dumps({"status": "error:database_unavailable"}), flush=True)
    except Exception:
        print(json.dumps({"status": "error:initialization_failed"}), flush=True)
    finally:
        if repository is not None:
            try:
                repository.close()
            except Exception:
                print(json.dumps({"status": "error:cleanup_failed"}), flush=True)
                exit_code = 1
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
