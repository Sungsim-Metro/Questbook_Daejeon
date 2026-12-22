# NAVER Maps Directions 5로 택시 예상 시간과 요금을 조회한다.
from __future__ import annotations

import json
from math import ceil
from threading import Lock
from time import monotonic
from typing import Any, Callable


# 변수 의미: Maps REST API 기본 URL과 자동차 경로 조회 경로다.
NAVER_MAPS_BASE_URL = "https://maps.apigw.ntruss.com"
DRIVING_PATH = "/map-direction/v1/driving"
# 변수 의미: 요청할 경로 종류다. 네이버 지도의 기본값인 실시간 최적이다.
ROUTE_OPTION = "traoptimal"
# 변수 의미: 교통 상황이 바뀌므로 결과를 짧게만 다시 쓰는 시간(초)이다.
ESTIMATE_TTL_SECONDS = 300
# 변수 의미: Directions 5를 켜지 않았거나 한도를 넘겼을 때(401·403·429) 다시 부르지 않는 시간(초)이다.
BLOCKED_TTL_SECONDS = 600
# 변수 의미: 화면에 그릴 도로 좌표 수의 상한이다. 대전 시내 지도 크기에서는 이보다 촘촘해도 티가 나지 않는다.
MAX_PATH_POINTS = 120
# 변수 의미: 메모리에 둘 경로 수의 상한이다.
MAX_CACHED_ROUTES = 500

# 변수 의미: (기본 URL, 경로, 파라미터, 헤더)를 받아 (본문, 콘텐츠 타입, 상태 코드)를 주는 요청 함수다.
RequestJson = Callable[[str, str, dict[str, Any], dict[str, str]], tuple[bytes, str, int]]


def thin_path(points: list[Any]) -> list[list[float]]:
    """
    입력: 네이버가 준 [경도, 위도] 목록.
    출력: 처음과 끝을 남기고 고르게 줄인 [경도, 위도] 목록.
    역할: 긴 경로도 휴대폰이 가볍게 받고 그릴 수 있게 한다.
    호출 예시: path = thin_path([[127.43, 36.33], [127.42, 36.32]])
    """
    if len(points) > MAX_PATH_POINTS:
        # 변수 의미: 끝점까지 고르게 나눈 간격이다.
        step = (len(points) - 1) / (MAX_PATH_POINTS - 1)
        points = [points[round(index * step)] for index in range(MAX_PATH_POINTS)]
    return [[round(float(longitude), 5), round(float(latitude), 5)] for longitude, latitude in points]


class TaxiEstimateClient:
    """
    입력: Maps Client ID와 Secret, HTTP 요청 함수.
    출력: 두 좌표 사이의 택시 예상 시간·요금 조회 클라이언트.
    역할: 월 무료 60,000건을 아끼도록 가까운 출발지는 같은 결과를 잠깐 다시 쓴다.
    호출 예시: client = TaxiEstimateClient(key_id, key, request_naver_json)
    """

    def __init__(self, key_id: str, key: str, request_json: RequestJson) -> None:
        """
        입력: Maps Client ID와 Secret, HTTP 요청 함수.
        출력: 없음.
        역할: 인증 값과 단기 캐시를 준비한다.
        호출 예시: client = TaxiEstimateClient("", "", request_naver_json)
        """
        self.key_id = key_id
        self.key = key
        self.request_json = request_json
        # 변수 의미: (출발, 도착)별 (만료 monotonic 시각, 응답) 캐시다.
        self._cache: dict[tuple[str, str], tuple[float, dict[str, Any]]] = {}
        # 변수 의미: 인증·한도 오류 뒤 다시 부를 수 있는 monotonic 시각이다.
        self._blocked_until = 0.0
        self._lock = Lock()

    def estimate(self, start: tuple[float, float], goal: tuple[float, float]) -> dict[str, Any]:
        """
        입력: 출발과 도착의 (위도, 경도).
        출력: available, reason, minutes, distanceMeters, fareWon, path([경도, 위도] 목록).
        역할: 경로를 못 찾으면 추측하지 않고 available=False로 알린다.
        호출 예시: estimate = client.estimate((36.3324, 127.4342), (36.3275, 127.4273))
        """
        if not self.key_id or not self.key:
            return self._unavailable("not_configured")
        # 변수 의미: 약 10m 단위로 맞춘 "경도,위도"다. 걸으며 흔들리는 GPS로 매번 새로 부르지 않게 한다.
        route = (f"{start[1]:.4f},{start[0]:.4f}", f"{goal[1]:.4f},{goal[0]:.4f}")
        with self._lock:
            if monotonic() < self._blocked_until:
                return self._unavailable("upstream_error")
            cached = self._cache.get(route)
            if cached is not None and cached[0] > monotonic():
                return cached[1]
        headers = {
            "x-ncp-apigw-api-key-id": self.key_id,
            "x-ncp-apigw-api-key": self.key,
            "Accept": "application/json",
        }
        try:
            body, _content_type, status = self.request_json(
                NAVER_MAPS_BASE_URL, DRIVING_PATH,
                {"start": route[0], "goal": route[1], "option": ROUTE_OPTION}, headers,
            )
            if status in {401, 403, 429}:
                with self._lock:
                    self._blocked_until = monotonic() + BLOCKED_TTL_SECONDS
                return self._unavailable("upstream_error")
            payload = json.loads(body.decode("utf-8"))
            if status != 200 or payload.get("code") != 0:
                return self._unavailable("no_route")
            route_payload = payload["route"][ROUTE_OPTION][0]
            summary = route_payload["summary"]
            result = {
                "available": True,
                "reason": "",
                # duration은 밀리초다.
                "minutes": max(1, ceil(int(summary["duration"]) / 60000)),
                "distanceMeters": int(summary["distance"]),
                "fareWon": int(summary.get("taxiFare") or 0),
                "path": thin_path(route_payload.get("path") or []),
            }
        except (RuntimeError, OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            return self._unavailable("upstream_error")
        with self._lock:
            if len(self._cache) >= MAX_CACHED_ROUTES:
                self._cache.clear()
            self._cache[route] = (monotonic() + ESTIMATE_TTL_SECONDS, result)
        return result

    def _unavailable(self, reason: str) -> dict[str, Any]:
        """
        입력: 고정된 사유 코드.
        출력: 예상 값이 없다는 응답.
        역할: 키 없음, 경로 없음, 장애를 같은 모양으로 알린다.
        호출 예시: return self._unavailable("no_route")
        """
        return {"available": False, "reason": reason, "minutes": 0, "distanceMeters": 0, "fareWon": 0, "path": []}
