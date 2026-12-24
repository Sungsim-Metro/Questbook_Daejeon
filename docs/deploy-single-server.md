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

DB는 하루 한 번 `backups/questbook-날짜.dump`로 저장된다. 서버가 고장 나면 함께 사라지므로 운영 서버에서는
서버 밖 복사를 켠다.

1. Object Storage에 사진 버킷과 별도로 **비공개** 버킷을 만든다.
2. `.env`의 `QUESTBOOK_BACKUP_BUCKET_NAME`에 버킷 이름을 넣고 `setup-server.sh`를 다시 실행한다.
   Object Storage 인증키(`NCP_OBJECT_STORAGE_ACCESS_KEY`, `NCP_OBJECT_STORAGE_SECRET_KEY`)도 필요하다.
3. `sudo docker logs questbook-backup-upload`에 `backup uploaded`가 나오는지 확인한다.

복사를 켜면 30일(`QUESTBOOK_BACKUP_KEEP_DAYS`)이 지난 백업은 버킷과 서버에서 자동으로 지워진다. 가장 최근 백업은 항상 남긴다.
개인정보 처리방침에 적은 백업 보관 기간과 이 값을 같게 둔다. 켜지 않으면 파일이 지워지지 않고 서버에 쌓인다.

같은 서버나 새로 설치한 서버에서 되돌릴 때는 백업 파일을 `backups/`에 두고 저장소 폴더에서 실행한다. 지금 DB는 지우지 않고 이름만 바꿔 둔다.

```bash
C="sudo docker compose -f docker-compose.yaml -f docker-compose.single.yaml"
$C stop web app catalog-sync db-backup backup-upload
$C exec -T postgres psql -U questbook -d postgres -c 'ALTER DATABASE questbook RENAME TO questbook_before_restore'
$C exec -T postgres createdb -U questbook questbook
sudo cat backups/questbook-날짜.dump | $C exec -T postgres pg_restore --no-owner -U questbook -d questbook
sudo bash infra/ncp/single/setup-server.sh
```

새 DB로 옮길 때는 앱을 켜기 전의 **빈 데이터베이스**에 복원한다.

```bash
pg_restore --no-owner -d 'postgresql://<user>:<password>@<host>:5432/<db>' questbook-날짜.dump
```
