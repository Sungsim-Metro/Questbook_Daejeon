# NAVER 블로그 후기와 Directions 5 택시 예상 연동의 단위·라우트 테스트다.
from __future__ import annotations

from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import sys
from threading import Thread
from typing import Any
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

# 변수 의미: pytest가 src 패키지를 찾을 수 있도록 테스트 기준 경로를 등록한다.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from questbook_api.domain.auth.tokens import create_access_token  # noqa: E402
from questbook_api.integrations.naver_maps.directions import MAX_PATH_POINTS, TaxiEstimateClient, thin_path  # noqa: E402
from questbook_api.integrations.naver_search.client import NaverBlogReviewClient, is_about_place  # noqa: E402
from questbook_api.integrations.naver_search.local import NaverLocalSearchClient  # noqa: E402
from questbook_api.server import AppState, create_handler  # noqa: E402
from questbook_api.settings import AppSettings  # noqa: E402


class FakeUpstream:
    """
    입력: 돌려줄 응답 본문과 상태 코드.
    출력: request_naver_json과 같은 모양의 호출 가능 객체.
    역할: 실제 네이버 호출 없이 요청 내용과 횟수를 확인한다.
    호출 예시: upstream = FakeUpstream({"items": []})
    """

    def __init__(self, payload: Any, status: int = 200) -> None:
        self.payload = payload
        self.status = status
        self.calls: list[tuple[str, str, dict[str, Any], dict[str, str]]] = []

    def __call__(self, base_url: str, path: str, params: dict[str, Any], headers: dict[str, str]):
        self.calls.append((base_url, path, params, headers))
        if isinstance(self.payload, Exception):
            raise self.payload
        return json.dumps(self.payload).encode("utf-8"), "application/json", self.status


def blog_item(title: str, link: str = "https://blog.naver.com/a/1", description: str = "", postdate: str = "20261201"):
    return {"title": title, "link": link, "description": description, "bloggername": "빵순이", "postdate": postdate}


class BlogReviewTest(unittest.TestCase):
    def test_shows_results_as_received_in_plain_text(self) -> None:
        upstream = FakeUpstream({"items": [
            blog_item("<b>성심당</b> 튀김소보로 &amp; 부추빵"),
            blog_item("대전 칼국수 맛집"),
            blog_item("성심당 이상한 링크", link="javascript:alert(1)"),
            blog_item("대전 여행", description="<b>성심당</b> 본점에 다녀왔다", postdate="?"),
        ]})
        result = NaverBlogReviewClient("id", "secret", upstream).fetch_reviews("성심당 본점")
        self.assertTrue(result["available"])
        self.assertEqual([item["title"] for item in result["items"]], ["성심당 튀김소보로 & 부추빵", "대전 칼국수 맛집", "대전 여행"])
        self.assertEqual([item["postedOn"] for item in result["items"]], ["2026-12-01", "2026-12-01", ""])
        base_url, path, params, headers = upstream.calls[0]
        self.assertEqual(base_url + path, "https://naverapihub.apigw.ntruss.com/search/v1/blog")
        self.assertEqual((params["query"], params["display"]), ("대전 성심당 본점 후기", 5))
        self.assertEqual(headers["X-NCP-APIGW-API-KEY-ID"], "id")

    def test_hides_everything_when_most_posts_are_about_other_places(self) -> None:
        upstream = FakeUpstream({"items": [blog_item("한밭수목원"), blog_item("엑스포다리")]})
        self.assertEqual(NaverBlogReviewClient("id", "secret", upstream).fetch_reviews("한밭수목원")["reason"], "no_match")

    def test_calls_every_time_but_pauses_after_the_quota_is_used_up(self) -> None:
        upstream = FakeUpstream({"items": [blog_item("한밭수목원")]})
        client = NaverBlogReviewClient("id", "secret", upstream)
        client.fetch_reviews("한밭수목원")
        client.fetch_reviews("한밭수목원")
        self.assertEqual(len(upstream.calls), 2)
        upstream.status = 429
        client.fetch_reviews("한밭수목원")
        upstream.status = 200
        self.assertEqual(client.fetch_reviews("성심당")["reason"], "upstream_error")
        self.assertEqual(len(upstream.calls), 3)

    def test_unavailable_reasons(self) -> None:
        self.assertEqual(NaverBlogReviewClient("", "", FakeUpstream({})).fetch_reviews("성심당")["reason"], "not_configured")
        for payload, status, reason in (
            ({"items": []}, 200, "no_match"),
            ({"error": "quota"}, 429, "upstream_error"),
            (RuntimeError("timeout"), 200, "upstream_error"),
            (["모양이 다른 응답"], 200, "upstream_error"),
        ):
            with self.subTest(payload=payload):
                client = NaverBlogReviewClient("id", "secret", FakeUpstream(payload, status))
                self.assertEqual(client.fetch_reviews("성심당"), {"available": False, "reason": reason, "items": []})

    def test_name_matching_ignores_spacing_and_parentheses(self) -> None:
        self.assertTrue(is_about_place("대전 엑스포과학공원(한빛탑)", "엑스포 과학공원 산책", ""))
        self.assertFalse(is_about_place("국립중앙과학관 천체관", "국립중앙과학관 후기", ""))


class TaxiEstimateTest(unittest.TestCase):
    START, GOAL = (36.33240, 127.43420), (36.32750, 127.42730)

    def route(self, **summary: Any) -> dict[str, Any]:
        return {"code": 0, "route": {"traoptimal": [{"summary": {"distance": 4300, "duration": 661000, **summary},
            "path": [[127.434201, 36.332401], [127.4273, 36.3275]]}]}}

    def test_converts_units_and_sends_longitude_first(self) -> None:
        upstream = FakeUpstream(self.route(taxiFare=8900))
        client = TaxiEstimateClient("id", "secret", upstream)
        self.assertEqual(client.estimate(self.START, self.GOAL), {
            "available": True, "reason": "", "minutes": 12, "distanceMeters": 4300, "fareWon": 8900,
            "path": [[127.4342, 36.3324], [127.4273, 36.3275]],
        })
        self.assertEqual(upstream.calls[0][2]["start"], "127.4342,36.3324")
        client.estimate((36.33241, 127.43421), self.GOAL)
        self.assertEqual(len(upstream.calls), 1)

    def test_long_path_is_thinned_but_keeps_both_ends(self) -> None:
        points = [[127 + index / 10000, 36.3] for index in range(1000)]
        path = thin_path(points)
        self.assertEqual(len(path), MAX_PATH_POINTS)
        self.assertEqual((path[0], path[-1]), (points[0], points[-1]))

    def test_no_route_and_missing_key_are_not_guessed(self) -> None:
        self.assertEqual(TaxiEstimateClient("", "", FakeUpstream({})).estimate(self.START, self.GOAL)["reason"], "not_configured")
        client = TaxiEstimateClient("id", "secret", FakeUpstream({"code": 1, "message": "같은 곳"}, 400))
        self.assertEqual(client.estimate(self.START, self.GOAL)["reason"], "no_route")

    def test_stops_calling_while_blocked(self) -> None:
        upstream = FakeUpstream({"error": "Quota Exceeded"}, 429)
        client = TaxiEstimateClient("id", "secret", upstream)
        for _ in range(3):
            self.assertEqual(client.estimate(self.START, self.GOAL)["reason"], "upstream_error")
        self.assertEqual(len(upstream.calls), 1)


def local_item(title: str, address: str = "대전광역시 서구 둔산중로 55", **fields: Any) -> dict[str, Any]:
    return {"title": title, "roadAddress": address, "category": "교통,운수>지하철,전철", "mapx": "1273849000", "mapy": "363504000", **fields}


class NaverLocalSearchClientTest(unittest.TestCase):
    def test_searches_daejeon_first_and_drops_other_cities(self) -> None:
        upstream = FakeUpstream({"items": [
            local_item("<b>시청역</b> 대전1호선"), local_item("시청역 1호선", "서울특별시 중구 세종대로 101"),
            local_item("좌표 없음", mapx=""),
        ]})
        places = NaverLocalSearchClient("id", "secret", upstream).search(" 시청역 ")
        self.assertEqual([place["label"] for place in places], ["시청역 대전1호선"])
        self.assertAlmostEqual(places[0]["x"], 127.3849)
        self.assertAlmostEqual(places[0]["y"], 36.3504)
        self.assertEqual([call[2]["query"] for call in upstream.calls], ["대전 시청역"])

    def test_full_page_is_searched_again_for_matching_names_without_cache(self) -> None:
        upstream = FakeUpstream({"items": [local_item(f"대전 가게 {index}") for index in range(5)]})
        client = NaverLocalSearchClient("id", "secret", upstream)
        self.assertEqual(len(client.search("대전 가게")), 5)
        self.assertEqual([call[2]["sort"] for call in upstream.calls], ["random", "comment"])
        client.search("대전 가게")
        self.assertEqual(len(upstream.calls), 4)

    def test_nearby_uses_the_neighborhood_and_skips_unsupported_themes(self) -> None:
        upstream = FakeUpstream({"items": [local_item("동네 빵집")]})
        client = NaverLocalSearchClient("id", "secret", upstream)
        self.assertEqual(len(client.search_nearby("유성구 도룡동", ["bread", "nature"])), 1)
        self.assertEqual([call[2]["query"] for call in upstream.calls], ["대전 유성구 도룡동 빵집"])
        self.assertEqual(client.search_nearby("유성구 도룡동", ["nature"]), [])
        self.assertEqual(client.search_nearby("", ["bread"]), [])

    def test_missing_key_and_failures_are_empty(self) -> None:
        self.assertEqual(NaverLocalSearchClient("", "", FakeUpstream({})).search("시청역"), [])
        for upstream in (FakeUpstream({}, status=429), FakeUpstream(RuntimeError("down")), FakeUpstream([])):
            self.assertEqual(NaverLocalSearchClient("id", "secret", upstream).search("시청역"), [])


class NaverRouteTest(unittest.TestCase):
    SECRET = "naver-route-test-secret-longer-than-32-characters"

    def setUp(self) -> None:
        settings = AppSettings(
            host="127.0.0.1", port=0, database_url="", redis_url="", cache_ttl_seconds=60, tourapi_service_key="",
            naver_maps_key_id="", naver_maps_key="", gemini_api_key="", jwt_secret=self.SECRET,
            public_base_url="http://localhost:8000", naver_oauth_client_id="", naver_oauth_client_secret="",
            google_oauth_client_id="", google_oauth_client_secret="",
        )
        state = AppState(
            settings=settings, repository=object(), cache=object(), service=object(), oauth_state=object(),
            blog_reviews=NaverBlogReviewClient("id", "secret", FakeUpstream({"items": [blog_item("성심당")]})),
            naver_local=NaverLocalSearchClient("id", "secret", FakeUpstream({"items": [local_item("동네 빵집")]})),
            taxi_estimate=TaxiEstimateClient("", "", FakeUpstream({})),
        )
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), create_handler(state))
        Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def get(self, path: str, signed_in: bool = True) -> tuple[int, dict[str, Any]]:
        headers = {"Authorization": f"Bearer {create_access_token('usr_a', 'demo-social', self.SECRET)}"} if signed_in else {}
        try:
            with urlopen(Request(f"http://127.0.0.1:{self.server.server_port}{path}", headers=headers), timeout=5) as response:
                return response.status, json.load(response)
        except HTTPError as error:
            with error:
                return error.code, json.load(error)

    def test_nearby_shops_and_place_search(self) -> None:
        nearby = "/api/places/nearby-shops?lat=36.35&lng=127.38&theme=bread"
        self.assertEqual(self.get(nearby, signed_in=False)[0], 401)
        self.assertEqual(self.get("/api/places/nearby-shops?lat=x&lng=1")[0], 400)
        # 지도 키가 없으면 동네를 알 수 없어 찾지 않는다.
        self.assertEqual(self.get(nearby)[1], {"area": "", "shops": []})
        with patch("questbook_api.server.find_daejeon_area", return_value="서구 둔산동"):
            self.assertEqual(self.get(nearby)[1]["shops"][0]["label"], "동네 빵집")
        self.assertEqual(self.get(f"/api/naver-map/geocode?query={quote('시청역')}")[1]["source"], "localSearch")

    def test_routes_require_login_and_valid_coordinates(self) -> None:
        reviews = f"/api/places/1/reviews?name={quote('성심당')}"
        taxi = "/api/naver-map/taxi-estimate?startLat=36.33&startLng=127.43&goalLat=36.32&goalLng=127.42"
        self.assertEqual(self.get(reviews, signed_in=False)[0], 401)
        self.assertEqual(self.get(taxi, signed_in=False)[0], 401)
        self.assertEqual(self.get("/api/places/1/shorts", signed_in=False)[0], 401)
        self.assertEqual(self.get("/api/places/1/shorts")[1], {"available": False, "items": []})
        self.assertEqual(self.get(reviews)[1]["items"][0]["title"], "성심당")
        self.assertEqual(self.get(taxi)[1]["reason"], "not_configured")
        self.assertEqual(self.get("/api/naver-map/taxi-estimate?startLat=999")[0], 400)


if __name__ == "__main__":
    unittest.main()
