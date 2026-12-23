// 짧은 영상 칸의 순수 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_place_shorts.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { formatSeconds, shortsSearchUrls } from "../src/place-shorts.js";

test("영상 검색 주소는 대전을 한 번만 붙이고 장소명을 주소에 맞게 바꾼다", () => {
  const urls = shortsSearchUrls("성심당 & 빵");
  assert.equal(new URL(urls.youtube).searchParams.get("search_query"), "대전 성심당 & 빵 쇼츠");
  assert.equal(new URL(urls.naver).searchParams.get("query"), "대전 성심당 & 빵 클립");
  assert.equal(new URL(shortsSearchUrls("대전시립미술관").naver).searchParams.get("query"), "대전시립미술관 클립");
});

test("영상 길이는 분:초로 적는다", () => {
  assert.deepEqual([9, 65, 180].map(formatSeconds), ["0:09", "1:05", "3:00"]);
});
