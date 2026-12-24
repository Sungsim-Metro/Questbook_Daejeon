// 현장 퀴즈, 시간 맞춰 가기, 도장 걷기의 값 읽기와 화면 글을 확인합니다. 실행: node --test apps/user-web/tests/test_special_quests.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normalizeRecommendation } from "../src/api-data.js";
import { keepCompletion, readPendingCompletions, sendPendingCompletions } from "../src/completion-queue.js";
import { formatMessage, loadDictionary, translateText } from "../src/i18n/index.js";
import { canRetryQuestAction } from "../src/request-error.js";
import { describeSpecialQuest, readSpecialQuest, SPECIAL_KINDS } from "../src/special-quests.js";

const korean = (text, values) => formatMessage(text, values, "kor");
const quest = (fields) => normalizeRecommendation({ quest: { instanceId: "q", ...fields }, place: { title: "장소" } });

test("종류마다 카드에 할 일을 한 줄로 알린다", () => {
  const quiz = quest({ kind: "quiz", verificationType: "quiz", quiz: { question: "누가 썼을까요?", choices: ["가", "나", "다", "라"] } });
  assert.deepEqual([quiz.questType, quiz.quiz.choices.length], ["quiz", 4]);
  assert.equal(describeSpecialQuest(quiz, korean), "도착해서 문제 하나를 풀어요");

  const time = quest({ kind: "time", verificationType: "time_window", startTime: "19:00", endTime: "22:00" });
  assert.equal(time.questType, "time");
  assert.equal(describeSpecialQuest(time, korean), "19:00부터 22:00까지 할 수 있어요");

  const walk = quest({ kind: "walk", verificationType: "stamp_walk", stamps: [{ id: "a", stampedAt: "2026-12-24" }, { id: "b", stampedAt: "" }] });
  assert.equal(walk.questType, "walk");
  assert.equal(describeSpecialQuest(walk, korean), "도장 1/2");
});

test("원래 있던 퀘스트와 모르는 종류는 그대로 둔다", () => {
  const visit = quest({ verificationType: "gps" });
  assert.deepEqual([visit.questType, visit.kind, visit.quiz, visit.stamps], ["visit", "", null, []]);
  assert.equal(describeSpecialQuest(visit, korean), "");
  assert.equal(quest({ verificationType: "time_window_photo" }).questType, "visit");
  assert.equal(readSpecialQuest({ kind: "race" }).kind, "");
});

test("통신이 끊긴 사이 찍은 도장은 곳마다 모두 보낸다", async () => {
  const values = {};
  const storage = { getItem: (key) => values[key] ?? null, setItem: (key, value) => { values[key] = value; }, removeItem: (key) => { delete values[key]; } };
  keepCompletion(storage, { instanceId: "walk", body: "1", isStamp: true }, 1000);
  keepCompletion(storage, { instanceId: "walk", body: "2", isStamp: true }, 2000);
  assert.equal(readPendingCompletions(storage, 3000).length, 2);
  const sent = [];
  await sendPendingCompletions({ storage, now: 3000, send: async ({ body }) => { sent.push(body); return { ok: false }; }, onAnswer() {} });
  assert.deepEqual([sent, readPendingCompletions(storage, 3000).length], [["1", "2"], 0]);
});

test("답이나 시간이 맞지 않으면 바로 다시 누르게 하지 않는다", () => {
  ["answer_required", "wrong_answer", "outside_time"].forEach((reason) => {
    assert.equal(canRetryQuestAction({ ok: false, verification: { reason } }), false);
  });
});

test("새로 넣은 글은 세 언어로 모두 옮겨져 있다", async () => {
  const languages = ["eng", "jpn", "chs"];
  await Promise.all(languages.map(loadDictionary));
  const source = readFileSync(new URL("../src/special-quests.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const texts = (source.match(/"[^"\n]*[가-힣][^"\n]*"/g) || []).map((text) => text.slice(1, -1));
  assert.ok(texts.length >= SPECIAL_KINDS.length + 8);
  assert.deepEqual(texts.filter((text) => languages.some((language) => translateText(text, language) === text)), []);
});
