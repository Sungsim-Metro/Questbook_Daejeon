# 대전시가 운영하는 대전관광 누리집의 축제·행사와 공연·전시 일정을 읽는다.
#
# 공개 API가 없어 달력 화면에 들어 있는 일정 자료를 쓴다. 이름, 기간, 장소만 출처와 함께 쓰고,
# 포스터, 사진, 소개 글은 이용 허락을 받지 않았으므로 옮기지 않는다.
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date
from html import unescape
import json
import re
from threading import Lock
from time import monotonic
from typing import Any
from urllib.request import Request, urlopen


SITE_URL = "https://daejeontour.co.kr"
# 변수 의미: 전체 일정이 한 번에 들어 있는 달력 화면 두 곳(축제·행사, 공연·전시)이다.
CALENDAR_URLS = (f"{SITE_URL}/festival_djt", f"{SITE_URL}/festival_djt?djt_mode=culture")
CALENDAR_MARKER = "var calEvents = "
# 변수 의미: 누리집에 부담을 주지 않도록 다시 읽기까지 두는 시간(초)과, 실패한 뒤 다시 시도하기까지의 시간(초)이다.
REFRESH_SECONDS = 6 * 60 * 60
RETRY_SECONDS = 10 * 60
UPSTREAM_TIMEOUT_SECONDS = 5
# 변수 의미: 읽을 최대 크기다. 공연·전시 화면이 약 1MB다.
MAX_PAGE_BYTES = 8 * 1024 * 1024


@dataclass(frozen=True)
class CityEvent:
    """
    입력: 누리집 일정에서 고른 사실 정보.
    출력: 화면에 표시할 행사 객체.
    역할: 저작물(포스터, 소개 글)을 빼고 필요한 값만 전달한다.
    호출 예시: CityEvent("72", "옛터 신년 불꽃 축제", "축제", "2026-12-31", "2027-01-01", "옛터민속박물관", url)
    """

    event_id: str
    title: str
    # 변수 의미: 누리집의 분류다. 축제, 행사, 공연, 전시 가운데 하나다.
    kind: str
    start: str
    end: str
    venue: str
    # 변수 의미: 출처를 확인할 수 있는 누리집의 상세 주소다.
    url: str

    def to_public_dict(self) -> dict[str, str]:
        """
        입력: 없음.
        출력: API 응답에 넣을 딕셔너리.
        역할: 화면에 필요한 값만 정해진 이름으로 돌려준다.
        호출 예시: payload = event.to_public_dict()
        """
        return {
            "id": self.event_id, "title": self.title, "kind": self.kind,
            "eventStart": self.start, "eventEnd": self.end, "venue": self.venue, "url": self.url,
        }


def _clean_text(value: Any) -> str:
    """
    입력: 누리집의 글자 값.
    출력: HTML 표기를 풀고 빈칸을 정리한 글자.
    역할: "&#034;" 같은 표기가 화면에 그대로 보이지 않게 한다.
    호출 예시: _clean_text("&lt;100년의 시간&gt;") == "<100년의 시간>"
    """
    return " ".join(unescape(str(value or "")).split())


def parse_calendar(page: str) -> list[CityEvent]:
    """
    입력: 달력 화면의 HTML.
    출력: 행사 목록. 이름이나 날짜, 주소가 잘못된 항목은 뺀다. 일정 자료가 없으면 ValueError.
    역할: 화면 모양이 아니라 화면에 들어 있는 일정 자료를 읽어 꾸밈이 바뀌어도 동작하게 한다.
    호출 예시: events = parse_calendar(html)
    """
    _, marker, rest = page.partition(CALENDAR_MARKER)
    if not marker:
        raise ValueError("calendar data not found")
    rows, _ = json.JSONDecoder().raw_decode(rest)
    if not isinstance(rows, list):
        raise ValueError("unexpected calendar data")
    events: list[CityEvent] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        # end 값은 달력에 그리려고 하루를 더한 날짜라, 실제 종료일인 wr_10을 쓴다.
        start, end = str(row.get("wr_9") or ""), str(row.get("wr_10") or row.get("wr_9") or "")
        title, url = _clean_text(row.get("title")), str(row.get("href") or "")
        try:
            is_valid = date.fromisoformat(start) <= date.fromisoformat(end)
        except ValueError:
            continue
        if is_valid and title and url.startswith(f"{SITE_URL}/"):
            events.append(CityEvent(
                str(row.get("id") or url), title, _clean_text(row.get("wr_3")), start, end, _clean_text(row.get("wr_8")), url,
            ))
    return events


def page_text(page: str) -> str:
    """
    입력: 상세 화면의 HTML.
    출력: 줄마다 나눈 글자.
    역할: 운영 시간을 찾을 수 있게 태그와 스크립트를 뺀다. 글은 저장하거나 보여 주지 않는다.
    호출 예시: page_text("<p>기간</p><p>18:00</p>") == "기간\\n18:00"
    """
    without_code = re.sub(r"<(script|style)\b.*?</\1>", "", page, flags=re.IGNORECASE | re.DOTALL)
    broken = re.sub(r"<br\s*/?>|</(?:p|div|li|tr|dd|h\d)>", "\n", without_code, flags=re.IGNORECASE)
    lines = (_clean_text(re.sub(r"<[^>]+>", " ", line)) for line in broken.splitlines())
    return "\n".join(line for line in lines if line)


def normalize_event_title(title: str) -> str:
    """
    입력: 행사 이름.
    출력: 연도, 회차, 기호를 뺀 비교용 이름.
    역할: "2026 유성온천 크리스마스축제"와 "유성온천 크리스마스 축제"를 같은 행사로 본다.
    호출 예시: normalize_event_title("제3회 연분홍축제") == "연분홍축제"
    """
    return re.sub(r"[\W_]+", "", re.sub(r"20\d{2}년?|제?\s*\d+회", "", title)).lower()


class DaejeonTourClient:
    """
    입력: 없음.
    출력: 대전관광 누리집 행사 조회 클라이언트.
    역할: 누리집을 몇 시간에 한 번만 읽고, 읽지 못하면 앞서 받은 일정을 계속 쓴다.
    호출 예시: events = DaejeonTourClient().fetch_events()
    """

    def __init__(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 화면별로 마지막에 받은 일정과 다음에 읽을 시각을 준비한다.
        호출 예시: client = DaejeonTourClient()
        """
        self._lock = Lock()
        self._events_by_url: dict[str, list[CityEvent]] = {}
        self._refresh_at = 0.0

    def fetch_events(self) -> list[CityEvent]:
        """
        입력: 없음.
        출력: 누리집에 있는 모든 행사(지난 행사 포함).
        역할: 다시 읽을 때가 되었을 때만 두 화면을 함께 읽는다.
        호출 예시: events = client.fetch_events()
        """
        with self._lock:
            needs_refresh = monotonic() >= self._refresh_at
            if needs_refresh:
                # 동시에 들어온 요청이 같은 화면을 되풀이해 읽지 않게 먼저 시각을 미룬다.
                self._refresh_at = monotonic() + RETRY_SECONDS
        if needs_refresh:
            with ThreadPoolExecutor(max_workers=len(CALENDAR_URLS)) as pool:
                results = list(pool.map(self._read_calendar, CALENDAR_URLS))
            with self._lock:
                self._events_by_url.update({
                    url: events for url, events in zip(CALENDAR_URLS, results, strict=True) if events is not None
                })
                if None not in results:
                    self._refresh_at = monotonic() + REFRESH_SECONDS
        with self._lock:
            return [event for events in self._events_by_url.values() for event in events]

    def _read_calendar(self, url: str) -> list[CityEvent] | None:
        """
        입력: 달력 화면 주소.
        출력: 행사 목록. 읽지 못하면 None.
        역할: 누리집 오류나 화면 변경이 앱의 다른 기능을 막지 않게 한다.
        호출 예시: events = self._read_calendar(CALENDAR_URLS[0])
        """
        try:
            return parse_calendar(self._read_page(url))
        except (OSError, ValueError):
            return None

    def fetch_detail_text(self, url: str) -> str | None:
        """
        입력: 행사 상세 주소(parse_calendar가 누리집 주소인지 확인한 값).
        출력: 안내 글. 읽지 못하면 None.
        역할: 달력에 없는 운영 시간을 찾을 때만 쓴다.
        호출 예시: client.fetch_detail_text(event.url)
        """
        try:
            return page_text(self._read_page(url))
        except (OSError, ValueError):
            return None

    def _read_page(self, url: str) -> str:
        """
        입력: 누리집 주소.
        출력: HTML. 읽지 못하면 OSError나 ValueError.
        역할: 두 화면이 같은 크기 제한과 대기 시간을 쓰게 한다.
        호출 예시: html = self._read_page(CALENDAR_URLS[0])
        """
        request = Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; event-calendar-reader)"})
        with urlopen(request, timeout=UPSTREAM_TIMEOUT_SECONDS) as response:
            return response.read(MAX_PAGE_BYTES).decode("utf-8")
