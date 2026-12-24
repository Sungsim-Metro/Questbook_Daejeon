// 지도 위 캐릭터가 걸을지 말지를 정하는 규칙을 검사합니다. 실행: node --test apps/user-web/tests/test_location_walker.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createLocationWalker, getStepDistance, planStep } from "../src/location-walker.js";

const HERE = { lat: 36.3324, lng: 127.4342 };
// 북쪽으로 몇 미터 옮긴 좌표입니다.
const north = (meters, accuracy = 10) => ({ lat: HERE.lat + meters / 111320, lng: HERE.lng, accuracy });

test("짧은 거리를 미터로 어림한다", () => {
  assert.ok(Math.abs(getStepDistance(HERE, north(100)) - 100) < 0.5);
});

test("흔들림과 부정확한 좌표에는 걷지 않고, 움직인 만큼만 걷는다", () => {
  assert.equal(planStep(HERE, north(4)).kind, "stay");
  assert.equal(planStep(HERE, north(12, 40)).kind, "stay");
  assert.equal(planStep(HERE, north(60, 200)).kind, "stay");
  assert.equal(planStep(HERE, { ...north(60), accuracy: undefined }).kind, "stay");
  assert.deepEqual(planStep(HERE, north(20)).kind, "walk");
  assert.equal(planStep(HERE, north(900)).kind, "jump");
});

test("켤 때 한 번만 위치를 받고, 끄면 멈춘다", () => {
  const calls = [];
  let receive;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { geolocation: {
    watchPosition: (handler) => { receive = handler; calls.push("watch"); return 7; },
    clearWatch: (id) => calls.push(`clear ${id}`),
  } } });
  const moves = [];
  const walker = createLocationWalker({ getPosition: () => HERE, onMove: (move) => moves.push(move), isStill: () => true });
  walker.setActive(true);
  walker.setActive(true);
  const to = north(20);
  receive({ coords: { latitude: to.lat, longitude: to.lng, accuracy: 10 } });
  walker.setActive(false);
  walker.setActive(false);
  assert.deepEqual(calls, ["watch", "clear 7"]);
  // 모션 줄이기에서는 걷는 과정 없이 바로 옮깁니다.
  assert.deepEqual(moves, [{ lat: to.lat, lng: to.lng, isWalking: false, facing: 1 }]);
});

test("2분 넘게 가만히 있으면 덜 정확하게 받고, 멀어지면 다시 정확하게 받는다", (t) => {
  const modes = [];
  let receive;
  let now = 0;
  t.mock.method(performance, "now", () => now);
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { geolocation: {
    watchPosition: (handler, _fail, options) => { receive = handler; modes.push(options.enableHighAccuracy); return modes.length; },
    clearWatch: () => {},
  } } });
  const walker = createLocationWalker({ getPosition: () => HERE, onMove: () => {}, isStill: () => true });
  const send = (meters) => { const to = north(meters); receive({ coords: { latitude: to.lat, longitude: to.lng, accuracy: 10 } }); };
  walker.setActive(true);
  now = 60000;
  send(1);
  assert.deepEqual(modes, [true]);
  now = 121000;
  send(1);
  assert.deepEqual(modes, [true, false]);
  send(10);
  assert.deepEqual(modes, [true, false]);
  send(60);
  assert.deepEqual(modes, [true, false, true]);
  walker.setActive(false);
});
