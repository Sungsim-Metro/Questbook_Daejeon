# 장소 상세의 카카오맵 페이지 찾기와 오디오 가이드 이름 비교를 검사한다.
from __future__ import annotations

import json
from typing import Any
from unittest.mock import MagicMock, patch

import pytest

from questbook_api.integrations.kakao_local.client import KakaoPlaceClient, compare_name, pick_place_id
from questbook_api.integrations.tourapi.client import TourApiClient, is_story_about
from test_naver_integrations import FakeUpstream


def document(place_id: str, name: str) -> dict[str, str]:
    return {"id": place_id, "place_name": name}


@pytest.mark.parametrize(("name", "documents", "expected"), [
    ("한밭수목원", [document("1", "한밭수목원 주차장"), document("2", "한밭수목원")], "2"),
    ("성심당", [document("1", "성심당 케익부띠끄"), document("2", "성심당 본점")], "2"),
    ("대전 엑스포다리", [document("7", "엑스포다리")], "7"),
    ("대전시립미술관", [document("3", "이응노미술관")], ""),
    ("한빛탑", [document("../x", "한빛탑"), None], ""),
    ("", [document("1", "한빛탑")], ""),
])
def test_picks_only_the_same_place(name: str, documents: list[Any], expected: str) -> None:
    assert pick_place_id(name, documents) == expected


def test_compare_name_keeps_short_names_whole() -> None:
    assert compare_name("대전역") == "대전역"
    assert compare_name("대전광역시 중앙시장 (대전)") == "중앙시장"


def test_kakao_page_is_searched_once_and_never_exposes_the_key() -> None:
    upstream = FakeUpstream({"documents": [document("9118624", "성심당 본점")]})
    client = KakaoPlaceClient("rest-key", upstream)
    first = client.find_page("성심당 본점", 36.32768, 127.42731)
    assert first == {"available": True, "reason": "", "url": "https://place.map.kakao.com/9118624"}
    assert client.find_page("성심당  본점", 36.32769, 127.42732) == first
    assert len(upstream.calls) == 1
    _base_url, _path, params, headers = upstream.calls[0]
    assert (params["x"], params["y"]) == (127.42731, 36.32768)
    assert headers["Authorization"] == "KakaoAK rest-key"
    assert "rest-key" not in json.dumps(first)


@pytest.mark.parametrize(("key", "upstream", "reason"), [
    ("", FakeUpstream({}), "not_configured"),
    ("key", FakeUpstream({"documents": []}), "no_match"),
    ("key", FakeUpstream({}, status=429), "upstream_error"),
    ("key", FakeUpstream(RuntimeError("down")), "upstream_error"),
])
def test_kakao_page_is_hidden_when_unavailable(key: str, upstream: FakeUpstream, reason: str) -> None:
    assert KakaoPlaceClient(key, upstream).find_page("한빛탑", 36.37, 127.38) == {
        "available": False, "reason": reason, "url": "",
    }


@pytest.mark.parametrize(("place", "story", "expected"), [
    ("대전시립미술관", "이응노미술관", False),
    ("이응노미술관", "대전 이응노미술관", True),
    ("한밭수목원", "한밭수목원 동원", True),
    ("대전역", "대전역사박물관", False),
    ("미술관", "이응노미술관", False),
    ("", "이응노미술관", False),
])
def test_story_must_be_about_the_place(place: str, story: str, expected: bool) -> None:
    assert is_story_about(place, story) is expected


def test_audio_guide_skips_a_closer_story_of_another_place() -> None:
    stories = [
        {"title": "이응노미술관", "script": "이응노 해설", "mapX": "127.3861", "mapY": "36.3666"},
        {"title": "대전시립미술관", "script": "시립미술관 해설", "mapX": "127.3870", "mapY": "36.3672"},
    ]
    payload = {"response": {"header": {"resultCode": "0000"}, "body": {"items": {"item": stories}}}}
    response = MagicMock()
    response.__enter__.return_value.read.return_value = json.dumps(payload).encode("utf-8")
    client = TourApiClient("key")
    with patch("questbook_api.integrations.tourapi.client.urlopen", return_value=response):
        assert client.find_audio_guide("대전시립미술관", 36.3666, 127.3861)["script"] == "시립미술관 해설"
        assert client.find_audio_guide("한밭수목원", 36.3666, 127.3861) is None
