"""한국관광공사 목록에 없는 대표 가게의 다른 지점.

관광공사는 가게마다 보통 한 곳만 싣는다. 여행자가 지점까지 고를 수 있게 가게 공식 누리집에서 확인한 매장만 더한다.
성심당 매장과 주소는 https://sungsimdang.co.kr/31 (2026-12-23 확인), 좌표는 그 주소의 NAVER Geocoding 결과다.
"""
from __future__ import annotations

from collections.abc import Iterable

from questbook_api.domain.models import TourPlaceCandidate
from questbook_api.domain.ontong import normalize_store_name


def _bakery(content_id: str, title: str, latitude: float, longitude: float, address: str, summary: str) -> TourPlaceCandidate:
    """
    입력: "branch-"로 시작하는 식별자, 매장 이름, 위도, 경도, 도로명주소, 짧은 소개.
    출력: 빵집으로 분류한 장소.
    역할: 관광공사 장소와 같은 모양으로 만들어 지도, 검색, 저장에서 똑같이 다루게 한다.
    호출 예시: _bakery("branch-sungsimdang-dcc", "성심당 DCC점", 36.37, 127.39, "대전광역시 유성구 엑스포로 107", "매일 열어요.")
    """
    return TourPlaceCandidate(
        content_id, title, latitude, longitude, "market", "지역 상권", summary, None, "official-site",
        address=address, place_kind="bread",
    )


# 변수 의미: 본점과 성심당문화원은 관광공사 목록에 있어 넣지 않는다.
STORE_BRANCHES: tuple[TourPlaceCandidate, ...] = (
    _bakery("branch-sungsimdang-dcc", "성심당 DCC점", 36.3749837, 127.3916916, "대전광역시 유성구 엑스포로 107 대전컨벤션센터 1층",
            "대전컨벤션센터 1층에 있는 매장이에요. 매일 08:00~22:00에 열고, 2층 카페는 20:00까지예요."),
    _bakery("branch-sungsimdang-lotte", "성심당 롯데백화점 대전점", 36.3406490, 127.3895366, "대전광역시 서구 계룡로 598 롯데백화점 1층",
            "롯데백화점 대전점 1층에 있는 매장이에요. 08:00~22:00에 열고, 지하 1층에는 케익부띠끄가 있어요."),
    _bakery("branch-sungsimdang-station", "성심당 대전역점", 36.3323500, 127.4342001, "대전광역시 동구 중앙로 215 대전역",
            "대전역 안에 있어 기차를 타기 전에 들르기 좋아요. 매일 07:00~22:30에 열어요."),
    _bakery("branch-sungsimdang-cake", "성심당 케익부띠끄", 36.3275548, 127.4268125, "대전광역시 중구 대종로 480",
            "본점 옆 케이크 전문 매장이에요. 08:00에 열고 21:30에 닫아요. 금·토요일은 22:00까지예요."),
    _bakery("branch-sungsimdang-siru", "성심당 시루케익전문점", 36.3277640, 127.4268178, "대전광역시 중구 대종로 484",
            "본점 가까이에 있는 시루 케이크 전문 매장이에요. 08:00에 열고 닫는 시간은 요일마다 달라요."),
    _bakery("branch-sungsimdang-sandwich", "성심당 샌드위치정거장", 36.3277442, 127.4272458, "대전광역시 중구 대종로480번길 15 지하 1층",
            "본점 지하 1층의 샌드위치 전문 매장이에요. 매일 08:00~20:00에 열어요."),
    _bakery("branch-sungsimdang-yetmat", "성심당 옛맛솜씨", 36.3274622, 127.4274124, "대전광역시 중구 대종로480번길 14",
            "옛날 간식을 파는 매장이에요. 매일 09:30~21:00에 열어요."),
    _bakery("branch-sungsimdang-tuiso", "성심당 튀소정거장", 36.3762163, 127.3922875, "대전광역시 유성구 엑스포로123번길 27-22",
            "튀김소보로를 파는 매장이에요. 매일 08:00~20:00에 열어요."),
)


# 변수 의미: 식별자로 지점을 바로 찾는 색인이다.
BRANCHES_BY_ID: dict[str, TourPlaceCandidate] = {place.content_id: place for place in STORE_BRANCHES}


def missing_branches(listed_titles: Iterable[str]) -> list[TourPlaceCandidate]:
    """
    입력: 관광공사에서 받은 장소 이름들.
    출력: 그 목록에 같은 이름이 없는 지점.
    역할: 관광공사가 나중에 지점을 실어도 같은 곳이 두 번 나오지 않게 한다.
    호출 예시: missing_branches(["성심당", "성심당문화원"])
    """
    known_names = {normalize_store_name(title) for title in listed_titles}
    return [branch for branch in STORE_BRANCHES if normalize_store_name(branch.title) not in known_names]
