# DB 백업 파일을 서버 밖 Object Storage에 복사하고 보관 기간이 지난 파일을 지운다.
from __future__ import annotations

from datetime import datetime, timedelta
import os
from pathlib import Path
import re
import sys
import time
from typing import Any

from botocore.client import Config
import boto3

from questbook_api.settings import AppSettings, get_env, get_int_env


# 변수 의미: db-backup 컨테이너가 만드는 파일 이름이다. 이 모양이 아닌 파일은 올리지도 지우지도 않는다.
BACKUP_NAME = re.compile(r"questbook-(\d{8}-\d{6})\.dump")
# 변수 의미: 버킷 안에서 백업을 두는 위치다.
KEY_PREFIX = "db-backups/"
# 변수 의미: 새 백업이 있는지 다시 확인하는 간격이다.
CHECK_INTERVAL_SECONDS = 600


def backup_time(name: str) -> datetime | None:
    """
    입력: 파일 이름.
    출력: 이름에 적힌 백업 시각 또는 None.
    역할: 백업 파일만 골라내고 오래된 순서를 정한다.
    호출 예시: backup_time("questbook-20261224-030000.dump")
    """
    match = BACKUP_NAME.fullmatch(name)
    try:
        return datetime.strptime(match.group(1), "%Y%m%d-%H%M%S") if match else None
    except ValueError:
        return None


def expired_names(names: set[str], now: datetime, keep_days: int) -> set[str]:
    """
    입력: 백업 파일 이름들, 현재 시각, 보관 일수.
    출력: 지워도 되는 파일 이름.
    역할: 보관 기간이 지난 것만 고르되, 백업이 멈춘 경우에 대비해 가장 최근 파일은 항상 남긴다.
    호출 예시: expired_names({"questbook-20261101-030000.dump"}, datetime.now(), 30)
    """
    times = {name: created for name in names if (created := backup_time(name)) is not None}
    if not times:
        return set()
    newest = max(times, key=times.__getitem__)
    return {name for name, created in times.items() if name != newest and created < now - timedelta(days=keep_days)}


def remote_names(s3: Any, bucket: str) -> set[str]:
    """
    입력: S3 호환 클라이언트와 버킷 이름.
    출력: 버킷에 있는 백업 파일 이름.
    역할: 이미 올린 파일을 다시 올리지 않게 한다. 하루 한 개라 한 번 조회(1,000개)로 충분하다.
    호출 예시: names = remote_names(s3, "questbook-backup")
    """
    contents = s3.list_objects(Bucket=bucket, Prefix=KEY_PREFIX).get("Contents") or []
    return {name for item in contents if backup_time(name := item["Key"].removeprefix(KEY_PREFIX)) is not None}


def sync_backups(s3: Any, bucket: str, directory: Path, keep_days: int, now: datetime) -> list[str]:
    """
    입력: S3 호환 클라이언트, 버킷 이름, 백업 폴더, 보관 일수, 현재 시각.
    출력: 새로 올린 파일 이름.
    역할: 올리지 않은 백업을 올린 뒤, 기간이 지난 파일을 버킷과 서버에서 지운다.
    호출 예시: sync_backups(s3, "questbook-backup", Path("/backups"), 30, datetime.now())
    """
    local = {path.name for path in directory.iterdir() if path.is_file() and backup_time(path.name) is not None}
    remote = remote_names(s3, bucket)
    expired = expired_names(local | remote, now, keep_days)
    uploaded = sorted(local - remote - expired)
    for name in uploaded:
        with (directory / name).open("rb") as file:
            s3.put_object(Bucket=bucket, Key=f"{KEY_PREFIX}{name}", Body=file)
    for name in sorted(expired):
        if name in remote:
            s3.delete_object(Bucket=bucket, Key=f"{KEY_PREFIX}{name}")
        if name in local:
            (directory / name).unlink()
    return uploaded


def main() -> int:
    """
    입력: 환경 변수와 --once 인자.
    출력: 종료 코드.
    역할: 백업 버킷이 설정됐을 때만 주기적으로 복사한다. 실패하면 이유를 남기고 다음 차례에 다시 시도한다.
    호출 예시: python -m questbook_api.backup_upload --once
    """
    settings = AppSettings.from_env()
    bucket = get_env("QUESTBOOK_BACKUP_BUCKET_NAME")
    once = "--once" in sys.argv[1:]
    if not (bucket and settings.object_storage_access_key and settings.object_storage_secret_key):
        print("backup upload off: QUESTBOOK_BACKUP_BUCKET_NAME 또는 Object Storage 인증키가 없습니다.", flush=True)
        while not once:
            time.sleep(86400)
        return 1
    s3 = boto3.client(
        "s3",
        endpoint_url=settings.object_storage_endpoint_url,
        region_name=settings.object_storage_region_name,
        aws_access_key_id=settings.object_storage_access_key,
        aws_secret_access_key=settings.object_storage_secret_key,
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": settings.object_storage_addressing_style},
            # 최신 SDK가 덧붙이는 체크섬 전송 방식은 S3 호환 저장소가 거절할 수 있어 필요할 때만 쓴다.
            request_checksum_calculation="when_required",
            response_checksum_validation="when_required",
        ),
    )
    keep_days = get_int_env("QUESTBOOK_BACKUP_KEEP_DAYS", 30, 1, 3650)
    directory = Path(os.environ.get("QUESTBOOK_BACKUP_DIR", "/backups"))
    while True:
        try:
            for name in sync_backups(s3, bucket, directory, keep_days, datetime.now()):
                print(f"backup uploaded: {name}", flush=True)
            failed = False
        except Exception as error:  # 어떤 실패든 멈추지 않고 다음 차례에 다시 시도한다.
            print(f"backup upload failed: {type(error).__name__}: {error}", file=sys.stderr, flush=True)
            failed = True
        if once:
            return 1 if failed else 0
        time.sleep(CHECK_INTERVAL_SECONDS)


if __name__ == "__main__":
    raise SystemExit(main())
