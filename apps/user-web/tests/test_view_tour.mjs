// 처음 온 사람에게 보여 주는 화면 안내가 짧고, 실제로 있는 곳을 비추고, 본 것을 다시 보여 주지 않는지 확인합니다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { INTRO_CARDS } from "../src/app-config.js";
import { HOW_TO_QUESTIONS, HOW_TO_STEPS } from "../src/how-to.js";
import { loadDictionary, translateText } from "../src/i18n/index.js";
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

test("소개, 화면 안내, 이용 방법의 글은 모두 외국어로도 있다", async () => {
  await Promise.all(["eng", "jpn", "chs"].map(loadDictionary));
  const texts = [INTRO_CARDS, Object.values(VIEW_TOURS).flat(), HOW_TO_STEPS, HOW_TO_QUESTIONS].flat()
    .flatMap(({ title, copy, text, question, answer }) => [title, copy, text, question, answer]).filter(Boolean);
  ["eng", "jpn", "chs"].forEach((language) => {
    texts.forEach((text) => assert.doesNotMatch(translateText(text, language), /[가-힣]/, `${language}: ${text}`));
  });
});

test("이용 방법은 지금 화면에 있는 단추 이름으로 설명한다", () => {
  const names = [...HOW_TO_STEPS, ...HOW_TO_QUESTIONS].flatMap((item) => [...Object.values(item).join(" ").matchAll(/‘([^’]+)’/g)]).map(([, name]) => name);
  const sources = HTML + readFileSync(new URL("../src/app.js", import.meta.url), "utf8") + readFileSync(new URL("../src/quest-view.js", import.meta.url), "utf8");
  assert.ok(names.length > 0);
  names.forEach((name) => assert.ok(sources.includes(`>${name}<`) || sources.includes(`"${name}"`), name));
});
