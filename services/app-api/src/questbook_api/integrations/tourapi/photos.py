# 한국관광공사 관광지 사진(detailImage2)과 관광사진 정보에서 장소 사진 여러 장을 모은다.
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import re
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
MAX_PHOTOS = 12
# 변수 의미: 관광사진은 이름으로 찾아 다른 곳이 섞일 수 있어 여유 있게 받는 수다.
GALLERY_FETCH_COUNT = 20
# 변수 의미: 여러 자료를 동시에 부를 때 각각 기다리는 최대 시간(초)이다.
PHOTO_TIMEOUT_SECONDS = 5.0
# 변수 의미: 성공 결과와 실패를 다시 쓰는 시간(초)이다. 관광공사 하루 호출 한도를 아낀다.
PHOTO_TTL_SECONDS = 86400
FAILURE_TTL_SECONDS = 600
# 변수 의미: 메모리에 둘 장소 수의 상한이다.
MAX_CACHED_PLACES = 1000
# 변수 의미: 변경을 허락하지 않는 저작권 유형(공공누리 제3유형)이다. 화면에서 자르지 않고 보여 준다.
NO_CHANGE_COPYRIGHT = "Type3"
# 변수 의미: 메뉴 사진을 따로 주는 음식점의 콘텐츠 유형이다.
FOOD_CONTENT_TYPE_ID = "39"


def search_name(place_name: str) -> str:
    """
    입력: 국문 장소명.
    출력: 관광사진을 찾을 때 쓸 이름.
    역할: 사진 제목이 자주 생략하는 괄호 설명과 앞의 "대전"을 뺀다. 남는 이름이 너무 짧으면 그대로 둔다.
    호출 예시: search_name("대전 엑스포과학공원(한빛탑)") == "엑스포과학공원"
    """
    name = " ".join(re.sub(r"[(\[（].*?[)\]）]", " ", place_name).split()) or " ".join(place_name.split())
    return re.sub(r"^대전(?:광역시)?\s*(?=\S{3,})", "", name)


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

    def fetch_photos(self, content_id: str, place_name: str, content_type_id: str = "") -> list[dict[str, Any]]:
        """
        입력: TourAPI contentId, 국문 장소명, TourAPI 콘텐츠 유형.
        출력: url, credit, keepWhole을 담은 사진 목록. 없으면 빈 목록.
        역할: 한쪽 자료가 실패해도 다른 쪽 사진은 보여 준다. 음식점은 메뉴 사진도 뒤에 붙인다.
              관광공사에 등록되지 않은 장소(번호가 아닌 ID)는 이름으로 찾은 관광사진만 쓴다.
        호출 예시: photos = client.fetch_photos("126508", "한밭수목원", "12")
        """
        name = " ".join(place_name.split())[:60]
        if not self.service_key:
            return []
        key = (content_id, name)
        with self._lock:
            cached = self._cache.get(key)
            if cached is not None and cached[0] > monotonic():
                return cached[1]
        loads = [lambda: self._gallery_photos(name)]
        if content_id.isdigit():
            loads.insert(0, lambda: self._place_photos(content_id))
            if content_type_id == FOOD_CONTENT_TYPE_ID:
                loads.append(lambda: self._place_photos(content_id, is_menu=True))
        with ThreadPoolExecutor(max_workers=len(loads)) as executor:
            results = list(executor.map(lambda load: load(), loads))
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

    def find_cover(self, content_id: str, place_name: str, content_type_id: str) -> str | None:
        """
        입력: TourAPI contentId, 국문 장소명, TourAPI 콘텐츠 유형.
        출력: 대표로 쓸 사진 주소. 없으면 빈 문자열, 조회에 실패해 알 수 없으면 None.
        역할: 목록 응답에 대표 사진이 없는 장소를 관광사진으로, 음식점이면 메뉴 사진으로도 채운다.
              요청마다가 아니라 일일 배치에서만 부른다(catalog_sync.sync_place_images).
        호출 예시: url = client.find_cover("126508", "한밭수목원", "12")
        """
        if not self.service_key:
            return None
        photos = self._gallery_photos(place_name)
        if not photos and content_type_id == FOOD_CONTENT_TYPE_ID:
            menu_photos = self._place_photos(content_id, is_menu=True)
            # 관광사진 조회가 실패했으면 메뉴 사진이 없다는 답만으로 없다고 적어 두지 않는다.
            photos = menu_photos or (None if photos is None else menu_photos)
        if photos is None:
            return None
        return photos[0]["url"] if photos else ""

    def _place_photos(self, content_id: str, is_menu: bool = False) -> list[dict[str, Any]] | None:
        """
        입력: TourAPI contentId, 음식점의 메뉴 사진을 받을지 여부.
        출력: 그 장소에 등록된 사진 목록. 조회에 실패하면 None.
        역할: contentId로 바로 연결된 사진이라 가장 먼저 쓴다.
        호출 예시: photos = self._place_photos("126508")
        """
        items = self._request("KorService2", "detailImage2", {
            "contentId": content_id, "imageYN": "N" if is_menu else "Y", "numOfRows": str(MAX_PHOTOS),
        })
        if items is None:
            return None
        return [
            {
                "url": url, "credit": "한국관광공사",
                # 미리보기 줄에는 작은 사진을 쓴다. 없으면 원본을 쓴다.
                "thumbnailUrl": normalize_image_url(item.get("smallimageurl")) or url,
                "keepWhole": str(item.get("cpyrhtDivCd") or "") == NO_CHANGE_COPYRIGHT,
            }
            for item in items if (url := normalize_image_url(item.get("originimgurl")))
        ]

    def _gallery_photos(self, name: str) -> list[dict[str, Any]] | None:
        """
        입력: 국문 장소명.
        출력: 그 장소를 찍은 관광사진 목록. 조회에 실패하면 None.
        역할: contentId가 없는 자료라 대전에서 찍었고 제목, 촬영지, 검색어에 이름이 있는 사진만 인정한다.
              검색어에는 근처 장소도 적히므로 이름이 똑같은 것만 보고, 제목이 맞는 사진 뒤에 둔다.
        호출 예시: photos = self._gallery_photos("한밭수목원")
        """
        keyword = search_name(name)
        target = normalize_match_text(keyword)
        if len(target) < 2:
            return []
        items = self._request("PhotoGalleryService1", "gallerySearchList1", {
            "keyword": keyword, "arrange": "C", "numOfRows": str(GALLERY_FETCH_COUNT),
        })
        if items is None:
            return None
        photos = []
        tagged_photos = []
        for item in items:
            location = str(item.get("galPhotographyLocation") or "")
            url = normalize_image_url(item.get("galWebImageUrl"))
            if not url or "대전" not in location:
                continue
            is_titled = target in normalize_match_text(f"{item.get('galTitle') or ''} {location}")
            tags = str(item.get("galSearchKeyword") or "").split(",")
            if not is_titled and target not in {normalize_match_text(tag) for tag in tags}:
                continue
            photographer = str(item.get("galPhotographer") or "").strip()
            credit = "한국관광공사" if photographer in {"", "한국관광공사"} else f"한국관광공사 {photographer}"
            (photos if is_titled else tagged_photos).append({"url": url, "credit": credit, "keepWhole": False})
        return photos + tagged_photos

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
