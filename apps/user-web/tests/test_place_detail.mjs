// 장소 상세의 순수 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_place_detail.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { mergePlacePhotos, splitDescription } from "../src/place-detail.js";

test("대표 사진을 맨 앞에 두고 축소본과 겹치는 사진은 한 장으로 본다", () => {
  const cover = "https://t.kr/12_image3_1.jpg";
  assert.deepEqual(mergePlacePhotos(cover, [
    { url: "https://t.kr/99_image2_1.jpg", credit: "한국관광공사 김사진", keepWhole: false },
    { url: "https://t.kr/12_image2_1.jpg", credit: "한국관광공사", keepWhole: true },
  ]), [
    { url: cover, credit: "한국관광공사", keepWhole: true },
    { url: "https://t.kr/99_image2_1.jpg", credit: "한국관광공사 김사진", keepWhole: false },
  ]);
  assert.deepEqual(mergePlacePhotos("", undefined), []);
});

test("설명은 첫 문장과 두 문장짜리 문단으로 나누고 날짜에서는 끊지 않는다", () => {
  assert.deepEqual(splitDescription("1993. 8. 7. 문을 열었다. 둘째다. 셋째다!\n넷째다."), {
    lead: "1993. 8. 7. 문을 열었다.",
    paragraphs: ["둘째다. 셋째다!", "넷째다."],
  });
  assert.deepEqual(splitDescription("最初です。次です。"), { lead: "最初です。", paragraphs: ["次です。"] });
  assert.deepEqual(splitDescription(null), { lead: "", paragraphs: [] });
});
