// 웹 앱 코드의 형을 검사합니다. 빌드 없이 쓰는 코드라 두 가지만 봅니다.
//   1. 맨 위에 // @ts-check를 적은 파일은 모든 형 오류를 막습니다.
//   2. 나머지 파일은 선언하지 않은 이름을 쓰는 것만 막습니다. 그 화면을 열 때에야 터지는 오류입니다.
//
// 실행:  npm install --no-save typescript && node tests/check-web-types.mjs
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const tsc = createRequire(import.meta.url).resolve(`${process.env.TYPESCRIPT || "typescript"}/lib/tsc.js`);
const project = fileURLToPath(new URL("../apps/user-web/jsconfig.json", import.meta.url));

/**
 * 입력: tsc에 더 넘길 옵션.
 * 출력: 오류 줄 목록.
 * 역할: 형 검사를 한 번 실행한다.
 * 호출 예시: check(["--checkJs"])
 */
function check(options = []) {
  const { stdout } = spawnSync(process.execPath, [tsc, "-p", project, "--pretty", "false", ...options], { encoding: "utf8" });
  return stdout.split("\n").filter((line) => /error TS\d+/.test(line));
}

// TS2304와 TS2552는 선언하지 않은 이름, TS2305는 없는 것을 import한 경우입니다.
const problems = [...new Set([...check(), ...check(["--checkJs"]).filter((line) => /error TS(2304|2552|2305)/.test(line))])];
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("형 검사를 통과했습니다.");
