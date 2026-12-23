// 가고 싶은 곳들을 도는 가장 좋은 순서와 구간마다의 이동 방법을 계산합니다. 통신과 화면은 다루지 않습니다.
//
// 저장한 곳과 일정은 이 기기에만 있으므로 계산도 기기에서 합니다. 들른 곳의 묶음과 마지막 장소가 같은 경로끼리
// 견줘 더 나쁜 것만 버려 나가므로, 가까운 곳부터 잇는 방식과 달리 하루 전체를 보고 순서를 정합니다.

import { estimateLeg, straightMeters } from "./travel-estimate.js";

// 고를 수 있는 이동 방법입니다.
export const ROUTE_MODES = ["walk", "transit", "taxi", "bike"];

// 코스마다의 목표입니다. 이동 1분, 걷는 1m, 1원을 각각 몇 점으로 칠지 정하고, 점수가 낮은 경로를 고릅니다.
export const ROUTE_GOALS = {
  balanced: { sign: "course", label: "골고루", minute: 1, meter: 0.008, won: 1 / 400 },
  fast: { sign: "clock", label: "빠르게", minute: 1, meter: 0.0001, won: 1 / 100000 },
  lessWalk: { sign: "walk", label: "덜 걷기", minute: 0.5, meter: 0.05, won: 1 / 5000 },
  cheap: { sign: "coin", label: "알뜰하게", minute: 0.05, meter: 0.0001, won: 1 / 100 },
};

// 단계마다 남기는 경로의 수입니다. 열 곳까지는 버리는 경로가 없습니다.
const BEAM_SIZE = 4000;
// 같은 장소들을 돌고 같은 곳에서 끝난 경로 가운데 남기는 수입니다. 점수가 조금 나빠도 일찍 끝난 경로가 뒤에서 유리할 수 있습니다.
const LABELS_PER_STATE = 3;

// 하루를 마치는 시각(분)입니다. 야경을 보는 날은 조금 더 늦게까지 봅니다.
const DAY_END = 21 * 60;
const NIGHT_END = 22 * 60;
const EARLY_END = 20 * 60;
// 야경은 이 시각이 지나야 볼 수 있습니다.
const NIGHTVIEW_START = 17 * 60 + 30;
// 버스와 지하철이 다니는 시간입니다. 노선마다 달라 넉넉하게 줄여 잡습니다.
const TRANSIT_HOURS = [6 * 60, 23 * 60];
// 밥을 먹기 좋은 도착 시각입니다.
const MEAL_HOURS = [[11 * 60, 14 * 60], [17 * 60, 20 * 60]];
const EATING_KINDS = ["food"];
// 문 닫는 시각을 모르면 이 시각 전에 나오는 편이 안전한 종류입니다.
const DAYTIME_CATEGORIES = ["science", "culture", "heritage"];
const DAYTIME_END = 18 * 60;
const OFF_HOURS_PENALTY = 30;
// 기다리는 1분을 몇 점으로 칠지와, 탈 때마다 더하는 점수입니다. 택시를 부르고 기다리는 번거로움입니다.
const WAIT_WEIGHT = 0.3;
const TAXI_HAIL_MINUTES = 4;

// 걷기를 고르지 않아도 이만큼은 걷습니다. 버스나 택시는 이보다 멀 때부터 고려합니다.
const SHORT_HOP_METERS = 300;
const RIDE_MIN_METERS = 700;
const BIKE_RANGE_METERS = [500, 5000];
// 짧은 거리는 걸어도 힘들지 않으므로 이만큼만 셉니다. 바로 옆을 두고 택시로 먼 곳부터 도는 코스를 막습니다.
const SHORT_HOP_WEIGHT = 0.2;
// 다른 방법을 고르지 않고 걷기만 골랐을 때 한 번에 걷는 최대 거리입니다.
const WALK_ONLY_LIMIT_METERS = 2500;

// 배려할 점마다의 [한 번에 걷는 최대 거리(m), 1분에 걷는 거리(m)]입니다. 서버 domain/traveler.py의 NEED_LIMITS와 같은 값입니다.
export const NEED_WALK_LIMITS = {
  senior: [500, 50], wheelchair: [500, 50], knee: [300, 45], pregnant: [500, 50], stroller: [700, 55], child: [700, 50],
};
const SENIOR_AGE_WALK_LIMIT = [800, 58];
const DEFAULT_WALK_LIMIT = [1500, 67];

/**
 * 입력: 취향 조사의 여행자 답(없으면 빈 객체), 고른 이동 방법.
 * 출력: { walkLimit, walkSpeed, isCareful, dayEnd }.
 * 역할: 거동이 불편한 일행이 있으면 짧고 느리게 걷고, 자전거를 빼고, 일찍 마친다.
 * 호출 예시: getTravelLimits({ needs: ["knee"] }, ["walk", "taxi"]).walkLimit === 300
 */
export function getTravelLimits(traveler, modes) {
  const rows = (traveler?.needs || []).map((need) => NEED_WALK_LIMITS[need]).filter(Boolean);
  if (traveler?.ageGroup === "senior") {
    rows.push(SENIOR_AGE_WALK_LIMIT);
  }
  const isCareful = rows.length > 0;
  const isWalkOnly = modes.every((mode) => mode === "walk");
  const limits = isCareful ? rows : [DEFAULT_WALK_LIMIT];
  return {
    walkLimit: isWalkOnly && !isCareful ? WALK_ONLY_LIMIT_METERS : Math.min(...limits.map(([limit]) => limit)),
    walkSpeed: Math.min(...limits.map(([, speed]) => speed)),
    isCareful,
    dayEnd: isCareful && !(traveler.needs || []).every((need) => ["wheelchair", "knee"].includes(need)) ? EARLY_END : DAY_END,
  };
}

/**
 * 입력: "HH:MM"(모르면 빈 문자열).
 * 출력: 자정부터의 분. 모르면 null.
 * 역할: 시각을 더하고 견줄 수 있는 수로 바꾼다.
 * 호출 예시: toMinutes("09:30") === 570
 */
export function toMinutes(time) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time || "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * 입력: 장소(visitInfo, eventHours, 기간, 종류), 날짜 "YYYY-MM-DD".
 * 출력: { opens, closes, startsAt, isOpen, isKnown }. 시각은 분이고 모르면 null, isKnown은 여닫는 시각을 확인했는지 여부.
 * 역할: 행사 기간과 운영 시간, 쉬는 요일, 야경 시간을 한 모양으로 읽는다. 끝나는 시각이 없는 공연은 시작 시각까지 가야 한다.
 * 호출 예시: getVisitWindow(museum, "2026-12-28").isOpen === false  // 월요일 휴관
 */
export function getVisitWindow(place, dateKey) {
  const { visitInfo, eventHours } = place;
  // 0은 월요일입니다.
  const weekday = (new Date(`${dateKey}T00:00:00Z`).getUTCDay() + 6) % 7;
  const isOutOfPeriod = Boolean(place.availableFrom && place.availableUntil)
    && (dateKey < place.availableFrom || dateKey > place.availableUntil);
  const isDayOff = Boolean(visitInfo?.closedWeekdays?.includes(weekday))
    || Boolean(eventHours?.weekdays?.length && !eventHours.weekdays.includes(weekday));
  const hours = eventHours?.opens ? eventHours : visitInfo || {};
  let opens = toMinutes(hours.opens);
  let closes = toMinutes(hours.closes);
  // 밤 12시를 넘겨 닫는 곳은 하루가 끝날 때까지 여는 것으로 봅니다.
  if (closes !== null && opens !== null && closes <= opens) {
    closes = 24 * 60;
  }
  const isKnown = opens !== null;
  if (place.category === "nightview") {
    opens = Math.max(opens ?? 0, NIGHTVIEW_START);
  }
  return { opens, closes, startsAt: eventHours?.opens && !eventHours.closes ? opens : null, isOpen: !isOutOfPeriod && !isDayOff, isKnown };
}

/**
 * 입력: 출발과 도착 좌표, 고른 이동 방법, 걷기 한도, 인원.
 * 출력: 이 구간에서 쓸 수 있는 이동 목록. 갈 방법이 없으면 빈 목록.
 * 역할: 구간마다 알맞은 방법이 달라 한 코스 안에서 걷기, 버스, 택시가 섞이게 한다.
 * 호출 예시: listLegOptions(station, bakery, ["walk", "taxi"], limits, 2)
 */
export function listLegOptions(from, to, modes, { walkLimit, walkSpeed, isCareful }, people = 1) {
  const estimate = (mode) => estimateLeg(from, to, mode, { people, walkSpeed });
  const walk = estimate("walk");
  const meters = walk.distanceMeters;
  const options = meters <= (modes.includes("walk") ? walkLimit : Math.min(SHORT_HOP_METERS, walkLimit)) ? [walk] : [];
  // 걸어갈 수 없는 구간은 가까워도 탈 수 있게 합니다.
  const isRideable = meters > RIDE_MIN_METERS || options.length === 0;
  if (isRideable) {
    options.push(...["transit", "taxi"].filter((mode) => modes.includes(mode)).map(estimate));
  }
  if (modes.includes("bike") && !isCareful && meters >= BIKE_RANGE_METERS[0] && meters <= BIKE_RANGE_METERS[1]) {
    options.push(estimate("bike"));
  }
  return options;
}

/**
 * 입력: 코스에 넣을 장소.
 * 출력: { latitude, longitude }.
 * 역할: 계획 항목의 좌표 이름을 이동 계산이 쓰는 이름으로 바꾼다.
 * 호출 예시: pointOf(place)
 */
const pointOf = (place) => ({ latitude: place.placeLatitude, longitude: place.placeLongitude });

/**
 * 입력: 장소 정보 { place, stay, window }, 앞 장소에서 나선 시각, 이동(첫 장소라 모르면 null), 하루를 마치는 시각.
 * 출력: { arrive, begin, leave }. 문을 닫았거나 하루가 끝나면 null.
 * 역할: 닿는 시각, 문 열기를 기다린 뒤 시작하는 시각, 나오는 시각을 잰다.
 * 호출 예시: visitAt(stop, 600, leg, 1260)?.leave
 */
function visitAt({ place, stay, window }, clock, leg, dayEnd) {
  if (leg?.mode === "transit" && (clock < TRANSIT_HOURS[0] || clock + leg.minutes > TRANSIT_HOURS[1])) {
    return null;
  }
  const arrive = clock + (leg?.minutes || 0);
  if (window.startsAt !== null && arrive > window.startsAt) {
    return null;
  }
  const begin = Math.max(arrive, window.opens ?? 0);
  const leave = begin + stay;
  const isLate = leave > (place.category === "nightview" || window.startsAt !== null ? Math.max(dayEnd, NIGHT_END) : dayEnd);
  return isLate || (window.closes !== null && leave > window.closes) ? null : { arrive, begin, leave };
}

/**
 * 입력: 장소 정보, 바로 앞 장소 정보(없으면 null), 들르는 시각, 이동(없으면 null), 코스의 목표.
 * 출력: 더할 점수. 낮을수록 좋다.
 * 역할: 이동 시간, 걷는 거리, 비용에 기다림, 끼니때, 문 닫을 걱정을 더해 한 수로 견준다.
 * 호출 예시: scoreVisit(stop, previous, visit, leg, ROUTE_GOALS.cheap)
 */
function scoreVisit({ place, window }, previous, { arrive, begin, leave }, leg, goal) {
  const walked = leg && leg.walkMeters * (leg.walkMeters <= SHORT_HOP_METERS ? SHORT_HOP_WEIGHT : 1);
  const travel = leg
    ? (leg.minutes + (leg.mode === "taxi" ? TAXI_HAIL_MINUTES : 0)) * goal.minute + walked * goal.meter + leg.fareWon * goal.won
    : 0;
  const isMeal = EATING_KINDS.includes(place.placeKind);
  const isOffMeal = isMeal && !MEAL_HOURS.some(([from, to]) => begin >= from && begin <= to);
  const isDoubleMeal = isMeal && EATING_KINDS.includes(previous?.place.placeKind);
  const isRisky = !window.isKnown && DAYTIME_CATEGORIES.includes(place.category) && leave > DAYTIME_END;
  return travel + (begin - arrive) * WAIT_WEIGHT + [isOffMeal, isDoubleMeal, isRisky].filter(Boolean).length * OFF_HOURS_PENALTY;
}

/**
 * 입력: 장소 정보 목록, { start, startTime, dayEnd, optionsOf }, 목표, 적힌 순서를 그대로 지킬지 여부.
 * 출력: 가장 많은 곳을 들르면서 점수가 가장 낮은 { order, legs, cost }. 한 곳도 못 가면 null.
 * 역할: 한 곳씩 늘려 가며, 같은 곳들을 돌고 같은 곳에서 끝난 경로끼리만 견줘 순서와 이동 방법을 함께 정한다.
 * 호출 예시: const best = searchRoute(stops, context, ROUTE_GOALS.fast)
 */
function searchRoute(stops, { startTime, dayEnd, optionsOf }, goal, isFixed = false) {
  let level = [{ mask: 0, last: -1, clock: startTime, cost: 0, before: null, leg: null }];
  let best = null;
  while (level.length > 0) {
    // 같은 묶음과 마지막 장소마다 남긴 경로입니다.
    const next = new Map();
    level.forEach((label) => stops.forEach((stop, index) => {
      if (label.mask & (1 << index) || (isFixed && index !== label.last + 1)) {
        return;
      }
      optionsOf(label.last, index).forEach((leg) => {
        const visit = visitAt(stop, label.clock, leg, dayEnd);
        if (!visit) {
          return;
        }
        const cost = label.cost + scoreVisit(stop, stops[label.last] || null, visit, leg, goal);
        const mask = label.mask | (1 << index);
        const key = mask * 32 + index;
        const rivals = next.get(key) || [];
        if (rivals.some((rival) => rival.cost <= cost && rival.clock <= visit.leave)) {
          return;
        }
        const kept = rivals.filter((rival) => rival.cost < cost || rival.clock < visit.leave);
        kept.push({ mask, last: index, clock: visit.leave, cost, before: label, leg });
        kept.sort((left, right) => left.cost - right.cost);
        next.set(key, kept.slice(0, LABELS_PER_STATE));
      });
    }));
    level = [...next.values()].flat().sort((left, right) => left.cost - right.cost).slice(0, BEAM_SIZE);
    best = level[0] || best;
  }
  if (!best) {
    return null;
  }
  const order = [];
  const legs = [];
  for (let label = best; label.before; label = label.before) {
    order.unshift(label.last);
    legs.unshift(label.leg);
  }
  return { order, legs, cost: best.cost };
}

/**
 * 입력: 장소 정보 목록(들르는 순서), 구간마다의 이동, 출발 시각(분), 하루를 마치는 시각.
 * 출력: { stops, totals }. stops는 { place, leg, arrive, begin, leave, isLate }, totals는 { minutes, walkMeters, fareWon, waitMinutes, endTime }.
 * 역할: 고른 순서와 이동 방법으로 하루를 처음부터 다시 잰다. 이동 방법을 손으로 바꿔 늦게 되면 isLate로 알린다.
 * 호출 예시: const { totals } = buildTimeline(stops, legs, 600, 1260)
 */
function buildTimeline(stops, legs, startTime, dayEnd) {
  let clock = startTime;
  const timed = stops.map((stop, index) => {
    const leg = legs[index];
    const visit = visitAt(stop, clock, leg, dayEnd);
    const arrive = clock + (leg?.minutes || 0);
    const begin = visit?.begin ?? Math.max(arrive, stop.window.opens ?? 0);
    clock = begin + stop.stay;
    return { ...stop, leg, arrive, begin, leave: clock, isLate: !visit };
  });
  const add = (pick) => timed.reduce((total, stop) => total + pick(stop), 0);
  return {
    stops: timed,
    totals: {
      minutes: add(({ leg }) => leg?.minutes || 0), walkMeters: add(({ leg }) => leg?.walkMeters || 0),
      fareWon: add(({ leg }) => leg?.fareWon || 0), waitMinutes: add(({ arrive, begin }) => begin - arrive), endTime: clock,
    },
  };
}

/**
 * 입력: { places: 좌표가 있는 장소, start: 출발 좌표(모르면 null), startTime: 출발 시각(분), dateKey, modes: 고른 이동 방법, people, traveler }.
 * 출력: { courses, closed, before }. courses는 목표가 다른 코스 { goals, stops, totals, left }이고 left는 그 코스에 못 넣은 곳
 *       { place, reason: "far" | "time" }, closed는 그날 열지 않는 곳 { place, reason: "closed" }, before는 받은 순서 그대로 돌 때의 합계(다 돌 수 없으면 null).
 * 역할: 순서와 이동 방법을 목표마다 따로 정하고, 시간, 걷는 거리, 비용이 같은 코스는 하나로 합친다.
 * 호출 예시: const { courses } = planRoutes({ places, start: null, startTime: 600, dateKey, modes: ["walk", "taxi"], people: 2 })
 */
export function planRoutes({ places, start, startTime, dateKey, modes, people = 1, traveler = {} }) {
  const limits = getTravelLimits(traveler, modes);
  // 저녁에 출발하면 세 시간은 돌 수 있게 합니다.
  const dayEnd = Math.min(24 * 60, Math.max(limits.dayEnd, startTime + 180));
  const all = places.map((place) => ({ place, stay: place.estimatedMinutes || 40, window: getVisitWindow(place, dateKey) }));
  const closed = all.filter(({ window }) => !window.isOpen);
  const stops = all.filter(({ window }) => window.isOpen);

  // 같은 두 곳 사이의 이동은 여러 번 쓰이므로 한 번만 계산합니다.
  const cache = new Map();
  const optionsOf = (from, to) => {
    const key = from * 32 + to;
    if (!cache.has(key)) {
      const origin = from < 0 ? start : pointOf(stops[from].place);
      cache.set(key, origin ? listLegOptions(origin, pointOf(stops[to].place), modes, limits, people) : [null]);
    }
    return cache.get(key);
  };
  const context = { startTime, dayEnd, optionsOf };
  const explain = (stop) => {
    const index = stops.indexOf(stop);
    const canCome = [...(start ? [-1] : []), ...stops.keys()].some((from) => from !== index && optionsOf(from, index).length > 0);
    return { place: stop.place, reason: canCome || stops.length === 1 ? "time" : "far" };
  };

  const byTotals = new Map();
  Object.keys(ROUTE_GOALS).forEach((goal) => {
    const found = searchRoute(stops, context, ROUTE_GOALS[goal]);
    if (!found) {
      return;
    }
    const timeline = buildTimeline(found.order.map((index) => stops[index]), found.legs, startTime, dayEnd);
    // 도는 방향만 반대인 코스처럼 걸리는 시간, 걷는 거리, 비용이 같으면 견줄 것이 없습니다.
    const { minutes, walkMeters, fareWon } = timeline.totals;
    const shape = [found.order.length, minutes, walkMeters, fareWon].join("|");
    if (byTotals.has(shape)) {
      byTotals.get(shape).goals.push(goal);
      return;
    }
    byTotals.set(shape, {
      goals: [goal],
      ...timeline,
      left: stops.filter((stop, index) => !found.order.includes(index)).map(explain),
      startTime, dayEnd, limits, people,
    });
  });
  const kept = searchRoute(stops, context, ROUTE_GOALS.balanced, true);
  return {
    courses: [...byTotals.values()],
    closed: closed.map(({ place }) => ({ place, reason: "closed" })),
    before: kept?.order.length === stops.length
      ? buildTimeline(stops, kept.legs, startTime, dayEnd).totals : null,
  };
}

/**
 * 입력: planRoutes()의 코스, 바꿀 구간의 순서, 새 이동 방법.
 * 출력: 그 구간만 다른 방법으로 가는 새 코스. 순서는 그대로다.
 * 역할: 추천한 뒤에도 한 구간만 택시나 버스로 바꿔 볼 수 있게 한다.
 * 호출 예시: const changed = changeLegMode(course, 2, "taxi")
 */
export function changeLegMode(course, index, mode) {
  const legs = course.stops.map(({ leg }, at) => (at === index && leg
    ? estimateLeg(leg.from, leg.to, mode, { people: course.people, walkSpeed: course.limits.walkSpeed }) : leg));
  return { ...course, ...buildTimeline(course.stops, legs, course.startTime, course.dayEnd) };
}

/**
 * 입력: planRoutes()의 코스, 앞 장소의 식별자(출발지에서 바로 가면 "").
 * 출력: 순서대로 놓은 장소. 이동 방법과 문 여는 시각을 함께 적는다.
 * 역할: 일정에 넣은 뒤에도 같은 이동 방법과 도착 시각이 보이게 한다.
 * 호출 예시: const items = toRouteItems(course).map(...)
 */
export function toRouteItems(course, firstFromId = "") {
  const toClock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return course.stops.map(({ place, leg, begin, arrive }, index) => ({
    ...place,
    opensAt: begin > arrive ? toClock(begin) : "",
    routeLeg: leg ? {
      mode: leg.mode, people: course.people, walkSpeed: course.limits.walkSpeed,
      fromId: index > 0 ? course.stops[index - 1].place.instanceId : firstFromId,
    } : null,
  }));
}

/**
 * 입력: 장소 목록, 최대 수, 기준이 되는 좌표(모르면 null).
 * 출력: 서로 가까운 장소만 남긴 목록.
 * 역할: 저장한 곳이 많으면 하루에 돌 만한 곳을 먼저 골라 둔다. 기간이 정해진 행사는 거리와 상관없이 앞에 둔다.
 * 호출 예시: pickNearby(savedPlaces, 6, here)
 */
export function pickNearby(places, count, point) {
  const distancesFrom = (center) => (place) => straightMeters(center, pointOf(place));
  const pick = (center) => {
    const distance = distancesFrom(center);
    return [...places].sort((left, right) => Number(Boolean(right.availableUntil)) - Number(Boolean(left.availableUntil))
      || distance(left) - distance(right)).slice(0, count);
  };
  if (places.length <= count) {
    return [...places];
  }
  if (point) {
    return pick(point);
  }
  // 출발지를 모르면 가장 촘촘하게 모인 곳을 찾습니다.
  return places.map((place) => pick(pointOf(place)))
    .map((group) => ({ group, spread: group.reduce((total, place) => total + distancesFrom(pointOf(group[0]))(place), 0) }))
    .sort((left, right) => left.spread - right.spread)[0].group;
}
