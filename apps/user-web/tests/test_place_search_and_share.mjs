import assert from "node:assert/strict";
import test from "node:test";

import { buildPlanText, sharePlanText } from "../src/plan-share.js";
import { dropKnownPlaces } from "../src/place-finder.js";
import { createRemoteSearch, readShopKind, searchPlaces, suggestPlaces } from "../src/place-search.js";
import { getStopTimes } from "../src/tourist-tools.js";

const place = (placeName, placeKind = "", placeNameKo = placeName) => ({ placeName, placeNameKo, placeKind });
const PLACES = [
  place("성심당문화원", "culture"),
  place("성심당", "bread"),
  place("디올 대전신세계 Art&Science점", "market"),
  place("대전신세계 Art&Science", ""),
  place("Gyejoksan Red Clay Trail", "", "계족산 황톳길"),
];
const names = (query) => searchPlaces(PLACES, query).map((item) => item.placeNameKo);

test("이름이 같은 곳을 먼저 찾고 띄어쓰기와 대소문자는 가리지 않는다", () => {
  assert.deepEqual(names("성심당"), ["성심당", "성심당문화원"]);
  assert.deepEqual(names("계족산황톳길"), ["계족산 황톳길"]);
  assert.deepEqual(names("red clay"), ["계족산 황톳길"]);
  assert.deepEqual(names("황톳길 계족산"), ["계족산 황톳길"]);
});

test("백화점 매장보다 백화점을 먼저 보여 주고, 빈 검색어에는 아무것도 보여 주지 않는다", () => {
  assert.equal(names("신세계")[0], "대전신세계 Art&Science");
  assert.deepEqual(names("  "), []);
  assert.deepEqual(names("없는 곳"), []);
});

test("잘못 적은 이름, 한/영 전환을 잊은 이름, 한 낱말만 맞는 이름에 비슷한 장소를 권한다", () => {
  const suggest = (query) => suggestPlaces(PLACES, query).map((item) => item.placeNameKo);
  assert.equal(suggest("성신당")[0], "성심당");
  assert.equal(suggest("tjdtlaekd")[0], "성심당");
  assert.equal(suggest("게족산 황토길")[0], "계족산 황톳길");
  assert.ok(suggest("성심당 시청점").includes("성심당"));
  assert.deepEqual(suggest("피자헛"), []);
  // 어디에나 붙는 "대전"만 맞아서는 권하지 않습니다.
  assert.deepEqual(suggest("대전 피자헛"), []);
});

test("관광지 목록에 있는 곳은 가게 검색 결과에서 빼고 다른 지점은 남긴다", () => {
  const spot = (placeName, roadAddress, placeLatitude = NaN, placeLongitude = NaN) => ({ placeName, placeNameKo: placeName, roadAddress, placeLatitude, placeLongitude });
  const known = [spot("성심당", "대전광역시 중구 대종로480번길 15 (은행동)", 36.3277, 127.4272)];
  const found = [
    spot("성심당", "대전광역시 중구 대종로480번길 15"),
    spot("성심당", "다르게 적은 주소", 36.3278, 127.4273),
    spot("성심당", "대전광역시 유성구 엑스포로 107", 36.375, 127.3917),
  ];
  assert.deepEqual(dropKnownPlaces(known, found), [found[2]]);
});

test("코스의 도착 시각을 5분 단위로 적고 자정을 넘겨도 24시 안에서 적는다", () => {
  const stops = [7, 48, 845].map((arrivalMinutes) => ({ leg: { arrivalMinutes } }));
  assert.deepEqual(getStopTimes(stops, "10:00"), ["10:05", "10:50", "00:05"]);
});

test("일행에게 보낼 글에 순서, 시각, 국문 이름, 주소를 적는다", () => {
  const text = buildPlanText({
    title: "계획",
    stops: [
      { time: "10:05", name: "Sungsimdang", koreanName: "성심당", address: "중구 대종로480번길 15", note: "튀김소보로" },
      { name: "칼국수 먹기", koreanName: "칼국수 먹기", address: "" },
    ],
    url: "https://example.test",
  });
  assert.equal(text, [
    "계획", "", "1. 10:05 Sungsimdang (성심당)", "   중구 대종로480번길 15", "   튀김소보로", "2. 칼국수 먹기", "", "https://example.test",
  ].join("\n"));
});

test("공유 기능이 없으면 복사하고, 사용자가 취소하면 복사하지 않는다", async () => {
  const copied = [];
  const clipboard = { writeText: async (text) => copied.push(text) };
  assert.equal(await sharePlanText("제목", "글", { clipboard }), "copied");
  const abort = async () => { throw Object.assign(new Error("취소"), { name: "AbortError" }); };
  assert.equal(await sharePlanText("제목", "글", { share: abort, clipboard }), "cancelled");
  assert.deepEqual(copied, ["글"]);
  assert.equal(await sharePlanText("제목", "글", { share: async () => {} }), "shared");
  assert.equal(await sharePlanText("제목", "글", {}), "failed");
});

test("네이버 분류를 앱의 분류로 옮기고 지하철역은 분류 없이 둔다", () => {
  assert.deepEqual(readShopKind("음식점>카페,디저트>베이커리"), { category: "bread", placeKind: "bread" });
  assert.deepEqual(readShopKind("카페,디저트>카페"), { category: "noodle", placeKind: "cafe" });
  assert.deepEqual(readShopKind("한식>국밥"), { category: "noodle", placeKind: "food" });
  assert.deepEqual(readShopKind("교통,운수>지하철,전철"), { category: "all", placeKind: "" });
  assert.deepEqual(readShopKind(undefined), { category: "all", placeKind: "" });
});

test("늦게 온 옛 검색 결과는 버리고 실패를 알린다", async () => {
  const waiting = {};
  const remote = createRemoteSearch((query) => new Promise((resolve, reject) => { waiting[query] = { resolve, reject }; }), () => {});
  const first = remote.searchNow("시청역");
  const second = remote.searchNow("갈마역");
  waiting["갈마역"].resolve(["갈마역"]);
  waiting["시청역"].resolve(["시청역"]);
  await Promise.all([first, second]);
  assert.deepEqual(remote.result, { status: "ready", found: ["갈마역"] });

  const failed = remote.searchNow("반석역");
  waiting["반석역"].reject(new Error("down"));
  await failed;
  assert.equal(remote.result.status, "failed");
});

test("관광공사의 성심당과 네이버의 성심당 본점을 같은 곳으로 본다", () => {
  const place = (placeNameKo, placeLatitude) => ({ placeNameKo, placeLatitude, placeLongitude: 127.4273, roadAddress: "" });
  const known = [place("성심당", 36.3277)];
  assert.deepEqual(dropKnownPlaces(known, [place("성심당 본점", 36.3277), place("성심당 케익부띠끄", 36.3278)]).map((item) => item.placeNameKo), ["성심당 케익부띠끄"]);
});
