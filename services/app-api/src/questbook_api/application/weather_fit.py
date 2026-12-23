# 날씨 상황을 한 단어로 줄이고, 장소의 실내 여부와 맞는지 판정한다.
from __future__ import annotations

from typing import Any


# 변수 의미: 비로 보는 기상청 강수형태 문구와 눈으로 보는 문구다. (weather/client.py _PTY_LABELS)
RAIN_CONDITIONS = frozenset({"비", "소나기", "빗방울", "비/눈"})
SNOW_CONDITIONS = frozenset({"눈", "빗방울날림", "눈날림"})
# 변수 의미: 하늘 상태와 상관없이 비 상황으로 보는 강수확률(%)이다.
RAIN_PROBABILITY = 60
# 변수 의미: 야외 활동이 힘들다고 보는 기온(섭씨) 경계다.
HOT_TEMPERATURE_C = 31.0
COLD_TEMPERATURE_C = -2.0
# 변수 의미: 어르신, 어린이, 임산부처럼 더위와 추위를 조심해야 하는 일행에게 쓰는 기온 경계다.
CAREFUL_HOT_TEMPERATURE_C = 28.0
CAREFUL_COLD_TEMPERATURE_C = 2.0
# 변수 의미: 실내 장소를 먼저 권할 날씨 상황이다.
INDOOR_FIRST_SITUATIONS = frozenset({"rain", "snow", "hot", "cold"})
# 변수 의미: 실내를 권하는 날씨에서 장소 환경별로 더하는 점수다.
INDOOR_FIRST_BONUS = {"indoor": 40, "mixed": 5, "outdoor": -40}


def weather_situation(forecast: dict[str, Any] | None, *, is_careful: bool = False) -> str:
    """
    입력: WeatherClient.fetch_forecast()의 응답이나 그 안의 시간별 예보 한 칸 또는 None, 더위와 추위를 더 조심할지 여부.
    출력: "rain", "snow", "hot", "cold", "clear", "unknown" 중 하나.
    역할: 화면과 코스 계산이 같은 기준으로 날씨를 판단하게 한다.
    호출 예시: weather_situation({"condition": "비", "temperatureC": 12.0}) == "rain"
    """
    if not forecast or forecast.get("unavailable"):
        return "unknown"
    condition = str(forecast.get("condition") or "")
    probability = forecast.get("precipitationProbability")
    temperature = forecast.get("temperatureC")
    if condition in SNOW_CONDITIONS:
        return "snow"
    if condition in RAIN_CONDITIONS or (probability is not None and probability >= RAIN_PROBABILITY):
        return "rain"
    if temperature is None:
        return "clear" if condition and condition != "정보 없음" else "unknown"
    if temperature >= (CAREFUL_HOT_TEMPERATURE_C if is_careful else HOT_TEMPERATURE_C):
        return "hot"
    if temperature <= (CAREFUL_COLD_TEMPERATURE_C if is_careful else COLD_TEMPERATURE_C):
        return "cold"
    return "clear"


def hourly_situations(forecast: dict[str, Any] | None, *, is_careful: bool = False) -> dict[int, str]:
    """
    입력: WeatherClient.fetch_forecast()의 응답 또는 None, 더위와 추위를 더 조심할지 여부.
    출력: 시(0~23)마다의 날씨 상황. 시간별 예보가 없으면 빈 딕셔너리.
    역할: 비가 오는 시간에는 실내를, 갠 시간에는 실외를 넣을 수 있게 한다.
    호출 예시: hourly_situations(forecast).get(15)
    """
    if not forecast or forecast.get("unavailable"):
        return {}
    return {
        int(slot["time"].removesuffix("시")): weather_situation(slot, is_careful=is_careful)
        for slot in forecast.get("hourly") or []
    }


def weather_fit(situation: str, environment: str) -> dict[str, Any]:
    """
    입력: weather_situation() 결과와 place_environment() 결과.
    출력: 코스 점수에 더할 bonus와, 날씨 때문에 권하는 곳인지 나타내는 recommended.
    역할: 비·눈·폭염·한파에는 실내를 올리고 실외를 내린다. 맑거나 모르면 순위를 바꾸지 않는다.
    호출 예시: weather_fit("rain", "indoor") == {"bonus": 40, "recommended": True}
    """
    if situation not in INDOOR_FIRST_SITUATIONS:
        return {"bonus": 0, "recommended": False}
    return {"bonus": INDOOR_FIRST_BONUS.get(environment, 0), "recommended": environment == "indoor"}
