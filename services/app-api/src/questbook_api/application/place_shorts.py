# 장소 쇼츠를 저장한 결과에서 먼저 찾고, 없거나 오래됐을 때만 유튜브를 검색한다.
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from threading import Lock
from time import monotonic
from typing import Any

from questbook_api.infrastructure.repository import QuestbookRepository
from questbook_api.integrations.youtube.client import YouTubeSearchError, YouTubeShortsClient


# 변수 의미: 저장한 결과를 새로 검색하기까지의 기간이다. 하루 100곳씩 검색해도 1,400곳을 돌릴 수 있다.
REFRESH_AFTER = timedelta(days=14)
# 변수 의미: 하루 한도를 넘었거나 장애가 났을 때 검색을 쉬는 시간(초)이다.
FAILURE_PAUSE_SECONDS = 1800


class PlaceShortsService:
    """
    입력: 저장소와 유튜브 쇼츠 클라이언트.
    출력: 장소별 쇼츠 응답.
    역할: 키가 없거나 한도를 넘어도 화면이 같은 모양으로 다루게 한다.
    호출 예시: service = PlaceShortsService(repository, YouTubeShortsClient(settings.youtube_api_key))
    """

    def __init__(self, repository: QuestbookRepository, client: YouTubeShortsClient) -> None:
        """
        입력: 저장소와 유튜브 쇼츠 클라이언트.
        출력: 없음.
        역할: 검색을 한 번에 하나씩만 하도록 잠금을 준비한다.
        호출 예시: service = PlaceShortsService(repository, client)
        """
        self.repository = repository
        self.client = client
        # 변수 의미: 이 monotonic 시각까지는 유튜브를 부르지 않는다.
        self._paused_until = 0.0
        # 변수 의미: 같은 장소를 동시에 연 두 사람이 검색을 두 번 쓰지 않게 하는 잠금이다.
        self._search_lock = Lock()

    def fetch_shorts(self, content_id: str) -> dict[str, Any]:
        """
        입력: 장소 contentId.
        출력: available과 items(videoId, title, channelTitle, thumbnailUrl, seconds).
        역할: 새 결과를 못 받으면 보관 기간 안의 지난 결과라도 보여 준다.
        호출 예시: payload = service.fetch_shorts("126508")
        """
        if not self.client.api_key:
            return self._response([])
        stored = self.repository.get_place_shorts(content_id)
        if self._is_fresh(stored):
            return self._response(stored[0])
        name = self.repository.get_catalog_place_title(content_id)
        if not name:
            return self._response([])
        with self._search_lock:
            # 기다리는 동안 다른 요청이 같은 장소를 검색해 두었을 수 있다.
            stored = self.repository.get_place_shorts(content_id)
            if not self._is_fresh(stored) and monotonic() >= self._paused_until:
                try:
                    shorts = self.client.search(name)
                except YouTubeSearchError:
                    self._paused_until = monotonic() + FAILURE_PAUSE_SECONDS
                else:
                    self.repository.save_place_shorts(content_id, shorts)
                    return self._response(shorts)
        return self._response(stored[0] if stored else [])

    def _is_fresh(self, stored: tuple[list[dict[str, Any]], datetime] | None) -> bool:
        """
        입력: 저장소에서 읽은 결과.
        출력: 다시 검색하지 않아도 되는지 여부.
        역할: 저장한 결과의 나이를 한 기준으로 판단한다.
        호출 예시: self._is_fresh(repository.get_place_shorts("126508"))
        """
        return stored is not None and stored[1] > datetime.now(timezone.utc) - REFRESH_AFTER

    def _response(self, items: list[dict[str, Any]]) -> dict[str, Any]:
        """
        입력: 쇼츠 목록.
        출력: 화면용 응답.
        역할: 영상이 없을 때도 같은 모양을 쓴다.
        호출 예시: return self._response([])
        """
        return {"available": bool(items), "items": items}
