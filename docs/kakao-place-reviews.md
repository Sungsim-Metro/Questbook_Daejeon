# 장소 상세의 카카오맵 후기

2026-12-23 기준으로 공식 문서와 카카오 데브톡 답변을 확인했다.

- 카카오는 후기와 별점을 API로 주지 않고, 제휴로도 제공하지 않는다. 카카오맵 화면을 긁어 오는 것도 허용하지 않는다.
- 대신 장소 페이지를 iframe으로 띄우는 것은 허용한다. 어떤 항목도 가리거나 자르지 않고, 브라우저에서 직접 연 것과 같은 화면과 기능을 유지해야 한다.
- 그래서 후기 칸의 `카카오맵 별점과 후기`를 누르면 장소 페이지를 앱 안에 그대로 띄운다. 페이지 위에 아무것도 겹치지 않고, `sandbox`로 기능을 막지 않는다.
- 카카오 로컬 API는 띄울 장소 페이지를 찾는 데만 쓴다. 결과는 저장할 수 없으므로 장소 ID만 서버 메모리에 하루 둔다.
- 네이버 지도 방문자 리뷰는 공식 API가 없고, 띄워도 된다는 공식 안내도 찾지 못했다. 네이버는 블로그 검색 결과를 앱 안에 카드로 보여 준다(`docs/naver-integrations-setup.md`).

키가 없거나 이름이 같은 장소를 700m 안에서 찾지 못하면 단추만 숨는다.

## 키 발급

1. [Kakao Developers](https://developers.kakao.com/console/app)에서 앱을 만든다.
2. 앱의 `카카오맵` 메뉴에서 사용 설정을 켠다.
3. `앱 키`의 `REST API 키`를 서버의 `.env`에 `KAKAO_REST_API_KEY=`로 넣는다. 저장소, 메신저, 채팅에는 올리지 않는다.
4. `sudo bash infra/ncp/single/setup-server.sh`

확인: 로그인한 뒤 성심당 본점 상세의 후기 칸에서 `카카오맵 별점과 후기`를 누르면 앱 안에 카카오맵 페이지가 열린다.

## 공식 자료

- [후기 API 미제공 답변](https://devtalk.kakao.com/t/kakao-maps-api-api/147942), [iframe 허용 조건](https://devtalk.kakao.com/t/iframe/153121), [수집 금지 답변](https://devtalk.kakao.com/t/topic/132083)
- [로컬 API](https://developers.kakao.com/docs/latest/ko/local/dev-guide), [저장 제한 안내](https://devtalk.kakao.com/t/faq-api/125610)
