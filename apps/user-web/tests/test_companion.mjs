// 산책로 캐릭터의 말·자리·친구 목록을 검사합니다.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { normalizeCatalogEntry, normalizeCategory } from "../src/api-data.js";

import { lineUp, pickSpot, placeBubble } from "../src/companion-actor.js";
import { getWalkingFriends, MAX_FRIENDS, parseFriends, toggleFriend } from "../src/companion-friends.js";
import { ALL_LINES, getLines, getLineText, getVoice, pickTalk } from "../src/companion-lines.js";
import { FAMILY_FIGURES } from "../src/family-figures.js";
import { getFaceRef, REACTIONS } from "../src/ggumdori-sprite.js";
import { loadDictionary, translateText } from "../src/i18n/index.js";

test("모든 대사는 네 언어와 그릴 수 있는 동작을 갖는다", () => {
  ALL_LINES.forEach((line) => {
    assert.equal(line.length, 5, line[1]);
    assert.ok(line.every((text) => typeof text === "string" && text.trim()), line[1]);
    assert.ok(REACTIONS[line[0]], line[0]);
    assert.ok(line[1].length <= 24, `말풍선에 길다: ${line[1]}`);
    assert.doesNotMatch(line.slice(2).join(""), /[가-힣]/, line[1]);
  });
});

test("꿈씨패밀리는 저마다 다른 말을 하고, 옷 입은 꿈돌이는 옷에 맞는 말을 먼저 한다", () => {
  const families = Object.keys(FAMILY_FIGURES).filter((name) => name.startsWith("family_"));
  assert.equal(families.length, 11);
  families.forEach((name) => assert.equal(getVoice(`/assets/ggumdori/${name}_128.png`), name));
  assert.equal(new Set(families.map((name) => getLines(`/${name}_128.png`).taps[0][1])).size, 11);

  const plain = getLines("/assets/ggumdori/default-1.gif").taps;
  const baker = getLines("/assets/ggumdori/bread_lv2_128.png").taps;
  assert.equal(baker.length, plain.length + 2);
  assert.match(baker[0][1], /빵/);
  assert.equal(getLineText(baker[0], "eng"), baker[0][2]);
  assert.equal(getLineText(baker[0], "cht"), baker[0][4]);
});

test("특별한 사이는 자기 차례의 말을 하고, 혼자면 이야기하지 않는다", () => {
  assert.equal(pickTalk(["/default-1.png"]), null);
  const talk = pickTalk(["/family_eunsuni_128.png", "/family_geumdori_128.png"], null, () => 0);
  assert.deepEqual([talk.from, talk.to], [1, 0]);
  const common = pickTalk(["/default-1.png", "/family_nebeu_128.png"], null, () => 0.99);
  assert.notEqual(common.from, common.to);
  const next = pickTalk(["/default-1.png", "/family_nebeu_128.png"], common.first, () => 0.99);
  assert.notEqual(next.first, common.first);
});

test("친구들은 무대 안에서 대표 양옆에 겹치지 않게 선다", () => {
  assert.deepEqual(lineUp(100, 1, 216), { leader: 100, friends: [] });
  assert.deepEqual(lineUp(100, 3, 216), { leader: 100, friends: [28, 172] });
  for (const limit of [192, 216, 246]) {
    for (let count = 2; count <= MAX_FRIENDS + 1; count += 1) {
      for (let x = -40; x <= limit + 40; x += 7) {
        const { leader, friends } = lineUp(x, count, limit);
        const spots = [leader, ...friends].sort((a, b) => a - b);
        assert.equal(spots.length, count);
        assert.ok(spots[0] >= -0.01 && spots.at(-1) <= limit + 0.01, `${x}/${count}/${limit}: ${spots}`);
        spots.slice(1).forEach((spot, index) => assert.ok(spot - spots[index] >= 60, `${x}/${count}/${limit}: ${spots}`));
      }
    }
  }
  assert.ok(pickSpot(216, [0]) >= 0);
});

test("말풍선은 화면 안에 들어가는 쪽에 뜬다", () => {
  for (const width of [328, 344, 374]) {
    for (let x = 0; x <= width - 128; x += 5) {
      const bubble = placeBubble(x, [0, 72, 144], width);
      const room = bubble.side === "right" ? width - x - 104 : x + 24;
      assert.ok(bubble.width <= room + 1, `${width}/${x}: ${JSON.stringify(bubble)}`);
    }
  }
});

test("친구는 세 명까지 고르고, 대표와 아직 얻지 못한 캐릭터는 서지 않는다", () => {
  assert.deepEqual(parseFriends(null), ["family_kkumsuni"]);
  assert.deepEqual(parseFriends("{깨짐"), ["family_kkumsuni"]);
  assert.deepEqual(parseFriends("[]"), []);
  assert.deepEqual(toggleFriend(["a"], "a"), []);
  assert.deepEqual(toggleFriend(["a"], "b"), ["a", "b"]);
  assert.equal(toggleFriend(["a", "b", "c"], "d"), null);
  const owned = [{ id: "a", unlocked: true }, { id: "b", unlocked: false }, { id: "c", unlocked: true }];
  assert.deepEqual(getWalkingFriends(["a", "b", "c", "x"], owned, "a").map((item) => item.id), ["c"]);
});

test("새로 만나는 캐릭터는 그림, 이름, 번역, 옷에 맞는 말을 모두 갖춘다", async () => {
  const { entries } = JSON.parse(readFileSync(new URL("../public/assets/ggumdori/manifest.json", import.meta.url), "utf8"));
  const added = entries.filter((entry) => ["outfit", "special"].includes(entry.category));
  assert.equal(added.length, 38);
  await Promise.all(["eng", "jpn", "chs"].map(loadDictionary));
  added.forEach(({ name, unlockCondition, stillImageRef, animationImageRef, detailImageRef, assetId }) => {
    [name, unlockCondition].forEach((text) => ["eng", "jpn", "chs"].forEach((language) => {
      assert.doesNotMatch(translateText(text, language), /[가-힣]/, `${language}: ${text}`);
    }));
    const face = getFaceRef(stillImageRef);
    assert.equal(face, `/assets/ggumdori/face/${assetId.replace(/_128$/, "")}.png`);
    assert.equal(getFaceRef(animationImageRef), face);
    [face, detailImageRef].forEach((ref) => assert.ok(existsSync(new URL(`../public${ref}`, import.meta.url)), ref));
    const plain = getVoice(stillImageRef) === "default-1" ? "/default-1.png" : `/${getVoice(stillImageRef)}_128.png`;
    assert.equal(getLines(stillImageRef).taps.length, getLines(plain).taps.length + 1, assetId);
  });
  // 옷을 갈아입어도 같은 식구로 이야기한다.
  assert.equal(getVoice("/assets/ggumdori/family_kkumsuni_bread_128.gif"), "family_kkumsuni");
});

test("새 캐릭터는 옷과 그림에 맞는 도감 칸에 들어가고, 어울리는 칸이 없는 것만 특별 칸에 남는다", () => {
  const { entries } = JSON.parse(readFileSync(new URL("../public/assets/ggumdori/manifest.json", import.meta.url), "utf8"));
  const shelves = {};
  entries.filter((entry) => ["outfit", "special"].includes(entry.category)).forEach(({ category, variantId }) => {
    const theme = category === "outfit" ? variantId.split("_").at(-1) : "";
    const { shelf } = normalizeCatalogEntry({ ggumdoriId: variantId, category, questCategory: theme && normalizeCategory(theme) });
    (shelves[shelf] ||= []).push(variantId);
  });
  assert.deepEqual(Object.fromEntries(Object.entries(shelves).map(([shelf, ids]) => [shelf, ids.length])), {
    science: 4, bread: 2, noodle: 2, nature: 9, sport: 2, heritage: 3, culture: 2, market: 2, tashu: 2, spa: 2, festival: 2, special: 6,
  });
  assert.ok(shelves.bread.includes("family_kkumsuni_bread"));
  assert.equal(normalizeCatalogEntry({ ggumdoriId: "ggumdori_bread_1", category: "bread" }).shelf, "bread");
  assert.equal(normalizeCatalogEntry({ ggumdoriId: "family_kkumsuni", category: "family" }).shelf, "family");
});
