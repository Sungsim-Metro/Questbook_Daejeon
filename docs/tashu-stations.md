# 타슈 대여소와 자전거 수

2026-12-23 기준으로 공식 문서와 실제 응답을 확인했다.

- 홈 지도의 자전거 단추를 누르거나 `타슈` 분류를 고르면 가까운 대여소, 지금 빌릴 수 있는 자전거 수, 길찾기가 나온다.
- 앱은 `GET /api/tashu/stations?lat=&lng=`만 부른다. 서버가 대전 전체 목록을 받아 2분 동안 모든 사용자와 함께 쓰고, 물어본 자리에서 가까운 200곳을 준다.
- 관광지 옆 대여소 12곳은 타슈 퀘스트가 된다. 목록은 `services/app-api/src/questbook_api/domain/local_quest_places.py`에 직접 정리했고, 위치로만 확인하므로 자전거를 빌리지 않아도 된다. 같은 파일의 대표 축제 자리 4곳은 열리는 축제가 없는 계절에도 축제 퀘스트가 나오게 한다. 둘 다 추천 코스에는 넣지 않는다.

## 자료를 받는 곳

1. `TASHU_API_TOKEN`이 있으면 타슈 공식 Open API를 쓴다.
2. 키가 없거나 공식 API가 실패하면 [CityBikes](https://citybik.es/) 공개 API를 쓴다. 키가 필요 없고 한 시간에 300회까지다. 이용 조건에 따라 화면에 출처를 연결한다.
3. 둘 다 실패하면 마지막으로 받은 목록을 쓴다. 자전거 수가 30분보다 오래됐으면 숫자를 `?`로 감추고 위치만 보여 준다.

공공데이터포털의 `대전광역시_공영자전거(타슈) 위치 현황` 파일에는 주소만 있고 좌표와 자전거 수가 없어 쓰지 않는다.

## 공식 인증키 신청 (선택)

1. 타슈 앱에 로그인한다.
2. 메뉴의 `자전거정보` → `Open API`에서 신청한다. 담당자가 검토한 뒤 승인 여부를 알려 준다.
3. 받은 키를 서버의 `.env`에 `TASHU_API_TOKEN=`으로 넣는다. 저장소, 메신저, 채팅에는 올리지 않는다.
4. `sudo bash infra/ncp/single/setup-server.sh`

확인: 지도 아래 출처가 `CityBikes`에서 `타슈 Open API(대전교통공사)`로 바뀐다. 바뀌지 않으면 키가 틀렸거나 서버에서 `bikeapp.tashu.or.kr`의 50041 포트로 나가지 못하는 것이다.

## 공식 자료

- [타슈 Open API 안내](https://www.tashu.or.kr/noticeDetail.do?seq=6)
- [공공데이터포털 공영자전거 타슈 대여소 현황](https://www.data.go.kr/data/15119663/openapi.do)
- [CityBikes API](https://docs.citybik.es/api/)
