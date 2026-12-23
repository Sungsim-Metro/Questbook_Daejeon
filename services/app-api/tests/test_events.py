# 대전 축제·행사 알림이 끝난 행사를 빼고 가까운 순서로 나오는지 검증한다.
from __future__ import annotations

from typing import Any
from unittest.mock import patch

from questbook_api.integrations.tourapi.client import TourApiClient
from test_planning_service import service  # noqa: F401
from test_tourist_features import upstream_payload

PAYLOAD_READER = "questbook_api.integrations.tourapi.client.read_payload_with_deadline"


def festival_row(content_id: str, start: str, end: str) -> dict[str, str]:
    """
    입력: 원천 식별자와 YYYYMMDD 시작일, 종료일.
    출력: searchFestival2 응답의 축제 한 건.
    역할: 날짜만 바꿔 가며 알림 대상을 확인한다.
    호출 예시: festival_row("1", "20261231", "20270101")
    """
    return {
        "contentid": content_id, "title": f"축제 {content_id}", "contenttypeid": "15", "mapx": "127.42", "mapy": "36.32",
        "addr1": "대전광역시 중구", "eventstartdate": start, "eventenddate": end,
    }


def test_events_keep_open_and_upcoming_ones_in_order(service: Any) -> None:  # noqa: F811
    rows = [
        festival_row("later", "20270110", "20270111"), festival_row("soon", "20261231", "20270101"),
        festival_row("long", "20260301", "20270228"), festival_row("closing", "20261201", "20261223"),
        festival_row("ended", "20261201", "20261222"), festival_row("far", "20270123", "20270124"),
        festival_row("undated", "20261223", ""),
    ]
    service.tour_client = TourApiClient("key")
    with (
        patch(PAYLOAD_READER, return_value=upstream_payload(rows)) as request,
        patch("questbook_api.application.baseline_service.korea_today", return_value="2026-12-23"),
    ):
        response = service.get_events()
        service.get_events()
    places = [item["place"] for item in response["recommendations"]]
    assert [place["contentId"] for place in places] == ["closing", "long", "soon", "later"]
    assert (places[2]["eventStart"], places[2]["eventEnd"]) == ("2026-12-31", "2027-01-01")
    assert request.call_count == 1


def test_events_are_empty_without_a_key_and_survive_a_failure() -> None:
    assert TourApiClient("").fetch_festivals() == []
    client = TourApiClient("key")
    with patch(PAYLOAD_READER, return_value=upstream_payload([festival_row("1", "20261231", "20270101")])):
        assert len(client.fetch_festivals()) == 1
    client._festival_refresh_at = 0.0
    with patch(PAYLOAD_READER, side_effect=TimeoutError):
        assert len(client.fetch_festivals()) == 1
