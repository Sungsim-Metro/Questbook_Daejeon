// 가게의 영업 상태, 영업시간, 메뉴를 검사합니다. 실행: node --test apps/user-web/tests/test_shop_info.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { UI_STRINGS_EN as EN } from "../src/i18n/en.js";
import { UI_STRINGS_JA as JA } from "../src/i18n/ja.js";
import { UI_STRINGS_ZH as ZH } from "../src/i18n/zh.js";
import { isWorthPinning, rankAwardPlaces } from "../src/award-shops.js";
import { describeHours, getShopInfo, getShopState, parseClosed, parseHours, withoutShopAmenities } from "../src/shop-info.js";

const t = (template, values = {}) => template.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const shop = (details, shopStatus = {}) => ({
  placeName: "가게", placeContentId: "award-1", placeKind: "food", placeLatitude: 36.33, placeLongitude: 127.43,
  awards: { taste: { asOf: "2026-10", ...details } }, shopStatus,
});
// 한국 시각으로 적습니다. 2026-12-21은 월요일입니다.
const at = (text) => new Date(`2026-12-${text}:00+09:00`);
const stateOf = (place, text) => {
  const state = getShopState(place, getShopInfo(place), at(text));
  return state && t(state.label, state.values);
};

test("영업시간으로 열었는지, 쉬는 시간인지, 끝났는지 알린다", () => {
  const place = shop({ hours: "수~월 11:30-22:00", break: "15:00-16:30", closed: "화" });
  assert.equal(stateOf(place, "21T11:00"), "영업 전 · 11:30에 열어요");
  assert.equal(stateOf(place, "21T12:00"), "영업 중 · 22:00까지");
  assert.equal(stateOf(place, "21T15:30"), "쉬는 시간 · 16:30에 다시 열어요");
  assert.equal(stateOf(place, "21T22:00"), "오늘 영업 끝");
  assert.equal(stateOf(place, "22T12:00"), "오늘 쉬는 날");
});

test("자정을 넘기는 가게와 24시간 가게를 바르게 계산한다", () => {
  const late = shop({ hours: "화~일 17:00-01:00", closed: "월" });
  assert.equal(stateOf(late, "21T00:30"), "영업 중 · 01:00까지");
  assert.equal(stateOf(late, "21T01:30"), "오늘 쉬는 날");
  assert.equal(stateOf(late, "22T00:30"), "영업 전 · 17:00에 열어요");
  assert.equal(stateOf(late, "22T23:00"), "영업 중 · 01:00까지");
  assert.equal(stateOf(shop({ hours: "매일 00:00-24:00" }), "21T03:00"), "영업 중 · 24시간");
  assert.equal(stateOf(shop({ hours: "매일 10:30-소진" }), "21T18:00"), "영업 중 · 재료가 떨어지면 닫아요");
});

test("둘째·넷째 주와 마지막 주에 쉬는 날을 계산한다", () => {
  assert.deepEqual(parseClosed("월 9월·화"), [{ weeks: [], days: [1] }, { weeks: [9], days: [1, 2] }]);
  const place = shop({ hours: "매일 11:00-20:00", closed: "2·4수" });
  assert.equal(stateOf(place, "23T12:00"), "오늘 쉬는 날");
  assert.equal(stateOf(place, "16T12:00"), "영업 중 · 20:00까지");
  const last = shop({ hours: "매일 11:00-20:00", closed: "9목" });
  assert.deepEqual([stateOf(last, "24T12:00"), stateOf(last, "31T12:00")], ["영업 중 · 20:00까지", "오늘 쉬는 날"]);
});

test("폐업, 이전, 휴업 신고는 영업시간보다 먼저 알리고, 사라진 가게는 권하지 않는다", () => {
  const hours = { hours: "매일 00:00-24:00" };
  const closed = shop(hours, { code: "closed", date: "2026-03-02" });
  const moved = shop(hours, { code: "moved" });
  const paused = shop(hours, { code: "paused" });
  assert.deepEqual([closed, moved, paused, shop(hours, { code: "opening" })].map((place) => stateOf(place, "21T12:00")), ["폐업", "이전", "휴업", "영업 예정"]);
  assert.deepEqual([closed, moved, paused].map((place) => isWorthPinning(place, true)), [false, false, true]);
  assert.deepEqual(rankAwardPlaces([closed, moved, paused], { latitude: 36.33, longitude: 127.43 }, []), [paused]);
  assert.equal(stateOf(shop({}, { code: "open" }), "21T12:00"), "폐업 신고 없음");
  assert.equal(stateOf(shop({}), "21T12:00"), null);
});

test("오늘에 걸리는 예외 안내가 있으면 틀릴 수 있다고 알린다", () => {
  const place = shop({ hours: "화~일 11:00-20:00", closed: "월", notes: ["5~8월은 월요일도 영업"] });
  assert.equal(getShopState(place, getShopInfo(place), at("21T12:00")).about, "쉬는 날이나 시간이 다를 수 있어요.");
  assert.equal(getShopState(place, getShopInfo(place), at("22T12:00")).about, "");
});

test("시간은 최근 책자를, 메뉴는 값이 적힌 자료를 쓴다", () => {
  const place = shop({ hours: "매일 10:00-22:00", menus: [{ name: "수육" }] });
  place.awards.noodle = { asOf: "2024-09", hours: "매일 11:30-22:00", menus: [{ name: "칼국수", price: 5000 }] };
  place.awards.noodle.break = "15:00-16:30";
  const info = getShopInfo(place);
  assert.equal(getShopState(place, info, at("21T15:30")).about, "쉬는 날이나 시간이 다를 수 있어요.");
  assert.deepEqual([info.hoursSource.key, info.menuSource.key, info.menus[0].price], ["taste", "noodle", 5000]);
  assert.deepEqual(describeHours({ ...info, closed: parseClosed("월·화 2·4수"), notes: ["명절 휴무"] }, "ko-KR", t), [
    ["영업시간", ["매일 10:00~22:00"]], ["쉬는 시간", ["15:00~16:30"]], ["쉬는 날", ["매주 월·화", "매월 2·4번째 수", "명절 휴무"]],
  ]);
});

test("관광공사 정보는 분명할 때만 계산하고, 이용 정보에 되풀이하지 않는다", () => {
  const place = { placeKind: "food", awards: {}, shopStatus: {} };
  const amenities = (hours, closed) => [
    { key: "opentimefood", value: hours }, { key: "restdatefood", value: closed }, { key: "firstmenu", value: "칼국수" },
    { key: "treatmenu", value: "칼국수 / 수육" }, { key: "parking", value: "가능" },
  ];
  const info = getShopInfo(place, amenities("10:30~21:00", "매주 월요일"));
  assert.equal(getShopState(place, info, at("21T12:00")).label, "오늘 쉬는 날");
  assert.deepEqual(info.menus, [{ name: "칼국수" }, { name: "수육" }]);
  const vague = getShopInfo(place, amenities("평일 10:30~21:00 / 주말 11:00~20:00", ""));
  assert.equal(getShopState(place, vague, at("21T12:00")), null);
  assert.equal(describeHours(vague, "ko-KR", t)[0][1][0], "평일 10:30~21:00 / 주말 11:00~20:00");
  assert.deepEqual(withoutShopAmenities(place, amenities("", "")).map(({ key }) => key), ["parking"]);
});

test("옮겨 적은 자료를 모두 읽을 수 있고, 안내와 화면 글을 세 언어로 옮겨 두었다", () => {
  const rows = readFileSync(new URL("../../../services/app-api/src/questbook_api/data/shop_details.csv", import.meta.url), "utf8").trim().split("\n").slice(1);
  const notes = new Set();
  for (const row of rows) {
    const [hours, breakTime, closed, note] = row.replace(/"[^"]*"/g, (text) => text.slice(1, -1).replaceAll(",", ";")).split(",").slice(2);
    const parsed = parseHours(hours.replaceAll(";", ","));
    assert.ok(parsed.length > 0 && parsed.every(({ days, open, close }) => days.every((day) => day >= 0) && open < close), row);
    assert.ok(parseClosed(closed).every(({ days }) => days.length > 0) && /^$|^\d\d:\d\d-\d\d:\d\d$/.test(breakTime), row);
    note.split("|").filter(Boolean).forEach((text) => notes.add(text));
  }
  assert.equal(rows.length, 191);
  const code = readFileSync(new URL("../src/shop-info.js", import.meta.url), "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
  const skipped = new Set(["평일", "주말", "일월화수목금토", "월~일", "월~금", "토~일", "소진"]);
  const texts = [...code.matchAll(/"([^"\n]*[가-힣][^"\n]*)"/g)].map(([, text]) => text).filter((text) => !skipped.has(text));
  for (const words of [EN, JA, ZH]) {
    assert.deepEqual([...texts, ...notes].filter((text) => !words[text]), []);
  }
});
