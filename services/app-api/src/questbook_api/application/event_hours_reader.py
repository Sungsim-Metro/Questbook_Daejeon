# 행사마다 운영 시간을 뒤에서 한 번씩 읽어 두고, 행사 목록을 기다리게 하지 않고 돌려준다.
from __future__ import annotations

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from time import monotonic
from typing import Any

from questbook_api.domain.event_hours import parse_event_hours


# 변수 의미: 읽은 값을 다시 확인하기까지의 시간(초)과, 읽지 못했을 때 다시 시도하기까지의 시간(초)이다.
REFRESH_SECONDS = 24 * 60 * 60
RETRY_SECONDS = 30 * 60


class EventHoursReader:
    """
    입력: 없음.
    출력: 행사 운영 시간 보관소.
    역할: 원천에 부담을 주지 않게 한 번에 한 행사씩만 읽고, 하루 동안 다시 읽지 않는다.
    호출 예시: hours = reader.get("djt-71", lambda: client.fetch_detail_text(url))
    """

    def __init__(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 보관할 자리와 차례로 읽는 일꾼 하나를 준비한다.
        호출 예시: reader = EventHoursReader()
        """
        self._lock = Lock()
        self._pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="event-hours")
        # 변수 의미: 행사별 (운영 시간, 다시 읽을 시각)이다.
        self._entries: dict[str, tuple[dict[str, Any] | None, float]] = {}

    def get(self, event_key: str, read_text: Callable[[], str | None]) -> dict[str, Any] | None:
        """
        입력: 행사를 구분하는 값, 안내 글을 읽는 함수(읽지 못하면 None).
        출력: 지금까지 알아낸 운영 시간. 아직 읽지 않았거나 안내에 없으면 None.
        역할: 처음 물으면 뒤에서 읽기 시작하고 바로 돌아온다. 다음에 물을 때 값이 나온다.
        호출 예시: reader.get("djt-71", read_text)
        """
        with self._lock:
            hours, refresh_at = self._entries.get(event_key, (None, 0.0))
            if monotonic() < refresh_at:
                return hours
            # 동시에 들어온 요청이 같은 글을 되풀이해 읽지 않게 먼저 시각을 미룬다.
            self._entries[event_key] = (hours, monotonic() + RETRY_SECONDS)
        self._pool.submit(self._read, event_key, read_text)
        return hours

    def _read(self, event_key: str, read_text: Callable[[], str | None]) -> None:
        """
        입력: 행사를 구분하는 값, 안내 글을 읽는 함수.
        출력: 없음.
        역할: 읽은 글에서 시간만 남긴다. 읽지 못하면 앞서 알아낸 값을 그대로 둔다.
        호출 예시: self._read("djt-71", read_text)
        """
        text = read_text()
        if text is not None:
            with self._lock:
                self._entries[event_key] = (parse_event_hours(text), monotonic() + REFRESH_SECONDS)
