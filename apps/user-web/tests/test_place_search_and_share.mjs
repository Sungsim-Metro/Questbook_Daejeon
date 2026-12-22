import assert from "node:assert/strict";
import test from "node:test";

import { buildPlanText, sharePlanText } from "../src/plan-share.js";
import { searchPlaces } from "../src/place-search.js";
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
