// 장소 링크, 끊겼던 완료 인증, 기기 자료 옮기기와 지우기, 오류 알림을 확인합니다.
import assert from "node:assert/strict";
import test from "node:test";
import { keepCompletion, PENDING_COMPLETIONS_KEY, readPendingCompletions, sendPendingCompletions } from "../src/completion-queue.js";
import { DAY_PLAN_KEY } from "../src/day-plan.js";
import { createDeepLink, readDeepLink } from "../src/deep-link.js";
import { countDeviceData, dropOldPlans, eraseDeviceData, packDeviceData, unpackDeviceData } from "../src/device-data.js";
import { describeError, installErrorReport } from "../src/error-report.js";
import { SAVED_PLACES_KEY } from "../src/saved-places.js";

/**
 * 입력: 처음 담아 둘 값.
 * 출력: 브라우저 저장소처럼 동작하는 객체. Object.keys()로 저장한 이름을 볼 수 있다.
 * 역할: 브라우저 없이 저장과 삭제를 확인한다.
 * 호출 예시: const storage = createStorage({ a: "1" })
 */
function createStorage(values = {}) {
  const storage = { ...values };
  const define = (name, value) => Object.defineProperty(storage, name, { value, enumerable: false });
  define("getItem", (key) => (Object.hasOwn(storage, key) ? storage[key] : null));
  define("setItem", (key, value) => { storage[key] = String(value); });
  define("removeItem", (key) => { delete storage[key]; });
  return storage;
}

test("장소와 코스 링크는 만든 그대로 다시 읽히고, 모르는 주소는 무시한다", () => {
  assert.deepEqual(readDeepLink(createDeepLink({ placeContentId: "126508" })), { kind: "place", id: "126508" });
  assert.deepEqual(readDeepLink(createDeepLink(null, 240)), { kind: "course", minutes: 240 });
  // 서버에 없는 가게는 링크로 다시 찾을 수 없으므로 만들지 않습니다.
  assert.equal(createDeepLink({ placeContentId: "award-shop-1" }), "");
  ["", "#home", "#place-", "#place-<b>", "#course-1", undefined].forEach((hash) => assert.equal(readDeepLink(hash), null));
});

test("끊겨서 못 보낸 인증은 하나씩 보내고, 서버가 답한 것만 지운다", async () => {
  const storage = createStorage();
  const now = 1_000_000_000;
  keepCompletion(storage, { instanceId: "a", body: {} }, now);
  keepCompletion(storage, { instanceId: "b", body: {} }, now);
  // 같은 퀘스트를 다시 누르면 마지막 것만 남깁니다.
  keepCompletion(storage, { instanceId: "a", body: { latitude: 36 } }, now);
  assert.deepEqual(readPendingCompletions(storage, now).map(({ instanceId }) => instanceId), ["b", "a"]);

  const answers = [];
  const onAnswer = (item, answer) => answers.push([item.instanceId, answer.ok]);
  // b는 서버가 거절하고, a를 보낼 때 다시 끊깁니다.
  const left = await sendPendingCompletions({
    storage, now, onAnswer,
    send: async ({ instanceId }) => { throw Object.assign(new Error("x"), { status: instanceId === "b" ? 409 : undefined }); },
  });
  assert.equal(left, 1);
  assert.deepEqual(answers, [["b", false]]);

  assert.equal(await sendPendingCompletions({ storage, now, onAnswer, send: async () => ({ ok: true }) }), 0);
  assert.deepEqual(answers.at(-1), ["a", true]);
  assert.equal(PENDING_COMPLETIONS_KEY in storage, false);
});

test("하루가 지난 인증은 보내지 않고, 저장소가 막혀도 멈추지 않는다", () => {
  const storage = createStorage();
  keepCompletion(storage, { instanceId: "a", body: {} }, 0);
  assert.deepEqual(readPendingCompletions(storage, 25 * 60 * 60 * 1000), []);
  const blocked = { getItem() { throw new Error("막힘"); }, setItem() { throw new Error("막힘"); }, removeItem() {} };
  assert.equal(keepCompletion(blocked, { instanceId: "a", body: {} }, 0), false);
});

test("기기 자료는 우리 앱 것만 지우고, 옮겨 올 때 이 기기의 자료를 덮어쓰지 않는다", () => {
  const plan = (name) => ({ items: [{ instanceId: name }], note: "", start: "" });
  const from = createStorage({
    [DAY_PLAN_KEY]: JSON.stringify({ "2026-01-01": plan("먼저"), "2026-01-02": plan("둘째") }),
    [SAVED_PLACES_KEY]: JSON.stringify([{ instanceId: "s" }]),
    "other-app": "그대로",
  });
  assert.equal(countDeviceData(from).days, 2);
  assert.equal(countDeviceData(from).saved, 1);

  const to = createStorage({ [DAY_PLAN_KEY]: JSON.stringify({ "2026-01-01": plan("이 기기") }) });
  unpackDeviceData(to, packDeviceData(from));
  const plans = JSON.parse(to.getItem(DAY_PLAN_KEY));
  assert.equal(plans["2026-01-01"].items[0].instanceId, "이 기기");
  assert.equal(plans["2026-01-02"].items[0].instanceId, "둘째");
  assert.equal(JSON.parse(to.getItem(SAVED_PLACES_KEY)).length, 1);

  eraseDeviceData([from]);
  assert.deepEqual(Object.keys(from), ["other-app"]);
  assert.deepEqual(Object.keys(dropOldPlans({ "2024-01-01": {}, "2026-01-01": {} }, "2026-12-24")), ["2026-01-01"]);
});

test("오류는 종류와 자리만 한 번 알리고, 통신 오류와 바깥 코드의 오류는 알리지 않는다", () => {
  assert.deepEqual(describeError(new TypeError("비밀"), "https://a.kr/src/app.js?v=1", 12, 3), { name: "TypeError", where: "app.js:12:3" });
  const listeners = {};
  globalThis.window = { location: { origin: "https://a.kr" }, addEventListener: (name, run) => { listeners[name] = run; } };
  const sent = [];
  let shown = 0;
  installErrorReport(() => { shown += 1; }, (report) => sent.push(report));
  const fail = (message, filename = "https://a.kr/src/app.js") => listeners.error({ error: new TypeError(message), filename, lineno: 5, colno: 1 });
  fail("누구의 메모");
  fail("누구의 메모");
  fail("Failed to fetch");
  fail("지도", "https://oapi.map.naver.com/x.js");
  delete globalThis.window;
  assert.equal(shown, 1);
  assert.deepEqual(sent, ['{"name":"TypeError","where":"app.js:5:1"}']);
});
