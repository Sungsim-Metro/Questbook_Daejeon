# 행사 안내 글에서 여는 시각과 닫는 시각을 찾는다. 글이 애매하면 짐작하지 않고 모른다고 답한다.
from __future__ import annotations

import re
from typing import Any


WEEKDAYS = "월화수목금토일"
# 변수 의미: 운영 시간을 적은 줄로 볼 말과, 다른 시각(입장, 예매 등)을 적은 줄로 볼 말이다.
HOURS_LABEL = re.compile(r"일\s*시|시\s*간|기\s*간|매주|매일")
OTHER_LABEL = re.compile(r"입장|예매|접수|신청|문의|마감|등록일|작성일")
TIME = r"([01]?\d|2[0-4])\s*[:：]\s*([0-5]\d)"
TIME_RANGE = re.compile(rf"{TIME}\s*[~∼～\-–]\s*{TIME}")
WEEKDAY_RANGE = re.compile(rf"([{WEEKDAYS}])(?:요일)?\s*[~∼～\-–]\s*([{WEEKDAYS}])")
WEEKDAY_LIST = re.compile(rf"매주\s*((?:[{WEEKDAYS}](?:요일)?[\s·,/~∼～\-–&]*)+)")


def parse_event_hours(text: str) -> dict[str, Any] | None:
    """
    입력: 태그를 뺀 행사 안내 글.
    출력: {opens, closes, weekdays}. closes가 비면 opens에 시작하는 공연이고, weekdays(0 월요일)가 비면 기간 내내 연다. 모르면 None.
    역할: 시간을 적은 첫 줄만 믿는다. 한 줄에 시작 시각이 여럿이면 날마다 다를 수 있어 모른다고 본다.
    호출 예시: parse_event_hours("매주 금·토 18:00~22:00") == {"opens": "18:00", "closes": "22:00", "weekdays": [4, 5]}
    """
    for line in text.splitlines():
        if not HOURS_LABEL.search(line) or OTHER_LABEL.search(line):
            continue
        ranges = {match.groups() for match in TIME_RANGE.finditer(line)}
        times = {match.groups() for match in re.finditer(TIME, line)}
        if len(ranges) == 1 and len(times) == 2:
            open_hour, open_minute, close_hour, close_minute = ranges.pop()
            hours = f"{int(open_hour):02d}:{open_minute}", f"{int(close_hour):02d}:{close_minute}"
        elif not ranges and len(times) == 1:
            hour, minute = times.pop()
            hours = f"{int(hour):02d}:{minute}", ""
        elif times:
            return None
        else:
            continue
        return {"opens": hours[0], "closes": hours[1], "weekdays": _parse_weekdays(line)}
    return None


def _parse_weekdays(line: str) -> list[int]:
    """
    입력: 운영 시간을 적은 한 줄.
    출력: 여는 요일(0 월요일~6 일요일). "매주"로 적은 요일이 없으면 빈 목록.
    역할: 날짜 뒤 괄호의 요일은 빼고, 되풀이되는 요일만 읽는다.
    호출 예시: _parse_weekdays("매주 금~일 10:00") == [4, 5, 6]
    """
    listed = WEEKDAY_LIST.search(line)
    if not listed:
        return []
    names = listed.group(1)
    span = WEEKDAY_RANGE.search(names)
    if span:
        first, last = WEEKDAYS.index(span.group(1)), WEEKDAYS.index(span.group(2))
        return sorted((first + offset) % 7 for offset in range((last - first) % 7 + 1))
    return sorted({WEEKDAYS.index(name) for name in names.replace("요일", "") if name in WEEKDAYS})
