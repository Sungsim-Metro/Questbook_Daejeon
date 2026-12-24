// 산책로의 캐릭터가 단추로 받은 물음에, 상황에 맞는 장소와 소식으로 답하는지 확인합니다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { answer, getTips, GUIDE_LABELS, openTalk, pickPlaces, readLine } from "../src/companion-guide.js";
import { SMALL_TALKS } from "../src/companion-smalltalk.js";
import { FAMILY_FIGURES } from "../src/family-figures.js";
import { REACTIONS } from "../src/ggumdori-sprite.js";

globalThis.document ??= {};
const { TALK_TEXTS } = await import("../src/companion-talk.js");

const LEADER = "/assets/ggumdori/default-1.gif";
const HERE = { latitude: 36.3324, longitude: 127.4342 };

let serial = 0;
/** 대전역에서 북쪽으로 meters 떨어진 장소를 만든다. */
function place(placeName, category, placeKind, environment, meters, more = {}) {
  serial += 1;
  return {
    instanceId: `place:${serial}`, placeName, placeNameKo: placeName, category, placeKind, environment,
    placeLatitude: HERE.latitude + meters / 111_320, placeLongitude: HERE.longitude, ...more,
  };
}

const BAKERY = place("성심당 본점", "bread", "bread", "indoor", 500);
const FAR_BAKERY = place("먼동네빵집", "bread", "bread", "indoor", 6000);
const PARK = place("한밭수목원", "nature", "culture", "outdoor", 400);
const MUSEUM = place("국립중앙과학관", "science", "culture", "indoor", 900);
const DINER = place("역전두부", "food", "food", "indoor", 200, { paymentMethods: ["온누리"] });
const HOTEL = place("대전호텔", "stay", "stay", "indoor", 100);
const PLACES = [FAR_BAKERY, HOTEL, PARK, MUSEUM, BAKERY, DINER];

function createContext(more = {}) {
  return {
    language: "kor", hour: 10, here: HERE, places: PLACES, quests: PLACES, events: [], categories: [], party: "solo",
    weather: { isReady: true, situation: "clear", condition: "맑음", degrees: 12, rain: 0 },
    next: null, savedIdle: [], todayCount: 1, activeCount: 0,
    isPlanned: () => false, tipOf: () => "", hoursOf: () => "", ...more,
  };
}

/** 답의 모든 문장이 네 언어를 갖추고, 그릴 수 있는 동작이며, 빈칸이 남지 않는지 본다. */
function checkReply(reply) {
  assert.ok(reply && REACTIONS[reply.emotion], JSON.stringify(reply?.line));
  [reply.line, ...reply.chips.map(({ label }) => label), ...(reply.places || []).map(({ reason }) => reason).filter(Boolean)].forEach((line) => {
    assert.equal(line.length, 4, line[0]);
    assert.ok(line.every(Boolean), line[0]);
    assert.doesNotMatch(line.slice(1).join(""), /[가-힣]/, line[0]);
  });
  for (const language of ["kor", "eng", "jpn", "chs", "cht"]) {
    assert.doesNotMatch(readLine(language, reply.line, reply.values), /[{}]|undefined|NaN/, reply.line[0]);
  }
  assert.ok(reply.chips.length > 0, `다음에 고를 것이 없다: ${reply.line[0]}`);
  reply.chips.forEach(({ art, sign, icon, message }) => assert.ok((art || sign || icon) && message.topic));
}

test("단추와 화면 글은 네 언어를 갖는다", () => {
  [...GUIDE_LABELS, ...TALK_TEXTS].forEach((line) => {
    assert.equal(line.length, 4, line[0]);
    assert.ok(line.every((text) => text.trim()), line[0]);
    assert.doesNotMatch(line.slice(1).join(""), /[가-힣]/, line[0]);
  });
});

/** 첫 화면부터 단추만 눌러 닿는 답을 모두 모은다. 물음마다 한 번씩만 눌러 본다. */
function walkChips(context) {
  const replies = new Map();
  const queue = [{ message: { topic: "hello" }, depth: 0 }];
  while (queue.length > 0) {
    const { message, depth } = queue.shift();
    const { places, ...want } = message.want || {};
    const key = JSON.stringify([message.topic, want]);
    if (replies.has(key)) continue;
    const reply = answer(context, message, LEADER);
    replies.set(key, { topic: message.topic, reply, depth });
    reply.chips.forEach((item) => queue.push({ message: item.message, depth: depth + 1 }));
  }
  return [...replies.values()];
}

test("글을 적지 않아도 단추만 눌러 모든 답에 닿는다", () => {
  const visited = walkChips(createContext({ hoursOf: () => "08:00~22:00" }));
  visited.forEach(({ reply }) => checkReply(reply));
  const topics = new Set(visited.map(({ topic }) => topic));
  const expected = ["recommend", "hours", "party", "next", "weather", "events", "course", "saved", "pay", "quest", "tashu", "guide", "luggage",
    "facility", "toilet", "emergency", "pharmacy", "diet", "safety", "allnight", "taxi", "lost", "photo", "game", "dance", "thanks",
    "help", "kinds", "info", "trouble", "chat", ...SMALL_TALKS.map(({ id }) => id)];
  assert.deepEqual(expected.filter((topic) => !topics.has(topic)), []);
  // 급한 일은 대화를 열고 세 번 안에 닿습니다.
  ["emergency", "lost", "distress"].forEach((topic) => assert.ok(Math.min(...visited.filter((item) => item.topic === topic).map(({ depth }) => depth)) <= 3, topic));
  // 어느 답에서든 다른 질문으로 갈 수 있고, 같은 단추가 두 번 나오지 않습니다.
  visited.forEach(({ topic, reply }) => {
    assert.ok(topic === "help" || reply.chips.some(({ message }) => message.topic === "help"), topic);
    const labels = reply.chips.map(({ label }) => label[0]);
    assert.equal(new Set(labels).size, labels.length, `${topic}: ${labels}`);
  });
});

test("대화 화면에는 글을 적는 칸이 없고, 글로 적으라고 말하지 않는다", () => {
  const source = readFileSync(new URL("../src/companion-talk.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /element\("(?:input|textarea|form)"/);
  walkChips(createContext()).forEach(({ reply }) => {
    assert.doesNotMatch(reply.line[0], /적으면|적어 ?(?:봐|도|줘)|써 ?봐/);
    assert.doesNotMatch(reply.line[1], /\btype\b/i);
  });
});

test("보여 준 곳의 운영 시간은 받은 것만 알려 준다", () => {
  const context = createContext({ hoursOf: (item) => (item === BAKERY ? "08:00~22:00" : "") });
  const bread = answer(context, { topic: "recommend", want: { kind: "bread" } }, LEADER);
  const hours = answer(context, bread.chips.find(({ message }) => message.topic === "hours").message, LEADER);
  assert.deepEqual(hours.places.map(({ place: item, reason }) => [item.placeName, reason[0]]), [["성심당 본점", "08:00~22:00"], ["먼동네빵집", "시간 정보 없음"]]);
  checkReply(hours);
  // 받은 시간이 하나도 없으면 묻는 단추를 두지 않습니다.
  const unknown = answer(createContext(), { topic: "recommend", want: { kind: "bread" } }, LEADER);
  assert.ok(unknown.chips.every(({ message }) => message.topic !== "hours"));
});

test("가까운 곳을 먼저, 본 곳과 일정에 있는 곳은 빼고 고른다", () => {
  const names = (picks) => picks.map((pick) => pick.place.placeName);
  assert.deepEqual(names(pickPlaces(createContext(), { kind: "bread" })), ["성심당 본점", "먼동네빵집"]);
  assert.deepEqual(names(pickPlaces(createContext(), { kind: "bread" }, new Set([BAKERY.instanceId]))), ["먼동네빵집"]);
  assert.deepEqual(names(pickPlaces(createContext(), { kind: "bread", isNear: true })), ["성심당 본점"]);
  assert.deepEqual(names(pickPlaces(createContext({ isPlanned: (item) => item === BAKERY }), { kind: "bread" })), ["먼동네빵집"]);
  // 걸어갈 곳이 없으면 먼 곳을 권하되 멀다고 말합니다.
  const far = answer(createContext({ places: [FAR_BAKERY] }), { topic: "recommend", want: { kind: "bread", isNear: true } }, LEADER);
  assert.equal(far.places[0].place, FAR_BAKERY);
  assert.match(far.line[0], /쪼끔 먼 데/);
  // 비가 오면 더 가까운 공원보다 실내가 먼저입니다.
  const rainy = createContext({ weather: { isReady: true, situation: "rain", condition: "비", degrees: 5, rain: 80 } });
  assert.equal(names(pickPlaces(createContext(), { isAny: true }))[0], "한밭수목원");
  assert.notEqual(names(pickPlaces(rainy, { isAny: true }))[0], "한밭수목원");
  assert.ok(!names(pickPlaces(rainy, { isAny: true })).includes("대전호텔"));
});

test("모르는 것만 되묻고, 답을 들으면 이어서 추천한다", () => {
  const first = answer(createContext({ party: "" }), { topic: "recommend" }, LEADER);
  assert.match(first.line[0], /누구/);
  const second = answer(createContext({ party: "" }), first.chips[2].message, LEADER);
  assert.equal(second.party, "kids");
  assert.equal(second.places, undefined);
  assert.ok(second.chips.some(({ message }) => message.want?.kind === "bread"));
  const third = answer(createContext({ party: "kids" }), second.chips[0].message, LEADER);
  assert.equal(third.places[0].place, BAKERY);
  // 이미 아는 동행은 다시 묻지 않습니다.
  assert.doesNotMatch(answer(createContext(), { topic: "recommend" }, LEADER).line[0], /누구/);
  [first, second, third].forEach(checkReply);
});

test("다른 곳을 고르면 본 곳을 빼고, 새로 물으면 다시 알려 준다", () => {
  const bread = answer(createContext(), { topic: "recommend", want: { kind: "bread" } }, LEADER);
  const more = bread.chips.find(({ label }) => label[0] === "다른 곳").message;
  const seen = new Set([BAKERY.instanceId]);
  assert.equal(answer(createContext(), more, LEADER, seen).places[0].place, FAR_BAKERY);
  assert.equal(answer(createContext(), { topic: "recommend", want: { kind: "bread" } }, LEADER, seen).places[0].place, BAKERY);
});

test("어떤 주제든, 자료가 없어도 말이 되는 답을 한다", () => {
  const event = { placeName: "겨울축제", placeContentId: "1" };
  const contexts = [
    createContext(),
    createContext({ places: [], quests: [], party: "", weather: { isReady: false, situation: "" } }),
    createContext({
      events: [event], savedIdle: [BAKERY], activeCount: 2, hour: 12, todayCount: 0,
      next: { name: "성심당 본점", place: BAKERY, minutes: 8, mode: "walk" },
      weather: { isReady: true, situation: "snow", condition: "눈", degrees: -2, rain: 70 },
    }),
    createContext({ next: { name: "성심당 본점", place: BAKERY } }),
  ];
  contexts.forEach((context) => walkChips(context).forEach(({ reply }) => checkReply(reply)));
});

test("꿈씨패밀리는 저마다 다른 첫인사와 특기를 갖는다", () => {
  const refs = [LEADER, ...Object.keys(FAMILY_FIGURES).filter((name) => name.startsWith("family_")).map((name) => `/${name}_128.png`)];
  const replies = refs.map((ref) => openTalk(createContext(), ref));
  replies.forEach(checkReply);
  assert.equal(new Set(replies.map(({ line }) => line[0])).size, refs.length);
  assert.equal(new Set(replies.map(({ chips }) => chips[0].label[0])).size, refs.length);
});

test("먼저 건네는 소식은 급한 것부터이고, 눌러서 이어 물을 수 있다", () => {
  const context = createContext({
    hour: 12, party: "", todayCount: 0, savedIdle: [BAKERY], events: [{ placeName: "겨울축제" }],
    next: { name: "성심당 본점", place: BAKERY, minutes: 8, mode: "walk" },
    weather: { isReady: true, situation: "rain", condition: "비", degrees: 5, rain: 80 },
  });
  const tips = getTips(context);
  assert.deepEqual(tips.map(({ id }) => id.split(":")[0]), ["next", "weather", "meal", "saved", "event", "party"]);
  assert.equal(new Set(tips.map(({ id }) => id)).size, tips.length);
  tips.forEach(({ emotion, line, values, message }) => {
    assert.ok(REACTIONS[emotion], emotion);
    assert.ok(line.length === 4 && line[0].length <= 30, line[0]);
    assert.doesNotMatch(readLine("eng", line, values), /[{}]|undefined/);
    checkReply(answer(context, message, LEADER));
  });
  // 전할 것이 없으면 아무 말도 만들지 않습니다.
  assert.deepEqual(getTips(createContext()), []);
});

test("같은 말을 거듭 물으면 다르게 답하고, 힘든 마음에는 농담하지 않는다", () => {
  for (const topic of ["thanks", "joke", "tired", "recommend"]) {
    const [first, second] = [0, 1].map(() => answer(createContext(), { topic }, LEADER).line[0]);
    assert.notEqual(first, second, topic);
  }
  const reply = answer(createContext(), { topic: "distress" }, LEADER);
  assert.deepEqual(reply.actions.map(({ number }) => number), ["109", "119"]);
  assert.equal(reply.places, undefined);
});

test("캐릭터의 국문 답에는 표준어 말끝이 남아 있지 않다", () => {
  // 힘든 마음에는 사투리를 섞지 않습니다.
  walkChips(createContext()).filter(({ topic }) => topic !== "distress").forEach(({ reply: { line } }) => {
    assert.match(line[0], /[유슈쥬]|구먼|자구/, line[0]);
    assert.doesNotMatch(line[0], /(?:[어아해돼]요|습니다|[이예]에요|예요|까요|게요)(?=[\s.!?]|$)/, line[0]);
  });
});
