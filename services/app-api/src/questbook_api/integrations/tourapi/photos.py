# 한국관광공사 관광지 사진(detailImage2)과 관광사진 정보에서 장소 사진 여러 장을 모은다.
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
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
    normalize_image_url,
    normalize_match_text,
    normalize_service_key,
    read_payload_with_deadline,
)


# 변수 의미: 한 장소에서 돌려줄 최대 사진 수다.
MAX_PHOTOS = 8
# 변수 의미: 관광사진은 이름으로 찾아 다른 곳이 섞일 수 있어 여유 있게 받는 수다.
GALLERY_FETCH_COUNT = 20
# 변수 의미: 두 자료를 동시에 부를 때 각각 기다리는 최대 시간(초)이다.
PHOTO_TIMEOUT_SECONDS = 5.0
# 변수 의미: 성공 결과와 실패를 다시 쓰는 시간(초)이다. 관광공사 하루 호출 한도를 아낀다.
PHOTO_TTL_SECONDS = 86400
FAILURE_TTL_SECONDS = 600
# 변수 의미: 메모리에 둘 장소 수의 상한이다.
MAX_CACHED_PLACES = 1000
# 변수 의미: 변경을 허락하지 않는 저작권 유형(공공누리 제3유형)이다. 화면에서 자르지 않고 보여 준다.
NO_CHANGE_COPYRIGHT = "Type3"


class PlacePhotoClient:
    """
    입력: 공공데이터포털 서비스 키.
    출력: 장소별 사진 목록 조회 클라이언트.
    역할: 이용 조건이 분명한 한국관광공사 사진만 모은다.
    호출 예시: client = PlacePhotoClient(settings.tourapi_service_key)
    """

    def __init__(self, service_key: str) -> None:
        """
        입력: 공공데이터포털 서비스 키.
        출력: 없음.
        역할: 인증 값과 장소 단위 캐시를 준비한다.
        호출 예시: client = PlacePhotoClient("")
        """
        self.service_key = normalize_service_key(service_key)
        # 변수 의미: (contentId, 장소명)별 (만료 monotonic 시각, 사진 목록) 캐시다.
        self._cache: dict[tuple[str, str], tuple[float, list[dict[str, Any]]]] = {}
        self._lock = Lock()

    def fetch_photos(self, content_id: str, place_name: str) -> list[dict[str, Any]]:
        """
        입력: TourAPI contentId와 국문 장소명.
        출력: url, credit, keepWhole을 담은 사진 목록. 없으면 빈 목록.
        역할: 한쪽 자료가 실패해도 다른 쪽 사진은 보여 준다.
        호출 예시: photos = client.fetch_photos("126508", "한밭수목원")
        """
        name = " ".join(place_name.split())[:60]
        if not self.service_key or not content_id.isdigit():
            return []
        key = (content_id, name)
        with self._lock:
            cached = self._cache.get(key)
            if cached is not None and cached[0] > monotonic():
                return cached[1]
        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(
                lambda load: load(), (lambda: self._place_photos(content_id), lambda: self._gallery_photos(name)),
            ))
        photos: dict[str, dict[str, Any]] = {}
        for result in results:
            for photo in result or []:
                photos.setdefault(photo["url"], photo)
        selected = list(photos.values())[:MAX_PHOTOS]
        with self._lock:
            if len(self._cache) >= MAX_CACHED_PLACES:
                self._cache.clear()
            ttl_seconds = FAILURE_TTL_SECONDS if None in results else PHOTO_TTL_SECONDS
            self._cache[key] = (monotonic() + ttl_seconds, selected)
        return selected

    def _place_photos(self, content_id: str) -> list[dict[str, Any]] | None:
        """
        입력: TourAPI contentId.
        출력: 그 장소에 등록된 사진 목록. 조회에 실패하면 None.
        역할: contentId로 바로 연결된 사진이라 가장 먼저 쓴다.
        호출 예시: photos = self._place_photos("126508")
        """
        items = self._request("KorService2", "detailImage2", {
            "contentId": content_id, "imageYN": "Y", "numOfRows": str(MAX_PHOTOS),
        })
        if items is None:
            return None
        return [
            {
                "url": url, "credit": "한국관광공사",
                "keepWhole": str(item.get("cpyrhtDivCd") or "") == NO_CHANGE_COPYRIGHT,
            }
            for item in items if (url := normalize_image_url(item.get("originimgurl")))
        ]

    def _gallery_photos(self, name: str) -> list[dict[str, Any]] | None:
        """
        입력: 국문 장소명.
        출력: 그 장소를 찍은 관광사진 목록. 조회에 실패하면 None.
        역할: contentId가 없는 자료라 제목이나 촬영지에 이름이 있고 대전에서 찍은 사진만 인정한다.
        호출 예시: photos = self._gallery_photos("한밭수목원")
        """
        target = normalize_match_text(name)
        if len(target) < 2:
            return []
        items = self._request("PhotoGalleryService1", "gallerySearchList1", {
            "keyword": name, "arrange": "C", "numOfRows": str(GALLERY_FETCH_COUNT),
        })
        if items is None:
            return None
        photos = []
        for item in items:
            location = str(item.get("galPhotographyLocation") or "")
            url = normalize_image_url(item.get("galWebImageUrl"))
            if not url or "대전" not in location:
                continue
            if target not in normalize_match_text(f"{item.get('galTitle') or ''} {location}"):
                continue
            photographer = str(item.get("galPhotographer") or "").strip()
            credit = "한국관광공사" if photographer in {"", "한국관광공사"} else f"한국관광공사 {photographer}"
            photos.append({"url": url, "credit": credit, "keepWhole": False})
        return photos

    def _request(self, service: str, operation: str, params: dict[str, str]) -> list[dict[str, Any]] | None:
        """
        입력: 서비스 이름, 오퍼레이션, 추가 파라미터.
        출력: 원본 item 목록. 조회에 실패하면 None.
        역할: 공통 파라미터와 오류 처리를 한곳에 둔다. 요청 URL에는 인증 값이 있어 남기지 않는다.
        호출 예시: items = self._request("KorService2", "detailImage2", {"contentId": "126508"})
        """
        query = urlencode({
            "serviceKey": self.service_key, "MobileOS": "ETC", "MobileApp": "QuestbookDaejeon",
            "_type": "json", "pageNo": "1", **params,
        })
        try:
            payload = read_payload_with_deadline(f"{build_operation_url(service, operation)}?{query}", PHOTO_TIMEOUT_SECONDS)
            if extract_result_code(payload) != TOURAPI_SUCCESS_RESULT_CODE:
                return None
            return [item for item in extract_response_items(extract_response_body(payload)) if isinstance(item, dict)]
        except (HTTPError, URLError, TimeoutError, ValueError):
            return None
