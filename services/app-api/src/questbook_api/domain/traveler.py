# 여행자가 알려 준 스타일·나이·이동 조건을 검증하고, 코스 계산이 쓰는 한도(걷는 거리, 쉬는 간격 등)로 바꾼다.
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any


# 변수 의미: 고를 수 있는 관광 스타일과, 스타일이 속한 저장용 관심 카테고리다.
STYLE_CATEGORIES = {
    "food": "market", "cafe": "market", "market": "market", "nature": "nature", "science": "science",
    "history": "downtown", "culture": "downtown", "festival": "downtown", "sport": "mobility",
    "spa": "mobility", "bike": "mobility", "nightview": "nightview",
}
# 변수 의미: 완료 보상 테마(completion_theme)를 관광 스타일로 바꾸는 표다.
THEME_STYLES = {
    "food": "food", "bread": "cafe", "market": "market", "nature": "nature", "science": "science",
    "downtown": "history", "culture": "culture", "festival": "festival", "sport": "sport",
    "hotspring": "spa", "mobility": "bike",
}
# 변수 의미: 스타일에 맞는 장소를 더 찾을 때 추천 API에 넘기는 테마다. 야경은 테마가 없어 뺀다.
# 온천은 이동형 테마로 집계된 곳도 있어 두 테마에서 함께 찾는다.
STYLE_THEMES = {**{style: (theme,) for theme, style in THEME_STYLES.items()}, "spa": ("hotspring", "mobility")}
# 변수 의미: 고를 수 있는 나이대다. teen은 10대 이하, young은 20~30대, middle은 40~50대, senior는 60대 이상이다.
AGE_GROUPS = ("teen", "young", "middle", "senior")
# 변수 의미: 고를 수 있는 이동 방법이다.
TRANSPORTS = ("walk", "transit", "taxi", "car", "bike")
# 변수 의미: 한 번 이동할 때 괜찮은 최대 시간(분)이다. 0은 상관없다는 뜻이다.
MAX_TRAVEL_CHOICES = (0, 15, 30, 60)
# 변수 의미: 함께 배려할 점마다의 (한 번에 걷는 최대 거리(m), 1분에 걷는 거리(m), 쉬는 간격(분), 쉬는 시간(분))이다.
# 의학 기준이 아니라 여유 있게 잡은 추정값이다.
NEED_LIMITS = {
    "senior": (500, 50, 90, 15),
    "wheelchair": (500, 50, 120, 15),
    "knee": (300, 45, 60, 15),
    "pregnant": (500, 50, 60, 15),
    "stroller": (700, 55, 90, 15),
    "child": (700, 50, 90, 15),
}
# 변수 의미: 배려할 점이 없을 때의 같은 한도다. 누구나 세 시간을 내리 돌아다니면 쉬게 한다.
DEFAULT_LIMITS = (1500, 67, 180, 10)
# 변수 의미: 60대 이상이 배려할 점을 따로 고르지 않았을 때의 같은 한도다.
SENIOR_AGE_LIMITS = (800, 58, 120, 15)
# 변수 의미: 이동 방법마다 걸어가는 최대 거리(m)다. 여기에 없으면 기본 한도를 쓴다.
TRANSPORT_WALK_LIMITS = {"walk": 2500, "taxi": 1000, "car": 700, "bike": 500}
# 변수 의미: 건강을 알 수 있어 따로 동의를 받아야 저장하는 배려 항목이다. (개인정보 보호법 제23조)
HEALTH_NEEDS = frozenset({"wheelchair", "pregnant", "knee"})
# 변수 의미: 언덕과 계단이 많은 곳을 빼는 배려 항목이다.
FLAT_ROUTE_NEEDS = frozenset({"senior", "wheelchair", "knee", "pregnant", "stroller"})
# 변수 의미: 자전거를 타기 어려워 버스나 택시로 바꾸는 배려 항목이다.
NO_BIKE_NEEDS = frozenset(NEED_LIMITS)
# 변수 의미: 일찍 마치는 것이 좋은 배려 항목과 마치는 시각(한국 시각의 시)이다.
EARLY_FINISH_NEEDS = frozenset({"senior", "pregnant", "stroller", "child"})
EARLY_FINISH_HOUR = 20
# 변수 의미: 나이대마다 점심과 저녁으로 보는 도착 시각의 범위다. 모르면 기본 범위를 쓴다.
DEFAULT_MEAL_HOURS = ((11, 14), (17, 20))
MEAL_HOURS_BY_AGE = {"senior": ((11, 13.5), (17, 19)), "young": ((11.5, 14), (17.5, 20.5))}


@dataclass(frozen=True)
class Traveler:
    """
    입력: 검증한 스타일, 나이대, 배려할 점, 이동 방법, 한 번에 이동할 최대 시간(분).
    출력: 코스 계산이 읽는 여행자 조건.
    역할: 답하지 않은 항목은 빈 값으로 두어 기존과 같은 기본 한도를 쓰게 한다.
    호출 예시: Traveler(needs=("knee",)).walk_limit_meters == 300
    """

    styles: tuple[str, ...] = ()
    age_group: str = ""
    needs: tuple[str, ...] = ()
    transport: str = ""
    max_travel_minutes: int = 0

    @property
    def _limits(self) -> tuple[int, int, int, int]:
        """
        입력: 없음.
        출력: (걷는 최대 거리, 걷는 속도, 쉬는 간격, 쉬는 시간).
        역할: 여러 항목을 고르면 항목마다 가장 조심스러운 값을 쓴다.
        호출 예시: traveler._limits
        """
        # 변수 의미: 고른 항목마다의 한도다.
        rows = [NEED_LIMITS[need] for need in self.needs]
        if self.age_group == "senior":
            rows.append(SENIOR_AGE_LIMITS)
        rows = rows or [DEFAULT_LIMITS]
        distances, speeds, intervals, rests = zip(*rows)
        return min(distances), min(speeds), min(intervals), max(rests)

    @property
    def walk_limit_meters(self) -> int:
        """
        입력: 없음.
        출력: 한 번에 걸어가는 최대 길 거리(m).
        역할: 이동 방법과 배려할 점 가운데 더 짧은 쪽을 쓴다.
        호출 예시: Traveler(transport="car").walk_limit_meters == 700
        """
        limit = TRANSPORT_WALK_LIMITS.get(self.transport, DEFAULT_LIMITS[0])
        return min(limit, self._limits[0]) if self.is_careful else limit

    @property
    def walk_meters_per_minute(self) -> int:
        """
        입력: 없음.
        출력: 1분에 걷는 거리(m).
        역할: 걸음이 느린 일행의 이동 시간을 넉넉하게 잡는다.
        호출 예시: Traveler(needs=("senior",)).walk_meters_per_minute == 50
        """
        return self._limits[1]

    @property
    def rest_interval_minutes(self) -> int:
        """
        입력: 없음.
        출력: 앉지 않고 돌아다녀도 되는 시간(분).
        역할: 이 시간을 넘기면 다음 장소로 가기 전에 쉬게 한다.
        호출 예시: Traveler().rest_interval_minutes == 180
        """
        return self._limits[2]

    @property
    def rest_minutes(self) -> int:
        """
        입력: 없음.
        출력: 한 번 쉬는 시간(분).
        역할: 코스의 총 시간에 휴식을 넣는다.
        호출 예시: Traveler().rest_minutes == 10
        """
        return self._limits[3]

    @property
    def is_careful(self) -> bool:
        """
        입력: 없음.
        출력: 걷는 거리와 날씨를 더 조심해야 하는지 여부.
        역할: 더위와 추위를 보는 기준과 이동 방법을 바꿀 때 쓴다.
        호출 예시: Traveler(age_group="senior").is_careful is True
        """
        return bool(self.needs) or self.age_group == "senior"

    @property
    def walks_only(self) -> bool:
        """
        입력: 없음.
        출력: 걸어서 갈 수 있는 곳만 이을지 여부.
        역할: 걷기를 골랐어도 오래 걷기 어려운 일행은 차를 타게 한다.
        호출 예시: Traveler(transport="walk").walks_only is True
        """
        return self.transport == "walk" and not self.is_careful

    @property
    def vehicle(self) -> str:
        """
        입력: 없음.
        출력: 걷지 않는 구간의 이동 방법(ride, taxi, car, bike).
        역할: 자전거를 타기 어려운 일행은 버스나 택시로 바꾼다.
        호출 예시: Traveler(transport="car").vehicle == "car"
        """
        if self.transport == "bike" and self.is_careful:
            return "ride"
        return self.transport if self.transport in {"taxi", "car", "bike"} else "ride"

    @property
    def needs_flat_route(self) -> bool:
        """
        입력: 없음.
        출력: 언덕과 계단이 많은 곳을 뺄지 여부.
        역할: 산성, 등산로, 전망대처럼 오르막이 있는 곳을 코스에서 뺀다.
        호출 예시: Traveler(needs=("wheelchair",)).needs_flat_route is True
        """
        return not FLAT_ROUTE_NEEDS.isdisjoint(self.needs)

    @property
    def finish_hour(self) -> int | None:
        """
        입력: 없음.
        출력: 코스를 마치는 시각(시). 정하지 않으면 None.
        역할: 어린이와 어르신이 늦은 밤까지 다니지 않게 한다.
        호출 예시: Traveler(needs=("child",)).finish_hour == 20
        """
        is_early = self.age_group == "senior" or not EARLY_FINISH_NEEDS.isdisjoint(self.needs)
        return EARLY_FINISH_HOUR if is_early else None

    @property
    def meal_hours(self) -> tuple[tuple[float, float], ...]:
        """
        입력: 없음.
        출력: 점심과 저녁으로 보는 도착 시각의 범위.
        역할: 나이대에 따라 끼니때를 조금 당기거나 늦춘다.
        호출 예시: Traveler(age_group="senior").meal_hours[1] == (17, 19)
        """
        return MEAL_HOURS_BY_AGE.get(self.age_group, DEFAULT_MEAL_HOURS)


def parse_traveler(payload: Any) -> dict[str, Any]:
    """
    입력: 취향 조사에서 보낸 traveler 객체.
    출력: 저장할 {styles, ageGroup, needs, transport, maxTravelMinutes}. 빠진 항목은 빈 값이다.
          건강과 관련된 항목이 있으면 동의한 시각(healthConsentAt)도 넣는다.
    역할: 정해진 선택지만 저장하고 나머지는 ValueError로 막는다. 건강과 관련된 항목은 따로 동의했을 때만 받는다.
    호출 예시: parse_traveler({"styles": ["food"], "transport": "car"})
    """
    if not isinstance(payload, dict):
        raise ValueError("traveler must be an object.")
    # 변수 의미: 여러 개 고르는 항목의 검증한 답이다.
    picked: dict[str, list[str]] = {}
    for field, choices in (("styles", STYLE_CATEGORIES), ("needs", NEED_LIMITS)):
        values = payload.get(field, [])
        if not isinstance(values, list) or any(not isinstance(value, str) or value not in choices for value in values):
            raise ValueError(f"traveler.{field} contains an unsupported value.")
        if len(set(values)) != len(values):
            raise ValueError(f"traveler.{field} must not contain duplicates.")
        picked[field] = values
    # 변수 의미: 하나만 고르는 항목의 답이다. 빈 문자열은 답하지 않은 것이다.
    age_group, transport = payload.get("ageGroup", ""), payload.get("transport", "")
    if age_group not in ("", *AGE_GROUPS):
        raise ValueError("traveler.ageGroup is not supported.")
    if transport not in ("", *TRANSPORTS):
        raise ValueError("traveler.transport is not supported.")
    max_travel_minutes = payload.get("maxTravelMinutes", 0)
    if isinstance(max_travel_minutes, bool) or max_travel_minutes not in MAX_TRAVEL_CHOICES:
        raise ValueError("traveler.maxTravelMinutes is not supported.")
    answers = {**picked, "ageGroup": age_group, "transport": transport, "maxTravelMinutes": max_travel_minutes}
    if HEALTH_NEEDS.intersection(picked["needs"]):
        if payload.get("healthConsent") is not True:
            raise ValueError("traveler.needs with health information requires healthConsent.")
        answers["healthConsentAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return answers


def build_traveler(saved: dict[str, Any] | None) -> Traveler:
    """
    입력: 저장된 traveler 값. 조사 전이면 빈 딕셔너리나 None.
    출력: 코스 계산용 Traveler.
    역할: 저장 형식과 계산용 형식을 잇는다.
    호출 예시: build_traveler({"needs": ["child"]}).finish_hour == 20
    """
    saved = saved or {}
    return Traveler(
        styles=tuple(saved.get("styles", ())), age_group=saved.get("ageGroup", ""),
        needs=tuple(saved.get("needs", ())), transport=saved.get("transport", ""),
        max_travel_minutes=int(saved.get("maxTravelMinutes", 0)),
    )
