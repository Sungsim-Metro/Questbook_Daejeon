# 타슈 대여소 자료의 정규화, 원천 전환, 캐시, 인증키 취급을 검증한다.
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.error import URLError
from urllib.request import Request

import pytest

from questbook_api.integrations.tashu import client as tashu
from questbook_api.integrations.tashu.client import CITYBIKES_ENDPOINT, TASHU_STATION_ENDPOINT, TashuClient


def official(**changes: Any) -> dict[str, Any]:
    row = {
        "id": "ST0003", "name": "탄방동 한사랑병원", "x_pos": "36.348446", "y_pos": "127.390052",
        "address": "대전광역시 서구 탄방동 730", "parking_count": 3,
    }
    return {"count": 1, "next": None, "previous": None, "results": [{**row, **changes}]}


def citybikes(age: timedelta = timedelta(minutes=1)) -> dict[str, Any]:
    collected_at = (datetime.now(timezone.utc) - age).isoformat() + "Z"
    return {"network": {"stations": [{
        "id": "abc", "name": "천동 주공아파트", "latitude": 36.308115, "longitude": 127.449764, "free_bikes": 5,
        "empty_slots": None, "timestamp": collected_at, "extra": {"uid": "ST1008", "address": "대전광역시 동구 가오동 394"},
    }]}}


def install(monkeypatch: pytest.MonkeyPatch, answers: dict[str, Any]) -> list[Request]:
    calls: list[Request] = []

    def upstream(request: Request, _timeout: float) -> Any:
        calls.append(request)
        answer = answers[request.full_url]
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(tashu, "read_payload_with_deadline", upstream)
    return calls


def test_official_reads_swapped_coordinates_and_keeps_token_out_of_redirects(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = install(monkeypatch, {TASHU_STATION_ENDPOINT: official()})
    payload = TashuClient(" secret ").fetch_nearby(36.35, 127.38)
    assert payload["source"] == "official"
    assert payload["stations"] == [{
        "id": "ST0003", "name": "탄방동 한사랑병원", "address": "대전광역시 서구 탄방동 730",
        "latitude": 36.348446, "longitude": 127.390052, "bikes": 3,
    }]
    assert calls[0].unredirected_hdrs == {"Api-token": "secret"}
    assert "secret" not in calls[0].full_url and "Api-token" not in calls[0].headers


def test_works_without_token(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = install(monkeypatch, {CITYBIKES_ENDPOINT: citybikes()})
    client = TashuClient("")
    payload = client.fetch_nearby(36.35, 127.38)
    assert (payload["source"], payload["stations"][0]["id"], payload["stations"][0]["bikes"]) == ("citybikes", "ST1008", 5)
    client.fetch_nearby(36.30, 127.44)
    assert len(calls) == 1


@pytest.mark.parametrize("answer", [
    URLError("down"), TimeoutError(), {"error_code": "1001", "message": "권한이 없습니다."}, [],
    {**official(), "next": "https://example.com"}, official(x_pos="0"), official(name="정비대기 센터"),
])
def test_falls_back_when_official_fails(monkeypatch: pytest.MonkeyPatch, answer: Any) -> None:
    calls = install(monkeypatch, {TASHU_STATION_ENDPOINT: answer, CITYBIKES_ENDPOINT: citybikes()})
    assert TashuClient("secret").fetch_nearby(36.35, 127.38)["source"] == "citybikes"
    assert not calls[1].unredirected_hdrs


def test_hides_old_or_unreadable_counts_but_keeps_locations(monkeypatch: pytest.MonkeyPatch) -> None:
    install(monkeypatch, {CITYBIKES_ENDPOINT: citybikes(timedelta(hours=2)), TASHU_STATION_ENDPOINT: official(parking_count=None)})
    assert TashuClient("").fetch_nearby(36.35, 127.38)["stations"][0]["bikes"] is None
    assert TashuClient("secret").fetch_nearby(36.35, 127.38)["stations"][0]["bikes"] is None


def test_failure_rests_then_reuses_last_list(monkeypatch: pytest.MonkeyPatch) -> None:
    clock = [1000.0]
    monkeypatch.setattr(tashu, "monotonic", lambda: clock[0])
    answers: dict[str, Any] = {CITYBIKES_ENDPOINT: URLError("down")}
    calls = install(monkeypatch, answers)
    client = TashuClient("")
    assert client.fetch_nearby(36.35, 127.38)["available"] is False
    client.fetch_nearby(36.35, 127.38)
    assert len(calls) == 1
    answers[CITYBIKES_ENDPOINT] = citybikes()
    clock[0] += tashu.FAILURE_TTL_SECONDS
    assert client.fetch_nearby(36.35, 127.38)["available"] is True
    answers[CITYBIKES_ENDPOINT] = URLError("down")
    clock[0] += tashu.CACHE_TTL_SECONDS
    assert client.fetch_nearby(36.35, 127.38)["available"] is True
    assert len(calls) == 3


def test_returns_nearest_stations_first(monkeypatch: pytest.MonkeyPatch) -> None:
    rows = [official(id=f"ST{index}", x_pos=str(36.2 + index / 1000))["results"][0] for index in range(300)]
    install(monkeypatch, {TASHU_STATION_ENDPOINT: {**official(), "results": rows}})
    stations = TashuClient("secret").fetch_nearby(36.4, 127.39)["stations"]
    assert len(stations) == tashu.STATION_LIMIT
    assert stations[0]["id"] == "ST200"
