"""한국관광공사 목록만으로는 퀘스트가 생기지 않는 축제와 타슈 카테고리의 장소.

관광공사 축제는 열리는 날에만 갈 수 있어 축제가 없는 계절에는 퀘스트가 없고, 타슈 대여소는 목록에 없다.
축제는 대표 축제가 열린 자리를, 타슈는 관광지 옆 대여소를 직접 정리해 한 해 내내 참여할 수 있게 한다.

축제 장소 확인 (2026-12-24)
- 대전 0시 축제: https://info.koreacharts.com/tour/2990597/contents.html (중앙로 일원, 대전역~옛 충남도청)
- 대전효문화뿌리축제: https://inews24.com/view/2010623
- 유성온천문화축제: https://infoarounds.com/2025-여행-정보/yuseong-hot-spring-festival-2026/
- 대전사이언스페스티벌: https://www.heraldk.com/article/2026040516514344253
축제 장소의 좌표는 관광공사와 앱에 실린 같은 장소의 좌표, 타슈 대여소의 이름과 좌표는 CityBikes가 모은 타슈 자료(2026-12-24)다.
"""
from __future__ import annotations

from questbook_api.domain.models import TourPlaceCandidate


# 변수 의미: 직접 정리한 퀘스트 장소라는 출처 표시다. 관광공사 자료와 구분한다.
LOCAL_QUEST_SOURCE = "local-quest"


def _festival(content_id: str, title: str, latitude: float, longitude: float, address: str, summary: str) -> TourPlaceCandidate:
    """
    입력: "festival-"로 시작하는 식별자, 이름, 위도, 경도, 주소, 짧은 소개.
    출력: 축제로 분류한 장소.
    역할: 관광공사 축제와 같은 분류를 쓰되, 행사 기간이 없어 언제든 갈 수 있게 한다.
    호출 예시: _festival("festival-zero", "대전 0시 축제 거리", 36.33, 127.43, "대전광역시 동구 중동", "여름 축제가 열린 거리예요.")
    """
    return TourPlaceCandidate(
        content_id, title, latitude, longitude, "downtown", "원도심 걷기", summary, None, LOCAL_QUEST_SOURCE,
        address=address, place_kind="festival",
    )


def _tashu(station_id: str, spot: str, latitude: float, longitude: float, address: str, station_name: str) -> TourPlaceCandidate:
    """
    입력: 타슈 대여소 번호, 가까운 관광지 이름, 위도, 경도, 주소, 대여소 이름.
    출력: 타슈로 분류한 대여소.
    역할: 대여소 이름만으로는 어디인지 알기 어려워 가까운 관광지 이름을 앞에 둔다.
    호출 예시: _tashu("ST1026", "한밭수목원", 36.369195, 127.387595, "대전광역시 서구 만년동 396", "만년동 한밭수목원(서원)")
    """
    return TourPlaceCandidate(
        f"tashu-{station_id}", f"{spot} 타슈 대여소", latitude, longitude, "mobility", "이동·타슈",
        f"대전 공영자전거 타슈의 '{station_name}' 대여소예요. {spot} 가까이에 있어요.", None, LOCAL_QUEST_SOURCE,
        address=address,
    )


# 변수 의미: 축제와 타슈 퀘스트를 만들 장소다.
LOCAL_QUEST_PLACES: tuple[TourPlaceCandidate, ...] = (
    _festival("festival-zero", "대전 0시 축제 거리", 36.330392, 127.429775, "대전광역시 동구 중동",
              "여름밤 대전 0시 축제가 열린 중앙로의 목척교예요. 축제는 대전역에서 옛 충남도청까지 이어졌어요."),
    _festival("festival-roots", "대전효문화뿌리축제 마당", 36.2845, 127.3884, "대전광역시 중구 뿌리공원로 79",
              "2026년 10월 대전효문화뿌리축제가 열린 뿌리공원이에요."),
    _festival("festival-hotspring", "유성온천문화축제 마당", 36.3606830486, 127.357687916, "대전광역시 유성구 어은로 27",
              "2026년 5월 유성온천문화축제가 열린 유림공원이에요."),
    _festival("festival-science", "대전사이언스페스티벌 광장", 36.3683, 127.388, "대전광역시 서구 둔산대로 169",
              "2026년 4월 대전사이언스페스티벌이 열린 곳 가운데 하나인 엑스포시민광장이에요."),
    _tashu("ST1026", "한밭수목원", 36.369195, 127.387595, "대전광역시 서구 만년동 396", "만년동 한밭수목원(서원)"),
    _tashu("ST1403", "대전시립미술관", 36.36516, 127.385289, "대전광역시 서구 만년동 399", "만년동 대전시립미술관"),
    _tashu("ST0398", "엑스포과학공원", 36.377591, 127.37912, "대전광역시 유성구 도룡동 3-1", "도룡동 엑스포과학공원"),
    _tashu("ST0191", "유림공원", 36.361701, 127.357402, "대전광역시 유성구 어은동 59-12", "어은동 유성구청"),
    _tashu("ST0200", "유성온천공원", 36.35488, 127.344481, "대전광역시 유성구 봉명동 549-1", "봉명동 사이언스타운"),
    _tashu("ST0187", "대전시민천문대", 36.382768, 127.354999, "대전광역시 유성구 신성동 7-13", "신성동 천문대 입구"),
    _tashu("ST1345", "대전월드컵경기장", 36.365416, 127.323012, "대전광역시 유성구 노은동 270", "노은동 대전월드컵경기장 1문"),
    _tashu("ST1067", "성심당", 36.327822, 127.426215, "대전광역시 중구 대흥동 630", "중앙로역 3번출구"),
    _tashu("ST1424", "대전 중앙시장", 36.330163, 127.431398, "대전광역시 동구 중동 317", "중동 중앙시장 제3공영주차장"),
    _tashu("ST0082", "소제동", 36.333743, 127.439426, "대전광역시 동구 소제동 301-18", "소제동 대전역 동광장 휠타이어"),
    _tashu("ST1506", "대전 한화생명 볼파크", 36.317894, 127.431514, "대전광역시 중구 부사동 209-1", "부사동 한화이글스파크"),
    _tashu("ST0038", "서대전공원", 36.320465, 127.41068, "대전광역시 중구 문화동 1-39", "문화동 서대전공원 야외공연장 뒤편"),
)

# 변수 의미: 식별자로 장소를 바로 찾는 색인이다.
LOCAL_QUEST_PLACES_BY_ID: dict[str, TourPlaceCandidate] = {place.content_id: place for place in LOCAL_QUEST_PLACES}
