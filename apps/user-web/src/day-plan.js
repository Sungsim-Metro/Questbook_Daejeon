// @ts-check
// "오늘" 탭의 하루 계획·기록을 저장하고 고칩니다. 화면은 app.js가 그립니다.
//
// 하루에 목록 하나를 두고, 다녀오지 않은 곳은 계획, 다녀온 곳은 기록으로 봅니다.
// 서버에는 보내지 않고 이 기기에만 저장합니다.

// 브라우저에 저장할 하루 계획 전체의 키입니다.
export const DAY_PLAN_KEY = "questbook:user-web:day-plans";

// 메모 한 칸에 적을 수 있는 글자 수입니다.
export const MEMO_MAX_LENGTH = 200;

// 머무는 시간을 모르는 곳에 쓰는 시간(분)입니다. 서버의 quest_generation.py와 같은 값입니다.
const STAY_MINUTES = { nature: 60, science: 90, market: 30, bread: 30, noodle: 60 };
const DEFAULT_STAY_MINUTES = 40;

/**
 * 입력: 저장된 JSON 문자열 또는 null.
 * 출력: 날짜별 { items, note, start } 객체.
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
        .map(([dateKey, day]) => [dateKey, {
          items: day.items.filter((item) => item?.instanceId),
          note: String(day.note || ""),
          start: /^\d{2}:\d{2}$/.test(day.start) ? day.start : "",
        }]),
    );
  } catch (error) {
    return {};
  }
}

/**
 * 입력: 날짜별 계획, "YYYY-MM-DD" 날짜.
 * 출력: 그날의 { items, note, start }. start는 직접 고른 출발 시각이고 고르지 않았으면 "".
 * 역할: 아직 적은 것이 없는 날도 같은 모양으로 읽게 한다.
 * 호출 예시: const { items } = getDayPlan(plans, "2026-12-22")
 */
export function getDayPlan(plans, dateKey) {
  return plans[dateKey] || { items: [], note: "", start: "" };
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
  // 출발 시각만 남은 날은 적은 것이 없는 날입니다.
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
    // 같은 장소라도 지도 핀과 퀘스트는 instanceId가 다릅니다. 이 번호로 같은 곳인지 봅니다.
    placeContentId: quest.placeContentId || "",
    placeName: quest.placeName,
    placeNameKo: quest.placeNameKo || quest.placeName,
    roadAddress: quest.roadAddress || "",
    placeImageUrl: quest.placeImageUrl || "",
    questTitle: quest.questTitle || "",
    rewardXp: quest.rewardXp || 0,
    category: quest.category,
    placeKind: quest.placeKind || "",
    placeLatitude: quest.placeLatitude,
    placeLongitude: quest.placeLongitude,
    estimatedMinutes: quest.estimatedMinutes || STAY_MINUTES[quest.category] || DEFAULT_STAY_MINUTES,
    // 코스에서 맡은 자리입니다. "meal" | "snack" | "rest", 관광이면 "".
    slot: quest.slot || "",
    // 행사는 열리는 장소와 기간을 함께 남겨, 어디로 언제 가야 하는지 일정에서도 알게 합니다.
    ...(quest.venue ? { venue: quest.venue } : {}),
    ...(quest.availableFrom && quest.availableUntil ? { availableFrom: quest.availableFrom, availableUntil: quest.availableUntil } : {}),
    // 코스에서 고른 이동 방법, 그날 문을 여는 시각, 행사의 운영 시간입니다. 정하지 않은 곳에는 없습니다.
    ...(quest.routeLeg ? { routeLeg: quest.routeLeg } : {}),
    ...(quest.opensAt ? { opensAt: quest.opensAt } : {}),
    ...(quest.eventHours ? { eventHours: quest.eventHours } : {}),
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
 * 입력: 쉬는 자리 종류("meal" | "snack" | "rest"), 걸리는 시간(분), 고유 식별자.
 * 출력: 장소가 정해지지 않은 식사·간식·휴식 항목.
 * 역할: 가게를 고르지 않아도 하루에 먹고 쉬는 시간을 남긴다. 이동은 앞뒤 장소를 바로 잇는다.
 * 호출 예시: const lunch = createBreakItem("meal", 60, "break-1")
 */
export function createBreakItem(slot, minutes, instanceId) {
  return { ...createOwnPlanItem("", instanceId), slot, estimatedMinutes: minutes };
}

/**
 * 입력: 퀘스트, 지도 장소, 계획 항목 가운데 둘.
 * 출력: 같은 장소이면 true.
 * 역할: 지도에서 담은 곳과 퀘스트로 담은 곳을 하나로 본다.
 * 호출 예시: isSamePlace(planItem, quest)
 */
export function isSamePlace(left, right) {
  return left.instanceId === right.instanceId
    || Boolean(left.placeContentId) && left.placeContentId === right.placeContentId;
}

/**
 * 입력: 날짜별 계획, 장소.
 * 출력: 그 장소가 들어 있는 날짜 목록. 이른 날부터 놓는다.
 * 역할: 장소를 볼 때 이미 어느 날 가기로 했는지 알려 준다.
 * 호출 예시: findPlanDates(plans, quest)[0] === "2026-12-24"
 */
export function findPlanDates(plans, place) {
  return Object.keys(plans).filter((dateKey) => plans[dateKey].items.some((item) => isSamePlace(item, place))).sort();
}

/**
 * 입력: 날짜별 계획, 날짜, 더할 항목 목록.
 * 출력: 새 날짜별 계획.
 * 역할: 이미 담은 곳은 두 번 담지 않고 뒤에 이어 붙인다.
 * 호출 예시: plans = addPlanItems(plans, today, course.map(toPlanItem))
 */
export function addPlanItems(plans, dateKey, newItems) {
  const { items } = getDayPlan(plans, dateKey);
  return updateDayPlan(plans, dateKey, {
    items: [...items, ...newItems.filter((item) => !items.some((known) => isSamePlace(known, item)))],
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

/**
 * 입력: 날짜별 계획, 지금 날짜, 옮길 항목 식별자 목록, 옮길 날짜.
 * 출력: 새 날짜별 계획.
 * 역할: 못 간 곳을 다른 날로 미룬다. 그날에 이미 있는 곳은 두 번 넣지 않는다.
 * 호출 예시: plans = movePlanItems(plans, yesterday, ["a", "b"], today)
 */
export function movePlanItems(plans, fromKey, instanceIds, toKey) {
  const moving = getDayPlan(plans, fromKey).items.filter((item) => instanceIds.includes(item.instanceId));
  const left = instanceIds.reduce((next, id) => removePlanItem(next, fromKey, id), plans);
  return addPlanItems(left, toKey, moving);
}

/**
 * 입력: 지금 계획, 바꾸기 전 계획, 바꾼 직후 계획.
 * 출력: 그때 바꾼 것만 되돌린 계획.
 * 역할: 뺀 뒤에 다른 곳을 넣거나 체크했어도 그 일은 남기고, 뺀 곳은 제자리에 넣고 넣은 곳은 뺀다.
 * 호출 예시: undoPlanChange(state.dayPlans, before, after)
 */
export function undoPlanChange(current, before, after) {
  const changedDays = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => before[key] !== after[key]);
  return changedDays.reduce((plans, dateKey) => {
    const day = getDayPlan(plans, dateKey);
    const oldItems = getDayPlan(before, dateKey).items;
    const newItems = getDayPlan(after, dateKey).items;
    if (day.items === newItems) {
      // 그 뒤로 그대로면 순서까지 옛것으로 돌립니다. 코스 순서로 놓은 것을 되돌릴 때 필요합니다.
      return updateDayPlan(plans, dateKey, { items: oldItems });
    }
    const has = (items, id) => items.some(({ instanceId }) => instanceId === id);
    const items = day.items.filter(({ instanceId }) => has(oldItems, instanceId) || !has(newItems, instanceId));
    oldItems.forEach((item, index) => {
      if (!has(newItems, item.instanceId) && !has(items, item.instanceId)) {
        items.splice(index, 0, item);
      }
    });
    return updateDayPlan(plans, dateKey, { items });
  }, current);
}

/**
 * 입력: 하루 계획 항목.
 * 출력: { done, head, groups }. done은 다녀온 곳, head는 첫 장소보다 앞선 위치 없는 일, groups는 장소 하나와 그 뒤에 딸린 위치 없는 일의 묶음.
 * 역할: 순서를 바꿔도 직접 적은 일과 쉬는 시간이 원래 바로 앞에 있던 곳을 따라가게 한다.
 * 호출 예시: const { groups } = groupPlanItems(items)
 */
export function groupPlanItems(items) {
  const head = [];
  const groups = [];
  items.filter((item) => !item.visited).forEach((item) => {
    if (Number.isFinite(item.placeLatitude)) {
      groups.push([item]);
    } else {
      (groups.at(-1) || head).push(item);
    }
  });
  return { done: items.filter((item) => item.visited), head, groups };
}

/**
 * 입력: 하루 계획 항목, 고른 코스의 장소(toRouteItems 결과).
 * 출력: 코스 순서로 놓은 새 항목. 코스에 없는 계획은 지우지 않고 맨 뒤에 남긴다.
 * 역할: 이미 있던 곳은 메모를 지킨 채 순서와 이동 방법만 바꾸고, 새로 고른 곳은 더한다.
 * 호출 예시: const items = applyRoute(day.items, toRouteItems(course))
 */
export function applyRoute(items, routeItems) {
  const { done, head, groups } = groupPlanItems(items);
  const left = [...groups];
  const routed = routeItems.flatMap((stop) => {
    const index = left.findIndex(([item]) => isSamePlace(item, stop));
    const [first, ...followers] = index >= 0 ? left.splice(index, 1)[0] : [toPlanItem(stop)];
    return [{ ...first, routeLeg: stop.routeLeg, opensAt: stop.opensAt }, ...followers];
  });
  return [...done, ...head, ...routed, ...left.flat()];
}
