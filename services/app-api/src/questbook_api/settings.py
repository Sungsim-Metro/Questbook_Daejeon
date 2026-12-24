# Questbook 앱 API의 실행 설정과 dotenv 로딩을 담당한다.
from __future__ import annotations

from dataclasses import dataclass
import os
from pathlib import Path
from urllib.parse import urlparse


# 변수 의미: 저장소 루트 경로다.
REPOSITORY_ROOT = Path(__file__).resolve().parents[4]
# 변수 의미: 앱 API 서비스 루트 경로다.
SERVICE_ROOT = Path(__file__).resolve().parents[2]
# 변수 의미: 저장소 공통 dotenv 파일 경로다.
ROOT_DOTENV_PATH = REPOSITORY_ROOT / ".env"
# 변수 의미: 앱 API 전용 dotenv 파일 경로다.
SERVICE_DOTENV_PATH = SERVICE_ROOT / ".env"
# 변수 의미: 로컬 개발에서만 허용할 baseline JWT 기본 서명 키다.
DEFAULT_JWT_SECRET = "questbook-local-dev-secret-change-before-deploy"
# 변수 의미: 배포와 실제 OAuth 사용에서 금지할 알려진 약한 JWT 서명 키들이다.
WEAK_JWT_SECRETS = {DEFAULT_JWT_SECRET, "change_this_local_dev_secret_before_deploy", ""}


def load_dotenv_file(path: Path) -> dict[str, str]:
    """
    입력: dotenv 파일 경로.
    출력: 파싱된 환경 변수 딕셔너리.
    역할: 주석과 빈 줄을 제외하고 KEY=VALUE 형식만 읽는다.
    호출 예시: values = load_dotenv_file(ROOT_DOTENV_PATH)
    """
    # 변수 의미: 파일에서 읽은 환경 변수 값이다.
    values: dict[str, str] = {}
    if not path.exists():
        return values

    # 변수 의미: dotenv 파일의 전체 텍스트다.
    dotenv_text = path.read_text(encoding="utf-8")
    for raw_line in dotenv_text.splitlines():
        # 변수 의미: 앞뒤 공백을 제거한 한 줄이다.
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        # 변수 의미: 분리된 환경 변수 이름과 원본 값이다.
        key, raw_value = line.split("=", 1)
        # 변수 의미: 정규화된 환경 변수 이름이다.
        normalized_key = key.strip()
        # 변수 의미: 따옴표를 제거한 환경 변수 값이다.
        normalized_value = raw_value.strip().strip("'").strip('"')
        values[normalized_key] = normalized_value
    return values


def get_env(name: str, default: str = "") -> str:
    """
    입력: 환경 변수 이름과 기본값.
    출력: 실제 환경 변수, 서비스 dotenv, 루트 dotenv, 기본값 순서로 확인한 값.
    역할: secret 값을 출력하지 않고 설정 값을 한곳에서 조회한다.
    호출 예시: port = int(get_env("QUESTBOOK_APP_API_PORT", "8100"))
    """
    # 변수 의미: 앱 API 전용 dotenv에서 읽은 값이다.
    service_values = load_dotenv_file(SERVICE_DOTENV_PATH)
    # 변수 의미: 저장소 루트 dotenv에서 읽은 값이다.
    root_values = load_dotenv_file(ROOT_DOTENV_PATH)
    return os.environ.get(name, service_values.get(name, root_values.get(name, default))).strip()


def get_int_env(name: str, default: int, minimum: int, maximum: int) -> int:
    """
    입력: 환경 변수 이름, 기본값, 최솟값, 최댓값.
    출력: 범위 안으로 보정한 정수 설정값.
    역할: 포트와 TTL 같은 숫자 설정을 안전하게 읽는다.
    호출 예시: ttl = get_int_env("QUESTBOOK_CACHE_TTL_SECONDS", 1800, 60, 86400)
    """
    try:
        # 변수 의미: 파싱된 정수 환경 변수 값이다.
        parsed_value = int(get_env(name, str(default)))
    except ValueError:
        return default
    return max(minimum, min(maximum, parsed_value))


def normalize_public_base_url(raw_value: str, default: str = "http://localhost:8000") -> str:
    """
    입력: 환경 변수에서 읽은 OAuth 공개 origin 후보와 기본값.
    출력: 검증된 공개 origin 문자열.
    역할: redirect_uri 조립에 path/query/fragment가 섞이지 않게 한다.
    호출 예시: base_url = normalize_public_base_url(get_env("QUESTBOOK_PUBLIC_BASE_URL"))
    """
    # 변수 의미: 비어 있으면 대체할 원본 공개 origin 후보 값이다.
    candidate = (raw_value or default).strip().rstrip("/")
    # 변수 의미: 파싱한 공개 origin URL이다.
    parsed_url = urlparse(candidate)
    if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
        raise ValueError("QUESTBOOK_PUBLIC_BASE_URL must be an absolute http(s) origin.")
    if parsed_url.path or parsed_url.params or parsed_url.query or parsed_url.fragment:
        raise ValueError("QUESTBOOK_PUBLIC_BASE_URL must not include path, query, or fragment.")
    return candidate


def normalize_object_storage_endpoint_url(
    raw_value: str,
    default: str = "https://kr.object.ncloudstorage.com",
) -> str:
    """
    입력: 환경 변수에서 읽은 Object Storage 엔드포인트 후보와 기본값.
    출력: 검증된 Object Storage 엔드포인트 origin 문자열.
    역할: S3 호환 SDK에 path/query/fragment가 섞인 엔드포인트가 전달되지 않게 한다.
    호출 예시: endpoint = normalize_object_storage_endpoint_url(get_env("NCP_OBJECT_STORAGE_ENDPOINT_URL"))
    """
    # 변수 의미: 비어 있으면 대체할 Object Storage endpoint 후보 값이다.
    candidate = (raw_value or default).strip().rstrip("/")
    # 변수 의미: 파싱한 Object Storage endpoint URL이다.
    parsed_url = urlparse(candidate)
    if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
        raise ValueError("NCP_OBJECT_STORAGE_ENDPOINT_URL must be an absolute http(s) origin.")
    if parsed_url.path or parsed_url.params or parsed_url.query or parsed_url.fragment:
        raise ValueError("NCP_OBJECT_STORAGE_ENDPOINT_URL must not include path, query, or fragment.")
    return candidate


def normalize_object_storage_addressing_style(raw_value: str, default: str = "path") -> str:
    """
    입력: S3 addressing style 환경 변수와 기본값.
    출력: botocore Config에 전달할 addressing style.
    역할: NCP Object Storage 호환성을 위해 허용된 style만 사용한다.
    호출 예시: style = normalize_object_storage_addressing_style("path")
    """
    # 변수 의미: 소문자로 정규화한 addressing style 후보 값이다.
    candidate = (raw_value or default).strip().lower()
    return candidate if candidate in {"path", "virtual"} else default


@dataclass(frozen=True)
class AppSettings:
    """
    입력: 없음.
    출력: 앱 API 실행에 필요한 설정 값 묶음.
    역할: 서버, DB, 외부 API, 캐시 설정을 명시적으로 전달한다.
    호출 예시: settings = AppSettings.from_env()
    """

    # 변수 의미: 앱 API 바인드 호스트다.
    host: str
    # 변수 의미: 앱 API 바인드 포트다.
    port: int
    # 변수 의미: PostgreSQL 데이터베이스 접속 URL이다.
    database_url: str
    # 변수 의미: Redis 캐시 접속 URL이다.
    redis_url: str
    # 변수 의미: TourAPI 임시 캐시 TTL 초 단위 값이다.
    cache_ttl_seconds: int
    # 변수 의미: 한국관광공사 OpenAPI 서비스 키다.
    tourapi_service_key: str
    # 변수 의미: NAVER Maps Dynamic Map용 공개 Key ID다.
    naver_maps_key_id: str
    # 변수 의미: NAVER Maps REST API 비밀 키다.
    naver_maps_key: str
    # 변수 의미: Gemini API 비밀 키다.
    gemini_api_key: str
    # 변수 의미: baseline stateless access token 서명 키다.
    jwt_secret: str
    # 변수 의미: OAuth 콜백 redirect_uri의 기준 origin이다.
    public_base_url: str
    # 변수 의미: 네이버 로그인 OAuth client ID다.
    naver_oauth_client_id: str
    # 변수 의미: 네이버 로그인 OAuth client secret이다.
    naver_oauth_client_secret: str
    # 변수 의미: 구글 로그인 OAuth client ID다.
    google_oauth_client_id: str
    # 변수 의미: 구글 로그인 OAuth client secret이다.
    google_oauth_client_secret: str
    # 변수 의미: NCP Object Storage S3 호환 API 엔드포인트다.
    object_storage_endpoint_url: str = "https://kr.object.ncloudstorage.com"
    # 변수 의미: NCP Object Storage 리전 이름이다.
    object_storage_region_name: str = "kr-standard"
    # 변수 의미: Questbook 사진 증빙을 저장할 비공개 버킷 이름이다.
    object_storage_bucket_name: str = ""
    # 변수 의미: Object Storage 접근용 API Access Key ID다.
    object_storage_access_key: str = ""
    # 변수 의미: Object Storage 접근용 API Secret Key다.
    object_storage_secret_key: str = ""
    # 변수 의미: presigned 업로드와 다운로드 URL 만료 시간 초 단위 값이다.
    object_storage_presigned_url_ttl_seconds: int = 600
    # 변수 의미: 브라우저 직접 업로드에서 허용할 최대 파일 크기 바이트 값이다.
    object_storage_max_upload_bytes: int = 10 * 1024 * 1024
    # 변수 의미: S3 호환 요청의 bucket addressing style이다.
    object_storage_addressing_style: str = "path"
    # 변수 의미: NCP CLOVA OCR API Gateway Invoke URL이다.
    ocr_invoke_url: str = ""
    # 변수 의미: NCP CLOVA OCR API Secret Key다.
    ocr_secret_key: str = ""
    # 변수 의미: OCR 인식 언어 설정이다.
    ocr_language: str = "ko"
    # 변수 의미: OCR 상위 요청 제한 시간 초 단위 값이다.
    ocr_timeout_seconds: int = 8
    # 변수 의미: Google Cloud Translation API 키다.
    google_translate_api_key: str = ""
    # 변수 의미: Google Cloud Translation 요청 제한 시간 초 단위 값이다.
    translation_timeout_seconds: int = 8
    # 변수 의미: 번역 결과 캐시 TTL 초 단위 값이다. 기본 30일이다.
    translation_cache_ttl_seconds: int = 2592000
    # 변수 의미: NAVER API HUB(지역검색) Client ID다.
    naver_api_hub_key_id: str = ""
    # 변수 의미: NAVER API HUB(지역검색) Client Secret이다.
    naver_api_hub_key: str = ""
    # 변수 의미: 기상청 단기예보(getVilageFcst) 서비스 키다. 비어 있으면 /api/weather가
    # 항상 unavailable로 응답한다.
    kma_weather_service_key: str = ""
    # 변수 의미: 기상청 API허브(apihub.kma.go.kr) 인증키다. 위 키 대신 쓸 수 있고, 둘 다 있으면 이 키를 쓴다.
    kma_apihub_auth_key: str = ""
    # 변수 의미: 장소 쇼츠 검색용 YouTube Data API 키다. 비어 있으면 화면에 검색 링크만 보인다.
    youtube_api_key: str = ""
    # 변수 의미: 카카오맵 장소 페이지를 찾는 카카오 REST API 키다. 비어 있으면 카카오맵 후기 단추가 숨는다.
    kakao_rest_api_key: str = ""
    # 변수 의미: 타슈 Open API 인증키다. 비어 있으면 CityBikes 공개 자료로 대여소를 보여 준다.
    tashu_api_token: str = ""
    # 변수 의미: 닉네임 단계에서 이 값을 입력하면 모든 꿈돌이·뱃지가 해금된 격리 테스트 계정으로
    # 전환한다. 비어 있으면 기능이 꺼진다. 저장소에 올라가지 않는 서버 .env에만 둔다.
    test_account_nickname: str = ""
    # 변수 의미: 닉네임 단계에서 입력하거나 주소에 ?review=로 붙이면 심사용 계정으로 전환하는 값이다.
    # 이 계정은 빈 도감으로 시작하고, 고른 장소에 도착한 것으로 처리된다. 비어 있으면 기능이 꺼진다.
    review_account_code: str = ""
    # 변수 의미: 공모전 등록란에 적어 심사하는 사람에게 주는 아이디와 비밀번호다. 이것으로 로그인하면 심사용 계정이 된다.
    # 둘 가운데 하나라도 비어 있으면 기능이 꺼진다.
    review_login_id: str = ""
    review_login_password: str = ""
    # 변수 의미: 팀원이 미리 써 보는 아이디와 비밀번호다. 심사용 계정과 똑같이 움직이고 기록만 따로 남는다.
    team_login_id: str = ""
    team_login_password: str = ""

    @classmethod
    def from_env(cls) -> "AppSettings":
        """
        입력: 없음.
        출력: 환경 변수에서 구성한 AppSettings.
        역할: baseline 앱 API의 기본 실행 설정을 만든다.
        호출 예시: settings = AppSettings.from_env()
        """
        # 변수 의미: baseline stateless access token 서명 키다.
        jwt_secret = get_env("QUESTBOOK_JWT_SECRET", DEFAULT_JWT_SECRET)
        # 변수 의미: 네이버 OAuth client ID다.
        naver_oauth_client_id = get_env("NAVER_OAUTH_CLIENT_ID")
        # 변수 의미: 네이버 OAuth client secret이다.
        naver_oauth_client_secret = get_env("NAVER_OAUTH_CLIENT_SECRET")
        # 변수 의미: 구글 OAuth client ID다.
        google_oauth_client_id = get_env("GOOGLE_OAUTH_CLIENT_ID")
        # 변수 의미: 구글 OAuth client secret이다.
        google_oauth_client_secret = get_env("GOOGLE_OAUTH_CLIENT_SECRET")
        # 변수 의미: 실제 OAuth 로그인이 설정되어 있는지 여부다.
        oauth_configured = bool(
            naver_oauth_client_id
            or naver_oauth_client_secret
            or google_oauth_client_id
            or google_oauth_client_secret
        )
        # 변수 의미: 앱 API 바인드 호스트다.
        host = get_env("QUESTBOOK_APP_API_HOST", "127.0.0.1")
        # 변수 의미: 로컬 개발 바인드 여부다.
        is_local_host = host in {"127.0.0.1", "localhost", "::1"}
        # 변수 의미: JWT 서명 키가 배포 또는 OAuth 사용에 충분히 강한지 여부다.
        weak_jwt_secret = jwt_secret in WEAK_JWT_SECRETS or len(jwt_secret) < 32
        if weak_jwt_secret and (oauth_configured or not is_local_host):
            raise ValueError("QUESTBOOK_JWT_SECRET must be set to a strong value before enabling login.")

        return cls(
            host=host,
            port=get_int_env("QUESTBOOK_APP_API_PORT", 8100, 1, 65535),
            database_url=get_env(
                "QUESTBOOK_DATABASE_URL",
                "postgresql://questbook:questbook_local_password@127.0.0.1:5432/questbook",
            ),
            redis_url=get_env("QUESTBOOK_REDIS_URL", "redis://127.0.0.1:6379/0"),
            cache_ttl_seconds=get_int_env("QUESTBOOK_CACHE_TTL_SECONDS", 1800, 60, 86400),
            tourapi_service_key=get_env("TOURAPI_SERVICE_KEY"),
            naver_maps_key_id=get_env("NAVER_MAPS_API_KEY_ID"),
            naver_maps_key=get_env("NAVER_MAPS_API_KEY"),
            gemini_api_key=get_env("GEMINI_API_KEY"),
            jwt_secret=jwt_secret,
            public_base_url=normalize_public_base_url(get_env("QUESTBOOK_PUBLIC_BASE_URL")),
            naver_oauth_client_id=naver_oauth_client_id,
            naver_oauth_client_secret=naver_oauth_client_secret,
            google_oauth_client_id=google_oauth_client_id,
            google_oauth_client_secret=google_oauth_client_secret,
            object_storage_endpoint_url=normalize_object_storage_endpoint_url(
                get_env("NCP_OBJECT_STORAGE_ENDPOINT_URL", "https://kr.object.ncloudstorage.com")
            ),
            object_storage_region_name=get_env("NCP_OBJECT_STORAGE_REGION_NAME", "kr-standard") or "kr-standard",
            object_storage_bucket_name=get_env("NCP_OBJECT_STORAGE_BUCKET_NAME"),
            object_storage_access_key=get_env("NCP_OBJECT_STORAGE_ACCESS_KEY"),
            object_storage_secret_key=get_env("NCP_OBJECT_STORAGE_SECRET_KEY"),
            object_storage_presigned_url_ttl_seconds=get_int_env(
                "NCP_OBJECT_STORAGE_PRESIGNED_URL_TTL_SECONDS",
                600,
                60,
                3600,
            ),
            object_storage_max_upload_bytes=get_int_env(
                "NCP_OBJECT_STORAGE_MAX_UPLOAD_BYTES",
                10 * 1024 * 1024,
                1,
                100 * 1024 * 1024,
            ),
            object_storage_addressing_style=normalize_object_storage_addressing_style(
                get_env("NCP_OBJECT_STORAGE_ADDRESSING_STYLE", "path")
            ),
            ocr_invoke_url=get_env("NCP_CLOVA_OCR_INVOKE_URL"),
            ocr_secret_key=get_env("NCP_CLOVA_OCR_SECRET_KEY"),
            ocr_language=get_env("NCP_CLOVA_OCR_LANGUAGE", "ko") or "ko",
            ocr_timeout_seconds=get_int_env("NCP_CLOVA_OCR_TIMEOUT_SECONDS", 8, 1, 30),
            google_translate_api_key=get_env("GOOGLE_TRANSLATE_API_KEY"),
            translation_timeout_seconds=get_int_env("GOOGLE_TRANSLATE_TIMEOUT_SECONDS", 8, 1, 30),
            translation_cache_ttl_seconds=get_int_env(
                "QUESTBOOK_TRANSLATION_CACHE_TTL_SECONDS", 2592000, 3600, 31536000
            ),
            naver_api_hub_key_id=get_env("NAVER_API_HUB_KEY_ID"),
            naver_api_hub_key=get_env("NAVER_API_HUB_KEY"),
            kma_weather_service_key=get_env("KMA_WEATHER_SERVICE_KEY"),
            kma_apihub_auth_key=get_env("KMA_APIHUB_AUTH_KEY"),
            youtube_api_key=get_env("YOUTUBE_API_KEY"),
            kakao_rest_api_key=get_env("KAKAO_REST_API_KEY"),
            tashu_api_token=get_env("TASHU_API_TOKEN"),
            test_account_nickname=get_env("QUESTBOOK_TEST_ACCOUNT_NICKNAME"),
            review_account_code=get_env("QUESTBOOK_REVIEW_ACCOUNT_CODE"),
            review_login_id=get_env("QUESTBOOK_REVIEW_LOGIN_ID"),
            review_login_password=get_env("QUESTBOOK_REVIEW_LOGIN_PASSWORD"),
            team_login_id=get_env("QUESTBOOK_TEAM_LOGIN_ID"),
            team_login_password=get_env("QUESTBOOK_TEAM_LOGIN_PASSWORD"),
        )
