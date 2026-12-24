// 얼굴 필터 그림의 원본입니다. 얼굴 너비를 200, 이마와 턱의 한가운데를 (0, 0)으로 보고 그립니다.
// build.mjs 가 브라우저로 그려 apps/user-web/public/assets/face-filters/ 에 넣습니다.

export const PEACH = { base: "#ffc592", light: "#fff0d9", shade: "#e88a5c", inner: "#ff9d93" };
const PINK = { base: "#ffb3c9", light: "#fff0f5", shade: "#e8769b", inner: "#ff86a8" };
const PURPLE = { base: "#968af0", light: "#dcd7ff", shade: "#5b4cc0", inner: "#c4bcff" };

let count = 0;
const nextId = () => `n${(count += 1)}`;

/**
 * 어떤 모양이든 폭신한 입체로 바꾸는 필터입니다. 왼쪽 위에서 빛이 오고 오른쪽 아래가 어두워집니다.
 * fuzz 는 가장자리 털의 길이, depth 는 둥글게 보이는 깊이입니다.
 */
export function soft({ light, shade }, { depth = 16, fuzz = 0, grain = 0.16, glow = 0.85, dark = 0.75 } = {}) {
  const id = nextId();
  const def = `<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".28" numOctaves="2" seed="4" result="fur"/>
    <feDisplacementMap in="SourceGraphic" in2="fur" scale="${fuzz}" xChannelSelector="R" yChannelSelector="G" result="shape"/>
    <feComponentTransfer in="shape" result="outside"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>
    <feGaussianBlur in="outside" stdDeviation="${depth * 0.62}" result="b1"/><feOffset in="b1" dx="${-depth * 0.45}" dy="${-depth * 0.75}" result="o1"/>
    <feFlood flood-color="${shade}" flood-opacity="${dark}"/><feComposite in2="o1" operator="in"/><feComposite in2="shape" operator="in" result="shadow"/>
    <feGaussianBlur in="outside" stdDeviation="${depth * 0.4}" result="b2"/><feOffset in="b2" dx="${depth * 0.35}" dy="${depth * 0.6}" result="o2"/>
    <feFlood flood-color="${light}" flood-opacity="${glow}"/><feComposite in2="o2" operator="in"/><feComposite in2="shape" operator="in" result="shine"/>
    <feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${grain * 4} ${-grain * 1.6}" result="lint"/><feComposite in="lint" in2="shape" operator="in" result="wool"/>
    <feMerge><feMergeNode in="shape"/><feMergeNode in="shadow"/><feMergeNode in="shine"/><feMergeNode in="wool"/></feMerge></filter>`;
  return { def, use: `filter="url(#${id})"` };
}

export const blur = (amount) => { const id = nextId(); return { def: `<filter id="${id}" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="${amount}"/></filter>`, use: `filter="url(#${id})"` }; };

const starPath = (r, inner = 0.52) => `M${Array.from({ length: 10 }, (_, i) => {
  const angle = (i * Math.PI) / 5 - Math.PI / 2;
  const far = i % 2 ? r * inner : r;
  return `${(Math.cos(angle) * far).toFixed(1)} ${(Math.sin(angle) * far).toFixed(1)}`;
}).join("L")}Z`;

/** 통통한 별입니다. */
export function star(r, color, light, shade) {
  const s = soft({ light, shade }, { depth: r * 0.38, grain: 0 });
  return `<defs>${s.def}</defs><g ${s.use}><path d="${starPath(r * 0.82)}" fill="${color}" stroke="${color}" stroke-width="${r * 0.36}" stroke-linejoin="round"/></g>
    <ellipse cx="${-r * 0.24}" cy="${-r * 0.3}" rx="${r * 0.16}" ry="${r * 0.09}" transform="rotate(-35 ${-r * 0.24} ${-r * 0.3})" fill="#fff" opacity=".9"/>`;
}

/** 네 갈래로 빛나는 반짝임입니다. */
const twinkle = (r, color = "#fff") => {
  const b = blur(r * 0.35);
  const k = r * 0.13;
  const d = `M0 ${-r}Q${k} ${-k} ${r} 0Q${k} ${k} 0 ${r}Q${-k} ${k} ${-r} 0Q${-k} ${-k} 0 ${-r}Z`;
  return `<defs>${b.def}</defs><path d="${d}" fill="#ffe9a8" ${b.use}/><path d="${d}" fill="${color}"/>`;
};

const heartPath = "M0 30C-44 2-36-30-14-30C-5-30 0-23 0-18C0-23 5-30 14-30C36-30 44 2 0 30Z";
function heart(color, light, shade) {
  const s = soft({ light, shade }, { depth: 13, grain: 0 });
  return `<defs>${s.def}</defs><path d="${heartPath}" fill="${color}" ${s.use}/><ellipse cx="-14" cy="-17" rx="6" ry="4" transform="rotate(-35 -14 -17)" fill="#fff" opacity=".9"/>`;
}

// 볼에 스며든 듯한 홍조와 작은 빛입니다.
function blush(color, isDotted = false) {
  const id = nextId();
  return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity=".4"/><stop offset=".5" stop-color="${color}" stop-opacity=".2"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>
    <ellipse rx="38" ry="27" fill="url(#${id})"/>${isDotted ? "" : `<g stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"><path d="M-10 4l4-9M0 5l4-9"/></g>`}`;
}

export const eye = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="12" ry="19" fill="#2c2030"/><ellipse cy="8" rx="8" ry="8" fill="#6a4a5e" opacity=".7"/><ellipse cx="-3.5" cy="-8" rx="4.6" ry="6" fill="#fff"/><circle cx="4" cy="7" r="2.4" fill="#fff" opacity=".85"/></g>`;

export const cheek = (x, y, s, color) => { const b = blur(4); return `<defs>${b.def}</defs><ellipse cx="${x}" cy="${y}" rx="${17 * s}" ry="${11 * s}" fill="${color}" opacity=".8" ${b.use}/>`; };

/** 더듬이입니다. 뿌리가 (0, 0)이고 별은 왼쪽으로 휘어 매달립니다. */
export function antenna(color, light, shade) {
  const s = soft({ light: "#e9b39a", shade: "#5a2c2a" }, { depth: 4, grain: 0 });
  const glow = blur(12);
  return `<defs>${s.def}${glow.def}</defs><path d="M0 4C6-46-12-78-40-74C-52-72-58-64-60-54" fill="none" stroke="#a5604f" stroke-width="7" stroke-linecap="round" ${s.use}/>
    <circle cx="-62" cy="-36" r="26" fill="${color}" opacity=".55" ${glow.use}/><g transform="translate(-62 -36) rotate(-10)">${star(27, color, light, shade)}</g>`;
}
export const BLUE_STAR = ["#6cb0ff", "#e2f1ff", "#2d6fd6"];
const GOLD_STAR = ["#ffd447", "#fffbe0", "#ee9a1a"];

export function ear(x, y, angle, skin, size = 1) {
  const s = soft(skin, { depth: 11, fuzz: 4 });
  const inner = soft({ light: skin.inner, shade: skin.shade }, { depth: 8, fuzz: 2, glow: 0.3 });
  return `<defs>${s.def}${inner.def}</defs><g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})"><path d="M-30 26C-40-20-20-44 2-42C28-40 38-10 28 28Z" fill="${skin.base}" ${s.use}/><path d="M-15 20C-20-10-10-26 2-25C16-24 21-6 15 22Z" fill="${skin.inner}" ${inner.use}/></g>`;
}

function bow(color, light, shade) {
  const s = soft({ light, shade }, { depth: 15, fuzz: 1, grain: 0.06 });
  const knot = soft({ light, shade }, { depth: 9, grain: 0.06 });
  return `<defs>${s.def}${knot.def}</defs><g ${s.use}><path d="M-6 0C-30-40-74-44-78-18C-82 10-76 36-54 34C-34 32-16 16-6 4Z" fill="${color}"/><path d="M6 0C30-40 74-44 78-18C82 10 76 36 54 34C34 32 16 16 6 4Z" fill="${color}"/></g>
    <path d="M-22 4C-38-6-48-10-60-8M22 4C38-6 48-10 60-8M-24 10C-36 10-44 14-52 20M24 10C36 10 44 14 52 20" stroke="${shade}" stroke-width="3" stroke-linecap="round" fill="none" opacity=".5"/>
    <rect x="-17" y="-18" width="34" height="38" rx="15" fill="${color}" ${knot.use}/>`;
}

// ── 얼굴을 감싸는 폭신한 모자 ──
const HOLE = "M0-112C70-112 106-70 107-6C108 66 66 133 0 134C-66 133-108 66-107-6C-106-70-70-112 0-112Z";
const HOOD = "M0-272C112-272 178-208 180-118C181-60 162-26 158 24C153 84 112 162 0 163C-112 162-153 84-158 24C-162-26-181-60-180-118C-178-208-112-272 0-272Z";
function hood(skin, { rim, face }) {
  const s = soft(skin, { depth: 26, fuzz: 5 });
  const r = soft({ light: "#ffffff", shade: skin.shade }, { depth: 8, fuzz: 5, dark: 0.55 });
  const b = blur(9);
  const clip = nextId();
  return `<defs>${s.def}${r.def}${b.def}<clipPath id="${clip}"><path d="${HOLE}"/></clipPath></defs>
    <g clip-path="url(#${clip})"><path d="${HOLE}" fill="none" stroke="#4a1f1a" stroke-width="26" opacity=".5" transform="translate(0 5)" ${b.use}/></g>
    <path d="${HOOD}${HOLE}" fill="${skin.base}" fill-rule="evenodd" ${s.use}/>
    <path d="${HOLE}" fill="none" stroke="${rim}" stroke-width="17" ${r.use}/>${face}`;
}
export const shine = (x, y, rx, ry, angle) => { const b = blur(5); return `<defs>${b.def}</defs><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${angle} ${x} ${y})" fill="#fff" opacity=".55" ${b.use}/>`; };
const hoodFace = (skin, y = -178) => `${shine(-88, -222, 30, 11, -34)}${eye(-40, y, 1.05)}${eye(40, y, 1.05)}${cheek(-82, y + 24, 1.15, skin.inner)}${cheek(82, y + 24, 1.15, skin.inner)}
    <path d="M-10 ${y + 20}Q0 ${y + 31} 10 ${y + 20}" fill="none" stroke="#7a3b3b" stroke-width="4.5" stroke-linecap="round"/>`;

// ── 인형 ──
/** 앉아 있는 꿈돌이나 꿈순이입니다. 엉덩이 가운데가 (0, 0)이고 키는 170쯤입니다. */
function doll(skin, star3, extra = "", isFlipped = false) {
  const body = soft(skin, { depth: 15, fuzz: 2.5 });
  const head = soft(skin, { depth: 22, fuzz: 3 });
  const s = blur(7);
  return `<defs>${body.def}${head.def}${s.def}</defs><ellipse cy="10" rx="56" ry="11" fill="#2c1520" opacity=".4" ${s.use}/>
    <g transform="translate(0 -138) scale(${isFlipped ? -0.62 : 0.62} .62)">${antenna(...star3)}</g>
    ${ear(-64, -88, -52, skin, 0.52)}${ear(64, -88, 52, skin, 0.52)}
    <path d="M-30-40C-44-8-36 6 0 6C36 6 44-8 30-40Z" fill="${skin.base}" ${body.use}/>
    <ellipse cx="-41" cy="-22" rx="11" ry="19" transform="rotate(28 -41 -22)" fill="${skin.base}" ${body.use}/><ellipse cx="41" cy="-22" rx="11" ry="19" transform="rotate(-28 41 -22)" fill="${skin.base}" ${body.use}/>
    <ellipse cx="-27" cy="7" rx="21" ry="15" fill="${skin.base}" ${body.use}/><ellipse cx="27" cy="7" rx="21" ry="15" fill="${skin.base}" ${body.use}/>
    <path d="M0-140C44-140 70-114 70-84C70-50 42-34 0-34C-42-34-70-50-70-84C-70-114-44-140 0-140Z" fill="${skin.base}" ${head.use}/>
    ${shine(-32, -121, 16, 7, -25)}${eye(-19, -80, 0.62)}${eye(19, -80, 0.62)}${cheek(-42, -62, 0.8, skin.inner)}${cheek(42, -62, 0.8, skin.inner)}
    <path d="M-8-63Q0-52 8-63Z" fill="#c4474f" stroke="#7a3b3b" stroke-width="2.5" stroke-linejoin="round"/>${extra}`;
}

// 머리카락 위로 넘어가는 머리띠입니다.
function band(color, light, shade, width = 17) {
  const s = soft({ light, shade }, { depth: 9, fuzz: 2 });
  const b = blur(6);
  const d = "M-106-56C-110-138-66-176 0-176C66-176 110-138 106-56";
  return `<defs>${s.def}${b.def}</defs><path d="${d}" transform="translate(0 9)" fill="none" stroke="#1c0d12" stroke-width="${width}" opacity=".38" ${b.use}/><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ${s.use}/>`;
}

// ── 소보로빵 ──
export function bun(rx, ry, { hasFace = true } = {}) {
  const crumb = nextId();
  const s = soft({ light: "#ffe9b0", shade: "#a3521a" }, { depth: ry * 0.42, grain: 0, glow: 0.55, dark: 0.8 });
  // 정해진 순서의 난수로 알갱이를 흩어, 다시 만들어도 같은 빵이 나옵니다.
  let seed = 11;
  const random = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const crumbs = Array.from({ length: Math.round(rx * (hasFace ? 4 : 3)) }, () => {
    const angle = random() * Math.PI * 2;
    const far = Math.sqrt(random()) * 0.94;
    const [x, y] = [Math.cos(angle) * far * rx, Math.sin(angle) * far * ry * 0.9 - ry * 0.06];
    const r = (2.6 + random() * 4) * (hasFace ? 1 : 0.7);
    if (hasFace && (x / (rx * 0.46)) ** 2 + ((y - ry * 0.28) / (ry * 0.34)) ** 2 < 1) return "";
    const tone = ["#ffcf74", "#f7b955", "#ffdf98", "#eda743"][Math.floor(random() * 4)];
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(r * 1.2).toFixed(1)}" ry="${(r * 0.9).toFixed(1)}" transform="rotate(${Math.round(random() * 180)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${tone}"/>`;
  }).join("");
  return `<defs>${s.def}<filter id="${crumb}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.7" result="a"/>
    <feSpecularLighting in="a" surfaceScale="4" specularConstant=".55" specularExponent="14" lighting-color="#fff3cf" result="l"><feDistantLight azimuth="235" elevation="42"/></feSpecularLighting><feComposite in="l" in2="SourceAlpha" operator="in" result="lit"/>
    <feOffset in="a" dx="1.5" dy="3" result="o"/><feFlood flood-color="#8f4514" flood-opacity=".75"/><feComposite in2="o" operator="in" result="under"/>
    <feMerge><feMergeNode in="under"/><feMergeNode in="SourceGraphic"/><feMergeNode in="lit"/></feMerge></filter></defs>
    <g ${s.use}><path d="M${-rx} ${ry * 0.2}C${-rx} ${-ry * 0.75} ${-rx * 0.55} ${-ry} 0 ${-ry}C${rx * 0.55} ${-ry} ${rx} ${-ry * 0.75} ${rx} ${ry * 0.2}C${rx} ${ry * 0.8} ${rx * 0.6} ${ry} 0 ${ry}C${-rx * 0.6} ${ry} ${-rx} ${ry * 0.8} ${-rx} ${ry * 0.2}Z" fill="#eda94c"/><g filter="url(#${crumb})">${crumbs}</g></g>
    ${hasFace ? `${eye(-rx * 0.17, ry * 0.2, ry / 95)}${eye(rx * 0.17, ry * 0.2, ry / 95)}${cheek(-rx * 0.32, ry * 0.4, ry / 85, "#ff7a6b")}${cheek(rx * 0.32, ry * 0.4, ry / 85, "#ff7a6b")}<path d="M${-ry * 0.08} ${ry * 0.36}Q0 ${ry * 0.5} ${ry * 0.08} ${ry * 0.36}" fill="none" stroke="#6b2f1c" stroke-width="${ry * 0.055}" stroke-linecap="round"/>` : ""}`;
}

// ── 한빛탑과 엑스포다리 왕관 ──
function towerCrown() {
  const [metal, arch1, arch2, base] = [
    soft({ light: "#ffffff", shade: "#7f8fc4" }, { depth: 9, grain: 0 }), soft({ light: "#ffd3d3", shade: "#a81f3d" }, { depth: 6, grain: 0 }),
    soft({ light: "#d6ecff", shade: "#1e4fae" }, { depth: 6, grain: 0 }), soft({ light: "#fff8d8", shade: "#c67f14" }, { depth: 9, grain: 0 }),
  ];
  const glow = blur(16);
  const cables = (from, to, top, color) => Array.from({ length: 9 }, (_, i) => {
    const t = (i + 1) / 10;
    const x = from + (to - from) * t;
    const y = -4 - top * 4 * t * (1 - t);
    return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}V-2" stroke="${color}" stroke-width="1.8" opacity=".75"/>`;
  }).join("");
  return `<defs>${metal.def}${arch1.def}${arch2.def}${base.def}${glow.def}<linearGradient id="tw" x1="0" x2="1"><stop offset="0" stop-color="#f4f7ff"/><stop offset="1" stop-color="#c3cdef"/></linearGradient></defs>
    <ellipse cy="-90" rx="60" ry="96" fill="#ffe58a" opacity=".6" ${glow.use}/>
    ${cables(-122, 22, 74, "#ffc1c9")}${cables(-22, 122, 74, "#bcdcff")}
    <path d="M-122-2Q-50-152 22-2" fill="none" stroke="#f0506e" stroke-width="11" stroke-linecap="round" ${arch1.use}/><path d="M-22-2Q50-152 122-2" fill="none" stroke="#3f8cf0" stroke-width="11" stroke-linecap="round" ${arch2.use}/>
    <g ${metal.use}><path d="M-27 0C-14-30-11-60-9-104H9C11-60 14-30 27 0Z" fill="url(#tw)"/><path d="M-38-112C-34-98-20-92 0-92C20-92 34-98 38-112C30-122 16-126 0-126C-16-126-30-122-38-112Z" fill="#eef2ff"/><path d="M-19-126C-17-138-10-142 0-142C10-142 17-138 19-126Z" fill="#dfe6fb"/><path d="M-5-140L-1.6-206H1.6L5-140Z" fill="#eef2ff"/></g>
    ${[-26, -13, 0, 13, 26].map((x) => `<ellipse cx="${x}" cy="${-109 + Math.abs(x) * 0.06}" rx="4.6" ry="3.4" fill="#ffd95c"/>`).join("")}
    <path d="M0-88V-8" stroke="#9fb0e4" stroke-width="3" opacity=".7"/><g transform="translate(0 -210)">${twinkle(20)}</g>
    <path d="M-132 12C-90-14-44-20 0-20C44-20 90-14 132 12C90 6 44 2 0 2C-44 2-90 6-132 12Z" fill="#ffcf4a" stroke="#ffcf4a" stroke-width="11" stroke-linejoin="round" ${base.use}/>
    ${[[-84, -2, "#ff8fae"], [-44, -8, "#7cc4ff"], [44, -8, "#ff8fae"], [84, -2, "#7cc4ff"]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="6.5" fill="${c}"/><circle cx="${x - 2}" cy="${y - 2}" r="2.2" fill="#fff"/>`).join("")}<g transform="translate(0 -9)">${star(15, ...BLUE_STAR)}</g>`;
}

// ── 유성온천 양머리 수건 ──
function towel() {
  const skin = { light: "#ffffff", shade: "#c4a5b4" };
  const [cloth, roll] = [soft(skin, { depth: 22, fuzz: 4, grain: 0.1 }), soft(skin, { depth: 15, fuzz: 4, grain: 0.1 })];
  const b = blur(8);
  const curl = (x, flip) => `<g transform="translate(${x} -28) scale(${flip} 1)"><circle r="50" fill="#fff6f4" ${roll.use}/><path d="M34 0A34 34 0 1 0-6 33A25 25 0 1 0-16-18A17 17 0 1 0 10 9" fill="none" stroke="#dcbcc8" stroke-width="6" stroke-linecap="round" opacity=".85"/></g>`;
  return `<defs>${cloth.def}${roll.def}${b.def}<path id="tl" d="M-80 14Q0-18 80 14"/></defs><path d="M-108 34Q0 0 108 34" fill="none" stroke="#2c1218" stroke-width="20" opacity=".35" ${b.use}/>
    <path d="M-118 20C-118-60-70-92 0-92C70-92 118-60 118 20C80 4 40-2 0-2C-40-2-80 4-118 20Z" fill="#fff6f4" ${cloth.use}/>
    <path d="M-110 2C-74-16-36-24 0-24C36-24 74-16 110 2" fill="none" stroke="#ff9dbb" stroke-width="6" opacity=".85"/><path d="M-112-10C-74-28-36-36 0-36C36-36 74-28 112-10" fill="none" stroke="#ffc4d5" stroke-width="3"/>
    <text font-family="Jua, sans-serif" font-size="30" fill="#ee6f97" text-anchor="middle" y="-48">유성온천</text>${curl(-128, 1)}${curl(128, -1)}`;
}
export const steam = () => { const b = blur(5); return `<defs>${b.def}</defs><g ${b.use} fill="none" stroke="#fff" stroke-linecap="round" opacity=".85"><path d="M-34 40C-56 16-14 0-34-34" stroke-width="13"/><path d="M4 34C-18 6 26-14 4-52" stroke-width="15"/><path d="M42 40C22 16 62 0 42-30" stroke-width="12"/></g>`; };
const bubble = (r) => { const id = nextId(); return `<defs><radialGradient id="${id}" cx=".36" cy=".3"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".6" stop-color="#e6f7ff" stop-opacity=".3"/><stop offset="1" stop-color="#8fd2ff" stop-opacity=".75"/></radialGradient></defs><circle r="${r}" fill="url(#${id})" stroke="#fff" stroke-width="1.5" stroke-opacity=".8"/><ellipse cx="${-r * 0.35}" cy="${-r * 0.42}" rx="${r * 0.24}" ry="${r * 0.15}" transform="rotate(-35 ${-r * 0.35} ${-r * 0.42})" fill="#fff"/>`; };
function egg() {
  const s = soft({ light: "#ffffff", shade: "#c98f62" }, { depth: 13, grain: 0 });
  return `<defs>${s.def}</defs><path d="M0-40C22-40 32-8 32 8C32 28 18 38 0 38C-18 38-32 28-32 8C-32-8-22-40 0-40Z" fill="#f3d2b0" ${s.use}/>${eye(-9, 4, 0.36)}${eye(9, 4, 0.36)}${cheek(-19, 12, 0.4, "#ff8d8d")}${cheek(19, 12, 0.4, "#ff8d8d")}`;
}

function bunnyEar() {
  const [s, inner] = [soft(PURPLE, { depth: 22, fuzz: 4 }), soft({ light: "#efeaff", shade: "#8f82ea" }, { depth: 10, fuzz: 3, glow: 0.5 })];
  return `<defs>${s.def}${inner.def}</defs><path d="M-34 6C-58-60-52-168-4-170C46-170 50-60 30 6Z" fill="${PURPLE.base}" ${s.use}/><path d="M-18-6C-34-60-28-136-3-137C24-137 28-60 15-6Z" fill="${PURPLE.inner}" ${inner.use}/>`;
}

/** 파일 이름: [왼쪽, 위, 너비, 높이, 그림]. 앞의 넷은 그릴 범위입니다. */
export const PICTURES = {
  "hood-ggumdori": [-250, -330, 500, 530, () => ear(-164, -196, -50, PEACH, 1.1) + ear(164, -196, 50, PEACH, 1.1) + hood(PEACH, { rim: "#ffe6cc", face: hoodFace(PEACH) })],
  "hood-ggumsuni": [-250, -340, 500, 540, () => ear(-164, -196, -50, PINK, 1.1) + ear(164, -196, 50, PINK, 1.1) + hood(PINK, { rim: "#fff0f5", face: `${hoodFace(PINK)}<g transform="translate(-88 -240) rotate(-26) scale(.86)">${bow("#8fb0ff", "#eaf1ff", "#4a69cf")}</g>` })],
  "hood-mongmong": [-230, -330, 460, 530, () => hood(PURPLE, { rim: "#e6e1ff", face: `<g transform="translate(-60 -178) rotate(-8)">${star(46, "#8fd0ff", "#eefaff", "#3f8ede")}</g>${eye(-43, -176, 1.05)}${eye(43, -176, 1.05)}${cheek(82, -152, 1.2, "#ff9fd0")}<path d="M-15-160Q0-136 15-160Z" fill="#3a2350" stroke="#3a2350" stroke-width="4" stroke-linejoin="round"/><ellipse cx="0" cy="-151" rx="6" ry="4.5" fill="#ff8f8f"/>` })],
  "bunny-ear": [-75, -190, 140, 210, bunnyEar],
  "antenna-blue": [-110, -100, 130, 115, () => antenna(...BLUE_STAR)],
  "antenna-gold": [-110, -100, 130, 115, () => antenna(...GOLD_STAR)],
  "band-ggumdori": [-150, -260, 300, 220, () => ear(-96, -152, -42, PEACH, 0.95) + ear(96, -152, 42, PEACH, 0.95) + band(PEACH.base, PEACH.light, PEACH.shade)],
  "band-ggumsuni": [-150, -270, 300, 230, () => `${ear(-96, -152, -42, PINK, 0.95)}${ear(96, -152, 42, PINK, 0.95)}${band(PINK.base, PINK.light, PINK.shade)}<g transform="translate(-52 -172) rotate(-20) scale(.78)">${bow("#8fb0ff", "#eaf1ff", "#4a69cf")}</g>`],
  "doll-ggumdori": [-100, -215, 200, 245, () => doll(PEACH, BLUE_STAR)],
  "doll-ggumsuni": [-100, -215, 200, 245, () => doll(PINK, GOLD_STAR, `<g transform="translate(-34 -134) rotate(-20) scale(.44)">${bow("#8fb0ff", "#eaf1ff", "#4a69cf")}</g>`, true)],
  "crown-tower": [-160, -250, 320, 290, towerCrown],
  "bun-hat": [-150, -90, 300, 190, () => bun(118, 80)],
  "bun-small": [-50, -45, 100, 90, () => bun(38, 30, { hasFace: false })],
  towel: [-195, -110, 390, 170, towel],
  steam: [-75, -75, 150, 140, steam],
  egg: [-45, -50, 90, 100, egg],
  bubble: [-24, -24, 48, 48, () => bubble(20)],
  "blush-coral": [-42, -32, 84, 64, () => blush("#ff5f62")],
  "blush-pink": [-42, -32, 84, 64, () => blush("#ff5a92")],
  twinkle: [-30, -30, 60, 60, () => twinkle(24)],
  heart: [-46, -42, 92, 84, () => heart("#ff6f9c", "#ffe3ec", "#cf2a62")],
  "star-blue": [-36, -36, 72, 72, () => star(26, ...BLUE_STAR)],
  "star-gold": [-36, -36, 72, 72, () => star(26, ...GOLD_STAR)],
};

// 고르기 단추에 쓰는 얼굴입니다. 누구의 얼굴도 아닙니다.
export const SAMPLE_FACE = `<path d="M-128-30C-140-160-70-206 0-206C70-206 140-160 128-30C140 60 128 130 112 170H-112C-128 130-140 60-128-30Z" fill="#6a4a40"/>
  <path d="M-150 260C-140 170-70 160-34 150L-30 90H30L34 150C70 160 140 170 150 260Z" fill="#ffd9bd"/><path d="M-200 300C-180 190-90 180-40 172C-20 192 20 192 40 172C90 180 180 190 200 300Z" fill="#8fb8f0"/>
  <path d="M0-126C70-126 100-80 100-10C100 60 50 124 0 124C-50 124-100 60-100-10C-100-80-70-126 0-126Z" fill="#ffe3cc"/><path d="M-104-6C-112-120-60-150 0-150C60-150 112-120 104-6C92-60 60-92 10-98C-30-76-88-70-104-6Z" fill="#6a4a40"/>
  <ellipse cx="-40" cy="0" rx="10" ry="15" fill="#3a2a30"/><ellipse cx="40" cy="0" rx="10" ry="15" fill="#3a2a30"/><circle cx="-43" cy="-6" r="4" fill="#fff"/><circle cx="37" cy="-6" r="4" fill="#fff"/><path d="M-20 56Q0 76 20 56" fill="none" stroke="#c4606a" stroke-width="7" stroke-linecap="round"/>`;
