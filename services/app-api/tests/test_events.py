# 대전 축제·행사 알림이 끝난 행사를 빼고 가까운 순서로 나오는지 검증한다.
from __future__ import annotations

import json
from typing import Any
from unittest.mock import Mock, patch

import pytest

from questbook_api.application.event_hours_reader import EventHoursReader
from questbook_api.domain.event_hours import parse_event_hours
from questbook_api.integrations.daejeon_tour.client import (
    CALENDAR_URLS, DaejeonTourClient, normalize_event_title, page_text, parse_calendar,
)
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


def test_events_keep_open_and_upcoming_ones(service: Any) -> None:  # noqa: F811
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
    assert [place["contentId"] for place in places] == ["later", "soon", "long", "closing"]
    assert (places[1]["eventStart"], places[1]["eventEnd"]) == ("2026-12-31", "2027-01-01")
    assert request.call_count == 1


def test_events_are_empty_without_a_key_and_survive_a_failure() -> None:
    assert TourApiClient("").fetch_festivals() == []
    client = TourApiClient("key")
    with patch(PAYLOAD_READER, return_value=upstream_payload([festival_row("1", "20261231", "20270101")])):
        assert len(client.fetch_festivals()) == 1
    client._festival_refresh_at = 0.0
    with patch(PAYLOAD_READER, side_effect=TimeoutError):
        assert len(client.fetch_festivals()) == 1


def calendar_page(*rows: dict[str, str]) -> str:
    """
    입력: 누리집 일정 항목.
    출력: 일정 자료가 든 달력 화면 HTML.
    역할: 누리집에 접속하지 않고 파서를 검증한다.
    호출 예시: calendar_page(calendar_row("72", "불꽃 축제", "2026-12-31", "2027-01-01"))
    """
    return f"<script>\n    var calEvents = {json.dumps(list(rows), ensure_ascii=False)};\n    var today = 1;</script>"


def calendar_row(event_id: str, title: str, start: str, end: str, href: str = "") -> dict[str, str]:
    """
    입력: 식별자, 이름, 시작일, 종료일, 상세 주소.
    출력: 누리집 일정과 같은 모양의 항목. end는 누리집처럼 실제 종료일과 다르다.
    역할: 날짜와 이름만 바꿔 가며 확인한다.
    호출 예시: calendar_row("72", "불꽃 축제", "2026-12-31", "2027-01-01")
    """
    return {
        "id": event_id, "title": title, "start": start, "end": "2099-01-01", "wr_9": start, "wr_10": end, "wr_3": "축제",
        "wr_8": "옛터민속박물관", "thumb": "https://daejeontour.co.kr/poster.jpg",
        "href": href or f"https://daejeontour.co.kr/festival_djt/{event_id}",
    }


def test_calendar_keeps_facts_only_and_skips_broken_rows() -> None:
    events = parse_calendar(calendar_page(
        calendar_row("72", "&lt;신년&gt; 불꽃  축제", "2026-12-31", "2027-01-01"), calendar_row("1", "날짜 없음", "", ""),
        calendar_row("2", "거꾸로", "2026-12-31", "2026-12-01"), calendar_row("3", "다른 주소", "2026-12-31", "", "javascript:1"),
        calendar_row("4", "하루 행사", "2026-12-31", ""),
    ))
    assert [event.event_id for event in events] == ["72", "4"]
    assert events[0].to_public_dict() == {
        "id": "72", "title": "<신년> 불꽃 축제", "kind": "축제", "eventStart": "2026-12-31", "eventEnd": "2027-01-01",
        "venue": "옛터민속박물관", "url": "https://daejeontour.co.kr/festival_djt/72",
    }
    assert events[1].end == "2026-12-31"
    with pytest.raises(ValueError):
        parse_calendar("<html>점검 중</html>")


def test_calendar_is_read_once_and_keeps_the_last_good_page() -> None:
    client = DaejeonTourClient()
    pages = {url: calendar_page(calendar_row(str(index), "행사", "2026-12-31", "")) for index, url in enumerate(CALENDAR_URLS)}

    class Page:
        def __init__(self, text: str) -> None:
            self.text = text

        def __enter__(self) -> Page:
            return self

        def __exit__(self, *_: object) -> None:
            return None

        def read(self, size: int) -> bytes:
            return self.text.encode()

    target = "questbook_api.integrations.daejeon_tour.client.urlopen"
    with patch(target, side_effect=lambda request, timeout: Page(pages[request.full_url])) as opened:
        assert [event.event_id for event in client.fetch_events()] == ["0", "1"]
        client.fetch_events()
        assert opened.call_count == 2
        client._refresh_at = 0.0
        pages[CALENDAR_URLS[1]] = "점검 중"
        assert [event.event_id for event in client.fetch_events()] == ["0", "1"]


def test_city_events_drop_the_ones_already_in_tourapi(service: Any) -> None:  # noqa: F811
    assert normalize_event_title("제3회 연분홍축제") == normalize_event_title("2026 연분홍 축제")
    row = {**festival_row("1", "20261231", "20270101"), "title": "신년 불꽃축제"}
    service.tour_client = TourApiClient("key")
    service.daejeon_tour = Mock(fetch_events=lambda: parse_calendar(calendar_page(
        calendar_row("72", "2027 신년 불꽃 축제", "2026-12-31", "2027-01-01"),
        calendar_row("71", "야시장", "2026-11-06", "2026-12-31"), calendar_row("9", "지난 축제", "2026-11-06", "2026-12-22"),
    )))
    with (
        patch(PAYLOAD_READER, return_value=upstream_payload([row])),
        patch("questbook_api.application.baseline_service.korea_today", return_value="2026-12-23"),
    ):
        response = service.get_events()
    assert [event["id"] for event in response["cityEvents"]] == ["71"]
    assert len(response["recommendations"]) == 1


@pytest.mark.parametrize(("text", "expected"), [
    ("- 기간/시간: 2026. 11. 06 ~ 12. 31 / 매주 금·토 18:00~22:00", ("18:00", "22:00", [4, 5])),
    ("등록일 2026.10.31 15:01\n일 시 : 2026. 12. 22.(화) ~ 23.(수) 19:30", ("19:30", "", [])),
    ("공연 시간: 매주 금~일 9:00 - 18:00", ("09:00", "18:00", [4, 5, 6])),
    # 날마다 시작 시각이 다르면 짐작하지 않는다.
    ("일시: 12. 25. 15:00, 12. 26. 19:00", None),
    ("기간 2026.12.31.(목) ~ 2027.01.01.(금)", None),
    ("입장 시간 18:30", None),
])
def test_event_hours_are_read_only_when_clear(text: str, expected: tuple[str, str, list[int]] | None) -> None:
    assert parse_event_hours(text) == (expected and dict(zip(("opens", "closes", "weekdays"), expected, strict=True)))


def test_event_hours_are_read_in_the_background_once() -> None:
    reader, read_text = EventHoursReader(), Mock(return_value="시간 10:00~17:00")
    assert reader.get("djt-71", read_text) is None
    reader._pool.shutdown(wait=True)
    assert reader.get("djt-71", read_text)["closes"] == "17:00"
    assert read_text.call_count == 1


def test_detail_page_text_drops_tags_and_scripts() -> None:
    page = "<script>var a = '시간 01:00~02:00';</script><p>기간&nbsp;안내</p><li>매주 토 <b>18:00</b>~22:00</li>"
    assert page_text(page) == "기간 안내\n매주 토 18:00 ~22:00"
    assert parse_event_hours(page_text(page))["weekdays"] == [5]
