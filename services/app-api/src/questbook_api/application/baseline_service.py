# Questbook baseline 추천, 퀘스트 생성, 완료 유스케이스를 조합한다.
from __future__ import annotations

from collections.abc import Collection
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from functools import partial
import math
from threading import Lock
from typing import Any

from questbook_api.application.course_planner import (
    FULL_TRAVEL_COST_MINUTES, NIGHTVIEW_START_HOUR, PACE_MAX_STOPS, plan_course,
)
from questbook_api.application.day_rhythm import place_style
from questbook_api.application.event_hours_reader import EventHoursReader
from questbook_api.application.quest_generation import (
    QUEST_TEMPLATES,
    build_local_quest,
    build_template_quest,
    estimated_stay_minutes,
)
from questbook_api.application.travel_mix import mix_by_distance, travel_info
from questbook_api.application.weather_fit import INDOOR_FIRST_SITUATIONS, hourly_situations
from questbook_api.domain.course_themes import THEME_PLACES, is_theme_place
from questbook_api.domain.receipt import ADDRESS_RECEIPT_RADIUS_METERS, RECEIPT_VERIFICATION_TYPE
from questbook_api.domain.local_quest_places import LOCAL_QUEST_PLACES_BY_ID, LOCAL_QUEST_SOURCE
from questbook_api.domain.models import VERIFICATION_RADIUS_METERS, QuestTemplate, TourPlaceCandidate
from questbook_api.domain.ggumdori_rewards import GAME_LEVELS, GAMES, THEME_CODES, completion_theme
from questbook_api.domain.place_facts import is_closed_on, visit_info
from questbook_api.domain.special_quests import (
    QUEST_KINDS, SPECIAL_QUESTS_BY_ID, SpecialQuest, Stop, is_correct_answer, special_quest_fields, text_in, visited_moment,
)
from questbook_api.domain.store_branches import missing_branches
from questbook_api.domain.traveler import STYLE_THEMES, build_traveler, parse_traveler
from questbook_api.infrastructure.cache import TourPlaceRedisCache, utc_now
from questbook_api.infrastructure.repository import QuestbookRepository
from questbook_api.integrations.daejeon_tour.client import DaejeonTourClient, normalize_event_title
from questbook_api.integrations.object_storage.client import sanitize_object_key_token
from questbook_api.integrations.tourapi.client import TourApiClient, haversine_meters, with_distances


# 변수 의미: 축제가 열리는 날과 코스 시각을 정할 때 쓰는 한국 시간대다.
KOREA_TIMEZONE = timezone(timedelta(hours=9))
# 변수 의미: 코스 후보에 고른 스타일의 장소가 이보다 적으면 그 스타일만 따로 더 찾는다.
MIN_STYLE_CANDIDATES = 3
# 변수 의미: 야경 명소를 앞에 보여 줄 마지막 시와, 그 밖의 시간에 뺄 점수다. 시작하는 시는 코스 계산과 같이 쓴다.
NIGHTVIEW_LAST_HOUR = 22
NIGHTVIEW_DAYTIME_PENALTY = 40
# 변수 의미: 기본 추천에 더하는 특별한 퀘스트의 종류별 최대 수와, 일반 장소에 묻히지 않게 더하는 점수다.
MAX_SPECIAL_PER_KIND = 2
SPECIAL_QUEST_BONUS = 30
# 변수 의미: 심사용 계정에 미리 끝내 둘 퀘스트의 장소다. 관광공사 응답이 없어도 채울 수 있는 곳만 쓰고,
# 빵·온천·밥·쇼핑·야구는 심사하는 사람이 직접 채우게 비워 둔다.
REVIEW_SAMPLE_PLACES: tuple[TourPlaceCandidate, ...] = (
    LOCAL_QUEST_PLACES_BY_ID["tashu-ST1067"],
    LOCAL_QUEST_PLACES_BY_ID["tashu-ST0398"],
    LOCAL_QUEST_PLACES_BY_ID["festival-science"],
    SPECIAL_QUESTS_BY_ID["quiz-observatory"].place,
    SPECIAL_QUESTS_BY_ID["quiz-heredium"].place,
)
# 변수 의미: 사용자와 무관한 대전 전체 후보를 함께 쓰기 위한 캐시 소유자 이름이다.
# 게스트마다 계정이 따로 생겨도 같은 목록을 TourAPI에 다시 요청하지 않게 한다.
SHARED_CACHE_OWNER = "shared"
# 변수 의미: 브라우저가 위치의 정확도를 알려 주지 않았을 때 쓰는 값(m)이다. 어떤 인정 거리보다도 커서 통과하지 못한다.
UNKNOWN_ACCURACY_METERS = 99_999.0
# 변수 의미: 거리 없는 대전 관광지 탐색 화면에 반환할 최대 결과 수다.
MAX_PLACE_RECOMMENDATIONS = 30
# 변수 의미: 지도 핀과 핀을 눌렀을 때 여는 상세 창에 필요한 장소 필드다. 수백 곳을 한 번에 보내므로 나머지는 뺀다.
MAP_PLACE_FIELDS = (
    "contentId", "contentTypeId", "title", "titleKo", "address", "environment",
    "latitude", "longitude", "categoryCode", "placeKind", "imageUrl", "thumbnailUrl", "visitInfo",
)


# 변수 의미: 며칠 안에 시작하는 행사까지 미리 알릴지다.
EVENT_NOTICE_DAYS = 30


def korea_today() -> str:
    """
    입력: 없음.
    출력: 한국 시각의 오늘 날짜(YYYY-MM-DD).
    역할: 서버 시간대와 관계없이 축제가 열리는 날을 같은 기준으로 확인한다.
    호출 예시: place.is_open_on(korea_today())
    """
    return utc_now().astimezone(KOREA_TIMEZONE).date().isoformat()


def build_region_key(latitude: float, longitude: float) -> str:
    """
    입력: 기준 위도와 경도.
    출력: 캐시용 위치 권역 키.
    역할: 너무 세밀한 좌표 차이로 캐시가 과도하게 분리되지 않게 한다.
    호출 예시: region_key = build_region_key(36.327, 127.427)
    """
    return f"{round(latitude, 2)}:{round(longitude, 2)}"


def normalize_category(category_key: str, allowed_codes: list[str]) -> str:
    """
    입력: 요청 카테고리 키와 허용 코드 목록.
    출력: 정규화된 카테고리 키.
    역할: 알 수 없는 카테고리는 전체 추천으로 처리한다.
    호출 예시: category = normalize_category(raw_category, codes)
    """
    # 변수 의미: 앞뒤 공백을 제거한 카테고리 키다.
    normalized_key = category_key.strip() if category_key else "all"
    return normalized_key if normalized_key in allowed_codes else "all"


class BaselineQuestbookService:
    """
    입력: 저장소, 캐시, TourAPI 클라이언트.
    출력: baseline API 유스케이스 서비스.
    역할: 설계서의 추천, 퀘스트 생성, 퀘스트 완료 흐름을 하나로 묶는다.
    호출 예시: service = BaselineQuestbookService(repository, cache, tour_client)
    """

    def __init__(
        self,
        repository: QuestbookRepository,
        cache: TourPlaceRedisCache,
        tour_client: TourApiClient,
        daejeon_tour: DaejeonTourClient | None = None,
        local_places: Collection[TourPlaceCandidate] = (),
    ) -> None:
        """
        입력: 저장소, 캐시, TourAPI 클라이언트, 대전관광 누리집 클라이언트(없으면 누리집 행사를 뺀다),
              직접 정리한 축제 자리와 타슈 대여소.
        출력: 없음.
        역할: baseline 서비스 의존성을 보관한다.
        호출 예시: service = BaselineQuestbookService(repository, cache, tour_client)
        """
        # 변수 의미: 관계형 저장소다.
        self.repository = repository
        # 변수 의미: 유저 단위 TourAPI 임시 캐시다.
        self.cache = cache
        # 변수 의미: TourAPI 조회 클라이언트다.
        self.tour_client = tour_client
        # 변수 의미: 대전관광 누리집 행사 조회 클라이언트다.
        self.daejeon_tour = daejeon_tour
        # 변수 의미: 관광공사 목록에 없어 직접 정리한 축제와 타슈 퀘스트의 장소다.
        self.local_places = tuple(local_places)
        # 변수 의미: 행사별 운영 시간 보관소다.
        self.event_hours = EventHoursReader()
        # 변수 의미: 사용자별 직전 추천 캐시 키다.
        self._last_query_keys: dict[str, tuple[str, str]] = {}
        # 변수 의미: 직전 추천 키 접근을 보호하는 잠금이다.
        self._last_query_lock = Lock()

    def bootstrap_user(self, user_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID.
        출력: 사용자 요약 딕셔너리.
        역할: baseline에서 인증된 기본 사용자를 준비한다.
        호출 예시: user = service.bootstrap_user(\"demo-user\")
        """
        return self.repository.ensure_user(user_id)

    def fill_review_account(self, user_id: str) -> None:
        """
        입력: 심사용 계정 ID.
        출력: 없음.
        역할: 완료 기록이 없는 심사용 계정에 예시 완료 기록을 넣는다. 레벨과 꿈돌이, 뱃지는 실제 완료와 같은 규칙으로 받는다.
        호출 예시: service.fill_review_account("review-x")
        """
        self.repository.complete_sample_quests(user_id, [(build_local_quest(place), place) for place in REVIEW_SAMPLE_PLACES])

    def update_preferences(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        """
        입력: 인증된 사용자 ID와 관심 카테고리 배열, 선택적 여행 속도(pace)와 여행자 조건(traveler)을 담은 요청 본문.
        출력: 저장된 사용자 선호도.
        역할: 실제 퀘스트를 지원하는 관심사만 허용하고 빈 선택도 명시적 설정으로 저장한다.
              여행 속도가 없으면 저장된 값을 그대로 둔다. 여행자 조건 없이 관심사만 바꾸면
              예전에 고른 자세한 스타일은 새 관심사와 어긋나므로 지우고 나머지 조건은 둔다.
        호출 예시: preference = service.update_preferences("demo-user", {"categories": ["nature"]})
        """
        # 변수 의미: 사용자가 저장하려는 관심 카테고리 목록이다.
        categories = payload.get("categories")
        if not isinstance(categories, list):
            raise ValueError("categories must be an array.")
        if len(categories) > len(QUEST_TEMPLATES):
            raise ValueError("Too many interest categories.")
        if any(not isinstance(category, str) or category not in QUEST_TEMPLATES for category in categories):
            raise ValueError("categories contains an unsupported interest category.")
        if len(set(categories)) != len(categories):
            raise ValueError("categories must not contain duplicates.")
        # 변수 의미: 취향 조사에서 고른 여행 속도다. 관심사만 고칠 때는 오지 않는다.
        pace = payload.get("pace")
        if pace is not None and (not isinstance(pace, str) or pace not in PACE_MAX_STOPS):
            raise ValueError("pace is not supported.")
        if "traveler" in payload:
            traveler = parse_traveler(payload["traveler"])
        else:
            # 변수 의미: 저장된 선호도다. 관심사가 그대로면 자세한 스타일도 그대로 둔다.
            self.repository.ensure_user(user_id)
            saved = self.repository.get_user(user_id)["preference"]
            is_same = set(saved["categories"]) == set(categories)
            traveler = saved["traveler"] if is_same or not saved["traveler"] else {**saved["traveler"], "styles": []}
        return self.repository.update_preferences(user_id, categories, pace, traveler)

    def update_nickname(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        """
        입력: 인증된 사용자 ID와 nickname 요청 본문.
        출력: 닉네임이 갱신된 전체 사용자 프로필.
        역할: main UI와 같은 필수·최대 20자 규칙으로 닉네임을 저장한다.
        호출 예시: user = service.update_nickname("demo-user", {"nickname": "대전 산책가"})
        """
        # 변수 의미: 요청에서 받은 닉네임 원본 값이다.
        raw_nickname = payload.get("nickname")
        if not isinstance(raw_nickname, str):
            raise ValueError("nickname must be a string.")
        # 변수 의미: 저장 전 앞뒤 공백을 제거한 닉네임이다.
        nickname = raw_nickname.strip()
        if not nickname:
            raise ValueError("nickname is required.")
        if len(nickname) > 20:
            raise ValueError("nickname must be 20 characters or fewer.")
        return self.repository.update_nickname(user_id, nickname)

    def select_ggumdori(self, user_id: str, payload: dict[str, Any]) -> dict[str, str]:
        """
        입력: 인증된 사용자 ID와 selectedGgumdoriId 요청 본문.
        출력: 저장된 대표 꿈돌이 식별자.
        역할: 비어 있거나 잘못된 ID를 거부하고 저장소의 소유권 검사를 호출한다.
        호출 예시: result = service.select_ggumdori("demo-user", {"selectedGgumdoriId": "ggumdori_default_1"})
        """
        # 변수 의미: 대표로 선택할 꿈돌이 식별자 원본 값이다.
        raw_variant_id = payload.get("selectedGgumdoriId")
        if not isinstance(raw_variant_id, str) or not raw_variant_id.strip():
            raise ValueError("selectedGgumdoriId is required.")
        # 변수 의미: 앞뒤 공백을 제거한 legacy 꿈돌이 variant ID다.
        variant_id = raw_variant_id.strip()
        return {"selectedGgumdoriId": self.repository.select_ggumdori(user_id, variant_id)}

    def add_game_wins(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        """
        입력: 인증된 사용자 ID와 wins([{game, level}]) 요청 본문. 빈 목록이면 저장된 기록만 돌려준다.
        출력: 지금까지의 게임 뱃지와 새로 만난 게임 꿈돌이.
        역할: 등록된 게임과 난이도만 받는다. 승패는 기기가 판정하므로 경험치나 퀘스트 보상에는 쓰지 않는다.
        호출 예시: result = service.add_game_wins("demo-user", {"wins": [{"game": "tashu", "level": 2}]})
        """
        wins = payload.get("wins")
        if not isinstance(wins, list) or len(wins) > len(GAMES) * len(GAME_LEVELS):
            raise ValueError("wins must be a list of game badges.")
        pairs = []
        for win in wins:
            game, level = (win.get("game"), win.get("level")) if isinstance(win, dict) else (None, None)
            if game not in GAMES or isinstance(level, bool) or level not in GAME_LEVELS:
                raise ValueError("wins must contain a known game and a level from 0 to 2.")
            pairs.append((game, int(level)))
        return self.repository.add_game_wins(user_id, pairs)

    def _get_citywide_places(self, user_id: str, force_refresh: bool = False) -> tuple[Any, bool]:
        """
        입력: 사용자 ID와 강제 새로고침 여부.
        출력: 대전 전체 장소 후보 캐시 엔트리와 사용자 캐시 적중 여부.
        역할: 관광지 탐색과 먼 거리 추천이 같은 목록을 함께 써서 TourAPI 호출을 늘리지 않게 한다.
        호출 예시: entry, hit = self._get_citywide_places("demo-user")
        """
        # 변수 의미: 대전 전체 후보 캐시에 사용하며 위치 기반 캐시와 겹치지 않는 권역 키다.
        cache_region_key = "citywide:daejeon"
        # 변수 의미: 카테고리 변경에도 재사용할 사용자별 전체 지역 후보 캐시다.
        cache_entry = None if force_refresh else self.cache.get(user_id, cache_region_key, "all")
        if cache_entry is not None:
            return cache_entry, True
        # 변수 의미: 다른 사용자가 먼저 받아 둔 대전 전체 후보다. 누구에게나 같은 목록이라 함께 쓴다.
        shared_entry = None if force_refresh else self.cache.get(SHARED_CACHE_OWNER, cache_region_key, "all")
        if shared_entry is None:
            # 변수 의미: 모든 내부 카테고리의 대전 관광지와 라이브 또는 예시 원천 상태다.
            places, source_status = self.tour_client.fetch_daejeon(category_key="all")
            # 일시적인 조회 실패로 나온 예시 목록은 다른 사용자에게 퍼뜨리지 않는다.
            if not source_status.startswith("fallback"):
                self.cache.set(SHARED_CACHE_OWNER, cache_region_key, "all", places, source_status)
        else:
            places, source_status = shared_entry.places, shared_entry.source_status
        return self.cache.set(user_id, cache_region_key, "all", places, source_status), False

    def get_events(self) -> dict[str, Any]:
        """
        입력: 없음.
        출력: 지금 열리거나 곧 시작하는 대전 행사와 기준 날짜. recommendations는 지도에 놓을 수 있는
              한국관광공사 축제, cityEvents는 좌표가 없는 대전관광 누리집 행사다.
        역할: 끝난 행사를 빼고, 두 자료에 모두 있는 행사는 사진과 위치가 있는 한국관광공사 것만 남긴다.
              안내 글에서 확인한 운영 시간이 있으면 eventHours로 함께 준다.
        호출 예시: response = service.get_events()
        """
        today = korea_today()
        last_start = (date.fromisoformat(today) + timedelta(days=EVENT_NOTICE_DAYS)).isoformat()
        with ThreadPoolExecutor(max_workers=2) as pool:
            festivals = pool.submit(self.tour_client.fetch_festivals)
            city_events = pool.submit(self.daejeon_tour.fetch_events) if self.daejeon_tour else None
        places = [
            place for place in festivals.result() if place.event_end >= today and place.event_start <= last_start
        ]
        # 변수 의미: 한국관광공사 자료에 이미 있는 행사의 비교용 이름이다.
        known_titles = {normalize_event_title(place.title) for place in places}
        return {
            "today": today,
            "recommendations": [
                {"place": {
                    **place.to_public_dict(),
                    "eventHours": self.event_hours.get(
                        place.content_id, partial(self.tour_client.fetch_event_hours_text, place.content_id),
                    ),
                }}
                for place in places
            ],
            "cityEvents": [
                {
                    **event.to_public_dict(),
                    "eventHours": self.event_hours.get(event.url, partial(self.daejeon_tour.fetch_detail_text, event.url)),
                }
                for event in (city_events.result() if city_events else [])
                if event.end >= today and event.start <= last_start
                and normalize_event_title(event.title) not in known_titles
            ],
            "attribution": "관광정보 제공: 한국관광공사(TourAPI)",
        }

    def get_map_places(self, user_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID.
        출력: 퀘스트가 있는 대전 전체 장소 가운데 지도 핀에 필요한 필드와 원천 상태.
        역할: 지도를 옮겼을 때 추천 반경 밖의 장소도 그릴 수 있게 개수 제한 없이 돌려준다.
              추천 목록과 같은 전체 지역 캐시를 써서 지도를 옮길 때마다 외부 호출을 하지 않는다.
              관광공사가 싣지 않은 대표 가게의 지점과 추천·인증 가게, 책자에 실린 관광지는 퀘스트가 없어도 함께 돌려준다.
        호출 예시: response = service.get_map_places("demo-user")
        """
        # 변수 의미: 선호 순서로 정렬되고 개수가 잘리지 않은 대전 전체 장소 응답이다.
        response = self.get_place_recommendations(user_id, limit=None)
        listed_titles = [item["place"]["title"] for item in response["recommendations"]]
        listed_ids = {item["place"]["contentId"] for item in response["recommendations"]}
        # 변수 의미: 관광공사 목록으로 이미 나온 곳을 뺀 추천·인증 가게와 관광지다.
        award_places = [
            shop.to_candidate() for shop in self.repository.list_award_shops() if shop.place_content_id not in listed_ids
        ]
        return {
            "scope": response["scope"],
            "cache": response["cache"],
            "recommendations": [
                {"place": {key: item["place"][key] for key in MAP_PLACE_FIELDS if key in item["place"]}}
                for item in [
                    *response["recommendations"],
                    *({"place": place.to_public_dict()} for place in [*missing_branches(listed_titles), *award_places]),
                ]
            ],
            "attribution": response["attribution"],
        }

    def get_place_recommendations(
        self,
        user_id: str,
        category_key: str = "all",
        force_refresh: bool = False,
        limit: int | None = MAX_PLACE_RECOMMENDATIONS,
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, 선택적 카테고리 필터, 강제 새로고침 여부와 최대 개수(None이면 전부).
        출력: 현재 좌표 없이 관심사에 맞춰 정렬한 대전 관광지와 캐시 정보.
        역할: 지역 관광지 후보만 조회하고 퀘스트 생성 없이 선호 일치 이유를 제공한다.
        호출 예시: response = service.get_place_recommendations("demo-user", "nature")
        """
        if category_key != "all" and category_key not in QUEST_TEMPLATES:
            raise ValueError("Unsupported place category.")
        self.repository.ensure_user(user_id)
        # 변수 의미: 현재 요청에 반영할 최신 사용자 선호도다.
        preference = self.repository.get_user(user_id)["preference"]
        # 변수 의미: 대전 전체 후보와, 이번 응답이 기존 장소 후보 캐시를 사용했는지 여부다.
        cache_entry, cache_hit = self._get_citywide_places(user_id, force_refresh)

        # 변수 의미: 관광지 순위에 사용할 관심 카테고리 집합이다.
        preferred_categories = set(preference["categories"])
        # 변수 의미: 기존 예시 대체 응답에는 카탈로그 등록 필터를 적용하지 않는다.
        is_fallback = cache_entry.source_status.startswith("fallback")
        # 변수 의미: 라이브 후보 contentId에 연결된 현재 승인 퀘스트를 한 번에 읽은 결과다.
        catalog_quests = (
            {} if is_fallback else self.repository.get_catalog_quests(
                [place.content_id for place in cache_entry.places]
            )
        )
        # 변수 의미: GPS와 완료 이력을 사용하지 않는 관광지 추천 항목이다.
        recommendations: list[dict[str, Any]] = []
        # 변수 의미: 지역 후보 캐시에서 현재 평가하는 관광지다.
        for place in cache_entry.places:
            if not place.is_open_on(korea_today()):
                continue
            if category_key != "all" and place.category_code != category_key:
                continue
            # 관광지 추천에는 숙소를 넣지 않는다. 개수를 제한하지 않는 지도에는 숙소 핀으로 남긴다.
            if limit is not None and place.place_kind == "stay":
                continue
            if not is_fallback and not any(
                quest["category_code"] == place.category_code
                for quest in catalog_quests.get(place.content_id, [])
            ):
                continue
            # 변수 의미: 관광지 테마가 사용자가 선택한 관심사에 포함되는지 여부다.
            matches_preference = place.category_code in preferred_categories
            # 변수 의미: 거리 기준이 없는 지역 탐색용 장소 응답이다.
            public_place = place.to_public_dict()
            public_place["distanceMeters"] = None
            recommendations.append({
                "place": public_place,
                "score": 100 if matches_preference else 0,
                "matchesPreference": matches_preference,
                "reason": (
                    "선택한 관심 카테고리와 일치해요." if matches_preference
                    else "대전에서 둘러볼 수 있는 관광지예요."
                ),
            })
        recommendations.sort(key=lambda item: (
            -item["score"], item["place"]["title"], item["place"]["contentId"],
        ))
        return {
            "scope": "daejeon",
            "preference": preference,
            "categoryKey": category_key,
            "cache": {
                "hit": cache_hit,
                "sourceStatus": cache_entry.source_status,
                "fetchedAt": cache_entry.fetched_at.isoformat(),
                "expiresAt": cache_entry.expires_at.isoformat(),
                "ttlSeconds": self.cache.default_ttl_seconds,
            },
            "recommendations": recommendations[:limit],
            "attribution": "관광정보 제공: 한국관광공사(TourAPI)",
        }

    def get_recommendations(
        self,
        user_id: str,
        latitude: float,
        longitude: float,
        category_key: str,
        radius_meters: int,
        force_refresh: bool = False,
        mode: str = "nearby",
        include_city: bool = False,
        theme: str = "",
        visit_date: str = "",
        place_id: str = "",
        course_theme: str = "",
        kinds: str = "",
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, 추천 기준 좌표, 카테고리, 반경, 새로고침 여부, nearby 또는 planning 모드,
              반경 밖 대전 전체에서도 고를지 여부, 쉼표로 이은 도감 테마 코드(비우면 전체), 가는 날(YYYY-MM-DD, 비우면 오늘),
              이 장소의 퀘스트만 받을 contentId(비우면 전체), 추천 코스의 여행 테마 코드(비우면 전체),
              쉼표로 이은 특별한 퀘스트 종류(quiz, time, walk). 고르면 시간과 거리에 상관없이 그 종류만 모두 준다.
        출력: 추천 관광지와 사용자별 퀘스트 후보 응답.
        역할: 라이브 관광지에 저장 퀘스트를 결합하고 점수와 사용자 인스턴스를 준비한다.
              include_city면 걸어갈 곳, 버스·택시로 갈 곳, 멀리 갈 곳을 섞고 진행 중인 퀘스트를 항상 넣는다.
              끝난 축제는 빼고, 장소를 하나 지정하면 검색이나 지도에서 고른 곳의 퀘스트를 돌려준다.
              테마는 섞기 전에 걸러서 빵이나 온천처럼 드문 테마도 대전 전체에서 찾아 준다.
        호출 예시: payload = service.get_recommendations(\"demo-user\", 36.327, 127.427, \"nature\", 5000, False)
        """
        if mode not in {"nearby", "planning"}:
            raise ValueError("mode must be nearby or planning.")
        # 변수 의미: 함께 고른 도감 테마다. 비어 있으면 가리지 않는다.
        themes = {code for code in theme.split(",") if code}
        if not themes <= set(THEME_CODES):
            raise ValueError("theme is not supported.")
        # 변수 의미: 따로 모아 볼 특별한 퀘스트 종류다. 비어 있으면 일반 추천이다.
        special_kinds = {kind for kind in kinds.split(",") if kind}
        if not special_kinds <= set(QUEST_KINDS):
            raise ValueError("kind is not supported.")
        if course_theme and course_theme not in THEME_PLACES:
            raise ValueError("course theme is not supported.")
        if not math.isfinite(latitude) or not -90 <= latitude <= 90:
            raise ValueError("latitude must be a finite value between -90 and 90.")
        if not math.isfinite(longitude) or not -180 <= longitude <= 180:
            raise ValueError("longitude must be a finite value between -180 and 180.")
        self.repository.ensure_user(user_id)
        # 변수 의미: 허용되는 내부 카테고리 코드 목록이다.
        allowed_codes = self.repository.get_category_codes()
        # 변수 의미: 정규화된 카테고리 키다.
        normalized_category = normalize_category(category_key, allowed_codes)
        # 변수 의미: 캐시 권역 키다.
        region_key = build_region_key(latitude, longitude)
        # 변수 의미: 실제 외부 요청 정밀도와 모드 및 반경을 포함한 내부 캐시 권역 키다.
        cache_region_key = f"{mode}:{latitude:.7f}:{longitude:.7f}:{radius_meters}"
        if force_refresh:
            self.cache.invalidate_for_user(user_id, preserve_region_keys=("citywide:daejeon",))
        self._invalidate_if_query_changed(user_id, cache_region_key, normalized_category)
        # 변수 의미: 캐시 조회 결과다.
        cached_entry = self.cache.get(user_id, cache_region_key, normalized_category)
        if cached_entry is None:
            # 변수 의미: TourAPI 또는 fallback에서 조회한 장소 후보 목록과 원천 상태다.
            places, source_status = self.tour_client.fetch_nearby(latitude, longitude, normalized_category, radius_meters)
            # 변수 의미: 새로 저장한 캐시 엔트리다.
            cache_entry = self.cache.set(user_id, cache_region_key, normalized_category, places, source_status)
            # 변수 의미: 캐시 적중 여부다.
            cache_hit = False
        else:
            cache_entry = cached_entry
            cache_hit = True

        # 변수 의미: 현재 사용자 요약과 선호도다.
        user = self.repository.get_user(user_id)
        # 변수 의미: 사용자의 선호 카테고리 목록이다.
        preferred_categories = set(user["preference"]["categories"])
        # 변수 의미: 추천 점수에 사용할 완료 이력과 뱃지 진행도다.
        recommendation_profile = self.repository.get_recommendation_profile(user_id)
        # 변수 의미: 추천 결과 목록이다.
        recommendations: list[dict[str, Any]] = []
        # 변수 의미: 계획 모드에서는 예시 데이터도 선택 지점으로부터 거리를 재계산한 후보 목록이다.
        candidate_places = (
            with_distances(cache_entry.places, latitude, longitude)
            if mode == "planning" else cache_entry.places
        )
        # 변수 의미: API 미설정과 장애 시에는 기존 예시 퀘스트 생성 동작을 유지한다.
        is_fallback = cache_entry.source_status.startswith("fallback")
        if include_city:
            # 변수 의미: 저장된 퀘스트와 이을 수 있는 대전 전체 장소다. 이 목록도 못 받았으면 주변 결과만 쓴다.
            city_entry, _city_hit = self._get_citywide_places(user_id)
            if not city_entry.source_status.startswith("fallback"):
                # 같은 장소는 주변 조회의 최신 값을 쓰고, 예시 장소는 섞지 않는다.
                nearby_places = [] if is_fallback else candidate_places
                merged = {place.content_id: place for place in [*city_entry.places, *nearby_places]}
                candidate_places = with_distances(list(merged.values()), latitude, longitude)
                is_fallback = False
        if special_kinds:
            # 직접 정리한 곳만 쓰므로 관광공사 목록을 못 받았어도 보여 줄 수 있다.
            candidate_places, is_fallback = [], False
        # 변수 의미: 라이브 후보의 사전 저장 승인 퀘스트를 일괄 조회한 결과다.
        catalog_quests = (
            {} if is_fallback else self.repository.get_catalog_quests(
                [place.content_id for place in candidate_places]
            )
        )
        if not is_fallback:
            # 변수 의미: 축제가 없는 계절에도 축제와 타슈 퀘스트가 나오게 더하는 장소다.
            local_places = [
                place for place in with_distances(list(self.local_places), latitude, longitude)
                if include_city or place.distance_meters <= radius_meters
            ]
            if special_kinds:
                local_places = [
                    place for place in local_places
                    if place.content_id in SPECIAL_QUESTS_BY_ID and SPECIAL_QUESTS_BY_ID[place.content_id].kind in special_kinds
                ]
            elif not place_id:
                local_places = self._pick_special_places(local_places, is_now=mode == "nearby" and not visit_date)
            candidate_places = [*candidate_places, *local_places]
            for place in local_places:
                quest_data = build_local_quest(place)
                catalog_quests[place.content_id] = [
                    {"category_code": quest_data["categoryCode"], "title": quest_data["title"]},
                ]
        # 변수 의미: 축제가 열리는지 확인할 날이다.
        open_date = visit_date or korea_today()
        # 변수 의미: 카테고리와 반경 조건을 통과했고, 보여 줄 퀘스트가 있는 장소다.
        eligible_places = [
            place for place in candidate_places
            if place.is_open_on(open_date)
            # 모텔과 호텔은 볼거리가 아니다. 역사 분류에 섞이지 않게 퀘스트와 코스에서 빼고 지도에만 숙소로 둔다.
            and place.place_kind != "stay"
            and (not place_id or place.content_id == place_id)
            and (not course_theme or is_theme_place(course_theme, place.title, place.place_kind))
            and (normalized_category == "all" or place.category_code == normalized_category)
            and (include_city or mode != "planning" or place.distance_meters <= radius_meters)
            and (is_fallback or any(
                quest["category_code"] == place.category_code
                and (not themes or completion_theme(
                    place.category_code, place.title, quest["title"], place.place_kind,
                ) in themes)
                for quest in catalog_quests.get(place.content_id, [])
            ))
        ]
        # 변수 의미: 보여 줄 순서로 놓은 (추천 점수, 장소, 이동 정보)다.
        picks = [
            (self._score_place(place, preferred_categories, recommendation_profile, mode), place, None)
            for place in eligible_places
        ]
        # 변수 의미: 특별한 퀘스트다. 개수를 이미 골랐으므로 거리 구간의 자리를 두고 일반 장소와 다투지 않는다.
        special_picks = [
            (score + SPECIAL_QUEST_BONUS, place, travel_info(latitude, longitude, place) if include_city else None)
            for score, place, _travel in picks if place.content_id in SPECIAL_QUESTS_BY_ID
        ]
        picks = [pick for pick in picks if pick[1].content_id not in SPECIAL_QUESTS_BY_ID]
        if include_city:
            picks = mix_by_distance(
                [(score - self._distance_score(place), place) for score, place, _travel in picks], latitude, longitude,
            )
        picks += special_picks
        for score, place, travel in picks:
            if is_fallback:
                # 변수 의미: 기존 예시 장소에 적용할 퀘스트 템플릿이다.
                template = QUEST_TEMPLATES.get(place.category_code, QUEST_TEMPLATES["downtown"])
                # 변수 의미: 예시 공용 퀘스트를 생성하거나 재사용할 데이터다.
                quest_data = self._build_quest_data(user_id, place, template)
                # 변수 의미: 예시 대체 흐름의 단일 퀘스트다.
                place_quests = [self.repository.get_or_create_reusable_quest(user_id, quest_data)]
            elif place.source == LOCAL_QUEST_SOURCE:
                place_quests = [
                    self.repository.get_or_create_reusable_quest(user_id, build_local_quest(place, user_id)),
                ]
            else:
                # 변수 의미: 현재 라이브 장소와 카테고리가 일치하는 저장 퀘스트 목록이다.
                place_quests = [
                    quest for quest in catalog_quests.get(place.content_id, [])
                    if quest["category_code"] == place.category_code
                ]
            for reusable_quest in place_quests:
                # 변수 의미: 추천 만료 시각이다.
                expires_at = (utc_now() + timedelta(hours=4)).isoformat()
                # 변수 의미: 선택된 장소 메타데이터를 함께 보관하는 사용자 퀘스트 인스턴스다.
                instance = self.repository.get_or_create_user_quest_instance(
                    user_id, reusable_quest["id"], expires_at, place=place,
                )
                recommendations.append(
                    {
                        "score": score,
                        "place": place.to_public_dict(),
                        "quest": self._quest_payload(reusable_quest, instance),
                        **({"travel": travel} if travel else {}),
                    }
                )

        recommendations.sort(key=lambda item: item["score"], reverse=True)
        if include_city and not special_kinds:
            recommendations = self._with_open_quests(user_id, recommendations, latitude, longitude)
        self._attach_special_fields(recommendations)
        if place_id:
            recommendations = [item for item in recommendations if item["place"]["contentId"] == place_id]
        return {
            "userId": user_id,
            "regionKey": region_key,
            "mode": mode,
            "referenceLocation": {
                "latitude": latitude,
                "longitude": longitude,
                "radiusMeters": radius_meters,
            },
            "categoryKey": normalized_category,
            "cache": {
                "hit": cache_hit,
                "sourceStatus": cache_entry.source_status,
                "fetchedAt": cache_entry.fetched_at.isoformat(),
                "expiresAt": cache_entry.expires_at.isoformat(),
                "ttlSeconds": self.cache.default_ttl_seconds,
            },
            "recommendations": recommendations,
            "attribution": "관광정보 제공: 한국관광공사(TourAPI)",
        }

    def get_half_day_course(
        self,
        user_id: str,
        latitude: float,
        longitude: float,
        radius_meters: int,
        budget_minutes: int,
        mode: str = "nearby",
        situation: str = "unknown",
        start_hour: int | None = None,
        visit_date: str = "",
        forecast: dict[str, Any] | None = None,
        excluded_place_ids: Collection[str] = (),
        course_theme: str = "",
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, 출발 좌표, 반경, 남은 시간(분), 추천 모드, 날씨 상황, 출발 시(0~23, 한국 시각),
              가는 날(YYYY-MM-DD, 비우면 오늘), 시간별 예보가 든 날씨 응답, 다른 날 이미 넣은 장소 ID,
              여행 테마 코드(비우면 취향대로).
        출력: 이동 순서로 정렬한 퀘스트와 이동·체류 시간 합계.
        역할: 추천 API와 같은 후보를 그대로 써서(같은 캐시 키) 추가 TourAPI 호출 없이 코스를 만든다.
              취향 조사에서 고른 스타일, 나이대, 배려할 점, 이동 방법, 여행 속도를 반영한다.
        호출 예시: course = service.get_half_day_course("demo-user", 36.3275, 127.4273, 5000, 180)
        """
        # 변수 의미: 같은 좌표·반경의 추천 응답이다. 30분 캐시를 함께 쓴다.
        recommended = self.get_recommendations(
            user_id, latitude, longitude, "all", radius_meters, False, mode, include_city=True, visit_date=visit_date,
        )
        # 변수 의미: 취향 조사로 저장한 카테고리와 여행 속도, 여행자 조건이다.
        preference = self.repository.get_user(user_id)["preference"]
        traveler = build_traveler(preference["traveler"])
        # 변수 의미: 전체 추천에 섞여 있는 관광 스타일이다.
        found_styles = [place_style(item["place"], item["quest"]) for item in recommended["recommendations"]]
        # 변수 의미: 전체 추천에 몇 곳만 섞여 있어 따로 더 받을 테마다. 고른 스타일과 끼니를 챙긴다.
        themes = [
            theme for style in traveler.styles if found_styles.count(style) < MIN_STYLE_CANDIDATES
            for theme in STYLE_THEMES.get(style, ())
        ]
        if budget_minutes > FULL_TRAVEL_COST_MINUTES:
            themes += ["food", "bread"]
        # 변수 의미: 고른 여행 테마에 속한 장소다. 대전 전체에서 찾는다.
        themed = self.get_recommendations(
            user_id, latitude, longitude, "all", radius_meters, False, mode,
            include_city=True, visit_date=visit_date, course_theme=course_theme,
        )["recommendations"] if course_theme else []
        # 변수 의미: 코스를 도는 날이다. 쉬는 요일을 확인하는 기준이다.
        course_date = visit_date or korea_today()
        # 변수 의미: 이미 끝낸 퀘스트, 다른 날 넣은 장소, 그날 쉬는 곳을 제외한 코스 후보다. 같은 장소는 계산할 때 한 번만 쓴다.
        candidates = [
            item for recommendations in (
                themed, recommended["recommendations"],
                *(self.get_recommendations(
                    user_id, latitude, longitude, "all", radius_meters, False, mode,
                    include_city=True, theme=theme, visit_date=visit_date,
                )["recommendations"] for theme in dict.fromkeys(themes)),
            )
            for item in recommendations
            if item["quest"]["status"] != "completed" and item["place"]["contentId"] not in excluded_place_ids
            # 빈 축제 자리와 자전거 대여소는 한나절 머물 곳이 아니라 코스에 넣지 않는다.
            and item["place"]["source"] != LOCAL_QUEST_SOURCE
            and not is_closed_on(item["place"]["titleKo"], course_date)
        ]
        # 변수 의미: 야경 퀘스트를 넣을지 판단할 한국 시각의 출발 시다.
        resolved_start_hour = (utc_now().hour + 9) % 24 if start_hour is None else start_hour
        # 변수 의미: 시간별 날씨 상황이다. 어르신이나 어린이가 있으면 더위와 추위를 더 조심한다.
        hourly = hourly_situations(forecast, is_careful=traveler.is_careful)
        # 변수 의미: 후보 가운데 고른 테마에 속한 장소 ID다. 진행 중이라 함께 온 다른 장소는 빼고 센다.
        themed_place_ids = {
            item["place"]["contentId"] for item in candidates
            if is_theme_place(course_theme, item["place"]["titleKo"], item["place"]["placeKind"])
        } if course_theme else set()
        # 변수 의미: 계산한 코스다.
        course = plan_course(
            candidates, latitude, longitude, budget_minutes,
            situation=situation, start_hour=resolved_start_hour,
            preferred_categories=preference["categories"], pace=preference["pace"], traveler=traveler, hourly=hourly,
            themed_place_ids=themed_place_ids,
        )
        # 변수 의미: 코스를 도는 동안의 날씨 상황이다. 궂은 시간이 있으면 그 상황을 알린다.
        during = [
            hourly.get(hour, situation)
            for hour in range(resolved_start_hour, resolved_start_hour + math.ceil(budget_minutes / 60))
        ]
        return {
            **course,
            "situation": next((each for each in during if each in INDOOR_FIRST_SITUATIONS), during[0]),
            "startHour": resolved_start_hour,
            "origin": {"latitude": latitude, "longitude": longitude},
            "cache": recommended["cache"],
            "attribution": recommended["attribution"],
        }

    def _invalidate_if_query_changed(self, user_id: str, region_key: str, category_key: str) -> None:
        """
        입력: 사용자 ID, 새 권역 키, 새 카테고리 키.
        출력: 없음.
        역할: 사용자가 지역 또는 카테고리를 바꾸면 기존 TourAPI 임시 캐시를 폐기한다.
        호출 예시: self._invalidate_if_query_changed(user_id, region_key, category_key)
        """
        # 변수 의미: 현재 요청의 캐시 기준 키다.
        current_key = (region_key, category_key)
        with self._last_query_lock:
            # 변수 의미: 같은 사용자의 직전 요청 키다.
            previous_key = self._last_query_keys.get(user_id)
            if previous_key is not None and previous_key != current_key:
                self.cache.invalidate_for_user(user_id, preserve_region_keys=("citywide:daejeon",))
            self._last_query_keys[user_id] = current_key

    def accept_quest(self, user_id: str, instance_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID와 사용자별 퀘스트 인스턴스 ID.
        출력: 수락된 퀘스트 응답.
        역할: 추천 퀘스트를 사용자가 수행하기로 선택한 상태로 바꾼다.
        호출 예시: result = service.accept_quest(\"demo-user\", instance_id)
        """
        self.repository.ensure_user(user_id)
        # 변수 의미: 수락 전에 사용자 소유와 장소 참조를 확인한 인스턴스다.
        existing_instance = self.repository.get_instance_with_quest(user_id, instance_id)
        # 변수 의미: 수락 당시 좌표 보존에 사용할 사용자별 관광지 후보이며 캐시 만료 시 None이다.
        place = (
            self.cache.find_place_for_user(user_id, existing_instance["place_content_id"])
            if existing_instance is not None else None
        )
        # 변수 의미: 갱신된 인스턴스와 퀘스트 정보다.
        instance = self.repository.accept_quest(user_id, instance_id, place=place)
        return {"quest": self._quest_payload_from_joined(instance), "status": "accepted"}

    def abandon_quest(self, user_id: str, instance_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID와 사용자별 퀘스트 인스턴스 ID.
        출력: 처리 결과. 이미 끝낸 퀘스트면 바꾸지 않는다.
        역할: 잘못 시작한 퀘스트를 진행 중 목록에서 빼고 다시 추천받을 수 있는 상태로 돌린다.
        호출 예시: result = service.abandon_quest("demo-user", instance_id)
        """
        if self.repository.abandon_quest(user_id, instance_id):
            return {"ok": True, "status": "recommended"}
        return {"ok": False, "reason": "not_in_progress"}

    def complete_quest(
        self,
        user_id: str,
        instance_id: str,
        payload: dict[str, Any],
        at_place: bool = False,
        receipt_match: str | None = None,
        receipt_id: str = "",
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, 사용자별 퀘스트 인스턴스 ID, 인증 요청 페이로드, 심사용 계정이라 도착한 것으로 볼지 여부,
              영수증을 무엇으로 확인했는지("name", "address", 확인하지 못했으면 빈 문자열, 글자 인식을 켜지 않은 서버는 None),
              같은 영수증을 가려낼 번호.
        출력: 완료 성공 또는 실패 응답.
        역할: 위치를 확인하고 완료 트랜잭션을 수행한다. 소비 퀘스트는 가게 이름이 맞은 영수증이면 위치 없이 완료한다.
        호출 예시: result = service.complete_quest(\"demo-user\", instance_id, {\"latitude\": 36.3671, \"longitude\": 127.3882})
        """
        self.repository.ensure_user(user_id)
        # 변수 의미: 인스턴스와 공용 퀘스트 조인 정보다.
        instance = self.repository.get_instance_with_quest(user_id, instance_id)
        if instance is None:
            return {"ok": False, "reason": "quest_not_found", "retryable": False}
        if instance["status"] == "completed":
            return {"ok": False, "reason": "already_completed", "retryable": False}

        # 변수 의미: 퀴즈, 시간, 걷기 퀘스트의 조건이다. 일반 퀘스트면 None이다.
        special = SPECIAL_QUESTS_BY_ID.get(str(instance["place_content_id"]))
        # 변수 의미: 걷기 퀘스트에서 아직 도장을 받지 않은 곳이다. 도장을 다 받고도 끝나지 않았으면 어느 곳에서든 마칠 수 있다.
        stops_left = (self._stops_left(special, instance_id) or list(special.stops)) if special else []
        # 변수 의미: 영수증을 내야 하는 퀘스트인지 여부다.
        needs_receipt = instance["verification_type"] == RECEIPT_VERIFICATION_TYPE and receipt_match is not None
        # 변수 의미: 위치를 보지 않는 까닭이다. 비어 있으면 위치를 확인한다. 영수증을 내지 않았으면 위치보다 영수증을 먼저 청한다.
        basis = "review_location" if at_place else "receipt" if needs_receipt and receipt_match != "address" else ""
        # 변수 의미: 인증 결과와 측정 거리 km다.
        verification_result, distance_km = (
            ({"method": instance["verification_type"], "decision": "approved", "decisionBasis": basis}, 0.0)
            if basis else self._verify_completion(user_id, instance, payload, special, stops_left, needs_receipt)
        )
        if special and verification_result["decision"] == "approved":
            self._check_special_quest(special, instance, payload, verification_result, stops_left, at_place)
        if verification_result["decision"] == "approved" and needs_receipt:
            verification_result["receiptPassed"] = bool(receipt_match)
            if not receipt_match:
                verification_result.update(decision="rejected", reason="receipt_required")
            elif receipt_id and not at_place:
                verification_result["receiptId"] = receipt_id
        if verification_result["decision"] != "approved":
            return {"ok": False, "verification": verification_result, "retryable": True}

        # 변수 의미: Object Storage에 저장된 사진 증빙 객체 키다.
        photo_ref = self._normalize_photo_ref(user_id, payload)
        # 변수 의미: 완료 트랜잭션 결과다.
        completion = self.repository.complete_quest(user_id, instance, verification_result, distance_km, photo_ref)
        if completion is None:
            # 변수 의미: 퀘스트는 그대로인데 완료되지 않았으면 다른 퀘스트에 쓴 영수증이다.
            current = self.repository.get_instance_with_quest(user_id, instance_id)
            is_receipt_used = current is not None and current["status"] != "completed"
            return {"ok": False, "reason": "receipt_already_used" if is_receipt_used else "already_completed", "retryable": False}
        return {"ok": True, "verification": verification_result, "completion": completion}

    def _stops_left(self, special: SpecialQuest, instance_id: str) -> list[Stop]:
        """
        입력: 특별한 퀘스트와 퀘스트 인스턴스 ID.
        출력: 아직 도장을 받지 않은 곳. 걷기 퀘스트가 아니면 빈 목록.
        역할: 이미 받은 곳을 빼고 다음에 갈 곳만 확인하게 한다.
        호출 예시: stops = self._stops_left(special, "uqi_x")
        """
        if not special.stops:
            return []
        stamped = self.repository.get_quest_stamps([instance_id]).get(instance_id, {})
        return [stop for stop in special.stops if stop.stop_id not in stamped]

    def _check_special_quest(
        self,
        special: SpecialQuest,
        instance: dict[str, Any],
        payload: dict[str, Any],
        verification_result: dict[str, Any],
        stops_left: list[Stop],
        at_place: bool,
    ) -> None:
        """
        입력: 특별한 퀘스트, 퀘스트 인스턴스, 인증 요청, 위치를 통과한 인증 결과, 남은 도장 자리, 심사용 계정인지 여부.
        출력: 없음. 조건이 맞지 않으면 인증 결과를 거절로 바꾼다.
        역할: 시간, 정답, 도장을 확인한다. 심사용 계정은 시간을 기다리지 않고, 누를 때마다 다음 도장을 받는다.
        호출 예시: self._check_special_quest(special, instance, payload, verification_result, stops_left, False)
        """
        language = str(payload.get("lang") or "kor")
        if special.quiz:
            if not is_correct_answer(special, payload.get("quizAnswer")):
                is_blank = payload.get("quizAnswer") is None
                verification_result.update(decision="rejected", reason="answer_required" if is_blank else "wrong_answer")
                return
            verification_result["quizExplanation"] = text_in(special.quiz.explanation, language)
        if not at_place and not special.is_open_at(visited_moment(payload.get("visitedAt"), utc_now())):
            verification_result.update(
                decision="rejected", reason="outside_time", startTime=special.start_time, endTime=special.end_time,
            )
            return
        if stops_left:
            if instance["status"] not in {"accepted", "in_progress"}:
                verification_result.update(decision="rejected", reason="quest_not_started")
                return
            # 변수 의미: 이번에 도장을 받는 곳이다. 위치 확인에서 고른 곳이고, 심사용 계정이면 다음 차례다.
            stop = next(
                (stop for stop in stops_left if stop.stop_id == verification_result.get("stopId")), stops_left[0],
            )
            self.repository.add_quest_stamp(instance["instance_id"], stop.stop_id)
            left = self._stops_left(special, instance["instance_id"])
            verification_result.update(stopId=stop.stop_id, stopName=text_in(stop.name, language), stopsLeft=len(left))
            if left:
                stamped = self.repository.get_quest_stamps([instance["instance_id"]])[instance["instance_id"]]
                verification_result.update(
                    decision="stamped", reason="stops_left",
                    stamps=special_quest_fields(special.place.content_id, stamped, language)["stamps"],
                )

    def update_note_entry(
        self,
        user_id: str,
        note_id: str,
        payload: dict[str, Any],
    ) -> dict[str, Any] | None:
        """
        입력: 사용자 ID, 수첩 기록 ID, 일기 또는 리뷰 입력 페이로드.
        출력: 갱신된 수첩 기록 또는 사용자 소유 기록이 없으면 None.
        역할: 사용자 수첩 입력을 검증하고 본인 기록에만 저장한다.
        호출 예시: note = service.update_note_entry("demo-user", "note_x", {"entryType": "diary", "title": "오늘의 기록", "body": "즐거운 탐험이었다.", "rating": None})
        """
        # 변수 의미: 앞뒤 공백을 제거한 수첩 기록 ID다.
        normalized_note_id = note_id.strip()
        if not normalized_note_id:
            raise ValueError("noteId is required.")

        # 변수 의미: 클라이언트가 요청한 수첩 기록 유형 원본 값이다.
        raw_entry_type = payload.get("entryType")
        if not isinstance(raw_entry_type, str):
            raise ValueError("entryType must be diary or review.")
        # 변수 의미: 소문자로 정규화한 수첩 기록 유형이다.
        entry_type = raw_entry_type.strip().lower()
        if entry_type not in {"diary", "review"}:
            raise ValueError("entryType must be diary or review.")

        # 변수 의미: 클라이언트가 입력한 제목 원본 값이다.
        raw_title = payload.get("title", "")
        if raw_title is None:
            raw_title = ""
        if not isinstance(raw_title, str):
            raise ValueError("title must be a string.")
        # 변수 의미: 앞뒤 공백을 제거한 사용자 기록 제목이다.
        title = raw_title.strip()
        if len(title) > 100:
            raise ValueError("title must be 100 characters or fewer.")

        # 변수 의미: 클라이언트가 입력한 본문 원본 값이다.
        raw_body = payload.get("body")
        if not isinstance(raw_body, str):
            raise ValueError("body is required.")
        # 변수 의미: 앞뒤 공백을 제거한 사용자 기록 본문이다.
        body = raw_body.strip()
        if not body:
            raise ValueError("body is required.")
        if len(body) > 2000:
            raise ValueError("body must be 2000 characters or fewer.")

        # 변수 의미: 클라이언트가 입력한 평점 원본 값이다.
        raw_rating = payload.get("rating")
        # 변수 의미: 저장할 리뷰 평점이며 일기에는 사용하지 않는다.
        rating: int | None = None
        if entry_type == "review":
            if isinstance(raw_rating, bool) or not isinstance(raw_rating, int):
                raise ValueError("review rating must be an integer from 1 to 5.")
            if raw_rating < 1 or raw_rating > 5:
                raise ValueError("review rating must be an integer from 1 to 5.")
            rating = raw_rating
        elif raw_rating is not None:
            raise ValueError("diary rating must be null.")

        return self.repository.update_note_entry(
            user_id,
            normalized_note_id,
            entry_type,
            title,
            body,
            rating,
        )

    def _build_quest_data(
        self,
        user_id: str,
        place: TourPlaceCandidate,
        template: QuestTemplate,
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, 장소 후보, 퀘스트 템플릿.
        출력: 공용 퀘스트 저장용 데이터.
        역할: 장소명과 카테고리를 템플릿에 삽입해 baseline 퀘스트를 만든다.
        호출 예시: data = self._build_quest_data(user_id, place, template)
        """
        return build_template_quest(place, template, created_for_user_id=user_id)

    @staticmethod
    def _pick_special_places(places: list[TourPlaceCandidate], is_now: bool) -> list[TourPlaceCandidate]:
        """
        입력: 거리를 채운 직접 정리한 장소와, 지금 바로 갈 곳을 찾는지 여부.
        출력: 축제 자리와 타슈 대여소 전부에, 특별한 퀘스트는 종류마다 가까운 곳 몇 개만 남긴 목록.
        역할: 특별한 퀘스트가 추천을 다 채우지 않게 하고, 한낮에 밤 산책을 권하지 않는다.
        호출 예시: places = self._pick_special_places(local_places, is_now=True)
        """
        now = utc_now()
        picked: list[TourPlaceCandidate] = []
        counts = dict.fromkeys(QUEST_KINDS, 0)
        for place in sorted(places, key=lambda item: item.distance_meters or 0):
            special = SPECIAL_QUESTS_BY_ID.get(place.content_id)
            if special is not None:
                if counts[special.kind] >= MAX_SPECIAL_PER_KIND or (is_now and not special.is_open_soon(now)):
                    continue
                counts[special.kind] += 1
            picked.append(place)
        return picked

    def _attach_special_fields(self, recommendations: list[dict[str, Any]]) -> None:
        """
        입력: 추천 항목.
        출력: 없음. 특별한 퀘스트에 문제, 시간, 도장판을 더한다.
        역할: 도장은 한 번에 읽어 추천마다 따로 조회하지 않는다.
        호출 예시: self._attach_special_fields(recommendations)
        """
        special_items = [item for item in recommendations if item["place"]["contentId"] in SPECIAL_QUESTS_BY_ID]
        if not special_items:
            return
        stamps = self.repository.get_quest_stamps(item["quest"]["instanceId"] for item in special_items)
        for item in special_items:
            place, quest = item["place"], item["quest"]
            # 변수 의미: 지도와 기사님이 알아보는 실제 장소 이름이다. "동춘당 현장 퀴즈"로는 길을 찾을 수 없다.
            spot = SPECIAL_QUESTS_BY_ID[place["contentId"]].spot
            place.update(titleKo=spot, visitInfo=visit_info(spot))
            quest.update(special_quest_fields(place["contentId"], stamps.get(quest["instanceId"], {})))

    @staticmethod
    def _distance_score(place: TourPlaceCandidate) -> int:
        """
        입력: 거리를 채운 장소 후보.
        출력: 가까울수록 높은 0~60점. 거리를 모르면 40점.
        역할: 기본 점수에서 거리 몫만 따로 뺄 수 있게 한다.
        호출 예시: self._distance_score(place)
        """
        return 40 if place.distance_meters is None else max(0, 60 - int(place.distance_meters // 100))

    def _with_open_quests(
        self, user_id: str, recommendations: list[dict[str, Any]], latitude: float, longitude: float,
    ) -> list[dict[str, Any]]:
        """
        입력: 사용자 ID, 추천 항목, 기준 좌표.
        출력: 진행 중이지만 이번 추천에 빠진 퀘스트를 뒤에 더한 추천 항목.
        역할: 다른 동네로 옮겨 추천이 바뀌어도 시작한 퀘스트가 화면에서 사라지지 않게 한다.
        호출 예시: items = self._with_open_quests("demo-user", items, 36.3275, 127.4273)
        """
        shown_ids = {item["quest"]["instanceId"] for item in recommendations}
        for instance in self.repository.list_open_quest_instances(user_id):
            snapshot = instance.get("place_snapshot") or {}
            if instance["instance_id"] in shown_ids or not snapshot.get("contentId"):
                continue
            # 변수 의미: 수락할 때 보존한 좌표로 되살린 장소다.
            place = with_distances([TourPlaceCandidate(
                content_id=snapshot["contentId"], title=snapshot["title"],
                latitude=snapshot["latitude"], longitude=snapshot["longitude"],
                category_code=snapshot["categoryCode"], category_name=snapshot.get("categoryName", ""),
                summary="", distance_meters=None, source=snapshot.get("source", ""),
                address=snapshot.get("address", ""), place_kind=snapshot.get("placeKind", ""),
            )], latitude, longitude)[0]
            recommendations.append({
                "score": 0,
                "place": place.to_public_dict(),
                "quest": self._quest_payload_from_joined(instance),
                "travel": travel_info(latitude, longitude, place),
            })
        return recommendations

    def _score_place(
        self,
        place: TourPlaceCandidate,
        preferred_categories: set[str],
        recommendation_profile: dict[str, Any],
        mode: str = "nearby",
    ) -> int:
        """
        입력: 장소 후보, 사용자 선호 카테고리 집합, 완료 및 뱃지 진행 프로필, 추천 모드.
        출력: 추천 점수 정수.
        역할: 거리, 선호도, 완료 이력, 미획득 뱃지, 시간대 조건을 반영한 규칙 기반 점수를 계산한다.
        호출 예시: score = self._score_place(place, {\"nature\"}, profile)
        """
        # 변수 의미: 거리 기반 점수다.
        distance_score = self._distance_score(place)
        # 변수 의미: 선호 카테고리 보너스다.
        preference_bonus = 25 if place.category_code in preferred_categories else 5
        # 변수 의미: 카테고리별 완료 횟수다.
        completion_counts = recommendation_profile.get("completionCounts", {})
        # 변수 의미: 같은 카테고리 반복을 줄이기 위한 패널티다.
        completion_penalty = min(20, int(completion_counts.get(place.category_code, 0)) * 5)
        # 변수 의미: 다음 미획득 뱃지까지 남은 XP 정보다.
        next_badge_remaining_xp = recommendation_profile.get("nextBadgeRemainingXp", {})
        # 변수 의미: 곧 획득 가능한 뱃지에 주는 보너스다.
        badge_bonus = 20 if next_badge_remaining_xp.get(place.category_code, 9999) <= 80 else 8
        # 변수 의미: 한국 시간 기준 현재 시각이다.
        korea_hour = (utc_now().hour + 9) % 24
        # 변수 의미: 야경 명소의 시간대 점수다. 지금 갈 곳을 찾을 때 밤이 아니면 뒤로 미룬다.
        time_bonus = 0
        if place.category_code == "nightview":
            if NIGHTVIEW_START_HOUR <= korea_hour <= NIGHTVIEW_LAST_HOUR:
                time_bonus = 12
            elif mode == "nearby":
                time_bonus = -NIGHTVIEW_DAYTIME_PENALTY
        # 변수 의미: fallback이나 live 모두 같은 구조로 사용하기 위한 기본 보너스다.
        availability_bonus = 10
        return max(0, distance_score + preference_bonus + badge_bonus + time_bonus + availability_bonus - completion_penalty)

    def _verify_completion(
        self,
        user_id: str,
        instance: dict[str, Any],
        payload: dict[str, Any],
        special: SpecialQuest | None = None,
        stops_left: Collection[Stop] = (),
        is_address_receipt: bool = False,
    ) -> tuple[dict[str, Any], float]:
        """
        입력: 사용자 ID, 퀘스트 인스턴스, 인증 요청 페이로드, 특별한 퀘스트의 조건, 걷기 퀘스트에서 남은 곳, 도로명만 맞은 영수증을 냈는지.
        출력: 인증 결과와 이동 거리 km.
        역할: baseline GPS 정확도와 반경 조건을 확인한다. 도로명만 맞은 영수증이 있으면 반경을 넓힌다. 걷기 퀘스트는 남은 곳 가운데 가장 가까운 곳을 기준으로 본다.
        호출 예시: verification, distance_km = self._verify_completion(user_id, instance, payload)
        """
        try:
            # 변수 의미: 클라이언트가 제출한 위도다.
            latitude = float(payload.get("latitude"))
            # 변수 의미: 클라이언트가 제출한 경도다.
            longitude = float(payload.get("longitude"))
        except (TypeError, ValueError):
            return {"method": instance["verification_type"], "decision": "rejected", "reason": "invalid_location"}, 0.0

        try:
            # 변수 의미: 브라우저 위치 정확도 미터 값이다.
            accuracy_meters = float(payload.get("accuracyMeters", payload.get("accuracy", UNKNOWN_ACCURACY_METERS)))
        except (TypeError, ValueError):
            accuracy_meters = UNKNOWN_ACCURACY_METERS

        # 변수 의미: 수락 때 고정한 사용자 소유 장소 정보다.
        place_snapshot = instance.get("place_snapshot")
        # 변수 의미: 라이브 관광지나 직접 정리한 장소를 수락한 경우에만 사용하는 고정된 완료 인증 기준이다.
        has_live_snapshot = (
            instance.get("status") in {"accepted", "in_progress"}
            and isinstance(place_snapshot, dict)
            and place_snapshot.get("source") in {"tourapi", LOCAL_QUEST_SOURCE}
        )
        if has_live_snapshot:
            # 변수 의미: 일일 갱신과 관계없이 유지하는 수락 당시 장소 좌표다.
            target_latitude, target_longitude = place_snapshot["latitude"], place_snapshot["longitude"]
            # 변수 의미: 방문 인증 반경이다. 예전에 더 좁은 값으로 수락한 퀘스트도 지금 기준으로 인정한다.
            allowed_radius_meters = max(instance.get("allowed_radius_meters") or 0, VERIFICATION_RADIUS_METERS)
        else:
            # 변수 의미: 예시 또는 이전 인스턴스에서 기존 방식으로 조회한 장소 후보다.
            place = self.cache.find_place_for_user(user_id, instance["place_content_id"])
            if place is None:
                place = self._refetch_place_for_completion(user_id, instance, latitude, longitude)
            if place is None:
                return {"method": instance["verification_type"], "decision": "needs_review", "reason": "place_cache_missing"}, 0.0
            target_latitude, target_longitude = place.latitude, place.longitude
            allowed_radius_meters = VERIFICATION_RADIUS_METERS

        # 변수 의미: 걷기 퀘스트에서 이번에 확인할 곳이다. 반경 안에 들어온 정도로 골라 넓은 곳이 불리하지 않게 한다.
        stop = min(
            stops_left, default=None,
            key=lambda each: haversine_meters(latitude, longitude, each.latitude, each.longitude) - each.radius_meters,
        )
        if stop is not None:
            target_latitude, target_longitude, allowed_radius_meters = stop.latitude, stop.longitude, stop.radius_meters
        elif special is not None:
            allowed_radius_meters = special.radius_meters
        elif is_address_receipt:
            allowed_radius_meters = ADDRESS_RECEIPT_RADIUS_METERS

        # 오차가 인정 거리보다 크면 그 안에 있는지 알 수 없다. 실내에서는 오차가 100m를 넘기 쉬워 그보다 좁히지 않는다.
        if not accuracy_meters <= allowed_radius_meters:
            return {
                "method": instance["verification_type"],
                "decision": "needs_review",
                "reason": "low_gps_accuracy",
                "accuracyMeters": accuracy_meters,
            }, 0.0

        # 변수 의미: 제출 좌표와 장소 좌표 사이 거리다.
        distance_meters = haversine_meters(latitude, longitude, target_latitude, target_longitude)
        if distance_meters > allowed_radius_meters:
            return {
                "method": instance["verification_type"],
                "decision": "rejected",
                "reason": "outside_radius",
                "distanceMeters": round(distance_meters, 1),
                "allowedRadiusMeters": allowed_radius_meters,
                "accuracyMeters": accuracy_meters,
                **({"stopId": stop.stop_id, "stopName": text_in(stop.name, str(payload.get("lang") or "kor"))} if stop else {}),
            }, round(distance_meters / 1000, 3)

        # 변수 의미: 퀘스트 인증 방식이다.
        verification_type = str(instance["verification_type"])
        # 변수 의미: 임시 GPS-only 판정에서 완료를 막지 않는 보조 인증 결과 목록이다.
        optional_checks: list[dict[str, Any]] = []
        if verification_type == RECEIPT_VERIFICATION_TYPE:
            # 변수 의미: 소비형 인증 사진 첨부 여부다.
            photo_attached = bool(payload.get("photoAttached") or payload.get("photoRef") or payload.get("objectKey"))
            optional_checks.append(
                {
                    "name": "photo_attached",
                    "passed": photo_attached,
                    "reason": "" if photo_attached else "photo_required",
                    "ignoredForDecision": True,
                }
            )

        if verification_type == "time_window_photo":
            # 변수 의미: 활동형 시간대 사진 첨부 여부다.
            photo_attached = bool(payload.get("photoAttached"))
            optional_checks.append(
                {
                    "name": "photo_attached",
                    "passed": photo_attached,
                    "reason": "" if photo_attached else "photo_required",
                    "ignoredForDecision": True,
                }
            )

        if verification_type == "checklist":
            # 변수 의미: 사용자가 제출한 체크리스트 완료 여부다.
            checklist_complete = bool(payload.get("checklistComplete", True))
            optional_checks.append(
                {
                    "name": "checklist_complete",
                    "passed": checklist_complete,
                    "reason": "" if checklist_complete else "checklist_incomplete",
                    "ignoredForDecision": True,
                }
            )

        # 변수 의미: 임시 GPS-only 완료 승인 결과다.
        verification_result: dict[str, Any] = {
            "method": instance["verification_type"],
            "decision": "approved",
            "decisionBasis": "gps_only_temporary",
            "distanceMeters": round(distance_meters, 1),
            "allowedRadiusMeters": allowed_radius_meters,
            "accuracyMeters": accuracy_meters,
        }
        if stop is not None:
            verification_result["stopId"] = stop.stop_id
        if optional_checks:
            verification_result["optionalChecks"] = optional_checks
        return verification_result, round(distance_meters / 1000, 3)

    def _refetch_place_for_completion(
        self,
        user_id: str,
        instance: dict[str, Any],
        latitude: float,
        longitude: float,
    ) -> TourPlaceCandidate | None:
        """
        입력: 사용자 ID, 퀘스트 인스턴스, 제출 좌표.
        출력: 라이브 재조회로 찾은 장소 후보 또는 None.
        역할: 30분 캐시가 만료돼도 설계서 §6.1의 라이브 재조회로 완료 인증 좌표를 복구한다.
        호출 예시: place = self._refetch_place_for_completion(user_id, instance, 36.3671, 127.3882)
        """
        # 변수 의미: 제출 좌표 주변에서 라이브 재조회한 장소 후보 목록과 원천 상태다.
        places, source_status = self.tour_client.fetch_nearby(latitude, longitude, "all", 20000)
        # 변수 의미: 퀘스트가 참조하는 contentId와 일치하는 장소 후보다.
        matched_place = next((place for place in places if place.content_id == instance["place_content_id"]), None)
        if matched_place is None:
            return None
        self.cache.set(user_id, build_region_key(latitude, longitude), "all", places, source_status)
        return matched_place

    def find_receipt_quest(self, user_id: str, instance_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID, 사용자별 퀘스트 인스턴스 ID.
        출력: 영수증을 낼 수 있는 진행 중인 퀘스트.
        역할: 요금이 드는 글자 인식을 부르기 전에 남의 퀘스트, 시작하지 않은 퀘스트, 위치로만 인증하는 퀘스트를 거른다.
        호출 예시: quest = service.find_receipt_quest("usr_x", "uqi_x")
        """
        instance = self.repository.get_instance_with_quest(user_id, instance_id)
        if (
            instance is None
            or instance["status"] not in {"accepted", "in_progress"}
            or instance["verification_type"] != RECEIPT_VERIFICATION_TYPE
        ):
            raise ValueError("영수증을 낼 수 있는 퀘스트가 아니에요.")
        return instance

    def _normalize_photo_ref(self, user_id: str, payload: dict[str, Any]) -> str | None:
        """
        입력: 사용자 ID와 완료 인증 요청 페이로드.
        출력: 현재 사용자 prefix에 속한 Object Storage 객체 키 또는 None.
        역할: 완료 기록에 저장할 사진 참조가 다른 사용자 경로를 가리키지 않게 한다.
        호출 예시: photo_ref = self._normalize_photo_ref("usr_x", {"photoRef": "users/usr_x/..."})
        """
        # 변수 의미: 클라이언트가 제출한 사진 객체 키 후보 값이다.
        raw_photo_ref = str(payload.get("photoRef") or payload.get("objectKey") or "").strip()
        if not raw_photo_ref:
            return None

        # 변수 의미: 현재 사용자에게 허용된 Object Storage 객체 키 prefix다.
        allowed_prefix = f"users/{sanitize_object_key_token(user_id, 'user')}/"
        if raw_photo_ref.startswith("/") or "/../" in f"/{raw_photo_ref}/":
            raise ValueError("Invalid photoRef.")
        if not raw_photo_ref.startswith(allowed_prefix):
            raise ValueError("photoRef is outside the current user prefix.")
        return raw_photo_ref

    def _quest_payload(self, reusable_quest: dict[str, Any], instance: dict[str, Any]) -> dict[str, Any]:
        """
        입력: 공용 퀘스트 row와 사용자별 인스턴스 row.
        출력: 공개 API용 퀘스트 딕셔너리.
        역할: DB 컬럼명을 프론트엔드 계약에 맞게 변환한다.
        호출 예시: payload = self._quest_payload(quest, instance)
        """
        # 변수 의미: 이미 수락한 인스턴스에 고정한 퀘스트 조건이다.
        quest_snapshot = instance.get("quest_snapshot_json")
        if isinstance(quest_snapshot, dict):
            reusable_quest = {
                **reusable_quest, **quest_snapshot,
                "id": quest_snapshot["reusable_quest_id"],
            }
        return {
            "instanceId": instance["id"],
            "reusableQuestId": reusable_quest["id"],
            "title": reusable_quest["title"],
            "description": reusable_quest["description"],
            "type": reusable_quest["type"],
            "categoryCode": reusable_quest["category_code"],
            "rewardCategory": completion_theme(
                reusable_quest["category_code"], reusable_quest["place_name"], reusable_quest["title"],
                (instance.get("place_snapshot_json") or {}).get("placeKind", ""),
            ),
            "rewardXp": reusable_quest["reward_xp"],
            "estimatedMinutes": estimated_stay_minutes(
                reusable_quest["category_code"], (instance.get("place_snapshot_json") or {}).get("placeKind", ""),
            ),
            "verificationType": reusable_quest["verification_type"],
            "placeReference": {
                "contentId": reusable_quest["place_content_id"],
                "placeName": reusable_quest["place_name"],
            },
            "status": instance["status"],
            "recommendedAt": instance["recommended_at"],
            "acceptedAt": instance["accepted_at"],
            "expiresAt": instance["expires_at"],
            "completedAt": instance["completed_at"],
            "source": reusable_quest["source"],
            "reviewStatus": reusable_quest["review_status"],
        }

    def _quest_payload_from_joined(self, instance: dict[str, Any]) -> dict[str, Any]:
        """
        입력: 인스턴스와 공용 퀘스트가 조인된 row 딕셔너리.
        출력: 공개 API용 퀘스트 딕셔너리.
        역할: 수락과 완료 조회 결과를 추천 API와 같은 형태로 맞춘다.
        호출 예시: payload = self._quest_payload_from_joined(instance)
        """
        return {
            "instanceId": instance["instance_id"],
            "reusableQuestId": instance["reusable_quest_id"],
            "title": instance["title"],
            "description": instance["description"],
            "type": instance["type"],
            "categoryCode": instance["category_code"],
            "rewardCategory": completion_theme(
                instance["category_code"], instance["place_name"], instance["title"],
                (instance.get("place_snapshot") or {}).get("placeKind", ""),
            ),
            "rewardXp": instance["reward_xp"],
            "estimatedMinutes": estimated_stay_minutes(
                instance["category_code"], (instance.get("place_snapshot") or {}).get("placeKind", ""),
            ),
            "verificationType": instance["verification_type"],
            "placeReference": {
                "contentId": instance["place_content_id"],
                "placeName": instance["place_name"],
            },
            "status": instance["status"],
            "recommendedAt": instance["recommended_at"],
            "acceptedAt": instance["accepted_at"],
            "expiresAt": instance["expires_at"],
            "completedAt": instance["completed_at"],
            "source": instance["source"],
        }
