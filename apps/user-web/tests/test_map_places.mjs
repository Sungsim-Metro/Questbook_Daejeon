// 지도 핀의 크기와 표시 대상을 정하는 규칙을 검사합니다. 실행: node --test apps/user-web/tests/test_map_places.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { getPinLook, isTraditionalMarket, pickMapPlaces } from "../src/map-places.js";

const DAEJEON = { south: 36.2, west: 127.2, north: 36.5, east: 127.6 };
const makePlace = (id, latitude, longitude, extra = {}) => ({
  instanceId: id, placeContentId: id, placeName: id, placeNameKo: id,
  placeLatitude: latitude, placeLongitude: longitude, placeKind: "food", ...extra,
});
const pickIds = (options) => pickMapPlaces({
  recommendations: [], mapPlaces: [], bounds: DAEJEON, zoom: 14, selectedId: "", ...options,
}).map((place) => place.instanceId);

test("전통시장만 시장으로 강조하고 백화점과 시장 이름의 식당은 뺀다", () => {
  assert.equal(isTraditionalMarket({ placeKind: "market", placeNameKo: "중앙시장" }), true);
  assert.equal(isTraditionalMarket({ placeKind: "market", placeNameKo: "유성 5일장" }), true);
  assert.equal(isTraditionalMarket({ placeKind: "market", placeNameKo: "갤러리아백화점" }), false);
  assert.equal(isTraditionalMarket({ placeKind: "food", placeNameKo: "시장칼국수" }), false);
  // 화면 언어를 바꿔 이름이 번역돼도 국문 이름으로 판단합니다.
  assert.equal(isTraditionalMarket({ placeKind: "market", placeName: "Jungang Market", placeNameKo: "중앙시장" }), true);
});

test("멀리서 볼수록 핀이 작고, 시장과 고른 곳은 더 크다", () => {
  const food = makePlace("밥집", 36.3, 127.4);
  const market = makePlace("중앙시장", 36.3, 127.4, { placeKind: "market" });
  assert.deepEqual([11, 14, 16].map((zoom) => getPinLook(food, zoom, false, null).size), ["small", "medium", "medium"]);
  assert.deepEqual([11, 14].map((zoom) => getPinLook(market, zoom, false, null).size), ["medium", "large"]);
  assert.equal(getPinLook(food, 11, true, null).size, "large");
  assert.equal(getPinLook(food, 14, false, null).hasLabel, false);
  assert.equal(getPinLook(food, 15, false, null).hasLabel, true);
  assert.equal(getPinLook(market, 11, false, null).hasLabel, true);
});

test("추천 반경 밖의 장소도 지금 보이는 범위에 있으면 그린다", () => {
  const near = makePlace("추천", 36.35, 127.38);
  const far = makePlace("먼곳", 36.25, 127.5);
  const mapPlaces = [{ ...near, instanceId: "place:추천" }, far];
  const around = (place) => ({
    south: place.placeLatitude - 0.01, north: place.placeLatitude + 0.01,
    west: place.placeLongitude - 0.01, east: place.placeLongitude + 0.01,
  });
  assert.deepEqual(pickIds({ recommendations: [near], mapPlaces, bounds: around(near) }), ["추천"]);
  assert.deepEqual(pickIds({ recommendations: [near], mapPlaces, bounds: around(far) }), ["추천", "먼곳"]);
});

test("겹치는 자리에서는 시장, 추천, 나머지 순으로 남기고 고른 곳은 항상 남긴다", () => {
  const recommendations = [makePlace("추천", 36.33, 127.43)];
  const mapPlaces = [
    makePlace("밥집", 36.3301, 127.4301),
    makePlace("중앙시장", 36.3302, 127.4302, { placeKind: "market" }),
  ];
  assert.deepEqual(pickIds({ recommendations, mapPlaces, zoom: 11 }), ["중앙시장"]);
  assert.deepEqual(pickIds({ recommendations, mapPlaces, zoom: 14 }), ["중앙시장", "추천"]);
  assert.deepEqual(pickIds({ recommendations, mapPlaces, zoom: 11, selectedId: "밥집" }), ["밥집"]);
  assert.equal(pickIds({ recommendations, mapPlaces, zoom: 21 }).length, 3);
});
