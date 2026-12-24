# 백업 복사와 보관 기간 삭제가 백업 파일만 건드리는지 검증한다.
from __future__ import annotations

from datetime import datetime
from pathlib import Path
import sys

APP_API_SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(APP_API_SRC))

from questbook_api.backup_upload import KEY_PREFIX, expired_names, sync_backups

NOW = datetime(2026, 12, 24, 4, 0, 0)
OLD, RECENT, TODAY = (f"questbook-{day}-030000.dump" for day in ("20261101", "20261210", "20261224"))


class FakeBucket:
    def __init__(self, *keys: str) -> None:
        self.objects = {key: b"" for key in keys}

    def list_objects(self, Bucket: str, Prefix: str) -> dict[str, object]:
        return {"Contents": [{"Key": key} for key in self.objects if key.startswith(Prefix)]}

    def put_object(self, Bucket: str, Key: str, Body: object) -> None:
        self.objects[Key] = Body.read()

    def delete_object(self, Bucket: str, Key: str) -> None:
        del self.objects[Key]


def test_uploads_missing_backups_and_deletes_only_expired_backups(tmp_path: Path) -> None:
    for name in (OLD, RECENT, TODAY, "in-progress.tmp", ".gitignore"):
        (tmp_path / name).write_bytes(name.encode())
    bucket = FakeBucket(f"{KEY_PREFIX}{OLD}", f"{KEY_PREFIX}{RECENT}", f"{KEY_PREFIX}memo.txt", "users/usr_x/1.jpg")

    assert sync_backups(bucket, "b", tmp_path, 30, NOW) == [TODAY]
    assert bucket.objects[f"{KEY_PREFIX}{TODAY}"] == TODAY.encode()
    assert set(bucket.objects) == {f"{KEY_PREFIX}{RECENT}", f"{KEY_PREFIX}{TODAY}", f"{KEY_PREFIX}memo.txt", "users/usr_x/1.jpg"}
    assert {path.name for path in tmp_path.iterdir()} == {RECENT, TODAY, "in-progress.tmp", ".gitignore"}
    assert sync_backups(bucket, "b", tmp_path, 30, NOW) == []


def test_newest_backup_is_kept_even_when_backups_stopped_long_ago() -> None:
    assert expired_names({OLD, "questbook-20261001-030000.dump"}, NOW, 30) == {"questbook-20261001-030000.dump"}
    assert expired_names({"memo.txt", "questbook-99999999-000000.dump"}, NOW, 30) == set()
