# 대전관광 누리집(대전광역시, daejeontour.co.kr)에서 2026년 12월 23일에 확인한 장소별 전화번호, 운영 시간, 쉬는 날이다.
# 사실 정보만 옮기고 소개 글과 사진은 옮기지 않는다. 화면에는 출처를 함께 적는다. 확인하지 못한 값은 비워 둔다.
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Any


@dataclass(frozen=True)
class PlaceFacts:
    """
    입력: 전화번호, 여는 시각과 닫는 시각(HH:MM), 쉬는 요일(0 월요일~6 일요일), 해설사가 있는 시간.
    출력: 장소 한 곳의 이용 정보.
    역할: 확인한 값만 담는다. 시각을 모르면 빈 문자열이다.
    호출 예시: PlaceFacts("042-626-5021", opens="09:00", closes="17:00", closed_weekdays=(0,))
    """

    phone: str
    opens: str = ""
    closes: str = ""
    closed_weekdays: tuple[int, ...] = ()
    guide_hours: tuple[str, str] | tuple[()] = ()


# 변수 의미: 문화관광해설사가 대부분의 배치 장소에서 안내하는 시간이다.
GUIDE_HOURS = ("10:00", "17:00")
# 변수 의미: 띄어쓰기를 뺀 국문 장소명별 이용 정보다.
PLACE_FACTS: dict[str, PlaceFacts] = {
    "성심당": PlaceFacts("1588-8069"),
    "대전근현대사전시관": PlaceFacts("042-270-4537"),
    "테미오래": PlaceFacts("042-335-5701", guide_hours=GUIDE_HOURS),
    "헤레디움": PlaceFacts("070-8803-1922"),
    "대전전통나래관": PlaceFacts("042-636-8008", guide_hours=GUIDE_HOURS),
    "남간정사": PlaceFacts("042-673-9286", guide_hours=GUIDE_HOURS),
    "대전회덕동춘당": PlaceFacts("042-608-6574", guide_hours=GUIDE_HOURS),
    "3.8민주의거기념관": PlaceFacts("042-270-6086", opens="09:00", closes="18:00", guide_hours=GUIDE_HOURS),
    "대전문학관": PlaceFacts("042-626-5021", opens="09:00", closes="17:00", closed_weekdays=(0,)),
    "대전테미문학관": PlaceFacts("042-223-6250", opens="10:00", closes="17:00", closed_weekdays=(0,)),
    "국립중앙과학관": PlaceFacts("042-601-7894"),
    "지질박물관": PlaceFacts("042-868-3797"),
    "대전시민천문대": PlaceFacts("042-863-8763", opens="14:00", closes="22:00"),
    "천연기념물센터": PlaceFacts("042-610-7610"),
    "대전아쿠아리움": PlaceFacts("042-226-2100"),
    "대전오월드": PlaceFacts("042-580-4820"),
    "뿌리공원": PlaceFacts("042-288-8300", guide_hours=GUIDE_HOURS),
    "대전광역시어린이회관": PlaceFacts("042-824-5500"),
    "대전솔로몬로파크": PlaceFacts("042-323-8800"),
    "이응노미술관": PlaceFacts("042-611-9800"),
    "대전시립미술관": PlaceFacts("042-270-7378"),
    "대전예술의전당": PlaceFacts("042-270-8333"),
    "대전예술가의집": PlaceFacts("042-480-1081"),
    "대전시립연정국악원": PlaceFacts("042-270-8500"),
    "대전시립박물관": PlaceFacts("042-270-8600"),
    "대전선사박물관": PlaceFacts("042-270-8640"),
    "화폐박물관": PlaceFacts("042-870-1200"),
    "한국족보박물관": PlaceFacts("042-288-8312"),
    "한밭교육박물관": PlaceFacts("042-670-2200"),
    "여진불교미술관": PlaceFacts("042-934-8466", opens="10:00", closes="17:00", closed_weekdays=(0,)),
    "충남대학교박물관": PlaceFacts("042-821-6041", opens="10:00", closes="17:00", closed_weekdays=(5, 6)),
    "한남대학교중앙박물관": PlaceFacts("042-629-7144", opens="10:00", closes="16:00", closed_weekdays=(1, 3, 5, 6)),
    "옛터민속박물관": PlaceFacts("042-274-4020", opens="11:00", closes="22:00"),
    "한밭수목원": PlaceFacts("042-270-8452"),
    "장태산자연휴양림": PlaceFacts("042-270-7885"),
    "계족산황톳길": PlaceFacts("042-623-9909"),
    "상소동산림욕장": PlaceFacts("042-251-4773"),
    "명상정원": PlaceFacts("042-273-5550"),
    "국립대전숲체원": PlaceFacts("042-718-1501"),
    "대전치유의숲": PlaceFacts("042-270-6594"),
    "대전목재문화체험장": PlaceFacts("042-254-4565"),
    "유림공원": PlaceFacts("042-611-2469", opens="09:00", closes="24:00"),
    "유성족욕체험장": PlaceFacts("042-611-2445"),
    "유성온천공원": PlaceFacts("042-611-6570"),
    "대동하늘공원": PlaceFacts("042-251-4756"),
    "으능정이문화의거리": PlaceFacts("042-252-7100"),
    "대전한화생명볼파크": PlaceFacts("042-630-8200"),
    "복용승마장": PlaceFacts("042-825-2852", opens="06:00", closes="19:00", closed_weekdays=(0,)),
    "국립대전현충원": PlaceFacts("042-718-7114"),
    "한국효문화진흥원": PlaceFacts("042-580-9000"),
    "숭현서원지": PlaceFacts("042-861-0409", guide_hours=GUIDE_HOURS),
    "회덕향교": PlaceFacts("042-625-5565"),
    "도산서원(대전)": PlaceFacts("042-486-7771"),
    "창계숭절사": PlaceFacts("042-606-6285"),
    "단재신채호선생생가지": PlaceFacts("042-606-6282", guide_hours=("10:00", "16:00")),
    "봉소루": PlaceFacts("042-606-6285"),
    "문충사": PlaceFacts("042-251-4204"),
    "수운교도솔천": PlaceFacts("042-861-1771"),
    "둔산선사유적지": PlaceFacts("042-270-2418", guide_hours=GUIDE_HOURS),
    "문창전통시장": PlaceFacts("042-272-8903", opens="07:00", closes="21:00"),
    "한민시장": PlaceFacts("042-522-9094"),
    "오정농수산물도매시장": PlaceFacts("042-622-3387"),
    "대전광역시노은농수산물도매시장": PlaceFacts("042-270-7944"),
    "현대프리미엄아울렛대전점": PlaceFacts("042-332-2233", opens="10:30", closes="21:00"),
}


def find_place_facts(title: str) -> PlaceFacts | None:
    """
    입력: 장소의 국문 이름.
    출력: 이용 정보. 확인한 것이 없으면 None.
    역할: 띄어쓰기와 상관없이 이름으로 찾는다.
    호출 예시: find_place_facts("이응노 미술관").phone
    """
    return PLACE_FACTS.get(title.replace(" ", ""))


def visit_info(title: str) -> dict[str, Any] | None:
    """
    입력: 장소의 국문 이름.
    출력: API로 보내는 이용 정보(phone, opens, closes, closedWeekdays, guideHours). 없으면 None.
    역할: 화면이 요일과 시각을 언어에 맞게 적을 수 있도록 문장이 아닌 값으로 준다.
    호출 예시: visit_info("대전문학관")["closedWeekdays"] == [0]
    """
    facts = find_place_facts(title)
    return facts and {
        "phone": facts.phone, "opens": facts.opens, "closes": facts.closes,
        "closedWeekdays": list(facts.closed_weekdays), "guideHours": list(facts.guide_hours),
    }


def is_closed_on(title: str, visit_date: str) -> bool:
    """
    입력: 장소의 국문 이름, 가는 날(YYYY-MM-DD).
    출력: 매주 쉬는 요일인지 여부. 모르면 False.
    역할: 쉬는 곳을 추천 코스에 넣지 않게 한다. 명절과 임시 휴관은 알 수 없다.
    호출 예시: is_closed_on("대전문학관", "2026-12-28") is True
    """
    facts = find_place_facts(title)
    return facts is not None and date.fromisoformat(visit_date).weekday() in facts.closed_weekdays


def is_open_during(title: str, arrival_hour: float, leave_hour: float) -> bool:
    """
    입력: 장소의 국문 이름, 도착하는 시각과 떠나는 시각(11시 30분은 11.5).
    출력: 머무는 동안 문을 여는지 여부. 시간을 모르면 True.
    역할: 열기 전에 도착하거나 닫은 뒤까지 머무는 코스를 막는다.
    호출 예시: is_open_during("대전시민천문대", 11.0, 12.0) is False
    """
    facts = find_place_facts(title)
    if facts is None or not facts.opens:
        return True
    return _to_hour(facts.opens) <= arrival_hour and leave_hour <= _to_hour(facts.closes)


def _to_hour(clock: str) -> float:
    """
    입력: HH:MM 시각.
    출력: 시간 단위 숫자.
    역할: 코스 계산에 쓰는 시각과 비교할 수 있게 한다.
    호출 예시: _to_hour("10:30") == 10.5
    """
    hours, minutes = clock.split(":")
    return int(hours) + int(minutes) / 60
