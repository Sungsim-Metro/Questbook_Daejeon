# NAVER Maps Geocoding으로 도로명주소의 좌표를 찾는다. 일일 배치에서만 쓴다.
from __future__ import annotations

import json
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


# 변수 의미: Geocoding 요청 주소와 한 번에 기다릴 시간(초)이다.
GEOCODE_ENDPOINT = "https://maps.apigw.ntruss.com/map-geocode/v2/geocode"
GEOCODE_TIMEOUT_SECONDS = 8


class GeocodeError(RuntimeError):
    """
    입력: 고정된 안내 문구.
    출력: 좌표를 찾는 요청 자체가 실패했음을 알리는 예외.
    역할: 주소가 없는 경우와 한도 초과·장애를 구분한다.
    호출 예시: raise GeocodeError("request failed")
    """


class GeocodeClient:
    """
    입력: Maps Client ID와 Secret.
    출력: 주소를 좌표로 바꾸는 클라이언트.
    역할: 서버와 같은 키를 쓰되 배치가 서버 모듈에 기대지 않게 한다.
    호출 예시: client = GeocodeClient(settings.naver_maps_key_id, settings.naver_maps_key)
    """

    def __init__(self, key_id: str, key: str) -> None:
        """
        입력: Maps Client ID와 Secret.
        출력: 없음.
        역할: 인증 값을 보관한다.
        호출 예시: client = GeocodeClient("", "")
        """
        self.key_id = key_id
        self.key = key

    def is_configured(self) -> bool:
        """
        입력: 없음.
        출력: 키가 모두 있는지 여부.
        역할: 키가 없는 개발 환경에서 요청을 보내지 않는다.
        호출 예시: if client.is_configured(): ...
        """
        return bool(self.key_id and self.key)

    def find(self, address: str) -> tuple[float, float] | None:
        """
        입력: 도로명주소.
        출력: (위도, 경도). 없는 주소면 None. 요청이 실패하면 GeocodeError.
        역할: 첫 결과의 좌표만 쓴다.
        호출 예시: client.find("대전광역시 중구 대종로480번길 15")
        """
        request = Request(f"{GEOCODE_ENDPOINT}?{urlencode({'query': address})}", headers={
            "x-ncp-apigw-api-key-id": self.key_id, "x-ncp-apigw-api-key": self.key, "Accept": "application/json",
        })
        try:
            with urlopen(request, timeout=GEOCODE_TIMEOUT_SECONDS) as response:
                addresses = json.loads(response.read().decode("utf-8")).get("addresses") or []
            return (float(addresses[0]["y"]), float(addresses[0]["x"])) if addresses else None
        except (HTTPError, OSError, ValueError, KeyError, TypeError, AttributeError):
            raise GeocodeError("request failed") from None
