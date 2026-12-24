// 하루 계획·기록과 언어 사전의 순수 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_day_plan_and_i18n.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addPlanItems, createOwnPlanItem, getDayPlan, parseDayPlans, removePlanItem, reorderPlanItems, updatePlanItem,
} from "../src/day-plan.js";
import { UI_STRINGS_EN } from "../src/i18n/en.js";
import { detectUiLanguage, formatMessage, getLanguageMeta, loadDictionary, translateText } from "../src/i18n/index.js";
import { UI_STRINGS_JA } from "../src/i18n/ja.js";
import { toTraditional, toTraditionalPayload } from "../src/i18n/traditional.js";
import { UI_STRINGS_ZH } from "../src/i18n/zh.js";

// 앱은 고른 언어의 사전만 받으므로 검사할 사전을 먼저 받아 둡니다.
await Promise.all(["eng", "jpn", "chs", "cht"].map(loadDictionary));

const DAY = "2026-12-22";
const own = (id) => createOwnPlanItem(`장소 ${id}`, id);

test("깨진 저장 값은 빈 수첩으로 시작한다", () => {
  assert.deepEqual(parseDayPlans(null), {});
  assert.deepEqual(parseDayPlans("{고장"), {});
  assert.deepEqual(parseDayPlans("[]"), {});
});

test("담고, 다녀오고, 순서를 바꾸고, 빼도 다른 날은 그대로다", () => {
  let plans = addPlanItems({}, DAY, [own("a"), own("b")]);
  plans = addPlanItems(plans, DAY, [own("b"), own("c")]);
  plans = addPlanItems(plans, "2026-12-23", [own("a")]);
  assert.deepEqual(getDayPlan(plans, DAY).items.map((item) => item.instanceId), ["a", "b", "c"]);

  plans = updatePlanItem(plans, DAY, "a", { visited: true, memo: "좋았다" });
  plans = reorderPlanItems(plans, DAY, ["c", "a", "b"]);
  plans = removePlanItem(plans, DAY, "b");
  const { items } = getDayPlan(parseDayPlans(JSON.stringify(plans)), DAY);
  assert.deepEqual(items.map((item) => item.instanceId), ["c", "a"]);
  assert.equal(items[1].memo, "좋았다");
  assert.ok(!getDayPlan(plans, "2026-12-23").items[0].visited);
});

test("기기 언어로 시작하고 모르는 언어는 영어로 시작한다", () => {
  assert.equal(detectUiLanguage(["ja-JP"]), "jpn");
  assert.equal(detectUiLanguage(["zh-CN", "en"]), "chs");
  assert.equal(detectUiLanguage(["zh-TW", "en"]), "cht");
  assert.equal(detectUiLanguage(["zh-Hant-HK"]), "cht");
  assert.equal(detectUiLanguage(["fr-FR"]), "eng");
  assert.equal(detectUiLanguage([]), "kor");
});

test("번역문에서 다른 언어로 바로 바꿀 수 있다", () => {
  const japanese = translateText("닫기", "jpn");
  assert.equal(translateText(japanese, "kor"), "닫기");
  assert.equal(translateText(japanese, "chs"), UI_STRINGS_ZH["닫기"]);
  assert.equal(formatMessage("약 {minutes}분", { minutes: 40 }, "eng"), "about 40 min");
  assert.equal(translateText("과학 꿈돌이 Lv.2", "eng"), "Science Ggumdori Lv.2");
});

test("이미 번역한 문구를 다시 번역해도 바뀌지 않는다", () => {
  for (const [language, dictionary] of [["eng", UI_STRINGS_EN], ["jpn", UI_STRINGS_JA], ["chs", UI_STRINGS_ZH]]) {
    for (const korean of Object.keys(dictionary)) {
      const once = translateText(korean, language);
      assert.equal(translateText(once, language), once, `${language} ${korean}`);
    }
  }
});

test("모든 번역이 원문과 같은 자리표시자를 쓴다", () => {
  const slots = (text) => (text.match(/\{\w+\}/g) || []).sort().join();
  for (const dictionary of [UI_STRINGS_EN, UI_STRINGS_JA, UI_STRINGS_ZH]) {
    for (const [korean, translated] of Object.entries(dictionary)) {
      assert.equal(slots(translated), slots(korean), korean);
      assert.ok(translated.trim(), korean);
    }
  }
});

test("번체 화면은 간체 사전과 중국어 응답을 번체로 바꾸고 국문 이름과 주소는 남긴다", () => {
  assert.equal(toTraditional("面包店里面，公里，头发"), "麵包店裡面，公里，頭髮");
  assert.equal(toTraditional("성심당 Bakery 2F"), "성심당 Bakery 2F");
  assert.equal(translateText("닫기", "cht"), toTraditional(UI_STRINGS_ZH["닫기"]));
  assert.equal(getLanguageMeta("cht").api, "chs");
  assert.deepEqual(
    toTraditionalPayload({ places: [{ title: "韩巴图书馆", titleKo: "大田图书馆", distance: 3, open: true, note: null }] }),
    { places: [{ title: "韓巴圖書館", titleKo: "大田图书馆", distance: 3, open: true, note: null }] },
  );
});
