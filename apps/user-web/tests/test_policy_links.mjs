// 약관과 라이선스 링크가 규칙에 맞는지, 저장소에 있는 문서의 링크가 실제 파일을 가리키는지 확인합니다.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const PUBLIC = new URL("../public/", import.meta.url);
const HTML = readFileSync(new URL("index.html", PUBLIC), "utf8");

test("정책 문서는 모두 /policy/ 아래 새 창으로 연다", () => {
  const links = HTML.match(/<a[^>]+href="\/policy\/[^>]+>/g) || [];
  assert.equal(links.length, 7);
  links.forEach((link) => assert.match(link, /target="_blank" rel="noopener"/));
  links.forEach((link) => {
    const [, path] = link.match(/href="\/(policy\/[^"]+)"/);
    assert.ok(existsSync(new URL(path, PUBLIC)), path);
  });
});

test("오픈소스 라이선스 문서와 그 안의 글꼴, 얼굴 필터 라이선스가 있다", () => {
  const page = readFileSync(new URL("policy/oss.html", PUBLIC), "utf8");
  const files = Array.from(page.matchAll(/href="\/(assets\/[^"]+)"/g), ([, path]) => path);
  assert.equal(files.length, 4);
  files.forEach((path) => assert.ok(existsSync(new URL(path, PUBLIC)), path));
});
