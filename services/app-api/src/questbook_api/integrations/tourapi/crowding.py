# 한국관광공사 "관광지 집중률 방문자 추이 예측 정보"로 한산한 날을 찾는다.
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from threading import Lock
from time import monotonic
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode

from questbook_api.integrations.tourapi.client import (
    TOURAPI_SUCCESS_RESULT_CODE,
    build_operation_url,
    extract_response_body,
    extract_response_items,
    extract_result_code,
    normalize_match_text,
    normalize_service_key,
    read_payload_with_deadline,
)


# 변수 의미: 집중률 서비스 이름과 목록 조회 오퍼레이션이다.
CROWDING_SERVICE = "TatsCnctrRateService"
CROWDING_OPERATION = "tatsCnctrRatedList"
# 변수 의미: 이 API가 쓰는 법정동 시도 코드다. TourAPI 지역 코드(대전 3)와 다르다.
DAEJEON_LEGAL_AREA_CODE = "30"
# 변수 의미: 주소의 구 이름별 법정동 시군구 코드다.
DAEJEON_DISTRICT_CODES = {
    "동구": "30110", "중구": "30140", "서구": "30170", "유성구": "30200", "대덕구": "30230",
}
# 변수 의미: 한 페이지 행 수와 최대 페이지 수다. 구 하나가 관광지 수 x 30일 행을 돌려준다.
CROWDING_PAGE_SIZE = 1000
CROWDING_MAX_PAGES = 4
# 변수 의미: 게이트웨이 제한(10초) 안에 끝내기 위한 구 단위 조회 전체 시간 예산(초)이다.
CROWDING_FETCH_BUDGET_SECONDS = 7.5
# 변수 의미: 조회 실패를 기억하는 시간(초)이다. 성공 결과는 한국 날짜가 바뀔 때까지 쓴다.
FAILURE_TTL_SECONDS = 600
# 변수 의미: 화면에 보여줄 예보 일수다.
FORECAST_DAYS = 7
# 변수 의미: 집중률(0~100)을 한산·보통·붐빔으로 나누는 경계다. 공식 기준이 없어 직접 정했다.
QUIET_RATE_LIMIT = 40.0
BUSY_RATE_LIMIT = 70.0
# 변수 의미: 이름 일부만 같아도 같은 곳으로 볼 때 필요한 최소 글자 수다.
MIN_PARTIAL_MATCH_LENGTH = 4
# 변수 의미: 외부 타임존 데이터 없이 쓰는 한국 표준시다.
KST = timezone(timedelta(hours=9))


def crowd_level(rate: float) -> str:
    """
    입력: 0~100 집중률.
    출력: "quiet", "normal", "busy" 중 하나.
    역할: 숫자를 여행자가 바로 이해할 세 단계로 줄인다.
    호출 예시: crowd_level(25.0) == "quiet"
    """
    if rate < QUIET_RATE_LIMIT:
        return "quiet"
    return "busy" if rate >= BUSY_RATE_LIMIT else "normal"


def district_code_from_address(address: str) -> str:
    """
    입력: "대전광역시 중구 ..." 형태의 국문 주소.
    출력: 법정동 시군구 코드. 대전의 구가 아니면 빈 문자열.
    역할: 장소 주소로 집중률을 조회할 구를 고른다.
    호출 예시: district_code_from_address("대전광역시 중구 대종로480번길 15") == "30140"
    """
    # 변수 의미: 공백으로 나눈 주소 토큰이다. 다른 시도의 "중구"를 대전으로 보지 않게 시도도 확인한다.
    tokens = address.split()
    if len(tokens) < 2 or not tokens[0].startswith("대전"):
        return ""
    return DAEJEON_DISTRICT_CODES.get(tokens[1], "")


class CrowdingClient:
    """
    입력: 공공데이터포털 서비스 키.
    출력: 장소별 날짜 단위 혼잡 예보 조회 클라이언트.
    역할: 구 하나를 하루 한 번만 받아 메모리에 두고, 이름으로 장소를 찾는다.
    호출 예시: client = CrowdingClient(settings.tourapi_service_key)
    """

    def __init__(self, service_key: str) -> None:
        """
        입력: 공공데이터포털 서비스 키.
        출력: 없음.
        역할: 인증 값과 구 단위 캐시를 준비한다.
        호출 예시: client = CrowdingClient("")
        """
        # 변수 의미: 한국관광공사 OpenAPI 서비스 키다.
        self.service_key = normalize_service_key(service_key)
        # 변수 의미: 구 코드별 (받은 한국 날짜, 정규화한 장소명별 날짜·집중률) 캐시다.
        self._districts: dict[str, tuple[date, dict[str, dict[str, float]]]] = {}
        # 변수 의미: 구 코드별로 실패한 뒤 다시 시도할 수 있는 monotonic 시각이다.
        self._retry_after: dict[str, float] = {}
        # 변수 의미: 같은 구를 동시에 여러 번 받지 않게 하는 구별 잠금이다.
        self._locks = {district_code: Lock() for district_code in DAEJEON_DISTRICT_CODES.values()}

    def fetch_forecast(self, place_name: str, address: str, today: date | None = None) -> dict[str, Any]:
        """
        입력: 국문 장소명, 국문 주소, 선택적 기준 날짜(기본값은 한국의 오늘).
        출력: available, days(date, rate, level), quietestDate, today.
        역할: 예보가 없는 장소는 추측하지 않고 available=False로 알린다.
        호출 예시: forecast = client.fetch_forecast("한밭수목원", "대전광역시 서구 둔산대로 169")
        """
        resolved_today = today or datetime.now(KST).date()
        district_code = district_code_from_address(address)
        if not self.service_key:
            return self._unavailable("not_configured")
        if not district_code or not place_name.strip():
            return self._unavailable("no_match")
        places = self._district_places(district_code, resolved_today)
        if places is None:
            return self._unavailable("upstream_error")
        rates = self._match_place(places, place_name)
        # 변수 의미: 오늘부터 일주일 안에 예보가 있는 날짜만 순서대로 담은 목록이다.
        days: list[dict[str, Any]] = []
        for offset in range(FORECAST_DAYS):
            forecast_date = resolved_today + timedelta(days=offset)
            rate = (rates or {}).get(forecast_date.strftime("%Y%m%d"))
            if rate is not None:
                days.append({"date": forecast_date.isoformat(), "rate": rate, "level": crowd_level(rate)})
        if not days:
            return self._unavailable("no_match")
        return {
            "available": True,
            "days": days,
            "today": days[0] if days[0]["date"] == resolved_today.isoformat() else None,
            "quietestDate": min(days, key=lambda day: day["rate"])["date"],
            "attribution": "한국관광공사 관광지 집중률 방문자 추이 예측 정보",
        }

    def _unavailable(self, reason: str) -> dict[str, Any]:
        """
        입력: 고정된 사유 코드.
        출력: 예보가 없다는 응답.
        역할: 키 없음, 이름 불일치, 장애를 화면이 같은 모양으로 다루게 한다.
        호출 예시: return self._unavailable("no_match")
        """
        return {"available": False, "reason": reason, "days": [], "today": None, "quietestDate": None}

    def _match_place(self, places: dict[str, dict[str, float]], place_name: str) -> dict[str, float] | None:
        """
        입력: 정규화한 이름별 집중률과 찾을 국문 장소명.
        출력: 날짜별 집중률 또는 None.
        역할: 이 API에는 contentId가 없어 이름으로 찾는다. 완전히 같은 이름을 먼저 보고,
              한쪽이 다른 쪽을 포함하면 글자 수 차이가 가장 작은 곳을 고른다.
        호출 예시: rates = self._match_place(places, "한밭수목원")
        """
        target = normalize_match_text(place_name)
        if target in places:
            return places[target]
        partial_names = [
            name for name in places
            if min(len(name), len(target)) >= MIN_PARTIAL_MATCH_LENGTH and (name in target or target in name)
        ]
        if not partial_names:
            return None
        return places[min(partial_names, key=lambda name: (abs(len(name) - len(target)), name))]

    def _district_places(self, district_code: str, today: date) -> dict[str, dict[str, float]] | None:
        """
        입력: 법정동 시군구 코드와 한국 날짜.
        출력: 정규화한 장소명별 날짜·집중률. 조회에 실패하면 None.
        역할: 구 단위 결과를 하루 동안 재사용해 하루 1,000회 한도를 아낀다.
        호출 예시: places = self._district_places("30140", date.today())
        """
        with self._locks[district_code]:
            cached = self._districts.get(district_code)
            if cached is not None and cached[0] == today:
                return cached[1]
            if monotonic() < self._retry_after.get(district_code, 0.0):
                return None
            places = self._request_district(district_code)
            if places is None:
                self._retry_after[district_code] = monotonic() + FAILURE_TTL_SECONDS
                return None
            self._districts[district_code] = (today, places)
            return places

    def _request_district(self, district_code: str) -> dict[str, dict[str, float]] | None:
        """
        입력: 법정동 시군구 코드.
        출력: 정규화한 장소명별 {YYYYMMDD: 집중률}. 한 페이지라도 실패하면 None.
        역할: 시간 예산 안에서 페이지를 이어 받는다. 일부만 받은 결과를 하루 동안 쓰지 않게 실패로 처리한다.
        호출 예시: places = self._request_district("30140")
        """
        deadline = monotonic() + CROWDING_FETCH_BUDGET_SECONDS
        places: dict[str, dict[str, float]] = {}
        for page_number in range(1, CROWDING_MAX_PAGES + 1):
            remaining_seconds = deadline - monotonic()
            if remaining_seconds <= 0:
                return None
            query_params = {
                "serviceKey": self.service_key,
                "MobileOS": "ETC",
                "MobileApp": "QuestbookDaejeon",
                "_type": "json",
                "areaCd": DAEJEON_LEGAL_AREA_CODE,
                "signguCd": district_code,
                "numOfRows": str(CROWDING_PAGE_SIZE),
                "pageNo": str(page_number),
            }
            # 변수 의미: 인증값이 들어 있어 로그와 반환값에 남기지 않는 요청 URL이다.
            request_url = f"{build_operation_url(CROWDING_SERVICE, CROWDING_OPERATION)}?{urlencode(query_params)}"
            try:
                payload = read_payload_with_deadline(request_url, remaining_seconds)
                if extract_result_code(payload) != TOURAPI_SUCCESS_RESULT_CODE:
                    return None
                raw_items = extract_response_items(extract_response_body(payload))
            except (HTTPError, URLError, TimeoutError, ValueError):
                return None
            for raw_item in raw_items:
                if not isinstance(raw_item, dict):
                    continue
                name = normalize_match_text(str(raw_item.get("tAtsNm") or ""))
                forecast_date = str(raw_item.get("baseYmd") or "")
                try:
                    rate = float(raw_item.get("cnctrRate"))
                except (TypeError, ValueError):
                    continue
                if name and forecast_date and 0 <= rate <= 100:
                    places.setdefault(name, {})[forecast_date] = round(rate, 1)
            if len(raw_items) < CROWDING_PAGE_SIZE:
                break
        return places
