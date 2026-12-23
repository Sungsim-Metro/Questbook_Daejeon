// 길찾기 링크에 도착지만 담기는지 검사합니다. 실행: node --test apps/user-web/tests/test_directions.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { directionsUrl } from "../src/naver-tools.js";

test("도착지 이름과 좌표를 이름, 위도, 경도 순서로 넘긴다", () => {
  assert.equal(
    directionsUrl({ name: "한빛탑", latitude: 36.3767, longitude: 127.3879 }),
    `https://map.kakao.com/link/to/${encodeURIComponent("한빛탑")},36.3767,127.3879`,
  );
});

test("이름 속 쉼표와 빗금이 좌표 자리를 밀지 않는다", () => {
  const path = decodeURIComponent(directionsUrl({ name: "카페, 1/2층", latitude: 36.3, longitude: 127.4 }).split("/link/to/")[1]);
  assert.deepEqual(path.split(","), ["카페  1 2층", "36.3", "127.4"]);
});

test("좌표가 없으면 링크를 만들지 않는다", () => {
  assert.equal(directionsUrl({ name: "행사", latitude: null, longitude: undefined }), "");
});
