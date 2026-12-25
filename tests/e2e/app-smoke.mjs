// 앱 전체를 실제 브라우저에서 띄워 보는 확인입니다. 단위 테스트로는 잡을 수 없는, 켜지지 않거나 단추가 먹통인 문제를 찾습니다.
// 화면 파일은 배포와 같은 gateway.py가 내보내고, API 응답은 dev-server.mjs의 목업을 씁니다.
//
// 실행:  npm install --no-save playwright && npx playwright install chromium
//        node tests/e2e/app-smoke.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// PLAYWRIGHT에 설치된 폴더를 적으면 그것을 씁니다. 적지 않으면 npm으로 설치한 것을 찾습니다.
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const API_PORT = 4183;
const WEB_PORT = 4184;
const WEB = `http://127.0.0.1:${WEB_PORT}`;

const servers = [
  spawn(process.execPath, ["apps/user-web/dev-server.mjs"], { cwd: ROOT, env: { ...process.env, PORT: String(API_PORT) }, stdio: ["ignore", "ignore", "inherit"] }),
  spawn(process.env.PYTHON || "python3", ["services/web-gateway/gateway.py"], {
    cwd: ROOT,
    env: {
      ...process.env,
      QUESTBOOK_WEB_PORT: String(WEB_PORT),
      QUESTBOOK_APP_API_BASE_URL: `http://127.0.0.1:${API_PORT}`,
    },
    stdio: "ignore",
  }),
];

/**
 * 입력: 다시 시도할 함수, 기다릴 최대 시간(ms).
 * 출력: 함수의 결과 Promise.
 * 역할: 서버가 켜질 때까지 짧게 되풀이한다.
 * 호출 예시: await retry(() => fetch(WEB), 10000)
 */
async function retry(run, limitMs) {
  const endsAt = Date.now() + limitMs;
  for (;;) {
    try {
      return await run();
    } catch (error) {
      if (Date.now() > endsAt) throw error;
      await new Promise((resolve) => { setTimeout(resolve, 200); });
    }
  }
}

let browser;
try {
  await retry(() => fetch(WEB), 10_000);
  await retry(() => fetch(`http://127.0.0.1:${API_PORT}/api/recommendations`), 10_000);
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "ko-KR", reducedMotion: "reduce", hasTouch: true });
  page.setDefaultTimeout(8_000);
  const problems = [];
  page.on("pageerror", (error) => problems.push(`화면 오류: ${error.message}`));
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (response.url().startsWith(WEB) && response.status() === 404) problems.push(`없는 파일: ${pathname}`);
  });

  const dialogOpen = page.locator(".quest-sheet:not([hidden])");
  /**
   * 입력: 없음.
   * 출력: 없음.
   * 역할: 떠 있는 첫 방문 안내를 끝까지 넘긴다.
   * 호출 예시: await closeTips()
   */
  const closeTips = async () => {
    const next = page.locator("#view-tutorial-layer:not([hidden]) .tutorial-callout__confirm");
    while (await next.isVisible()) await next.click();
  };

  /**
   * 입력: 화면 ID.
   * 출력: 없음.
   * 역할: 아래 메뉴로 화면을 옮기고, 첫 방문 안내가 뜨면 닫는다.
   * 호출 예시: await openView("quests")
   */
  const openView = async (viewId) => {
    const tab = page.locator(`.index-tabs [data-view-target="${viewId}"]`);
    // 화면을 옮기면 메뉴가 접히는 중일 수 있어, 접힌 것을 본 뒤에 다시 폅니다.
    await page.waitForTimeout(400);
    if (!await tab.isVisible()) await page.locator("#tabs-handle").click();
    await tab.click();
    await page.locator(`[data-view-panel="${viewId}"]`).waitFor({ state: "visible" });
    // 안내는 화면을 옮긴 다음 프레임에 뜨므로, 그 프레임이 지난 뒤에 떴는지 봅니다.
    await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
    await closeTips();
  };

  // 1. 처음 온 사람이 동의하고 이름을 정한다. 도중에 새로 고쳐도 이어진다.
  await page.goto(WEB);
  await page.locator("#start-screen-hint:not([hidden])").waitFor();
  await page.locator("#start-screen").click();
  await page.locator("#intro-skip").click();
  // 아이디 칸이 먼저 나오고, 로그인에는 동의를 묻지 않는다. 틀리면 그 자리에서 알린다.
  await page.locator("#login-id").fill("daejeon01");
  await page.locator("#login-password").fill("wrong-password");
  assert.equal(await page.locator("#consent-list").isVisible(), false, "로그인 화면에 동의 칸이 보입니다.");
  await page.locator("#login-submit").click();
  await page.locator(".account-form__message", { hasText: "맞지 않아요" }).waitFor();
  await page.locator("#open-guest").click();
  await page.locator("#consent-all").check({ force: true });
  await page.locator("#demo-login-button").click();
  await page.locator("#nickname-confirm").waitFor({ state: "visible" });
  await page.reload();

  // 2. 새로 고치면 다음 순서인 취향 고르기가 열리고, 나중으로 미룰 수 있다.
  await page.locator(".taste-survey:not([hidden]) button", { hasText: /나중에|건너뛰기/ }).first().click();
  await page.locator('[data-view-panel="home"]').waitFor({ state: "visible" });
  await page.locator(".tutorial-callout").waitFor();
  await closeTips();

  // 3. 퀘스트 상세를 열고 뒤로 가기로 닫는다.
  await openView("quests");
  await page.locator("#recommendation-list .quest-card button").first().click();
  await dialogOpen.waitFor();
  assert.ok((await page.locator("#quest-sheet-title").textContent()).trim(), "상세에 이름이 없습니다.");
  await page.goBack();
  await dialogOpen.waitFor({ state: "detached" }).catch(() => dialogOpen.waitFor({ state: "hidden" }));
  assert.equal(await page.locator("#recommendation-list .quest-card").count() > 0, true, "뒤로 온 목록이 비었습니다.");

  // 진행 중인 퀘스트는 목록에서 바로 포기할 수 있고, 한 번 되묻는다. 목업에는 이미 시작한 퀘스트가 있다.
  const segments = page.locator("#quest-segments .segment");
  await segments.nth(1).click();
  const activeCards = page.locator("#adventure-list .quest-card");
  const activeCount = await activeCards.count();
  assert.ok(activeCount > 0, "진행 중인 퀘스트가 없습니다.");
  const card = activeCards.first();
  await card.getByRole("button", { name: "퀘스트 포기하기" }).click();
  await card.getByRole("button", { name: "계속하기" }).click();
  await card.getByRole("button", { name: "퀘스트 포기하기" }).click();
  await card.getByRole("button", { name: "포기하기", exact: true }).click();
  await page.waitForFunction((count) => document.querySelectorAll("#adventure-list .quest-card").length === count, activeCount - 1);
  await segments.first().click();

  // 4. 코스를 받아 오늘 일정에 넣는다.
  await openView("today");
  await page.locator("#today-course-button").click();
  await dialogOpen.locator("button", { hasText: /일정에 넣기|일정에 담기/ }).first().click();
  await page.locator("#today-list .today-row, #today-list li, #today-list > *").first().waitFor();

  // 되돌리기 알림은 잠깐만 보이고, 손가락으로 줄을 뺀 뒤에도 저절로 사라진다. X나 글을 누르면 바로 닫힌다.
  const toast = page.locator("#system-status");
  await toast.getByRole("button", { name: "되돌리기" }).waitFor();
  await toast.getByRole("button", { name: "닫기" }).click();
  await toast.waitFor({ state: "hidden", timeout: 1_000 });
  const removeFirst = async () => {
    const remove = page.locator("#today-list .today-row__remove").first();
    if (!await remove.isVisible()) await page.locator("#today-edit").click();
    await remove.tap();
    await toast.waitFor({ state: "visible" });
  };
  await removeFirst();
  await toast.waitFor({ state: "hidden", timeout: 7_000 });
  const rowCount = await page.locator("#today-list .today-row__remove").count();
  await removeFirst();
  await toast.getByRole("button", { name: "되돌리기" }).tap();
  await toast.waitFor({ state: "hidden", timeout: 1_000 });
  assert.equal(await page.locator("#today-list .today-row__remove").count(), rowCount, "되돌리기를 눌러도 뺀 곳이 돌아오지 않습니다.");

  // 5. 나머지 화면도 열린다.
  for (const viewId of ["games", "collection", "home"]) await openView(viewId);

  // 6. 도움에서 이용 방법을 열고, 거기서 바로 퀘스트를 고르러 간다.
  const moreTools = page.locator(".map-tool--more");
  if (await moreTools.isVisible()) await moreTools.click();
  await page.locator("#home-help-button").click();
  await page.locator(".travel-help button", { hasText: "앱 이용 방법" }).click();
  await page.locator(".how-to__actions .px-button--primary").click();
  await page.locator('[data-view-panel="quests"]').waitFor({ state: "visible" });
  assert.equal(await page.locator("#travel-help-sheet").isVisible(), false, "이용 방법이 닫히지 않았습니다.");

  assert.deepEqual(problems, []);
  console.log("앱 확인을 마쳤습니다.");
} finally {
  await browser?.close();
  servers.forEach((server) => server.kill());
}
