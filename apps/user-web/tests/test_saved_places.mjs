// 가고 싶은 곳 저장과 날짜 옮기기, 순서 정리의 순수 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_saved_places.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {
  addPlanItems, createBreakItem, createOwnPlanItem, findPlanDates, getDayPlan, movePlanItems, parseDayPlans, applyRoute, undoPlanChange, updatePlanItem,
  toPlanItem, updateDayPlan,
} from "../src/day-plan.js";
import { isPlaceSaved, parseSavedPlaces, toggleSavedPlace } from "../src/saved-places.js";
import { listStripDays, shiftDateKey } from "../src/today-plan.js";
import { buildLegs, getPlanTimes, sumLegs } from "../src/travel-estimate.js";

const place = (id, longitude, extra = {}) => ({
  instanceId: `quest-${id}`, placeContentId: id, placeName: id, category: "bread", placeLatitude: 36.33, placeLongitude: longitude, ...extra,
});

test("같은 곳은 지도 핀으로 저장해도 퀘스트로 저장한 것과 하나로 본다", () => {
  const saved = toggleSavedPlace([], place("bakery", 127.4));
  const pin = place("bakery", 127.4, { instanceId: "place:bakery" });
  assert.equal(isPlaceSaved(saved, pin), true);
  assert.deepEqual(toggleSavedPlace(saved, pin), []);
  // 번호가 없는 곳끼리는 instanceId가 같을 때만 같은 곳입니다.
  assert.equal(isPlaceSaved([createOwnPlanItem("숙소", "own-1")], createOwnPlanItem("숙소", "own-2")), false);
});

test("저장 값이 깨졌으면 빈 목록으로 시작한다", () => {
  assert.deepEqual(parseSavedPlaces(null), []);
  assert.deepEqual(parseSavedPlaces("{"), []);
  assert.deepEqual(parseSavedPlaces("[null, {\"instanceId\": \"a\"}]"), []);
});

test("이미 담은 곳은 다른 instanceId로도 두 번 담기지 않고, 어느 날 담았는지 찾는다", () => {
  let plans = addPlanItems({}, "2026-12-24", [toPlanItem(place("bakery", 127.4, { instanceId: "place:bakery" }))]);
  plans = addPlanItems(plans, "2026-12-24", [toPlanItem(place("bakery", 127.4))]);
  assert.equal(getDayPlan(plans, "2026-12-24").items.length, 1);
  assert.deepEqual(findPlanDates(plans, place("bakery", 127.4)), ["2026-12-24"]);
});

test("다른 날로 옮기면 원래 날에서 빠지고 메모는 남는다", () => {
  let plans = addPlanItems({}, "2026-12-23", [place("a", 127.4), place("b", 127.41)].map(toPlanItem));
  plans = updatePlanItem(plans, "2026-12-23", "quest-a", { memo: "예약함" });
  plans = movePlanItems(plans, "2026-12-23", ["quest-a", "quest-b"], "2026-12-24");
  assert.equal(plans["2026-12-23"], undefined);
  assert.deepEqual(plans["2026-12-24"].items.map((item) => item.memo), ["예약함", ""]);
});

test("코스 순서로 놓아도 다녀온 곳은 앞에, 직접 적은 일은 원래 앞에 있던 곳 뒤에 남는다", () => {
  const spot = (name, latitude, extra = {}) => ({ ...toPlanItem({ instanceId: name, placeName: name, placeLatitude: latitude, placeLongitude: 127.4 }), ...extra });
  const items = [
    spot("done", 36.3, { visited: true }), spot("far", 36.4, { memo: "예약" }), createOwnPlanItem("far 근처 숙소", "own"), spot("near", 36.31), spot("skipped", 36.5),
  ];
  const routeLeg = { mode: "taxi", people: 2, walkSpeed: 67, fromId: "near" };
  const routed = applyRoute(items, [
    { instanceId: "near", routeLeg: null, opensAt: "" }, { instanceId: "far", routeLeg, opensAt: "18:00" },
    { instanceId: "new", placeName: "new", placeLatitude: 36.2, placeLongitude: 127.4, routeLeg: null, opensAt: "" },
  ]);
  assert.deepEqual(routed.map((item) => item.placeName), ["done", "near", "far", "far 근처 숙소", "new", "skipped"]);
  assert.equal(routed[2].memo, "예약");
  assert.deepEqual(routed[2].routeLeg, routeLeg);
  assert.equal(routed[2].opensAt, "18:00");
  assert.deepEqual(applyRoute([], []), []);
});

test("장소 없는 휴식은 시간만 보내고 앞뒤 장소의 이동을 끊지 않는다", () => {
  const items = [toPlanItem(place("a", 127.4)), createBreakItem("rest", 20, "break-1"), toPlanItem(place("b", 127.405))];
  const legs = buildLegs(items);
  assert.equal(legs[1], undefined);
  assert.equal(legs[2].mode, "walk");
  assert.equal(sumLegs(legs).unknownCount, 0);
  // 10:00 도착, 빵집 30분, 휴식 20분, 걷기 9분입니다.
  assert.deepEqual(getPlanTimes(items, legs, "10:00").arrivals, ["10:00", "10:30", "11:00"]);
});

test("출발 시각은 저장되고, 잘못된 값은 버린다", () => {
  const plans = updateDayPlan(addPlanItems({}, "2026-12-24", [toPlanItem(place("a", 127.4))]), "2026-12-24", { start: "09:30" });
  assert.equal(parseDayPlans(JSON.stringify(plans))["2026-12-24"].start, "09:30");
  assert.equal(parseDayPlans('{"2026-12-24":{"items":[],"note":"메모","start":"아침"}}')["2026-12-24"].start, "");
});

test("날짜 줄은 어제부터 이레를 보여 주고, 먼 날은 가운데에 둔다", () => {
  assert.equal(shiftDateKey("2026-12-31", 1), "2027-01-01");
  assert.deepEqual([listStripDays("2026-12-23", "2026-12-23")[0], listStripDays("2026-12-23", "2026-12-23").at(-1)], ["2026-12-22", "2026-12-27"]);
  assert.equal(listStripDays("2027-01-20", "2026-12-23")[3], "2027-01-20");
});

test("되돌리기는 그 사이 넣거나 체크한 것을 남기고 뺀 곳만 제자리에 넣는다", () => {
  const day = "2026-12-24";
  const before = addPlanItems({}, day, [{ instanceId: "a" }, { instanceId: "b" }, { instanceId: "c" }]);
  const after = { ...before, [day]: { ...before[day], items: before[day].items.filter(({ instanceId }) => instanceId !== "b") } };
  const later = updatePlanItem(addPlanItems(after, day, [{ instanceId: "d" }]), day, "a", { visited: true });
  const undone = undoPlanChange(later, before, after)[day].items;
  assert.deepEqual(undone.map(({ instanceId }) => instanceId), ["a", "b", "c", "d"]);
  assert.equal(undone[0].visited, true);
});

test("다른 날로 옮긴 것을 되돌리면 두 날이 모두 돌아온다", () => {
  const before = addPlanItems({}, "2026-12-23", [{ instanceId: "a" }]);
  const after = movePlanItems(before, "2026-12-23", ["a"], "2026-12-24");
  assert.deepEqual(Object.keys(undoPlanChange(after, before, after)), ["2026-12-23"]);
});
