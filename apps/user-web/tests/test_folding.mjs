import assert from "node:assert/strict";
import test from "node:test";

import { readVerticalSwipe } from "../src/folding.js";

test("위아래로 쓴 것만 여닫기로 읽는다", () => {
  assert.equal(readVerticalSwipe(3, 40), "down");
  assert.equal(readVerticalSwipe(-5, -40), "up");
  assert.equal(readVerticalSwipe(0, 10), "");
  assert.equal(readVerticalSwipe(80, 40), "");
});
