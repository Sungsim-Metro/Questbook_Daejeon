// 카메라 게임 그림의 원본입니다. 얼굴 필터와 같은 붓(face-filter-art/art.mjs)으로 그려 한 화면에서 어울리게 합니다.
// build.mjs 가 브라우저로 그려 apps/user-web/public/assets/camera-games/ 에 넣습니다.
import { antenna, BLUE_STAR, blur, bun, cheek, ear, eye, PEACH, shine, soft, star, steam } from "../face-filter-art/art.mjs";

/** 한 조각을 폭신하게 칠합니다. skin 은 { light, shade }, look 은 soft 의 깊이와 털입니다. */
function puff(skin, look, shapes) {
  const s = soft(skin, { grain: 0, ...look });
  return `<defs>${s.def}</defs><g ${s.use}>${shapes}</g>`;
}
const shadow = (cx, cy, rx, ry, amount = 5) => { const b = blur(amount); return `<defs>${b.def}</defs><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#2c1520" opacity=".28" ${b.use}/>`; };
const gloss = (cx, cy, rx, ry, angle, opacity = 0.75) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${angle} ${cx} ${cy})" fill="#fff" opacity="${opacity}"/>`;

// ── 떨어지는 빵과 고추 ──
const CRUST = { light: "#ffeab4", shade: "#a5521c" };
const ROUND = "M-42 6C-42-24-24-34 0-34C24-34 42-24 42 6C42 26 26 32 0 32C-26 32-42 26-42 6Z";

/** 팥빵: 매끈하게 구운 둥근 빵 가운데에 깨를 뿌렸습니다. */
const redbean = () => `${puff(CRUST, { depth: 17 }, `<path d="${ROUND}" fill="#d98a3f"/>`)}
  ${puff({ light: "#ffcf8c", shade: "#8a3f16" }, { depth: 6 }, '<ellipse cy="-8" rx="14" ry="9" fill="#c06f2c"/>')}
  ${[[-6, -10], [0, -5], [6, -11], [1, -13], [-9, -5], [8, -5]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="2.4" ry="1.5" transform="rotate(${i * 47} ${x} ${y})" fill="#fff3d6"/>`).join("")}${gloss(-22, -18, 9, 4, -32)}`;

/** 부추빵: 갈라 놓은 자리로 부추와 달걀이 보입니다. */
const chive = () => {
  const bits = [[-24, 6, 20], [-17, 1, -30], [-10, 7, 60], [-3, 1, 10], [4, 7, -40], [11, 1, 35], [18, 6, -10], [25, 2, 50], [-13, 11, 0], [8, 12, 15], [0, 12, -25]];
  return `${puff(CRUST, { depth: 16 }, `<path d="${ROUND}" fill="#eeb25e"/>`)}
  <path d="M-34 4C-20-10 20-10 34 4C22 20-22 20-34 4Z" fill="#7d3f17"/>
  ${puff({ light: "#d8ff9e", shade: "#1f6b2e" }, { depth: 4 }, bits.map(([x, y, a]) => `<rect x="${x - 6}" y="${y - 2.8}" width="12" height="5.6" rx="2.8" transform="rotate(${a} ${x} ${y})" fill="#58b349"/>`).join(""))}
  ${puff({ light: "#fffbe0", shade: "#e09a1a" }, { depth: 4 }, [[-19, 7], [-6, 3], [7, 8], [20, 3]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.2" fill="#ffd95c"/>`).join(""))}${gloss(-20, -21, 10, 4, -26)}`;
};

/** 고로케: 빵가루를 입혀 튀긴 길쭉한 빵입니다. */
const croquette = () => {
  const crumbs = Array.from({ length: 74 }, (_, i) => {
    const angle = i * 2.4;
    const far = Math.sqrt((i + 0.5) / 74) * 0.93;
    return `<path d="M-3-1L2-2.6L3.4 1.4L-1 2.6Z" transform="translate(${(Math.cos(angle) * far * 42).toFixed(1)} ${(Math.sin(angle) * far * 25).toFixed(1)}) rotate(${(i * 67) % 360})" fill="${["#ffd07a", "#c9731f", "#f0a43c"][i % 3]}"/>`;
  }).join("");
  return `<g transform="rotate(-18)">${puff({ light: "#ffe3a0", shade: "#8f3f0e" }, { depth: 14, fuzz: 4 }, `<rect x="-44" y="-26" width="88" height="52" rx="26" fill="#df8e33"/>${crumbs}`)}${gloss(-20, -16, 10, 3, -6, 0.55)}</g>`;
};

const berry = (x, y, s, angle = 0) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${s})">${puff({ light: "#ffc2c2", shade: "#a3102c" }, { depth: 9 }, '<path d="M0 17C-15 8-17-7-10-12C-4-15 4-15 10-12C17-7 15 8 0 17Z" fill="#f43b52"/>')}
  ${[[-6, -4], [0, -6], [6, -4], [-3, 3], [4, 3], [0, 9]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="1.1" ry="1.7" fill="#ffe9a8"/>`).join("")}<path d="M-9-13Q-4-18 0-13Q4-18 9-13Q4-8 0-11Q-4-8-9-13Z" fill="#58b349"/></g>`;
/** 딸기시루: 초콜릿 시트 사이마다 크림과 딸기가 들어간 케이크입니다. */
const strawberry = () => `${puff({ light: "#c98b62", shade: "#2d1008" }, { depth: 9 }, '<rect x="-36" y="-8" width="72" height="46" rx="9" fill="#6e3a22"/>')}
  ${puff({ light: "#ffffff", shade: "#e3a6b4" }, { depth: 5 }, '<rect x="-38" y="-2" width="76" height="9" rx="4.5" fill="#fff4f0"/><rect x="-38" y="17" width="76" height="9" rx="4.5" fill="#fff4f0"/>')}
  ${[-26, -9, 9, 26].map((x) => `<circle cx="${x}" cy="2.5" r="4.6" fill="#ff5a6e"/><circle cx="${x + 5}" cy="21.5" r="4.6" fill="#ff5a6e"/>`).join("")}
  ${puff({ light: "#ffffff", shade: "#dfa0b2" }, { depth: 9 }, '<path d="M-40-8C-40-22 40-22 40-8C40 0 32 2 28-4C24 4 14 4 10-3C5 5-6 5-10-3C-14 4-24 4-28-4C-32 2-40 0-40-8Z" fill="#fffaf6"/>')}${berry(-20, -24, 0.95, -12)}${berry(20, -24, 0.95, 12)}${berry(0, -28, 1.1)}`;

/** 고추: 피해야 하는 것이라 혼자만 화난 얼굴이 있습니다. */
const pepper = () => `<g transform="rotate(24)">${puff({ light: "#ffc0b0", shade: "#8f0c22" }, { depth: 13 }, '<path d="M-19-22C-24 6-16 32 8 45C11 46 12 43 10 40C6 30 20 8 19-20C18-34-17-34-19-22Z" fill="#f0303f"/>')}
  ${puff({ light: "#c9ff9c", shade: "#1c5f2c" }, { depth: 6 }, '<path d="M-20-22C-18-34-8-36-3-36C-4-42 0-47 6-47C9-47 9-43 6-42C3-41 3-39 4-36C12-35 19-32 20-21C14-26 10-20 6-24C2-18-4-18-7-24C-11-19-16-20-20-22Z" fill="#4fae47"/>')}
  <g transform="rotate(-24) translate(4 -2)"><ellipse cx="-8" cy="0" rx="3.6" ry="5" fill="#2c1020"/><ellipse cx="8" cy="0" rx="3.6" ry="5" fill="#2c1020"/><circle cx="-9" cy="-2" r="1.4" fill="#fff"/><circle cx="7" cy="-2" r="1.4" fill="#fff"/>
  <path d="M-14-9L-4-5M14-9L4-5M-5 11Q0 6 5 11" fill="none" stroke="#5a0c1c" stroke-width="3" stroke-linecap="round"/></g>${gloss(-11, -8, 3, 9, 6, 0.7)}</g>`;

const weave = Array.from({ length: 3 }, (_, row) => Array.from({ length: 11 }, (_, i) => `<rect x="${-55 + i * 10 + (row % 2) * 5}" y="${-6 + row * 12}" width="8.6" height="10.5" rx="3.6" fill="${(i + row) % 2 ? "#e0a557" : "#c8873c"}"/>`).join("")).join("");
/** 빵 바구니의 앞면입니다. 빵은 게임에서 뒤에 쌓습니다. */
const basket = () => `${shadow(0, 34, 54, 6)}${puff({ light: "#ffe2a8", shade: "#7a3f14" }, { depth: 9 }, `<path d="M-60-10H60L52 26C51 32 46 34 40 34H-40C-46 34-51 32-52 26Z" fill="#a8662c"/>`)}
  <clipPath id="weave"><path d="M-57-8H57L50 26C49 30 46 31 40 31H-40C-46 31-49 30-50 26Z"/></clipPath><g clip-path="url(#weave)">${puff({ light: "#ffe7b8", shade: "#8a4a18" }, { depth: 3 }, weave)}</g>
  ${puff({ light: "#fff0c8", shade: "#95561f" }, { depth: 6 }, '<rect x="-64" y="-18" width="128" height="14" rx="7" fill="#edbd72"/>')}`;

// ── 동작을 보여 주는 꿈돌이 ──
const LIP = 'stroke="#7a3b3b" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"';
const MOODS = {
  calm: `${eye(-25, 4, 0.82)}${eye(25, 4, 0.82)}<path d="M-10 28Q0 41 10 28Z" fill="#c4474f" ${LIP}/>`,
  happy: `<path d="M-37 8Q-26-10-15 8M15 8Q26-10 37 8" fill="none" stroke="#2c2030" stroke-width="6.5" stroke-linecap="round"/><path d="M-16 25Q0 54 16 25Z" fill="#c4474f" ${LIP}/><ellipse cy="37" rx="7" ry="4" fill="#ff9aa8"/>`,
  sad: `${eye(-25, 6, 0.78)}${eye(25, 6, 0.78)}<path d="M-38-18L-18-24M38-18L18-24M-10 36Q0 26 10 36" fill="none" ${LIP}/>`,
  open: `${eye(-27, -4, 0.8)}${eye(27, -4, 0.8)}<ellipse cy="35" rx="20" ry="21" fill="#8f2436" ${LIP}/><path d="M-13 47Q0 34 13 47Q0 58-13 47Z" fill="#ff8f9f"/><path d="M-12 20Q0 14 12 20L10 24H-10Z" fill="#fff"/>`,
};
const head = (mood) => `<g transform="translate(0 -64) scale(.86)">${antenna(...BLUE_STAR)}</g>${ear(-84, -6, -52, PEACH, 0.68)}${ear(84, -6, 52, PEACH, 0.68)}
  ${puff(PEACH, { depth: 27, fuzz: 3, grain: 0.16 }, `<path d="M0-72C58-72 92-38 92 2C92 46 55 68 0 68C-55 68-92 46-92 2C-92-38-58-72 0-72Z" fill="${PEACH.base}"/>`)}
  ${shine(-42, -48, 21, 9, -25)}${cheek(-56, 28, 1.05, PEACH.inner)}${cheek(56, 28, 1.05, PEACH.inner)}${MOODS[mood]}`;

// ── 대전 명소 ──
const lawn = `${shadow(0, 86, 104, 9, 6)}${puff({ light: "#e3ffb8", shade: "#3f9460" }, { depth: 11, fuzz: 4, grain: 0.12 }, '<ellipse cy="78" rx="112" ry="15" fill="#8fd98a"/>')}`;
const bush = (x, y, r) => puff({ light: "#d6ffb0", shade: "#2f8050" }, { depth: r * 0.6, fuzz: 4, grain: 0.12 }, `<circle cx="${x - r * 0.6}" cy="${y}" r="${r * 0.7}" fill="#69c274"/><circle cx="${x + r * 0.6}" cy="${y}" r="${r * 0.7}" fill="#69c274"/><circle cx="${x}" cy="${y - r * 0.45}" r="${r * 0.85}" fill="#69c274"/>`);
const WALL = { light: "#ffffff", shade: "#8f93c9" };
const RED = { light: "#ffd3d3", shade: "#a81f3d" };
const BLUE = { light: "#d6ecff", shade: "#1e4fae" };
const WATER = { light: "#ffffff", shade: "#2f86c4" };

/** 한빛탑: 아래로 넓어지는 흰 몸통, 원반 전망대, 뾰족한 첨탑입니다. */
const hanbit = () => `${lawn}${bush(-74, 66, 15)}${bush(76, 66, 17)}
  ${puff(WALL, { depth: 13 }, '<path d="M-37 78C-17 48-13 10-11-24H11C13 10 17 48 37 78Z" fill="#eceefb"/>')}
  ${[-6, 10, 26].map((y) => `<rect x="-3.5" y="${y}" width="7" height="9" rx="3" fill="#6db7f2"/>`).join("")}<path d="M-11 78V62C-11 48 11 48 11 62V78Z" fill="#6a62b8"/><path d="M-7 78V63C-7 54 7 54 7 63V78Z" fill="#ffe08a"/>
  ${puff(WALL, { depth: 9 }, '<path d="M-52-34C-46-18-22-14 0-14C22-14 46-18 52-34C46-46 24-50 0-50C-24-50-46-46-52-34Z" fill="#f4f5ff"/>')}
  <path d="M-47-33C-34-26 34-26 47-33L44-27C30-20-30-20-44-27Z" fill="#4e9be0"/>${[-33, -20, -7, 7, 20, 33].map((x) => `<circle cx="${x}" cy="${-25.5 - Math.abs(x) * 0.06}" r="2.6" fill="#ffe89a"/>`).join("")}
  ${puff({ light: "#ffe0c0", shade: "#d0502a" }, { depth: 7 }, '<path d="M-34-45C-28-59-14-62 0-62C14-62 28-59 34-45C16-50-16-50-34-45Z" fill="#ff9a62"/>')}
  ${puff(RED, { depth: 3 }, '<path d="M-5-60L-1.6-94H1.6L5-60Z" fill="#f0506e"/>')}<circle cy="-94" r="3.6" fill="#ffe08a"/>
  ${[-52, 52].map((x) => `<path d="M${x} 78C${x - 3} 62 ${x - 14} 60 ${x - 15} 74M${x} 78V54M${x} 78C${x + 3} 62 ${x + 14} 60 ${x + 15} 74" fill="none" stroke="#c9f1ff" stroke-width="4" stroke-linecap="round"/>`).join("")}`;

/** 빵집 골목: 지붕에 큰 빵을 얹고 줄무늬 차양을 친 가게입니다. */
const bakery = () => `${lawn}${puff({ light: "#fffdf2", shade: "#c98a5c" }, { depth: 13 }, '<rect x="-72" y="-30" width="144" height="110" rx="12" fill="#ffe6bf"/>')}
  <rect x="-60" y="10" width="72" height="46" rx="8" fill="#8a5130"/><rect x="-55" y="15" width="62" height="36" rx="5" fill="#fff0b8"/>
  ${[[-41, 41], [-23, 41], [-5, 41], [-32, 28], [-14, 28]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.24)">${bun(38, 30, { hasFace: false })}</g>`).join("")}
  ${puff({ light: "#ffc9a0", shade: "#6a2c14" }, { depth: 6 }, '<path d="M24 80V22C24 6 60 6 60 22V80Z" fill="#c4693c"/>')}<path d="M31 46V24C31 13 53 13 53 24V46Z" fill="#cdeeff"/><circle cx="52" cy="57" r="3" fill="#ffe08a"/>
  ${puff({ light: "#ffffff", shade: "#c94e74" }, { depth: 8 }, Array.from({ length: 8 }, (_, i) => `<path d="M${-80 + i * 20}-22H${-60 + i * 20}V-2A10 10 0 0 1 ${-80 + i * 20}-2Z" fill="${i % 2 ? "#fff7f4" : "#ff86a4"}"/>`).join(""))}
  ${puff({ light: "#ffd9b0", shade: "#96502c" }, { depth: 6 }, '<rect x="-80" y="-34" width="160" height="15" rx="7.5" fill="#d98a55"/>')}<g transform="translate(0 -60) scale(.42)">${bun(96, 68)}</g>${bush(-92, 70, 12)}${bush(92, 70, 12)}`;

/** 대전시민천문대: 열린 돔 사이로 망원경이 별을 봅니다. */
const starDome = () => `${lawn}${puff({ light: "#ffffff", shade: "#8f86c4" }, { depth: 11 }, '<rect x="-66" y="16" width="132" height="64" rx="9" fill="#efeafb"/>')}
  ${[-48, -26, 14, 36].map((x) => `<rect x="${x}" y="36" width="13" height="18" rx="5" fill="#ffe08a"/>`).join("")}<path d="M-11 80V54C-11 42 9 42 9 54V80Z" fill="#6a62b8"/>
  ${puff({ light: "#ffffff", shade: "#6f7cc0" }, { depth: 17 }, '<path d="M-56 14C-56-34-32-56 0-56C32-56 56-34 56 14Z" fill="#dfe5fb"/>')}
  <path d="M2-55C22-52 36-34 40 12H12C12-20 8-42 2-55Z" fill="#3c3576"/>
  ${puff({ light: "#fff3c4", shade: "#c67f14" }, { depth: 6 }, '<path d="M14-2L50-46L64-35L30 10Z" fill="#ffc94a"/><path d="M46-49L53-57L74-40L67-32Z" fill="#ffe08a"/>')}
  ${puff(WALL, { depth: 5 }, '<rect x="-68" y="8" width="136" height="12" rx="6" fill="#b9b2ea"/>')}<g transform="translate(92 -66) rotate(12)">${star(16, "#ffd447", "#fffbe0", "#ee9a1a")}</g><g transform="translate(-80 -48) rotate(-14)">${star(12, ...BLUE_STAR)}</g><g transform="translate(-50 -78)">${star(8, "#ffd447", "#fffbe0", "#ee9a1a")}</g>${bush(-88, 68, 14)}${bush(88, 69, 13)}`;

/** 유성온천: 기와지붕 아래에서 김이 나는 족욕탕입니다. */
const spaPark = () => `${lawn}${[-62, 62].map((x) => puff({ light: "#ffc79a", shade: "#7a3320" }, { depth: 5 }, `<rect x="${x - 6}" y="-22" width="12" height="82" rx="5" fill="#c06a45"/>`)).join("")}
  ${puff({ light: "#ffffff", shade: "#8f8298" }, { depth: 12 }, '<path d="M-92 56C-92 34 92 34 92 56C92 82 56 88 0 88C-56 88-92 82-92 56Z" fill="#e2d9e4"/>')}
  ${puff(WATER, { depth: 7 }, '<ellipse cy="55" rx="77" ry="14" fill="#7fd6ee"/>')}<path d="M-46 54Q-36 49-26 54M10 59Q20 54 30 59" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".9"/>
  <g transform="translate(0 16) scale(.72)">${steam()}</g>
  ${puff({ light: "#c3cdfa", shade: "#2a2c66" }, { depth: 12 }, '<path d="M-102-22C-78-30-58-48-44-66H44C58-48 78-30 102-22C104-14 98-10 90-10H-90C-98-10-104-14-102-22Z" fill="#6672c0"/>')}
  ${[-56, -34, -12, 12, 34, 56].map((x) => `<path d="M${x * 0.62}-62Q${x * 0.8}-36 ${x * 1.32}-15" fill="none" stroke="#48519c" stroke-width="3" stroke-linecap="round" opacity=".7"/>`).join("")}
  ${puff({ light: "#e3e8ff", shade: "#3a3f86" }, { depth: 5 }, '<rect x="-52" y="-74" width="104" height="13" rx="6.5" fill="#7f8ad6"/>')}
  ${puff({ light: "#fff", shade: "#d0567c" }, { depth: 5 }, '<rect x="-20" y="-8" width="40" height="24" rx="8" fill="#ff8fae"/>')}<path d="M-8 9C-13 3-3 2-8-4M0 9C-5 3 5 2 0-4M8 9C3 3 13 2 8-4" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>`;

const arch = (from, to, color, skin) => {
  const cables = Array.from({ length: 11 }, (_, i) => { const t = (i + 1) / 12; const x = from + (to - from) * t; return `<path d="M${x.toFixed(1)} ${(40 - 4 * 112 * t * (1 - t)).toFixed(1)}V42" stroke="${color}" stroke-width="2" opacity=".5"/>`; }).join("");
  return cables + puff(skin, { depth: 7 }, `<path d="M${from} 42Q${(from + to) / 2}-186 ${to} 42" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="round"/>`);
};
/** 엑스포다리: 빨간 아치와 파란 아치가 엇갈립니다. */
const expoBridge = () => `${shadow(0, 88, 100, 7, 6)}${puff(WATER, { depth: 12 }, '<ellipse cy="72" rx="114" ry="20" fill="#7cc9ef"/>')}
  <path d="M-70 74Q-58 68-46 74M22 80Q34 74 46 80M-14 68Q-4 63 6 68" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>${arch(-34, 98, "#3f8cf0", BLUE)}${arch(-98, 34, "#f0506e", RED)}
  ${puff(WALL, { depth: 7 }, '<rect x="-110" y="36" width="220" height="15" rx="7.5" fill="#f2efff"/><rect x="-84" y="46" width="15" height="24" rx="5" fill="#d5d3ee"/><rect x="69" y="46" width="15" height="24" rx="5" fill="#d5d3ee"/>')}
  ${[-90, -60, -30, 0, 30, 60, 90].map((x) => `<circle cx="${x}" cy="43" r="3.2" fill="#ffd95c"/>`).join("")}`;

const wheel = (x) => `${puff({ light: "#9a92c0", shade: "#1a1430" }, { depth: 5 }, `<circle cx="${x}" cy="42" r="32" fill="none" stroke="#463c66" stroke-width="9"/>`)}
  ${[0, 45, 90, 135].map((a) => `<path d="M-28 0H28" transform="translate(${x} 42) rotate(${a})" stroke="#cfd4ec" stroke-width="2"/>`).join("")}<circle cx="${x}" cy="42" r="5.5" fill="#ffd95c"/>`;
/** 갑천 자전거길: 초록 자전거 앞바구니에 꽃을 담았습니다. */
const riverBike = () => `${lawn}${bush(-98, 66, 11)}${bush(98, 66, 11)}${wheel(-50)}${wheel(50)}
  ${puff({ light: "#d2ffc8", shade: "#0f7a50" }, { depth: 6 }, '<path d="M-50 42L-24-8H34L4 42ZM-24-8L4 42M50 42L30-30" fill="none" stroke="#35c07e" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><path d="M-24-8L-30-24" stroke="#35c07e" stroke-width="8" stroke-linecap="round"/>')}
  ${puff({ light: "#ffcf9a", shade: "#6a2c14" }, { depth: 6 }, '<path d="M-52-28C-50-38-20-36-12-30C-10-24-24-22-34-22C-44-22-53-22-52-28Z" fill="#b4683c"/>')}<path d="M30-30C26-46 14-46 6-42" fill="none" stroke="#6a5f8c" stroke-width="7" stroke-linecap="round"/>
  <circle cx="4" cy="42" r="9" fill="#ffd95c"/><circle cx="4" cy="42" r="3.6" fill="#a8662c"/>
  ${[[42, -46, "#ff8fae"], [56, -52, "#ffd95c"], [68, -45, "#8fbcff"]].map(([x, y, c]) => `${Array.from({ length: 5 }, (_, i) => `<circle cx="${(x + Math.cos(i * 1.257) * 5.6).toFixed(1)}" cy="${(y + Math.sin(i * 1.257) * 5.6).toFixed(1)}" r="4.6" fill="${c}"/>`).join("")}<circle cx="${x}" cy="${y}" r="3.4" fill="#fff6d0"/>`).join("")}
  ${puff({ light: "#ffe7b8", shade: "#8a4a18" }, { depth: 6 }, '<path d="M34-38H78L73-12C72-8 70-7 66-7H46C42-7 40-8 39-12Z" fill="#dba355"/>')}<path d="M37-27H76M39-17H74" stroke="#a8662c" stroke-width="2.4" opacity=".6"/>`;

const FOOD = [-50, -50, 100, 100];
const HEAD = [-120, -160, 240, 240];
const SIGHT = [-120, -100, 240, 200];
/** 파일 이름: [왼쪽, 위, 너비, 높이, 배율, 그림]. 이름은 게임의 도트 그림 이름과 같아, 받지 못하면 도트 그림이 대신 나옵니다. */
export const PICTURES = {
  bread: [...FOOD, 1.6, () => bun(42, 33, { hasFace: false })],
  soboro: [...FOOD, 1.6, () => `<g style="filter:brightness(1.12) saturate(.72)">${bun(38, 36, { hasFace: false })}</g>`],
  redbean: [...FOOD, 1.6, redbean],
  chive: [...FOOD, 1.6, chive],
  croquette: [...FOOD, 1.6, croquette],
  strawberry: [...FOOD, 1.6, strawberry],
  pepper: [...FOOD, 1.6, pepper],
  basket: [-70, -26, 140, 70, 2, basket],
  "ggumdori-calm": [...HEAD, 1.6, () => head("calm")],
  "ggumdori-happy": [...HEAD, 1.6, () => head("happy")],
  "ggumdori-sad": [...HEAD, 1.6, () => head("sad")],
  "ggumdori-open": [...HEAD, 1.6, () => head("open")],
  hanbit: [...SIGHT, 2, hanbit],
  bakery: [...SIGHT, 2, bakery],
  starDome: [...SIGHT, 2, starDome],
  spaPark: [...SIGHT, 2, spaPark],
  expoBridge: [...SIGHT, 2, expoBridge],
  riverBike: [...SIGHT, 2, riverBike],
};
