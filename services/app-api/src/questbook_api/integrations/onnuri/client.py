# 전국 온누리상품권 가맹점 목록을 공공데이터포털 API에서 받아 대전 가맹점만 남긴다.
from __future__ import annotations

from threading import Event
from typing import Any

from questbook_api.domain.onnuri import OnnuriDirectory, OnnuriMerchant, read_district
from questbook_api.integrations.ontong.client import OntongApiError, fetch_dataset


# 변수 의미: 공공데이터포털의 "소상공인시장진흥공단_전국 온누리상품권 가맹점 현황" 번호다.
DATASET_NAMESPACE = "3060079/v1"


def read_merchant(row: dict[str, Any]) -> OnnuriMerchant | None:
    """
    입력: 가맹점 목록의 한 행.
    출력: 대전 가맹점. 다른 지역이면 None.
    역할: "소속 시장명(또는 상점가)"처럼 설명이 붙은 열 이름은 앞부분만 비교한다.
    호출 예시: merchant = read_merchant(row)
    """
    def value(prefix: str) -> str:
        return next((str(item or "").strip() for name, item in row.items() if name.replace(" ", "").startswith(prefix)), "")

    address = value("주소")
    if not read_district(address):
        return None
    return OnnuriMerchant(
        value("가맹점명"), address, value("소속시장명"),
        value("지류형").upper() == "Y", value("디지털형").upper() == "Y",
    )


def fetch_onnuri_directory(service_key: str, stop_event: Event | None = None) -> OnnuriDirectory | None:
    """
    입력: 공공데이터포털 서비스 키, 종료 이벤트.
    출력: 대전 가맹점 색인. 키가 없으면 None. 끝까지 받지 못하면 OntongApiError.
    역할: 열 이름이 바뀌어 한 곳도 읽지 못했을 때 기존 표시를 모두 지우지 않도록 오류로 본다.
    호출 예시: directory = fetch_onnuri_directory(os.getenv("TOURAPI_SERVICE_KEY", ""))
    """
    fetched = fetch_dataset(DATASET_NAMESPACE, service_key, read_merchant, stop_event)
    if fetched is None:
        return None
    as_of, merchants = fetched
    directory = OnnuriDirectory.from_merchants(as_of, merchants)
    if not directory.by_address and not directory.by_market:
        raise OntongApiError("no daejeon rows")
    return directory
