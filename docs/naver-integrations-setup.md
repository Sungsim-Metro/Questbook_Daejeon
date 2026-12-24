# 네이버 연동 켜기

요금과 메뉴는 2026-12-22에 네이버 클라우드 공식 페이지에서 확인했다(부가세 별도). 비밀 값은 서버의 `.env`에만 넣고 저장소, 메신저, 채팅에는 올리지 않는다.

| 기능 | 코드 | 필요한 것 | 요금 |
| :-- | :-- | :-- | :-- |
| 네이버 지도, 주소 찾기 | 있음, 배포 서버에서 켜져 있음 | 없음 | 지도 월 600만 건, 주소 월 300만 건까지 무료 |
| 택시 예상 시간·요금 | 새로 만듦 | 1번 | Directions 5 월 6만 건까지 무료, 이후 건당 5원 |
| 블로그 후기 | 새로 만듦 | 2번 | 무료, 하루 25,000건까지 |
| 상호명으로 위치 찾기 | 있음, 키 없음 | 2번(후기와 같은 키) | 무료, 위 한도에 포함 |
| 네이버 로그인 | 있음, 키 없음 | 3번 | 요금 안내 없음 |
| 사진 저장 | 있음, 키 없음 | 4번 | 1GB당 월 28원, 내려받기 1GB당 100원 |
| 영수증 글자 인식 | 있음, 키 없음 | 4번 다음 5번 | General 글자 추출 월 100건까지 무료, 이후 건당 3원 |

- 지도 무료 이용량은 네이버가 정한 대표 계정 1개에만 적용된다. 콘솔의 Maps에서 대표 계정인지 확인하고 `한도 및 알림 설정`으로 상한을 건다.
- 네이버 지도의 방문자 리뷰는 공식 API 목록에 없다. 무단으로 긁어 오지 않고 블로그 검색 결과와 네이버 지도 링크를 쓴다. 네이버 지도 링크는 키 없이 동작한다. 카카오맵 후기는 `docs/kakao-place-reviews.md`를 본다.
- 네이버 API 서비스 이용약관(2026-06-24판)은 검색 결과의 저장(캐시 포함)과 변경, 다른 내용 삽입을 막는다. 그래서 블로그 후기는 서버와 브라우저에 보관하지 않고 볼 때마다 부르며, 받은 순서와 글 그대로 보여 준다. 한도를 넘으면(429) 5분 동안 부르지 않는다.
- 네이버 지도의 장소 사진도 공식 API가 없다. 네이버 이미지 검색 API는 원본 페이지 주소와 저작자를 주지 않아 출처를 밝힐 수 없으므로 쓰지 않는다. 장소 사진은 한국관광공사 `detailImage2`와 관광사진 정보로 채운다.
- 5번에는 API Gateway 요금이 따로 붙을 수 있으니 만들 때 콘솔 표시를 확인한다.

## 1. 택시 예상 (Directions 5)

1. 네이버 클라우드 콘솔 → `Services` → `Application Services` → `Maps` → `Application`
2. 지금 쓰는 Application 수정 → `Directions 5`에 체크 → 저장

키는 그대로 쓴다. 체크하지 않으면 네이버가 429를 돌려주고 앱은 예상 값만 숨긴다.

## 2. 블로그 후기와 상호명 검색 (NAVER API HUB)

1. 콘솔 → `Services` → `Application Services` → `NAVER API HUB` → `Subscription` → `서비스 이용 신청` → 약관 동의
2. 왼쪽 `Application` → `Application 등록`
3. API 선택에서 `블로그`와 `지역` 검색을 고르고 `다음`
4. 이름은 영문·숫자·하이픈 20자 이내(예: `questbook`) → `완료`
5. 목록에서 `인증 정보` → Client ID를 `NAVER_API_HUB_KEY_ID`에, Client Secret을 `NAVER_API_HUB_KEY`에 넣는다

## 3. 네이버 로그인

네이버 클라우드가 아니라 [네이버 개발자센터](https://developers.naver.com/apps/#/register)에서 만든다.

1. `Application` → `애플리케이션 등록`
2. 이름은 `퀘스트북`처럼 서비스 이름으로 쓴다(로그인 화면에 보인다)
3. 사용 API에서 `네이버 로그인` 선택 → `별명`과 `이메일`만 고른다
4. 환경은 `PC 웹`
   - 서비스 URL: `https://test.travel-qbook.co.kr`
   - Callback URL: `https://test.travel-qbook.co.kr/api/auth/naver/callback`
5. 등록 뒤 나오는 Client ID를 `NAVER_OAUTH_CLIENT_ID`에, Client Secret을 `NAVER_OAUTH_CLIENT_SECRET`에 넣는다
6. **검수 전에는 등록한 본인과 `멤버관리`에 추가한 사람만 로그인된다.** 심사위원이나 일반 사용자가 쓰려면 `네이버 로그인 검수 상태`에서 검수를 요청한다. 보통 영업일 2~3일이 걸리고, 별명과 이메일을 쓰는 화면의 캡처가 필요하다.

## 4. 사진 저장 (Object Storage)

`docs/object-storage-setup.md`대로 비공개 버킷과 인증 키를 만든다. CORS의 허용 주소에 `https://test.travel-qbook.co.kr`을 넣는다(`docs/object-storage-cors.md`).

## 5. 영수증 글자 인식 (CLOVA OCR)

사진을 Object Storage에서 읽으므로 4번을 먼저 한다. `docs/clova-ocr-setup.md`대로 **General** 도메인을 만든다. 영수증 특화 모델은 월 18,000원부터이고 현재 코드에서 쓸 수 없다.

## 서버에 적용

```bash
cd Questbook_Daejeon
sudo nano .env
sudo bash infra/ncp/single/setup-server.sh
```

확인: 퀘스트 상세에 블로그 후기가 나오고, 위치를 켠 휴대폰에서 `기사님께 보여주기`를 누르면 택시 예상이 나온다.

## 공식 자료

- [Maps 요금](https://www.ncloud.com/product/applicationService/maps), [NAVER API HUB 요금](https://www.ncloud.com/product/applicationService/naverApiHub), [CLOVA OCR 요금](https://www.ncloud.com/product/aiService/ocr), [Object Storage 요금](https://www.ncloud.com/product/storage/objectStorage)
- [API HUB Application 등록](https://guide.ncloud-docs.com/docs/apihub-application), [블로그 검색 API](https://api.ncloud-docs.com/docs/naver-api-hub-search-blog), [Directions 5 API](https://api.ncloud-docs.com/docs/application-maps-directions5)
