// 장소 상세의 순수 함수를 검사합니다. 실행: node --test apps/user-web/tests/test_place_detail.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { getPlaceTip } from "../src/course-themes.js";
import { loadDictionary, translateText } from "../src/i18n/index.js";
import { mergePlacePhotos } from "../src/place-detail.js";
import { getExtraTip, getPlaceActivities, pickNearbyPlaces } from "../src/place-guide.js";
import { groupDescription, splitEmphasis, splitSentences } from "../src/readable-text.js";

// 앱은 고른 언어의 사전만 받으므로 검사할 사전을 먼저 받아 둡니다.
await Promise.all(["eng", "jpn", "chs", "cht"].map(loadDictionary));

test("대표 사진을 맨 앞에 두고 축소본과 겹치는 사진은 한 장으로 본다", () => {
  const cover = "https://t.kr/12_image3_1.jpg";
  assert.deepEqual(mergePlacePhotos(cover, [
    { url: "https://t.kr/99_image2_1.jpg", credit: "한국관광공사 김사진", keepWhole: false },
    { url: "https://t.kr/12_image2_1.jpg", credit: "한국관광공사", keepWhole: true },
  ]), [
    { url: cover, credit: "한국관광공사", keepWhole: true },
    { url: "https://t.kr/99_image2_1.jpg", credit: "한국관광공사 김사진", keepWhole: false },
  ]);
  assert.deepEqual(mergePlacePhotos("", undefined), []);
});

test("설명을 문장으로 나누고 날짜에서는 끊지 않는다", () => {
  assert.deepEqual(splitSentences("1993. 8. 7. 문을 열었다. 둘째다. 셋째다!\n넷째다."), ["1993. 8. 7. 문을 열었다.", "둘째다.", "셋째다!", "넷째다."]);
  assert.deepEqual(splitSentences("最初です。次です。"), ["最初です。", "次です。"]);
  assert.deepEqual(splitSentences(null), []);
});

test("설명은 순서를 지키며 주제별로 묶고, 모르는 문장은 앞 주제를 따르며, 출처는 따로 뺀다", () => {
  assert.deepEqual(groupDescription([
    "박물관이다.", "조용하다.", "1997년에 개관했다.", "그 뒤 넓혔다.", "이름도 바꿨다.", "다양한 전시를 볼 수 있다.",
    "대중교통은 노은역을 이용한다.", "주변에는 공원 등이 있다.", "(출처 : 대전광역시)",
  ].join(" ").replace(" (출처", "\n(출처")), {
    lead: "박물관이다.",
    source: "(출처 : 대전광역시)",
    groups: [
      { topic: "", paragraphs: ["조용하다."] },
      { topic: "history", paragraphs: ["1997년에 개관했다. 그 뒤 넓혔다.", "이름도 바꿨다."] },
      { topic: "enjoy", paragraphs: ["다양한 전시를 볼 수 있다."] },
      { topic: "way", paragraphs: ["대중교통은 노은역을 이용한다."] },
      { topic: "around", paragraphs: ["주변에는 공원 등이 있다."] },
    ],
  });
  assert.deepEqual(groupDescription(null), { lead: "", source: "", groups: [] });
});

test("연도와 숫자, 따옴표 이름, 주변 장소만 강조하고 글은 바꾸지 않는다", () => {
  const pick = (text) => {
    const parts = splitEmphasis(text);
    assert.equal(parts.map((part) => part.text).join(""), text);
    return parts.filter(({ kind }) => kind).map((part) => part.text);
  };
  assert.deepEqual(pick("1989년 3월 18일 ‘숭현’으로 1000여 명이 5,383㎡를 채웠다."), ["1989년 3월 18일", "‘숭현’", "1000여 명", "5,383㎡"]);
  assert.deepEqual(pick("주변에는 유등천, 보문산 등이 있다."), ["유등천", "보문산"]);
  assert.deepEqual(pick("Nearby attractions include Eungubi History Park, Daejeon World Cup Stadium, and Children's Hall."),
    ["Eungubi History Park", "Daejeon World Cup Stadium", "Children's Hall"]);
  assert.deepEqual(pick("周辺にはウングビ歴史公園、大田子ども会館などがある。"), ["ウングビ歴史公園", "大田子ども会館"]);
  assert.deepEqual(pick("附近景点包括历史公园、体育场和儿童会馆。"), ["历史公园", "体育场", "儿童会馆"]);
  assert.deepEqual(pick("고속도로는 유성 IC가 가깝고 이 지역은 대전도시철도 1호선 노은역을 이용한다."), ["유성 IC", "1호선 노은역"]);
  assert.deepEqual(pick("두께 10mm 제6호"), []);
});

test("그곳에서만 할 수 있는 일을 먼저 권하고 같은 그림은 되풀이하지 않는다", () => {
  const park = { placeNameKo: "뿌리 공원", category: "nature" };
  const activities = getPlaceActivities(park);
  assert.equal(activities[0].text, "내 성씨 조형물 찾기");
  assert.equal(activities.length, 3);
  assert.equal(new Set(activities.map(({ sign }) => sign)).size, 3);
  assert.equal(getExtraTip(park, "도움말"), "");
  assert.equal(getExtraTip({ placeNameKo: "성심당" }, "도움말"), "도움말");
});

test("축제가 없는 날에도 가는 축제 자리에는 행사 먹거리나 시간표를 권하지 않는다", () => {
  const texts = (placeContentId) => getPlaceActivities({ placeContentId, placeKind: "festival", category: "festival" }).map(({ text }) => text);
  assert.ok(texts("3420072").includes("행사장 먹거리 맛보기"));
  assert.ok(!texts("festival-roots").some((text) => /행사|축제/.test(text)));
});

test("바깥에 있는 문화 장소에는 작품 관람을 권하지 않는다", () => {
  const texts = (environment) => getPlaceActivities({ placeNameKo: "보문산 전망대", category: "culture", environment }).map(({ text }) => text);
  assert.ok(texts("indoor").includes("마음에 드는 작품 하나 찾기"));
  assert.ok(!texts("outdoor").includes("마음에 드는 작품 하나 찾기"));
});

test("할 일은 모든 종류에서 네 언어로 보인다", () => {
  const kinds = ["bread", "cafe", "food", "market", "nature", "science", "heritage", "culture", "festival", "sport", "spa", "tashu", "stay", "?"];
  const names = ["성심당", "중앙시장", "대전근현대사전시관", "테미오래", "남간정사", "지질박물관", "대전시민천문대", "뿌리공원", "대전오월드",
    "이응노미술관", "대전시립미술관", "한밭수목원", "엑스포다리", "한빛탑", "대동하늘공원", "스카이로드", "유성온천공원", "장태산자연휴양림",
    "계족산황톳길", "상소동산림욕장"];
  const activities = [...kinds.map((placeKind) => ({ placeKind })), ...names.map((placeNameKo) => ({ placeNameKo }))].flatMap(getPlaceActivities);
  activities.forEach(({ text }) => {
    ["eng", "jpn", "chs"].forEach((language) => assert.notEqual(translateText(text, language), text, text));
  });
  names.forEach((placeNameKo) => assert.notEqual(getPlaceActivities({ placeNameKo })[0].text, "천천히 둘러보기", placeNameKo));
  assert.ok(getPlaceTip("성심당"));
});

test("근처 명소는 가까운 순서로 종류를 섞고 숙소와 자기 자신은 뺀다", () => {
  const at = (placeContentId, meters, category) => ({
    placeContentId, category, placeLatitude: 36.35 + meters / 111_000, placeLongitude: 127.38,
  });
  const here = at("here", 0, "nature");
  const picked = pickNearbyPlaces(here, [
    at("far", 5000, "science"), at("c", 300, "bread"), at("a", 100, "bread"), at("b", 200, "bread"),
    at("hotel", 50, "stay"), at("bike", 60, "tashu"), at("d", 900, "science"), at("a", 100, "bread"), here,
  ]);
  assert.deepEqual(picked.map(({ placeContentId }) => placeContentId), ["a", "b", "d"]);
  assert.deepEqual(pickNearbyPlaces({ placeContentId: "x" }, picked), []);
});
