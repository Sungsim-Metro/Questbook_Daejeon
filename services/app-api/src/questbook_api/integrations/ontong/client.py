# 대전시 온통대전 가맹점 목록을 공공데이터포털 API(odcloud)에서 받는다.
#
# 분기마다 자료가 새 주소(uddi)로 올라오므로, 명세에서 기준일이 가장 최근인 주소를 찾아 쓴다.
from __future__ import annotations

from collections.abc import Callable
import json
import re
from threading import Event
from typing import Any, TypeVar
from urllib.parse import urlencode
from urllib.request import urlopen

from questbook_api.domain.ontong import OntongDirectory
from questbook_api.integrations.tourapi.client import normalize_service_key


# 변수 의미: 공공데이터포털의 "대전광역시_온통대전 가맹점 정보" 번호다.
DATASET_NAMESPACE = "15178402/v1"
# 변수 의미: 자료 주소 목록이 들어 있는 명세다. 인증 없이 읽는다.
SPEC_ENDPOINT = "https://infuser.odcloud.kr/oas/docs"
DATA_ENDPOINT = "https://api.odcloud.kr/api"
UPSTREAM_TIMEOUT_SECONDS = 15
# 변수 의미: 한 번에 받을 행 수다. 약 9만 행을 100번 안쪽의 호출로 받는다.
PAGE_SIZE = 1000
# 변수 의미: 응답이 이상할 때 끝없이 호출하지 않도록 막는 최대 쪽수다.
MAX_PAGES = 500

Row = TypeVar("Row")


class OntongApiError(RuntimeError):
    """
    입력: 고정된 안내 문구.
    출력: 가맹점 목록을 끝까지 받지 못했음을 알리는 예외.
    역할: 인증키가 든 요청 주소가 예외 문구로 새지 않게 한다.
    호출 예시: raise OntongApiError("incomplete rows")
    """


def _read_json(url: str) -> dict[str, Any]:
    """
    입력: 요청 주소.
    출력: JSON 객체.
    역할: 통신과 해석 오류를 주소가 없는 예외 하나로 바꾼다.
    호출 예시: spec = _read_json(SPEC_ENDPOINT)
    """
    try:
        with urlopen(url, timeout=UPSTREAM_TIMEOUT_SECONDS) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (OSError, ValueError):
        raise OntongApiError("request failed") from None
    if not isinstance(payload, dict):
        raise OntongApiError("unexpected response")
    return payload


def find_latest_path(spec: dict[str, Any]) -> tuple[str, str]:
    """
    입력: 자료 명세.
    출력: (자료 경로, 기준일 YYYY-MM-DD).
    역할: "..._20261106"처럼 요약 끝에 붙은 기준일이 가장 최근인 자료를 고른다.
    호출 예시: path, as_of = find_latest_path(spec)
    """
    found = [
        (matched[1], path)
        for path, methods in (spec.get("paths") or {}).items()
        if (matched := re.search(r"(20\d{6})\s*$", str(methods.get("get", {}).get("summary", ""))))
    ]
    if not found:
        raise OntongApiError("no dated dataset")
    day, path = max(found)
    return path, f"{day[:4]}-{day[4:6]}-{day[6:]}"


def fetch_dataset(
    namespace: str, service_key: str, read_row: Callable[[dict[str, Any]], Row | None], stop_event: Event | None = None,
) -> tuple[str, list[Row]] | None:
    """
    입력: 자료 번호, 공공데이터포털 서비스 키, 필요한 값만 고르는 함수(뺄 행은 None), 종료 이벤트.
    출력: (기준일, 고른 행 목록). 키가 없으면 None. 끝까지 받지 못하면 OntongApiError.
    역할: 일부만 받은 목록으로 가맹점 표시를 지우지 않도록 전체를 받았을 때만 돌려준다.
    호출 예시: fetched = fetch_dataset("15178402/v1", key, read_row)
    """
    key = normalize_service_key(service_key)
    if not key:
        return None
    path, as_of = find_latest_path(_read_json(f"{SPEC_ENDPOINT}?{urlencode({'namespace': namespace})}"))
    rows: list[Row] = []
    # 변수 의미: 고르기 전 기준으로 지금까지 받은 행 수다.
    received = 0
    for page in range(1, MAX_PAGES + 1):
        if stop_event is not None and stop_event.is_set():
            raise OntongApiError("cancelled")
        query = urlencode({"page": page, "perPage": PAGE_SIZE, "returnType": "JSON", "serviceKey": key})
        payload = _read_json(f"{DATA_ENDPOINT}{path}?{query}")
        items, total = payload.get("data"), payload.get("totalCount")
        if not isinstance(items, list) or not isinstance(total, int) or total < 1:
            raise OntongApiError("unexpected response")
        received += len(items)
        rows.extend(row for item in items if (row := read_row(item)) is not None)
        if received >= total:
            return as_of, rows
        if not items:
            break
    raise OntongApiError("incomplete rows")


def fetch_ontong_directory(service_key: str, stop_event: Event | None = None) -> OntongDirectory | None:
    """
    입력: 공공데이터포털 서비스 키, 종료 이벤트.
    출력: 가맹점 색인. 키가 없으면 None. 끝까지 받지 못하면 OntongApiError.
    역할: 온통대전 가맹점의 상호와 주소만 골라 색인으로 만든다.
    호출 예시: directory = fetch_ontong_directory(os.getenv("TOURAPI_SERVICE_KEY", ""))
    """
    fetched = fetch_dataset(
        DATASET_NAMESPACE, service_key,
        lambda item: (str(item.get("가맹점명") or ""), str(item.get("주소") or "")), stop_event,
    )
    return None if fetched is None else OntongDirectory.from_rows(*fetched)
