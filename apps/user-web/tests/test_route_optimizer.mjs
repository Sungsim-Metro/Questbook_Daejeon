// 저장한 곳을 도는 순서와 이동 방법 계산을 검사합니다. 실행: node --test apps/user-web/tests/test_route_optimizer.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { toPlanItem } from "../src/day-plan.js";
import {
  changeLegMode, getVisitWindow, NEED_WALK_LIMITS, pickNearby, planRoutes, ROUTE_GOALS, toRouteItems,
} from "../src/route-optimizer.js";
import { parseRouteChoice, pickFirstCourse, toClock } from "../src/route-planner.js";
import { buildLegs, estimateLeg, getPlanTimes } from "../src/travel-estimate.js";

// 2026-12-23은 수요일입니다.
const DATE = "2026-12-23";
const at = (id, latitude, longitude, extra = {}) => ({
  instanceId: id, placeName: id, placeLatitude: latitude, placeLongitude: longitude, estimatedMinutes: 40, category: "nature", ...extra,
});
const station = at("station", 36.3324, 127.4342);
const bakery = at("bakery", 36.3277, 127.4273);
const market = at("market", 36.3295, 127.4315);
const expo = at("expo", 36.3766, 127.3868);
const museum = at("museum", 36.3665, 127.3885);
const spa = at("spa", 36.3535, 127.3415);
const plan = (places, options = {}) => planRoutes({
  places, start: null, startTime: 600, dateKey: DATE, modes: ["walk", "transit", "taxi"], ...options,
});
const ids = (course) => course.stops.map(({ place }) => place.instanceId);
const byGoal = ({ courses }, goal) => courses.find(({ goals }) => goals.includes(goal));

test("왔다 갔다 하는 순서를 한 방향으로 풀고, 받은 순서보다 이동이 짧다", () => {
  const result = plan([bakery, expo, market, spa, station, museum]);
  const fast = byGoal(result, "fast");
  assert.equal(fast.stops.length, 6);
  const order = ids(fast);
  const downtown = ["bakery", "market", "station"].map((id) => order.indexOf(id)).sort();
  assert.ok(String(downtown) === "0,1,2" || String(downtown) === "3,4,5", order.join());
  assert.ok(fast.totals.minutes < result.before.minutes);
});

test("모든 순서를 하나씩 따져 본 것보다 나쁘지 않다", () => {
  const places = [bakery, expo, market, spa, station, museum];
  const permute = (list) => (list.length < 2 ? [list] : list.flatMap((item, index) => permute(list.toSpliced(index, 1)).map((rest) => [item, ...rest])));
  // 택시만 고르면 가까운 곳은 걷고 먼 곳은 택시를 타므로, 순서마다 걸리는 시간이 하나로 정해집니다.
  const cost = (order) => order.slice(1).reduce((total, place, index) => {
    const point = ({ placeLatitude, placeLongitude }) => ({ latitude: placeLatitude, longitude: placeLongitude });
    const walk = estimateLeg(point(order[index]), point(place), "walk");
    const leg = walk.distanceMeters <= 300 ? walk : estimateLeg(point(order[index]), point(place), "taxi");
    const goal = ROUTE_GOALS.balanced;
    return total + (leg.minutes + (leg.mode === "taxi" ? 4 : 0)) * goal.minute + leg.walkMeters * 0.2 * goal.meter + leg.fareWon * goal.won;
  }, 0);
  const course = byGoal(plan(places, { modes: ["taxi"] }), "balanced");
  const best = Math.min(...permute(places).map(cost));
  assert.ok(Math.abs(cost(course.stops.map(({ place }) => place)) - best) < 1e-9);
});

test("목표에 따라 걷는 거리와 비용이 달라지고, 한 코스 안에서 이동 방법이 섞인다", () => {
  const result = plan([station, bakery, market, expo, museum]);
  const [lessWalk, cheap] = ["lessWalk", "cheap"].map((goal) => byGoal(result, goal));
  assert.ok(lessWalk.totals.walkMeters < cheap.totals.walkMeters);
  assert.ok(cheap.totals.fareWon < lessWalk.totals.fareWon);
  assert.deepEqual([...new Set(cheap.stops.slice(1).map(({ leg }) => leg.mode))].sort(), ["transit", "walk"]);
  assert.ok(result.courses.length >= 2);
  assert.equal(new Set(result.courses.flatMap(({ goals }) => goals)).size, result.courses.flatMap(({ goals }) => goals).length);
});

test("덜 걷는 코스도 바로 옆 장소는 이어서 걷고 멀리 돌지 않는다", () => {
  const next = at("next", 36.3338, 127.4342);
  const { totals, stops } = byGoal(plan([station, expo, next, museum]), "lessWalk");
  const order = stops.map(({ place }) => place.instanceId);
  assert.equal(Math.abs(order.indexOf("station") - order.indexOf("next")), 1);
  assert.ok(totals.walkMeters <= 700);
});

test("고른 이동 방법만 쓰고, 버스비는 사람마다 택시비는 네 명마다 더한다", () => {
  const legsOf = (options) => byGoal(plan([station, expo], options), "fast").stops[1].leg;
  assert.equal(legsOf({ modes: ["transit"], people: 3 }).fareWon, 4500);
  assert.equal(legsOf({ modes: ["taxi"], people: 5 }).fareWon, legsOf({ modes: ["taxi"], people: 4 }).fareWon * 2);
  const walking = plan([station, bakery, expo], { modes: ["walk"] });
  assert.deepEqual(walking.courses[0].left.map(({ place, reason }) => [place.instanceId, reason]), [["expo", "far"]]);
});

test("거동이 불편하면 조금만 걷고 자전거를 타지 않으며 서버와 같은 한도를 쓴다", () => {
  const options = { modes: ["walk", "taxi", "bike"], traveler: { needs: ["knee"] } };
  plan([station, bakery, expo], options).courses.forEach(({ stops }) => stops.forEach(({ leg }) => {
    assert.ok(!leg || leg.mode === "taxi" || leg.mode === "walk" && leg.distanceMeters <= 300);
  }));
  const python = readFileSync(new URL("../../../services/app-api/src/questbook_api/domain/traveler.py", import.meta.url), "utf8");
  Object.entries(NEED_WALK_LIMITS).forEach(([need, [limit, speed]]) => assert.match(python, new RegExp(`"${need}": \\(${limit}, ${speed},`)));
});

test("행사는 기간, 요일, 운영 시간에 맞춰 넣고 못 가는 날이면 이유를 알린다", () => {
  const nightMarket = { ...spa, availableFrom: "2026-11-06", availableUntil: "2026-12-31", eventHours: { opens: "18:00", closes: "22:00", weekdays: [4, 5] } };
  assert.equal(plan([nightMarket, station]).closed[0].reason, "closed");
  const friday = plan([nightMarket, station, bakery], { dateKey: "2026-12-25", startTime: 15 * 60 });
  const stop = friday.courses[0].stops.at(-1);
  assert.equal(stop.place.instanceId, "spa");
  assert.equal(stop.begin, 18 * 60);
  assert.equal(getVisitWindow(nightMarket, "2027-01-01").isOpen, false);
  // 끝나는 시각이 없는 공연은 시작 시각 전에 도착해야 합니다.
  const show = { ...expo, eventHours: { opens: "14:00", closes: "", weekdays: [] } };
  const withShow = plan([show, station, bakery, museum]).courses[0].stops.find(({ place }) => place.instanceId === "expo");
  assert.ok(withShow.arrive <= 14 * 60 && withShow.begin === 14 * 60);
  assert.equal(plan([show], { startTime: 15 * 60 }).courses.length, 0);
});

test("쉬는 요일과 닫는 시각을 지키고 야경은 저녁에, 밥집은 끼니때 간다", () => {
  const closedToday = { ...museum, visitInfo: { opens: "10:00", closes: "17:00", closedWeekdays: [2] } };
  assert.equal(plan([closedToday, station]).closed.length, 1);
  const open = { ...museum, visitInfo: { opens: "10:00", closes: "11:00", closedWeekdays: [] } };
  const night = { ...spa, category: "nightview" };
  const food = { ...market, category: "noodle", placeKind: "food" };
  const { stops } = byGoal(plan([night, food, station, bakery, open]), "balanced");
  const find = (id) => stops.find(({ place }) => place.instanceId === id);
  assert.ok(find("museum").leave <= 11 * 60);
  assert.ok(find("spa").begin >= 17 * 60 + 30);
  assert.ok(find("market").begin >= 11 * 60 && find("market").begin <= 14 * 60);
});

test("하루에 다 못 가면 남는 곳을 알리고, 한 구간만 다른 방법으로 바꿀 수 있다", () => {
  const long = [station, bakery, market, expo, museum, spa].map((place) => ({ ...place, estimatedMinutes: 150 }));
  const { courses } = plan(long);
  assert.ok(courses[0].left.length > 0 && courses[0].left.every(({ reason }) => reason === "time"));
  assert.equal(courses[0].left.length + courses[0].stops.length, 6);
  const course = byGoal(plan([station, expo]), "cheap");
  const changed = changeLegMode(course, 1, "taxi");
  assert.equal(changed.stops[1].leg.mode, "taxi");
  assert.ok(changed.totals.endTime < course.totals.endTime && changed.totals.fareWon > course.totals.fareWon);
  assert.equal(course.stops[1].leg.mode, "transit");
});

test("일정에 넣은 뒤에도 같은 이동 방법과 시각이 나오고, 순서를 바꾸면 거리로 다시 정한다", () => {
  const course = byGoal(plan([station, { ...expo, visitInfo: { opens: "14:00", closes: "22:00", closedWeekdays: [] } }], { people: 2 }), "cheap");
  const items = toRouteItems(course).map(toPlanItem);
  const legs = buildLegs(items);
  const bus = legs.find(Boolean);
  assert.equal(bus.mode, "transit");
  assert.equal(bus.fareWon, 3000);
  const { endTime } = getPlanTimes(items, legs, "10:00");
  const rounded = Math.ceil(course.totals.endTime / 5) * 5;
  assert.equal(endTime, `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`);
  assert.equal(buildLegs([...items].reverse())[1].mode, "taxi");
});

test("저장한 곳이 많으면 서로 가까운 곳과 기간이 정해진 행사를 먼저 고른다", () => {
  const event = { ...spa, instanceId: "event", availableFrom: DATE, availableUntil: DATE };
  const picked = pickNearby([expo, station, museum, bakery, market, event], 4, { latitude: 36.33, longitude: 127.43 });
  assert.deepEqual(picked.map(({ instanceId }) => instanceId).sort(), ["bakery", "event", "market", "station"]);
  assert.deepEqual(pickNearby([expo, station, bakery, market], 3, null).map(({ instanceId }) => instanceId).sort(), ["bakery", "market", "station"]);
});

test("열두 곳도 오래 멈추지 않고 계산한다", () => {
  const places = Array.from({ length: 12 }, (_, index) => at(`p${index}`, 36.32 + (index * 7 % 12) * 0.005, 127.34 + (index * 5 % 12) * 0.008, { estimatedMinutes: 30 }));
  const begun = performance.now();
  assert.ok(plan(places).courses.length > 0);
  assert.ok(performance.now() - begun < 4000);
});

test("취향 조사의 이동 방법과 배려할 점에 맞는 코스를 먼저 편다", () => {
  const courses = [{ goals: ["balanced"] }, { goals: ["fast", "lessWalk"] }, { goals: ["cheap"] }];
  assert.equal(pickFirstCourse(courses, {}), 0);
  assert.equal(pickFirstCourse(courses, { transport: "transit" }), 2);
  assert.equal(pickFirstCourse(courses, { transport: "transit", needs: ["knee"] }), 1);
  assert.deepEqual(parseRouteChoice(null, { transport: "bike" }).modes, ["walk", "transit", "taxi", "bike"]);
  assert.deepEqual(parseRouteChoice('{"modes":["taxi","rocket"],"people":99}', {}), { modes: ["taxi"], people: 8 });
  assert.equal(parseRouteChoice("깨진 값", {}).people, 1);
  assert.equal(toClock(612), "10:15");
});
