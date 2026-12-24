// 아이디와 비밀번호 칸의 규칙과 안내를 검사합니다. 실행: node --test apps/user-web/tests/test_account_form.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getAccountFailureText, getAccountInputProblem, getTokenProvider } from "../src/account-form.js";
import { loadDictionary, translateText } from "../src/i18n/index.js";

const GOOD = { loginId: "daejeon01", password: "kkumdol-2026", again: "kkumdol-2026" };

test("가입할 때는 규칙에 맞지 않는 값을 보내기 전에 알린다", () => {
  assert.equal(getAccountInputProblem(GOOD, true), "");
  assert.equal(getAccountInputProblem({ ...GOOD, loginId: " Daejeon01 " }, true), "");
  for (const loginId of ["abc", "1abcd", "대전사람", "has space"]) assert.match(getAccountInputProblem({ ...GOOD, loginId }, true), /^아이디는/);
  for (const password of ["1234567", "aaaaaaaa", "DAEJEON01"]) assert.match(getAccountInputProblem({ ...GOOD, password, again: password }, true), /^비밀번호는/);
  assert.match(getAccountInputProblem({ ...GOOD, again: "kkumdol-2027" }, true), /서로 달라요/);
});

test("로그인할 때는 빈칸만 보고 규칙은 묻지 않는다", () => {
  assert.equal(getAccountInputProblem({ loginId: "ab", password: "1", again: "" }, false), "");
  assert.match(getAccountInputProblem({ loginId: " ", password: "1", again: "" }, false), /모두 적어/);
});

test("모르는 까닭에도 다음에 할 일을 알리고, 토큰에서 로그인한 방법을 읽는다", () => {
  assert.match(getAccountFailureText("new_reason"), /다시 눌러/);
  const token = ["{}", JSON.stringify({ provider: "password" }), "x"].map((part) => Buffer.from(part).toString("base64url")).join(".");
  assert.equal(getTokenProvider(token), "password");
  assert.equal(getTokenProvider("design-preview"), "");
});

test("아이디 칸의 글은 세 언어로 모두 옮겨져 있다", async () => {
  const code = readFileSync(new URL("../src/account-form.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const texts = (code.match(/"[^"\n]*[가-힣][^"\n]*"/g) || []).map((text) => text.slice(1, -1));
  assert.ok(texts.length > 10);
  const languages = ["eng", "jpn", "chs"];
  await Promise.all(languages.map(loadDictionary));
  assert.deepEqual(texts.filter((text) => languages.some((language) => translateText(text, language) === text)), []);
});
