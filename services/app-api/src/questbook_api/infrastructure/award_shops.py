# 대전관광공사와 대전시가 추천하거나 인증받은 가게와 관광지, 그 주소의 좌표를 저장하고 읽는다.
from __future__ import annotations

from typing import Any

from psycopg.types.json import Jsonb

from questbook_api.domain.shop_awards import AwardShop


# 변수 의미: award_shops는 일일 배치가 통째로 바꿔 쓴다. award_geocodes는 같은 주소를 다시 묻지 않기 위한 기록이다.
# shop_statuses는 구청에 신고된 영업 상태다.
AWARD_SHOPS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS award_shops (
  shop_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  place_kind TEXT NOT NULL,
  awards JSONB NOT NULL,
  place_content_id TEXT,
  category_code TEXT NOT NULL DEFAULT 'market'
);
CREATE INDEX IF NOT EXISTS award_shops_place_idx ON award_shops(place_content_id);
CREATE TABLE IF NOT EXISTS award_geocodes (
  address TEXT PRIMARY KEY,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  looked_up_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS shop_statuses (
  content_id TEXT PRIMARY KEY,
  status JSONB NOT NULL
);
"""


def _to_shop(row: dict[str, Any]) -> AwardShop:
    """
    입력: award_shops의 한 행.
    출력: 가게.
    역할: 저장된 값을 도메인 모양으로 되돌린다.
    호출 예시: shop = _to_shop(row)
    """
    return AwardShop(
        row["title"], row["address"], row["latitude"], row["longitude"], row["place_kind"], row["awards"],
        row["place_content_id"], row["category_code"],
    )


class AwardShopsRepositoryMixin:
    """
    입력: 호스트 저장소의 연결과 재진입 잠금.
    출력: 추천·인증 가게를 관리하는 저장소 메서드.
    역할: 요청 경로에서는 배치가 묶어 둔 결과만 조회하게 한다.
    호출 예시: class QuestbookRepository(AwardShopsRepositoryMixin): ...
    """

    def replace_award_shops(self, shops: list[AwardShop]) -> None:
        """
        입력: 묶어 둔 가게 전체.
        출력: 없음.
        역할: 인증에서 빠진 가게가 남지 않도록 한 트랜잭션에서 전체를 교체한다.
        호출 예시: repository.replace_award_shops(shops)
        """
        with self._lock, self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute("DELETE FROM award_shops")
            cursor.executemany(
                """INSERT INTO award_shops(
                     shop_id, title, address, latitude, longitude, place_kind, awards, place_content_id, category_code
                   ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) ON CONFLICT (shop_id) DO NOTHING""",
                [(
                    shop.shop_id, shop.title, shop.address, shop.latitude, shop.longitude, shop.place_kind,
                    Jsonb(shop.awards), shop.place_content_id, shop.category_code,
                ) for shop in shops],
            )

    def list_award_shops(self) -> list[AwardShop]:
        """
        입력: 없음.
        출력: 저장된 가게 전체. 이름 순서다.
        역할: 지도에 더할 가게와, API가 실패했을 때 다시 쓸 지난 결과를 준다.
        호출 예시: shops = repository.list_award_shops()
        """
        with self._lock:
            rows = self._connection.execute("SELECT * FROM award_shops ORDER BY title, shop_id").fetchall()
        return [_to_shop(row) for row in rows]

    def get_place_awards(self, content_ids: list[str]) -> dict[str, dict[str, Any]]:
        """
        입력: 관광공사 contentId 또는 "award-" 식별자 목록.
        출력: 장소별 {추천·인증 종류: 기준일과 컨셉}.
        역할: 추천 응답에 붙일 표시를 한 번의 쿼리로 읽는다.
        호출 예시: awards = repository.get_place_awards(["126508"])
        """
        if not content_ids:
            return {}
        with self._lock:
            rows = self._connection.execute(
                """SELECT shop_id, place_content_id, awards FROM award_shops
                   WHERE place_content_id = ANY(%s) OR shop_id = ANY(%s) ORDER BY shop_id""",
                (content_ids, content_ids),
            ).fetchall()
        found: dict[str, dict[str, Any]] = {}
        for row in rows:
            for key in (row["place_content_id"], row["shop_id"]):
                if key:
                    found[key] = {**row["awards"], **found.get(key, {})}
        return found

    def save_shop_statuses(self, found: dict[str, dict[str, Any] | None]) -> None:
        """
        입력: 장소별 영업 상태. 판단할 근거가 없는 곳은 None.
        출력: 없음.
        역할: 이번에 확인한 곳만 바꾼다. 확인하지 못한 곳은 지난 결과와 확인한 날이 남는다.
        호출 예시: repository.save_shop_statuses({"126508": {"code": "open", "asOf": "2026-12-24"}})
        """
        with self._lock, self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute("DELETE FROM shop_statuses WHERE content_id = ANY(%s)", (list(found),))
            cursor.executemany(
                "INSERT INTO shop_statuses(content_id, status) VALUES (%s, %s)",
                [(content_id, Jsonb(status)) for content_id, status in found.items() if status is not None],
            )

    def get_shop_statuses(self, content_ids: list[str]) -> dict[str, dict[str, Any]]:
        """
        입력: 장소 ID 목록.
        출력: 상태를 아는 장소의 {code, date?, until?, address?, asOf}.
        역할: 추천 응답에 붙일 영업 상태를 한 번의 쿼리로 읽는다.
        호출 예시: statuses = repository.get_shop_statuses(["126508"])
        """
        if not content_ids:
            return {}
        with self._lock:
            rows = self._connection.execute(
                "SELECT content_id, status FROM shop_statuses WHERE content_id = ANY(%s)", (content_ids,),
            ).fetchall()
        return {row["content_id"]: row["status"] for row in rows}

    def get_award_coordinates(self, addresses: list[str], retry_days: int) -> dict[str, tuple[float, float] | None]:
        """
        입력: 정리한 주소 목록, 못 찾은 주소를 다시 묻기까지 기다릴 날수.
        출력: 이미 물어본 주소의 좌표. 못 찾은 주소는 None.
        역할: 좌표를 찾는 호출을 새 주소에만 쓴다.
        호출 예시: known = repository.get_award_coordinates(addresses, 30)
        """
        if not addresses:
            return {}
        with self._lock:
            rows = self._connection.execute(
                """SELECT address, latitude, longitude FROM award_geocodes WHERE address = ANY(%s)
                   AND (latitude IS NOT NULL OR looked_up_at > now() - make_interval(days => %s))""",
                (addresses, retry_days),
            ).fetchall()
        return {
            row["address"]: None if row["latitude"] is None else (row["latitude"], row["longitude"]) for row in rows
        }

    def save_award_coordinates(self, address: str, found: tuple[float, float] | None) -> None:
        """
        입력: 정리한 주소, 찾은 (위도, 경도) 또는 None.
        출력: 없음.
        역할: 도중에 멈춰도 거기까지 찾은 좌표를 남긴다.
        호출 예시: repository.save_award_coordinates("대전광역시 중구 중교로 45-5", (36.32, 127.42))
        """
        latitude, longitude = found or (None, None)
        with self._lock:
            self._connection.execute(
                """INSERT INTO award_geocodes(address, latitude, longitude) VALUES (%s, %s, %s)
                   ON CONFLICT (address) DO UPDATE SET
                     latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, looked_up_at = now()""",
                (address, latitude, longitude),
            )
