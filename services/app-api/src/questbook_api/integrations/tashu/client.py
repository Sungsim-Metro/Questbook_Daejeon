# 대전 공영자전거 타슈의 대여소 위치와 지금 빌릴 수 있는 자전거 수를 조회한다.
# 인증키가 있으면 타슈 공식 Open API를, 없거나 실패하면 키가 필요 없는 CityBikes 공개 API를 쓴다.
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from http.client import HTTPException
from math import cos, hypot, isfinite, radians
from threading import Lock
from time import monotonic
from typing import Any
from urllib.request import Request

from questbook_api.integrations.tourapi.client import read_payload_with_deadline


# 변수 의미: 타슈 공식 Open API의 대여소 목록 주소다. (https://www.tashu.or.kr/noticeDetail.do?seq=6)
TASHU_STATION_ENDPOINT = "https://bikeapp.tashu.or.kr:50041/v1/openapi/station"
# 변수 의미: 타슈 누리집의 대여소 자료를 모아 주는 CityBikes 공개 API 주소다. 한 시간에 300회까지 부를 수 있다.
CITYBIKES_ENDPOINT = "https://api.citybik.es/v2/networks/tashu"
# 변수 의미: 원천 하나의 제한 시간(초)이다. 둘을 차례로 불러도 게이트웨이 제한(10초) 안에 끝난다.
UPSTREAM_TIMEOUT_SECONDS = 4.0
# 변수 의미: 받은 목록을 다시 쓰는 시간(초)이다. 공식 API에 하루 호출 한도가 있어 모든 사용자가 함께 쓴다.
CACHE_TTL_SECONDS = 120
# 변수 의미: 두 원천이 모두 실패한 뒤 다시 부르기까지 쉬는 시간(초)이다.
FAILURE_TTL_SECONDS = 60
# 변수 의미: 이보다 오래된 자전거 수는 지금 상태로 볼 수 없어 숫자를 감춘다. 위치는 그대로 보여 준다.
COUNT_MAX_AGE = timedelta(minutes=30)
# 변수 의미: 한 번에 돌려주는 가까운 대여소 수다. 대전 전체는 약 1,400곳이다.
STATION_LIMIT = 200
# 변수 의미: 대전과 그 둘레의 위도·경도 범위다. 잘못 적힌 좌표를 걸러 낸다.
LATITUDE_RANGE = (36.1, 36.6)
LONGITUDE_RANGE = (127.2, 127.6)
# 변수 의미: 시민이 빌릴 수 없는 관리용 대여소 이름에 들어가는 말이다.
INTERNAL_STATION_WORDS = ("정비대기", "관제")
# 변수 의미: 위도 1도의 거리(m)다.
METERS_PER_DEGREE = 111_320


@dataclass(frozen=True)
class StationSnapshot:
    """
    입력: 원천 이름, 자료 시각, 대여소 목록.
    출력: 한 번에 받은 대여소 현황.
    역할: 어느 원천의 언제 자료인지 목록과 함께 보관한다.
    호출 예시: StationSnapshot("official", datetime.now(timezone.utc), stations)
    """

    # 변수 의미: "official"(타슈 Open API) 또는 "citybikes"다.
    source: str
    # 변수 의미: 자전거 수를 센 시각이다.
    updated_at: datetime
    # 변수 의미: id, name, address, latitude, longitude, bikes를 담은 대여소 목록이다.
    stations: list[dict[str, Any]]


def normalize_station(
    station_id: Any, name: Any, address: Any, latitude: Any, longitude: Any, bikes: Any,
) -> dict[str, Any] | None:
    """
    입력: 원천에서 읽은 대여소 값.
    출력: 화면용 대여소. 이름이나 좌표가 잘못됐거나 관리용이면 None.
    역할: 두 원천의 값을 같은 모양으로 맞추고, 자전거 수를 읽을 수 없으면 0대로 속이지 않고 None으로 둔다.
    호출 예시: normalize_station("ST0003", "탄방동 한사랑병원", "", "36.348446", "127.390052", 3)
    """
    try:
        resolved_latitude, resolved_longitude = float(latitude), float(longitude)
    except (TypeError, ValueError):
        return None
    resolved_id, resolved_name = str(station_id or "").strip(), str(name or "").strip()
    if (
        not resolved_id or not resolved_name or any(word in resolved_name for word in INTERNAL_STATION_WORDS)
        or not isfinite(resolved_latitude) or not isfinite(resolved_longitude)
        or not LATITUDE_RANGE[0] <= resolved_latitude <= LATITUDE_RANGE[1]
        or not LONGITUDE_RANGE[0] <= resolved_longitude <= LONGITUDE_RANGE[1]
    ):
        return None
    try:
        resolved_bikes: int | None = max(0, int(bikes))
    except (TypeError, ValueError):
        resolved_bikes = None
    return {
        "id": resolved_id, "name": resolved_name, "address": str(address or "").strip(),
        "latitude": resolved_latitude, "longitude": resolved_longitude, "bikes": resolved_bikes,
    }


def parse_official(payload: Any, now: datetime) -> StationSnapshot:
    """
    입력: 타슈 Open API 응답, 받은 시각.
    출력: 대여소 현황.
    역할: 이 API는 보통과 반대로 x_pos가 위도, y_pos가 경도다. 오류 응답이거나 목록이 일부뿐이면 ValueError를 낸다.
    호출 예시: snapshot = parse_official(payload, datetime.now(timezone.utc))
    """
    rows = payload.get("results") if isinstance(payload, dict) else None
    if not isinstance(rows, list) or payload.get("next"):
        raise ValueError("Unexpected Tashu response.")
    return build_snapshot("official", now, [
        normalize_station(
            row.get("id"), row.get("name"), row.get("address"), row.get("x_pos"), row.get("y_pos"), row.get("parking_count"),
        )
        for row in rows if isinstance(row, dict)
    ])


def parse_citybikes(payload: Any, _now: datetime) -> StationSnapshot:
    """
    입력: CityBikes 네트워크 응답, 받은 시각(쓰지 않음).
    출력: 대여소 현황.
    역할: 자료 시각은 받은 시각이 아니라 CityBikes가 타슈에서 모은 시각을 쓴다.
    호출 예시: snapshot = parse_citybikes(payload, datetime.now(timezone.utc))
    """
    network = payload.get("network") if isinstance(payload, dict) else None
    rows = [row for row in (network or {}).get("stations") or [] if isinstance(row, dict)]
    # 시각이 "2026-12-23T12:02:46.590590+00:00Z"처럼 시간대가 두 번 적혀 온다.
    collected_at = [
        datetime.fromisoformat(text.removesuffix("Z").removesuffix("+00:00")).replace(tzinfo=timezone.utc)
        for row in rows if (text := str(row.get("timestamp") or ""))
    ]
    if not collected_at:
        raise ValueError("Unexpected CityBikes response.")
    return build_snapshot("citybikes", max(collected_at), [
        normalize_station(
            (row.get("extra") or {}).get("uid") or row.get("id"), row.get("name"), (row.get("extra") or {}).get("address"),
            row.get("latitude"), row.get("longitude"), row.get("free_bikes"),
        )
        for row in rows
    ])


def build_snapshot(source: str, updated_at: datetime, stations: list[dict[str, Any] | None]) -> StationSnapshot:
    """
    입력: 원천 이름, 자료 시각, 걸러 낼 항목이 섞인 대여소 목록.
    출력: 대여소 현황.
    역할: 쓸 수 있는 대여소가 하나도 없으면 실패로 다뤄 다음 원천을 쓰게 한다.
    호출 예시: build_snapshot("official", now, [station, None])
    """
    valid_stations = [station for station in stations if station is not None]
    if not valid_stations:
        raise ValueError("No valid stations.")
    return StationSnapshot(source, updated_at, valid_stations)


class TashuClient:
    """
    입력: 타슈 Open API 인증키. 없으면 빈 문자열.
    출력: 가까운 대여소 조회 클라이언트.
    역할: 대전 전체 목록을 잠깐 메모리에 두고, 물어본 자리에서 가까운 대여소만 돌려준다.
    호출 예시: client = TashuClient(settings.tashu_api_token)
    """

    def __init__(self, api_token: str) -> None:
        """
        입력: 타슈 Open API 인증키.
        출력: 없음.
        역할: 인증 값과 모든 사용자가 함께 쓰는 캐시를 준비한다.
        호출 예시: client = TashuClient("")
        """
        self.api_token = api_token.strip()
        # 변수 의미: 마지막으로 받은 대여소 현황이다.
        self._snapshot: StationSnapshot | None = None
        # 변수 의미: 원천을 다시 부를 수 있는 monotonic 시각이다.
        self._refresh_after = 0.0
        # 변수 의미: 여러 요청이 동시에 원천을 부르지 않게 하는 잠금이다.
        self._lock = Lock()

    def fetch_nearby(self, latitude: float, longitude: float) -> dict[str, Any]:
        """
        입력: 기준 위도와 경도.
        출력: available, source, updatedAt, 가까운 순서의 stations.
        역할: 원천이 모두 실패하면 마지막 목록을 쓴다. 오래된 자전거 수는 None으로 감춘다.
        호출 예시: payload = client.fetch_nearby(36.3504, 127.3845)
        """
        now = datetime.now(timezone.utc)
        snapshot = self._current_snapshot(now)
        if snapshot is None:
            return {"available": False, "source": "", "updatedAt": None, "stations": []}

        def distance(station: dict[str, Any]) -> float:
            return hypot(
                station["latitude"] - latitude, (station["longitude"] - longitude) * cos(radians(latitude)),
            ) * METERS_PER_DEGREE

        is_fresh = now - snapshot.updated_at <= COUNT_MAX_AGE
        return {
            "available": True, "source": snapshot.source, "updatedAt": snapshot.updated_at.isoformat(),
            "stations": [
                {**station, "bikes": station["bikes"] if is_fresh else None}
                for station in sorted(snapshot.stations, key=distance)[:STATION_LIMIT]
            ],
        }

    def _current_snapshot(self, now: datetime) -> StationSnapshot | None:
        """
        입력: 지금 시각.
        출력: 쓸 수 있는 대여소 현황. 한 번도 받지 못했으면 None.
        역할: 캐시 시간이 지났을 때만 공식 API, CityBikes 순서로 다시 받는다.
        호출 예시: snapshot = self._current_snapshot(datetime.now(timezone.utc))
        """
        with self._lock:
            if monotonic() < self._refresh_after:
                return self._snapshot
            citybikes = (Request(CITYBIKES_ENDPOINT, headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0"}), parse_citybikes)
            sources = [citybikes]
            if self.api_token:
                official = Request(TASHU_STATION_ENDPOINT, headers={"Accept": "application/json"})
                # 다른 주소로 넘겨져도 인증키가 따라가지 않게 한다.
                official.add_unredirected_header("api-token", self.api_token)
                sources.insert(0, (official, parse_official))
            for request, parse in sources:
                try:
                    self._snapshot = parse(read_payload_with_deadline(request, UPSTREAM_TIMEOUT_SECONDS), now)
                except (OSError, HTTPException, ValueError, AttributeError):
                    continue
                self._refresh_after = monotonic() + CACHE_TTL_SECONDS
                return self._snapshot
            self._refresh_after = monotonic() + FAILURE_TTL_SECONDS
            return self._snapshot
