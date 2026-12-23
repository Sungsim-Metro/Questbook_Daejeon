// 축제·행사 알림의 판단 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_event_popup.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { describeEvent, getEventKey, hasNewEvents, parseSeenEvents, sortEvents, toCityEvent } from "../src/event-popup.js";
import { formatMessage } from "../src/i18n/index.js";

const TODAY = "2026-12-23";
const event = (availableFrom, availableUntil, placeContentId = "1") => ({ placeContentId, availableFrom, availableUntil });

test("예정 소식과 시작 소식을 한 번씩만 알린다", () => {
  const fireworks = event("2026-12-31", "2027-01-01");
  const seen = [getEventKey(fireworks, TODAY)];
  assert.equal(hasNewEvents([fireworks], [], TODAY), true);
  assert.equal(hasNewEvents([fireworks], seen, "2026-12-30"), false);
  assert.equal(hasNewEvents([fireworks], seen, "2026-12-31"), true);
  assert.equal(hasNewEvents([event("2027-12-31", "2028-01-01")], seen, TODAY), true);
  assert.equal(hasNewEvents([], [], TODAY), false);
});

test("깨진 저장 값은 빈 목록으로 읽는다", () => {
  assert.deepEqual([null, "{", "{}", '["a"]'].map(parseSeenEvents), [[], [], [], ["a"]]);
});

test("열리는 중인지와 남은 날을 알려 준다", () => {
  const describe = (start, end, language = "kor") =>
    describeEvent(event(start, end), TODAY, (key) => key, (text, values) => formatMessage(text, values, language));
  assert.deepEqual(describe("2026-12-20", "2026-12-23"), { isOpen: true, status: "오늘까지 열려요", period: "2026-12-20 ~ 2026-12-23" });
  assert.equal(describe("2026-12-23", "2026-12-24").status, "지금 열려요");
  assert.deepEqual(describe("2026-12-24", "2026-12-24"), { isOpen: false, status: "내일 시작해요", period: "2026-12-24" });
  assert.equal(describe("2027-01-02", "2027-01-03").status, "10일 뒤 시작해요");
  assert.equal(describe("2027-01-02", "2027-01-03", "eng").status, "Starts in 10 days");
});

test("누리집 행사를 함께 정렬하고 공연만으로는 팝업을 띄우지 않는다", () => {
  const city = (id, kind, eventStart, eventEnd) => toCityEvent({ id, title: id, kind, eventStart, eventEnd, venue: "", url: "https://daejeontour.co.kr/" });
  const events = [
    city("later", "축제", "2026-12-31", "2027-01-01"), event("2026-12-24", "2026-12-24", "soon"),
    city("long", "전시", "2026-10-21", "2026-12-27"), city("today", "공연", "2026-12-22", "2026-12-23"),
    city("ended", "행사", "2026-12-20", "2026-12-22"),
  ];
  assert.deepEqual(sortEvents(events, TODAY).map((item) => item.placeContentId), ["soon", "djt-later", "djt-today", "djt-long"]);
  assert.equal(hasNewEvents([events[2], events[3]], [], TODAY), false);
  assert.equal(hasNewEvents([events[0]], [], TODAY), true);
  assert.equal(toCityEvent({ id: "x", title: "x", url: "javascript:alert(1)" }).url, "");
});
