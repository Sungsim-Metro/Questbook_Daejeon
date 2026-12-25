// 위치를 받지 못했을 때의 안내와 다시 받기 규칙을 검사합니다. 실행: node --test apps/user-web/tests/test_location_help.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { getLocationSteps, shouldRetryOnReturn } from "../src/location-help.js";
import { UI_STRINGS_EN } from "../src/i18n/en.js";
import { UI_STRINGS_JA } from "../src/i18n/ja.js";
import { UI_STRINGS_ZH } from "../src/i18n/zh.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36";

test("위치를 켜고 돌아오면 다시 받고, 권한 창이 갑자기 뜰 수 있으면 받지 않는다", () => {
  assert.equal(shouldRetryOnReturn(false, "granted", IPHONE), false);
  assert.equal(shouldRetryOnReturn(true, "granted", ANDROID), true);
  assert.equal(shouldRetryOnReturn(true, "prompt", ANDROID), false);
  // 아이폰은 허용한 뒤에도 prompt로 알려 줍니다.
  assert.equal(shouldRetryOnReturn(true, "prompt", IPHONE), true);
  assert.equal(shouldRetryOnReturn(true, "denied", IPHONE), false);
});

test("아이폰에는 휴대폰 설정의 메뉴를 알려 주고, 모든 언어로 옮긴다", () => {
  assert.match(getLocationSteps(IPHONE).join(" "), /Safari 웹 사이트/);
  assert.doesNotMatch(getLocationSteps(ANDROID).join(" "), /아이폰|Safari/);
  for (const step of [...getLocationSteps(IPHONE), ...getLocationSteps(ANDROID)]) {
    for (const words of [UI_STRINGS_EN, UI_STRINGS_JA, UI_STRINGS_ZH]) assert.ok(words[step], step);
  }
});
