// 얼굴 필터 그림을 브라우저로 그려 투명한 WebP 로 저장합니다. 휴대폰마다 SVG 효과가 다르게 보여 미리 그려 둡니다.
//
// 실행:  npm install --no-save playwright && npx playwright install chromium
//        node scripts/face-filter-art/build.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { PICTURES, SAMPLE_FACE } from "./art.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const WEB = new URL("../../apps/user-web/public/assets/", import.meta.url);
// 얼굴이 화면 너비의 절반일 때 저장본(1080px)에서도 또렷한 크기입니다.
const SCALE = 2.5;

const browser = await chromium.launch();
const page = await browser.newPage();
// 글꼴 조각의 주소를 파일 내용으로 바꿔, 서버를 띄우지 않고도 수건의 글자를 그립니다.
const fonts = readFileSync(new URL("../../src/jua.css", WEB), "utf8")
  .replace(/url\(["']?\/?(?:[^"')]*assets\/)?([^"')]+\.woff2)[^)]*\)/g, (_, path) => `url(data:font/woff2;base64,${readFileSync(new URL(path, WEB)).toString("base64")})`);
await page.setContent(`<style>${fonts}</style><p style="font-family:Jua">유성온천</p>`);
await page.evaluate(() => document.fonts.ready);
mkdirSync(new URL("face-filters/", WEB), { recursive: true });

/**
 * 입력: 파일 이름, 그릴 범위 [왼쪽, 위, 너비, 높이], SVG 내용, 확대 배율.
 * 출력: 없음.
 * 역할: SVG 를 투명한 WebP 로 저장한다.
 * 호출 예시: await save("heart", [-46, -42, 92, 84], "<path …/>", 2.5)
 */
async function save(name, [x, y, width, height], art, scale) {
  const size = `width:${width * scale}px;height:${height * scale}px`;
  await page.setViewportSize({ width: Math.ceil(width * scale), height: Math.ceil(height * scale) });
  await page.evaluate((svg) => { document.body.innerHTML = svg; }, `<svg style="position:fixed;inset:0;${size}" viewBox="${x} ${y} ${width} ${height}">${art}</svg>`);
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
  writeFileSync(new URL(`face-filters/${name}.webp`, WEB), Buffer.from(webp, "base64"));
}

for (const [name, [x, y, width, height, paint]] of Object.entries(PICTURES)) await save(name, [x, y, width, height], paint(), SCALE);

const sizes = Object.entries(PICTURES).map(([name, box]) => `  "${name}": [${box.slice(0, 4).join(", ")}],`).join("\n");
writeFileSync(new URL("../../src/photo-studio/face-filter-sizes.js", WEB), `// scripts/face-filter-art/build.mjs 가 만듭니다. 손으로 고치지 않습니다.
// 얼굴 필터 그림이 차지하는 범위 [왼쪽, 위, 너비, 높이]입니다. 얼굴 너비를 200으로 봅니다.
/** @type {Record<string, number[]>} */
export const FACE_ART = {
${sizes}
};
`);

// 고르기 단추에 쓰는 작은 그림입니다. 앱과 같은 자리에 붙인 모습을 그립니다.
const { FACE_FILTERS } = await import("../../apps/user-web/src/photo-studio/face-filters.js");
const SPOTS = { center: [0, 0], leftCheek: [-52, 38], rightCheek: [52, 38], mouth: [0, 66] };
for (const { id, parts } of FACE_FILTERS) {
  const worn = parts.filter(({ isOpen }) => !isOpen).map(({ art, spot, x = 0, y = 0, scale = 1, angle = 0, flip }) =>
    `<g transform="translate(${SPOTS[spot][0] + x} ${SPOTS[spot][1] + y}) rotate(${angle}) scale(${flip ? -scale : scale} ${scale})">${PICTURES[art][4]()}</g>`).join("");
  await save(`sample-${id}`, id === "none" ? [-190, -230, 400, 400] : [-280, -400, 560, 560], `<rect x="-400" y="-500" width="900" height="900" fill="#dff0fb"/>${SAMPLE_FACE}${worn}`, id === "none" ? 0.4 : 160 / 560);
}
await browser.close();
