# 영수증 인증 (CLOVA OCR) 설정

소비형 퀘스트는 영수증에서 읽은 상호명, 결제 시간, 금액이 모두 맞을 때 위치와 상관없이 완료된다. 상호명 없이 도로명만 맞았거나 결제 시각을 읽지 못해 다시 낸 영수증인지 가릴 수 없으면 장소 500m 안이어야 한다. 한 번 쓴 영수증은 누구도 다시 쓸 수 없다. 아래 두 값이 비어 있으면 영수증을 받지 않고 위치만 확인한다.

## 처리 순서

1. 화면이 사진을 긴 변 1,960px 이하의 JPEG로 줄여 앱 서버로 보낸다(`apps/user-web/src/receipt-check.js`).
2. 앱 서버가 CLOVA OCR General에 사진을 바로 보내 글자를 읽는다. **Object Storage는 쓰지 않으며, 사진과 읽은 글자는 저장하지 않는다.**
3. `domain/receipt.py`가 조건과 대조한다.
   - 상호명: 장소 이름(지점 표기는 없어도 됨) 또는 같은 도로명 주소가 찍혀 있다. 전통시장은 시장 이름 대신 가게 이름이 찍히기 때문이다.
   - 결제 시간: 24시간 안이다. 날짜만 읽히면 오늘이나 어제다.
   - 금액: 1,000원 이상이다.
4. 모두 맞으면 서버가 확인 서명을 주고, 완료 요청에서 그 서명과 현재 위치를 함께 확인한다.

글자 인식은 하루에 한 사람 20번, 서버 전체 500번까지만 부른다(`server.py`의 `RECEIPT_CHECKS_PER_USER`, `RECEIPT_CHECKS_PER_DAY`).

## 네이버 클라우드에서 할 일

1. [콘솔](https://console.ncloud.com/)의 `Services > AI Services > CLOVA OCR`에서 이용 신청을 한다.
2. `Domain > 도메인 생성`에서 `General/Template`을 고른다. 서비스 타입은 **General**, 언어는 한국어다. 표 추출은 끈다.
   - Template과 영수증 특화 모델은 쓰지 않아도 매달 기본 요금이 나온다. 만들지 않는다.
3. 도메인의 `API Gateway 연동`에서 Secret Key를 `생성`하고 `자동 연동`을 누른다. API Gateway 이용 신청 창이 뜨면 신청한다.
4. `APIGW Invoke URL`과 `Secret Key`를 복사한다. 주소는 `/general`로 끝나야 한다.

## 서버에 넣기

```bash
sudo nano .env
```

```ini
NCP_CLOVA_OCR_INVOKE_URL=복사한 주소
NCP_CLOVA_OCR_SECRET_KEY=복사한 키
```

```bash
sudo bash infra/ncp/single/setup-server.sh
```

두 값은 채팅, 이슈, 저장소에 올리지 않는다. `/api/health`의 `externalApis.ocr.configured`가 `true`이면 켜진 것이다. 값이 맞는지는 소비형 퀘스트에 영수증 사진을 올려야 알 수 있다.

## 심사용 계정

`.env`의 `QUESTBOOK_REVIEW_ACCOUNT_CODE`에 20자 이내의 값을 넣으면 `https://주소/?review=값`으로 들어온 사람이 심사용 계정을 받는다. 닉네임 단계에서 그 값을 입력해도 된다.

`QUESTBOOK_REVIEW_LOGIN_ID`와 `QUESTBOOK_REVIEW_LOGIN_PASSWORD`를 모두 넣으면 로그인 화면에서 그 아이디와 비밀번호로도 같은 계정이 열린다. 공모전 등록란에는 이 값을 적는다. 처음 쓰는 기기에서는 필수 동의를 한 번 받는다.

서버의 저장소 폴더에서 아래를 실행하면 두 값을 새로 만들어 `.env`에 넣고 화면에 보여 준다. 다시 실행하면 값이 바뀐다. 등록란이 아이디와 비밀번호 형식을 정해 두었으면 새로 만들지 말고 그 값을 적는다. 등록한 뒤에는 바꾸지 않는다.

```bash
sudo sed -i '/^QUESTBOOK_REVIEW_LOGIN_/d' .env
printf '\nQUESTBOOK_REVIEW_LOGIN_ID=judge%s\nQUESTBOOK_REVIEW_LOGIN_PASSWORD=%s\n' "$(openssl rand -hex 2)" "$(openssl rand -hex 8)" | sudo tee -a .env
sudo bash infra/ncp/single/setup-server.sh
```

- 기기마다 따로 시작하고, 어디서든 고른 장소에 도착한 것으로 처리한다. 화면과 완료 기록에 심사용 위치라고 남는다.
- 레벨, 도감, 완료 이력을 바로 볼 수 있게 퀘스트 다섯 개를 끝낸 상태로 시작한다. 이 기록에는 `심사용 예시`라고 적힌다. 완료 기록이 하나라도 있는 계정에는 넣지 않는다. 어떤 퀘스트인지는 `baseline_service.py`의 `REVIEW_SAMPLE_PLACES`가 정한다.
- 로그인하면 취향 조사와 화면 안내 대신 `심사 둘러보기`가 한 번 뜬다. 메뉴와 내 정보에서 다시 연다. 순서와 글은 `apps/user-web/src/review-guide.js`에 있다.
- 소비형 퀘스트는 심사용 계정도 영수증이 필요하다. `심사용 예시 영수증으로 시험하기`가 만든 그림도 실제 사진과 똑같이 글자 인식과 대조를 거친다.

### 팀원용 계정

팀원이 같은 화면을 미리 써 보는 아이디다. 심사용 계정과 똑같이 움직이고 기록만 따로 남는다. `내 정보`의 `계정과 로그인`에 `처음부터 다시` 단추가 있어, 처음 로그인한 상태를 몇 번이든 다시 볼 수 있다. 심사용 계정에는 이 단추가 없고 서버도 되돌리기를 거절한다. 아래 명령은 심사용 값을 건드리지 않는다.

```bash
sudo sed -i '/^QUESTBOOK_TEAM_LOGIN_/d' .env
printf '\nQUESTBOOK_TEAM_LOGIN_ID=team%s\nQUESTBOOK_TEAM_LOGIN_PASSWORD=%s\n' "$(openssl rand -hex 2)" "$(openssl rand -hex 8)" | sudo tee -a .env
sudo bash infra/ncp/single/setup-server.sh
```

## 안 될 때

| 화면에 보이는 말 | 확인할 것 |
| --- | --- |
| 지금은 사진을 확인할 수 없어요 | Invoke URL이 `/general`로 끝나는지, Secret Key가 같은 도메인의 것인지, 크레딧이나 결제 수단이 남아 있는지 |
| 글자를 읽지 못했어요 | 사진이 흐리거나 45도 넘게 돌아가 있는지 |
| 영수증 칸이 보이지 않음 | 퀘스트를 시작했는지, 두 값이 모두 들어갔는지, 설치 스크립트를 다시 돌렸는지 |

공식 문서: [General 도메인](https://guide.ncloud-docs.com/docs/clovaocr-general), [General OCR API](https://api.ncloud-docs.com/docs/ai-application-service-ocr-ocr), [요금 문의](https://guide.ncloud-docs.com/docs/clovaocr-troubleshoot-pricing)
