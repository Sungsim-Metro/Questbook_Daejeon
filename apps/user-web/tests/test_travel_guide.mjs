import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { COURSE_THEMES, getPlaceTip } from "../src/course-themes.js";
import { formatMessage, loadDictionary, translateText } from "../src/i18n/index.js";
import { describeVisitInfo, fillAmenities, formatStopHours, TOUR_SITE_SOURCE } from "../src/travel-help.js";

// 앱은 고른 언어의 사전만 받으므로 검사할 사전을 먼저 받아 둡니다.
await Promise.all(["eng", "jpn", "chs", "cht"].map(loadDictionary));

// 화면 언어별 문장 틀 번역 함수입니다.
const messageIn = (language) => (template, values) => formatMessage(template, values, language);

test("화면의 여행 테마는 서버가 아는 테마와 같고 모두 번역되어 있다", () => {
  const server = readFileSync(
    new URL("../../../services/app-api/src/questbook_api/domain/course_themes.py", import.meta.url), "utf8",
  );
  const serverCodes = [...server.matchAll(/^ {4}"(\w+)": frozenset/gm)].map(([, code]) => code);
  assert.deepEqual(COURSE_THEMES.map(({ code }) => code).filter(Boolean), serverCodes);
  COURSE_THEMES.flatMap(({ label, copy }) => [label, copy]).filter(Boolean).forEach((text) => {
    ["eng", "jpn", "chs"].forEach((language) => assert.notEqual(translateText(text, language), text, text));
  });
});

test("장소 도움말은 국문 이름으로 찾고 네 언어로 보인다", () => {
  const tip = getPlaceTip("이응노 미술관");
  assert.ok(tip);
  ["eng", "jpn", "chs"].forEach((language) => assert.notEqual(translateText(tip, language), tip));
  assert.equal(getPlaceTip("없는 곳"), "");
});

test("쉬는 요일과 운영 시간을 화면 언어로 적고, 모르면 비워 둔다", () => {
  const info = { phone: "042-626-5021", opens: "09:00", closes: "17:00", closedWeekdays: [0], guideHours: [] };
  const korean = messageIn("kor");
  assert.equal(formatStopHours(describeVisitInfo(info, korean, "ko-KR"), korean), "운영 09:00~17:00 · 월요일 휴무");
  const english = messageIn("eng");
  assert.equal(formatStopHours(describeVisitInfo(info, english, "en-US"), english), "Open 09:00~17:00 · Closed Monday");
  assert.equal(formatStopHours(describeVisitInfo(null, korean, "ko-KR"), korean), "");
});

test("관광공사 정보가 있으면 그대로 두고 빈 항목만 누리집 정보로 채운다", () => {
  const visit = { hours: "09:00~17:00", closed: "월요일", guide: "", phone: "042-626-5021" };
  const filled = fillAmenities([{ label: "이용 시간", value: "10:00~18:00" }], visit);
  assert.deepEqual(filled.map(({ label, value }) => [label, value]), [
    ["이용 시간", "10:00~18:00"], ["휴무일", "월요일"], ["문의처", "042-626-5021"],
  ]);
  assert.deepEqual(filled.map(({ isFromTourSite }) => Boolean(isFromTourSite)), [false, true, true]);
  assert.notEqual(translateText(TOUR_SITE_SOURCE, "eng"), TOUR_SITE_SOURCE);
});
