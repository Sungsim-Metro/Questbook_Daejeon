// "오늘" 탭의 하루 계획·기록을 저장하고 고칩니다. 화면은 app.js가 그립니다.
//
// 하루에 목록 하나를 두고, 다녀오지 않은 곳은 계획, 다녀온 곳은 기록으로 봅니다.
// 서버에는 보내지 않고 이 기기에만 저장합니다.

// 브라우저에 저장할 하루 계획 전체의 키입니다.
export const DAY_PLAN_KEY = "questbook:user-web:day-plans";

// 메모 한 칸에 적을 수 있는 글자 수입니다.
export const MEMO_MAX_LENGTH = 200;

/**
 * 입력: 저장된 JSON 문자열 또는 null.
 * 출력: 날짜별 { items, note } 객체.
 * 역할: 저장 값이 없거나 깨졌어도 빈 수첩으로 시작한다.
 * 호출 예시: const plans = parseDayPlans(localStorage.getItem(DAY_PLAN_KEY))
 */
export function parseDayPlans(raw) {
  try {
    const parsed = JSON.parse(raw || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([dateKey, day]) => /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && Array.isArray(day?.items))
        .map(([dateKey, day]) => [dateKey, { items: day.items.filter((item) => item?.instanceId), note: String(day.note || "") }]),
    );
  } catch (error) {
    return {};
  }
}

/**
 * 입력: 날짜별 계획, "YYYY-MM-DD" 날짜.
 * 출력: 그날의 { items, note }.
 * 역할: 아직 적은 것이 없는 날도 같은 모양으로 읽게 한다.
 * 호출 예시: const { items } = getDayPlan(plans, "2026-12-22")
 */
export function getDayPlan(plans, dateKey) {
  return plans[dateKey] || { items: [], note: "" };
}

/**
 * 입력: 날짜별 계획, 날짜, 바꿀 필드.
 * 출력: 그날만 바뀐 새 날짜별 계획. 적은 것이 하나도 없으면 그날을 지운다.
 * 역할: 원본을 고치지 않고 하루치를 갱신한다.
 * 호출 예시: plans = updateDayPlan(plans, today, { note: "비가 왔다" })
 */
export function updateDayPlan(plans, dateKey, changes) {
  const day = { ...getDayPlan(plans, dateKey), ...changes };
  const next = { ...plans, [dateKey]: day };
  if (day.items.length === 0 && !day.note) {
    delete next[dateKey];
  }
  return next;
}

/**
 * 입력: 추천 항목.
 * 출력: 수첩에 남길 최소 정보.
 * 역할: 추천 목록이 바뀌거나 오프라인이어도 계획을 그대로 볼 수 있게 필요한 값만 복사한다.
 * 호출 예시: const item = toPlanItem(recommendation)
 */
export function toPlanItem(quest) {
  return {
    instanceId: quest.instanceId,
    placeName: quest.placeName,
    placeNameKo: quest.placeNameKo || quest.placeName,
    roadAddress: quest.roadAddress || "",
    questTitle: quest.questTitle,
    rewardXp: quest.rewardXp,
    category: quest.category,
    placeKind: quest.placeKind || "",
    placeLatitude: quest.placeLatitude,
    placeLongitude: quest.placeLongitude,
    estimatedMinutes: quest.estimatedMinutes || 0,
    visited: false,
    // 오늘 다녀왔다고 표시한 시각("14:20")입니다. 지난 날짜를 나중에 적으면 비어 있습니다.
    visitedAt: "",
    memo: "",
  };
}

/**
 * 입력: 사용자가 직접 적은 장소나 할 일, 고유 식별자.
 * 출력: 좌표가 없는 계획 항목.
 * 역할: 퀘스트가 없는 식당이나 숙소도 수첩에 적을 수 있게 한다.
 * 호출 예시: const item = createOwnPlanItem("칼국수 먹기", "own-1")
 */
export function createOwnPlanItem(text, instanceId) {
  return {
    instanceId, placeName: text, placeNameKo: text, roadAddress: "", questTitle: "", rewardXp: 0, category: "default",
    placeLatitude: null, placeLongitude: null, estimatedMinutes: 0,
    visited: false, visitedAt: "", memo: "",
  };
}

/**
 * 입력: 날짜별 계획, 날짜, 더할 항목 목록.
 * 출력: 새 날짜별 계획.
 * 역할: 이미 담은 곳은 두 번 담지 않고 뒤에 이어 붙인다.
 * 호출 예시: plans = addPlanItems(plans, today, course.map(toPlanItem))
 */
export function addPlanItems(plans, dateKey, newItems) {
  const { items } = getDayPlan(plans, dateKey);
  const knownIds = new Set(items.map((item) => item.instanceId));
  return updateDayPlan(plans, dateKey, {
    items: [...items, ...newItems.filter((item) => !knownIds.has(item.instanceId))],
  });
}

/**
 * 입력: 날짜별 계획, 날짜, 항목 식별자, 바꿀 필드.
 * 출력: 새 날짜별 계획.
 * 역할: 다녀온 시각이나 메모처럼 항목 하나만 고친다.
 * 호출 예시: plans = updatePlanItem(plans, today, id, { visited: true, visitedAt: "14:20" })
 */
export function updatePlanItem(plans, dateKey, instanceId, changes) {
  const { items } = getDayPlan(plans, dateKey);
  return updateDayPlan(plans, dateKey, {
    items: items.map((item) => (item.instanceId === instanceId ? { ...item, ...changes } : item)),
  });
}

/**
 * 입력: 날짜별 계획, 날짜, 항목 식별자.
 * 출력: 새 날짜별 계획.
 * 역할: 항목 하나를 뺀다.
 * 호출 예시: plans = removePlanItem(plans, today, id)
 */
export function removePlanItem(plans, dateKey, instanceId) {
  const { items } = getDayPlan(plans, dateKey);
  return updateDayPlan(plans, dateKey, { items: items.filter((item) => item.instanceId !== instanceId) });
}

/**
 * 입력: 날짜별 계획, 날짜, 새 순서의 식별자 목록.
 * 출력: 새 날짜별 계획. 목록이 서로 맞지 않으면 원래 계획.
 * 역할: 끌어서 바꾼 방문 순서를 저장한다.
 * 호출 예시: plans = reorderPlanItems(plans, today, ["b", "a"])
 */
export function reorderPlanItems(plans, dateKey, orderedIds) {
  const { items } = getDayPlan(plans, dateKey);
  const itemsById = new Map(items.map((item) => [item.instanceId, item]));
  const reordered = orderedIds.map((id) => itemsById.get(id)).filter(Boolean);
  return reordered.length === items.length ? updateDayPlan(plans, dateKey, { items: reordered }) : plans;
}
