# Questbook baseline 앱 API HTTP 서버를 제공한다.
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, timedelta
import base64
import binascii
import hashlib
import hmac
import json
import math
import re
import secrets
import time
from threading import Lock
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, quote, unquote, urlencode, urlparse
from urllib.request import Request, urlopen

from questbook_api.application.baseline_service import BaselineQuestbookService
from questbook_api.application.course_planner import DAY_COURSE_MINUTES
from questbook_api.application.place_shorts import PlaceShortsService
from questbook_api.application.quest_generation import LOCALIZED_QUEST_TEMPLATE_TEXTS, build_localized_quest_text
from questbook_api.application.weather_fit import weather_situation
from questbook_api.domain.course_themes import THEME_START_HOURS
from questbook_api.domain.auth.passwords import (
    hash_password, is_valid_login_id, is_valid_password, normalize_login_id, verify_password,
)
from questbook_api.domain.auth.tokens import create_access_token, verify_access_token
from questbook_api.domain.curated_place_names import CURATED_PLACE_NAMES
from questbook_api.domain.local_quest_places import LOCAL_QUEST_PLACES
from questbook_api.domain.place_names import LANGUAGE_COLUMNS, fallback_place_name
from questbook_api.domain.ontong import parse_road_address
from questbook_api.domain.receipt import check_receipt, receipt_identity
from questbook_api.domain.special_quests import SPECIAL_QUEST_PLACES, special_quest_fields
from questbook_api.domain.store_search import search_stores
from questbook_api.infrastructure.cache import TourPlaceRedisCache
from questbook_api.infrastructure.oauth_state import OAuthStateError, OAuthStateStore
from questbook_api.infrastructure.repository import QuestbookRepository, make_id
from questbook_api.infrastructure.session_store import TRANSFER_TTL_SECONDS, SessionStore
from questbook_api.integrations.daejeon_tour.client import DaejeonTourClient
from questbook_api.integrations.object_storage.client import ObjectStorageClient
from questbook_api.integrations.naver_maps.directions import TaxiEstimateClient
from questbook_api.integrations.kakao_local.client import KakaoPlaceClient
from questbook_api.integrations.naver_search.client import NaverBlogReviewClient
from questbook_api.integrations.naver_search.local import NaverLocalSearchClient
from questbook_api.integrations.ocr.client import OcrClient
from questbook_api.integrations.oauth import client as oauth_client
from questbook_api.integrations.tourapi.client import TourApiClient
from questbook_api.integrations.tashu.client import TashuClient
from questbook_api.integrations.tourapi.crowding import CrowdingClient
from questbook_api.integrations.tourapi.photos import PlacePhotoClient
from questbook_api.integrations.translation.client import TranslationClient
from questbook_api.integrations.weather.client import KST, WeatherClient
from questbook_api.integrations.youtube.client import YouTubeShortsClient
from questbook_api.settings import AppSettings


# 변수 의미: NAVER Maps REST API 기본 URL이다. naveropenapi.apigw.ntruss.com은 구버전
# "AI·NAVER API" 상품 도메인이라, 신버전 통합 "Maps" 상품(Application Services > Maps)에서
# 만든 Application은 이 구버전 게이트웨이로는 구독 여부와 무관하게 계속 401을 돌려준다.
# 실측으로 직접 확인(신버전 도메인은 200, 구버전은 동일 키로도 401)하고 이걸로 바꿨다.
NAVER_OPENAPI_BASE_URL = "https://maps.apigw.ntruss.com"
# 변수 의미: NAVER Geocoding API 경로다.
NAVER_GEOCODE_PATH = "/map-geocode/v2/geocode"
# 변수 의미: NAVER Reverse Geocoding API 경로다.
NAVER_REVERSE_GEOCODE_PATH = "/map-reversegeocode/v2/gc"
# 변수 의미: NAVER REST API 상위 요청 제한 시간 초 단위 값이다.
NAVER_UPSTREAM_TIMEOUT_SECONDS = 8
# 변수 의미: Geocoding API에 허용할 언어 코드다.
ALLOWED_GEOCODE_LANGUAGES = {"kor", "eng"}
# 변수 의미: Reverse Geocoding API에 허용할 변환 대상이다.
ALLOWED_REVERSE_ORDERS = {"legalcode", "admcode", "addr", "roadaddr"}


@dataclass(frozen=True)
class AppState:
    """
    입력: 설정, 저장소, 캐시, 서비스, OAuth state 저장소.
    출력: HTTP 핸들러가 공유하는 앱 상태.
    역할: 전역 변수 없이 요청 핸들러에 의존성을 전달한다.
    호출 예시: state = AppState(settings, repository, cache, service, oauth_state)
    """

    # 변수 의미: 앱 API 실행 설정이다.
    settings: AppSettings
    # 변수 의미: 관계형 저장소다.
    repository: QuestbookRepository
    # 변수 의미: TourAPI 임시 캐시다.
    cache: TourPlaceRedisCache
    # 변수 의미: baseline 유스케이스 서비스다.
    service: BaselineQuestbookService
    # 변수 의미: OAuth 로그인 state 저장소다.
    oauth_state: OAuthStateStore
    # 변수 의미: NCP Object Storage presigned URL 클라이언트다.
    object_storage: ObjectStorageClient | None = None
    # 변수 의미: NCP CLOVA OCR 호출 클라이언트다.
    ocr: OcrClient | None = None
    # 변수 의미: Google Cloud Translation 클라이언트다. 장소 상세 모달의 설명 텍스트에만
    # 쓰인다(퀘스트 제목/설명은 translate_recommendation_texts()가 템플릿+장소명으로 조립).
    translation: TranslationClient | None = None
    # 변수 의미: 기상청 단기예보 조회 클라이언트다.
    weather: WeatherClient | None = None
    # 변수 의미: 관광지 집중률(혼잡 예보) 조회 클라이언트다.
    crowding: CrowdingClient | None = None
    # 변수 의미: 타슈 대여소와 자전거 수 조회 클라이언트다.
    tashu: TashuClient | None = None
    # 변수 의미: NAVER 블로그 후기 조회 클라이언트다.
    blog_reviews: NaverBlogReviewClient | None = None
    naver_local: NaverLocalSearchClient | None = None
    kakao_places: KakaoPlaceClient | None = None
    # 변수 의미: 한국관광공사 장소 사진 조회 클라이언트다.
    place_photos: PlacePhotoClient | None = None
    # 변수 의미: 장소별 유튜브 쇼츠 조회 서비스다.
    place_shorts: PlaceShortsService | None = None
    # 변수 의미: NAVER Directions 5 택시 예상 시간·요금 조회 클라이언트다.
    taxi_estimate: TaxiEstimateClient | None = None
    # 변수 의미: 로그아웃한 토큰과 기록 옮기기 코드 저장소다.
    sessions: SessionStore | None = None


def build_json_bytes(payload: dict[str, Any]) -> bytes:
    """
    입력: JSON 직렬화 가능한 딕셔너리.
    출력: UTF-8 JSON 바이트.
    역할: API 응답 형식을 일관되게 만든다.
    호출 예시: response_body = build_json_bytes({\"ok\": True})
    """
    return json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")


def parse_float_query(query: dict[str, list[str]], name: str, default: float) -> float:
    """
    입력: 쿼리 딕셔너리, 필드 이름, 기본값.
    출력: 파싱된 실수 값.
    역할: 잘못된 좌표 입력을 기본 좌표로 대체한다.
    호출 예시: latitude = parse_float_query(query, \"lat\", 36.327)
    """
    try:
        # 변수 의미: 쿼리에서 읽은 첫 번째 값이다.
        raw_value = query.get(name, [str(default)])[0]
        return float(raw_value)
    except (TypeError, ValueError):
        return default


def parse_int_query(query: dict[str, list[str]], name: str, default: int, minimum: int, maximum: int) -> int:
    """
    입력: 쿼리 딕셔너리, 필드 이름, 기본값, 최솟값, 최댓값.
    출력: 범위 안으로 보정한 정수 값.
    역할: 검색 반경 같은 숫자 입력을 안전하게 처리한다.
    호출 예시: radius = parse_int_query(query, \"radiusMeters\", 5000, 100, 20000)
    """
    try:
        # 변수 의미: 쿼리에서 읽은 첫 번째 값이다.
        raw_value = query.get(name, [str(default)])[0]
        # 변수 의미: 파싱된 정수 값이다.
        parsed_value = int(raw_value)
    except (TypeError, ValueError):
        return default
    return max(minimum, min(maximum, parsed_value))


def first_query_value(query: dict[str, list[str]], name: str, default: str = "") -> str:
    """
    입력: 파싱된 쿼리 딕셔너리, 필드 이름, 기본값.
    출력: 첫 번째 쿼리 파라미터 값.
    역할: NAVER 프록시 라우트에서 parse_qs의 리스트 값을 단일 값으로 정규화한다.
    호출 예시: query_text = first_query_value(query, "query")
    """
    # 변수 의미: 요청한 필드에 해당하는 모든 쿼리 값이다.
    values = query.get(name, [])
    return values[0].strip() if values else default


def parse_optional_float_query(query: dict[str, list[str]], name: str) -> float | None:
    """
    입력: 파싱된 쿼리 딕셔너리와 필드 이름.
    출력: 파싱된 실수 값. 값이 없거나 잘못되면 None.
    역할: 장소 상세 조회에서 선택적인 lat/lng 파라미터를 안전하게 읽는다.
    호출 예시: latitude = parse_optional_float_query(query, "lat")
    """
    values = query.get(name, [])
    if not values:
        return None
    try:
        return float(values[0])
    except (TypeError, ValueError):
        return None


def translate_recommendation_texts(
    payload: dict[str, Any], repository: QuestbookRepository, language: str,
) -> None:
    """
    입력: 추천 응답 딕셔너리, 저장소, 요청 언어.
    출력: 없음. payload를 제자리에서 수정한다.
    역할: 퀘스트 제목/설명은 카테고리별 6개 고정 템플릿 + 장소명 조합일 뿐이라(quest_generation.
          QUEST_TEMPLATES), 매 요청마다 기계번역을 부르지 않고 언어별 템플릿(LOCALIZED_QUEST_TEMPLATE_TEXTS)에
          장소명만 끼워 재조립한다. 장소명 자체는 매일 배치(catalog_sync.sync_place_name_translations)가
          미리 채워 둔 place_name_translations 캐시에서 읽는다 — 실시간 호출이 전혀 없다.
          관광공사 외국어 자료에 없는 장소는 직접 정리한 이름이나 로마자 표기로 보여 준다.
    호출 예시: translate_recommendation_texts(payload, state.repository, "eng")
    """
    if language not in LOCALIZED_QUEST_TEMPLATE_TEXTS:
        return
    recommendations = payload.get("recommendations", payload.get("stops", []))
    # 변수 의미: 이번 응답에 등장하는 장소의 contentId 목록이다. 한 번의 배치 조회로 끝낸다.
    content_ids = [
        str(item["place"]["contentId"])
        for item in recommendations
        if isinstance(item.get("place"), dict) and item["place"].get("contentId")
    ]
    # 변수 의미: contentId별 화면 표시용 이름이다. 일문·중문 이름이 아직 없으면 직접 정리한 이름, 영문명 순서로 쓴다.
    localized_names = {
        content_id: cached["nameEng"]
        for content_id, cached in repository.get_place_name_translations(content_ids).items()
    }
    if language != "eng":
        localized_names.update({
            content_id: CURATED_PLACE_NAMES[content_id][LANGUAGE_COLUMNS[language]]
            for content_id in content_ids if content_id in CURATED_PLACE_NAMES
        })
        localized_names.update({
            content_id: cached["nameLocal"]
            for content_id, cached in repository.get_place_name_localizations(content_ids, language).items()
        })
    for item in recommendations:
        place = item.get("place")
        if not isinstance(place, dict) or not place.get("title"):
            continue
        content_id = str(place.get("contentId", ""))
        # 기사님께 보여줄 국문명은 place["titleKo"]에 그대로 남아 있다.
        localized_place_name = localized_names.get(content_id) or fallback_place_name(place, language)
        place["title"] = localized_place_name
        quest = item.get("quest")
        if isinstance(quest, dict) and quest.get("categoryCode"):
            title, description = build_localized_quest_text(
                quest["categoryCode"], localized_place_name, language, str(quest.get("type") or ""),
            )
            quest["title"] = title
            quest["description"] = description
            # 문제와 도장 이름도 직접 옮겨 둔 글로 바꾼다.
            quest.update(special_quest_fields(
                content_id, {stamp["id"]: stamp["stampedAt"] for stamp in quest.get("stamps", [])}, language,
            ))
            place_reference = quest.get("placeReference")
            if isinstance(place_reference, dict):
                place_reference["placeName"] = localized_place_name


def attach_place_images(payload: dict[str, Any], repository: QuestbookRepository) -> None:
    """
    입력: 추천 응답 딕셔너리, 저장소.
    출력: 없음. payload를 제자리에서 수정한다.
    역할: 대부분의 장소는 TourAPI 목록 응답의 대표 사진(imageUrl)이 이미 들어 있다. 비어 있는
          장소만 매일 배치(catalog_sync.sync_place_images)가 관광사진과 메뉴 사진에서 채워 둔
          place_images 캐시로 보충한다 — 요청 경로에서는 외부 호출이 전혀 없다.
    호출 예시: attach_place_images(payload, state.repository)
    """
    # 변수 의미: 대표 사진이 비어 있는 장소 객체 목록이다.
    missing_places = [
        item["place"] for item in payload.get("recommendations", payload.get("stops", []))
        if isinstance(item.get("place"), dict) and item["place"].get("contentId")
        and not item["place"].get("imageUrl")
    ]
    if not missing_places:
        return
    images = repository.get_place_images([str(place["contentId"]) for place in missing_places])
    for place in missing_places:
        cached = images.get(str(place["contentId"]))
        if cached:
            place["imageUrl"] = cached


def attach_ontong_places(payload: dict[str, Any], repository: QuestbookRepository) -> None:
    """
    입력: 추천 또는 코스 응답 딕셔너리, 저장소.
    출력: 없음. payload를 제자리에서 수정한다.
    역할: 일일 배치가 확인한 결제 수단을 장소에 붙인다. paymentMethods는 쓸 수 있는 수단의 배열이고
          paymentDetails는 수단별 기준일 등이다. ontongAsOf는 온통대전 기준일이며 아닌 곳은 null이다.
    호출 예시: attach_ontong_places(payload, state.repository)
    """
    places = [
        item["place"] for item in payload.get("recommendations", payload.get("stops", []))
        if isinstance(item.get("place"), dict)
    ]
    content_ids = [str(place.get("contentId", "")) for place in places]
    as_of_by_id = repository.get_ontong_places(content_ids)
    onnuri_by_id = repository.get_onnuri_places(content_ids)
    for place, content_id in zip(places, content_ids):
        as_of = as_of_by_id.get(content_id)
        details: dict[str, Any] = {}
        if as_of:
            details["ontong"] = {"asOf": as_of}
        if content_id in onnuri_by_id:
            details["onnuri"] = onnuri_by_id[content_id]
        place["ontongAsOf"] = as_of
        place["paymentMethods"] = list(details)
        place["paymentDetails"] = details


def attach_place_awards(payload: dict[str, Any], repository: QuestbookRepository) -> None:
    """
    입력: 추천 또는 코스 응답 딕셔너리, 저장소.
    출력: 없음. payload를 제자리에서 수정한다.
    역할: 대전관광공사와 대전시 책자의 추천, 백년가게 등의 인증을 장소에 붙인다. awards는 종류별 기준일, 컨셉, 영업시간, 메뉴이고
          shopStatus는 구청에 신고된 영업 상태다. 둘 다 없으면 빈 객체다.
    호출 예시: attach_place_awards(payload, state.repository)
    """
    places = [
        item["place"] for item in payload.get("recommendations", payload.get("stops", []))
        if isinstance(item.get("place"), dict)
    ]
    content_ids = [str(place.get("contentId", "")) for place in places]
    awards_by_id = repository.get_place_awards(content_ids)
    statuses_by_id = repository.get_shop_statuses(content_ids)
    for place, content_id in zip(places, content_ids):
        place["awards"] = awards_by_id.get(content_id, {})
        place["shopStatus"] = statuses_by_id.get(content_id, {})


# 변수 의미: 서버가 발급한 게스트 ID의 모양이다. 추측할 수 있는 짧은 값은 받지 않는다.
GUEST_ID_PATTERN = re.compile(r"guest_[A-Za-z0-9_-]{43}")


def resolve_guest_id(candidate: Any) -> str:
    """
    입력: 브라우저가 보관하던 게스트 ID 후보 또는 None.
    출력: 그대로 쓸 수 있는 게스트 ID 또는 새로 발급한 게스트 ID.
    역할: 이 값을 아는 기기만 자기 체험 계정으로 돌아오게 하고, 없거나 모양이 다르면
          다른 사람과 겹치지 않는 새 값을 만든다.
    호출 예시: guest_id = resolve_guest_id(payload.get("guestId"))
    """
    if isinstance(candidate, str) and GUEST_ID_PATTERN.fullmatch(candidate):
        return candidate
    return f"guest_{secrets.token_urlsafe(32)}"


def guest_identity_key(guest_id: str) -> str:
    """
    입력: 게스트 ID.
    출력: DB에 저장할 게스트 신원 키.
    역할: 게스트 ID는 비밀번호처럼 쓰이므로 원래 값 대신 해시만 저장한다.
    호출 예시: key = guest_identity_key("guest_abc")
    """
    return f"guest:{hashlib.sha256(guest_id.encode('utf-8')).hexdigest()}"


# 변수 의미: 비밀 닉네임으로 전환하는 격리 테스트 계정의 고정 ID다. 게스트의 체험 계정과
# 실제 소셜 계정의 데이터는 절대 건드리지 않고 이 계정에만 보상을 지급한다.
TEST_ACCOUNT_USER_ID = "test-account"
# 변수 의미: 다른 날의 코스를 미리 짤 때 쓰는 출발 시(한국 시각)다.
PLANNED_COURSE_START_HOUR = 10
# 변수 의미: 오늘 출발하는 코스를 짜는 시간대다. 하루 코스는 오후가 되면 다 돌 수 없어 더 일찍 마감한다.
COURSE_FIRST_HOUR = 7
COURSE_LAST_HOUR = 20
DAY_COURSE_LAST_HOUR = 12


def is_too_late_for_course(hour: int, budget_minutes: int) -> bool:
    """
    입력: 지금 시(0~23, 한국 시각)와 남은 시간(분).
    출력: 지금 출발하면 문을 닫은 곳만 돌게 되는지 여부.
    역할: 밤이나 오후 늦게 연 하루 코스를 내일 아침 출발로 짜게 한다.
    호출 예시: is_too_late_for_course(22, 120) is True
    """
    last_hour = DAY_COURSE_LAST_HOUR if budget_minutes >= DAY_COURSE_MINUTES else COURSE_LAST_HOUR
    return not COURSE_FIRST_HOUR <= hour <= last_hour


def parse_visit_date(value: str) -> str:
    """
    입력: 쿼리로 받은 날짜 문자열.
    출력: YYYY-MM-DD 날짜. 비어 있으면 빈 문자열.
    역할: 형식이 틀린 날짜를 400으로 응답하게 ValueError를 낸다.
    호출 예시: parse_visit_date("2026-12-24")
    """
    return date.fromisoformat(value).isoformat() if value else ""
# 변수 의미: 테스트 계정 화면에 표시할 닉네임이다. 비밀 닉네임 자체는 화면·DB에 남기지 않는다.
TEST_ACCOUNT_DISPLAY_NICKNAME = "테스트 계정"


def is_test_account_nickname(candidate: Any, secret: str) -> bool:
    """
    입력: 사용자가 입력한 닉네임 후보, 서버 .env의 비밀 닉네임.
    출력: 테스트 계정 전환 요청인지 여부.
    역할: 비밀 값이 설정된 경우에만, 앞뒤 공백을 뺀 입력이 정확히 같을 때 참이다.
          비교 시간으로 값을 추측하지 못하게 상수 시간 비교를 쓴다.
    호출 예시: is_test_account_nickname("abc", state.settings.test_account_nickname)
    """
    if not secret or not isinstance(candidate, str):
        return False
    return hmac.compare_digest(candidate.strip().encode("utf-8"), secret.strip().encode("utf-8"))


# 변수 의미: 심사용 계정 ID의 앞부분과 화면에 보일 이름이다. 일반 계정 ID는 "usr_"로 시작해 겹치지 않는다.
REVIEW_ACCOUNT_PREFIX = "review-"
# 변수 의미: 팀원이 쓰는 심사용 계정 ID의 앞부분이다. 이 계정만 기록을 처음으로 되돌릴 수 있다.
TEAM_ACCOUNT_PREFIX = f"{REVIEW_ACCOUNT_PREFIX}team-"
REVIEW_ACCOUNT_DISPLAY_NICKNAME = "심사용 계정"


def review_account_id(user_id: str) -> str:
    """
    입력: 심사용 코드를 입력한 사용자 ID.
    출력: 그 사용자의 심사용 계정 ID.
    역할: 심사하는 사람마다 도감을 따로 두고, 같은 기기에서 다시 들어오면 이어서 보게 한다.
    호출 예시: review_account_id("usr_x").startswith("review-")
    """
    return f"{REVIEW_ACCOUNT_PREFIX}{hashlib.sha256(user_id.encode('utf-8')).hexdigest()[:32]}"


def team_account_id(device_key: str) -> str:
    """
    입력: 기기를 알아보는 값.
    출력: 그 기기에서 팀원이 쓰는 심사용 계정 ID.
    역할: 심사용 계정과 똑같이 움직이되, 한 기기에서 두 아이디를 번갈아 써도 기록이 섞이지 않게 한다.
    호출 예시: is_review_account(team_account_id("key")) is True
    """
    return f"{TEAM_ACCOUNT_PREFIX}{hashlib.sha256(device_key.encode('utf-8')).hexdigest()[:32]}"


def is_review_account(user_id: str) -> bool:
    """
    입력: 토큰에서 검증한 사용자 ID.
    출력: 심사용 계정인지 여부.
    역할: 이 계정만 고른 장소에 도착한 것으로 처리한다.
    호출 예시: is_review_account("usr_x") is False
    """
    return user_id.startswith(REVIEW_ACCOUNT_PREFIX)


def review_logins(settings: AppSettings) -> dict[str, tuple[str, str]]:
    """
    입력: 앱 설정.
    출력: 쓰는 곳("review"는 심사위원, "team"은 팀원)마다 소문자로 맞춘 아이디와 비밀번호. 하나라도 비어 있으면 뺀다.
    역할: 서버 .env에 적은 심사용 로그인을 한곳에서 읽는다. 아이디가 같으면 심사위원 것만 쓴다.
    호출 예시: review_logins(state.settings).get("review")
    """
    logins = {
        "review": (normalize_login_id(settings.review_login_id), settings.review_login_password),
        "team": (normalize_login_id(settings.team_login_id), settings.team_login_password),
    }
    if logins["team"][0] == logins["review"][0]:
        del logins["team"]
    return {name: login for name, login in logins.items() if all(login)}


def find_review_login(login_id: str, password: Any, settings: AppSettings) -> str:
    """
    입력: 소문자로 맞춘 아이디, 비밀번호, 앱 설정.
    출력: 맞은 심사용 로그인의 이름("review" 또는 "team"). 없으면 빈 문자열.
    역할: 비교 시간으로 값을 추측하지 못하게 상수 시간으로 비교한다.
    호출 예시: find_review_login("judge", "비밀번호", state.settings)
    """
    if not isinstance(password, str):
        return ""
    found = ""
    for name, (expected_id, expected_password) in review_logins(settings).items():
        is_id = hmac.compare_digest(login_id.encode("utf-8", "surrogatepass"), expected_id.encode("utf-8"))
        is_password = hmac.compare_digest(password.encode("utf-8", "surrogatepass"), expected_password.encode("utf-8"))
        if is_id and is_password:
            found = name
    return found


# 변수 의미: 15분 동안 받아 주는 로그인 시도 횟수다. 한 곳에서 한 아이디로, 한 아이디로 모두, 한 곳에서 모두를 따로 센다.
# 행사장처럼 여러 사람이 한 주소를 함께 쓰는 곳을 생각해 마지막 값은 넉넉하게 둔다.
LOGIN_ATTEMPTS_PER_ID_AND_CLIENT = 10
LOGIN_ATTEMPTS_PER_ID = 100
LOGIN_ATTEMPTS_PER_CLIENT = 200
# 변수 의미: 15분 동안 한 곳에서 받아 주는 가입 시도 횟수다.
SIGNUP_ATTEMPTS_PER_CLIENT = 30


# 변수 의미: 받는 영수증 사진의 최대 크기(바이트)다. 화면에서 줄여 보내므로 보통 1MB보다 작다.
MAX_RECEIPT_IMAGE_BYTES = 5 * 1024 * 1024
# 변수 의미: 하루에 한 사람과 서버 전체가 글자 인식을 부를 수 있는 횟수다. 요금이 갑자기 늘지 않게 한다.
RECEIPT_CHECKS_PER_USER = 20
RECEIPT_CHECKS_PER_DAY = 500


class DailyQuota:
    """
    입력: 한 사람의 하루 한도, 전체의 하루 한도.
    출력: 사용 횟수를 세는 객체.
    역할: 요금이 드는 호출을 하루 단위로 막는다. 서버가 한 대라 메모리에만 센다.
    호출 예시: DailyQuota(20, 500).take("usr_x") is True
    """

    def __init__(self, per_user: int, total: int) -> None:
        """
        입력: 한 사람의 하루 한도, 전체의 하루 한도.
        출력: 없음.
        역할: 빈 횟수로 시작한다.
        호출 예시: quota = DailyQuota(20, 500)
        """
        self._per_user, self._total = per_user, total
        self._day, self._used = "", Counter()
        self._lock = Lock()

    def take(self, user_id: str) -> bool:
        """
        입력: 사용자 ID.
        출력: 한 번 더 써도 되는지 여부. 되면 한 번 쓴 것으로 센다.
        역할: 한국 날짜가 바뀌면 처음부터 다시 센다.
        호출 예시: if not quota.take(user_id): ...
        """
        today = datetime.now(KST).date().isoformat()
        with self._lock:
            if today != self._day:
                self._day, self._used = today, Counter()
            if self._used[user_id] >= self._per_user or self._used.total() >= self._total:
                return False
            self._used[user_id] += 1
            return True


def decode_receipt_image(value: Any) -> tuple[bytes, str]:
    """
    입력: 요청 본문의 imageData.
    출력: (이미지 바이트, "jpg" 또는 "png").
    역할: 글자 인식이 받는 형식과 크기인지 첫 바이트로 확인하고, 아니면 ValueError를 낸다.
    호출 예시: image, image_format = decode_receipt_image(payload.get("imageData"))
    """
    encoded = value if isinstance(value, str) else ""
    if len(encoded) > MAX_RECEIPT_IMAGE_BYTES * 4 // 3 + 4:
        raise ValueError("사진이 너무 커요. 영수증만 나오게 다시 찍어 주세요.")
    try:
        image = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        image = b""
    if image.startswith(b"\xff\xd8\xff"):
        return image, "jpg"
    if image.startswith(b"\x89PNG\r\n\x1a\n"):
        return image, "png"
    raise ValueError("JPG나 PNG 사진만 올릴 수 있어요.")


def sign_receipt(user_id: str, instance_id: str, matched_by: str, identity: str, secret: str) -> str:
    """
    입력: 사용자 ID, 퀘스트 인스턴스 ID, 무엇으로 가게를 알아봤는지("name" 또는 "address"), 영수증을 가려낼 글, 서버 비밀 값.
    출력: "알아본 방법.영수증 번호.서명" 모양의 확인 결과. 영수증 번호는 되돌릴 수 없는 값이다.
    역할: 영수증을 저장하지 않고도, 화면이 확인 결과를 지어내지 못하게 한다.
    호출 예시: proof = sign_receipt("usr_x", "uqi_x", "name", "202612241320|3400", state.settings.jwt_secret)
    """
    digest = lambda text: hmac.new(secret.encode("utf-8"), text.encode("utf-8"), hashlib.sha256).hexdigest()
    receipt_id = digest(f"receipt-id|{identity}") if identity else ""
    return f"{matched_by}.{receipt_id}." + digest(f"receipt|{user_id}|{instance_id}|{matched_by}|{receipt_id}")


def read_receipt_proof(proof: Any, user_id: str, instance_id: str, secret: str) -> tuple[str, str]:
    """
    입력: 화면이 보낸 확인 결과, 사용자 ID, 퀘스트 인스턴스 ID, 서버 비밀 값.
    출력: (무엇으로 가게를 알아봤는지, 영수증 번호). 서버가 만든 것이 아니면 빈 문자열 둘.
    역할: 다른 사람이나 다른 퀘스트의 확인 결과, 고친 확인 결과를 거른다.
    호출 예시: matched_by, receipt_id = read_receipt_proof(payload.get("receiptProof"), "usr_x", "uqi_x", secret)
    """
    parts = str(proof or "").split(".")
    if len(parts) != 3:
        return "", ""
    matched_by, receipt_id, signature = parts
    expected = hmac.new(
        secret.encode("utf-8"), f"receipt|{user_id}|{instance_id}|{matched_by}|{receipt_id}".encode("utf-8"), hashlib.sha256,
    ).hexdigest()
    return (matched_by, receipt_id) if hmac.compare_digest(signature.encode("utf-8"), expected.encode("ascii")) else ("", "")


def is_safe_oauth_nonce(value: str) -> bool:
    """
    입력: 브라우저가 생성한 OAuth nonce 후보.
    출력: 허용 가능한 nonce 여부.
    역할: callback 브리지에서 브라우저 세션과 state를 바인딩할 값을 검증한다.
    호출 예시: if not is_safe_oauth_nonce(browser_nonce): ...
    """
    if len(value) < 32 or len(value) > 128:
        return False
    # 변수 의미: nonce에 허용할 URL 안전 문자 집합이다.
    allowed_characters = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.")
    return all(character in allowed_characters for character in value)


def parse_required_float(raw_value: str, name: str, minimum: float, maximum: float) -> float:
    """
    입력: 원본 숫자 문자열, 파라미터 이름, 최솟값, 최댓값.
    출력: 검증된 실수 값.
    역할: 필수 위도와 경도 값을 NAVER API 요청 전에 검증한다.
    호출 예시: latitude = parse_required_float("36.327", "lat", -90.0, 90.0)
    """
    if not raw_value:
        raise ValueError(f"{name} is required.")
    try:
        # 변수 의미: 파싱된 부동소수점 값이다.
        parsed_value = float(raw_value)
    except ValueError as error:
        raise ValueError(f"{name} must be a number.") from error
    if not math.isfinite(parsed_value) or parsed_value < minimum or parsed_value > maximum:
        raise ValueError(f"{name} is outside the supported range.")
    return parsed_value


def normalize_coordinate_pair(raw_value: str) -> str:
    """
    입력: 원본 경도,위도 좌표 문자열.
    출력: 정규화된 좌표 문자열 또는 빈 문자열.
    역할: Geocoding 전달 전에 선택적 근접 좌표를 안전하게 정리한다.
    호출 예시: coordinate = normalize_coordinate_pair("127.427,36.327")
    """
    if not raw_value or "," not in raw_value:
        return ""

    # 변수 의미: 분리된 좌표 토큰이다.
    parts = raw_value.split(",", 1)
    try:
        # 변수 의미: 경도 토큰이다.
        longitude = parse_required_float(parts[0].strip(), "coordinate longitude", -180.0, 180.0)
        # 변수 의미: 위도 토큰이다.
        latitude = parse_required_float(parts[1].strip(), "coordinate latitude", -90.0, 90.0)
    except ValueError:
        return ""
    return f"{longitude:.7f},{latitude:.7f}"


def build_naver_headers(settings: AppSettings, accept: str | None = None) -> dict[str, str]:
    """
    입력: 앱 설정과 선택적 Accept 헤더 값.
    출력: NAVER Maps REST API에 필요한 헤더.
    역할: 비밀 키를 브라우저에 노출하지 않고 서버 요청에만 사용한다.
    호출 예시: headers = build_naver_headers(settings, "application/json")
    """
    if not settings.naver_maps_key_id or not settings.naver_maps_key:
        raise RuntimeError("NAVER Maps REST API credentials are missing.")

    # 변수 의미: 상위 API 요청 헤더다.
    headers = {
        "x-ncp-apigw-api-key-id": settings.naver_maps_key_id,
        "x-ncp-apigw-api-key": settings.naver_maps_key,
    }
    if accept:
        headers["Accept"] = accept
    return headers


def request_naver_json(base_url: str, path: str, params: dict[str, Any], headers: dict[str, str]) -> tuple[bytes, str, int]:
    """
    입력: NAVER API 기본 URL, 경로, 쿼리 파라미터, 인증 헤더.
    출력: 응답 바이트, 콘텐츠 타입, 상위 HTTP 상태 코드.
    역할: Maps(Geocoding)와 API HUB(지역검색)가 도메인·인증키는 다르지만 요청/오류 처리
          로직은 같아서 공유한다.
    호출 예시: body, content_type, status = request_naver_json(NAVER_OPENAPI_BASE_URL, NAVER_GEOCODE_PATH, params, headers)
    """
    # 변수 의미: 인코딩된 쿼리 문자열이다.
    query_string = urlencode(params, doseq=True)
    # 변수 의미: 완성된 NAVER 상위 API URL이다.
    upstream_url = f"{base_url}{path}?{query_string}"
    # 변수 의미: 준비된 상위 API 요청 객체다.
    request = Request(upstream_url, headers=headers)

    try:
        with urlopen(request, timeout=NAVER_UPSTREAM_TIMEOUT_SECONDS) as response:
            # 변수 의미: 상위 API 응답 콘텐츠 타입이다.
            content_type = response.headers.get("Content-Type", "application/json; charset=utf-8")
            # 변수 의미: 상위 API 응답 상태 코드다.
            status_code = response.status
            # 변수 의미: 상위 API 응답 본문이다.
            response_body = response.read()
            return response_body, content_type, status_code
    except HTTPError as error:
        # 변수 의미: 상위 API 오류 응답 본문이다.
        error_body = error.read()
        # 변수 의미: 상위 API 오류 응답 콘텐츠 타입이다.
        error_content_type = error.headers.get("Content-Type", "application/json; charset=utf-8")
        return error_body, error_content_type, error.code
    except URLError as error:
        raise RuntimeError(f"NAVER upstream request failed: {error.reason}") from error


def request_naver_upstream(settings: AppSettings, path: str, params: dict[str, Any]) -> tuple[bytes, str, int]:
    """
    입력: 앱 설정, NAVER Maps API 경로, 쿼리 파라미터.
    출력: 응답 바이트, 콘텐츠 타입, 상위 HTTP 상태 코드.
    역할: NAVER Maps(Geocoding/Reverse Geocoding)에 제한 시간 안에서 서버 측 요청을 보낸다.
    호출 예시: body, content_type, status = request_naver_upstream(settings, NAVER_GEOCODE_PATH, params)
    """
    return request_naver_json(
        NAVER_OPENAPI_BASE_URL, path, params, build_naver_headers(settings, "application/json"),
    )


def find_daejeon_area(settings: AppSettings, latitude: float, longitude: float) -> str:
    """
    입력: 앱 설정, 위도, 경도.
    출력: "유성구 도룡동" 같은 구와 법정동 이름. 대전 밖이거나 알 수 없으면 빈 문자열.
    역할: 지역 검색에는 좌표를 줄 수 없어, 가까운 가게를 찾을 동네 이름을 구한다.
    호출 예시: area = find_daejeon_area(settings, 36.375, 127.3917)
    """
    try:
        body, _content_type, status = request_naver_upstream(settings, NAVER_REVERSE_GEOCODE_PATH, {
            "request": "coordsToaddr", "coords": f"{longitude:.7f},{latitude:.7f}",
            "sourcecrs": "epsg:4326", "orders": "legalcode", "output": "json",
        })
        region = json.loads(body.decode("utf-8"))["results"][0]["region"] if status == 200 else {}
        if region.get("area1", {}).get("name") != "대전광역시":
            return ""
        return f"{region['area2']['name']} {region['area3']['name']}".strip()
    except (RuntimeError, OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
        return ""


def create_handler(state: AppState) -> type[BaseHTTPRequestHandler]:
    """
    입력: 앱 상태 객체.
    출력: AppState를 캡처한 HTTP 요청 핸들러 클래스.
    역할: 표준 라이브러리 HTTP 서버에서 의존성 주입을 가능하게 한다.
    호출 예시: handler_class = create_handler(state)
    """

    # 변수 의미: 요청마다 핸들러가 새로 생기므로, 하루 사용 횟수는 핸들러 밖에 하나만 둔다.
    receipt_quota = DailyQuota(RECEIPT_CHECKS_PER_USER, RECEIPT_CHECKS_PER_DAY)

    class QuestbookApiHandler(BaseHTTPRequestHandler):
        """
        입력: HTTP 요청.
        출력: JSON API 응답.
        역할: baseline 앱 API 라우트를 처리한다.
        호출 예시: ThreadingHTTPServer((host, port), QuestbookApiHandler)
        """

        server_version = "QuestbookBaselineApi/0.1"

        def do_OPTIONS(self) -> None:
            """
            입력: CORS preflight 요청.
            출력: 허용 헤더 응답.
            역할: 로컬 개발에서 브라우저 API 요청을 허용한다.
            호출 예시: OPTIONS /api/recommendations
            """
            self.send_response(HTTPStatus.NO_CONTENT)
            self._send_common_headers("application/json")
            self.end_headers()

        def do_GET(self) -> None:
            """
            입력: GET 요청.
            출력: JSON API 응답.
            역할: 헬스체크, 사용자, 추천, 뱃지, 수첩, 꿈돌이 조회를 라우팅한다.
            호출 예시: GET /api/recommendations?lat=36.327&lng=127.427
            """
            # 변수 의미: 파싱된 요청 URL이다.
            parsed_url = urlparse(self.path)
            # 변수 의미: 요청 경로다.
            path = parsed_url.path
            # 변수 의미: 파싱된 쿼리 파라미터다.
            query = parse_qs(parsed_url.query, keep_blank_values=True)
            try:
                if path in {"/health", "/api/health"}:
                    self._send_json(HTTPStatus.OK, self._health_payload())
                    return
                if path == "/api/auth/providers":
                    self._send_json(HTTPStatus.OK, self._auth_providers_payload())
                    return
                # 변수 의미: OAuth 콜백 경로 토큰이다. (/api/auth/{provider}/callback)
                auth_parts = [part for part in path.split("/") if part]
                if len(auth_parts) == 4 and auth_parts[:2] == ["api", "auth"] and auth_parts[3] == "callback":
                    self._handle_oauth_callback(auth_parts[2], query)
                    return
                if path == "/api/me":
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    self._send_json(HTTPStatus.OK, {
                        "user": {
                            **state.service.bootstrap_user(user_id),
                            "isReviewAccount": is_review_account(user_id),
                            "isTeamAccount": user_id.startswith(TEAM_ACCOUNT_PREFIX),
                        },
                    })
                    return
                if path == "/api/recommendations":
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: 실측 위치 주변 또는 사용자가 선택한 계획 위치 검색 모드다.
                    mode = query.get("mode", ["nearby"])[0]
                    if mode not in {"nearby", "planning"}:
                        raise ValueError("mode must be nearby or planning.")
                    # 변수 의미: 기준 위도다.
                    latitude = parse_required_float(
                        query.get("lat", ["" if mode == "planning" else "36.327"])[0], "lat", -90.0, 90.0,
                    )
                    # 변수 의미: 기준 경도다.
                    longitude = parse_required_float(
                        query.get("lng", ["" if mode == "planning" else "127.427"])[0], "lng", -180.0, 180.0,
                    )
                    # 변수 의미: 요청 카테고리 키다.
                    category_key = query.get("category", ["all"])[0]
                    # 변수 의미: 추천 검색 반경이다.
                    radius_meters = parse_int_query(query, "radiusMeters", 5000, 100, 20000)
                    # 변수 의미: 명시적 새로고침 여부다.
                    force_refresh = query.get("refresh", ["0"])[0] in {"1", "true", "yes"}
                    # 변수 의미: 장소명·퀘스트 텍스트 표시 언어다. 국문·영문·일문·중문 간체를 지원한다.
                    language = first_query_value(query, "lang", "kor")
                    recommendations_payload = state.service.get_recommendations(
                        user_id,
                        latitude,
                        longitude,
                        category_key,
                        radius_meters,
                        force_refresh,
                        mode,
                        # reach=city면 반경 밖 대전 전체에서도 고르고, theme이 있으면 그 테마(쉼표로 여럿)로만 채운다.
                        include_city=first_query_value(query, "reach") == "city",
                        theme=first_query_value(query, "theme"),
                        visit_date=parse_visit_date(first_query_value(query, "date")),
                        place_id=first_query_value(query, "placeId"),
                        # kind가 있으면 현장 퀴즈(quiz), 시간 맞춰 가기(time), 도장 걷기(walk)만 모두 모은다.
                        kinds=first_query_value(query, "kind"),
                    )
                    attach_place_images(recommendations_payload, state.repository)
                    attach_ontong_places(recommendations_payload, state.repository)
                    attach_place_awards(recommendations_payload, state.repository)
                    translate_recommendation_texts(recommendations_payload, state.repository, language)
                    self._send_json(HTTPStatus.OK, recommendations_payload)
                    return
                if path == "/api/events":
                    self._required_user_id()
                    # 변수 의미: 지금 열리거나 곧 시작하는 대전 축제·행사다.
                    events_payload = state.service.get_events()
                    attach_place_images(events_payload, state.repository)
                    translate_recommendation_texts(
                        events_payload, state.repository, first_query_value(query, "lang", "kor"),
                    )
                    self._send_json(HTTPStatus.OK, events_payload)
                    return
                if path == "/api/places/map":
                    # 변수 의미: 지도를 옮겼을 때 추천 반경 밖에도 그릴 대전 전체 장소다.
                    map_places_payload = state.service.get_map_places(self._required_user_id())
                    attach_place_images(map_places_payload, state.repository)
                    attach_ontong_places(map_places_payload, state.repository)
                    attach_place_awards(map_places_payload, state.repository)
                    translate_recommendation_texts(
                        map_places_payload, state.repository, first_query_value(query, "lang", "kor"),
                    )
                    self._send_json(HTTPStatus.OK, map_places_payload)
                    return
                if path == "/api/places/stores":
                    # 로그인한 사용자만 쓰게 해 가맹점 자료를 통째로 긁어 가기 어렵게 한다.
                    self._required_user_id()
                    self._send_json(HTTPStatus.OK, {"stores": search_stores(first_query_value(query, "query"))})
                    return
                if path == "/api/places/nearby-shops":
                    self._handle_nearby_shops(query)
                    return
                if path == "/api/places/recommendations":
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: 사용자가 명시적으로 선택한 지역 관광지 카테고리 필터다.
                    category_key = query.get("category", ["all"])[0]
                    # 변수 의미: 사용자별 대전 관광지 캐시를 우회할지 여부다.
                    force_refresh = query.get("refresh", ["0"])[0] in {"1", "true", "yes"}
                    # 변수 의미: 장소명 표시 언어다. 국문·영문·일문·중문 간체를 지원한다.
                    language = first_query_value(query, "lang", "kor")
                    place_recommendations_payload = state.service.get_place_recommendations(
                        user_id, category_key, force_refresh,
                    )
                    attach_place_images(place_recommendations_payload, state.repository)
                    attach_ontong_places(place_recommendations_payload, state.repository)
                    attach_place_awards(place_recommendations_payload, state.repository)
                    translate_recommendation_texts(place_recommendations_payload, state.repository, language)
                    self._send_json(HTTPStatus.OK, place_recommendations_payload)
                    return
                # 변수 의미: 장소 상세 조회 경로 토큰이다. (/api/places/{contentId}/detail)
                place_parts = [part for part in path.split("/") if part]
                if len(place_parts) == 4 and place_parts[:2] == ["api", "places"] and place_parts[3] == "detail":
                    self._handle_place_detail(unquote(place_parts[2]), query)
                    return
                if len(place_parts) == 4 and place_parts[:2] == ["api", "places"] and place_parts[3] == "crowd":
                    self._handle_place_crowd(query)
                    return
                if len(place_parts) == 4 and place_parts[:2] == ["api", "places"] and place_parts[3] == "reviews":
                    self._handle_place_reviews(query)
                    return
                if len(place_parts) == 4 and place_parts[:2] == ["api", "places"] and place_parts[3] == "kakao":
                    self._handle_place_kakao(query)
                    return
                if len(place_parts) == 4 and place_parts[:2] == ["api", "places"] and place_parts[3] == "photos":
                    self._handle_place_photos(unquote(place_parts[2]), query)
                    return
                if len(place_parts) == 4 and place_parts[:2] == ["api", "places"] and place_parts[3] == "shorts":
                    self._handle_place_shorts(unquote(place_parts[2]))
                    return
                if path == "/api/courses":
                    self._handle_half_day_course(query)
                    return
                if path == "/api/badges":
                    user_id = self._required_user_id()
                    state.service.bootstrap_user(user_id)
                    self._send_json(HTTPStatus.OK, {"badges": state.repository.list_badges(user_id)})
                    return
                if path == "/api/notes":
                    user_id = self._required_user_id()
                    state.service.bootstrap_user(user_id)
                    self._send_json(HTTPStatus.OK, {"notes": state.repository.list_notes(user_id)})
                    return
                if path == "/api/ggumdori":
                    user_id = self._required_user_id()
                    state.service.bootstrap_user(user_id)
                    self._send_json(HTTPStatus.OK, state.repository.list_ggumdori(user_id))
                    return
                if path == "/api/naver-map/config":
                    # 변수 의미: 브라우저에서 Dynamic Map을 로드할 수 있는지 여부다.
                    dynamic_map_configured = bool(state.settings.naver_maps_key_id)
                    # 변수 의미: 서버 프록시가 NAVER REST API를 호출할 수 있는지 여부다.
                    rest_api_configured = bool(state.settings.naver_maps_key_id and state.settings.naver_maps_key)
                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "configured": dynamic_map_configured,
                            "dynamicMapConfigured": dynamic_map_configured,
                            "restApiConfigured": rest_api_configured,
                            "keyId": state.settings.naver_maps_key_id,
                            "restProxyEnabled": rest_api_configured,
                            "requiredEnv": ["NAVER_MAPS_API_KEY_ID", "NAVER_MAPS_API_KEY"],
                        },
                    )
                    return
                if path == "/api/object-storage/config":
                    self._send_json(HTTPStatus.OK, self._object_storage_client().status())
                    return
                if path == "/api/ocr/config":
                    self._send_json(HTTPStatus.OK, self._ocr_client().status())
                    return
                if path == "/api/naver-map/geocode":
                    self._handle_naver_geocode(query)
                    return
                if path == "/api/naver-map/reverse-geocode":
                    self._handle_naver_reverse_geocode(query)
                    return
                if path == "/api/naver-map/taxi-estimate":
                    self._handle_taxi_estimate(query)
                    return
                if path == "/api/tashu/stations":
                    self._handle_tashu_stations(query)
                    return
                if path == "/api/weather":
                    self._handle_weather(query)
                    return
            except PermissionError as error:
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "unauthorized", "message": str(error)})
                return
            except ValueError as error:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "bad_request", "message": str(error)})
                return
            except Exception as error:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "internal_error", "message": str(error)})
                return
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})

        def do_POST(self) -> None:
            """
            입력: POST 요청.
            출력: JSON API 응답.
            역할: 퀘스트 수락과 완료 요청을 라우팅한다.
            호출 예시: POST /api/quests/uqi_x/complete
            """
            # 변수 의미: 파싱된 요청 URL이다.
            parsed_url = urlparse(self.path)
            # 변수 의미: 요청 경로 토큰이다.
            path_parts = [part for part in parsed_url.path.split("/") if part]
            try:
                if path_parts == ["api", "auth", "demo-login"]:
                    # 변수 의미: demo-social 로그인 요청 본문이다.
                    payload = self._read_json_body()
                    self._send_json(HTTPStatus.OK, self._handle_demo_login(payload))
                    return
                if len(path_parts) == 4 and path_parts[:2] == ["api", "auth"] and path_parts[3] == "start":
                    # 변수 의미: OAuth 로그인 시작 요청 본문이다.
                    payload = self._read_json_body()
                    self._send_json(HTTPStatus.OK, self._handle_oauth_start(path_parts[2], payload))
                    return
                if path_parts == ["api", "auth", "oauth-code", "redeem"]:
                    # 변수 의미: OAuth callback 이후 앱 토큰 교환 요청 본문이다.
                    payload = self._read_json_body()
                    self._send_json(HTTPStatus.OK, self._handle_oauth_code_redeem(payload))
                    return
                if path_parts == ["api", "auth", "logout"]:
                    self._send_json(HTTPStatus.OK, self._handle_logout(self._read_json_body()))
                    return
                if path_parts == ["api", "auth", "signup"]:
                    self._send_json(HTTPStatus.OK, self._handle_signup(self._read_json_body()))
                    return
                if path_parts == ["api", "auth", "login"]:
                    self._send_json(HTTPStatus.OK, self._handle_password_login(self._read_json_body()))
                    return
                if path_parts == ["api", "auth", "transfer-code"]:
                    user_id = self._required_user_id()
                    self._send_json(HTTPStatus.OK, self._handle_transfer_code(user_id, self._read_json_body()))
                    return
                if path_parts == ["api", "auth", "transfer-code", "redeem"]:
                    self._send_json(HTTPStatus.OK, self._handle_transfer_redeem(self._read_json_body()))
                    return
                if path_parts == ["api", "auth", "review"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    if not is_test_account_nickname(self._read_json_body().get("code"), state.settings.review_account_code):
                        raise ValueError("심사용 코드가 맞지 않아요.")
                    self._send_json(HTTPStatus.OK, self._switch_to_review_account(user_id))
                    return
                if path_parts == ["api", "me", "nickname"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: 저장할 닉네임 요청 본문이다.
                    payload = self._read_json_body()
                    # 비밀 닉네임이면 지금 계정의 닉네임은 바꾸지 않고 격리 테스트 계정으로 전환한다.
                    if is_test_account_nickname(payload.get("nickname"), state.settings.test_account_nickname):
                        self._send_json(HTTPStatus.OK, self._switch_to_test_account())
                        return
                    if is_test_account_nickname(payload.get("nickname"), state.settings.review_account_code):
                        self._send_json(HTTPStatus.OK, self._switch_to_review_account(user_id))
                        return
                    self._send_json(
                        HTTPStatus.OK,
                        {"user": state.service.update_nickname(user_id, payload)},
                    )
                    return
                if path_parts == ["api", "me", "ggumdori"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: 대표 꿈돌이 식별자를 담은 요청 본문이다.
                    payload = self._read_json_body()
                    self._send_json(HTTPStatus.OK, state.service.select_ggumdori(user_id, payload))
                    return
                if path_parts == ["api", "me", "reset"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    if not user_id.startswith(TEAM_ACCOUNT_PREFIX):
                        raise ValueError("팀원용 심사 계정만 처음으로 되돌릴 수 있어요.")
                    state.repository.reset_user_records(user_id)
                    self._send_json(HTTPStatus.OK, self._switch_to_review_account(user_id))
                    return
                if path_parts == ["api", "me", "game-wins"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    state.service.bootstrap_user(user_id)
                    self._send_json(HTTPStatus.OK, state.service.add_game_wins(user_id, self._read_json_body()))
                    return
                if path_parts == ["api", "object-storage", "upload-url"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: Object Storage 업로드 URL 발급 요청 본문이다.
                    payload = self._read_json_body()
                    self._send_json(HTTPStatus.OK, self._handle_object_storage_upload_url(user_id, payload))
                    return
                if path_parts == ["api", "object-storage", "download-url"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: Object Storage 다운로드 URL 발급 요청 본문이다.
                    payload = self._read_json_body()
                    self._send_json(HTTPStatus.OK, self._handle_object_storage_download_url(user_id, payload))
                    return
                if path_parts == ["api", "ocr", "receipt"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: OCR 요청 본문이다.
                    payload = self._read_json_body()
                    self._send_json(HTTPStatus.OK, self._handle_receipt_ocr(user_id, payload))
                    return
                if len(path_parts) == 4 and path_parts[:2] == ["api", "quests"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: 사용자별 퀘스트 인스턴스 ID다.
                    instance_id = path_parts[2]
                    # 변수 의미: 퀘스트 액션 이름이다.
                    action = path_parts[3]
                    if action == "accept":
                        self._send_json(HTTPStatus.OK, state.service.accept_quest(user_id, instance_id))
                        return
                    if action == "abandon":
                        self._send_json(HTTPStatus.OK, state.service.abandon_quest(user_id, instance_id))
                        return
                    if action == "complete":
                        # 변수 의미: JSON 요청 본문이다.
                        payload = self._read_json_body()
                        # 변수 의미: 앞서 영수증을 무엇으로 확인했는지와 영수증 번호다. 글자 인식을 켜지 않았으면 위치만 본다.
                        receipt_match, receipt_id = (
                            read_receipt_proof(payload.get("receiptProof"), user_id, instance_id, state.settings.jwt_secret)
                            if self._ocr_client().is_configured() else (None, "")
                        )
                        self._send_json(HTTPStatus.OK, state.service.complete_quest(
                            user_id, instance_id, payload,
                            at_place=is_review_account(user_id), receipt_match=receipt_match, receipt_id=receipt_id,
                        ))
                        return
            except PermissionError as error:
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "unauthorized", "message": str(error)})
                return
            except OAuthStateError:
                self._send_json(
                    HTTPStatus.SERVICE_UNAVAILABLE,
                    {"error": "oauth_state_unavailable", "message": "로그인 상태 저장소에 연결할 수 없습니다."},
                )
                return
            except ValueError as error:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "bad_request", "message": str(error)})
                return
            except RuntimeError as error:
                self._send_json(HTTPStatus.SERVICE_UNAVAILABLE, {"error": "service_unavailable", "message": str(error)})
                return
            except Exception as error:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "internal_error", "message": str(error)})
                return
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})

        def do_PATCH(self) -> None:
            """
            입력: PATCH 요청.
            출력: JSON API 응답.
            역할: 현재 사용자의 관심사 또는 수첩 기록 내용을 수정한다.
            호출 예시: PATCH /api/notes/note_x
            """
            # 변수 의미: 파싱된 요청 URL이다.
            parsed_url = urlparse(self.path)
            # 변수 의미: 요청 경로 토큰이다.
            path_parts = [part for part in parsed_url.path.split("/") if part]
            try:
                if path_parts == ["api", "me", "preferences"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: 관심 카테고리 배열을 포함한 요청 본문이다.
                    payload = self._read_json_body()
                    # 변수 의미: 인증된 사용자 본인에게 저장한 관심사와 설정 여부다.
                    preference = state.service.update_preferences(user_id, payload)
                    self._send_json(HTTPStatus.OK, {"preference": preference})
                    return
                if len(path_parts) == 3 and path_parts[:2] == ["api", "notes"]:
                    # 변수 의미: 토큰에서 검증한 사용자 ID다.
                    user_id = self._required_user_id()
                    # 변수 의미: 수정할 수첩 기록 ID다.
                    note_id = path_parts[2]
                    # 변수 의미: 수첩 기록 수정 요청 본문이다.
                    payload = self._read_json_body()
                    # 변수 의미: 사용자 소유권 확인을 거친 수첩 기록 수정 결과다.
                    note = state.service.update_note_entry(user_id, note_id, payload)
                    if note is None:
                        self._send_json(HTTPStatus.NOT_FOUND, {"error": "note_not_found"})
                        return
                    self._send_json(HTTPStatus.OK, {"note": note})
                    return
            except PermissionError as error:
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "unauthorized", "message": str(error)})
                return
            except ValueError as error:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "bad_request", "message": str(error)})
                return
            except Exception as error:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "internal_error", "message": str(error)})
                return
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})

        def log_message(self, format: str, *args: Any) -> None:
            """
            입력: 표준 HTTP 로그 포맷과 인자.
            출력: 없음.
            역할: 기본 요청 로그를 간결하게 유지한다.
            호출 예시: self.log_message(\"%s\", \"ok\")
            """
            return

        def _health_payload(self) -> dict[str, Any]:
            """
            입력: 없음.
            출력: 헬스체크 응답 딕셔너리.
            역할: 앱 서버, DB, 캐시 상태를 확인한다.
            호출 예시: payload = self._health_payload()
            """
            return {
                "status": "ok",
                "service": "questbook-app-api",
                "database": {"ok": state.repository.is_healthy(), "engine": "postgresql"},
                "cache": {
                    "ok": state.cache.is_healthy(),
                    "engine": "redis",
                    "entries": state.cache.size(),
                    "ttlSeconds": state.cache.default_ttl_seconds,
                },
                "externalApis": {
                    "tourapi": state.service.tour_client.status(),
                    "objectStorage": self._object_storage_client().status(),
                    "ocr": self._ocr_client().status(),
                },
            }

        def _auth_providers_payload(self) -> dict[str, Any]:
            """
            입력: 없음.
            출력: 로그인 provider 설정 상태 응답.
            역할: 프런트가 사용할 수 있는 로그인 방식을 표시하게 한다.
            호출 예시: payload = self._auth_providers_payload()
            """
            # 변수 의미: 네이버 OAuth 자격증명 설정 여부다.
            naver_configured = bool(state.settings.naver_oauth_client_id and state.settings.naver_oauth_client_secret)
            # 변수 의미: 구글 OAuth 자격증명 설정 여부다.
            google_configured = bool(state.settings.google_oauth_client_id and state.settings.google_oauth_client_secret)
            return {
                "providers": [
                    {
                        "id": "demo-social",
                        "label": "데모 소셜 로그인",
                        "configured": True,
                        "description": "로컬 baseline 검증용 provider입니다.",
                    },
                    {"id": "naver", "label": "네이버", "configured": naver_configured},
                    {"id": "google", "label": "구글", "configured": google_configured},
                ]
            }

        def _required_user_id(self) -> str:
            """
            입력: HTTP 요청 헤더.
            출력: 서버가 사용할 사용자 ID.
            역할: Authorization Bearer 토큰을 검증하고 사용자 신원을 추출한다.
            호출 예시: user_id = self._required_user_id()
            """
            # 변수 의미: Authorization 헤더 값이다.
            authorization = self.headers.get("Authorization", "")
            if not authorization.startswith("Bearer "):
                raise PermissionError("Authorization Bearer token is required.")
            # 변수 의미: Bearer 접두사를 제거한 토큰 값이다.
            token = authorization.removeprefix("Bearer ").strip()
            try:
                # 변수 의미: 검증된 토큰 payload다.
                payload = verify_access_token(token, state.settings.jwt_secret)
            except ValueError as error:
                raise PermissionError(str(error)) from error
            if state.sessions is not None and state.sessions.is_revoked(token):
                raise PermissionError("logged out token")
            return str(payload["sub"])

        def _handle_logout(self, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: 로그아웃 요청 본문. guestId를 함께 보내면 그 게스트 ID도 다시 쓸 수 없게 한다.
            출력: 처리 결과.
            역할: 이미 새어 나간 토큰도 로그아웃한 순간부터 쓰지 못하게 한다.
            호출 예시: self._handle_logout({"guestId": "guest_x"})
            """
            user_id = self._required_user_id()
            # 변수 의미: 방금 검증한 토큰이다.
            token = self.headers.get("Authorization", "").removeprefix("Bearer ").strip()
            # 변수 의미: 만료까지 남은 초다.
            seconds_left = int(verify_access_token(token, state.settings.jwt_secret)["exp"] - time.time())
            # 변수 의미: 앞으로 막을 게스트 ID다. 남의 계정에 이어진 ID는 사용자 ID가 달라 지워지지 않는다.
            guest_id = payload.get("guestId")
            if isinstance(guest_id, str) and GUEST_ID_PATTERN.fullmatch(guest_id):
                state.repository.unlink_identity(user_id, "demo-social", guest_identity_key(guest_id))
            return {"ok": state.sessions is not None and state.sessions.revoke(token, seconds_left)}

        def _handle_transfer_code(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: 사용자 ID, 함께 옮길 기기 자료(data)를 담은 본문.
            출력: 다른 기기에 적을 코드와 유효 시간(초).
            역할: 홈 화면에 설치한 앱처럼 저장소가 나뉜 곳에서 같은 계정을 이어 쓰게 한다.
            호출 예시: self._handle_transfer_code("usr_x", {"data": {}})
            """
            if state.sessions is None:
                raise RuntimeError("지금은 기록을 옮길 수 없어요.")
            if state.repository.get_user(user_id)["accountType"] != "demo":
                # 소셜 계정은 다른 기기에서 그대로 로그인하면 된다.
                raise ValueError("transfer code is only for guest accounts.")
            data = payload.get("data")
            code = state.sessions.issue_transfer_code(user_id, data if isinstance(data, dict) else {})
            return {"code": code, "expiresInSeconds": TRANSFER_TTL_SECONDS}

        def _handle_transfer_redeem(self, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: 옮기기 코드를 담은 본문.
            출력: 새 access token, 이 기기의 새 게스트 ID, 함께 옮긴 자료.
            역할: 코드를 만든 사람의 계정에 이 기기를 하나 더 잇는다. 코드는 한 번만 쓸 수 있다.
            호출 예시: self._handle_transfer_redeem({"code": "ABCDE-FGHJK"})
            """
            saved = state.sessions.consume_transfer_code(payload.get("code")) if state.sessions else None
            if saved is None:
                return {"ok": False, "reason": "invalid_code"}
            # 변수 의미: 이 기기만 쓰는 새 게스트 ID다. 기존 기기의 ID를 베끼지 않아 따로 끊을 수 있다.
            guest_id = resolve_guest_id(None)
            user_id = str(saved["user_id"])
            user = state.repository.get_user(user_id)
            state.repository.link_user_account(
                user_id, "demo-social", guest_identity_key(guest_id), user["nickname"], None,
            )
            return {
                "ok": True,
                "accessToken": create_access_token(user_id, "demo-social", state.settings.jwt_secret),
                "tokenType": "Bearer",
                "provider": "demo-social",
                "guestId": guest_id,
                "user": user,
                "data": saved["data"],
            }

        def _object_storage_client(self) -> ObjectStorageClient:
            """
            입력: 없음.
            출력: Object Storage 클라이언트.
            역할: 테스트에서 주입한 클라이언트가 없으면 설정 기반 기본 클라이언트를 만든다.
            호출 예시: client = self._object_storage_client()
            """
            return state.object_storage or ObjectStorageClient(state.settings)

        def _ocr_client(self) -> OcrClient:
            """
            입력: 없음.
            출력: OCR 클라이언트.
            역할: 테스트에서 주입한 클라이언트가 없으면 설정 기반 기본 클라이언트를 만든다.
            호출 예시: client = self._ocr_client()
            """
            return state.ocr or OcrClient(state.settings)

        def _handle_demo_login(self, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: demo-social 로그인 요청 본문.
            출력: access token과 사용자 상태.
            역할: 소셜 로그인 없이 시작하는 사용자에게 저마다 다른 체험 계정을 주고, 같은 기기는 쓰던 계정으로 되돌린다.
            호출 예시: response = self._handle_demo_login({\"ageConfirmed\": True, ...})
            """
            # 변수 의미: 만 14세 이상 확인 여부다.
            age_confirmed = bool(payload.get("ageConfirmed"))
            # 변수 의미: 개인정보 수집·이용 동의 여부다.
            privacy_consent = bool(payload.get("privacyConsent"))
            # 변수 의미: 위치정보 수집·이용 동의 여부다.
            location_consent = bool(payload.get("locationConsent"))
            if not age_confirmed:
                raise ValueError("만 14세 이상 확인이 필요합니다.")
            if not privacy_consent or not location_consent:
                raise ValueError("개인정보와 위치정보 수집·이용 동의가 필요합니다.")

            # 변수 의미: 이 기기가 쓰던 게스트 ID 또는 새로 발급한 게스트 ID다.
            guest_id = resolve_guest_id(payload.get("guestId"))
            # 변수 의미: demo 사용자 표시 이름이다.
            display_name = str(payload.get("displayName") or "꼬마 탐험가")
            # 변수 의미: 게스트마다 하나씩 갖는 baseline 사용자 ID다.
            user_id = state.repository.find_or_create_identity(
                "demo-social", guest_identity_key(guest_id), display_name, None,
            )
            # 변수 의미: 저장된 사용자 동의 상태다.
            consent = state.repository.record_user_consent(
                user_id=user_id,
                age_confirmed=age_confirmed,
                privacy_consent=privacy_consent,
                location_consent=location_consent,
                consent_version="baseline-2026-07",
            )
            # 변수 의미: 서명된 access token이다.
            access_token = create_access_token(user_id, "demo-social", state.settings.jwt_secret)
            return {
                "accessToken": access_token,
                "tokenType": "Bearer",
                "provider": "demo-social",
                "guestId": guest_id,
                "user": state.repository.get_user(user_id),
                "consent": consent,
            }

        def _client_address(self) -> str:
            """
            입력: 없음.
            출력: 접속한 곳의 주소.
            역할: 게이트웨이가 알려 준 주소로 시도 횟수를 나눠 센다. 앱 API는 게이트웨이만 부를 수 있다.
            호출 예시: address = self._client_address()
            """
            return self.headers.get("X-Questbook-Client", "") or self.client_address[0]

        @staticmethod
        def _has_all_consents(payload: dict[str, Any]) -> bool:
            """
            입력: 요청 본문.
            출력: 만 14세 이상, 개인정보, 위치정보에 모두 동의했는지 여부.
            역할: 동의 없이 계정을 만들지 않게 한다.
            호출 예시: self._has_all_consents(payload)
            """
            return all(payload.get(name) is True for name in ("ageConfirmed", "privacyConsent", "locationConsent"))

        def _handle_signup(self, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: 아이디, 비밀번호, 동의를 담은 본문. 체험 계정으로 들어와 있으면 그 토큰과 guestId도 받는다.
            출력: access token과 사용자. 만들 수 없으면 ok=False와 이유.
            역할: 아이디 계정을 만든다. 체험 계정이면 기록을 그대로 두고 아이디만 잇는다.
            호출 예시: self._handle_signup({"loginId": "daejeon01", "password": "...", "ageConfirmed": True, ...})
            """
            # 변수 의미: 아이디를 이을 체험 계정이다. 로그인하지 않고 가입하면 빈 문자열이다.
            guest_user_id = self._required_user_id() if self.headers.get("Authorization") else ""
            if guest_user_id:
                if is_review_account(guest_user_id) or guest_user_id == TEST_ACCOUNT_USER_ID:
                    return {"ok": False, "reason": "not_available"}
                if state.repository.get_user(guest_user_id)["accountType"] != "demo":
                    return {"ok": False, "reason": "already_member"}
            elif not self._has_all_consents(payload):
                return {"ok": False, "reason": "consent_required"}
            login_id = normalize_login_id(payload.get("loginId"))
            password = payload.get("password")
            if not is_valid_login_id(login_id):
                return {"ok": False, "reason": "invalid_id"}
            if not is_valid_password(password, login_id):
                return {"ok": False, "reason": "invalid_password"}
            if state.sessions is None:
                raise RuntimeError("지금은 가입할 수 없어요.")
            if not state.sessions.take_attempts({f"signup:{self._client_address()}": SIGNUP_ATTEMPTS_PER_CLIENT}):
                return {"ok": False, "reason": "too_many_attempts"}
            user_id = guest_user_id or make_id("usr")
            # 심사용 아이디는 이미 쓰는 아이디와 똑같이 답한다.
            if login_id in {review_id for review_id, _ in review_logins(state.settings).values()} or not state.repository.create_password_account(
                user_id, login_id, hash_password(password),
            ):
                return {"ok": False, "reason": "id_taken"}
            if guest_user_id:
                # 이제 비밀번호로 들어오므로, 이 기기에서 "로그인 없이 시작"으로는 같은 계정이 열리지 않게 한다.
                guest_id = payload.get("guestId")
                if isinstance(guest_id, str) and GUEST_ID_PATTERN.fullmatch(guest_id):
                    state.repository.unlink_identity(user_id, "demo-social", guest_identity_key(guest_id))
            else:
                state.repository.record_user_consent(user_id, True, True, True, "baseline-2026-07")
            return self._password_session(user_id)

        def _handle_password_login(self, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: 아이디와 비밀번호를 담은 본문. 심사용 계정은 처음 쓰는 기기에서 동의와 guestId도 함께 받는다.
            출력: access token과 사용자. 들어갈 수 없으면 ok=False와 이유.
            역할: 아이디가 없는지 비밀번호가 틀렸는지 구분해 알리지 않고, 되풀이해 맞혀 보는 것을 막는다.
            호출 예시: self._handle_password_login({"loginId": "daejeon01", "password": "..."})
            """
            if state.sessions is None:
                raise RuntimeError("지금은 로그인할 수 없어요.")
            login_id = normalize_login_id(payload.get("loginId"))
            password = payload.get("password")
            client = self._client_address()
            # 변수 의미: 로그인에 성공하면 지울 횟수다. 한 곳에서 한 모든 시도는 지우지 않는다.
            own_attempts = {f"id-client:{login_id}:{client}": LOGIN_ATTEMPTS_PER_ID_AND_CLIENT}
            # 심사용 아이디는 공모전이 형식을 공개해 누구나 짐작할 수 있다. 남이 일부러 틀려 심사위원까지 막지 못하게 한 곳의 시도만 센다.
            if login_id not in {review_id for review_id, _ in review_logins(state.settings).values()}:
                own_attempts[f"id:{login_id}"] = LOGIN_ATTEMPTS_PER_ID
            if not state.sessions.take_attempts({**own_attempts, f"client:{client}": LOGIN_ATTEMPTS_PER_CLIENT}):
                return {"ok": False, "reason": "too_many_attempts"}
            review_login = find_review_login(login_id, password, state.settings)
            if review_login:
                state.sessions.forget_attempts(list(own_attempts))
                return self._open_review_login(payload, review_login)
            account = state.repository.find_password_account(login_id)
            if not verify_password(password, account[1] if account else None) or account is None:
                return {"ok": False, "reason": "invalid_credentials"}
            state.sessions.forget_attempts(list(own_attempts))
            return self._password_session(account[0])

        def _password_session(self, user_id: str) -> dict[str, Any]:
            """
            입력: 아이디와 비밀번호를 확인한 사용자 ID.
            출력: access token과 사용자 상태.
            역할: 가입과 로그인이 같은 모양으로 답하게 한다.
            호출 예시: return self._password_session("usr_x")
            """
            return {
                "ok": True,
                "accessToken": create_access_token(user_id, "password", state.settings.jwt_secret),
                "tokenType": "Bearer",
                "provider": "password",
                "user": state.repository.ensure_user(user_id),
            }

        def _open_review_login(self, payload: dict[str, Any], review_login: str) -> dict[str, Any]:
            """
            입력: 심사용 아이디와 비밀번호가 맞은 로그인 본문, 맞은 로그인의 이름("review" 또는 "team").
            출력: 심사용 계정 토큰과 이 기기를 알아볼 guestId. 이 기기에서 동의한 적이 없으면 ok=False.
            역할: 여러 심사위원이 같은 아이디를 써도 기기마다 따로 시작하고, 같은 기기는 이어서 보게 한다.
            호출 예시: return self._open_review_login(payload, "review")
            """
            guest_id = resolve_guest_id(payload.get("guestId"))
            # 변수 의미: 심사용 계정을 정하는 값이다. 게스트 ID 원문 대신 해시를 쓴다.
            device_key = guest_identity_key(guest_id)
            review_id = team_account_id(device_key) if review_login == "team" else review_account_id(device_key)
            if not self._has_all_consents(payload) and not state.repository.get_user_consent(review_id)["ready"]:
                return {"ok": False, "reason": "consent_required"}
            return {"ok": True, **self._switch_to_review_account(review_id), "guestId": guest_id}

        def _switch_to_test_account(self) -> dict[str, Any]:
            """
            입력: 없음. 호출 전에 요청자가 로그인(동의 완료) 상태이고 비밀 닉네임이 맞는지 확인했어야 한다.
            출력: 테스트 계정 access token과 사용자 상태.
            역할: 모든 꿈돌이·뱃지가 해금된 격리 테스트 계정을 준비(없으면 생성)하고 그 계정 토큰을 준다.
                  요청자의 원래 계정(공용 체험 계정 포함)은 전혀 바꾸지 않는다. 몇 번을 불러도 같은 계정이다.
            호출 예시: response = self._switch_to_test_account()
            """
            state.repository.ensure_user(TEST_ACCOUNT_USER_ID)
            state.repository.record_user_consent(
                user_id=TEST_ACCOUNT_USER_ID,
                age_confirmed=True,
                privacy_consent=True,
                location_consent=True,
                consent_version="baseline-2026-07",
            )
            state.repository.unlock_everything_for_testing(TEST_ACCOUNT_USER_ID)
            # 변수 의미: 표시용 닉네임으로 저장한 테스트 계정 프로필이다.
            user = state.repository.update_nickname(TEST_ACCOUNT_USER_ID, TEST_ACCOUNT_DISPLAY_NICKNAME)
            return {
                "accessToken": create_access_token(TEST_ACCOUNT_USER_ID, "test-account", state.settings.jwt_secret),
                "tokenType": "Bearer",
                "provider": "test-account",
                "user": user,
            }

        def _switch_to_review_account(self, user_id: str) -> dict[str, Any]:
            """
            입력: 지금 로그인한 사용자 ID. 호출 전에 심사용 코드가 맞는지 확인했어야 한다.
            출력: 심사용 계정 access token과 사용자 상태.
            역할: 기기마다 예시 기록이 조금 채워진 심사용 계정을 준다. 같은 기기는 쓰던 심사용 계정으로 돌아간다.
            호출 예시: response = self._switch_to_review_account("usr_x")
            """
            review_id = user_id if is_review_account(user_id) else review_account_id(user_id)
            state.repository.ensure_user(review_id)
            state.repository.record_user_consent(
                user_id=review_id,
                age_confirmed=True,
                privacy_consent=True,
                location_consent=True,
                consent_version="baseline-2026-07",
            )
            state.repository.update_nickname(review_id, REVIEW_ACCOUNT_DISPLAY_NICKNAME)
            state.service.fill_review_account(review_id)
            return {
                "accessToken": create_access_token(review_id, "review-account", state.settings.jwt_secret),
                "tokenType": "Bearer",
                "provider": "review-account",
                "user": {
                    **state.repository.get_user(review_id),
                    "isReviewAccount": True,
                    "isTeamAccount": review_id.startswith(TEAM_ACCOUNT_PREFIX),
                },
            }

        def _provider_credentials(self, provider: str) -> tuple[str, str]:
            """
            입력: provider 이름.
            출력: (client_id, client_secret) 튜플.
            역할: 설정에서 provider 자격증명을 읽고 없으면 예외를 던진다.
            호출 예시: client_id, client_secret = self._provider_credentials("naver")
            """
            if provider == "naver":
                # 변수 의미: 네이버 자격증명이다.
                credentials = (state.settings.naver_oauth_client_id, state.settings.naver_oauth_client_secret)
            elif provider == "google":
                # 변수 의미: 구글 자격증명이다.
                credentials = (state.settings.google_oauth_client_id, state.settings.google_oauth_client_secret)
            else:
                raise ValueError("unsupported_provider")
            if not credentials[0] or not credentials[1]:
                raise ValueError(f"{provider} login is not configured")
            return credentials

        def _handle_oauth_start(self, provider: str, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: provider 이름과 동의 3항목 본문.
            출력: authorizeUrl을 담은 딕셔너리.
            역할: 동의를 검증하고 state 발급 후 인가 URL을 만든다.
            호출 예시: response = self._handle_oauth_start("naver", payload)
            """
            if not oauth_client.is_supported_provider(provider):
                raise ValueError("unsupported provider")
            # 변수 의미: provider client ID다(secret은 콜백에서 사용).
            client_id, _client_secret = self._provider_credentials(provider)
            # 변수 의미: 동의 3항목 값이다.
            consent = {
                "age": bool(payload.get("ageConfirmed")),
                "privacy": bool(payload.get("privacyConsent")),
                "location": bool(payload.get("locationConsent")),
            }
            if not consent["age"]:
                raise ValueError("만 14세 이상 확인이 필요합니다.")
            if not consent["privacy"] or not consent["location"]:
                raise ValueError("개인정보와 위치정보 수집·이용 동의가 필요합니다.")
            # 변수 의미: 브라우저 세션에 저장해 callback에서 확인할 nonce다.
            browser_nonce = str(payload.get("oauthNonce") or "").strip()
            if not is_safe_oauth_nonce(browser_nonce):
                raise ValueError("invalid oauth nonce")
            # 변수 의미: provider 콜백 redirect_uri다.
            redirect_uri = f"{state.settings.public_base_url}/api/auth/{provider}/callback"
            # 변수 의미: 발급한 단회 state 값이다.
            issued_state = state.oauth_state.issue(provider, redirect_uri, consent, browser_nonce)
            return {"authorizeUrl": oauth_client.build_authorize_url(provider, client_id, issued_state, redirect_uri)}

        def _handle_oauth_callback(self, provider: str, query: dict[str, list[str]]) -> None:
            """
            입력: provider 이름과 콜백 쿼리.
            출력: 브라우저용 HTML 브리지 응답.
            역할: state 검증, 코드 교환, 사용자 식별, 토큰 발급을 수행한다.
            호출 예시: self._handle_oauth_callback("naver", query)
            """
            try:
                if not oauth_client.is_supported_provider(provider):
                    raise ValueError("unsupported_provider")
                # 변수 의미: provider 자격증명이다.
                client_id, client_secret = self._provider_credentials(provider)
                # 변수 의미: 콜백 state 값이다.
                returned_state = first_query_value(query, "state")
                if not returned_state:
                    raise ValueError("missing_code_or_state")
                # 변수 의미: 소비한 state 부수 정보다.
                state_payload = state.oauth_state.consume(returned_state)
                if state_payload is None or state_payload.get("provider") != provider:
                    raise ValueError("invalid_state")
                # 변수 의미: provider가 콜백으로 돌려준 OAuth 오류 코드다.
                provider_error = first_query_value(query, "error")
                if provider_error:
                    raise ValueError("provider_denied")
                # 변수 의미: 콜백 인가 코드다.
                code = first_query_value(query, "code")
                if not code:
                    raise ValueError("missing_code_or_state")
                # 변수 의미: 로그인 시작 때 사용한 redirect_uri다.
                redirect_uri = str(state_payload.get("redirect_uri", ""))
                # 변수 의미: 로그인 시작 브라우저와 callback 브라우저를 묶는 nonce다.
                browser_nonce = str(state_payload.get("browser_nonce") or "")
                if not is_safe_oauth_nonce(browser_nonce):
                    raise ValueError("invalid_state")
                # 변수 의미: provider access token이다.
                access_token = oauth_client.exchange_code(
                    provider,
                    client_id,
                    client_secret,
                    code,
                    returned_state,
                    redirect_uri,
                )
                # 변수 의미: 정규화된 provider 프로필이다.
                profile = oauth_client.fetch_profile(provider, access_token)
                if not profile["provider_user_id"]:
                    raise ValueError("empty_profile")
                # 변수 의미: baseline 사용자 ID다.
                user_id = state.repository.find_or_create_identity(
                    provider,
                    profile["provider_user_id"],
                    profile["display_name"] or None,
                    profile["email"] or None,
                )
                # 변수 의미: 저장했던 동의 정보다.
                consent = state_payload.get("consent", {})
                state.repository.record_user_consent(
                    user_id=user_id,
                    age_confirmed=bool(consent.get("age")),
                    privacy_consent=bool(consent.get("privacy")),
                    location_consent=bool(consent.get("location")),
                    consent_version="baseline-2026-07",
                )
                # 변수 의미: 프런트가 앱 토큰으로 교환할 단회 코드다.
                login_code = state.oauth_state.issue_login_code(user_id, provider, browser_nonce)
                self._send_oauth_bridge(f"/#oauth_code={quote(login_code)}")
            except Exception as error:
                # 변수 의미: 프런트에 전달할 안전한 오류 코드다.
                safe_error_code = self._safe_error_code(error)
                # 변수 의미: 운영 감시에서 서버성 실패를 구분하기 위한 HTTP 상태다.
                status = HTTPStatus.OK if safe_error_code != "login_failed" else HTTPStatus.INTERNAL_SERVER_ERROR
                print(f"OAuth callback failed: {safe_error_code}")
                self._send_oauth_bridge(f"/#oauth_error={quote(safe_error_code)}", status)

        def _handle_oauth_code_redeem(self, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: OAuth callback에서 받은 단회 코드와 브라우저 nonce.
            출력: 앱 access token 응답.
            역할: callback HTML에 JWT를 담지 않고 같은 브라우저 세션에서만 토큰을 교환한다.
            호출 예시: response = self._handle_oauth_code_redeem(payload)
            """
            # 변수 의미: callback fragment에서 받은 단회 코드다.
            login_code = str(payload.get("oauthCode") or "").strip()
            # 변수 의미: 브라우저 sessionStorage에서 읽은 nonce다.
            browser_nonce = str(payload.get("oauthNonce") or "").strip()
            if not login_code or not is_safe_oauth_nonce(browser_nonce):
                raise ValueError("invalid oauth code")
            # 변수 의미: 소비한 단회 코드 payload다.
            code_payload = state.oauth_state.consume_login_code(login_code)
            if code_payload is None or code_payload.get("browser_nonce") != browser_nonce:
                raise ValueError("invalid oauth code")
            # 변수 의미: baseline 사용자 ID다.
            user_id = str(code_payload.get("user_id") or "")
            # 변수 의미: 로그인 provider 이름이다.
            provider = str(code_payload.get("provider") or "")
            if not user_id or not oauth_client.is_supported_provider(provider):
                raise ValueError("invalid oauth code")
            # 변수 의미: 서명된 baseline access token이다.
            app_token = create_access_token(user_id, provider, state.settings.jwt_secret)
            return {"accessToken": app_token, "tokenType": "Bearer", "provider": provider}

        def _handle_object_storage_upload_url(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: 사용자 ID와 업로드 URL 요청 본문.
            출력: Object Storage presigned POST 정보.
            역할: 사진 파일을 앱 서버 경유 없이 비공개 버킷으로 올릴 수 있게 한다.
            호출 예시: response = self._handle_object_storage_upload_url("usr_x", payload)
            """
            # 변수 의미: 업로드 목적이다.
            purpose = str(payload.get("purpose") or "")
            # 변수 의미: 브라우저가 업로드할 이미지 Content-Type이다.
            content_type = str(payload.get("contentType") or "")
            # 변수 의미: 퀘스트 증빙일 때 연결할 사용자별 퀘스트 인스턴스 ID다.
            quest_instance_id = str(payload.get("questInstanceId") or "")
            return self._object_storage_client().create_presigned_upload(
                user_id=user_id,
                purpose=purpose,
                content_type=content_type,
                quest_instance_id=quest_instance_id,
            )

        def _handle_object_storage_download_url(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: 사용자 ID와 다운로드 URL 요청 본문.
            출력: Object Storage presigned GET 정보.
            역할: 본인 prefix에 저장된 사진을 과거 기록 확인이나 공유 직전에만 읽게 한다.
            호출 예시: response = self._handle_object_storage_download_url("usr_x", payload)
            """
            # 변수 의미: 읽을 Object Storage 객체 키다.
            object_key = str(payload.get("objectKey") or "")
            return self._object_storage_client().create_presigned_download(user_id, object_key)

        def _handle_receipt_ocr(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
            """
            입력: 사용자 ID, {"questInstanceId", "imageData"(Base64로 바꾼 JPEG 또는 PNG)}.
            출력: 항목별 대조 결과와, 모두 맞았을 때 완료 요청에 붙일 receiptProof.
            역할: 영수증의 상호명, 결제 시간, 금액을 퀘스트 장소와 대조한다. 사진과 읽은 글자는 저장하지 않는다.
            호출 예시: response = self._handle_receipt_ocr("usr_x", payload)
            """
            instance_id = str(payload.get("questInstanceId") or "").strip()
            image, image_format = decode_receipt_image(payload.get("imageData"))
            instance = state.service.find_receipt_quest(user_id, instance_id)
            if not receipt_quota.take(user_id):
                raise ValueError("오늘은 영수증을 더 확인할 수 없어요. 내일 다시 올려 주세요.")
            text = self._ocr_client().extract_text(image, image_format)
            requirement_check = check_receipt(
                instance["place_name"], (instance.get("place_snapshot") or {}).get("address", ""), text,
            )
            proof = (
                sign_receipt(
                    user_id, instance_id, requirement_check["matchedBy"], receipt_identity(text), state.settings.jwt_secret,
                )
                if requirement_check["passed"] else ""
            )
            # 완료 단추를 누르기 전에 미리 알린다. 심사용 계정은 같은 예시 영수증을 되풀이해 쓴다.
            if proof and not is_review_account(user_id) and state.repository.is_receipt_used(proof.split(".")[1]):
                requirement_check = {
                    "passed": False, "matchedBy": "",
                    "checks": [*requirement_check["checks"], {"name": "reuse", "passed": False, "reason": "already_used"}],
                }
                proof = ""
            return {"requirementCheck": requirement_check, "receiptProof": proof}

        def _safe_error_code(self, error: Exception) -> str:
            """
            입력: 콜백 처리 중 발생한 예외.
            출력: 프런트에 노출할 짧은 오류 코드.
            역할: 상세 예외 메시지 대신 안전한 코드만 전달한다.
            호출 예시: code = self._safe_error_code(error)
            """
            # 변수 의미: 프런트에 노출을 허용하는 오류 코드 집합이다.
            known = {
                "unsupported_provider",
                "missing_code_or_state",
                "invalid_state",
                "empty_profile",
                "provider_denied",
            }
            # 변수 의미: 예외 메시지다.
            message = str(error).strip()
            return message if message in known else "login_failed"

        def _send_oauth_bridge(self, target: str, status: HTTPStatus = HTTPStatus.OK) -> None:
            """
            입력: 브라우저가 이동할 fragment 포함 경로.
            출력: 자동 이동 HTML 응답.
            역할: 단회 코드 또는 오류를 URL fragment로 프런트에 전달한다.
            호출 예시: self._send_oauth_bridge("/#oauth_code=...")
            """
            # 변수 의미: 자동 이동 스크립트다.
            script = f"location.replace({json.dumps(target)})"
            self._send_oauth_html(script, status)

        def _send_oauth_html(self, script: str, status: HTTPStatus) -> None:
            """
            입력: 브라우저에서 실행할 스크립트와 HTTP 상태.
            출력: 자동 이동 HTML 응답.
            역할: OAuth callback 응답에 wildcard CORS 없이 no-store 보안 헤더를 붙인다.
            호출 예시: self._send_oauth_html(script, HTTPStatus.OK)
            """
            # 변수 의미: 자동 이동 스크립트를 담은 HTML 본문이다.
            html = (
                '<!doctype html><meta charset="utf-8">'
                "<title>로그인 처리 중</title>"
                f"<script>{script}</script>"
                "<noscript>로그인을 완료하려면 자바스크립트를 켜세요.</noscript>"
            )
            # 변수 의미: HTML 응답 본문 바이트다.
            body = html.encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _handle_place_detail(self, content_id: str, query: dict[str, list[str]]) -> None:
            """
            입력: TourAPI contentId와 쿼리 파라미터(contentTypeId, lang, lat, lng).
            출력: 없음. 장소 상세 JSON 응답을 직접 전송한다.
            역할: TourAPI 언어별 매칭을 우선 쓰고, 실패하면 Papago 기계번역으로 폴백한다.
            호출 예시: GET /api/places/126508/detail?lang=eng&lat=36.367&lng=127.388
            """
            if not content_id:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "content_id is required."})
                return
            content_type_id = first_query_value(query, "contentTypeId")
            language = first_query_value(query, "lang", "kor")
            latitude = parse_optional_float_query(query, "lat")
            longitude = parse_optional_float_query(query, "lng")
            detail = state.service.tour_client.fetch_localized_detail(
                content_id, content_type_id, language, latitude, longitude,
            )
            # 예시 장소는 국문 이름만 들고 있으므로 저장해 둔 언어별 이름으로 바꾼다.
            if detail.get("source") == "fallback" and detail.get("title"):
                translate_recommendation_texts(
                    {"recommendations": [{"place": detail}]}, state.repository, language,
                )
            if not detail.get("translationAvailable", True) and language != "kor" and state.translation is not None:
                translated_text, machine_translated = state.translation.translate_description(
                    content_id, detail.get("description", ""), language,
                )
                detail["description"] = translated_text
                detail["machineTranslated"] = machine_translated
                # 변수 의미: 편의 정보 값이다. "이용 시간"처럼 자유 문장인 값은 프런트 사전
                # (UI_STRINGS_EN)의 고정 단어 치환만으로는 못 잡으므로, description과 같은
                # 방식으로(콘텐츠ID+필드 단위 Redis 캐시) 번역해 섞인 텍스트가 남지 않게 한다.
                amenities = detail.get("amenities")
                if isinstance(amenities, list):
                    for amenity in amenities:
                        if not isinstance(amenity, dict) or not amenity.get("value"):
                            continue
                        translated_value, value_machine_translated = state.translation.translate_description(
                            f"{content_id}:amenity:{amenity.get('key', '')}", amenity["value"], language,
                        )
                        amenity["value"] = translated_value
                        detail["machineTranslated"] = detail["machineTranslated"] or value_machine_translated
            else:
                detail["machineTranslated"] = False
            # 변수 의미: Odii 오디오 가이드 대본이다. Odii는 언어 파라미터 없이 국문 전용으로만
            # 조회하므로(find_audio_guide의 langCode="ko" 고정), EngService2 매칭 성공 여부와
            # 무관하게 항상 국문이다 — translationAvailable 분기와 별개로 매번 번역이 필요하다.
            audio_guide = detail.get("audioGuide")
            if isinstance(audio_guide, dict) and language != "kor" and state.translation is not None:
                for field_name in ("title", "audioTitle", "script"):
                    if not audio_guide.get(field_name):
                        continue
                    translated_field, field_machine_translated = state.translation.translate_description(
                        f"{content_id}:audioGuide:{field_name}", audio_guide[field_name], language,
                    )
                    audio_guide[field_name] = translated_field
                    detail["machineTranslated"] = detail.get("machineTranslated", False) or field_machine_translated
            self._send_json(HTTPStatus.OK, detail)

        def _handle_naver_geocode(self, query: dict[str, list[str]]) -> None:
            """
            입력: 주소 검색어가 포함된 쿼리 딕셔너리.
            출력: NAVER에서 받은 JSON Geocoding 응답.
            역할: 브라우저 주소 검색을 서버 프록시로 처리해 REST API Key를 숨긴다.
            호출 예시: GET /api/naver-map/geocode?query=대전역
            """
            # 변수 의미: Geocoding에 사용할 주소 텍스트다.
            query_text = first_query_value(query, "query")
            if not query_text:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "query is required."})
                return

            # 변수 의미: 요청된 응답 언어다.
            language = first_query_value(query, "language", "kor").lower()
            if language not in ALLOWED_GEOCODE_LANGUAGES:
                language = "kor"

            # 상호명과 장소명은 지역 검색으로 먼저 찾는다. Geocoding은 정형 주소만 맞춰 "성심당 본점"이나
            # "시청역"을 못 찾는다. 도로명주소를 적었으면 엉뚱한 가게 대신 그 주소를 찾는다.
            # 키가 없거나 결과가 없으면 조용히 Geocoding으로 넘어간다.
            if state.naver_local is not None and parse_road_address(query_text) is None:
                addresses = state.naver_local.search(query_text)
                if addresses:
                    # 변수 의미: 지역검색은 언어 파라미터가 없어 상호명·주소가 항상 국문으로 온다.
                    # 영문 모드에서는 화면에 보이는 필드만 기계번역한다.
                    if language == "eng" and state.translation is not None:
                        for address in addresses:
                            for field_name in ("label", "roadAddress", "jibunAddress"):
                                original_value = address[field_name]
                                if original_value:
                                    address[field_name], _machine_translated = state.translation.translate_description(
                                        f"geocode:{field_name}:{original_value}", original_value, language,
                                    )
                    self._send_json(HTTPStatus.OK, {"status": "OK", "addresses": addresses, "source": "localSearch"})
                    return

            # 변수 의미: Geocoding 요청 파라미터다.
            upstream_params: dict[str, Any] = {
                "query": query_text,
                "language": language,
                "page": parse_int_query(query, "page", 1, 1, 1000),
                "count": parse_int_query(query, "count", 5, 1, 100),
            }
            # 변수 의미: 선택적으로 전달할 근접 좌표다.
            coordinate = normalize_coordinate_pair(first_query_value(query, "coordinate"))
            if coordinate:
                upstream_params["coordinate"] = coordinate

            self._forward_naver_json_response(NAVER_GEOCODE_PATH, upstream_params)

        def _handle_nearby_shops(self, query: dict[str, list[str]]) -> None:
            """
            입력: 위도와 경도(lat, lng), 쉼표로 구분한 추천 분류(theme)가 담긴 쿼리.
            출력: 없음. 그 동네 이름과 네이버에서 찾은 가게 JSON을 직접 전송한다.
            역할: 관광공사 목록에 없는 동네 가게를 보탠다. 로그인한 사용자에게만 주고 결과는 저장하지 않는다.
            호출 예시: GET /api/places/nearby-shops?lat=36.375&lng=127.3917&theme=food,bread
            """
            self._required_user_id()
            latitude = parse_required_float(first_query_value(query, "lat"), "lat", -90.0, 90.0)
            longitude = parse_required_float(first_query_value(query, "lng"), "lng", -180.0, 180.0)
            themes = [theme for theme in first_query_value(query, "theme").split(",") if theme]
            area = find_daejeon_area(state.settings, latitude, longitude)
            shops = state.naver_local.search_nearby(area, themes) if state.naver_local is not None else []
            self._send_json(HTTPStatus.OK, {"area": area, "shops": shops})

        def _handle_naver_reverse_geocode(self, query: dict[str, list[str]]) -> None:
            """
            입력: 위도와 경도가 포함된 쿼리 딕셔너리.
            출력: NAVER에서 받은 JSON Reverse Geocoding 응답.
            역할: 좌표를 법정동, 행정동, 도로명 주소 데이터로 변환한다.
            호출 예시: GET /api/naver-map/reverse-geocode?lat=36.327&lng=127.427
            """
            try:
                # 변수 의미: Reverse Geocoding에 사용할 위도 값이다.
                latitude = parse_required_float(first_query_value(query, "lat"), "lat", -90.0, 90.0)
                # 변수 의미: Reverse Geocoding에 사용할 경도 값이다.
                longitude = parse_required_float(first_query_value(query, "lng"), "lng", -180.0, 180.0)
            except ValueError as error:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(error)})
                return

            # 변수 의미: 요청된 Reverse Geocoding orders 값이다.
            orders = first_query_value(query, "orders", "roadaddr,addr,admcode,legalcode")
            # 변수 의미: 검증된 Reverse Geocoding order 값 목록이다.
            validated_orders = [order for order in orders.split(",") if order in ALLOWED_REVERSE_ORDERS]
            if not validated_orders:
                validated_orders = ["roadaddr", "addr", "admcode", "legalcode"]

            # 변수 의미: Reverse Geocoding 요청 파라미터다.
            upstream_params = {
                "request": "coordsToaddr",
                "coords": f"{longitude:.7f},{latitude:.7f}",
                "sourcecrs": "epsg:4326",
                "orders": ",".join(validated_orders),
                "output": "json",
            }
            self._forward_naver_json_response(NAVER_REVERSE_GEOCODE_PATH, upstream_params)

        def _handle_place_crowd(self, query: dict[str, list[str]]) -> None:
            """
            입력: 국문 장소명(name)과 국문 주소(address)가 담긴 쿼리.
            출력: 없음. 일주일 혼잡 예보 JSON을 직접 전송한다.
            역할: 집중률 API에는 contentId가 없어 이름과 주소의 구로 찾는다. 자료가 없으면
                  추측하지 않고 available=false를 돌려준다.
            호출 예시: GET /api/places/126508/crowd?name=한밭수목원&address=대전광역시 서구 둔산대로 169
            """
            if state.crowding is None:
                self._send_json(HTTPStatus.OK, {"available": False, "reason": "not_configured", "days": []})
                return
            self._send_json(HTTPStatus.OK, state.crowding.fetch_forecast(
                first_query_value(query, "name"), first_query_value(query, "address"),
            ))

        def _handle_place_reviews(self, query: dict[str, list[str]]) -> None:
            """
            입력: 국문 장소명(name)이 담긴 쿼리.
            출력: 없음. 네이버 블로그 후기 JSON을 직접 전송한다.
            역할: 네이버 호출 한도를 아무나 쓰지 못하게 로그인한 사용자에게만 후기를 준다.
            호출 예시: GET /api/places/2788044/reviews?name=성심당 본점
            """
            self._required_user_id()
            if state.blog_reviews is None:
                self._send_json(HTTPStatus.OK, {"available": False, "reason": "not_configured", "items": []})
                return
            self._send_json(HTTPStatus.OK, state.blog_reviews.fetch_reviews(first_query_value(query, "name")))

        def _handle_place_kakao(self, query: dict[str, list[str]]) -> None:
            """
            입력: 국문 장소명(name)과 좌표(lat, lng)가 담긴 쿼리.
            출력: 없음. 카카오맵 장소 페이지 주소 JSON을 직접 전송한다.
            역할: 카카오 호출 한도를 아무나 쓰지 못하게 로그인한 사용자에게만 준다.
            호출 예시: GET /api/places/2788044/kakao?name=성심당 본점&lat=36.3277&lng=127.4273
            """
            self._required_user_id()
            latitude = parse_required_float(first_query_value(query, "lat"), "lat", -90.0, 90.0)
            longitude = parse_required_float(first_query_value(query, "lng"), "lng", -180.0, 180.0)
            if state.kakao_places is None:
                self._send_json(HTTPStatus.OK, {"available": False, "reason": "not_configured", "url": ""})
                return
            self._send_json(HTTPStatus.OK, state.kakao_places.find_page(
                first_query_value(query, "name"), latitude, longitude,
            ))

        def _handle_place_photos(self, content_id: str, query: dict[str, list[str]]) -> None:
            """
            입력: TourAPI contentId, 국문 장소명(name)과 콘텐츠 유형(type)이 담긴 쿼리.
            출력: 없음. 장소 사진 목록 JSON을 직접 전송한다.
            역할: 관광공사 호출 한도를 아무나 쓰지 못하게 로그인한 사용자에게만 준다.
            호출 예시: GET /api/places/126508/photos?name=한밭수목원&type=12
            """
            self._required_user_id()
            photos = [] if state.place_photos is None else state.place_photos.fetch_photos(
                content_id, first_query_value(query, "name"), first_query_value(query, "type"),
            )
            self._send_json(HTTPStatus.OK, {"photos": photos})

        def _handle_place_shorts(self, content_id: str) -> None:
            """
            입력: TourAPI contentId.
            출력: 없음. 장소 쇼츠 목록 JSON을 직접 전송한다.
            역할: 하루 100회인 검색 한도를 아무나 쓰지 못하게 로그인한 사용자에게만 준다.
            호출 예시: GET /api/places/126508/shorts
            """
            self._required_user_id()
            if state.place_shorts is None:
                self._send_json(HTTPStatus.OK, {"available": False, "items": []})
                return
            self._send_json(HTTPStatus.OK, state.place_shorts.fetch_shorts(content_id))

        def _handle_taxi_estimate(self, query: dict[str, list[str]]) -> None:
            """
            입력: 출발(startLat, startLng)과 도착(goalLat, goalLng) 좌표가 담긴 쿼리.
            출력: 없음. 택시 예상 시간·요금 JSON을 직접 전송한다.
            역할: 네이버 호출 한도를 아무나 쓰지 못하게 로그인한 사용자에게만 예상 값을 준다.
            호출 예시: GET /api/naver-map/taxi-estimate?startLat=36.3324&startLng=127.4342&goalLat=36.3275&goalLng=127.4273
            """
            self._required_user_id()
            # 변수 의미: 검증한 출발과 도착의 (위도, 경도)다.
            start, goal = (
                (
                    parse_required_float(first_query_value(query, f"{point}Lat"), f"{point}Lat", -90.0, 90.0),
                    parse_required_float(first_query_value(query, f"{point}Lng"), f"{point}Lng", -180.0, 180.0),
                )
                for point in ("start", "goal")
            )
            if state.taxi_estimate is None:
                self._send_json(HTTPStatus.OK, {"available": False, "reason": "not_configured"})
                return
            self._send_json(HTTPStatus.OK, state.taxi_estimate.estimate(start, goal))

        def _handle_half_day_course(self, query: dict[str, list[str]]) -> None:
            """
            입력: 출발 좌표, 남은 시간(minutes), 반경, 모드, 언어, 가는 날(date), 뺄 장소(exclude), 여행 테마(theme)가 담긴 쿼리.
            출력: 없음. 반나절 코스 JSON을 직접 전송한다.
            역할: 가는 날의 날씨를 반영한 코스를 만들고 사진과 언어별 이름을 붙인다.
            호출 예시: GET /api/courses?lat=36.3275&lng=127.4273&minutes=180&lang=jpn&date=2026-09-22
            """
            user_id = self._required_user_id()
            latitude = parse_required_float(first_query_value(query, "lat"), "lat", -90.0, 90.0)
            longitude = parse_required_float(first_query_value(query, "lng"), "lng", -180.0, 180.0)
            budget_minutes = parse_int_query(query, "minutes", 180, 60, 480)
            radius_meters = parse_int_query(query, "radiusMeters", 5000, 100, 20000)
            # 변수 의미: 고른 여행 테마다. 비어 있으면 저장한 취향대로 짠다.
            course_theme = first_query_value(query, "theme")
            # 변수 의미: 가는 날이다. 없으면 오늘(KST)이며 형식이 틀리면 400으로 응답한다.
            raw_date = first_query_value(query, "date")
            visit_date = date.fromisoformat(raw_date) if raw_date else None
            # 변수 의미: 다른 날을 미리 계획하면 지금 시각 대신 쓰는 출발 시다.
            now = datetime.now(KST)
            starts_today = visit_date in (None, now.date())
            # 변수 의미: 오늘 돌기에는 늦어 내일 아침 출발로 짜는지 여부다.
            starts_tomorrow = starts_today and is_too_late_for_course(now.hour, budget_minutes)
            if starts_tomorrow:
                visit_date = now.date() + timedelta(days=1)
            start_hour = None if starts_today and not starts_tomorrow else (
                THEME_START_HOURS.get(course_theme, PLANNED_COURSE_START_HOUR)
            )
            # 변수 의미: 가는 날의 예보다. 예보가 없으면 순위를 바꾸지 않는다.
            forecast = (
                state.weather.fetch_forecast(latitude, longitude, visit_date)[0] if state.weather is not None else None
            )
            # 변수 의미: 여러 날 코스에서 다른 날 이미 넣은 장소 ID다. 쉼표로 잇는다.
            excluded_place_ids = frozenset(filter(None, first_query_value(query, "exclude").split(",")))
            course = state.service.get_half_day_course(
                user_id, latitude, longitude, radius_meters, budget_minutes,
                first_query_value(query, "mode", "nearby"), weather_situation(forecast), start_hour,
                visit_date.isoformat() if visit_date else "", forecast, excluded_place_ids, course_theme,
            )
            course["startsTomorrow"] = starts_tomorrow
            attach_place_images(course, state.repository)
            attach_ontong_places(course, state.repository)
            attach_place_awards(course, state.repository)
            translate_recommendation_texts(course, state.repository, first_query_value(query, "lang", "kor"))
            self._send_json(HTTPStatus.OK, course)

        def _handle_tashu_stations(self, query: dict[str, list[str]]) -> None:
            """
            입력: 기준 위도(lat)와 경도(lng)가 담긴 쿼리.
            출력: 없음. 가까운 타슈 대여소와 자전거 수 JSON을 직접 전송한다.
            역할: 원천 호출 한도를 아무나 쓰지 못하게 로그인한 사용자에게만 준다.
            호출 예시: GET /api/tashu/stations?lat=36.3504&lng=127.3845
            """
            self._required_user_id()
            try:
                latitude = parse_required_float(first_query_value(query, "lat"), "lat", -90.0, 90.0)
                longitude = parse_required_float(first_query_value(query, "lng"), "lng", -180.0, 180.0)
            except ValueError as error:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(error)})
                return
            if state.tashu is None:
                self._send_json(HTTPStatus.OK, {"available": False, "source": "", "updatedAt": None, "stations": []})
                return
            self._send_json(HTTPStatus.OK, state.tashu.fetch_nearby(latitude, longitude))

        def _handle_weather(self, query: dict[str, list[str]]) -> None:
            """
            입력: 위도·경도와(선택) 조회 날짜가 포함된 쿼리 딕셔너리.
            출력: 프론트 normalizeWeather()가 기대하는 형태의 JSON 날씨 응답.
            역할: 기상청 단기예보를 조회해 기온·강수확률·시간별 예보를 돌려준다. 서비스 키가
            없거나 상위 API가 실패해도 unavailable 응답으로 화면이 계속 동작하게 한다.
            호출 예시: GET /api/weather?lat=36.3504&lng=127.3845&date=2026-09-22
            """
            try:
                # 변수 의미: 예보를 조회할 기준 위도다.
                latitude = parse_required_float(first_query_value(query, "lat"), "lat", -90.0, 90.0)
                # 변수 의미: 예보를 조회할 기준 경도다.
                longitude = parse_required_float(first_query_value(query, "lng"), "lng", -180.0, 180.0)
            except ValueError as error:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(error)})
                return

            # 변수 의미: 프론트가 보낸 "YYYY-MM-DD" 형식의 조회 날짜다. 없으면 오늘(KST)을 쓴다.
            raw_date = first_query_value(query, "date")
            target_date: date | None = None
            if raw_date:
                try:
                    target_date = date.fromisoformat(raw_date)
                except ValueError:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "date must be YYYY-MM-DD."})
                    return

            if state.weather is None:
                self._send_json(HTTPStatus.OK, {"unavailable": True})
                return

            payload, _status = state.weather.fetch_forecast(latitude, longitude, target_date)
            self._send_json(HTTPStatus.OK, payload)

        def _forward_naver_json_response(self, path: str, params: dict[str, Any]) -> None:
            """
            입력: NAVER JSON API 경로와 쿼리 파라미터.
            출력: NAVER JSON 응답 또는 오류 페이로드.
            역할: Geocoding과 Reverse Geocoding 응답 전달 로직을 공유한다.
            호출 예시: self._forward_naver_json_response(NAVER_GEOCODE_PATH, {"query": "대전역"})
            """
            try:
                # 변수 의미: 상위 API에서 받은 JSON 응답 정보다.
                response_body, content_type, status_code = request_naver_upstream(state.settings, path, params)
            except RuntimeError as error:
                self._send_json(HTTPStatus.SERVICE_UNAVAILABLE, {"error": str(error)})
                return

            if status_code in (401, 403):
                # NAVER 쪽 키/구독 인증 실패다. 그대로 돌려주면 프런트의 fetchJson()이 "우리
                # 서비스 로그인 세션 만료"로 오인해 정상 로그인된 사용자를 강제 로그아웃시킨다
                # (isUnauthorizedError()가 상태 코드 401만 보고 판단하기 때문). 사용자 세션과는
                # 무관한 업스트림 인증 실패이므로 502로 구분해 돌려준다.
                self._send_json(
                    HTTPStatus.BAD_GATEWAY,
                    {
                        "error": "naver_upstream_unauthorized",
                        "message": "NAVER Maps API 인증에 실패했습니다.",
                        "upstreamStatus": status_code,
                    },
                )
                return

            self.send_response(status_code)
            self._send_common_headers(content_type or "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(response_body)))
            self.end_headers()
            self.wfile.write(response_body)

        def _read_json_body(self) -> dict[str, Any]:
            """
            입력: HTTP 요청 본문.
            출력: 파싱된 JSON 딕셔너리.
            역할: POST API 요청 본문을 안전하게 읽는다.
            호출 예시: payload = self._read_json_body()
            """
            # 변수 의미: Content-Length 헤더 값이다.
            content_length = int(self.headers.get("Content-Length", "0"))
            if content_length <= 0:
                return {}
            # 변수 의미: 요청 본문 바이트다.
            body_bytes = self.rfile.read(content_length)
            try:
                # 변수 의미: JSON으로 파싱한 요청 본문이다.
                payload = json.loads(body_bytes.decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                return {}
            return payload if isinstance(payload, dict) else {}

        def _send_json(self, status: HTTPStatus, payload: dict[str, Any]) -> None:
            """
            입력: HTTP 상태와 JSON 페이로드.
            출력: JSON HTTP 응답.
            역할: 모든 API 응답의 헤더와 본문 작성을 통일한다.
            호출 예시: self._send_json(HTTPStatus.OK, {\"ok\": True})
            """
            # 변수 의미: JSON 응답 본문이다.
            response_body = build_json_bytes(payload)
            self.send_response(status)
            self._send_common_headers("application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Vary", "Authorization")
            self.send_header("Content-Length", str(len(response_body)))
            self.end_headers()
            self.wfile.write(response_body)

        def _send_cors_headers(self) -> None:
            """
            입력: 요청 Origin 헤더.
            출력: 없음.
            역할: 명시적으로 허용한 프런트 origin에만 CORS 응답 헤더를 추가한다.
            호출 예시: self._send_cors_headers()
            """
            # 변수 의미: 브라우저가 보낸 Origin 헤더다.
            origin = self.headers.get("Origin", "")
            if origin != state.settings.public_base_url:
                return
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Vary", "Origin")

        def _send_common_headers(self, content_type: str) -> None:
            """
            입력: 응답 Content-Type 값.
            출력: 없음.
            역할: 보안 헤더와 로컬 개발 CORS 헤더를 공통 적용한다.
            호출 예시: self._send_common_headers(\"application/json\")
            """
            self.send_header("Content-Type", content_type)
            self._send_cors_headers()
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")

    return QuestbookApiHandler


def build_state(settings: AppSettings) -> AppState:
    """
    입력: 앱 설정.
    출력: 초기화된 앱 상태.
    역할: 저장소, 캐시, 외부 API 클라이언트, 유스케이스 서비스를 구성한다.
    호출 예시: state = build_state(AppSettings.from_env())
    """
    # 변수 의미: PostgreSQL 저장소다.
    repository = QuestbookRepository(settings.database_url, auto_reconnect=True)
    repository.initialize()
    # 변수 의미: 유저 단위 TourAPI Redis 캐시다.
    cache = TourPlaceRedisCache(settings.redis_url, settings.cache_ttl_seconds)
    # 변수 의미: TourAPI 조회 클라이언트다.
    tour_client = TourApiClient(settings.tourapi_service_key)
    # 변수 의미: baseline 유스케이스 서비스다.
    service = BaselineQuestbookService(repository, cache, tour_client, DaejeonTourClient(), (*LOCAL_QUEST_PLACES, *SPECIAL_QUEST_PLACES))
    # 변수 의미: OAuth 로그인 state 저장소다.
    oauth_state = OAuthStateStore(settings.redis_url)
    # 변수 의미: NCP Object Storage presigned URL 클라이언트다.
    object_storage = ObjectStorageClient(settings)
    # 변수 의미: NCP CLOVA OCR 호출 클라이언트다.
    ocr = OcrClient(settings)
    # 변수 의미: NAVER Papago 번역 클라이언트다.
    translation = TranslationClient(settings)
    # 변수 의미: 기상청 단기예보 조회 클라이언트다.
    weather = WeatherClient(settings.kma_weather_service_key, settings.kma_apihub_auth_key)
    return AppState(
        settings=settings,
        repository=repository,
        cache=cache,
        service=service,
        oauth_state=oauth_state,
        sessions=SessionStore(settings.redis_url),
        object_storage=object_storage,
        ocr=ocr,
        translation=translation,
        weather=weather,
        crowding=CrowdingClient(settings.tourapi_service_key),
        tashu=TashuClient(settings.tashu_api_token),
        place_photos=PlacePhotoClient(settings.tourapi_service_key),
        place_shorts=PlaceShortsService(repository, YouTubeShortsClient(settings.youtube_api_key)),
        blog_reviews=NaverBlogReviewClient(
            settings.naver_api_hub_key_id, settings.naver_api_hub_key, request_naver_json,
        ),
        naver_local=NaverLocalSearchClient(
            settings.naver_api_hub_key_id, settings.naver_api_hub_key, request_naver_json,
        ),
        kakao_places=KakaoPlaceClient(settings.kakao_rest_api_key, request_naver_json),
        taxi_estimate=TaxiEstimateClient(settings.naver_maps_key_id, settings.naver_maps_key, request_naver_json),
    )


def run_server(settings: AppSettings) -> None:
    """
    입력: 앱 설정.
    출력: 없음.
    역할: ThreadingHTTPServer로 앱 API를 실행한다.
    호출 예시: run_server(AppSettings.from_env())
    """
    # 변수 의미: 초기화된 앱 상태다.
    state = build_state(settings)
    # 변수 의미: 요청 핸들러 클래스다.
    handler_class = create_handler(state)
    # 변수 의미: 앱 API HTTP 서버 객체다.
    server = ThreadingHTTPServer((settings.host, settings.port), handler_class)
    print(f"Questbook app API listening on http://{settings.host}:{settings.port}")
    server.serve_forever()


def main() -> None:
    """
    입력: 없음.
    출력: 없음.
    역할: 환경 변수 설정을 읽고 앱 API 서버를 시작한다.
    호출 예시: python -m questbook_api.server
    """
    run_server(AppSettings.from_env())


if __name__ == "__main__":
    main()
