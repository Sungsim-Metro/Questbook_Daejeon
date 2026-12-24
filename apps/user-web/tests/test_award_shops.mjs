// 추천·인증 관광지와 가게의 표시, 필터, 순서를 검사합니다. 실행: node --test apps/user-web/tests/test_award_shops.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { UI_STRINGS_EN as EN } from "../src/i18n/en.js";
import { UI_STRINGS_JA as JA } from "../src/i18n/ja.js";
import { UI_STRINGS_ZH as ZH } from "../src/i18n/zh.js";
import {
  AWARDS, filterAwards, getAwardFilters, getConceptTags, isAddedShop, isAwardSight, isWorthPinning, rankAwardPlaces, readAwards, withNearSpots,
} from "../src/award-shops.js";

const shop = (name, awards, extra = {}) => ({
  placeName: name, placeContentId: `award-${name}`, category: "noodle", placeLatitude: 36.33, placeLongitude: 127.43,
  awards: readAwards({ awards }), ...extra,
});
const guide = { asOf: "2026-10", concept: "kalguksu" };

test("아는 종류이고 기준일이 있을 때만 받은 것으로 본다", () => {
  assert.deepEqual(readAwards({ awards: { taste: guide, century: { asOf: "2026-08-20" } } }), { taste: guide, century: { asOf: "2026-08-20" } });
  for (const place of [undefined, {}, { awards: null }, { awards: { blueribbon: { asOf: "2026-01" } } }, { awards: { century: { asOf: "최근" } } }]) {
    assert.deepEqual(readAwards(place), {});
  }
});

test("책자 셋은 대전시 추천 하나로 묶고, 있는 선택지만 보여 준다", () => {
  const places = [shop("a", { breadwalk: guide }), shop("b", { goodprice: { asOf: "2026-09-30" } }), shop("c", {})];
  assert.deepEqual(filterAwards(places, ["city"]).map(({ placeName }) => placeName), ["a"]);
  assert.deepEqual(filterAwards(places, ["city", "goodprice"]).length, 2);
  assert.equal(filterAwards(places, []), places);
  assert.deepEqual(getAwardFilters(places, []).map(({ key }) => key), ["city", "goodprice"]);
  // 고른 뒤 목록이 바뀌어도 끌 수 있어야 한다.
  assert.deepEqual(getAwardFilters([], ["century"]).map(({ key }) => key), ["century"]);
});

test("같은 음식의 해시태그는 한 번만 적는다", () => {
  assert.deepEqual(getConceptTags(shop("a", { taste: guide, noodle: { asOf: "2024-09", concept: "noodle" } })), ["#칼국수·두부두루치기"]);
  assert.deepEqual(getConceptTags(shop("a", { noodle: { asOf: "2024-09", concept: "noodle" } })), ["#면 요리"]);
  assert.deepEqual(getConceptTags(shop("a", { century: { asOf: "2026-08-20" } })), []);
});

test("관광지는 누가 어떤 주제로 추천했는지 책자마다 알린다", () => {
  const night = { asOf: "2026-12-24", concepts: ["night"] };
  const sight = shop("수목원", { nightdj: night, guidebook: { asOf: "2025-09", concepts: ["must", "nature"] }, anytime: { asOf: "2026-08", concepts: ["nature"] } }, { category: "nature" });
  assert.deepEqual(getConceptTags(sight), ["#야경", "#꼭 가볼 곳", "#자연·생태"]);
  assert.deepEqual([isAwardSight(sight), isAwardSight(shop("a", { taste: guide }))], [true, false]);
  assert.deepEqual(getAwardFilters([sight], []).map(({ label }) => label), ["대전관광공사 추천", "대전시 추천"]);
  // 추천받은 관광지도 옆 가게가 이어 갈 명소이고, 관광지에는 "근처" 안내를 붙이지 않는다.
  const [spot, near] = withNearSpots([sight, shop("밥집", { taste: guide })]);
  assert.deepEqual([spot.nearSpot, near.nearSpot], [undefined, "수목원"]);
  assert.equal(isWorthPinning(spot, false), true);
});

test("명소 옆 가게를 앞에 놓고, 명소에서 먼 값싼 밥집은 지도에서 먼저 뺀다", () => {
  const price = { goodprice: { asOf: "2026-09-30" } };
  const spot = { placeName: "공원", placeContentId: "1", category: "nature", placeLatitude: 36.333, placeLongitude: 127.43, awards: {} };
  const [, near, far, chosen] = withNearSpots([
    spot, shop("near", price), shop("far", price, { placeLatitude: 36.40 }), shop("chosen", { taste: guide }, { placeLatitude: 36.40 }),
  ]);
  assert.equal(near.nearSpot, "공원");
  assert.equal(far.nearSpot, undefined);
  assert.deepEqual([near, far, chosen, spot].map((place) => isWorthPinning(place, false)), [true, false, true, true]);
  assert.equal(isWorthPinning(far, true), true);
  assert.deepEqual(rankAwardPlaces([spot, far, chosen, near], { latitude: 36.33, longitude: 127.43 }, []).map(({ placeName }) => placeName), ["near", "chosen", "far"]);
  assert.deepEqual([isAddedShop(near), isAddedShop(spot)], [true, false]);
});

test("화면에 나오는 말은 세 언어로 모두 옮겨 두었다", () => {
  const code = readFileSync(new URL("../src/award-shops.js", import.meta.url), "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
  const texts = [...code.matchAll(/"([^"]*[가-힣][^"]*)"/g)].map(([, text]) => text).filter((text) => text.length > 1 && text !== "전체");
  assert.ok(texts.length > 35 && AWARDS.length === 10);
  for (const words of [EN, JA, ZH]) {
    assert.deepEqual(texts.filter((text) => !words[text]), []);
  }
});
