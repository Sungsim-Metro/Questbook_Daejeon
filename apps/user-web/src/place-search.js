// 대전 전체 장소를 이름으로 찾습니다. 주소 검색은 서버가 맡고, 여기는 이미 받아 둔 장소만 봅니다.

// 한 번에 보여 줄 장소 수입니다. 더 많으면 이름을 더 적는 편이 빠릅니다.
const RESULT_LIMIT = 8;
// 이름이 비슷할 때 뒤로 미룰 장소 종류입니다. 백화점 매장이나 식당 지점보다 볼거리가 앞섭니다.
const LATER_KINDS = new Set(["food", "cafe", "stay", "market"]);

/**
 * 입력: 장소 이름이나 검색어.
 * 출력: 띄어쓰기, 기호, 대소문자를 뺀 비교용 글자.
 * 역할: "계족산황톳길"로 적어도 "계족산 황톳길"을 찾게 한다.
 * 호출 예시: toSearchKey("계족산 황톳길") === "계족산황톳길"
 */
function toSearchKey(text) {
  return String(text || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * 입력: 장소 하나, 비교용 검색어, 낱말별 검색어.
 * 출력: 낮을수록 잘 맞는 순위. 맞지 않으면 -1.
 * 역할: 이름이 같은 곳, 검색어로 시작하는 곳, 검색어가 들어간 곳 순서로 놓는다.
 * 호출 예시: rankPlace(place, "성심당", ["성심당"])
 */
function rankPlace(place, key, words) {
  const names = [place.placeName, place.placeNameKo].map(toSearchKey).filter(Boolean);
  if (names.includes(key)) {
    return 0;
  }
  if (names.some((name) => name.startsWith(key))) {
    return 1;
  }
  if (names.some((name) => name.includes(key))) {
    return 2;
  }
  return names.some((name) => words.every((word) => name.includes(word))) ? 3 : -1;
}

/**
 * 입력: 장소 목록과 검색어.
 * 출력: 잘 맞는 순서의 장소. 최대 8곳.
 * 역할: 지금 화면 언어 이름과 국문 이름을 모두 보고 찾는다.
 * 호출 예시: searchPlaces(state.mapPlaces, "성심당")
 */
export function searchPlaces(places, query) {
  const key = toSearchKey(query);
  if (!key) {
    return [];
  }
  const words = String(query).split(/\s+/).map(toSearchKey).filter(Boolean);
  return places
    .map((place) => ({ place, rank: rankPlace(place, key, words) }))
    .filter(({ rank }) => rank >= 0)
    .sort((left, right) => left.rank - right.rank
      || Number(LATER_KINDS.has(left.place.placeKind)) - Number(LATER_KINDS.has(right.place.placeKind))
      || left.place.placeName.length - right.place.placeName.length)
    .slice(0, RESULT_LIMIT)
    .map(({ place }) => place);
}
