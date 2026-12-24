// 화면이 실제로 부르는 파일이 서비스워커의 미리 담는 목록에 빠지지 않았는지 확인합니다.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import vm from "node:vm";

// src/boot.js가 차례로 시작하는 파일입니다. 주소에 ?v=가 붙습니다.
const STARTERS = ["pixel-world", "companion", "folding", "app"];
const PUBLIC = resolve(dirname(fileURLToPath(import.meta.url)), "../public");

/**
 * 입력: 없음.
 * 출력: 서비스워커가 미리 담는 파일의 절대 경로 집합과 릴리스 버전.
 * 역할: service-worker.js를 가짜 환경에서 읽어 목록만 꺼낸다.
 * 호출 예시: readOfflineList().files.has("/…/src/app.js")
 */
function readOfflineList() {
  const source = readFileSync(resolve(PUBLIC, "service-worker.js"), "utf8");
  const context = vm.createContext({ self: { addEventListener() {}, location: { origin: "" } }, URL });
  const { assets, version } = vm.runInContext(`${source}\n;({ assets: STATIC_ASSETS, version: RELEASE_VERSION })`, context);
  return { files: new Set(Array.from(assets, (path) => resolve(PUBLIC, path.split("?")[0]))), version };
}

/**
 * 입력: 시작 파일의 절대 경로, 모으는 중인 집합, 필요할 때 받는 import()도 따라갈지 여부.
 * 출력: 그 파일과, 거기서 이어지는 모든 import 파일의 절대 경로 집합.
 * 역할: 처음부터 받는 import와 필요할 때 받는 import()를 함께 따라간다.
 * 호출 예시: collectImports("/…/src/app.js")
 */
function collectImports(entry, found = new Set(), withLazy = true) {
  if (found.has(entry)) return found;
  found.add(entry);
  const source = readFileSync(entry, "utf8");
  const pattern = withLazy
    ? /(?:^import\s[^;]*?|\bfrom\s+|\bimport\()["'](\.[^"'?]+)(?:\?[^"']*)?["']/gm
    : /(?:^import\s[^;(]*?|^export\s[^;(]*?\bfrom\s+)["'](\.[^"'?]+)(?:\?[^"']*)?["']/gm;
  for (const [, path] of source.matchAll(pattern)) {
    collectImports(resolve(dirname(entry), path), found, withLazy);
  }
  return found;
}

test("앱이 부르는 코드와 스타일은 모두 오프라인 목록에 있다", () => {
  const { files, version } = readOfflineList();
  const html = readFileSync(resolve(PUBLIC, "index.html"), "utf8");
  const styles = Array.from(html.matchAll(/href="(\.\.\/src\/[^"?]+)/g), ([, path]) => resolve(PUBLIC, path));
  // 미리보기에서만 부르는 예시 정보는 실제 서비스가 쓰지 않으므로 담지 않습니다.
  const scripts = STARTERS.flatMap((name) => [...collectImports(resolve(PUBLIC, `../src/${name}.js`))])
    .filter((path) => !path.endsWith("/example-data.js"));

  assert.ok(scripts.length > 60, "import를 따라가지 못했습니다.");
  assert.deepEqual([...styles, ...scripts].filter((path) => !files.has(path)), []);
  assert.deepEqual([...files].filter((path) => !existsSync(path)), []);
  assert.ok(html.includes(`<script type="module" src="../src/boot.js?v=${version}"></script>`), "index.html과 서비스워커의 버전이 다릅니다.");
  // 하나라도 옛 버전이 남으면 그 파일만 예전 화면으로 보입니다. 바꿀 때는 set-release-version.mjs를 씁니다.
  assert.deepEqual(Array.from(html.matchAll(/\/src\/[^"?]+\?v=([^"]+)/g), ([, found]) => found).filter((found) => found !== version), []);
  assert.ok(STARTERS.every((name) => readFileSync(resolve(PUBLIC, "../src/boot.js"), "utf8").includes(`"${name}"`)));
});

test("처음에 필요한 코드는 index.html이 모두 미리 부르고, 나중에 쓰는 코드는 부르지 않는다", () => {
  const { version } = readOfflineList();
  const html = readFileSync(resolve(PUBLIC, "index.html"), "utf8");
  const listed = Array.from(html.matchAll(/rel="modulepreload" href="([^"]+)"/g), ([, path]) => path);
  const needed = new Set(STARTERS.flatMap((name) => [...collectImports(resolve(PUBLIC, `../src/${name}.js`), new Set(), false)]));

  assert.deepEqual(listed.map((path) => resolve(PUBLIC, path.split("?")[0])).sort(), [...needed].sort());
  // 주소가 다르면 같은 파일을 두 번 받습니다.
  STARTERS.forEach((name) => assert.ok(listed.includes(`../src/${name}.js?v=${version}`), name));
  assert.ok(!listed.some((path) => /minigames\/index|photo-studio\/studio|i18n\/(en|ja|zh)\./.test(path)), "나중에 받을 파일이 섞였습니다.");
});
