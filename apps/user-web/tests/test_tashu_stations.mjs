// 타슈 대여소 표시의 순수 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_tashu_stations.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { getMeters, getStockLevel, pickVisibleStations, readStations } from "../src/tashu-stations.js";

const station = (id, longitude, bikes = 3) => ({ id, name: id, address: "", latitude: 36.35, longitude, bikes });

test("받지 못한 응답은 null이고, 모르는 자전거 수를 0대로 바꾸지 않는다", () => {
  assert.equal(readStations(undefined), null);
  assert.equal(readStations({ available: false, stations: [] }), null);
  const data = readStations({
    available: true, source: "official", updatedAt: "2026-12-23T12:00:00+00:00",
    stations: [station("a", 127.38, null), { id: "b", name: "b", latitude: "x", longitude: 127 }, station("c", 127.39, 0)],
  });
  assert.deepEqual(data.stations.map(({ id, bikes }) => [id, bikes]), [["a", null], ["c", 0]]);
  assert.equal(data.source, "official");
  assert.deepEqual([null, 0, 2, 3].map(getStockLevel), ["unknown", "none", "few", "many"]);
});

test("겹치는 자리에서는 고른 곳과 자전거가 있는 곳을 먼저 보여 주고, 확대하면 모두 보인다", () => {
  const stations = [station("empty", 127.38, 0), station("stocked", 127.3803), station("far", 127.4)];
  const ids = (zoom, selectedId = "") => pickVisibleStations(stations, zoom, selectedId).map(({ id }) => id).sort();
  assert.deepEqual(ids(15), ["far", "stocked"]);
  assert.deepEqual(ids(15, "empty"), ["empty", "far"]);
  assert.deepEqual(ids(19), ["empty", "far", "stocked"]);
});

test("거리는 위도에 따른 경도 폭을 반영한다", () => {
  const meters = getMeters({ latitude: 36.35, longitude: 127.38 }, { latitude: 36.35, longitude: 127.39 });
  assert.ok(Math.abs(meters - 896) < 3);
});
