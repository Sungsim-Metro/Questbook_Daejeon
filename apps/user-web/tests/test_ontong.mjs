// 온통대전 표시의 순수 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_ontong.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { filterOntong, readOntongDate, withOntongPin } from "../src/ontong.js";

test("형식이 맞는 기준일이 있을 때만 가맹점으로 본다", () => {
  assert.equal(readOntongDate({ ontongAsOf: "2026-11-06" }), "2026-11-06");
  for (const place of [undefined, {}, { ontongAsOf: null }, { ontongAsOf: "true" }]) {
    assert.equal(readOntongDate(place), "");
  }
});

test("필터를 켜면 가맹점만 남고, 가맹점이 아니면 지도 핀을 바꾸지 않는다", () => {
  const quests = [{ ontongAsOf: "2026-11-06" }, { ontongAsOf: "" }];
  assert.deepEqual(filterOntong(quests, true), [quests[0]]);
  assert.deepEqual(filterOntong(quests, false), quests);
  const icon = { content: "<button></button>", anchor: 1 };
  assert.equal(withOntongPin(icon, quests[1]), icon);
});
