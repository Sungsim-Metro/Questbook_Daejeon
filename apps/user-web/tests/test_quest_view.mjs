// 퀘스트 목록의 이동 구간, 이름 정리, 필터를 확인합니다.
import assert from "node:assert/strict";
import test from "node:test";
import { filterQuests, groupByBand, isLocalShop, readTravel, stripPlaceName } from "../src/quest-view.js";

test("모르는 이동 구간과 0분은 이동 정보 없음으로 본다", () => {
  assert.deepEqual(
    readTravel({ travel: { band: "ride", minutes: 17.6, distanceMeters: 4200 } }),
    { band: "ride", minutes: 18, distanceMeters: 4200 },
  );
  assert.equal(readTravel({ travel: { band: "plane", minutes: 17 } }), null);
  assert.equal(readTravel({ travel: { band: "walk", minutes: 0 } }), null);
  assert.equal(readTravel({}), null);
});

test("퀘스트 제목에서 되풀이되는 장소 이름을 뺀다", () => {
  assert.equal(stripPlaceName("보문산 자연 관찰 체크인", "보문산"), "자연 관찰 체크인");
  assert.equal(stripPlaceName("Nature Check-in at 보문산", "보문산"), "Nature Check-in");
  // 이름만 있는 제목은 빈 칸으로 만들지 않습니다.
  assert.equal(stripPlaceName("보문산", "보문산"), "보문산");
  assert.equal(stripPlaceName("원도심 걷기", ""), "원도심 걷기");
});

test("가까운 구간부터 묶고 빈 구간은 만들지 않는다", () => {
  const quests = [
    { id: "far", travel: { band: "far" } }, { id: "none", travel: null },
    { id: "walk-1", travel: { band: "walk" } }, { id: "walk-2", travel: { band: "walk" } },
  ];
  assert.deepEqual(
    groupByBand(quests).map(({ title, quests: items }) => [Boolean(title), items.map(({ id }) => id)]),
    [[false, ["none"]], [true, ["walk-1", "walk-2"]], [true, ["far"]]],
  );
});

test("필터는 모두 만족하는 퀘스트만 남기고 실내외가 섞인 곳은 양쪽에 보인다", () => {
  const all = { categories: [], difficulty: [], reach: [], environment: [] };
  const quests = [
    { id: "a", category: "nature", difficulty: "easy", environment: "outdoor", travel: { band: "walk" } },
    { id: "b", category: "market", difficulty: "easy", environment: "mixed", travel: { band: "far" } },
    { id: "c", category: "science", difficulty: "hard", environment: "indoor", travel: null },
  ];
  const ids = (filter) => filterQuests(quests, { ...all, ...filter }).map(({ id }) => id).join("");
  assert.equal(ids({}), "abc");
  assert.equal(ids({ environment: ["indoor"] }), "bc");
  assert.equal(ids({ environment: ["outdoor"], reach: ["far"] }), "b");
  assert.equal(ids({ categories: ["nature"], difficulty: ["hard"] }), "");
  // 한 묶음에서 둘을 고르면 어느 하나에 맞는 곳을 모두 보여 줍니다.
  assert.equal(ids({ categories: ["nature", "science"], reach: [] }), "ac");
  assert.equal(ids({ reach: ["walk", "far"], difficulty: ["easy", "hard"] }), "ab");
});

test("시장·음식점·카페·빵집을 동네 가게로 보고, 상품권을 받는 전시관은 빼 준다", () => {
  assert.equal(isLocalShop({ paymentMethods: ["ontong"], placeKind: "culture" }), false);
  assert.equal(isLocalShop({ paymentMethods: [], placeKind: "bread" }), true);
  assert.equal(isLocalShop({ paymentMethods: [], placeKind: "market" }), true);
  assert.equal(isLocalShop({ paymentMethods: [], placeKind: "culture" }), false);
});
