# Questbook baseline 도메인에서 공유하는 데이터 구조를 정의한다.
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from questbook_api.domain.place_environment import place_environment
from questbook_api.domain.place_facts import visit_info


# 변수 의미: 축제·행사를 뜻하는 TourAPI contentTypeId다.
FESTIVAL_CONTENT_TYPE_ID = "15"
# 변수 의미: 장소에 도착했다고 인정하는 거리(m)다. 화면 문구와 위치 안내 문서의 거리도 함께 맞춘다.
# 실내에서는 GPS가 흔들리고 지도마다 대표 좌표도 달라, 가게 안에 있어도 100m를 넘게 어긋나는 일이 있다.
VERIFICATION_RADIUS_METERS = 200


@dataclass(frozen=True)
class TourPlaceCandidate:
    """
    입력: TourAPI 또는 fallback에서 추출한 관광지 후보 필드.
    출력: 추천 계산과 화면 표시용 장소 후보 객체.
    역할: 원본 OpenAPI 응답 전체가 아니라 필요한 최소 필드만 앱 내부로 전달한다.
    호출 예시: place = TourPlaceCandidate(content_id="mock-1", title="한밭수목원", ...)
    """

    # 변수 의미: TourAPI contentId 또는 fallback 식별자다.
    content_id: str
    # 변수 의미: 화면에 표시할 관광지 이름이다.
    title: str
    # 변수 의미: 위도 좌표다.
    latitude: float
    # 변수 의미: 경도 좌표다.
    longitude: float
    # 변수 의미: Questbook 내부 카테고리 코드다.
    category_code: str
    # 변수 의미: 화면 표시용 카테고리 이름이다.
    category_name: str
    # 변수 의미: 추천 카드에 사용할 짧은 설명이다.
    summary: str
    # 변수 의미: 거리 미터 값이며 없으면 None이다.
    distance_meters: float | None
    # 변수 의미: 데이터 출처 표시용 값이다.
    source: str
    # 변수 의미: TourAPI contentTypeId다. 장소 상세(detailIntro2) 조회에 필요하며 없으면 빈 문자열이다.
    content_type_id: str = ""
    # 변수 의미: 대표 사진 https URL이다. TourAPI firstimage 또는 관광사진 캐시에서 채우며 없으면 빈 문자열이다.
    image_url: str = ""
    # 변수 의미: 국문 주소(addr1·addr2)다. 외국인이 기사님께 보여줄 카드에도 쓰므로 번역하지 않는다.
    address: str = ""
    # 변수 의미: 음식점·카페·숙박처럼 내부 카테고리보다 자세한 장소 종류다. 모르면 빈 문자열이다.
    place_kind: str = ""
    # 변수 의미: 축제가 열리는 첫날과 마지막 날(YYYY-MM-DD)이다. 축제가 아니거나 날짜를 모르면 빈 문자열이다.
    event_start: str = ""
    event_end: str = ""
    # 변수 의미: 목록처럼 작은 자리에 쓰는 대표 사진 https URL이다. TourAPI firstimage2에서 채우며 없으면 빈 문자열이다.
    thumbnail_url: str = ""

    def is_open_on(self, visit_date: str) -> bool:
        """
        입력: 가려는 날(YYYY-MM-DD).
        출력: 그날 가 볼 수 있는지 여부.
        역할: 끝났거나 날짜를 모르는 축제를 권하지 않게 한다. 축제가 아니면 늘 True다.
        호출 예시: place.is_open_on("2026-12-24")
        """
        if self.content_type_id != FESTIVAL_CONTENT_TYPE_ID:
            return True
        return bool(self.event_start and self.event_end) and self.event_start <= visit_date <= self.event_end

    def to_public_dict(self) -> dict[str, Any]:
        """
        입력: 없음.
        출력: API 응답에 넣을 공개 가능한 딕셔너리.
        역할: secret 또는 원본 JSON 없이 화면에 필요한 장소 정보만 반환한다.
        호출 예시: payload = place.to_public_dict()
        """
        return {
            "contentId": self.content_id,
            "title": self.title,
            "titleKo": self.title,
            "address": self.address,
            "environment": place_environment(self.category_code, self.title, self.content_type_id),
            "latitude": self.latitude,
            "longitude": self.longitude,
            "categoryCode": self.category_code,
            "categoryName": self.category_name,
            "placeKind": self.place_kind,
            "summary": self.summary,
            "distanceMeters": self.distance_meters,
            "source": self.source,
            "contentTypeId": self.content_type_id,
            "imageUrl": self.image_url,
            **({"thumbnailUrl": self.thumbnail_url} if self.thumbnail_url else {}),
            **({"visitInfo": info} if (info := visit_info(self.title)) else {}),
            **({"eventStart": self.event_start, "eventEnd": self.event_end} if self.event_start else {}),
        }


@dataclass(frozen=True)
class CacheEntry:
    """
    입력: 캐시 키에 연결된 장소 후보와 만료 시각.
    출력: 유저 단위 TourAPI 임시 캐시 객체.
    역할: 30분 동안 추천과 퀘스트 생성에 필요한 최소 필드만 보관한다.
    호출 예시: entry = CacheEntry(places=places, fetched_at=now, expires_at=expires)
    """

    # 변수 의미: 추천 계산에 사용할 관광지 후보 목록이다.
    places: list[TourPlaceCandidate]
    # 변수 의미: TourAPI 또는 fallback 조회 시각이다.
    fetched_at: datetime
    # 변수 의미: 캐시 만료 시각이다.
    expires_at: datetime
    # 변수 의미: 캐시 원천 상태다.
    source_status: str


@dataclass(frozen=True)
class QuestTemplate:
    """
    입력: 카테고리별 퀘스트 생성 정책.
    출력: 관광지 후보에 적용할 템플릿 객체.
    역할: Gemini 없이도 검증 가능한 baseline 퀘스트를 만든다.
    호출 예시: template = QUEST_TEMPLATES["nature"]
    """

    # 변수 의미: Questbook 카테고리 코드다.
    category_code: str
    # 변수 의미: 퀘스트 유형이다.
    quest_type: str
    # 변수 의미: 인증 방식이다.
    verification_type: str
    # 변수 의미: 완료 보상 XP다.
    reward_xp: int
    # 변수 의미: 제목 템플릿이다.
    title_template: str
    # 변수 의미: 설명 템플릿이다.
    description_template: str
