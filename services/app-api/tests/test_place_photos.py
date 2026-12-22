# 장소 사진 여러 장 조회의 단위 테스트다.
from __future__ import annotations

from pathlib import Path
import sys
from typing import Any
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

# 변수 의미: pytest가 src 패키지를 찾을 수 있도록 테스트 기준 경로를 등록한다.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from questbook_api.integrations.tourapi import photos as photos_module  # noqa: E402
from questbook_api.integrations.tourapi.photos import MAX_PHOTOS, PlacePhotoClient  # noqa: E402


def payload(items: Any) -> dict[str, Any]:
    return {"response": {"header": {"resultCode": "0000"}, "body": {"items": {"item": items} if items else ""}}}


def gallery(title: str, location: str, url: str, photographer: str = "김사진") -> dict[str, str]:
    return {"galTitle": title, "galPhotographyLocation": location, "galWebImageUrl": url, "galPhotographer": photographer}


class PlacePhotoTest(unittest.TestCase):
    def fetch(self, place: Any, photo_gallery: Any, times: int = 1) -> tuple[list[dict[str, Any]], list[str]]:
        calls: list[str] = []

        def upstream(url: str, _timeout: float) -> Any:
            calls.append(url)
            result = place if "detailImage2" in url else photo_gallery
            if isinstance(result, Exception):
                raise result
            return payload(result)

        client = PlacePhotoClient("key")
        with patch.object(photos_module, "read_payload_with_deadline", upstream):
            for _ in range(times):
                result = client.fetch_photos("126508", "한밭수목원")
        return result, calls

    def test_place_photos_come_first_without_duplicates_or_other_places(self) -> None:
        result, calls = self.fetch(
            [{"originimgurl": "http://t.kr/a.jpg", "cpyrhtDivCd": "Type3"}, {"originimgurl": ""}],
            [
                gallery("한밭수목원 가을", "대전 서구", "http://t.kr/b.jpg"),
                gallery("한밭수목원", "대전 서구", "https://t.kr/a.jpg"),
                gallery("한밭수목원", "부산 서구", "https://t.kr/c.jpg"),
                gallery("엑스포다리", "대전 유성구", "https://t.kr/d.jpg"),
            ],
            times=2,
        )
        self.assertEqual(result, [
            {"url": "https://t.kr/a.jpg", "credit": "한국관광공사", "keepWhole": True},
            {"url": "https://t.kr/b.jpg", "credit": "한국관광공사 김사진", "keepWhole": False},
        ])
        self.assertEqual(len(calls), 2)
        self.assertEqual({parse_qs(urlparse(url).query)["_type"][0] for url in calls}, {"json"})

    def test_one_source_failing_keeps_the_other(self) -> None:
        result, _ = self.fetch(TimeoutError(), [gallery("한밭수목원", "대전", "https://t.kr/b.jpg")])
        self.assertEqual([photo["url"] for photo in result], ["https://t.kr/b.jpg"])

    def test_limit_and_empty_inputs(self) -> None:
        many = [{"originimgurl": f"https://t.kr/{index}.jpg"} for index in range(20)]
        self.assertEqual(len(self.fetch(many, [])[0]), MAX_PHOTOS)
        self.assertEqual(PlacePhotoClient("").fetch_photos("126508", "한밭수목원"), [])
        self.assertEqual(PlacePhotoClient("key").fetch_photos("fallback-x", "한밭수목원"), [])


if __name__ == "__main__":
    unittest.main()
