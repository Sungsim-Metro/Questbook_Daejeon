// 산책로의 캐릭터가 물음을 알아듣고, 상황에 맞는 장소와 소식을 고르는지 확인합니다.
import assert from "node:assert/strict";
import { test } from "node:test";

import { answer, findNamedPlace, followUp, getTips, GUIDE_LABELS, openTalk, pickPlaces, readLine, understand } from "../src/companion-guide.js";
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

test("적은 글에서 무엇을 묻는지 알아듣는다", () => {
  const cases = [
    ["근처 빵집 추천해줘", "recommend", { kind: "bread", isNear: true }],
    ["배고파", "recommend", { kind: "food" }],
    ["비 오는데 아이랑 갈 만한 실내 있어?", "recommend", { isIndoor: true, party: "kids" }],
    ["부모님이랑 온천 가고 싶어", "recommend", { kind: "spa", party: "elders" }],
    ["어디 갈까?", "recommend", {}],
    ["오늘 날씨 어때?", "weather", {}],
    ["우산 필요해?", "weather", {}],
    ["지금 하는 축제 있어?", "events", {}],
    ["3시간 있는데 코스 짜줘", "course", { minutes: 180 }],
    ["캐리어 맡길 곳", "luggage", {}],
    ["지갑을 잃어버렸어", "emergency", {}],
    ["화장실 어디야", "toilet", {}],
    ["비건 맛집 있어?", "diet", { kind: "food" }],
    ["halal restaurant?", "diet", { kind: "food" }],
    ["밤에 혼자 걸어도 돼?", "safety", { party: "solo", isNear: true }],
    ["24시간 영업하는 가게", "allnight", { minutes: 600 }],
    ["How much is a taxi?", "taxi", {}],
    ["다음 어디로 가?", "next", {}],
    ["같이 춤추자", "dance", {}],
    ["고마워!", "thanks", {}],
    ["Where can I leave my luggage?", "luggage", {}],
    ["any good bakery nearby?", "recommend", { kind: "bread", isNear: true }],
    ["I have 4 hours", "course", { minutes: 240 }],
    ["雨だけど屋内ある?", "recommend", { isIndoor: true }],
    ["How is the weather?", "weather", {}],
    ["Is there a train to Seoul?", "", {}],
    ["Where should we start the party?", "recommend", {}],
    ["다음 일정 뭐야?", "next", {}],
    ["아이스크림 먹고 싶어", "recommend", { kind: "food" }],
    ["다른 빵집 있어?", "recommend", { kind: "bread", isMore: true }],
    ["심심한데 어디 가지?", "recommend", {}],
    ["심심해", "game", {}],
    ["찜닭 먹을래", "recommend", { kind: "food" }],
    ["天気は?", "weather", {}],
    ["附近有什么好吃的", "recommend", { kind: "food", isNear: true }],
    ["ㅁㄴㅇㄹ", "", {}],
  ];
  cases.forEach(([text, topic, want]) => assert.deepEqual(understand(text), { topic, want }, text));
});

test("장소 이름을 적으면 그곳을 찾고, 종류를 적으면 이름으로 보지 않는다", () => {
  assert.equal(findNamedPlace("성심당 본점 몇 시까지 해?", PLACES), BAKERY);
  assert.equal(findNamedPlace("수목원", PLACES), null);
  assert.equal(findNamedPlace("한밭", PLACES), PARK);
  assert.equal(findNamedPlace("빵집", PLACES), null);
  assert.equal(findNamedPlace("오늘 뭐 하지", PLACES), null);

  const reply = answer(createContext({ hoursOf: () => "08:00~22:00" }), { text: "성심당 본점 몇 시까지 해?" }, LEADER);
  assert.equal(reply.places[0].place, BAKERY);
  assert.match(readLine("kor", reply.line, reply.values), /08:00~22:00/);
  checkReply(reply);
  // 모르는 시간은 지어내지 않습니다.
  assert.match(answer(createContext(), { text: "성심당 본점 몇 시까지 해?" }, LEADER).line[0], /받지 못했어요/);
  assert.doesNotMatch(answer(createContext(), { text: "성심당 본점 가고 싶어" }, LEADER).line[0], /운영/);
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
  assert.match(far.line[0], /조금 먼 곳/);
  // 비가 오면 더 가까운 공원보다 실내가 먼저입니다.
  const rainy = createContext({ weather: { isReady: true, situation: "rain", condition: "비", degrees: 5, rain: 80 } });
  assert.equal(names(pickPlaces(createContext(), { isAny: true }))[0], "한밭수목원");
  assert.notEqual(names(pickPlaces(rainy, { isAny: true }))[0], "한밭수목원");
  assert.ok(!names(pickPlaces(rainy, { isAny: true })).includes("대전호텔"));
});

test("모르는 것만 되묻고, 답을 들으면 이어서 추천한다", () => {
  const first = answer(createContext({ party: "" }), { topic: "recommend" }, LEADER);
  assert.match(first.line[0], /누구와/);
  const second = answer(createContext({ party: "" }), first.chips[2].message, LEADER);
  assert.equal(second.party, "kids");
  assert.match(second.line[0], /끌려요/);
  const third = answer(createContext({ party: "kids" }), second.chips[0].message, LEADER);
  assert.equal(third.places[0].place, BAKERY);
  // 이미 아는 동행은 다시 묻지 않습니다.
  assert.match(answer(createContext(), { topic: "recommend" }, LEADER).line[0], /끌려요/);
  [first, second, third].forEach(checkReply);
});

test("짧은 대답을 앞말과 이어 듣는다", () => {
  const course = answer(createContext(), { topic: "course", want: { minutes: 240 } }, LEADER);
  assert.deepEqual(followUp("응", { message: { topic: "course" }, reply: course }), { action: { type: "course", minutes: 240 } });
  const message = { topic: "recommend", want: { kind: "bread" } };
  const bread = answer(createContext(), message, LEADER);
  const more = followUp("다른 곳은?", { message, reply: bread });
  assert.deepEqual(more, { topic: "recommend", want: { kind: "bread", isMore: true } });
  const seen = new Set([BAKERY.instanceId]);
  assert.equal(answer(createContext(), more, LEADER, seen).places[0].place, FAR_BAKERY);
  // 새로 물은 것이면 본 곳이어도 다시 알려 줍니다.
  assert.equal(answer(createContext(), { text: "빵집 알려줘" }, LEADER, seen).places[0].place, BAKERY);
  assert.deepEqual(followUp("좋아요!", { message, reply: bread }), { topic: "keep" });
  assert.equal(followUp("날씨 어때?", { message, reply: bread }), null);
  assert.equal(followUp("응", null), null);
});

test("어떤 주제든, 자료가 없어도 말이 되는 답을 한다", () => {
  const topics = ["recommend", "another", "party", "next", "weather", "events", "course", "saved", "pay", "quest", "tashu", "guide", "luggage",
    "toilet", "diet", "safety", "allnight", "taxi", "pharmacy", "emergency", "photo", "game", "dance", "keep", "thanks", "help", "hello", "who", "bread", "stay"];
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
  contexts.forEach((context) => topics.forEach((topic) => checkReply(answer(context, { topic }, LEADER))));
  const unknown = answer(createContext(), { text: "ㅁㄴㅇㄹ" }, LEADER);
  assert.ok(unknown.isUnknown);
  checkReply(unknown);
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

test("비를 피할 곳, 문 여는 시간, 없는 자료를 묻는 말을 다른 뜻으로 알아듣지 않는다", () => {
  for (const text of ["비 오는데 어디 갈까?", "Where should I go in the rain?", "下雨去哪里好"]) {
    assert.deepEqual([understand(text).topic, understand(text).want.isIndoor], ["recommend", true], text);
  }
  assert.equal(understand("비 와?").topic, "weather");
  for (const text of ["24시간 하는 데 있어?", "환전 어디서 해?", "와이파이 돼?", "where is an ATM", "When is the last train?", "終電は何時?", "哪里可以换钱"]) {
    assert.equal(understand(text).topic, "facility", text);
  }
  assert.equal(understand("2시간 있어").topic, "course");
  assert.deepEqual(answer(createContext(), { topic: "facility" }, LEADER, new Set()).actions[0], { type: "call", number: "1330" });
});
