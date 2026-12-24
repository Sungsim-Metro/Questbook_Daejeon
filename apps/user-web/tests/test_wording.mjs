// 화면에 보이는 국문이 같은 말투를 쓰고, 모두 다른 언어로 옮겨졌는지 확인합니다.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { loadDictionary, translateText } from "../src/i18n/index.js";

const SRC = new URL("../src/", import.meta.url);
// 버튼과 안내 글을 담은 파일입니다. 꿈돌이의 대사와 퀴즈는 말투가 달라 넣지 않습니다.
const FILES = readdirSync(SRC).filter((name) => name.endsWith(".js") && !/^(companion|example-data)/.test(name));
const HTML = readFileSync(new URL("../public/index.html", import.meta.url), "utf8").replace(/<!--[\s\S]*?-->/g, "");

test("안내는 ‘해 주세요’로 띄어 쓰고, 위치를 부르는 말은 두 가지만 쓴다", () => {
  const found = [];
  const check = (text, where) => {
    const wrong = text.match(/해주세요|하세요\.|현위치|보는 위치|수 없습니다|실패했습니다/);
    if (wrong) found.push(`${where}: ${wrong[0]}`);
  };
  FILES.forEach((name) => {
    // 주석은 화면에 보이지 않으므로 뺍니다.
    const code = readFileSync(new URL(name, SRC), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    (code.match(/"[^"\n]*[가-힣][^"\n]*"|`[^`]*[가-힣][^`]*`/g) || []).forEach((text) => check(text, name));
  });
  check(HTML, "index.html");
  // 주문할 때 가게에 보여 주는 인사는 안내가 아닙니다.
  assert.deepEqual(found.filter((line) => !line.startsWith("order-card.js")), []);
});

test("index.html에 적은 국문은 세 언어로 모두 옮겨져 있다", async () => {
  const languages = ["eng", "jpn", "chs"];
  await Promise.all(languages.map(loadDictionary));
  const body = HTML.slice(HTML.indexOf("<body"));
  const texts = [
    ...Array.from(body.matchAll(/>([^<>]+)</g), ([, text]) => text),
    ...Array.from(body.matchAll(/(?:aria-label|title|placeholder|alt)="([^"]+)"/g), ([, text]) => text),
  ].map((text) => text.replace(/\s+/g, " ").trim()).filter((text) => /[가-힣]/.test(text));
  // 언어를 고르는 칸은 어느 언어에서나 같은 글로 보여야 합니다.
  const isSame = (text) => ["한국어", "Language · 언어"].includes(text);
  assert.deepEqual(texts.filter((text) => !isSame(text) && languages.some((language) => translateText(text, language) === text)), []);
});
