// 카메라 게임 그림을 브라우저로 그려 투명한 WebP 로 저장합니다.
//
// 실행:  npm install --no-save playwright && npx playwright install chromium
//        node scripts/camera-game-art/build.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { PICTURES } from "./art.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const HOME = new URL("../../apps/user-web/public/assets/camera-games/", import.meta.url);

mkdirSync(HOME, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, [x, y, width, height, scale, paint]] of Object.entries(PICTURES)) {
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<body style="margin:0"><svg style="position:fixed;inset:0;width:${w}px;height:${h}px" viewBox="${x} ${y} ${width} ${height}">${paint()}</svg>`);
  const png = (await page.screenshot({ omitBackground: true })).toString("base64");
  const webp = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.9).split(",")[1];
  }, png);
  writeFileSync(new URL(`${name}.webp`, HOME), Buffer.from(webp, "base64"));
}
await browser.close();
