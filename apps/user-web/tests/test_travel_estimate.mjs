// 오늘 탭의 이동 거리·시간·비용 계산을 검사합니다. 실행: node --test apps/user-web/tests/test_travel_estimate.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyNaverEstimate, buildLegs, estimateTaxiFare, getPlanTimes, sumLegs } from "../src/travel-estimate.js";

const station = { placeLatitude: 36.3324, placeLongitude: 127.4342 };
const bakery = { placeLatitude: 36.3277, placeLongitude: 127.4273 };
const expo = { placeLatitude: 36.3766, placeLongitude: 127.3868 };
const own = { placeLatitude: null, placeLongitude: null };

test("택시 요금은 1.65km까지 기본요금이고 125m마다 100원씩 오른다", () => {
  assert.equal(estimateTaxiFare(500), 4800);
  assert.equal(estimateTaxiFare(1650), 4800);
  assert.equal(estimateTaxiFare(1651), 4900);
  assert.equal(estimateTaxiFare(1650 + 1250), 5800);
});

test("가까우면 걷고 멀면 택시를 타며, 첫 장소에는 이동이 없다", () => {
  const [first, walk, taxi] = buildLegs([station, bakery, expo]);
  assert.equal(first, null);
  assert.equal(walk.mode, "walk");
  assert.equal(walk.fareWon, 0);
  assert.equal(taxi.mode, "taxi");
  assert.ok(taxi.distanceMeters > 7000 && taxi.distanceMeters < 10000);
  assert.equal(taxi.isNaver, false);
});

test("위치를 모르는 곳의 앞뒤 구간은 합계에서 빼고 그 수를 알린다", () => {
  const totals = sumLegs(buildLegs([station, bakery, own, expo]));
  assert.equal(totals.unknownCount, 2);
  assert.equal(totals.rideCount, 0);
  assert.equal(sumLegs(buildLegs([own, own])), null);
  assert.equal(sumLegs([]), null);
});

test("네이버 값은 택시 구간에만 쓰고, 쓸 수 없는 응답이면 어림값을 남긴다", () => {
  const [, walk, taxi] = buildLegs([station, bakery, expo]);
  const response = { available: true, minutes: 21, distanceMeters: 8123, fareWon: 11200 };
  assert.deepEqual(applyNaverEstimate(walk, response), walk);
  assert.deepEqual(applyNaverEstimate(taxi, { available: false, minutes: 0 }), taxi);
  assert.deepEqual(applyNaverEstimate(taxi, undefined), taxi);
  const applied = applyNaverEstimate(taxi, response);
  assert.equal(applied.minutes, 21);
  assert.equal(applied.fareWon, 11200);
  assert.ok(applied.isNaver);
});

test("네이버 도로 좌표를 두 장소 사이에 끼워 지도 경로로 쓴다", () => {
  const [, , taxi] = buildLegs([station, bakery, expo]);
  assert.deepEqual(taxi.path, [taxi.from, taxi.to]);
  const applied = applyNaverEstimate(taxi, { available: true, minutes: 21, distanceMeters: 8123, fareWon: 11200, path: [[127.42, 36.33], [127.39, 36.37]] });
  assert.deepEqual(applied.path, [taxi.from, { latitude: 36.33, longitude: 127.42 }, { latitude: 36.37, longitude: 127.39 }, taxi.to]);
});

test("도착 시각은 안 간 곳만 5분 단위로 이어 세고, 자정을 넘기면 비운다", () => {
  const items = [
    { ...station, visited: true, estimatedMinutes: 30 },
    { ...bakery, visited: false, estimatedMinutes: 30 },
    { ...own, visited: false, estimatedMinutes: 60 },
  ];
  const legs = [null, { minutes: 12 }, null];
  assert.deepEqual(getPlanTimes(items, legs, "10:00"), { arrivals: ["", "10:15", "10:45"], endTime: "11:45" });
  assert.deepEqual(getPlanTimes(items, legs, "23:10"), { arrivals: ["", "23:25", "23:55"], endTime: "" });
  assert.equal(getPlanTimes([items[0]], [null], "10:00").endTime, "");
});
