# 장소 쇼츠 검색, 보관, 라우트를 검증한다.
from __future__ import annotations

from datetime import timedelta
from typing import Any
from urllib.parse import parse_qs, urlparse
from urllib.request import Request

import pytest

from questbook_api.application.place_shorts import REFRESH_AFTER, PlaceShortsService
from questbook_api.infrastructure.place_shorts import MAX_STORED_AGE
from questbook_api.integrations.youtube import client as youtube
from questbook_api.integrations.youtube.client import (
    SHORTS_COUNT, YouTubeSearchError, YouTubeShortsClient, parse_duration_seconds,
)
from test_catalog_integration import repository  # noqa: F401

# 변수 의미: 저장소 테스트에서 카탈로그에 넣어 둘 장소다.
CONTENT_ID = "126508"


def video(video_id: str, title: str = "성심당 튀김소보로", duration: str = "PT45S", size: tuple[str, str] = ("405", "720"), **extra: Any):
    return {
        "id": video_id,
        "snippet": {
            "title": title, "description": "", "channelTitle": "빵채널",
            "thumbnails": {"high": {"url": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"}},
        },
        "contentDetails": {"duration": duration, **extra.get("details", {})},
        "status": {"embeddable": extra.get("embeddable", True)},
        "player": {"embedWidth": size[0], "embedHeight": size[1]},
    }


def install_upstream(monkeypatch: pytest.MonkeyPatch, search: Any, videos: Any = None) -> list[Request]:
    calls: list[Request] = []

    def upstream(request: Request, _timeout: float) -> Any:
        calls.append(request)
        result = search if urlparse(request.full_url).path.endswith("/search") else videos
        if isinstance(result, Exception):
            raise result
        return {"items": result}

    monkeypatch.setattr(youtube, "read_payload_with_deadline", upstream)
    return calls


def test_keeps_only_playable_vertical_shorts_about_the_place_in_search_order(monkeypatch: pytest.MonkeyPatch) -> None:
    videos = [
        video("wide", size=("1280", "720")), video("long", duration="PT3M1S"), video("live", duration="P0D"),
        video("other", title="대전 칼국수"), video("locked", embeddable=False),
        video("blocked", details={"regionRestriction": {"blocked": ["KR"]}}),
        video("abroad", details={"regionRestriction": {"allowed": ["US"]}}),
        video("b"), video("a", duration="PT3M"),
    ]
    order = ["wide", "a", "long", "live", "other", "locked", "blocked", "abroad", "gone", "b"]
    calls = install_upstream(monkeypatch, [{"id": {"videoId": video_id}} for video_id in order], videos)
    shorts = YouTubeShortsClient("secret-key").search("성심당 본점")
    assert [short["videoId"] for short in shorts] == ["a", "b"]
    assert shorts[1] == {
        "videoId": "b", "title": "성심당 튀김소보로", "channelTitle": "빵채널",
        "thumbnailUrl": "https://i.ytimg.com/vi/b/hqdefault.jpg", "seconds": 45,
    }
    assert parse_qs(urlparse(calls[0].full_url).query)["q"] == ["대전 성심당 본점 쇼츠"]
    assert all("secret-key" not in call.full_url and call.get_header("X-goog-api-key") == "secret-key" for call in calls)


def test_limits_count_and_skips_detail_call_without_results(monkeypatch: pytest.MonkeyPatch) -> None:
    ids = [str(index) for index in range(20)]
    install_upstream(monkeypatch, [{"id": {"videoId": video_id}} for video_id in ids], [video(video_id) for video_id in ids])
    assert len(YouTubeShortsClient("key").search("성심당")) == SHORTS_COUNT
    calls = install_upstream(monkeypatch, [])
    assert YouTubeShortsClient("key").search("성심당") == []
    assert len(calls) == 1


def test_upstream_failure_is_not_an_empty_result(monkeypatch: pytest.MonkeyPatch) -> None:
    install_upstream(monkeypatch, TimeoutError())
    with pytest.raises(YouTubeSearchError):
        YouTubeShortsClient("key").search("성심당")


@pytest.mark.parametrize(("text", "seconds"), [("PT59S", 59), ("PT1M5S", 65), ("PT1H", 3600), ("P1DT1S", 0), (None, 0)])
def test_duration(text: Any, seconds: int) -> None:
    assert parse_duration_seconds(text) == seconds


class FakeClient:
    def __init__(self, api_key: str = "key") -> None:
        self.api_key = api_key
        self.names: list[str] = []
        self.result: Any = [{"videoId": "a"}]

    def search(self, place_name: str) -> list[dict[str, Any]]:
        self.names.append(place_name)
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


@pytest.fixture
def catalog(repository):  # noqa: F811
    repository._connection.execute(
        """
        INSERT INTO tourism_catalog_places(content_id, title, category_code, first_seen_at, last_seen_at)
        SELECT %s, '성심당 본점', code, now(), now() FROM categories LIMIT 1
        """,
        (CONTENT_ID,),
    )
    return repository


def make_older(repository, age: timedelta) -> None:  # noqa: F811
    repository._connection.execute("UPDATE place_shorts SET fetched_at = now() - %s", (age,))


def test_search_is_reused_and_only_known_places_are_searched(catalog) -> None:
    client = FakeClient()
    assert PlaceShortsService(catalog, client).fetch_shorts(CONTENT_ID) == {"available": True, "items": [{"videoId": "a"}]}
    # 서버를 다시 켠 상황이다.
    assert PlaceShortsService(catalog, client).fetch_shorts(CONTENT_ID)["available"]
    assert not PlaceShortsService(catalog, client).fetch_shorts("999")["available"]
    assert client.names == ["성심당 본점"]


def test_place_without_shorts_is_not_searched_again(catalog) -> None:
    client = FakeClient()
    client.result = []
    service = PlaceShortsService(catalog, client)
    assert [service.fetch_shorts(CONTENT_ID)["available"] for _ in range(2)] == [False, False]
    assert len(client.names) == 1


def test_failure_pauses_search_and_keeps_old_result_until_it_expires(catalog) -> None:
    client = FakeClient()
    PlaceShortsService(catalog, client).fetch_shorts(CONTENT_ID)
    make_older(catalog, REFRESH_AFTER)
    client.result = YouTubeSearchError()
    service = PlaceShortsService(catalog, client)
    assert [service.fetch_shorts(CONTENT_ID)["available"] for _ in range(2)] == [True, True]
    assert len(client.names) == 2
    make_older(catalog, MAX_STORED_AGE)
    assert not service.fetch_shorts(CONTENT_ID)["available"]


def test_without_key_nothing_is_read_or_searched() -> None:
    client = FakeClient(api_key="")
    assert PlaceShortsService(None, client).fetch_shorts(CONTENT_ID) == {"available": False, "items": []}
    assert client.names == []
