// 결제 수단 표시의 순수 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_ontong.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { UI_STRINGS_EN as EN } from "../src/i18n/en.js";
import { UI_STRINGS_JA as JA } from "../src/i18n/ja.js";
import { UI_STRINGS_ZH as ZH } from "../src/i18n/zh.js";
import {
  PAYMENT_METHODS, describeOnnuri, filterPayment, getMarketMerchants, getPaymentFilters, readPayments, withOntongPin,
} from "../src/ontong.js";

const ontong = readPayments({ paymentMethods: ["ontong"], paymentDetails: { ontong: { asOf: "2026-11-06" } } });
const market = readPayments({
  paymentMethods: ["onnuri"],
  paymentDetails: { onnuri: { asOf: "2026-10-31", paper: true, digital: true, marketMerchants: 120 } },
});
const plain = readPayments({ paymentMethods: [], paymentDetails: {} });

test("아는 수단이고 기준일 형식이 맞을 때만 쓸 수 있다고 본다", () => {
  assert.deepEqual(ontong.paymentMethods, ["ontong"]);
  for (const place of [
    undefined, {}, { paymentMethods: "ontong" }, { paymentMethods: ["ontong"] },
    { paymentMethods: ["ontong"], paymentDetails: { ontong: { asOf: "true" } } },
    { paymentMethods: ["other"], paymentDetails: { other: { asOf: "2026-11-06" } } },
    { paymentMethods: [], paymentDetails: { ontong: { asOf: "2026-11-06" } } },
  ]) {
    assert.deepEqual(readPayments(place), { paymentMethods: [], paymentDetails: {} });
  }
});

test("고른 수단이나 시장만 남기고, 주변에 있는 선택지만 보여 준다", () => {
  const quests = [ontong, market, plain];
  assert.deepEqual(filterPayment(quests, []), quests);
  assert.deepEqual(filterPayment(quests, ["ontong"]), [ontong]);
  assert.deepEqual(filterPayment(quests, ["onnuri"]), [market]);
  assert.deepEqual(filterPayment(quests, ["market"]), [market]);
  assert.deepEqual(filterPayment(quests, ["ontong", "market"]), [ontong, market]);
  assert.equal(getMarketMerchants(market), 120);
  assert.deepEqual(getPaymentFilters(quests, []).map(({ key }) => key), ["ontong", "onnuri", "market"]);
  assert.deepEqual(getPaymentFilters([plain], []), []);
  // 고른 뒤 목록이 바뀌어도 끌 수 있어야 한다.
  assert.deepEqual(getPaymentFilters([plain], ["market"]).map(({ key }) => key), ["market"]);
});

test("종이만 받는 가게와 시장을 다르게 설명한다", () => {
  const t = (text, values) => text.replace("{count}", values.count);
  assert.match(describeOnnuri({ paper: true, digital: false, marketMerchants: 0 }, t)[0], /종이 상품권만/);
  assert.match(describeOnnuri({ paper: false, digital: true, marketMerchants: 0 }, t)[0], /디지털 상품권만/);
  assert.match(describeOnnuri({ paper: true, digital: true, marketMerchants: 7 }, t)[0], /7곳/);
});

test("쓸 수 있는 수단이 없으면 지도 핀을 바꾸지 않는다", () => {
  const icon = { content: "<button></button>", anchor: 1 };
  assert.equal(withOntongPin(icon, plain), icon);
});

test("결제 수단 문구가 모든 언어에 있다", () => {
  for (const dictionary of [EN, JA, ZH]) {
    for (const { label, tag, about, source } of PAYMENT_METHODS) {
      for (const text of [label, tag, about, source]) {
        assert.ok(dictionary[text], text);
      }
    }
  }
});
