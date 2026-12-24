// 글자가 화면 폭에 맞춰 줄고 늘되, 읽기 어려울 만큼 작아지지 않는지 확인합니다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const TOKENS = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");

/**
 * 입력: 글자 크기 이름, 화면 폭(px), 기기의 기본 글자 크기(px).
 * 출력: 실제 글자 크기(px).
 * 역할: tokens.css에 적힌 clamp(최솟값 rem, 폭 비율 vw, 최댓값 rem)을 계산한다.
 * 호출 예시: sizeAt("body", 360) === 14
 */
function sizeAt(name, width, root = 16) {
  const [, min, ratio, max] = TOKENS.match(new RegExp(`--fs-${name}: clamp\\(([\\d.]+)rem, ([\\d.]+)vw, ([\\d.]+)rem\\)`)).map(Number);
  return Math.min(Math.max(min * root, (ratio * width) / 100), max * root);
}

test("좁은 휴대폰에서는 글자가 줄고, 넓은 휴대폰에서는 원래 크기까지 늘어난다", () => {
  ["sub", "body", "title", "display", "hero"].forEach((name) => {
    assert.ok(sizeAt(name, 360) < sizeAt(name, 412) && sizeAt(name, 412) <= sizeAt(name, 440), name);
  });
  assert.deepEqual([sizeAt("body", 440), sizeAt("sub", 440)], [16, 14]);
});

test("가장 좁은 화면에서도 본문은 14px, 보조 글은 13px보다 작지 않고, 기기의 글자 크기 설정을 따른다", () => {
  assert.deepEqual([sizeAt("body", 320), sizeAt("sub", 320)], [14, 13]);
  assert.deepEqual([sizeAt("body", 360, 32), sizeAt("sub", 360, 32)], [28, 26]);
});
