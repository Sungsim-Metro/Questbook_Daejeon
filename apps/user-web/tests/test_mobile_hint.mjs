// PC에서 휴대폰으로 넘겨 주는 QR 코드가 읽히는 모양 그대로인지 확인합니다.
import assert from "node:assert/strict";
import test from "node:test";
import { createQrMatrix } from "../src/mobile-hint.js";

// QR 읽기 라이브러리(jsQR)로 주소가 그대로 읽히는 것을 확인해 둔 모양입니다. 한 줄을 16진수로 적었습니다.
const VERIFIED = "1fc44f7f 10488e41 1752205d 1749845d 1749925d 10477b41 1fd5557f 121f00 1df139c4 100b89c9 4f75dc7 48dc932 18e648cb 31651c9 17888bb 16be0e4a 75939cb e9391cd 10f359b3 c95dcea 14f279f0 1a4117 1fd48f5b 10561d19 17513df1 174f92b7 175b4b39 1055c962 1fd25b33";

test("주소를 담은 QR 코드는 읽기를 확인한 모양과 같다", () => {
  const rows = createQrMatrix("https://daejeon.travel-qbook.co.kr/");
  assert.equal(rows.map((row) => parseInt(row.map(Number).join(""), 2).toString(16)).join(" "), VERIFIED);
});

test("주소가 길면 코드가 커지고, 담을 수 없으면 그리지 않는다", () => {
  assert.deepEqual([17, 18, 106].map((length) => createQrMatrix("a".repeat(length)).length), [21, 25, 37]);
  assert.equal(createQrMatrix("a".repeat(107)), null);
});
