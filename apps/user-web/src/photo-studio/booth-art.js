// @ts-check
// 포토부스 프레임에 쓰는 컷 창 모양, 바탕 무늬, 소품입니다. booth.js 가 골라 씁니다.
// 모두 도트 한 칸을 1로 두고 그립니다. 꿈돌이 그림(128칸)과 도트 크기가 같아 한 그림처럼 보입니다.
import { getSprite } from "../minigames/art.js";
import { drawSprite, oval, rect } from "../minigames/pixel.js";
import { paintMark } from "./frame-art.js";

export const INK = "#4f3d63";

// ── 컷 창 모양 ──
// (x, y)는 창 한가운데에서 떨어진 거리, (a, b)는 창 너비와 높이의 절반입니다. 창 안이면 참입니다.

const isInRound = (x, y, a, b, r) => {
  const dx = Math.max(0, Math.abs(x) - (a - r));
  const dy = Math.max(0, Math.abs(y) - (b - r));
  return Math.abs(x) < a && Math.abs(y) < b && dx * dx + dy * dy < r * r;
};
const curve = (x, y, a, b, power) => Math.abs(x / a) ** power + Math.abs(y / b) ** power < 1;

// 둘레를 따라 같은 간격으로 놓은 동그라미들입니다.
function getPuffs(a, b, r) {
  const spots = [];
  const along = (length) => Math.max(2, Math.round((length * 2) / (r * 1.45)));
  const [w, h] = [a - r, b - r];
  const [nx, ny] = [along(w), along(h)];
  for (let i = 0; i <= nx; i += 1) spots.push([-w + (2 * w * i) / nx, -h], [-w + (2 * w * i) / nx, h]);
  for (let i = 1; i < ny; i += 1) spots.push([-w, -h + (2 * h * i) / ny], [w, -h + (2 * h * i) / ny]);
  return spots;
}

/** 창 모양의 이름과, 크기를 받아 안쪽인지 알려 주는 함수를 만드는 함수입니다. */
export const WINDOW_SHAPES = {
  oval: (a, b) => (x, y) => curve(x, y, a, b, 2.5),
  round: (a, b) => (x, y) => isInRound(x, y, a, b, 26),
  cloud(a, b) {
    const r = Math.min(a, b) * 0.2;
    const puffs = getPuffs(a, b, r);
    return (x, y) => (Math.abs(x) < a - r && Math.abs(y) < b - r) || puffs.some(([px, py]) => (x - px) ** 2 + (y - py) ** 2 < r * r);
  },
  heart(a, b) {
    // 윗부분을 두툼하게 부풀려 얼굴이 넉넉히 들어갑니다. 세로로 긴 컷에서도 가운데가 깊이 파이지 않습니다.
    const lobe = Math.min(b * 0.86, a * 0.78);
    const middle = lobe - b;
    return (x, y) => {
      const u = Math.abs(x) / a;
      if (y >= middle) return y < b && u < Math.cos(((y - middle) / (b - middle)) * (Math.PI / 2)) ** 0.62;
      const rise = (middle - y) / lobe;
      return ((u - 0.5) / 0.5) ** 2 + rise ** 2 < 1 || (u < 0.5 && rise < 0.42 + u);
    };
  },
  flower: (a, b) => (x, y) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([i, j]) => curve(x - i * a * 0.44, y - j * b * 0.44, a * 0.56, b * 0.56, 2.2)) || (Math.abs(x) < a * 0.5 && Math.abs(y) < b * 0.5),
  wave: (a, b) => (x, y) => Math.abs(x) < a - 5 + Math.sin(y / 5.2) * 4 && Math.abs(y) < b - 5 + Math.sin(x / 5.2) * 4,
  arch: (a, b) => (x, y) => (y < -b + a * 0.9 ? curve(x, y - (-b + a * 0.9), a, a * 0.9, 2.1) : isInRound(x, y, a, b, 14)),
  toast: (a, b) => (x, y) => curve(x, y + b * 0.52, a, b * 0.48, 3) || (y > -b * 0.6 && isInRound(x, y, a * 0.89, b, 18)),
  ticket: (a, b) => (x, y) => Math.abs(x) < a && Math.abs(y) < b && (Math.abs(x) - a) ** 2 + (Math.abs(y) - b) ** 2 > 24 ** 2,
  bubble: (a, b) => (x, y) => isInRound(x, y + 8, a, b - 8, 40) || (y > b - 24 && y < b && x > -a * 0.5 && x < -a * 0.5 + (b - y) * 1.1 + 2),
  porthole: (a, b) => (x, y) => curve(x, y, a, b, 2.05),
};

// ── 바탕 무늬 ──

/** 바탕 무늬입니다. paint(x, y)는 그 칸에 옅은 색을 칠할지 알려 줍니다. */
export const PAPERS = {
  dots: (x, y) => { const row = Math.floor(y / 12); return (x + (row % 2 ? 12 : 0)) % 24 < 4 && y % 12 < 4 && ((x + (row % 2 ? 12 : 0)) % 24 % 3 !== 0 || y % 12 % 3 !== 0); },
  gingham: (x, y) => (x % 24 < 12) !== (y % 24 < 12),
  stripe: (x) => x % 20 < 10,
  check: (x, y) => (Math.floor(x / 16) + Math.floor(y / 16)) % 2 === 0,
  drops: (x, y) => { const row = Math.floor(y / 18); const u = (x + (row % 2 ? 15 : 0)) % 30; return (u - 5) ** 2 + (y % 18 - 6) ** 2 < 14 && (u - 5) ** 2 + (y % 18 - 6) ** 2 > 5; },
};

// ── 소품 ──

const mark = (name, scale) => () => {
  const canvas = document.createElement("canvas");
  canvas.width = 9 * scale + 2;
  canvas.height = canvas.width;
  const half = Math.floor(canvas.width / 2);
  // 짝을 맞춘 자리에 놓아야 도트가 반으로 나뉘지 않습니다.
  paintMark(canvas.getContext("2d"), name, half + 0.5 * (scale % 2), half + 0.5 * (scale % 2), scale);
  return canvas;
};

const PROPS = {
  heart: () => drawSprite(26, 24, (c) => {
    oval(c, "#ff7f9f", 8, 8, 6, 6); oval(c, "#ff7f9f", 17, 8, 6, 6);
    for (let i = 0; i < 12; i += 1) rect(c, "#ff7f9f", 2 + i, 9 + i, 22 - i * 2, 1);
    rect(c, "#ffd0db", 5, 5, 4, 3);
  }, INK),
  smallHeart: mark("heart", 2),
  star: () => drawSprite(28, 28, (c) => {
    const rows = [1, 1, 2, 2, 3, 3, 4, 4, 13, 12, 11, 9, 8, 7, 7, 7, 8, 8, 8, 9, 9, 9];
    rows.forEach((half, i) => rect(c, "#ffd84d", 14 - half, 2 + i, half * 2, 1));
    for (let i = 0; i < 6; i += 1) c.clearRect(14 - i, 18 + i, i * 2, 1);
    rect(c, "#fff3b0", 11, 9, 4, 3);
  }, INK),
  spark: mark("spark", 2),
  flower: () => drawSprite(24, 24, (c) => {
    [[7, 7], [16, 7], [5, 14], [18, 14], [11.5, 18]].forEach(([x, y]) => oval(c, "#ffffff", x, y, 4, 4));
    oval(c, "#ffffff", 12, 12, 6, 6); oval(c, "#ffc93c", 12, 12, 3, 3);
  }, INK),
  cloud: () => drawSprite(44, 26, (c) => {
    [[12, 16, 9, 7], [22, 11, 10, 9], [32, 16, 9, 7]].forEach((spot) => oval(c, "#ffffff", ...spot));
    rect(c, "#ffffff", 12, 16, 20, 7);
    rect(c, "#e3ebfa", 10, 21, 24, 2);
  }, INK),
  planet: () => drawSprite(48, 34, (c) => {
    oval(c, "#ffb7a5", 24, 17, 12, 12);
    rect(c, "#ffd3c4", 16, 9, 10, 4); rect(c, "#f59a88", 13, 20, 22, 3);
    for (let x = -21; x <= 21; x += 1) {
      const y = Math.sqrt(Math.max(0, 1 - (x / 21.5) ** 2)) * 5;
      rect(c, "#fff0b8", 24 + x, 17 + y - x * 0.2, 1, 3);
      if (Math.abs(x) > 11) rect(c, "#fff0b8", 24 + x, 17 - y - x * 0.2, 1, 3);
    }
  }, INK),
  ufo: () => drawSprite(56, 36, (c) => {
    oval(c, "#cdeffc", 28, 13, 12, 11); rect(c, "#ffffff", 21, 6, 5, 6);
    oval(c, "#b9a7f0", 28, 21, 25, 7); oval(c, "#9a86dc", 28, 25, 17, 5);
    [10, 22, 33, 45].forEach((x) => oval(c, "#ffe27a", x, 21, 2, 2));
  }, INK),
  rocket: () => drawSprite(30, 48, (c) => {
    oval(c, "#ffffff", 15, 20, 9, 18); rect(c, "#ff8fae", 9, 3, 12, 8); c.clearRect(0, 0, 9, 9); c.clearRect(22, 0, 8, 9);
    oval(c, "#8cd0f7", 15, 19, 4, 4);
    rect(c, "#ff8fae", 3, 27, 5, 10); rect(c, "#ff8fae", 22, 27, 5, 10);
    rect(c, "#ffb02e", 11, 38, 8, 5); rect(c, "#ffe27a", 13, 38, 4, 8);
  }, INK),
  bubble: () => drawSprite(22, 22, (c) => { oval(c, "#d6f3fd", 11, 11, 8, 8); rect(c, "#ffffff", 6, 6, 4, 3); }, "#6aa9c9"),
  smallDuck: () => drawSprite(38, 32, (c) => {
    oval(c, "#ffd84d", 21, 21, 14, 8); oval(c, "#ffd84d", 14, 10, 8, 8); rect(c, "#ffd84d", 32, 12, 4, 7);
    rect(c, "#ff8f3c", 2, 10, 5, 4); rect(c, INK, 11, 7, 3, 4); rect(c, "#ffffff", 11, 7, 1, 2); oval(c, "#ffc02e", 24, 21, 6, 3);
  }, INK),
  towel: () => drawSprite(38, 26, (c) => {
    rect(c, "#ffffff", 3, 5, 32, 17); rect(c, "#ff9dbb", 3, 9, 32, 3); rect(c, "#ff9dbb", 3, 15, 32, 3); oval(c, "#f2e6ee", 6, 13, 4, 8);
  }, INK),
  bucket: () => drawSprite(38, 32, (c) => {
    for (let y = 0; y < 20; y += 1) rect(c, "#f1c48c", 4 + y * 0.2, 9 + y, 30 - y * 0.4, 1);
    oval(c, "#bfe9f7", 19, 9, 15, 4); rect(c, "#c98d55", 5, 15, 28, 2); rect(c, "#c98d55", 7, 23, 24, 2);
    [11, 19, 27].forEach((x) => rect(c, "#dba866", x, 12, 1, 16));
  }, INK),
  egg: () => drawSprite(24, 28, (c) => { oval(c, "#f7dfc4", 12, 15, 9, 11); rect(c, "#fff4e4", 7, 8, 4, 5); }, INK),
  camera: () => drawSprite(42, 32, (c) => {
    rect(c, "#ff9dbb", 3, 9, 36, 20); rect(c, "#ffc7d6", 3, 9, 36, 4); rect(c, INK, 14, 4, 13, 5);
    oval(c, "#ffffff", 21, 19, 9, 8); oval(c, INK, 21, 19, 6, 6); oval(c, "#8cd0f7", 21, 19, 3, 3); rect(c, "#ffe27a", 32, 12, 4, 3);
  }, INK),
  letter: () => drawSprite(38, 28, (c) => {
    rect(c, "#ffffff", 3, 4, 32, 21);
    for (let i = 0; i < 14; i += 1) { rect(c, "#d8c9e8", 4 + i, 5 + i * 0.75, 2, 1); rect(c, "#d8c9e8", 32 - i, 5 + i * 0.75, 2, 1); }
    oval(c, "#ff7f9f", 19, 16, 3, 3);
  }, INK),
  balloon: () => drawSprite(28, 50, (c) => {
    oval(c, "#8fc7f7", 14, 15, 11, 13); rect(c, "#d9eefc", 7, 7, 4, 7); rect(c, "#8fc7f7", 12, 28, 4, 3);
    for (let y = 31; y < 48; y += 1) rect(c, INK, 13.5 + Math.sin(y / 3) * 2, y, 1, 1);
  }, INK),
  basket: () => drawSprite(46, 40, (c) => {
    for (let i = 0; i < 40; i += 1) { const y = 16 - Math.sin((i / 39) * Math.PI) * 13; rect(c, "#c98d55", 3 + i, y, 2, 3); }
    rect(c, "#e6b276", 3, 16, 40, 20);
    for (let y = 0; y < 3; y += 1) for (let x = 0; x < 5; x += 1) if ((x + y) % 2) rect(c, "#cf9557", 3 + x * 8, 18 + y * 6, 8, 5);
    rect(c, "#ffffff", 3, 15, 40, 4); for (let x = 3; x < 43; x += 8) rect(c, "#ff9dbb", x, 15, 4, 4);
  }, INK),
  ribbon: () => drawSprite(38, 24, (c) => {
    oval(c, "#ff9dbb", 10, 12, 8, 8); oval(c, "#ff9dbb", 27, 12, 8, 8); oval(c, "#e0688f", 10, 12, 3, 4); oval(c, "#e0688f", 27, 12, 3, 4); rect(c, "#ff7f9f", 15, 8, 8, 9);
  }, INK),
};
const cache = new Map();

/** 소품 그림을 꺼낸다. 빵과 나무처럼 미니 게임에 있는 그림은 그것을 함께 쓴다. */
export function getProp(name) {
  if (!cache.has(name)) cache.set(name, PROPS[name] ? PROPS[name]() : getSprite(name));
  return cache.get(name);
}
