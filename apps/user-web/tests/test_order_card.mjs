// 점원에게 보여 줄 국문 문장과 홈 화면에 두는 방법을 검사합니다. 실행: node --test apps/user-web/tests/test_order_card.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { getInstallGuide } from "../src/install-hint.js";
import { createOrderLines } from "../src/order-card.js";

test("고른 메뉴와 수를 점원이 읽을 국문 문장으로 만든다", () => {
  assert.deepEqual(
    createOrderLines([{ name: "설렁탕", count: 2 }, { name: "도가니탕", count: 0 }], "포장할게요"),
    ["설렁탕 2개", "주세요.", "포장할게요."],
  );
});

test("고른 메뉴가 없으면 주문하겠다는 말만 한다", () => {
  assert.deepEqual(createOrderLines([{ name: "설렁탕", count: 0 }]), ["안녕하세요. 주문할게요."]);
});

test("홈 화면에 두는 방법은 아이폰과 다른 기기를 나눠 알린다", () => {
  assert.match(getInstallGuide("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), /공유 단추/);
  assert.match(getInstallGuide("Mozilla/5.0 (Linux; Android 15)"), /브라우저 메뉴/);
});
