// 장소에서 할 만한 일과 가까운 명소를 고르는 순수 함수입니다. 화면을 만들지 않고 값만 계산합니다.
import { straightMeters } from "./travel-estimate.js";

// 종류마다의 할 일입니다. 앞은 pictures.js의 안내 그림 이름입니다. 어느 곳에서나 맞는 일만 적습니다.
const KIND_ACTIVITIES = {
  bread: [["bread", "가장 인기 있는 빵 맛보기"], ["shop", "가족과 친구에게 줄 빵 고르기"], ["camera", "갓 나온 빵 사진 찍기"]],
  cafe: [["cafe", "이곳만의 메뉴 맛보기"], ["rest", "창가에 앉아 쉬어 가기"], ["note", "오늘 여행 수첩에 적기"]],
  food: [["meal", "대표 메뉴로 한 끼 먹기"], ["camera", "먹기 전에 한 장 찍기"], ["walk", "먹고 나서 동네 한 바퀴 걷기"]],
  market: [["snack", "시장 간식 하나 맛보기"], ["shop", "가게를 돌며 기념품 고르기"], ["camera", "시장 골목 풍경 찍기"]],
  nature: [["walk", "천천히 산책하기"], ["camera", "마음에 드는 풍경 찍기"], ["rest", "그늘에 앉아 쉬어 가기"]],
  science: [["indoor", "궁금한 전시 두세 곳 골라 보기"], ["pencil", "새로 알게 된 것 하나 적기"], ["camera", "신기한 전시물 찍기"]],
  heritage: [["note", "안내판에서 옛이야기 읽기"], ["camera", "오래된 건물의 모습 찍기"], ["walk", "주변 옛 골목 걷기"]],
  culture: [["indoor", "마음에 드는 작품 하나 찾기"], ["note", "느낀 점 한 줄 적기"], ["camera", "건물 바깥에서 사진 찍기"]],
  festival: [["flag", "행사 시간표 먼저 보기"], ["snack", "행사장 먹거리 맛보기"], ["camera", "축제 분위기 담기"]],
  sport: [["flag", "경기나 이용 시간 확인하기"], ["snack", "간식 먹으며 응원하기"], ["camera", "경기장 앞에서 사진 찍기"]],
  spa: [["rest", "따뜻한 물에 피로 풀기"], ["clock", "너무 오래 있지 않고 쉬어 가기"], ["walk", "몸이 따뜻할 때 가볍게 걷기"]],
  tashu: [["bike", "자전거로 강변 달리기"], ["camera", "달리다 멈춰 풍경 찍기"], ["rest", "쉼터에서 물 마시며 쉬기"]],
  stay: [["rest", "짐을 풀고 쉬기"], ["map", "내일 갈 곳 정하기"], ["walk", "저녁에 숙소 주변 걷기"]],
};
const DEFAULT_ACTIVITIES = [["walk", "천천히 둘러보기"], ["camera", "기억에 남을 사진 찍기"], ["note", "수첩에 한 줄 남기기"]];

// 그곳에서만 할 수 있는 일입니다. course-themes.js의 도움말에서 확인한 사실로만 적습니다.
// 끝의 true는 도움말이 같은 말을 되풀이해 함께 보일 필요가 없다는 표시입니다.
const PLACE_ACTIVITIES = [
  [/^성심당/, ["bread", "1956년부터 이어 온 빵 맛보기"]],
  [/^(대전)?중앙시장/, ["meal", "국밥이나 칼국수로 한 끼 먹기"]],
  [/^대전근현대사전시관/, ["indoor", "옛 충남도청의 계단과 창문 살펴보기"]],
  [/^테미오래/, ["indoor", "관사마다 다른 전시 비교해 보기"]],
  [/^남간정사/, ["rest", "연못가에서 잠깐 쉬어 가기"], true],
  [/^지질박물관/, ["indoor", "암석과 화석 가까이에서 보기"], true],
  [/^대전시민천문대/, ["clock", "맑은 날 저녁에 별 보기"]],
  [/^뿌리공원/, ["flag", "내 성씨 조형물 찾기"], true],
  [/^(대전)?오월드/, ["child", "동물원과 놀이기구 함께 즐기기"]],
  [/^이응노미술관/, ["indoor", "바로 옆 대전시립미술관까지 이어 보기"], true],
  [/^대전시립미술관/, ["indoor", "바로 옆 이응노미술관까지 이어 보기"]],
  [/^(대전)?한밭수목원/, ["walk", "동원과 서원을 나눠 걷기"], true],
  [/^(대전)?엑스포다리/, ["camera", "해 질 무렵 걸어서 건너기"], true],
  [/^(대전)?한빛탑/, ["outdoor", "전망대에서 갑천 내려다보기"], true],
  [/^(대전)?대동하늘공원/, ["camera", "풍차 옆에서 시내 풍경 찍기"]],
  [/스카이로드$/, ["camera", "어두워진 뒤 천장 화면 올려다보기"], true],
  [/^유성(온천공원|족욕체험장)/, ["rest", "발을 담그고 쉬어 가기"]],
  [/^장태산(자연휴양림)?$/, ["walk", "메타세쿼이아 숲길 걷기"]],
  [/^계족산(황톳길)?$/, ["walk", "맨발로 황톳길 걷기"]],
  [/^상소동산림욕장/, ["camera", "숲길에 늘어선 돌탑 찍기"], true],
];

// 한 장소에 보여 줄 할 일의 수입니다.
const ACTIVITY_COUNT = 3;
// 근처로 볼 직선거리(m)와 보여 줄 장소 수, 한 종류에서 고를 수 있는 수입니다.
const NEARBY_METERS = 3000;
const NEARBY_COUNT = 6;
const NEARBY_PER_KIND = 2;

/**
 * 입력: 세부 종류, 카테고리, 실내 여부가 있는 장소.
 * 출력: 그 종류의 할 일 목록.
 * 역할: 전망대처럼 문화로 분류된 바깥 장소에 전시 관람을, 축제가 없는 날에도 가는 축제 자리에 행사 먹거리를 권하지 않는다.
 * 호출 예시: getCommonActivities({ category: "culture", environment: "outdoor" })
 */
function getCommonActivities({ placeContentId, placeKind, category, environment }) {
  // 서버의 local_quest_places.py가 더하는 축제 자리입니다.
  if (String(placeContentId || "").startsWith("festival-")) {
    return DEFAULT_ACTIVITIES;
  }
  // 음식 카테고리의 이름은 noodle이고 세부 종류의 이름은 food입니다.
  const kind = KIND_ACTIVITIES[placeKind] ? placeKind : category === "noodle" ? "food" : category;
  return KIND_ACTIVITIES[kind === "culture" && environment === "outdoor" ? "nature" : kind] || DEFAULT_ACTIVITIES;
}

/**
 * 입력: 국문 장소명, 세부 종류, 카테고리가 있는 장소.
 * 출력: 할 일 목록 [{ sign, text }]. 그곳에서만 할 수 있는 일이 맨 앞이다.
 * 역할: 도착해서 무엇을 하면 되는지 짧게 권한다.
 * 호출 예시: getPlaceActivities({ placeNameKo: "뿌리공원", category: "nature" })[0].sign === "flag"
 */
export function getPlaceActivities(place) {
  const name = String(place.placeNameKo || place.placeName || "").replace(/\s/g, "");
  const special = PLACE_ACTIVITIES.filter(([pattern]) => pattern.test(name)).map(([, activity]) => activity);
  // 같은 그림이 두 번 나오면 비슷한 일을 되풀이하는 것이므로 한 번만 권합니다.
  const signs = new Set();
  return [...special, ...getCommonActivities(place)]
    .filter(([sign]) => !signs.has(sign) && signs.add(sign))
    .slice(0, ACTIVITY_COUNT)
    .map(([sign, text]) => ({ sign, text }));
}

/**
 * 입력: 국문 장소명이 있는 장소, 그곳의 도움말.
 * 출력: 할 일과 함께 보여 줄 도움말. 할 일이 이미 같은 말을 하면 "".
 * 역할: 바로 아래에서 같은 내용을 되풀이하지 않는다.
 * 호출 예시: getExtraTip(quest, getPlaceTip(quest.placeNameKo))
 */
export function getExtraTip({ placeNameKo, placeName }, tip) {
  const name = String(placeNameKo || placeName || "").replace(/\s/g, "");
  return PLACE_ACTIVITIES.some(([pattern, , coversTip]) => coversTip && pattern.test(name)) ? "" : tip;
}

/**
 * 입력: 기준 장소, 장소 목록.
 * 출력: 가까운 순서의 장소 최대 6곳.
 * 역할: 같은 종류만 이어지지 않게 섞어, 이어서 들를 곳을 고르게 한다. 숙소, 타슈 대여소, 좌표가 없는 곳은 뺀다.
 * 호출 예시: pickNearbyPlaces(quest, state.mapPlaces)
 */
export function pickNearbyPlaces(place, places) {
  const point = ({ placeLatitude, placeLongitude }) => ({ latitude: placeLatitude, longitude: placeLongitude });
  if (!Number.isFinite(place.placeLatitude) || !Number.isFinite(place.placeLongitude)) {
    return [];
  }
  const seen = new Set([place.placeContentId]);
  const counts = {};
  return places
    .filter((item) => item.placeContentId && !["stay", "tashu"].includes(item.category)
      && Number.isFinite(item.placeLatitude) && Number.isFinite(item.placeLongitude))
    .map((item) => ({ item, meters: straightMeters(point(place), point(item)) }))
    .filter(({ meters }) => meters <= NEARBY_METERS)
    .sort((left, right) => left.meters - right.meters)
    .filter(({ item }) => {
      const kind = item.placeKind || item.category;
      if (seen.has(item.placeContentId) || (counts[kind] || 0) >= NEARBY_PER_KIND) {
        return false;
      }
      seen.add(item.placeContentId);
      counts[kind] = (counts[kind] || 0) + 1;
      return true;
    })
    .slice(0, NEARBY_COUNT)
    .map(({ item }) => item);
}
