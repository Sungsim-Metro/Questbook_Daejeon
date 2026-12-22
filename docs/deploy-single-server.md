# 서버 1대로 띄우기 (개발·시연용)

웹, API, 퀘스트 수집, PostgreSQL, Redis, HTTPS를 서버 1대에서 Docker Compose로 실행한다.
예전 이중화 구성은 `docs/deploy-cloud.md`를 따른다. 두 구성은 같은 앱 이미지를 쓰므로 나중에 옮길 수 있다.

## 1. 네이버 클라우드 콘솔

1. VPC와 **Public Subnet**을 만든다.
2. Ubuntu 서버 1대를 만들고 공인 IP를 할당한다. 2코어 4GB를 기준으로 준비했다.
   무료 Micro 서버(1GB, 디스크 10GB)를 쓸 수 있다면 개발용으로 먼저 시험해 볼 만하다. 이 사양에서는 아직 실행해 보지 않았다.
   Micro에서는 설치 전에 스왑을 만든다:
   `sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile`
   (재부팅 뒤에도 쓰려면 `/etc/fstab`에 `/swapfile none swap sw 0 0`을 추가한다.)
3. 인증키(.pem)는 안전한 곳에 보관한다. 관리자 비밀번호 확인에 필요하다.
4. ACG 인바운드는 아래만 연다. 8000, 5432, 6379는 열지 않는다.

| 포트 | 허용 대상 |
| :-- | :-- |
| TCP 22 | 내 IP만 |
| TCP 80, 443 | 0.0.0.0/0 |

## 2. 도메인 (가비아)

`test` A 레코드를 새 공인 IP로 등록한다. HTTPS 인증서는 이 연결이 된 뒤에 자동으로 발급된다.

## 3. 서버에서 처음 실행

```bash
git clone https://github.com/Sungsim-Metro/Questbook_Daejeon.git
cd Questbook_Daejeon
sudo bash infra/ncp/single/setup-server.sh   # Docker 설치, .env 생성
sudo nano .env                                # 키 입력
sudo bash infra/ncp/single/setup-server.sh   # 빌드와 실행
```

JWT 비밀 값과 DB 비밀번호는 비워 두면 자동으로 만들어진다. DB 테이블도 첫 실행 때 자동으로 생긴다.

## 4. 키와 외부 서비스 등록

| 항목 | 할 일 |
| :-- | :-- |
| 네이버 지도 | Maps 애플리케이션의 Web 서비스 URL에 `https://test.travel-qbook.co.kr` 등록 |
| 관광공사 TourAPI | 공공데이터포털에서 기존 키 확인 |
| 네이버 로그인 | Callback URL `https://test.travel-qbook.co.kr/api/auth/naver/callback` |
| 구글 로그인 | 리디렉션 URI `https://test.travel-qbook.co.kr/api/auth/google/callback` |
| 사진 저장, 영수증 OCR | 버킷과 OCR 도메인을 지웠다면 `docs/object-storage-setup.md`, `docs/clova-ocr-setup.md`대로 다시 생성 |

## 5. 수정한 코드 올리기

```bash
git pull
sudo bash infra/ncp/single/setup-server.sh
```

`.env`와 DB 데이터는 유지된다. `docker compose down -v`는 DB까지 지우므로 쓰지 않는다.

## 6. 백업과 이전

DB는 하루 한 번 `backups/questbook-날짜.dump`로 저장된다. 파일은 자동으로 지워지지 않는다.
같은 서버 디스크에 있으므로 서버를 반납하기 전에 꼭 다른 곳으로 복사한다.

새 DB로 옮길 때는 앱을 켜기 전의 **빈 데이터베이스**에 복원한다.

```bash
pg_restore --no-owner -d 'postgresql://<user>:<password>@<host>:5432/<db>' questbook-날짜.dump
```
