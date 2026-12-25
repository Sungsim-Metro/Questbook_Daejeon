# Questbook baseline PostgreSQL 저장소와 트랜잭션을 담당한다.
from __future__ import annotations

from datetime import datetime, timezone
from threading import RLock
from typing import Any
from uuid import uuid4

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from questbook_api.domain.models import TourPlaceCandidate
from questbook_api.domain.ggumdori_rewards import (
    ACTIVE_VARIANT_IDS, FREE_VARIANT_IDS, GGUMDORI_SEEDS, REQUIRED_COUNTS, THEME_CODES, THEMES, UNLOCK_KEYS, badge_artwork, completion_theme,
)
from questbook_api.domain.quest_characters import completion_keys
from questbook_api.infrastructure.game_wins import GAME_WINS_SCHEMA_SQL, GameWinsRepositoryMixin
from questbook_api.infrastructure.password_accounts import PASSWORD_ACCOUNTS_SCHEMA_SQL, PasswordAccountsRepositoryMixin
from questbook_api.infrastructure.quest_stamps import QUEST_STAMPS_SCHEMA_SQL, QuestStampsRepositoryMixin
from questbook_api.infrastructure.quest_catalog import CATALOG_SCHEMA_SQL, QuestCatalogRepositoryMixin
from questbook_api.infrastructure.award_shops import AWARD_SHOPS_SCHEMA_SQL, AwardShopsRepositoryMixin
from questbook_api.infrastructure.onnuri_places import ONNURI_SCHEMA_SQL, OnnuriPlacesRepositoryMixin
from questbook_api.infrastructure.ontong_places import ONTONG_SCHEMA_SQL, OntongPlacesRepositoryMixin
from questbook_api.infrastructure.place_shorts import PLACE_SHORTS_SCHEMA_SQL, PlaceShortsRepositoryMixin
from questbook_api.infrastructure.quest_snapshots import (
    QUEST_SNAPSHOT_EXPRESSION,
    SNAPSHOT_SCHEMA_SQL,
    place_snapshot,
)


def now_iso() -> str:
    """
    입력: 없음.
    출력: UTC ISO-8601 시각 문자열.
    역할: DB 저장 시각 형식을 통일한다.
    호출 예시: created_at = now_iso()
    """
    return datetime.now(timezone.utc).isoformat()


def make_id(prefix: str) -> str:
    """
    입력: 식별자 접두사.
    출력: 접두사가 붙은 고유 식별자.
    역할: 외부 의존성 없이 baseline 엔티티 ID를 만든다.
    호출 예시: quest_id = make_id("rq")
    """
    return f"{prefix}_{uuid4().hex[:16]}"


def iso_dict_row(cursor: psycopg.Cursor[Any]) -> Any:
    """
    입력: psycopg 커서.
    출력: row를 dict로 만들며 datetime을 ISO-8601 문자열로 바꾸는 변환 함수.
    역할: 저장소 밖으로는 기존 계약대로 문자열 시각만 내보낸다.
    호출 예시: connection = psycopg.connect(url, row_factory=iso_dict_row)
    """
    # 변수 의미: 기본 dict 변환 함수다.
    base_factory = dict_row(cursor)

    def convert(record: Any) -> dict[str, Any]:
        """
        입력: psycopg row record.
        출력: datetime 값이 문자열로 정규화된 dict row.
        역할: TIMESTAMPTZ 컬럼을 API 직렬화 가능한 값으로 바꾼다.
        호출 예시: row = convert(record)
        """
        # 변수 의미: dict로 변환된 row다.
        row = base_factory(record)
        return {
            key: value.isoformat() if isinstance(value, datetime) else value
            for key, value in row.items()
        }

    return convert


# 변수 의미: baseline PostgreSQL 스키마 생성 SQL이다.
SCHEMA_SQL = """
-- Questbook baseline PostgreSQL 스키마를 정의한다.

CREATE TABLE IF NOT EXISTS categories (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  last_active_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  categories_json JSONB NOT NULL,
  distance_range_meters INTEGER NOT NULL,
  pace TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  categories_set_at TIMESTAMPTZ,
  traveler_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE preferences
  ADD COLUMN IF NOT EXISTS categories_set_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS traveler_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS level_progress (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_level INTEGER NOT NULL,
  current_xp INTEGER NOT NULL,
  total_xp INTEGER NOT NULL,
  next_level_required_xp INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_user_id TEXT NOT NULL,
  email TEXT,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  last_login_at TIMESTAMPTZ NOT NULL,
  UNIQUE(provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS user_consents (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  age_confirmed BOOLEAN NOT NULL,
  privacy_consent BOOLEAN NOT NULL,
  location_consent BOOLEAN NOT NULL,
  consent_version TEXT NOT NULL,
  consented_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS badge_definitions (
  id TEXT PRIMARY KEY,
  category_code TEXT NOT NULL REFERENCES categories(code),
  name TEXT NOT NULL,
  tier INTEGER NOT NULL,
  required_xp INTEGER NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  UNIQUE(category_code, tier)
);

CREATE TABLE IF NOT EXISTS user_badges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_definition_id TEXT NOT NULL REFERENCES badge_definitions(id),
  progress_xp INTEGER NOT NULL,
  earned_at TIMESTAMPTZ,
  UNIQUE(user_id, badge_definition_id)
);

CREATE TABLE IF NOT EXISTS reusable_quests (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  type TEXT NOT NULL,
  category_code TEXT NOT NULL REFERENCES categories(code),
  reward_xp INTEGER NOT NULL,
  verification_type TEXT NOT NULL,
  place_content_id TEXT NOT NULL,
  place_name TEXT NOT NULL,
  source TEXT NOT NULL,
  review_status TEXT NOT NULL,
  created_for_user_id TEXT NOT NULL REFERENCES users(id),
  is_reusable BOOLEAN NOT NULL,
  reuse_count INTEGER NOT NULL,
  completion_count INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE(place_content_id, category_code, type)
);

CREATE TABLE IF NOT EXISTS user_quest_instances (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reusable_quest_id TEXT NOT NULL REFERENCES reusable_quests(id),
  status TEXT NOT NULL,
  recommended_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_user_quest_instances_user_status
  ON user_quest_instances(user_id, status);

CREATE TABLE IF NOT EXISTS quest_completions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_quest_instance_id TEXT NOT NULL REFERENCES user_quest_instances(id),
  reusable_quest_id TEXT NOT NULL REFERENCES reusable_quests(id),
  completed_at TIMESTAMPTZ NOT NULL,
  earned_xp INTEGER NOT NULL,
  verification_result_json JSONB NOT NULL,
  photo_ref TEXT,
  note_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_quest_completions_user
  ON quest_completions(user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_quest_completions_instance
  ON quest_completions(user_quest_instance_id);

CREATE TABLE IF NOT EXISTS adventure_notes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reusable_quest_id TEXT NOT NULL REFERENCES reusable_quests(id),
  quest_completion_id TEXT NOT NULL REFERENCES quest_completions(id),
  place_name TEXT NOT NULL,
  summary TEXT NOT NULL,
  badges_json JSONB NOT NULL,
  distance_km DOUBLE PRECISION NOT NULL,
  share_image_url TEXT,
  entry_type TEXT NOT NULL DEFAULT 'diary' CHECK (entry_type IN ('diary', 'review')),
  entry_title TEXT NOT NULL DEFAULT '',
  entry_body TEXT NOT NULL DEFAULT '',
  entry_rating SMALLINT CHECK (entry_rating IS NULL OR entry_rating BETWEEN 1 AND 5),
  entry_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE adventure_notes
  ADD COLUMN IF NOT EXISTS entry_type TEXT NOT NULL DEFAULT 'diary'
  CHECK (entry_type IN ('diary', 'review'));
ALTER TABLE adventure_notes
  ADD COLUMN IF NOT EXISTS entry_title TEXT NOT NULL DEFAULT '';
ALTER TABLE adventure_notes
  ADD COLUMN IF NOT EXISTS entry_body TEXT NOT NULL DEFAULT '';
ALTER TABLE adventure_notes
  ADD COLUMN IF NOT EXISTS entry_rating SMALLINT
  CHECK (entry_rating IS NULL OR entry_rating BETWEEN 1 AND 5);
ALTER TABLE adventure_notes
  ADD COLUMN IF NOT EXISTS entry_updated_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'adventure_notes_entry_type_check'
      AND conrelid = 'adventure_notes'::regclass
  ) THEN
    ALTER TABLE adventure_notes
      ADD CONSTRAINT adventure_notes_entry_type_check
      CHECK (entry_type IN ('diary', 'review')) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'adventure_notes_entry_rating_check'
      AND conrelid = 'adventure_notes'::regclass
  ) THEN
    ALTER TABLE adventure_notes
      ADD CONSTRAINT adventure_notes_entry_rating_check
      CHECK (entry_rating IS NULL OR entry_rating BETWEEN 1 AND 5) NOT VALID;
  END IF;
END
$$;

ALTER TABLE adventure_notes
  VALIDATE CONSTRAINT adventure_notes_entry_type_check;
ALTER TABLE adventure_notes
  VALIDATE CONSTRAINT adventure_notes_entry_rating_check;

CREATE INDEX IF NOT EXISTS idx_adventure_notes_user_created
  ON adventure_notes(user_id, created_at);

CREATE TABLE IF NOT EXISTS ggumdori_variants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  theme_category TEXT NOT NULL REFERENCES categories(code),
  tier INTEGER NOT NULL,
  unlock_condition TEXT NOT NULL,
  image_ref TEXT NOT NULL,
  description TEXT NOT NULL,
  rarity TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  UNIQUE(theme_category, tier)
);

CREATE TABLE IF NOT EXISTS user_ggumdori (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL REFERENCES ggumdori_variants(id),
  unlocked_at TIMESTAMPTZ NOT NULL,
  UNIQUE(user_id, variant_id)
);

CREATE TABLE IF NOT EXISTS ggumdori_selection (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  selected_variant_id TEXT NOT NULL REFERENCES ggumdori_variants(id),
  updated_at TIMESTAMPTZ NOT NULL
);
"""


# 변수 의미: baseline 기준 카테고리 seed 데이터다.
CATEGORY_SEEDS = [
    ("default", "기본", "대전 탐험을 시작하는 기본 관광 성향", 0),
    # 캐릭터 분류로만 쓰며 관광 성향이나 퀘스트 분류로는 고를 수 없다.
    ("family", "꿈씨패밀리", "처음부터 고를 수 있는 꿈씨패밀리 캐릭터", 5),
    ("game", "게임", "미니 게임 뱃지를 모으면 만나는 캐릭터", 6),
    ("outfit", "꿈씨패밀리 옷차림", "테마 퀘스트를 더 하면 만나는 옷 입은 꿈씨패밀리", 7),
    ("special", "특별 꿈돌이", "구·계절·시간처럼 테마와 다른 기준으로 만나는 캐릭터", 8),
    ("nature", "자연 관찰", "도심 녹지와 공원을 탐험하는 관광 성향", 10),
    ("science", "과학 문화", "전시와 과학 체험을 선호하는 관광 성향", 20),
    ("downtown", "원도심 걷기", "대전 원도심 골목과 거리를 걷는 관광 성향", 30),
    ("market", "지역 상권", "로컬 상권과 먹거리를 방문하는 관광 성향", 40),
    ("mobility", "이동형", "타슈와 대중교통을 활용해 이동하는 관광 성향", 50),
    ("nightview", "야경 기록", "전망과 야간 관광지를 기록하는 관광 성향", 60),
    ("hotspring", "온천", "유성온천과 휴식형 장소를 탐험하는 관광 성향", 70),
]


# 변수 의미: baseline 뱃지 정의 seed 데이터다.
BADGE_SEEDS = [
    ("badge_nature_1", "nature", "초록 탐험가", 1, 50, "🌳", "#0a8f48", 10),
    ("badge_nature_2", "nature", "숲 탐험 꿈나무", 2, 140, "🌲", "#08783c", 11),
    ("badge_science_1", "science", "과학 탐험가", 1, 80, "🧪", "#3d7ad6", 20),
    ("badge_science_2", "science", "실험실 탐험가", 2, 170, "🔬", "#275cb5", 21),
    ("badge_downtown_1", "downtown", "대전 워커", 1, 40, "🗼", "#d39172", 30),
    ("badge_downtown_2", "downtown", "원도심 산책가", 2, 130, "🏙️", "#b96f4e", 31),
    ("badge_market_1", "market", "빵지순례자", 1, 60, "🥐", "#c9943f", 40),
    ("badge_market_2", "market", "상권 탐험가", 2, 150, "🛍️", "#a87624", 41),
    ("badge_mobility_1", "mobility", "타슈 라이더", 1, 70, "🚲", "#4b9fb8", 50),
    ("badge_mobility_2", "mobility", "도시 연결자", 2, 160, "🚌", "#287f98", 51),
    ("badge_nightview_1", "nightview", "전망 수집가", 1, 70, "🌙", "#796cb1", 60),
    ("badge_nightview_2", "nightview", "야경 기록가", 2, 160, "🌃", "#5c5298", 61),
]


# 변수 의미: fallback 장소(integrations/tourapi/client.py FALLBACK_PLACES)의 영문 이름이다.
# fallback 장소는 일일 카탈로그 배치(catalog_sync.sync_place_name_translations) 대상이
# 아니라서(TourAPI 실 결과가 아님) 배치로는 채워지지 않는다. 6개뿐인 고정 장소라 사람이
# 직접 번역해 여기 시드로 넣어 두면 기계번역 호출 없이 영문 모드에서 바로 쓸 수 있다.
FALLBACK_PLACE_NAME_TRANSLATION_SEEDS = [
    ("fallback-hanbat-arboretum", "한밭수목원", "Hanbat Arboretum", "fallback"),
    ("fallback-science-museum", "국립중앙과학관", "National Science Museum", "fallback"),
    ("fallback-eunhaeng-dong", "은행동 스카이로드", "Eunhaeng-dong Sky Road", "fallback"),
    ("fallback-sungsimdang", "성심당 본점", "Sungsimdang Main Store", "fallback"),
    ("fallback-tashu-station", "타슈 중앙로 거점", "Tashu Jungangno Station", "fallback"),
    ("fallback-bomunsan-observatory", "보문산 전망대", "Bomunsan Observatory", "fallback"),
]

# 변수 의미: 위와 같은 이유로 직접 옮긴 fallback 장소의 일문·중문 간체 이름이다.
FALLBACK_PLACE_NAME_LOCALIZATION_SEEDS = [
    ("fallback-hanbat-arboretum", "jpn", "한밭수목원", "ハンバッ樹木園", "fallback"),
    ("fallback-hanbat-arboretum", "chs", "한밭수목원", "韩巴树木园", "fallback"),
    ("fallback-science-museum", "jpn", "국립중앙과학관", "国立中央科学館", "fallback"),
    ("fallback-science-museum", "chs", "국립중앙과학관", "国立中央科学馆", "fallback"),
    ("fallback-eunhaeng-dong", "jpn", "은행동 스카이로드", "銀杏洞スカイロード", "fallback"),
    ("fallback-eunhaeng-dong", "chs", "은행동 스카이로드", "银杏洞天空之路", "fallback"),
    ("fallback-sungsimdang", "jpn", "성심당 본점", "聖心堂 本店", "fallback"),
    ("fallback-sungsimdang", "chs", "성심당 본점", "圣心堂 总店", "fallback"),
    ("fallback-tashu-station", "jpn", "타슈 중앙로 거점", "タシュ中央路ステーション", "fallback"),
    ("fallback-tashu-station", "chs", "타슈 중앙로 거점", "Tashu中央路站", "fallback"),
    ("fallback-bomunsan-observatory", "jpn", "보문산 전망대", "宝文山展望台", "fallback"),
    ("fallback-bomunsan-observatory", "chs", "보문산 전망대", "宝文山观景台", "fallback"),
]


class QuestbookRepository(
    QuestCatalogRepositoryMixin, OntongPlacesRepositoryMixin, OnnuriPlacesRepositoryMixin, AwardShopsRepositoryMixin, PlaceShortsRepositoryMixin,
    GameWinsRepositoryMixin,
    QuestStampsRepositoryMixin,
    PasswordAccountsRepositoryMixin,
):
    """
    입력: PostgreSQL 데이터베이스 접속 URL.
    출력: baseline 관계형 저장소 객체.
    역할: 사용자, 퀘스트, 뱃지, 수첩, 꿈돌이 상태를 하나의 DB에서 관리한다.
    호출 예시: repository = QuestbookRepository("postgresql://questbook:password@127.0.0.1:5432/questbook")
    """

    def __init__(self, database_url: str, auto_reconnect: bool = False) -> None:
        """
        입력: PostgreSQL 접속 URL과 끊긴 연결을 다시 맺을지 여부.
        출력: 없음.
        역할: 단일 연결과 동시성 잠금을 준비한다. 계속 떠 있는 API 서버는 auto_reconnect를 켜고,
              카탈로그 수집은 끊기면 프로세스를 끝내 재시작하므로 끈 채로 쓴다.
        호출 예시: repository = QuestbookRepository(settings.database_url)
        """
        # 변수 의미: PostgreSQL 접속 URL이다.
        self.database_url = database_url
        # 변수 의미: DB 접근 동시성을 보호하는 잠금이다.
        self._lock = RLock()
        self._auto_reconnect = auto_reconnect
        # 변수 의미: PostgreSQL 연결 객체다. 사용할 때는 아래 _connection으로 읽는다.
        self._open_connection = self._connect()

    def _connect(self) -> psycopg.Connection:
        """
        입력: 없음.
        출력: 새 PostgreSQL 연결.
        역할: 처음 연결과 다시 연결에 같은 설정을 쓴다.
        호출 예시: connection = self._connect()
        """
        return psycopg.connect(self.database_url, row_factory=iso_dict_row, autocommit=True)

    @property
    def _connection(self) -> psycopg.Connection:
        """
        입력: 없음.
        출력: 사용할 PostgreSQL 연결.
        역할: DB가 재시작돼 연결이 끊겼으면 다음 사용 때 새로 맺어, 앱을 재시작하지 않아도 복구되게 한다.
        호출 예시: self._connection.execute("SELECT 1")
        """
        if self._auto_reconnect and self._open_connection.closed:
            with self._lock:
                if self._open_connection.closed:
                    self._open_connection = self._connect()
        return self._open_connection

    def initialize(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 스키마를 만들고 기준 데이터를 seed한다.
        호출 예시: repository.initialize()
        """
        with self._lock, self._connection.transaction():
            self._connection.execute(SCHEMA_SQL)
            self._connection.execute(SNAPSHOT_SCHEMA_SQL)
            self._connection.execute(CATALOG_SCHEMA_SQL)
            self._connection.execute(ONTONG_SCHEMA_SQL)
            self._connection.execute(ONNURI_SCHEMA_SQL)
            self._connection.execute(AWARD_SHOPS_SCHEMA_SQL)
            self._connection.execute(PLACE_SHORTS_SCHEMA_SQL)
            self._connection.execute(GAME_WINS_SCHEMA_SQL)
            self._connection.execute(QUEST_STAMPS_SCHEMA_SQL)
            self._connection.execute(PASSWORD_ACCOUNTS_SCHEMA_SQL)
            self._seed_reference_data()

    def close(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: PostgreSQL 연결을 닫는다.
        호출 예시: repository.close()
        """
        with self._lock:
            self._auto_reconnect = False
            self._open_connection.close()

    def is_healthy(self) -> bool:
        """
        입력: 없음.
        출력: DB 조회 가능 여부.
        역할: 헬스체크에서 관계형 저장소 상태를 확인한다.
        호출 예시: ok = repository.is_healthy()
        """
        with self._lock:
            try:
                # 변수 의미: PostgreSQL 단순 조회 결과다.
                result = self._connection.execute("SELECT 1 AS ok").fetchone()
            except psycopg.Error:
                return False
            return bool(result and result["ok"] == 1)

    def _seed_reference_data(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 카테고리, 뱃지, 꿈돌이 기준 데이터를 삽입한다.
        호출 예시: self._seed_reference_data()
        """
        # 변수 의미: seed 삽입에 사용하는 커서다.
        with self._connection.cursor() as cursor:
            cursor.executemany(
                "INSERT INTO categories(code, name, description, sort_order) VALUES (%s, %s, %s, %s) ON CONFLICT (code) DO NOTHING",
                CATEGORY_SEEDS + [
                    (code, label, f"{label} 퀘스트 누적 완료 보상", 100 + index)
                    for index, (code, _, label, _) in enumerate(THEMES)
                ],
            )
            cursor.executemany(
                """
                INSERT INTO badge_definitions(
                  id, category_code, name, tier, required_xp, icon, color, sort_order
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO NOTHING
                """,
                BADGE_SEEDS,
            )
            cursor.executemany(
                """
                INSERT INTO ggumdori_variants(
                  id, name, theme_category, tier, unlock_condition, image_ref, description, rarity, sort_order
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET
                  name = EXCLUDED.name,
                  unlock_condition = EXCLUDED.unlock_condition,
                  image_ref = EXCLUDED.image_ref,
                  description = EXCLUDED.description,
                  rarity = EXCLUDED.rarity,
                  sort_order = EXCLUDED.sort_order
                """,
                GGUMDORI_SEEDS,
            )
            cursor.executemany(
                """
                INSERT INTO place_name_translations(content_id, name_kor, name_eng, source, translated_at)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (content_id) DO NOTHING
                """,
                [(*row, datetime.now(timezone.utc)) for row in FALLBACK_PLACE_NAME_TRANSLATION_SEEDS],
            )
            cursor.executemany(
                """
                INSERT INTO place_name_localizations(content_id, language, name_kor, name_local, source, translated_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                ON CONFLICT (content_id, language) DO NOTHING
                """,
                [(*row, datetime.now(timezone.utc)) for row in FALLBACK_PLACE_NAME_LOCALIZATION_SEEDS],
            )

    def ensure_user(self, user_id: str = "demo-user") -> dict[str, Any]:
        """
        입력: 사용자 ID.
        출력: 사용자 공개 정보 딕셔너리.
        역할: baseline에서 소셜 로그인 전 기본 사용자를 준비한다.
        호출 예시: user = repository.ensure_user(\"demo-user\")
        """
        with self._lock, self._connection.transaction():
            # 변수 의미: 현재 시각 문자열이다.
            current_time = now_iso()
            self._connection.execute(
                """
                INSERT INTO users(id, nickname, avatar, created_at, last_active_at)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (id) DO NOTHING
                """,
                (user_id, "꼬마 탐험가", "✦", current_time, current_time),
            )
            self._connection.execute(
                """
                INSERT INTO preferences(user_id, categories_json, distance_range_meters, pace, updated_at)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (user_id) DO NOTHING
                """,
                (user_id, Jsonb([]), 5000, "보통", current_time),
            )
            self._connection.execute(
                """
                INSERT INTO level_progress(user_id, current_level, current_xp, total_xp, next_level_required_xp)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (user_id) DO NOTHING
                """,
                (user_id, 1, 0, 0, 100),
            )
            self._ensure_default_ggumdori(user_id, current_time)
            self._connection.execute("UPDATE users SET last_active_at = %s WHERE id = %s", (current_time, user_id))
            return self.get_user(user_id)

    def _ensure_default_ggumdori(self, user_id: str, unlocked_at: str) -> None:
        """
        입력: 사용자 ID와 기본 해금 시각.
        출력: 없음.
        역할: 기본 꿈돌이를 사용자에게 지급하고 선택값이 없을 때 기본 선택으로 지정한다.
        호출 예시: self._ensure_default_ggumdori("demo-user", now_iso())
        """
        # 변수 의미: 기본 지급 꿈돌이 variant ID다.
        default_variant_id = "ggumdori_default_1"
        # 변수 의미: 사용자 기본 꿈돌이 해금 row ID다.
        user_ggumdori_id = make_id("ug")

        self._connection.execute(
            """
            INSERT INTO user_ggumdori(id, user_id, variant_id, unlocked_at)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (user_id, variant_id) DO NOTHING
            """,
            (user_ggumdori_id, user_id, default_variant_id, unlocked_at),
        )
        self._connection.execute(
            """
            INSERT INTO ggumdori_selection(user_id, selected_variant_id, updated_at)
            VALUES (%s, %s, %s)
            ON CONFLICT (user_id) DO NOTHING
            """,
            (user_id, default_variant_id, unlocked_at),
        )

    def link_user_account(
        self,
        user_id: str,
        provider: str,
        provider_user_id: str,
        display_name: str | None,
        email: str | None,
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, provider, provider 사용자 ID, 표시 이름, 이메일.
        출력: 연결된 사용자 계정 딕셔너리.
        역할: OAuth/OIDC 실연동 전에도 provider 기반 사용자 식별 구조를 유지한다.
        호출 예시: account = repository.link_user_account(\"demo-user\", \"demo-social\", \"demo-user\", \"꼬마 탐험가\", None)
        """
        with self._lock, self._connection.transaction():
            # 변수 의미: 현재 시각 문자열이다.
            current_time = now_iso()
            # 변수 의미: 삽입 또는 갱신된 provider 계정 row다.
            row = self._connection.execute(
                """
                INSERT INTO user_accounts(
                  id, user_id, provider, provider_user_id, email, display_name, created_at, last_login_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (provider, provider_user_id) DO UPDATE SET
                  email = EXCLUDED.email,
                  display_name = EXCLUDED.display_name,
                  last_login_at = EXCLUDED.last_login_at
                RETURNING *
                """,
                (
                    make_id("acct"),
                    user_id,
                    provider,
                    provider_user_id,
                    email,
                    display_name,
                    current_time,
                    current_time,
                ),
            ).fetchone()
            return dict(row)

    def _delete_user_if_unlinked(self, user_id: str) -> None:
        """
        입력: 사용자 ID.
        출력: 없음.
        역할: OAuth identity 동시 생성 경쟁에서 계정에 연결되지 않은 신규 사용자를 정리한다.
        호출 예시: self._delete_user_if_unlinked("usr_x")
        """
        with self._lock, self._connection.transaction():
            # 변수 의미: 사용자 ID를 참조하는 provider 계정 row다.
            linked_row = self._connection.execute(
                "SELECT 1 FROM user_accounts WHERE user_id = %s LIMIT 1",
                (user_id,),
            ).fetchone()
            if linked_row is None:
                self._connection.execute("DELETE FROM users WHERE id = %s", (user_id,))

    def find_user_id_by_identity(self, provider: str, provider_user_id: str) -> str | None:
        """
        입력: provider 이름과 provider 사용자 ID.
        출력: 연결된 baseline 사용자 ID 또는 None.
        역할: OAuth 재로그인 시 기존 사용자를 식별한다.
        호출 예시: user_id = repository.find_user_id_by_identity("naver", "naver-1")
        """
        with self._lock:
            # 변수 의미: provider 신원에 연결된 계정 row다.
            row = self._connection.execute(
                "SELECT user_id FROM user_accounts WHERE provider = %s AND provider_user_id = %s",
                (provider, provider_user_id),
            ).fetchone()
            return row["user_id"] if row else None

    def find_or_create_identity(
        self,
        provider: str,
        provider_user_id: str,
        display_name: str | None,
        email: str | None,
    ) -> str:
        """
        입력: provider, provider 사용자 ID, 표시 이름, 이메일.
        출력: 기존 또는 새로 만든 baseline 사용자 ID.
        역할: OAuth 신원으로 사용자를 찾거나 없으면 생성한다.
        호출 예시: user_id = repository.find_or_create_identity("naver", "naver-1", "탐험가", "a@b.com")
        """
        with self._lock:
            # 변수 의미: 기존에 연결된 사용자 ID다.
            existing_user_id = self.find_user_id_by_identity(provider, provider_user_id)
            # 변수 의미: 사용할 baseline 사용자 ID다.
            user_id = existing_user_id or make_id("usr")
            self.ensure_user(user_id)
            # 변수 의미: 연결 또는 재사용된 provider 계정 row다.
            account = self.link_user_account(
                user_id=user_id,
                provider=provider,
                provider_user_id=provider_user_id,
                display_name=display_name,
                email=email,
            )
            # 변수 의미: 최종적으로 provider 신원에 연결된 baseline 사용자 ID다.
            linked_user_id = str(account["user_id"])
            if linked_user_id != user_id:
                self._delete_user_if_unlinked(user_id)
            return linked_user_id

    def unlink_identity(self, user_id: str, provider: str, provider_user_id: str) -> None:
        """
        입력: 사용자 ID, provider, provider 사용자 ID.
        출력: 없음.
        역할: 이 신원으로 다시 들어올 수 없게 연결만 끊는다. 다른 기기로 옮겨 둔 연결과 기록은 그대로 둔다.
        호출 예시: repository.unlink_identity("usr_x", "demo-social", "guest:abc")
        """
        with self._lock, self._connection.transaction():
            self._connection.execute(
                "DELETE FROM user_accounts WHERE user_id = %s AND provider = %s AND provider_user_id = %s",
                (user_id, provider, provider_user_id),
            )

    def record_user_consent(
        self,
        user_id: str,
        age_confirmed: bool,
        privacy_consent: bool,
        location_consent: bool,
        consent_version: str,
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, 연령 확인 여부, 개인정보 동의, 위치정보 동의, 동의 문구 버전.
        출력: 저장된 동의 상태 딕셔너리.
        역할: 가입 또는 최초 위치 사용 전 필요한 동의와 만 14세 이상 확인을 기록한다.
        호출 예시: consent = repository.record_user_consent(\"demo-user\", True, True, True, \"baseline-2026-07\")
        """
        if not age_confirmed or not privacy_consent or not location_consent:
            raise ValueError("all baseline consents are required")
        with self._lock, self._connection.transaction():
            # 변수 의미: 동의 기록 시각이다.
            consented_at = now_iso()
            self._connection.execute(
                """
                INSERT INTO user_consents(
                  user_id, age_confirmed, privacy_consent, location_consent, consent_version, consented_at
                ) VALUES (%s, %s, %s, %s, %s, %s)
                ON CONFLICT (user_id) DO UPDATE SET
                  age_confirmed = EXCLUDED.age_confirmed,
                  privacy_consent = EXCLUDED.privacy_consent,
                  location_consent = EXCLUDED.location_consent,
                  consent_version = EXCLUDED.consent_version,
                  consented_at = EXCLUDED.consented_at
                """,
                (
                    user_id,
                    age_confirmed,
                    privacy_consent,
                    location_consent,
                    consent_version,
                    consented_at,
                ),
            )
            return self.get_user_consent(user_id)

    def get_user_consent(self, user_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID.
        출력: 사용자 동의 상태 딕셔너리.
        역할: API 요청 전에 위치정보·개인정보 동의와 연령 확인 상태를 점검한다.
        호출 예시: consent = repository.get_user_consent(\"demo-user\")
        """
        with self._lock:
            # 변수 의미: 사용자 동의 row다.
            row = self._connection.execute(
                "SELECT * FROM user_consents WHERE user_id = %s",
                (user_id,),
            ).fetchone()
            if row is None:
                return {
                    "ageConfirmed": False,
                    "privacyConsent": False,
                    "locationConsent": False,
                    "consentVersion": None,
                    "consentedAt": None,
                    "ready": False,
                }
            return {
                "ageConfirmed": bool(row["age_confirmed"]),
                "privacyConsent": bool(row["privacy_consent"]),
                "locationConsent": bool(row["location_consent"]),
                "consentVersion": row["consent_version"],
                "consentedAt": row["consented_at"],
                "ready": bool(row["age_confirmed"] and row["privacy_consent"] and row["location_consent"]),
            }

    def get_user(self, user_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID.
        출력: 사용자, 선호도, 레벨 요약 딕셔너리.
        역할: 홈 화면과 API 인증 컨텍스트에서 사용자 상태를 조회한다.
        호출 예시: user = repository.get_user(\"demo-user\")
        """
        with self._lock:
            # 변수 의미: 사용자와 레벨 진행도를 조인한 row다.
            row = self._connection.execute(
                """
                SELECT u.id, u.nickname, u.avatar, u.created_at, u.last_active_at,
                       lp.current_level, lp.current_xp, lp.total_xp, lp.next_level_required_xp,
                       p.categories_json, p.distance_range_meters, p.pace, p.categories_set_at, p.traveler_json
                FROM users u
                JOIN level_progress lp ON lp.user_id = u.id
                JOIN preferences p ON p.user_id = u.id
                WHERE u.id = %s
                """,
                (user_id,),
            ).fetchone()
            if row is None:
                raise KeyError(f"unknown user: {user_id}")

            # 변수 의미: 완료한 퀘스트 수다.
            completion_count = self._connection.execute(
                "SELECT COUNT(*) AS count FROM quest_completions WHERE user_id = %s",
                (user_id,),
            ).fetchone()["count"]
            # 변수 의미: 획득한 뱃지 수다.
            earned_badge_count = self._connection.execute(
                "SELECT COUNT(*) AS count FROM user_badges WHERE user_id = %s AND earned_at IS NOT NULL",
                (user_id,),
            ).fetchone()["count"]
            # 변수 의미: 가장 최근 로그인에 사용한 계정 연결 정보다.
            account_row = self._connection.execute(
                """SELECT provider, email FROM user_accounts
                   WHERE user_id = %s ORDER BY last_login_at DESC, id DESC LIMIT 1""",
                (user_id,),
            ).fetchone()
            # 변수 의미: 홈에 표시할 현재 대표 꿈돌이 식별자다.
            selection_row = self._connection.execute(
                "SELECT selected_variant_id FROM ggumdori_selection WHERE user_id = %s",
                (user_id,),
            ).fetchone()
            # 변수 의미: 실제 OAuth provider만 소셜 계정으로 구분하기 위한 provider 값이다.
            provider = account_row["provider"] if account_row is not None else None
            # 변수 의미: 아이디로 가입했을 때의 아이디다. 체험 계정에 아이디를 이은 사람은 아이디 계정으로 본다.
            login_id = self._find_login_id(user_id)
            if login_id is not None:
                provider = "password"
            return {
                "id": row["id"],
                "nickname": row["nickname"],
                "avatar": row["avatar"],
                "accountType": {"naver": "social", "google": "social", "password": "member"}.get(provider, "demo"),
                "provider": provider,
                "loginId": login_id,
                "email": account_row["email"] if account_row is not None else None,
                "selectedGgumdoriId": selection_row["selected_variant_id"]
                if selection_row is not None and selection_row["selected_variant_id"] in ACTIVE_VARIANT_IDS
                else "ggumdori_default_1",
                "rewardPolicy": "category_xp",
                "createdAt": row["created_at"],
                "lastActiveAt": row["last_active_at"],
                "level": {
                    "currentLevel": row["current_level"],
                    "currentXp": row["current_xp"],
                    "totalXp": row["total_xp"],
                    "nextLevelRequiredXp": row["next_level_required_xp"],
                    "progressPercent": min(100, round(row["current_xp"] / row["next_level_required_xp"] * 100)),
                },
                "preference": {
                    "categories": row["categories_json"],
                    "distanceRangeMeters": row["distance_range_meters"],
                    "pace": row["pace"],
                    "traveler": row["traveler_json"],
                    "isConfigured": row["categories_set_at"] is not None,
                },
                "stats": {
                    "completedQuestCount": completion_count,
                    "earnedBadgeCount": earned_badge_count,
                },
                "consent": self.get_user_consent(user_id),
            }

    def update_nickname(self, user_id: str, nickname: str) -> dict[str, Any]:
        """
        입력: 사용자 ID와 서비스에서 검증한 닉네임.
        출력: 기존 중첩 상태를 포함한 갱신 사용자 프로필.
        역할: 인증된 사용자 본인의 닉네임을 영속적으로 저장한다.
        호출 예시: user = repository.update_nickname("demo-user", "대전 산책가")
        """
        with self._lock, self._connection.transaction():
            self.ensure_user(user_id)
            self._connection.execute(
                "UPDATE users SET nickname = %s, last_active_at = %s WHERE id = %s",
                (nickname, now_iso(), user_id),
            )
            return self.get_user(user_id)

    def select_ggumdori(self, user_id: str, variant_id: str) -> str:
        """
        입력: 사용자 ID와 대표로 선택할 legacy 꿈돌이 variant ID.
        출력: 저장된 대표 꿈돌이 식별자.
        역할: 실제 해금 소유권을 확인한 뒤 사용자별 대표 선택을 저장한다.
        호출 예시: selected_id = repository.select_ggumdori("demo-user", "ggumdori_default_1")
        """
        with self._lock, self._connection.transaction():
            self.ensure_user(user_id)
            if variant_id not in ACTIVE_VARIANT_IDS:
                raise ValueError("selectedGgumdoriId must reference an active variant.")
            self._connection.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user_id,))
            self._sync_completion_ggumdori(user_id)
            # 변수 의미: 사용자가 실제로 해금해 보유한 꿈돌이 row다.
            owned_row = self._connection.execute(
                """SELECT 1 FROM user_ggumdori
                   WHERE user_id = %s AND variant_id = %s AND unlocked_at IS NOT NULL""",
                (user_id, variant_id),
            ).fetchone()
            if owned_row is None and variant_id not in FREE_VARIANT_IDS:
                raise ValueError("selectedGgumdoriId must reference an unlocked variant.")
            self._connection.execute(
                """INSERT INTO ggumdori_selection(user_id, selected_variant_id, updated_at)
                   VALUES (%s, %s, %s)
                   ON CONFLICT (user_id) DO UPDATE SET
                     selected_variant_id = EXCLUDED.selected_variant_id,
                     updated_at = EXCLUDED.updated_at""",
                (user_id, variant_id, now_iso()),
            )
            return variant_id

    def update_preferences(
        self, user_id: str, categories: list[str], pace: str | None = None, traveler: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID와 서비스에서 검증한 관심 카테고리 목록, 여행 속도와 여행자 조건(없으면 기존 값 유지).
        출력: 저장한 사용자 선호도.
        역할: 기존 거리 설정을 유지하며 명시적 관심사 저장 시각을 기록한다.
        호출 예시: preference = repository.update_preferences("demo-user", ["nature"])
        """
        with self._lock, self._connection.transaction():
            self.ensure_user(user_id)
            # 변수 의미: 관심사를 명시적으로 저장한 현재 시각이다.
            current_time = now_iso()
            self._connection.execute(
                """
                UPDATE preferences
                SET categories_json = %s, pace = COALESCE(%s, pace),
                    traveler_json = COALESCE(%s, traveler_json), categories_set_at = %s, updated_at = %s
                WHERE user_id = %s
                """,
                (
                    Jsonb(categories), pace, None if traveler is None else Jsonb(traveler),
                    current_time, current_time, user_id,
                ),
            )
            return self.get_user(user_id)["preference"]

    def get_category_codes(self) -> list[str]:
        """
        입력: 없음.
        출력: 캐릭터 전용 분류를 뺀 카테고리 코드 목록.
        역할: API 입력 검증에서 허용 카테고리를 확인한다.
        호출 예시: codes = repository.get_category_codes()
        """
        with self._lock:
            # 변수 의미: 정렬된 카테고리 row 목록이다.
            rows = self._connection.execute("SELECT code FROM categories WHERE code NOT IN ('family', 'game', 'outfit', 'special') ORDER BY sort_order").fetchall()
            return [row["code"] for row in rows]

    def get_or_create_reusable_quest(self, user_id: str, quest_data: dict[str, Any]) -> dict[str, Any]:
        """
        입력: 사용자 ID와 생성할 공용 퀘스트 데이터.
        출력: 공용 퀘스트 row 딕셔너리.
        역할: contentId 기반으로 기존 퀘스트를 재사용하거나 새 템플릿 퀘스트를 저장한다.
        호출 예시: quest = repository.get_or_create_reusable_quest(user_id, quest_data)
        """
        with self._lock, self._connection.transaction():
            # 변수 의미: 기존 공용 퀘스트 row다.
            existing_row = self._connection.execute(
                """
                SELECT * FROM reusable_quests
                WHERE place_content_id = %s AND category_code = %s AND type = %s
                """,
                (quest_data["placeContentId"], quest_data["categoryCode"], quest_data["type"]),
            ).fetchone()
            if existing_row is not None:
                return dict(existing_row)

            # 변수 의미: 새 공용 퀘스트 식별자다.
            quest_id = make_id("rq")
            # 변수 의미: 생성 시각 문자열이다.
            created_at = now_iso()
            self._connection.execute(
                """
                INSERT INTO reusable_quests(
                  id, title, description, type, category_code, reward_xp, verification_type,
                  place_content_id, place_name, source, review_status, created_for_user_id,
                  is_reusable, reuse_count, completion_count, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    quest_id,
                    quest_data["title"],
                    quest_data["description"],
                    quest_data["type"],
                    quest_data["categoryCode"],
                    quest_data["rewardXp"],
                    quest_data["verificationType"],
                    quest_data["placeContentId"],
                    quest_data["placeName"],
                    quest_data["source"],
                    "approved",
                    user_id,
                    True,
                    0,
                    0,
                    created_at,
                ),
            )
            return dict(self._connection.execute("SELECT * FROM reusable_quests WHERE id = %s", (quest_id,)).fetchone())

    def get_or_create_user_quest_instance(
        self, user_id: str, reusable_quest_id: str, expires_at: str,
        place: TourPlaceCandidate | None = None,
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, 공용 퀘스트 ID, 추천 만료 시각과 선택한 관광지.
        출력: 사용자별 퀘스트 인스턴스 row 딕셔너리.
        역할: 같은 사용자의 진행 중 퀘스트 상태를 재사용하고 없으면 추천 상태로 만든다.
        호출 예시: instance = repository.get_or_create_user_quest_instance(user_id, quest_id, expires_at)
        """
        with self._lock, self._connection.transaction():
            # 변수 의미: 같은 사용자·공용 퀘스트의 중복 생성을 막는 DB 잠금이다.
            self._connection.execute(
                "SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
                (f"quest-instance:{user_id}:{reusable_quest_id}",),
            )
            # 변수 의미: 추천 시점의 최소 관광지 정보다.
            selected_place = place_snapshot(place)
            # 변수 의미: 아직 완료되지 않은 기존 인스턴스 row다.
            existing_row = self._connection.execute(
                """
                SELECT * FROM user_quest_instances
                WHERE user_id = %s AND reusable_quest_id = %s AND status IN ('recommended', 'accepted', 'in_progress')
                ORDER BY recommended_at DESC
                LIMIT 1
                """,
                (user_id, reusable_quest_id),
            ).fetchone()
            if existing_row is not None:
                if existing_row["status"] == "recommended" and selected_place is not None:
                    self._connection.execute(
                        """UPDATE user_quest_instances SET place_snapshot_json = %s
                           WHERE id = %s AND status = 'recommended' AND quest_snapshot_json IS NULL""",
                        (Jsonb(selected_place), existing_row["id"]),
                    )
                return dict(self._connection.execute(
                    "SELECT * FROM user_quest_instances WHERE id = %s", (existing_row["id"],),
                ).fetchone())

            # 변수 의미: 새 사용자 퀘스트 인스턴스 ID다.
            instance_id = make_id("uqi")
            # 변수 의미: 추천 시각 문자열이다.
            recommended_at = now_iso()
            self._connection.execute(
                """
                INSERT INTO user_quest_instances(
                  id, user_id, reusable_quest_id, status, recommended_at, accepted_at, expires_at, completed_at,
                  place_snapshot_json
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    instance_id, user_id, reusable_quest_id, "recommended", recommended_at,
                    None, expires_at, None, Jsonb(selected_place) if selected_place is not None else None,
                ),
            )
            self._connection.execute(
                "UPDATE reusable_quests SET reuse_count = reuse_count + 1 WHERE id = %s",
                (reusable_quest_id,),
            )
            return dict(self._connection.execute("SELECT * FROM user_quest_instances WHERE id = %s", (instance_id,)).fetchone())

    def get_instance_with_quest(self, user_id: str, instance_id: str) -> dict[str, Any] | None:
        """
        입력: 사용자 ID와 사용자별 퀘스트 인스턴스 ID.
        출력: 인스턴스와 공용 퀘스트를 합친 딕셔너리 또는 None.
        역할: 수락과 완료 요청에서 본인 퀘스트만 조회한다.
        호출 예시: instance = repository.get_instance_with_quest(user_id, instance_id)
        """
        with self._lock:
            # 변수 의미: 인스턴스와 공용 퀘스트 조인 row다.
            row = self._connection.execute(
                """
                SELECT uqi.id AS instance_id, uqi.status, uqi.recommended_at, uqi.accepted_at,
                       uqi.expires_at, uqi.completed_at,
                       rq.id AS reusable_quest_id, rq.title, rq.description, rq.type,
                       rq.category_code, rq.reward_xp, rq.verification_type,
                       rq.place_content_id, rq.place_name, rq.source, rq.review_status,
                       uqi.quest_snapshot_json, uqi.place_snapshot_json,
                       uqi.reusable_quest_id AS linked_reusable_quest_id
                FROM user_quest_instances uqi
                LEFT JOIN reusable_quests rq ON rq.id = uqi.reusable_quest_id
                WHERE uqi.user_id = %s AND uqi.id = %s
                """,
                (user_id, instance_id),
            ).fetchone()
            if row is None or row["reusable_quest_id"] is None and not row["quest_snapshot_json"]:
                return None
            # 변수 의미: 사본을 우선하여 공용 갱신·삭제에 영향을 받지 않는 사용자 응답이다.
            result = dict(row)
            if result["quest_snapshot_json"]:
                result.update(result["quest_snapshot_json"])
            result["place_snapshot"] = result.pop("place_snapshot_json")
            result.pop("quest_snapshot_json")
            return result

    def list_open_quest_instances(self, user_id: str) -> list[dict[str, Any]]:
        """
        입력: 사용자 ID.
        출력: 수락했거나 진행 중인 퀘스트 목록. 최근에 시작한 것부터다.
        역할: 위치가 바뀌어 추천에서 빠져도 진행 중인 퀘스트를 계속 보여 줄 수 있게 한다.
        호출 예시: rows = repository.list_open_quest_instances("demo-user")
        """
        with self._lock:
            rows = self._connection.execute(
                """SELECT id FROM user_quest_instances
                   WHERE user_id = %s AND status IN ('accepted', 'in_progress')
                   ORDER BY accepted_at DESC NULLS LAST LIMIT 30""",
                (user_id,),
            ).fetchall()
            instances = [self.get_instance_with_quest(user_id, row["id"]) for row in rows]
        return [instance for instance in instances if instance is not None]

    def _preserve_quests_before_catalog_change(self, content_ids: list[str]) -> None:
        """
        입력: 공용 정보 변경·삭제 대상 관광지 식별자 목록.
        출력: 없음.
        역할: 기존 수락·진행·완료 기록의 사본을 먼저 확보한다.
        호출 예시: repository._preserve_quests_before_catalog_change(["123"])
        """
        with self._lock:
            self._connection.execute(
                "UPDATE user_quest_instances uqi SET quest_snapshot_json = "
                + QUEST_SNAPSHOT_EXPRESSION + """
                FROM reusable_quests rq
                WHERE uqi.reusable_quest_id = rq.id
                  AND rq.place_content_id = ANY(%s)
                  AND uqi.status IN ('accepted', 'in_progress', 'completed')
                  AND uqi.quest_snapshot_json IS NULL
                """,
                (content_ids,),
            )

    def _freeze_quest_instance(
        self, user_id: str, instance_id: str, place: TourPlaceCandidate | None = None,
    ) -> None:
        """
        입력: 사용자 ID, 사용자 인스턴스 ID와 서버가 조회한 관광지.
        출력: 없음.
        역할: 수락·완료 직전 현재 정의를 한 번 복사하고 이미 고정된 정보는 유지한다.
        호출 예시: repository._freeze_quest_instance(user_id, instance_id, place)
        """
        # 변수 의미: 서버가 확인한 관광지 최소 사본이다.
        selected_place = place_snapshot(place)
        # 공용 갱신·삭제와 같은 순서로 잠근다. 완료 횟수 변경 시 잠금 승격 교착도 방지한다.
        self._connection.execute(
            """SELECT rq.id FROM reusable_quests rq
               JOIN user_quest_instances uqi ON uqi.reusable_quest_id = rq.id
               WHERE uqi.user_id = %s AND uqi.id = %s FOR UPDATE OF rq""",
            (user_id, instance_id),
        ).fetchone()
        self._connection.execute(
            "UPDATE user_quest_instances uqi SET quest_snapshot_json = "
            + QUEST_SNAPSHOT_EXPRESSION + """
            FROM reusable_quests rq
            WHERE uqi.reusable_quest_id = rq.id AND uqi.user_id = %s AND uqi.id = %s
              AND uqi.quest_snapshot_json IS NULL
            """,
            (user_id, instance_id),
        )
        if selected_place is not None:
            # 기존 사본의 좌표가 없을 때만 같은 관광지의 서버 확인값으로 보충한다.
            self._connection.execute(
                """UPDATE user_quest_instances SET place_snapshot_json = %s
                   WHERE user_id = %s AND id = %s AND place_snapshot_json IS NULL
                     AND quest_snapshot_json->>'place_content_id' = %s""",
                (Jsonb(selected_place), user_id, instance_id, selected_place["contentId"]),
            )

    def accept_quest(
        self, user_id: str, instance_id: str, place: TourPlaceCandidate | None = None,
    ) -> dict[str, Any]:
        """
        입력: 사용자 ID, 사용자별 퀘스트 인스턴스 ID와 서버가 조회한 장소.
        출력: 갱신된 퀘스트 인스턴스 딕셔너리.
        역할: 추천 상태 퀘스트를 진행 상태로 바꾼다.
        호출 예시: instance = repository.accept_quest(user_id, instance_id)
        """
        with self._lock, self._connection.transaction():
            self._freeze_quest_instance(user_id, instance_id, place)
            # 변수 의미: 갱신 시각 문자열이다.
            accepted_at = now_iso()
            self._connection.execute(
                """
                UPDATE user_quest_instances
                SET status = 'accepted', accepted_at = COALESCE(accepted_at, %s)
                WHERE id = %s AND user_id = %s AND status IN ('recommended', 'accepted', 'in_progress')
                """,
                (accepted_at, instance_id, user_id),
            )
            # 변수 의미: 갱신 후 인스턴스 row다.
            instance = self.get_instance_with_quest(user_id, instance_id)
            if instance is None:
                raise KeyError(f"unknown quest instance: {instance_id}")
            return instance

    def abandon_quest(self, user_id: str, instance_id: str) -> bool:
        """
        입력: 사용자 ID와 사용자별 퀘스트 인스턴스 ID.
        출력: 진행 중이던 퀘스트를 되돌렸는지 여부.
        역할: 끝낸 퀘스트와 남의 퀘스트는 건드리지 않고, 진행 중인 것만 추천 상태로 바꾼다. 모으던 도장도 지운다.
        호출 예시: repository.abandon_quest("demo-user", instance_id)
        """
        with self._lock, self._connection.transaction():
            is_abandoned = self._connection.execute(
                """
                UPDATE user_quest_instances
                SET status = 'recommended', accepted_at = NULL
                WHERE id = %s AND user_id = %s AND status IN ('accepted', 'in_progress')
                """,
                (instance_id, user_id),
            ).rowcount == 1
            if is_abandoned:
                self._connection.execute("DELETE FROM quest_stamps WHERE instance_id = %s", (instance_id,))
            return is_abandoned

    def is_receipt_used(self, receipt_id: str) -> bool:
        """
        입력: 같은 영수증을 가려낼 번호. 가려낼 수 없으면 빈 문자열.
        출력: 이미 완료한 퀘스트에 쓴 영수증인지 여부.
        역할: 영수증 한 장으로 여러 퀘스트를 끝내거나 여러 사람이 돌려 쓰지 못하게 한다.
        호출 예시: repository.is_receipt_used("3f2a...")
        """
        if not receipt_id:
            return False
        with self._lock:
            return self._connection.execute(
                "SELECT 1 FROM quest_completions WHERE verification_result_json->>'receiptId' = %s LIMIT 1", (receipt_id,),
            ).fetchone() is not None

    def complete_quest(
        self,
        user_id: str,
        instance: dict[str, Any],
        verification_result: dict[str, Any],
        distance_km: float,
        photo_ref: str | None = None,
    ) -> dict[str, Any] | None:
        """
        입력: 사용자 ID, 인스턴스와 공용 퀘스트 정보, 인증 결과, 이동 거리, 선택적 사진 객체 키.
        출력: 완료 처리 결과 딕셔너리. 이미 완료했거나 다른 완료에 쓴 영수증이면 None.
        역할: QuestCompletion, LevelProgress, UserBadge, UserGgumdori, AdventureNote를 하나의 트랜잭션으로 갱신한다.
        호출 예시: result = repository.complete_quest(user_id, instance, verification, 0.2, photo_ref)
        """
        with self._lock, self._connection.transaction():
            # 같은 사용자의 서로 다른 퀘스트 완료도 직렬화해 누적 해금을 놓치지 않는다.
            self._connection.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user_id,))
            self._freeze_quest_instance(user_id, instance["instance_id"])
            # 변수 의미: 공용 삭제 이후에도 보존된 정의와 실제 남은 외래 키다.
            saved_instance = self.get_instance_with_quest(user_id, instance["instance_id"])
            if saved_instance is None:
                return None
            instance = saved_instance
            # 변수 의미: 같은 영수증을 가려낼 번호다. 영수증으로 완료하지 않으면 비어 있다.
            receipt_id = verification_result.get("receiptId", "")
            if receipt_id:
                # 두 사람이 같은 영수증을 동시에 내도 하나만 통과하게 차례를 세운다.
                self._connection.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (receipt_id,))
                if self.is_receipt_used(receipt_id):
                    return None
            # 변수 의미: 완료 시각 문자열이다.
            completed_at = now_iso()
            # 변수 의미: 완료 기록 ID다.
            completion_id = make_id("qc")
            # 변수 의미: 수첩 기록 ID다.
            note_id = make_id("note")
            # 변수 의미: 획득 XP다.
            earned_xp = int(instance["reward_xp"])
            # 변수 의미: 완료 상태 전이 UPDATE 커서다.
            transition_cursor = self._connection.execute(
                """
                UPDATE user_quest_instances
                SET status = 'completed', completed_at = %s
                WHERE id = %s AND user_id = %s AND status != 'completed'
                """,
                (completed_at, instance["instance_id"], user_id),
            )
            if transition_cursor.rowcount != 1:
                return None
            self._connection.execute(
                """
                INSERT INTO quest_completions(
                  id, user_id, user_quest_instance_id, reusable_quest_id, completed_at,
                  earned_xp, verification_result_json, photo_ref, note_id
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    completion_id,
                    user_id,
                    instance["instance_id"],
                    instance["linked_reusable_quest_id"],
                    completed_at,
                    earned_xp,
                    Jsonb(verification_result),
                    photo_ref,
                    note_id,
                ),
            )
            self._connection.execute(
                "UPDATE reusable_quests SET completion_count = completion_count + 1 WHERE id = %s",
                (instance["reusable_quest_id"],),
            )
            # 변수 의미: 갱신 후 레벨 진행도다.
            level = self._update_level_progress(user_id, earned_xp)
            # 변수 의미: 갱신된 뱃지와 새로 획득한 뱃지 목록이다.
            badge_result = self._update_badges(user_id, instance["category_code"], earned_xp, completed_at)
            # 변수 의미: 새로 해금된 꿈돌이 목록이다.
            unlocked_ggumdori, _ = self._sync_completion_ggumdori(user_id)
            # 변수 의미: 수첩에 기록할 뱃지 이름 목록이다.
            badge_names = [badge["name"] for badge in badge_result["earnedBadges"]] or [
                badge["name"] for badge in badge_result["progressBadges"][:1]
            ]
            self._connection.execute(
                """
                INSERT INTO adventure_notes(
                  id, user_id, reusable_quest_id, quest_completion_id, place_name,
                  summary, badges_json, distance_km, share_image_url, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    note_id,
                    user_id,
                    instance["linked_reusable_quest_id"],
                    completion_id,
                    instance["place_name"],
                    f"{instance['title']} 완료로 {earned_xp} XP를 획득했습니다.",
                    Jsonb(badge_names),
                    distance_km,
                    None,
                    completed_at,
                ),
            )
        return {
            "completionId": completion_id,
            "noteId": note_id,
            "earnedXp": earned_xp,
            "level": level,
            "badges": badge_result,
            "unlockedGgumdori": unlocked_ggumdori,
            "completedAt": completed_at,
        }

    def complete_sample_quests(self, user_id: str, samples: list[tuple[dict[str, Any], TourPlaceCandidate]]) -> bool:
        """
        입력: 심사용 계정 ID, (공용 퀘스트 데이터, 장소) 목록.
        출력: 이번에 채웠으면 True. 완료 기록이 하나라도 있으면 그대로 두고 False.
        역할: 심사하는 사람이 처음부터 레벨과 도감, 완료 이력을 볼 수 있게 예시 완료 기록을 한 번만 넣는다.
        호출 예시: repository.complete_sample_quests("review-x", [(build_local_quest(place), place)])
        """
        with self._lock, self._connection.transaction():
            # 같은 계정으로 동시에 로그인해도 두 번 채우지 않게 한다.
            self._connection.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user_id,))
            if self._connection.execute(
                "SELECT 1 FROM quest_completions WHERE user_id = %s LIMIT 1", (user_id,),
            ).fetchone() is not None:
                return False
            for quest_data, place in samples:
                quest = self.get_or_create_reusable_quest(user_id, quest_data)
                instance = self.get_or_create_user_quest_instance(user_id, quest["id"], now_iso(), place=place)
                self.complete_quest(
                    user_id, {**quest, "instance_id": instance["id"]},
                    {"method": quest["verification_type"], "decision": "approved", "decisionBasis": "review_sample"}, 0.0,
                )
            return True

    def reset_user_records(self, user_id: str) -> None:
        """
        입력: 처음으로 되돌릴 사용자 ID.
        출력: 없음.
        역할: 퀘스트, 레벨, 도감, 뱃지, 취향을 지운다. 계정과 동의, 여럿이 함께 쓰는 공용 퀘스트는 남긴다.
        호출 예시: repository.reset_user_records("review-team-x")
        """
        with self._lock, self._connection.transaction():
            self._connection.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user_id,))
            # 앞의 표가 뒤의 표를 가리키므로 이 순서로 지운다.
            for table in (
                "adventure_notes", "quest_completions", "user_quest_instances", "user_badges", "game_wins",
                "ggumdori_selection", "user_ggumdori", "level_progress", "preferences",
            ):
                self._connection.execute(f"DELETE FROM {table} WHERE user_id = %s", (user_id,))
            self.ensure_user(user_id)

    def _update_level_progress(self, user_id: str, earned_xp: int) -> dict[str, Any]:
        """
        입력: 사용자 ID와 획득 XP.
        출력: 갱신된 레벨 진행도.
        역할: 누적 XP 기준으로 레벨과 현재 XP를 계산한다.
        호출 예시: level = self._update_level_progress(user_id, 50)
        """
        # 변수 의미: 현재 레벨 진행도 row다.
        row = self._connection.execute(
            "SELECT current_level, total_xp FROM level_progress WHERE user_id = %s",
            (user_id,),
        ).fetchone()
        # 변수 의미: 새 누적 XP다.
        total_xp = int(row["total_xp"]) + earned_xp
        # 변수 의미: 새 레벨 값이다.
        current_level = max(1, total_xp // 100 + 1)
        # 변수 의미: 현재 레벨 안에서의 XP다.
        current_xp = total_xp % 100
        # 변수 의미: 다음 레벨 필요 XP다.
        next_level_required_xp = 100
        self._connection.execute(
            """
            UPDATE level_progress
            SET current_level = %s, current_xp = %s, total_xp = %s, next_level_required_xp = %s
            WHERE user_id = %s
            """,
            (current_level, current_xp, total_xp, next_level_required_xp, user_id),
        )
        return {
            "currentLevel": current_level,
            "currentXp": current_xp,
            "totalXp": total_xp,
            "nextLevelRequiredXp": next_level_required_xp,
            "progressPercent": min(100, round(current_xp / next_level_required_xp * 100)),
        }

    def _update_badges(self, user_id: str, category_code: str, earned_xp: int, earned_at: str) -> dict[str, Any]:
        """
        입력: 사용자 ID, 카테고리 코드, 획득 XP, 획득 시각.
        출력: 진행 중인 뱃지와 새로 획득한 뱃지 목록.
        역할: 같은 카테고리의 모든 단계 뱃지 진행도를 갱신한다.
        호출 예시: result = self._update_badges(user_id, \"nature\", 50, now_iso())
        """
        # 변수 의미: 카테고리의 뱃지 정의 목록이다.
        badge_rows = self._connection.execute(
            "SELECT * FROM badge_definitions WHERE category_code = %s ORDER BY tier",
            (category_code,),
        ).fetchall()
        # 변수 의미: 진행 상태 뱃지 목록이다.
        progress_badges: list[dict[str, Any]] = []
        # 변수 의미: 이번 처리에서 새로 획득한 뱃지 목록이다.
        earned_badges: list[dict[str, Any]] = []
        for badge_row in badge_rows:
            # 변수 의미: 기존 사용자 뱃지 row다.
            user_badge_row = self._connection.execute(
                "SELECT * FROM user_badges WHERE user_id = %s AND badge_definition_id = %s",
                (user_id, badge_row["id"]),
            ).fetchone()
            if user_badge_row is None:
                # 변수 의미: 새 사용자 뱃지 ID다.
                user_badge_id = make_id("ub")
                # 변수 의미: 기존 진행 XP가 없을 때 시작값이다.
                previous_progress_xp = 0
                # 변수 의미: 기존 획득 시각이다.
                previous_earned_at = None
                self._connection.execute(
                    """
                    INSERT INTO user_badges(id, user_id, badge_definition_id, progress_xp, earned_at)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (user_badge_id, user_id, badge_row["id"], 0, None),
                )
            else:
                previous_progress_xp = int(user_badge_row["progress_xp"])
                previous_earned_at = user_badge_row["earned_at"]

            # 변수 의미: 새 진행 XP다.
            progress_xp = previous_progress_xp + earned_xp
            # 변수 의미: 이번에 획득 조건을 만족했는지 여부다.
            is_earned_now = previous_earned_at is None and progress_xp >= int(badge_row["required_xp"])
            # 변수 의미: 저장할 획득 시각이다.
            new_earned_at = earned_at if is_earned_now else previous_earned_at
            self._connection.execute(
                """
                UPDATE user_badges
                SET progress_xp = %s, earned_at = %s
                WHERE user_id = %s AND badge_definition_id = %s
                """,
                (progress_xp, new_earned_at, user_id, badge_row["id"]),
            )
            # 변수 의미: 공개 API용 뱃지 상태다.
            badge_payload = {
                "id": badge_row["id"],
                "categoryCode": badge_row["category_code"],
                "name": badge_row["name"],
                "tier": badge_row["tier"],
                "requiredXp": badge_row["required_xp"],
                "progressXp": progress_xp,
                "earnedAt": new_earned_at,
                "icon": badge_row["icon"],
                "color": badge_row["color"],
                "imageRef": badge_artwork(badge_row["category_code"], badge_row["tier"]),
            }
            progress_badges.append(badge_payload)
            if is_earned_now:
                earned_badges.append(badge_payload)
        return {"progressBadges": progress_badges, "earnedBadges": earned_badges}

    def _sync_completion_ggumdori(self, user_id: str) -> tuple[list[dict[str, Any]], dict[str, int]]:
        """서로 다른 완료 퀘스트를 집계하고 필요한 수를 채운 캐릭터를 멱등 지급한다. 게임 꿈돌이는 게임 뱃지 수로 지급한다. 호출자는 사용자 행을 잠근다."""
        rows = self._connection.execute(
            """
            SELECT qc.completed_at,
                   COALESCE(uqi.quest_snapshot_json->>'place_content_id', rq.place_content_id, uqi.id) AS place_content_id,
                   COALESCE(uqi.quest_snapshot_json->>'type', rq.type, '') AS quest_type,
                   COALESCE(uqi.quest_snapshot_json->>'category_code', rq.category_code) AS category,
                   COALESCE(uqi.quest_snapshot_json->>'place_name', rq.place_name, '') AS place_name,
                   COALESCE(uqi.quest_snapshot_json->>'title', rq.title, '') AS title,
                   COALESCE(uqi.place_snapshot_json->>'placeKind', '') AS place_kind,
                   COALESCE(uqi.place_snapshot_json->>'address', '') AS address
            FROM quest_completions qc
            JOIN user_quest_instances uqi ON uqi.id = qc.user_quest_instance_id AND uqi.user_id = qc.user_id
            LEFT JOIN reusable_quests rq ON rq.id = qc.reusable_quest_id
            WHERE qc.user_id = %s
            ORDER BY qc.completed_at, qc.id
            """, (user_id,),
        ).fetchall()
        completion_times: dict[str, list[str]] = {}
        # 변수 의미: 이미 센 퀘스트다. 공용 퀘스트는 지워졌다 새 ID로 다시 생길 수 있어 장소·분류·유형으로 구분한다.
        counted_quests: set[tuple[str, str, str]] = set()
        for row in rows:
            quest_key = (row["place_content_id"], row["category"] or "", row["quest_type"])
            if quest_key in counted_quests:
                continue
            counted_quests.add(quest_key)
            category = completion_theme(
                row["category"] or "", row["place_name"], row["title"], row["place_kind"],
            )
            if category:
                completion_times.setdefault(category, []).append(row["completed_at"])
            for key in completion_keys(row["completed_at"], row["address"], row["quest_type"]):
                completion_times.setdefault(key, []).append(row["completed_at"])
        completion_times["game"] = self._game_win_times(user_id)
        variants = self._connection.execute(
            "SELECT * FROM ggumdori_variants WHERE id = ANY(%s) ORDER BY sort_order",
            (ACTIVE_VARIANT_IDS,),
        ).fetchall()
        unlocked = []
        for variant in variants:
            times = completion_times.get(UNLOCK_KEYS[variant["id"]], [])
            required = REQUIRED_COUNTS[variant["id"]]
            if variant["id"] in FREE_VARIANT_IDS or len(times) < required:
                continue
            cursor = self._connection.execute(
                """INSERT INTO user_ggumdori(id, user_id, variant_id, unlocked_at)
                   VALUES (%s, %s, %s, %s)
                   ON CONFLICT (user_id, variant_id) DO NOTHING""",
                (make_id("ug"), user_id, variant["id"], times[required - 1]),
            )
            if cursor.rowcount:
                unlocked.append(dict(variant))
        return unlocked, {category: len(times) for category, times in completion_times.items()}

    def unlock_everything_for_testing(self, user_id: str) -> None:
        """
        입력: 격리된 테스트 전용 사용자 ID.
        출력: 없음.
        역할: 실제 퀘스트 완료 없이 모든 뱃지와 모든 꿈돌이를 즉시 지급한다. 완료 이력(
              quest_completions)을 조작하지 않고 보상 테이블(user_badges, user_ggumdori)만
              직접 채우므로, 통계·완료 횟수 등 실제 사용자 데이터에 영향이 없다.
              호출자가 이 user_id가 격리된 테스트 계정인지 확인해야 한다.
        호출 예시: repository.unlock_everything_for_testing("test-unlock-user")
        """
        with self._lock, self._connection.transaction():
            self._connection.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user_id,))
            completed_at = now_iso()
            # 모든 뱃지를 만점 진행도로 즉시 획득 처리한다.
            badge_rows = self._connection.execute("SELECT id, required_xp FROM badge_definitions").fetchall()
            for badge_row in badge_rows:
                self._connection.execute(
                    """
                    INSERT INTO user_badges(id, user_id, badge_definition_id, progress_xp, earned_at)
                    VALUES (%s, %s, %s, %s, %s)
                    ON CONFLICT (user_id, badge_definition_id) DO UPDATE SET
                      progress_xp = EXCLUDED.progress_xp, earned_at = EXCLUDED.earned_at
                    """,
                    (make_id("ub"), user_id, badge_row["id"], badge_row["required_xp"], completed_at),
                )
            # 모든 꿈돌이(기본 제외)를 즉시 해금 처리한다.
            for variant_id in ACTIVE_VARIANT_IDS:
                self._connection.execute(
                    """
                    INSERT INTO user_ggumdori(id, user_id, variant_id, unlocked_at)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (user_id, variant_id) DO NOTHING
                    """,
                    (make_id("ug"), user_id, variant_id, completed_at),
                )

    def list_badges(self, user_id: str) -> list[dict[str, Any]]:
        """
        입력: 사용자 ID.
        출력: 전체 뱃지 정의와 사용자 진행 상태 목록.
        역할: 뱃지 화면을 실제 DB 상태로 렌더링할 수 있게 한다.
        호출 예시: badges = repository.list_badges(\"demo-user\")
        """
        with self._lock:
            # 변수 의미: 뱃지 정의와 사용자 상태 조인 row 목록이다.
            rows = self._connection.execute(
                """
                SELECT bd.id, bd.category_code, bd.name, bd.tier, bd.required_xp, bd.icon, bd.color,
                       COALESCE(ub.progress_xp, 0) AS progress_xp, ub.earned_at
                FROM badge_definitions bd
                LEFT JOIN user_badges ub ON ub.badge_definition_id = bd.id AND ub.user_id = %s
                ORDER BY bd.sort_order
                """,
                (user_id,),
            ).fetchall()
            return [
                {
                    "id": row["id"],
                    "categoryCode": row["category_code"],
                    "name": row["name"],
                    "tier": row["tier"],
                    "requiredXp": row["required_xp"],
                    "progressXp": row["progress_xp"],
                    "earnedAt": row["earned_at"],
                    "earned": row["earned_at"] is not None,
                    "icon": row["icon"],
                    "color": row["color"],
                    "imageRef": badge_artwork(row["category_code"], row["tier"]),
                }
                for row in rows
            ]

    def list_notes(self, user_id: str) -> list[dict[str, Any]]:
        """
        입력: 사용자 ID.
        출력: 모험가의 수첩 기록 목록.
        역할: 완료 퀘스트 기반 탐험 노트 화면 데이터를 제공한다.
        호출 예시: notes = repository.list_notes(\"demo-user\")
        """
        with self._lock:
            # 변수 의미: 사용자 수첩 기록 row 목록이다.
            rows = self._connection.execute(
                """
                SELECT an.id,
                       COALESCE(uqi.quest_snapshot_json->>'reusable_quest_id', an.reusable_quest_id) AS reusable_quest_id,
                       an.quest_completion_id, an.place_name,
                       an.summary, an.badges_json, an.distance_km, an.share_image_url,
                       an.entry_type, an.entry_title, an.entry_body, an.entry_rating,
                       an.entry_updated_at, an.created_at,
                       COALESCE(uqi.quest_snapshot_json->>'title', rq.title) AS quest_title,
                       qc.earned_xp, qc.completed_at, qc.photo_ref,
                       qc.verification_result_json->>'decisionBasis' = 'review_sample' AS is_sample
                FROM adventure_notes an
                JOIN quest_completions qc
                  ON qc.id = an.quest_completion_id AND qc.user_id = an.user_id
                JOIN user_quest_instances uqi
                  ON uqi.id = qc.user_quest_instance_id AND uqi.user_id = an.user_id
                LEFT JOIN reusable_quests rq ON rq.id = an.reusable_quest_id
                WHERE an.user_id = %s
                ORDER BY an.created_at DESC
                """,
                (user_id,),
            ).fetchall()
            return [self._note_payload_from_row(row) for row in rows]

    def update_note_entry(
        self,
        user_id: str,
        note_id: str,
        entry_type: str,
        title: str,
        body: str,
        rating: int | None,
    ) -> dict[str, Any] | None:
        """
        입력: 사용자 ID, 수첩 기록 ID, 기록 유형, 제목, 본문, 선택적 평점.
        출력: 갱신된 수첩 기록 또는 사용자 소유 기록이 없으면 None.
        역할: 현재 사용자가 소유한 수첩 기록에만 일기 또는 리뷰 내용을 저장한다.
        호출 예시: note = repository.update_note_entry("demo-user", "note_x", "review", "좋았어요", "다시 방문하고 싶습니다.", 5)
        """
        with self._lock, self._connection.transaction():
            # 변수 의미: 사용자 기록을 마지막으로 수정한 시각이다.
            updated_at = now_iso()
            # 변수 의미: 사용자 소유권 조건을 통과해 갱신된 수첩 기록 row다.
            row = self._connection.execute(
                """
                WITH updated_note AS (
                  UPDATE adventure_notes
                  SET entry_type = %s,
                      entry_title = %s,
                      entry_body = %s,
                      entry_rating = %s,
                      entry_updated_at = %s
                  WHERE id = %s AND user_id = %s
                  RETURNING *
                )
                SELECT an.id,
                       COALESCE(uqi.quest_snapshot_json->>'reusable_quest_id', an.reusable_quest_id) AS reusable_quest_id,
                       an.quest_completion_id, an.place_name,
                       an.summary, an.badges_json, an.distance_km, an.share_image_url,
                       an.entry_type, an.entry_title, an.entry_body, an.entry_rating,
                       an.entry_updated_at, an.created_at,
                       COALESCE(uqi.quest_snapshot_json->>'title', rq.title) AS quest_title,
                       qc.earned_xp, qc.completed_at, qc.photo_ref,
                       qc.verification_result_json->>'decisionBasis' = 'review_sample' AS is_sample
                FROM updated_note an
                JOIN quest_completions qc
                  ON qc.id = an.quest_completion_id AND qc.user_id = an.user_id
                JOIN user_quest_instances uqi
                  ON uqi.id = qc.user_quest_instance_id AND uqi.user_id = an.user_id
                LEFT JOIN reusable_quests rq ON rq.id = an.reusable_quest_id
                """,
                (entry_type, title, body, rating, updated_at, note_id, user_id),
            ).fetchone()
            return self._note_payload_from_row(row) if row is not None else None

    def _note_payload_from_row(self, row: dict[str, Any]) -> dict[str, Any]:
        """
        입력: 완료 기록과 공용 퀘스트가 결합된 수첩 row.
        출력: 수첩 API 응답 형식의 딕셔너리.
        역할: 수첩 목록 조회와 사용자 기록 갱신 응답을 같은 형식으로 변환한다.
        호출 예시: payload = self._note_payload_from_row(row)
        """
        return {
            "id": row["id"],
            "reusableQuestId": row["reusable_quest_id"],
            "questCompletionId": row["quest_completion_id"],
            "questTitle": row["quest_title"],
            "placeName": row["place_name"],
            "summary": row["summary"],
            "earnedXp": row["earned_xp"],
            "badges": row["badges_json"],
            "distanceKm": row["distance_km"],
            "photoRef": row["photo_ref"],
            "isSample": bool(row["is_sample"]),
            "shareImageUrl": row["share_image_url"],
            "completedAt": row["completed_at"],
            "createdAt": row["created_at"],
            "entry": {
                "type": row["entry_type"],
                "title": row["entry_title"],
                "body": row["entry_body"],
                "rating": row["entry_rating"],
                "updatedAt": row["entry_updated_at"],
            },
        }

    def list_ggumdori(self, user_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID.
        출력: 꿈돌이 도감 전체와 사용자 해금 상태.
        역할: 카테고리별로 서로 다른 퀘스트 1·2·3개 완료 해금과 진행도를 제공한다. 이전 완료 기록도 반영한다.
        호출 예시: ggumdori = repository.list_ggumdori(\"demo-user\")
        """
        with self._lock, self._connection.transaction():
            self._connection.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user_id,))
            _, counts = self._sync_completion_ggumdori(user_id)
            # 변수 의미: 선택된 꿈돌이 row다.
            selected_row = self._connection.execute(
                "SELECT selected_variant_id FROM ggumdori_selection WHERE user_id = %s",
                (user_id,),
            ).fetchone()
            # 변수 의미: 전체 꿈돌이 변형과 사용자 해금 상태 row 목록이다.
            rows = self._connection.execute(
                """
                SELECT gv.*, ug.unlocked_at
                FROM ggumdori_variants gv
                LEFT JOIN user_ggumdori ug ON ug.variant_id = gv.id AND ug.user_id = %s
                WHERE gv.id = ANY(%s)
                ORDER BY gv.sort_order
                """,
                (user_id, ACTIVE_VARIANT_IDS),
            ).fetchall()
            return {
                "selectedVariantId": selected_row["selected_variant_id"]
                if selected_row and selected_row["selected_variant_id"] in ACTIVE_VARIANT_IDS
                else "ggumdori_default_1",
                "variants": [
                    {
                        "id": row["id"],
                        "name": row["name"],
                        "themeCategory": row["theme_category"],
                        "tier": row["tier"],
                        "completedCount": counts.get(UNLOCK_KEYS[row["id"]], 0),
                        "requiredCount": REQUIRED_COUNTS[row["id"]],
                        # 이 캐릭터를 만나려면 어떤 테마의 퀘스트를 해야 하는지다. 테마와 상관없으면 빈 문자열이다.
                        "questTheme": UNLOCK_KEYS[row["id"]] if UNLOCK_KEYS[row["id"]] in THEME_CODES else "",
                        "unlockCondition": row["unlock_condition"],
                        "imageRef": row["image_ref"],
                        "detailImageRef": row["image_ref"].replace("_128.png", "_1024.png"),
                        "badgeImageRef": badge_artwork(row["theme_category"], row["tier"]),
                        "description": row["description"],
                        "rarity": row["rarity"],
                        "unlocked": row["unlocked_at"] is not None or row["id"] in FREE_VARIANT_IDS,
                        "unlockedAt": row["unlocked_at"],
                    }
                    for row in rows
                ],
            }

    def get_recommendation_profile(self, user_id: str) -> dict[str, Any]:
        """
        입력: 사용자 ID.
        출력: 추천 점수 계산에 사용할 완료 이력과 뱃지 진행도.
        역할: 거리와 선호도 외에 완료 카테고리, 미획득 뱃지, 다음 단계 보상을 반영한다.
        호출 예시: profile = repository.get_recommendation_profile(\"demo-user\")
        """
        with self._lock:
            # 변수 의미: 완료한 퀘스트의 카테고리별 횟수 row 목록이다.
            completion_rows = self._connection.execute(
                """
                SELECT COALESCE(uqi.quest_snapshot_json->>'category_code', rq.category_code) AS category_code,
                       COUNT(*) AS completion_count
                FROM quest_completions qc
                JOIN user_quest_instances uqi
                  ON uqi.id = qc.user_quest_instance_id AND uqi.user_id = qc.user_id
                LEFT JOIN reusable_quests rq ON rq.id = qc.reusable_quest_id
                WHERE qc.user_id = %s
                GROUP BY COALESCE(uqi.quest_snapshot_json->>'category_code', rq.category_code)
                """,
                (user_id,),
            ).fetchall()
            # 변수 의미: 카테고리별 완료 횟수다.
            completion_counts = {row["category_code"]: int(row["completion_count"]) for row in completion_rows}

            # 변수 의미: 뱃지 진행 row 목록이다.
            badge_rows = self._connection.execute(
                """
                SELECT bd.category_code, bd.tier, bd.required_xp,
                       COALESCE(ub.progress_xp, 0) AS progress_xp, ub.earned_at
                FROM badge_definitions bd
                LEFT JOIN user_badges ub ON ub.badge_definition_id = bd.id AND ub.user_id = %s
                ORDER BY bd.category_code, bd.tier
                """,
                (user_id,),
            ).fetchall()
            # 변수 의미: 카테고리별 다음 미획득 뱃지까지 남은 XP다.
            next_badge_remaining_xp: dict[str, int] = {}
            # 변수 의미: 이미 획득한 카테고리 코드 집합이다.
            earned_categories: set[str] = set()
            for row in badge_rows:
                if row["earned_at"] is not None:
                    earned_categories.add(row["category_code"])
                    continue
                next_badge_remaining_xp.setdefault(
                    row["category_code"],
                    max(0, int(row["required_xp"]) - int(row["progress_xp"])),
                )
            return {
                "completionCounts": completion_counts,
                "earnedCategories": sorted(earned_categories),
                "nextBadgeRemainingXp": next_badge_remaining_xp,
            }
