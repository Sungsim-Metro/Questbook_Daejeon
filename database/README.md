# 데이터베이스 디렉토리

PostgreSQL 마이그레이션과 기준 데이터를 보관한다. baseline 스키마는 PostgreSQL 방언과 네이티브 타입(`TIMESTAMPTZ`, `BOOLEAN`, `JSONB`) 기준으로 관리한다.

- `migrations/`: 사용자, 선호도, 퀘스트, 뱃지, 수첩, 파트너, 리워드 PostgreSQL 스키마 변경
- `seeds/`: `Category`, `BadgeDefinition`, `GgumdoriVariant` 같은 기준 데이터

로컬 개발 DB에 직접 적용할 때는 compose 스택을 실행한 뒤 다음 명령을 사용한다. 신규 DB는 번호 순서대로 `001_baseline_schema.sql`, `002_adventure_note_entries.sql`, `003_user_preferences.sql`을 적용한다. 추가 마이그레이션은 멱등 변경이므로 최신 `001`을 적용한 신규 DB에도 안전하게 다시 적용할 수 있다.

```bash
docker compose up -d postgres redis
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;"'
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/migrations/001_baseline_schema.sql
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/migrations/002_adventure_note_entries.sql
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/migrations/003_user_preferences.sql
```

기존 데이터가 있는 DB에는 `public` 스키마를 삭제하지 않는다. 먼저 백업한 뒤 `002`만 적용한다. 이 마이그레이션은 기존 수첩 행의 유형을 `diary`로, 제목과 본문을 빈 문자열로 보정하며, 사용자가 아직 글을 저장하지 않은 기록의 `entry_updated_at`은 `NULL`로 유지한다.

```bash
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/migrations/002_adventure_note_entries.sql
```

`001_baseline_schema.sql`의 `CREATE TABLE IF NOT EXISTS`만 다시 실행하면 기존 테이블에 새 컬럼이 추가되지 않는다. 앱 API 기동 시 `QuestbookRepository.initialize()`가 실행 코드에 내장된 호환 스키마를 보완하지만, 운영 배포에서는 코드 배포 전에 `002`를 명시적으로 적용하고 결과를 확인한다.

한국관광공사 OpenAPI 원본 응답 전체, API Key, access token, secret 값은 이 디렉토리에 넣지 않는다.

## 관심사 설정 마이그레이션

`003_user_preferences.sql`은 `preferences.categories_set_at`을 추가해 직접 설정한 관심사를 구분한다. 기존 관심사 배열은 변경하지 않는다. 기존 운영 DB는 스키마를 삭제하지 않고 다음 변경만 적용한다.

```bash
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/migrations/003_user_preferences.sql
```

`008_traveler_profile.sql`은 취향 조사에서 고른 스타일, 나이대, 배려할 점, 이동 조건을 담는 `preferences.traveler_json`을 추가한다. 기존 행은 빈 객체로 두어 이전과 같은 추천을 받는다. 앱 시작 때도 같은 열을 만들므로 따로 실행하지 않아도 된다.

앱 API 시작 시에도 내장 스키마가 같은 컬럼을 멱등 추가한다. 현재 루트 Compose의 app/web은 이미지에 소스를 포함하므로 코드 반영에는 `docker compose up -d --build app web`이 필요하다. `uv` 개발 실행은 프로세스를 다시 시작한다.
## main UI 통합의 마이그레이션 범위

현재 서버는 기존 카테고리 XP 보상을 유지한다. 사용자 관심사와 카탈로그 스냅샷은 `003_user_preferences.sql`, `004_quest_catalog.sql`, 일본어·중국어 장소명은 `005_place_name_localizations.sql` 및 저장소 초기화 코드로 관리한다. 서버 시작 시 초기화 적용 경로와 배포 순서는 [카탈로그 운영 문서](../docs/quest-catalog-operations.md)를 따른다.

main에 있던 퀘스트별 고유 보상 SQL은 `proposals/quest_reward_pairs_v2.sql`로 이동했다. 기존 003 관심사 마이그레이션과 번호가 겹치고 현재 보상 정책과도 다르므로, 일반 마이그레이션 실행 목록에 포함하지 않는다.
