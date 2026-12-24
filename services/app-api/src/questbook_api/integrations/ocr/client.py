# NCP CLOVA OCR 호출과 응답 텍스트 정규화를 담당한다.
from __future__ import annotations

import base64
import json
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from uuid import uuid4

from questbook_api.settings import AppSettings


# 변수 의미: Questbook OCR 연동에 필요한 환경 변수 이름 목록이다.
REQUIRED_OCR_ENV = ["NCP_CLOVA_OCR_INVOKE_URL", "NCP_CLOVA_OCR_SECRET_KEY"]
def extract_text_lines(ocr_payload: dict[str, Any]) -> list[str]:
    """
    입력: CLOVA OCR 원본 응답 JSON.
    출력: 인식된 텍스트 라인 목록.
    역할: images[].fields[].inferText 낱말을 lineBreak까지 한 줄로 이어, "합계"와 금액을 같은 줄에 둔다.
    호출 예시: lines = extract_text_lines(payload)
    """
    # 변수 의미: 추출한 OCR 텍스트 라인 목록이다.
    lines: list[str] = []
    for image in ocr_payload.get("images", []):
        if not isinstance(image, dict):
            continue
        # 변수 의미: 아직 줄이 끝나지 않은 낱말 목록이다.
        words: list[str] = []
        for field in image.get("fields", []):
            if not isinstance(field, dict):
                continue
            words.append(str(field.get("inferText") or "").strip())
            if field.get("lineBreak", True):
                lines.append(" ".join(filter(None, words)))
                words = []
        lines.append(" ".join(filter(None, words)))
    return list(filter(None, lines))


class OcrClient:
    """
    입력: 앱 설정.
    출력: NCP CLOVA OCR 호출 클라이언트.
    역할: OCR secret을 서버에만 보관하고 사진에서 텍스트를 추출한다.
    호출 예시: client = OcrClient(settings)
    """

    def __init__(self, settings: AppSettings) -> None:
        """
        입력: 앱 설정.
        출력: 없음.
        역할: OCR 접속 설정을 보관한다.
        호출 예시: client = OcrClient(settings)
        """
        # 변수 의미: 앱 API 실행 설정이다.
        self.settings = settings

    def is_configured(self) -> bool:
        """
        입력: 없음.
        출력: OCR 필수 설정 완료 여부.
        역할: Invoke URL과 Secret Key가 모두 준비됐는지 확인한다.
        호출 예시: if client.is_configured(): ...
        """
        return bool(self.settings.ocr_invoke_url and self.settings.ocr_secret_key)

    def status(self) -> dict[str, Any]:
        """
        입력: 없음.
        출력: 비밀 값을 제외한 OCR 설정 상태.
        역할: 헬스체크와 프런트 설정 확인에서 secret 노출 없이 준비 상태를 보여준다.
        호출 예시: payload = client.status()
        """
        # 변수 의미: 아직 채워지지 않은 필수 환경 변수 이름 목록이다.
        missing_env = [
            name
            for name, value in {
                "NCP_CLOVA_OCR_INVOKE_URL": self.settings.ocr_invoke_url,
                "NCP_CLOVA_OCR_SECRET_KEY": self.settings.ocr_secret_key,
            }.items()
            if not value
        ]
        return {
            "configured": self.is_configured(),
            "provider": "ncp_clova_ocr",
            "invokeUrlConfigured": bool(self.settings.ocr_invoke_url),
            "secretKeyConfigured": bool(self.settings.ocr_secret_key),
            "language": self.settings.ocr_language,
            "timeoutSeconds": self.settings.ocr_timeout_seconds,
            "requiredEnv": REQUIRED_OCR_ENV,
            "missingEnv": missing_env,
        }

    def extract_text(self, image: bytes, image_format: str) -> str:
        """
        입력: 이미지 바이트, 형식("jpg" 또는 "png").
        출력: 줄바꿈으로 이은 인식 글자. 못 읽었으면 빈 문자열.
        역할: 사진을 저장소에 남기지 않고 CLOVA OCR에 바로 보내 글자를 읽는다.
        호출 예시: text = client.extract_text(image, "jpg")
        """
        if not self.is_configured():
            raise RuntimeError("NCP CLOVA OCR is not configured.")

        # 변수 의미: CLOVA OCR JSON 요청 본문이다.
        request_payload = {
            "version": "V2",
            "requestId": uuid4().hex,
            "timestamp": int(time.time() * 1000),
            "lang": self.settings.ocr_language,
            "images": [
                {"format": image_format, "name": "quest_receipt", "data": base64.b64encode(image).decode("ascii")}
            ],
        }
        # 변수 의미: OCR 상위 요청 객체다.
        request = Request(
            self.settings.ocr_invoke_url,
            data=json.dumps(request_payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json; charset=utf-8",
                "X-OCR-SECRET": self.settings.ocr_secret_key,
            },
            method="POST",
        )

        try:
            with urlopen(request, timeout=self.settings.ocr_timeout_seconds) as response:
                # 변수 의미: OCR API 응답 JSON 바이트다.
                response_body = response.read()
        except HTTPError as error:
            # 변수 의미: OCR API가 반환한 안전한 HTTP 상태 코드다.
            raise RuntimeError(f"OCR upstream returned HTTP {error.code}.") from error
        except URLError as error:
            raise RuntimeError(f"OCR upstream request failed: {error.reason}") from error

        try:
            # 변수 의미: 파싱된 OCR API 응답 본문이다.
            ocr_payload = json.loads(response_body.decode("utf-8"))
        except json.JSONDecodeError as error:
            raise RuntimeError("OCR upstream returned invalid JSON.") from error

        return "\n".join(extract_text_lines(ocr_payload))
