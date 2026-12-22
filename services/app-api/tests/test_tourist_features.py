# 관광객용 기능(날씨 맞춤, 반나절 코스, 한산한 날, 언어별 장소명)의 단위 테스트다.
from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path
import sys
import unittest
from typing import Any
from unittest.mock import patch

# 변수 의미: pytest가 src 패키지를 찾을 수 있도록 테스트 기준 경로를 등록한다.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from questbook_api.application.course_planner import plan_course, travel_leg  # noqa: E402
from questbook_api.application.quest_generation import (  # noqa: E402
    LOCALIZED_QUEST_TEMPLATE_TEXTS,
    QUEST_TEMPLATES,
    build_localized_quest_text,
    estimated_stay_minutes,
)
from questbook_api.application.weather_fit import weather_fit, weather_situation  # noqa: E402
from questbook_api.catalog_sync import sync_place_name_localizations  # noqa: E402
from questbook_api.domain.models import TourPlaceCandidate  # noqa: E402
from questbook_api.domain.place_environment import place_environment  # noqa: E402
from questbook_api.integrations.tourapi.client import (  # noqa: E402
    FALLBACK_PLACE_DETAILS,
    TourApiClient,
    extract_parenthetical_name,
    strip_localized_parenthetical,
)
from questbook_api.integrations.tourapi.crowding import (  # noqa: E402
    CrowdingClient,
    crowd_level,
    district_code_from_address,
)
from questbook_api.server import translate_recommendation_texts  # noqa: E402


# 변수 의미: 코스 계산의 출발점인 성심당 본점 좌표다.
ORIGIN = (36.3275, 127.4273)


def make_item(
    content_id: str, category_code: str, latitude: float, longitude: float,
    *, score: int = 50, environment: str = "mixed",
) -> dict[str, Any]:
    """
    입력: 장소 ID, 카테고리, 좌표, 점수, 실내 여부.
    출력: 추천 API 항목과 같은 모양의 딕셔너리.
    역할: 코스 계산 테스트의 후보를 짧게 만든다.
    호출 예시: item = make_item("a", "market", 36.3275, 127.4273)
    """
    return {
        "score": score,
        "place": {
            "contentId": content_id, "title": content_id, "latitude": latitude, "longitude": longitude,
            "categoryCode": category_code, "environment": environment,
        },
        "quest": {"rewardXp": 10, "status": "recommended", "estimatedMinutes": estimated_stay_minutes(category_code)},
    }


def upstream_payload(items: list[dict[str, Any]]) -> dict[str, Any]:
    """
    입력: 원천 item 목록.
    출력: 공공데이터포털 공통 성공 응답 모양.
    역할: 실제 호출 없이 파서를 검증한다.
    호출 예시: payload = upstream_payload([{"tAtsNm": "한밭수목원"}])
    """
    return {"response": {"header": {"resultCode": "0000"}, "body": {
        "items": {"item": items}, "totalCount": len(items), "pageNo": 1, "numOfRows": 1000,
    }}}


class WeatherFitTest(unittest.TestCase):
    """
    입력: 정규화된 예보와 장소 정보.
    출력: 날씨 상황과 실내 추천 여부.
    역할: 비·눈·폭염·한파에만 실내를 올리는지 검증한다.
    호출 예시: pytest tests/test_tourist_features.py -k WeatherFit
    """

    def test_situation_from_forecast(self) -> None:
        for forecast, expected in (
            ({"condition": "비", "temperatureC": 12.0, "precipitationProbability": 80}, "rain"),
            ({"condition": "흐림", "temperatureC": 20.0, "precipitationProbability": 60}, "rain"),
            ({"condition": "눈", "temperatureC": 0.0, "precipitationProbability": 90}, "snow"),
            ({"condition": "맑음", "temperatureC": 33.0, "precipitationProbability": 0}, "hot"),
            ({"condition": "맑음", "temperatureC": -5.0, "precipitationProbability": 0}, "cold"),
            ({"condition": "맑음", "temperatureC": 20.0, "precipitationProbability": 10}, "clear"),
            ({"unavailable": True}, "unknown"),
            (None, "unknown"),
        ):
            with self.subTest(forecast=forecast):
                self.assertEqual(weather_situation(forecast), expected)

    def test_clear_weather_never_changes_order(self) -> None:
        for environment in ("indoor", "outdoor", "mixed"):
            self.assertEqual(weather_fit("clear", environment), {"bonus": 0, "recommended": False})
            self.assertEqual(weather_fit("unknown", environment), {"bonus": 0, "recommended": False})

    def test_place_environment(self) -> None:
        self.assertEqual(place_environment("science", "국립중앙과학관"), "indoor")
        self.assertEqual(place_environment("nature", "한밭수목원"), "outdoor")
        self.assertEqual(place_environment("market", "대전중앙시장"), "mixed")
        self.assertEqual(place_environment("downtown", "대전창작센터", "14"), "indoor")
        self.assertEqual(place_environment("downtown", "이름 모를 곳"), "mixed")


class CoursePlannerTest(unittest.TestCase):
    """
    입력: 가짜 추천 항목.
    출력: 방문 순서와 시간 합계.
    역할: 시간 한도, 날씨, 야경 시간 규칙을 검증한다.
    호출 예시: pytest tests/test_tourist_features.py -k CoursePlanner
    """

    def test_three_stops_fit_inside_budget_and_times_add_up(self) -> None:
        items = [
            make_item("bakery", "market", 36.3275, 127.4273),
            make_item("street", "downtown", 36.3284, 127.4277),
            make_item("museum", "science", 36.3300, 127.4290),
            make_item("far", "nature", 36.4600, 127.3900, score=60),
        ]
        course = plan_course(items, *ORIGIN, 180)
        self.assertEqual(len(course["stops"]), 3)
        self.assertLessEqual(course["totalMinutes"], 180)
        self.assertEqual(course["totalMinutes"], course["travelMinutes"] + course["stayMinutes"])
        self.assertNotIn("far", [stop["place"]["contentId"] for stop in course["stops"]])
        last_stop = course["stops"][-1]
        self.assertEqual(last_stop["arrivalMinutes"] + last_stop["stayMinutes"], course["totalMinutes"])

    def test_short_budget_returns_fewer_stops_instead_of_overrunning(self) -> None:
        items = [make_item(str(index), "market", 36.3275 + index * 0.001, 127.4273) for index in range(4)]
        course = plan_course(items, *ORIGIN, 65)
        self.assertEqual(len(course["stops"]), 2)
        self.assertLessEqual(course["totalMinutes"], 65)

    def test_rain_prefers_indoor_places(self) -> None:
        items = [
            *(make_item(f"out{index}", "nature", 36.3276, 127.4274, environment="outdoor") for index in range(3)),
            *(make_item(f"in{index}", "market", 36.3280, 127.4276, environment="indoor") for index in range(3)),
        ]
        course = plan_course(items, *ORIGIN, 240, situation="rain")
        self.assertTrue(all(stop["weatherFit"]["recommended"] for stop in course["stops"]))

    def test_night_view_only_after_sunset(self) -> None:
        items = [make_item("view", "nightview", 36.3276, 127.4274)]
        self.assertEqual(plan_course(items, *ORIGIN, 120, start_hour=13)["stops"], [])
        self.assertEqual(len(plan_course(items, *ORIGIN, 120, start_hour=18)["stops"]), 1)

    def test_same_place_appears_once_and_empty_candidates_are_safe(self) -> None:
        items = [make_item("same", "market", 36.3275, 127.4273), make_item("same", "market", 36.3275, 127.4273)]
        self.assertEqual(len(plan_course(items, *ORIGIN, 240)["stops"]), 1)
        self.assertEqual(plan_course([], *ORIGIN, 240)["totalMinutes"], 0)

    def test_long_leg_is_a_ride(self) -> None:
        self.assertEqual(travel_leg(*ORIGIN, 36.3284, 127.4277)["travelMode"], "walk")
        self.assertEqual(travel_leg(*ORIGIN, 36.3762, 127.3745)["travelMode"], "ride")


class CrowdingClientTest(unittest.TestCase):
    """
    입력: 가짜 집중률 응답.
    출력: 일주일 혼잡 예보.
    역할: 구 코드, 이름 매칭, 하루 캐시, 자료 없음 처리를 검증한다.
    호출 예시: pytest tests/test_tourist_features.py -k Crowding
    """

    TODAY = date(2026, 12, 22)
    ADDRESS = "대전광역시 서구 둔산대로 169"

    def rows(self, name: str, rates: list[float]) -> list[dict[str, str]]:
        return [
            {"tAtsNm": name, "baseYmd": (self.TODAY + timedelta(days=index)).strftime("%Y%m%d"), "cnctrRate": str(rate)}
            for index, rate in enumerate(rates)
        ]

    def test_forecast_uses_district_code_and_is_fetched_once_a_day(self) -> None:
        client = CrowdingClient("key")
        payload = upstream_payload(self.rows("한밭수목원", [80.0, 20.5, 55.0]))
        with patch(
            "questbook_api.integrations.tourapi.crowding.read_payload_with_deadline", return_value=payload,
        ) as request:
            forecast = client.fetch_forecast("한밭수목원", self.ADDRESS, self.TODAY)
            client.fetch_forecast("한밭 수목원", self.ADDRESS, self.TODAY)
        self.assertEqual(request.call_count, 1)
        self.assertIn("areaCd=30&signguCd=30170", request.call_args.args[0])
        self.assertTrue(forecast["available"])
        self.assertEqual([day["level"] for day in forecast["days"]], ["busy", "quiet", "normal"])
        self.assertEqual(forecast["quietestDate"], "2026-12-23")
        self.assertEqual(forecast["today"]["rate"], 80.0)

    def test_missing_data_is_reported_not_guessed(self) -> None:
        with patch(
            "questbook_api.integrations.tourapi.crowding.read_payload_with_deadline",
            return_value=upstream_payload(self.rows("다른 장소", [10.0])),
        ):
            self.assertEqual(
                CrowdingClient("key").fetch_forecast("한밭수목원", self.ADDRESS, self.TODAY)["reason"], "no_match",
            )
        self.assertEqual(CrowdingClient("").fetch_forecast("한밭수목원", self.ADDRESS)["reason"], "not_configured")
        self.assertEqual(
            CrowdingClient("key").fetch_forecast("어딘가", "서울특별시 중구 세종대로 110")["reason"], "no_match",
        )

    def test_failure_is_remembered_briefly(self) -> None:
        client = CrowdingClient("key")
        with patch(
            "questbook_api.integrations.tourapi.crowding.read_payload_with_deadline", side_effect=TimeoutError,
        ) as request:
            for _attempt in range(2):
                self.assertEqual(
                    client.fetch_forecast("한밭수목원", self.ADDRESS, self.TODAY)["reason"], "upstream_error",
                )
        self.assertEqual(request.call_count, 1)

    def test_district_and_level_boundaries(self) -> None:
        self.assertEqual(district_code_from_address("대전광역시 중구 대종로480번길 15"), "30140")
        self.assertEqual(district_code_from_address(""), "")
        self.assertEqual([crowd_level(rate) for rate in (39.9, 40.0, 69.9, 70.0)], ["quiet", "normal", "normal", "busy"])


class FakeNameRepository:
    """
    입력: 언어별 장소명 캐시.
    출력: 메모리 저장소.
    역할: DB 없이 이름 번역 흐름을 검증한다.
    호출 예시: repository = FakeNameRepository()
    """

    def __init__(self) -> None:
        self.localized: dict[str, dict[str, dict[str, str]]] = {"jpn": {}, "chs": {}}
        self.english: dict[str, dict[str, str]] = {}

    def get_place_name_translations(self, content_ids: list[str]) -> dict[str, dict[str, str]]:
        return {key: self.english[key] for key in content_ids if key in self.english}

    def get_place_name_localizations(self, content_ids: list[str], language: str) -> dict[str, dict[str, str]]:
        return {key: self.localized[language][key] for key in content_ids if key in self.localized[language]}

    def upsert_place_name_localizations(self, language: str, rows: list[tuple[str, str, str, str]]) -> None:
        for content_id, name_kor, name_local, _source in rows:
            self.localized[language][content_id] = {"nameKor": name_kor, "nameLocal": name_local}


class LocalizationTest(unittest.TestCase):
    """
    입력: 가짜 언어별 서비스 응답과 저장소.
    출력: 언어별 장소명과 퀘스트 문구.
    역할: 일문·중문 이름 확보와, 국문 이름·주소가 번역에 덮이지 않는지 검증한다.
    호출 예시: pytest tests/test_tourist_features.py -k Localization
    """

    def test_every_language_has_every_template_and_detail(self) -> None:
        for language in ("eng", "jpn", "chs"):
            self.assertEqual(set(LOCALIZED_QUEST_TEMPLATE_TEXTS[language]), set(QUEST_TEMPLATES))
            for details in FALLBACK_PLACE_DETAILS.values():
                self.assertTrue(details[language])
        self.assertIn("聖心堂", build_localized_quest_text("market", "聖心堂", "jpn")[0])

    def test_full_width_parentheses_are_supported(self) -> None:
        title = "ハンバッ樹木園（한밭수목원）"
        self.assertEqual(extract_parenthetical_name(title), "한밭수목원")
        self.assertEqual(strip_localized_parenthetical(title), "ハンバッ樹木園")

    def test_official_names_first_then_machine_translation(self) -> None:
        class FakeTranslation:
            calls: list[str] = []

            def translate_text(self, text: str, target_language: str) -> str:
                self.calls.append(f"{target_language}:{text}")
                return f"{target_language}-{text}"

        client = TourApiClient("key")
        translation = FakeTranslation()
        repository = FakeNameRepository()
        places = [
            TourPlaceCandidate("1", "한밭수목원", 36.36, 127.38, "nature", "자연 관찰", "", None, "tourapi"),
            TourPlaceCandidate("2", "대동천", 36.33, 127.44, "nature", "자연 관찰", "", None, "tourapi"),
        ]
        with patch(
            "questbook_api.integrations.tourapi.client.read_payload_with_deadline",
            return_value=upstream_payload([{"title": "ハンバッ樹木園(한밭수목원)"}]),
        ):
            sync_place_name_localizations(repository, client, translation, places)
            sync_place_name_localizations(repository, client, translation, places)
        self.assertEqual(repository.localized["jpn"]["1"]["nameLocal"], "ハンバッ樹木園")
        self.assertEqual(translation.calls, ["jpn:대동천", "chs:대동천"])

    def test_korean_name_and_address_survive_translation(self) -> None:
        repository = FakeNameRepository()
        repository.english["1"] = {"nameKor": "한밭수목원", "nameEng": "Hanbat Arboretum"}
        place = TourPlaceCandidate(
            "1", "한밭수목원", 36.36, 127.38, "nature", "자연 관찰", "", None, "tourapi",
            address="대전광역시 서구 둔산대로 169",
        ).to_public_dict()
        payload = {"stops": [{"place": place, "quest": {"categoryCode": "nature", "title": "", "description": ""}}]}
        translate_recommendation_texts(payload, repository, "jpn")
        self.assertEqual(place["title"], "Hanbat Arboretum")
        self.assertEqual(place["titleKo"], "한밭수목원")
        self.assertEqual(place["address"], "대전광역시 서구 둔산대로 169")
        self.assertIn("自然観察", payload["stops"][0]["quest"]["title"])

    def test_address_is_parsed_from_tourapi(self) -> None:
        places = TourApiClient("key")._parse_tourapi_payload(upstream_payload([{
            "contentid": "1", "title": "성심당", "mapx": "127.4273", "mapy": "36.3275",
            "addr1": "대전광역시 중구 대종로480번길 15", "addr2": "(은행동)",
        }]))
        self.assertEqual(places[0].address, "대전광역시 중구 대종로480번길 15 (은행동)")


if __name__ == "__main__":
    unittest.main()
