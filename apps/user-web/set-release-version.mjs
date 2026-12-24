// 배포할 때 앱 파일의 버전을 한 번에 바꿉니다. 버전이 바뀌어야 이미 쓰던 사람도 새 파일을 받습니다.
//
// 실행:  node apps/user-web/set-release-version.mjs 20261224-polish-1
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const next = process.argv[2] || "";
if (!/^\d{8}-[a-z0-9-]+$/.test(next)) {
  console.error("버전은 20261224-polish-1처럼 날짜와 이름으로 적어 주세요.");
  process.exit(1);
}

const worker = fileURLToPath(new URL("./public/service-worker.js", import.meta.url));
const workerSource = readFileSync(worker, "utf8");
const current = workerSource.match(/const RELEASE_VERSION = "([^"]+)"/)[1];
if (current === next) {
  console.error(`이미 ${next} 버전입니다.`);
  process.exit(1);
}

// 버전을 적어 둔 파일입니다. 나머지 파일은 이 두 곳의 값을 받아 씁니다.
for (const file of [worker, fileURLToPath(new URL("./public/index.html", import.meta.url))]) {
  writeFileSync(file, readFileSync(file, "utf8").replaceAll(current, next));
}
console.log(`${current} -> ${next}`);
