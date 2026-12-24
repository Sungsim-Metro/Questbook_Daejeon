// 처음 온 사람에게 보여 주는 화면 안내가 짧고, 실제로 있는 곳을 비추고, 본 것을 다시 보여 주지 않는지 확인합니다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { INTRO_CARDS } from "../src/app-config.js";
import { createViewTour, readSeen, VIEW_TOURS } from "../src/view-tour.js";

const HTML = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

test("소개와 안내는 한 번에 세 장을 넘기지 않고, 한 장은 두세 줄이다", () => {
  assert.ok(INTRO_CARDS.length <= 3);
  Object.entries(VIEW_TOURS).forEach(([viewId, steps]) => {
    assert.ok(HTML.includes(`data-view-panel="${viewId}"`), viewId);
    assert.ok(steps.length <= 3, viewId);
    steps.forEach(({ title, text }) => assert.ok(title.length <= 20 && text.length <= 60, title));
  });
});

test("안내가 비추는 곳이 index.html에 있다", () => {
  Object.values(VIEW_TOURS).flat().flatMap(({ target }) => [...target.matchAll(/#([\w-]+)/g)]).forEach(([, id]) => {
    assert.ok(HTML.includes(`id="${id}"`), id);
  });
});

test("저장한 글이 깨졌으면 처음 온 것으로 보고, 본 화면과 꺼 둔 안내는 다시 띄우지 않는다", () => {
  assert.deepEqual([readSeen(null), readSeen("{"), readSeen("3")], [{}, {}, {}]);
  let saved = '{"home":true}';
  const tour = createViewTour({ layer: null, t: String, read: () => saved, write() {}, getActiveView: () => "home", onClose() {}, onTurnOff() {} });
  assert.deepEqual([tour.isSeen("home"), tour.isSeen("quests")], [true, false]);
  saved = '{"off":true}';
  assert.equal(tour.isSeen("quests"), true);
});
