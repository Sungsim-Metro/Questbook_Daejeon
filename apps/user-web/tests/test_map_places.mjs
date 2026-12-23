// 지도 핀의 크기와 표시 대상을 정하는 규칙을 검사합니다. 실행: node --test apps/user-web/tests/test_map_places.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { getLandmarkArt, getPinLook, isTraditionalMarket, layoutMapPins } from "../src/map-places.js";

const DAEJEON = { south: 36.2, west: 127.2, north: 36.5, east: 127.6 };
const makePlace = (id, latitude, longitude, extra = {}) => ({
  instanceId: id, placeContentId: id, placeName: id, placeNameKo: id,
  placeLatitude: latitude, placeLongitude: longitude, placeKind: "food", ...extra,
});
const layout = (options) => layoutMapPins({
  recommendations: [], mapPlaces: [], bounds: DAEJEON, zoom: 14, selectedId: "", player: null, ...options,
});
const pickIds = (options) => layout(options).map(({ place }) => place.instanceId);

test("전통시장만 시장으로 강조하고 백화점과 시장 이름의 식당은 뺀다", () => {
  assert.equal(isTraditionalMarket({ placeKind: "market", placeNameKo: "중앙시장" }), true);
  assert.equal(isTraditionalMarket({ placeKind: "market", placeNameKo: "유성 5일장" }), true);
  assert.equal(isTraditionalMarket({ placeKind: "market", placeNameKo: "갤러리아백화점" }), false);
  assert.equal(isTraditionalMarket({ placeKind: "food", placeNameKo: "시장칼국수" }), false);
  // 화면 언어를 바꿔 이름이 번역돼도 국문 이름으로 판단합니다.
  assert.equal(isTraditionalMarket({ placeKind: "market", placeName: "Jungang Market", placeNameKo: "중앙시장" }), true);
});

test("대표 명소는 전용 그림을 쓰고, 이름만 비슷한 곳은 뺀다", () => {
  const names = {
    "성심당 본점": "sungsimdang", "한밭수목원": "arboretum", "유성온천공원": "hotspring", "유성온천지구": "hotspring",
    "한빛탑": "hanbit", "대전엑스포과학공원": "hanbit", "엑스포다리": "expobridge", "국립중앙과학관": "science",
    "대전 오월드": "oworld", "장태산자연휴양림": "jangtaesan", "계족산 황톳길": "gyejoksan", "대동하늘공원": "daedong",
    "뿌리공원(대전)": "ppuri", "대청호자연수변공원": "daecheong", "대전 한화생명 볼파크": "ballpark", "스카이로드": "skyroad",
  };
  for (const [placeNameKo, art] of Object.entries(names)) {
    assert.equal(getLandmarkArt({ placeNameKo }), art, placeNameKo);
    for (const shape of ["marker", "icon"]) {
      assert.ok(existsSync(new URL(`../public/assets/markers/${shape}-spot-${art}.svg`, import.meta.url)), art);
    }
  }
  for (const placeNameKo of [
    "유성온천문화축제", "유성온천 크리스마스축제", "유성온천 호텔", "장태산 자연휴양림 캠핑장", "레이저태그스포츠 오월드점",
    "대청호 벚꽃길", "밥집", "",
  ]) {
    assert.equal(getLandmarkArt({ placeNameKo }), "", placeNameKo);
  }
  // 화면 언어를 바꿔도 국문 이름으로 알아봅니다.
  assert.equal(getLandmarkArt({ placeName: "Hanbat Arboretum", placeNameKo: "한밭수목원" }), "arboretum");
});

test("일반 장소는 동네 배율 전까지 작고, 명소와 시장은 한 단계, 고른 곳은 가장 크다", () => {
  const food = makePlace("밥집", 36.3, 127.4);
  const market = makePlace("중앙시장", 36.3, 127.4, { placeKind: "market" });
  const landmark = makePlace("한빛탑", 36.3, 127.4);
  assert.deepEqual([11, 14, 16].map((zoom) => getPinLook(food, zoom, false, null).size), ["small", "small", "medium"]);
  assert.deepEqual([market, landmark].map((place) => getPinLook(place, 11, false, null).size), ["medium", "medium"]);
  assert.equal(getPinLook(food, 11, true, null).size, "large");
  assert.deepEqual([14, 16].map((zoom) => getPinLook(food, zoom, false, null).hasLabel), [false, true]);
  assert.equal(getPinLook(landmark, 11, false, null).hasLabel, true);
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
  assert.deepEqual(pickIds({ recommendations: [near], mapPlaces, bounds: around(far) }), ["먼곳"]);
});

test("겹치는 자리에서는 명소, 시장, 추천, 나머지 순으로 남기고 고른 곳은 항상 남긴다", () => {
  const recommendations = [makePlace("추천", 36.33, 127.43)];
  const mapPlaces = [
    makePlace("밥집", 36.3301, 127.4301),
    makePlace("중앙시장", 36.3302, 127.4302, { placeKind: "market" }),
  ];
  const landmark = makePlace("성심당 본점", 36.3301, 127.43);
  assert.deepEqual(pickIds({ recommendations, mapPlaces: mapPlaces.slice(0, 1) }), ["추천"]);
  assert.deepEqual(pickIds({ recommendations, mapPlaces }), ["중앙시장"]);
  assert.deepEqual(pickIds({ recommendations, mapPlaces: [...mapPlaces, landmark] }), ["성심당 본점"]);
  assert.deepEqual(pickIds({ recommendations, mapPlaces, selectedId: "밥집" }), ["밥집"]);
  // 끝까지 확대하면 같은 건물에 있는 장소도 모두 나옵니다.
  assert.equal(pickIds({ recommendations, mapPlaces, zoom: 21 }).length, 3);
});

test("이름표가 옆 핀과 겹치면 핀은 두고 이름표만 뺀다", () => {
  // 배율 14에서 옆으로 약 41px, 위로 약 9px 떨어진 두 명소입니다.
  const pins = layout({ mapPlaces: [makePlace("한빛탑", 36.37, 127.38), makePlace("엑스포다리", 36.3706, 127.3835)] });
  assert.deepEqual(pins.map(({ look }) => look.hasLabel), [true, false]);
});

test("내 위치 캐릭터에 가려지는 일반 장소는 빼고 명소는 남긴다", () => {
  const player = { lat: 36.35, lng: 127.38 };
  assert.deepEqual(pickIds({ mapPlaces: [makePlace("밥집", 36.35, 127.38)], player }), []);
  assert.deepEqual(pickIds({ mapPlaces: [makePlace("한빛탑", 36.35, 127.38)], player }), ["한빛탑"]);
});
