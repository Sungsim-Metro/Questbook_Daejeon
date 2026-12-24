// @ts-check
// 퀘스트 목록이 쓰는 이동 표시와 이름 정리입니다. 화면을 만들지 않고 값만 계산합니다.

// 이동 구간입니다. 순서가 목록에 나오는 순서이고, key는 서버의 travel.band 값과 같습니다.
export const TRAVEL_BANDS = [
  { key: "walk", label: "걸어서", title: "걸어서 갈 수 있어요" },
  { key: "ride", label: "버스·택시", title: "버스·택시로 금방 가요" },
  { key: "far", label: "조금 멀리", title: "조금 멀리 가 볼까요?" },
];

/**
 * 입력: 서버가 준 추천 항목.
 * 출력: { band, minutes, distanceMeters }. 값이 없으면 null.
 * 역할: 아는 구간과 0보다 큰 시간만 남겨 화면이 빈 값을 보이지 않게 한다.
 * 호출 예시: readTravel({ travel: { band: "walk", minutes: 8, distanceMeters: 520 } }).band === "walk"
 */
export function readTravel(item) {
  const travel = item?.travel;
  const minutes = Math.round(Number(travel?.minutes));
  if (!TRAVEL_BANDS.some(({ key }) => key === travel?.band) || !(minutes > 0)) {
    return null;
  }
  return { band: travel.band, minutes, distanceMeters: Number(travel.distanceMeters) || 0 };
}

/**
 * 입력: 퀘스트 제목과 장소 이름.
 * 출력: 장소 이름을 뺀 할 일. 뺄 수 없으면 받은 제목.
 * 역할: 카드에서 장소 이름을 이미 크게 보여 주므로 제목에서 되풀이하지 않는다.
 * 호출 예시: stripPlaceName("보문산 자연 관찰 체크인", "보문산") === "자연 관찰 체크인"
 */
export function stripPlaceName(title, placeName) {
  if (!placeName || !title.includes(placeName)) {
    return title;
  }
  // "Nature Check-in at 보문산", "보문산で自然観察"처럼 언어마다 다른 이음말도 함께 뺍니다.
  const rest = title.replace(placeName, "").trim().replace(/^(에서|で|[:·-])\s*/, "").replace(/\s+(at|in)$/i, "").trim();
  return rest || title;
}

/**
 * 입력: 퀘스트 목록.
 * 출력: 구간별 묶음 [{ title, quests }]. 이동 정보가 없는 퀘스트는 제목 없는 묶음에 둔다.
 * 역할: 가까운 곳만 보이지 않도록 구간을 나눠 보여 준다. 묶음 안의 순서는 바꾸지 않는다.
 * 호출 예시: groupByBand(quests).forEach(({ title, quests }) => ...)
 */
export function groupByBand(quests) {
  const groups = [{ title: "", quests: quests.filter((quest) => !quest.travel) }];
  TRAVEL_BANDS.forEach(({ key, title }) => {
    groups.push({ title, quests: quests.filter((quest) => quest.travel?.band === key) });
  });
  return groups.filter((group) => group.quests.length > 0);
}

/**
 * 입력: 퀘스트 목록과 필터 { category, difficulty, reach, environment }. 값이 "all"이면 거르지 않는다.
 * 출력: 조건을 모두 만족하는 퀘스트 목록.
 * 역할: 목록과 필터 시트의 "n곳 보기"가 같은 결과를 세게 한다.
 * 호출 예시: filterQuests(quests, { categories: ["bread", "market"], difficulty: [], reach: ["walk"], environment: [] })
 */
export function filterQuests(quests, { categories, difficulty, reach, environment }) {
  // 한 묶음에서 고른 것끼리는 하나만 맞아도 되고, 묶음끼리는 모두 맞아야 합니다.
  const isPicked = (picked, value) => picked.length === 0 || picked.includes(value);
  return quests.filter((quest) => (
    isPicked(categories, quest.category)
    && isPicked(difficulty, quest.difficulty)
    && isPicked(reach, quest.travel?.band)
    // 실내와 실외가 섞인 곳은 어느 쪽을 골라도 보여 줍니다.
    && (quest.environment === "mixed" || isPicked(environment, quest.environment))
  ));
}

/**
 * 입력: 퀘스트.
 * 출력: 동네 가게나 시장이면 true.
 * 역할: 시장과 음식점, 카페, 빵집을 한 번에 골라 볼 수 있게 한다.
 * 호출 예시: quests.filter(isLocalShop)
 */
export function isLocalShop(quest) {
  // 상품권은 전시관이나 숙소에서도 쓸 수 있어서, 결제 수단이 아니라 장소 종류로 고릅니다.
  return ["market", "food", "cafe", "bread"].includes(quest.placeKind);
}
