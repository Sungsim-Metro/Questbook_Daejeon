# YouTube Data API로 장소를 찍은 쇼츠(세로로 긴 3분 이하 영상)를 찾는다.
# 네이버 클립은 공식 검색 API가 없어 수집하지 않고, 화면에서 네이버 검색 링크로 연결한다.
from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request

from questbook_api.integrations.naver_search.client import is_about_place
from questbook_api.integrations.tourapi.client import normalize_image_url, read_payload_with_deadline


# 변수 의미: YouTube Data API 기본 URL이다.
YOUTUBE_API_BASE_URL = "https://www.googleapis.com/youtube/v3"
YOUTUBE_TIMEOUT_SECONDS = 5.0
# 변수 의미: 몇 개를 받아도 검색 1회로 세므로 걸러 낼 여유를 두고 가장 많이 받는다.
SEARCH_FETCH_COUNT = 50
# 변수 의미: 화면에 보여 줄 영상 수와 쇼츠로 볼 최대 길이(초)다.
SHORTS_COUNT = 6
MAX_SHORTS_SECONDS = 180
# 변수 의미: 이 높이에 맞춘 재생기 폭을 받아 세로 영상인지 가린다.
PLAYER_HEIGHT = 720


class YouTubeSearchError(RuntimeError):
    """
    입력: 없음.
    출력: 영상 검색 실패 예외.
    역할: 결과가 없는 것과 하루 한도 초과·장애를 구분하게 한다.
    호출 예시: raise YouTubeSearchError
    """


def parse_duration_seconds(duration: Any) -> int:
    """
    입력: ISO 8601 길이 문자열.
    출력: 초. 하루 이상이거나 읽을 수 없으면 0.
    역할: 3분을 넘는 영상과 생방송을 걸러 낼 수 있게 한다.
    호출 예시: parse_duration_seconds("PT1M5S") == 65
    """
    match = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", str(duration or ""))
    if match is None:
        return 0
    hours, minutes, seconds = (int(part or 0) for part in match.groups())
    return hours * 3600 + minutes * 60 + seconds


class YouTubeShortsClient:
    """
    입력: YouTube Data API 키.
    출력: 장소별 쇼츠 검색 클라이언트.
    역할: 앱 안에서 재생할 수 있는 영상의 ID와 표시 정보만 돌려준다. 영상 파일은 받지 않는다.
    호출 예시: client = YouTubeShortsClient(settings.youtube_api_key)
    """

    def __init__(self, api_key: str) -> None:
        """
        입력: YouTube Data API 키.
        출력: 없음.
        역할: 인증 값을 보관한다.
        호출 예시: client = YouTubeShortsClient("")
        """
        self.api_key = api_key

    def search(self, place_name: str) -> list[dict[str, Any]]:
        """
        입력: 국문 장소명.
        출력: videoId, title, channelTitle, thumbnailUrl, seconds를 담은 목록. 맞는 영상이 없으면 빈 목록.
        역할: 검색 1회와 상세 조회 1회로 그 장소의 쇼츠만 고른다.
        호출 예시: shorts = client.search("성심당 본점")
        """
        query = place_name if place_name.startswith("대전") else f"대전 {place_name}"
        found = self._request("search", {
            "part": "id", "type": "video", "q": f"{query} 쇼츠", "videoDuration": "short", "videoEmbeddable": "true",
            "safeSearch": "strict", "regionCode": "KR", "relevanceLanguage": "ko", "maxResults": SEARCH_FETCH_COUNT,
        })
        video_ids = [video_id for item in found if (video_id := str((item.get("id") or {}).get("videoId") or ""))]
        if not video_ids:
            return []
        videos = {str(video.get("id")): video for video in self._request("videos", {
            "part": "snippet,contentDetails,status,player", "id": ",".join(video_ids), "maxHeight": PLAYER_HEIGHT,
        })}
        # 상세 조회 결과의 순서는 정해져 있지 않으므로 검색의 관련도 순서를 따른다.
        shorts = (self._normalize_video(place_name, videos[video_id]) for video_id in video_ids if video_id in videos)
        return [short for short in shorts if short is not None][:SHORTS_COUNT]

    def _normalize_video(self, place_name: str, video: dict[str, Any]) -> dict[str, Any] | None:
        """
        입력: 국문 장소명과 영상 상세 하나.
        출력: 화면용 항목. 다른 장소의 영상이거나 쇼츠가 아니거나 앱에서 재생할 수 없으면 None.
        역할: 검색 API에 쇼츠 조건이 없어 세로 화면과 길이로 가린다.
        호출 예시: short = self._normalize_video("성심당 본점", video)
        """
        snippet = video.get("snippet") or {}
        details = video.get("contentDetails") or {}
        player = video.get("player") or {}
        title = str(snippet.get("title") or "").strip()
        seconds = parse_duration_seconds(details.get("duration"))
        is_vertical = 0 < int(player.get("embedWidth") or 0) < int(player.get("embedHeight") or 0)
        region = details.get("regionRestriction") or {}
        is_blocked = "KR" in region.get("blocked", []) or "KR" not in region.get("allowed", ["KR"])
        thumbnail_url = normalize_image_url(((snippet.get("thumbnails") or {}).get("high") or {}).get("url"))
        if (
            not title or not thumbnail_url or not is_vertical or is_blocked or not 0 < seconds <= MAX_SHORTS_SECONDS
            or not (video.get("status") or {}).get("embeddable")
            or not is_about_place(place_name, title, str(snippet.get("description") or ""))
        ):
            return None
        return {
            "videoId": str(video["id"]), "title": title, "channelTitle": str(snippet.get("channelTitle") or ""),
            "thumbnailUrl": thumbnail_url, "seconds": seconds,
        }

    def _request(self, operation: str, params: dict[str, Any]) -> list[dict[str, Any]]:
        """
        입력: 오퍼레이션 이름과 파라미터.
        출력: 응답의 items 목록.
        역할: 키를 주소가 아닌 헤더로 보내 로그에 남지 않게 하고, 실패를 한 가지 예외로 모은다.
        호출 예시: items = self._request("search", {"q": "대전 성심당"})
        """
        request = Request(
            f"{YOUTUBE_API_BASE_URL}/{operation}?{urlencode(params)}", headers={"X-Goog-Api-Key": self.api_key},
        )
        try:
            payload = read_payload_with_deadline(request, YOUTUBE_TIMEOUT_SECONDS)
        except (OSError, ValueError) as error:
            raise YouTubeSearchError from error
        items = payload.get("items") if isinstance(payload, dict) else None
        return [item for item in items or [] if isinstance(item, dict)]
