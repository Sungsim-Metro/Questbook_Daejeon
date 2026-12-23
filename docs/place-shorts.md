# 장소 상세의 짧은 영상

2026-12-23 기준으로 공식 문서를 확인했다.

- 유튜브 쇼츠: YouTube Data API로 찾고 유튜브 공식 재생기로 앱 안에서 튼다. 영상 파일은 받거나 저장하지 않는다.
- 네이버 클립: NAVER API HUB의 검색 API 목록에 클립도 동영상도 없다. 무단으로 긁어 오지 않고 네이버 동영상 검색 링크로 연결한다. 키 없이 동작한다.
- 키가 없거나, 맞는 영상이 없거나, 하루 한도를 넘으면 유튜브와 네이버 검색 링크만 보인다.

## 찾는 방법

- 카탈로그에 있는 장소 이름으로 `대전 {장소명} 쇼츠`를 검색한다. 화면이 보낸 말로는 검색하지 않는다.
- API에 쇼츠만 고르는 조건이 없다. 세로 화면이고 3분 이하이며, 제목이나 설명에 장소명이 있고, 외부 재생이 허용된 영상만 최대 6개 남긴다.
- 검색은 하루 100회까지다. 영상 칸이 화면에 보일 때만 요청하고, 결과를 `place_shorts` 테이블에 두고 14일 동안 다시 쓴다. YouTube API 정책에 맞춰 30일이 지난 결과는 쓰지 않는다.
- 한도 초과나 장애가 나면 30분 동안 검색을 쉰다.

## 키 발급 (무료)

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 프로젝트를 고른다. 구글 로그인이나 번역에 쓰는 프로젝트가 있으면 그대로 써도 된다.
2. `API 및 서비스` → `라이브러리`에서 `YouTube Data API v3`를 찾아 `사용`을 누른다.
3. `API 및 서비스` → `사용자 인증 정보` → `사용자 인증 정보 만들기` → `API 키`
4. 만든 키의 `API 제한사항`에서 `YouTube Data API v3`만 고르고, `애플리케이션 제한사항`은 `IP 주소`로 두고 서버의 공인 IP를 넣는다.
5. 서버의 `.env`에 `YOUTUBE_API_KEY=`로 넣는다. 저장소, 메신저, 채팅에는 올리지 않는다.
6. `sudo bash infra/ncp/single/setup-server.sh`

확인: 로그인한 뒤 장소 상세를 `짧은 영상` 칸까지 내리면 영상 카드가 나온다. 누르면 앱 안에서 재생된다.

YouTube API 약관에 따라 서비스 이용약관에는 YouTube 서비스 약관이, 개인정보 처리방침에는 Google 개인정보처리방침이 연결되어 있어야 한다. 지금은 영상 칸에 두 링크를 두었다.

## 공식 자료

- [YouTube Data API 한도](https://developers.google.com/youtube/v3/determine_quota_cost), [개발자 정책](https://developers.google.com/youtube/terms/developer-policies), [재생기 필수 조건](https://developers.google.com/youtube/terms/required-minimum-functionality)
- [NAVER API HUB 검색 API 목록](https://api.ncloud-docs.com/docs/naver-api-hub-overview)
