// 포토부스 프레임입니다. 여러 컷이 한 장에 들어가고, 꿈돌이와 꿈씨패밀리가 컷 창에 매달리거나 끼어들어 함께 찍은 것처럼 보입니다.
//
// 한 장을 작은 도트 캔버스(세로 네 컷은 360 x 1080칸)에 한 번 그려 두고, 사진 위에 정수 배로 키워 얹습니다.
// 창 안은 비어 있어 뒤의 사진이 보입니다.
import { getBoothLayout, getCellRects } from "./document.js";
import { getProp, INK, PAPERS, WINDOW_SHAPES } from "./booth-art.js";
import { drawPose, getFace } from "./items.js";

const family = (name) => `/assets/ggumdori/family_${name}_128.png`;
const KKUMDORI = "/assets/ggumdori/default-1.gif";
const [SUNI, GEUMDORI, EUNSUNI, BICHI, GYEOL, NURI, TWINS, DONGI, MONGMONG, NEBEU, DOREU] = [
  "kkumsuni", "geumdori", "eunsuni", "kkumbichi", "kkumgyeol", "kkumnuri", "twins", "kkumdongi", "mongmong", "nebeu", "doreu",
].map(family);
/** 프레임에 나오는 캐릭터입니다. 그리기 전에 모두 받아 두어야 합니다. */
export const BOOTH_REFS = [KKUMDORI, SUNI, GEUMDORI, EUNSUNI, BICHI, GYEOL, NURI, TWINS, DONGI, MONGMONG, NEBEU, DOREU];
// 사용자가 고른 꿈돌이가 서는 자리입니다. 고른 꿈돌이가 모자라면 기본 꿈돌이가 섭니다.
const HERO = "hero";

// 캐릭터 하나: [누구, 표정, 놓는 방법, 창 안의 자리(0~1), 옵션]
//   stand 창 아래 테두리를 밟고 섭니다 · peek 테두리 뒤에서 얼굴을 내밉니다. edge 가 left/right/top 이면 그쪽에서 들어옵니다.
// 소품 하나: [이름, 컷 안의 x, y(0~1)] · 글 하나: [글, x, y, 색]
const cell = (shape, cast, props = [], words = [], more = {}) => ({ shape, cast, props, words, ...more });

export const BOOTH_THEMES = [
  {
    id: "booth-family", label: "우리는 꿈씨", title: "우리는 꿈씨패밀리", paper: ["#ffd9e6", "#ffe8f0", "dots"], ribbon: "#ff9dbb", line: INK, scatter: ["smallHeart", "spark"],
// 한 장짜리에는 고른 꿈돌이가 바닥에 따로 서므로, 프레임 속 가족은 창 옆에서만 내다봅니다.
    single: cell("cloud", [[SUNI, "love", "peek", 0.3, { edge: "left" }], [DOREU, "happy", "peek", 0.42, { edge: "right" }]], [["heart", 0.9, 0.08], ["ribbon", 0.1, 0.05]]),
    cells: [
      cell("cloud", [[HERO, "wave", "stand", 0.16]], [["heart", 0.93, 0.1], ["smallHeart", 0.82, 0.05]], [["안녕!", 0.62, 0.93, "#ff6f95"]]),
      cell("heart", [[SUNI, "love", "stand", 0.86, { flip: true }], [DONGI, "sleepy", "stand", 0.14]], [["ribbon", 0.5, 0.05]]),
      cell("wave", [[GEUMDORI, "cool", "peek", 0.24], [EUNSUNI, "happy", "peek", 0.76]], [["star", 0.05, 0.08], ["heart", 0.95, 0.12]]),
      cell("oval", [[DOREU, "excited", "stand", 0.2], [NURI, "wink", "peek", 0.42, { edge: "right" }]], [["letter", 0.86, 0.93]], [["찰칵", 0.6, 0.9, "#7a63c9"]]),
      cell("flower", [[TWINS, "happy", "stand", 0.84]], [["heart", 0.06, 0.1]], [["우리 사이", 0.33, 0.93, "#ff6f95"]]),
      cell("cloud", [[MONGMONG, "happy", "stand", 0.18], [BICHI, "surprised", "peek", 0.68]], [["star", 0.95, 0.08]]),
    ],
  },
  {
    id: "booth-bread", label: "빵지순례", title: "대전 빵지순례", paper: ["#fff3d0", "#ffe3a3", "gingham"], ribbon: "#ffb45c", line: "#7a4a3a", scatter: ["spark"],
    single: cell("wave", [[DONGI, "love", "peek", 0.36, { edge: "right" }]], [["soboro", 0.09, 0.05], ["croissant", 0.9, 0.06], ["strawberry", 0.5, 0.97]]),
    cells: [
      cell("toast", [[HERO, "love", "stand", 0.85, { flip: true }]], [["soboro", 0.1, 0.9], ["croissant", 0.07, 0.08]], [["냠냠", 0.38, 0.9, "#c2673a"]]),
      cell("oval", [[SUNI, "happy", "peek", 0.26], [BICHI, "surprised", "peek", 0.4, { edge: "right" }]], [["strawberry", 0.9, 0.88], ["roll", 0.08, 0.12]]),
      cell("cloud", [[DONGI, "love", "stand", 0.78]], [["croquette", 0.07, 0.88], ["soboro", 0.92, 0.1]], [["갓 구웠어", 0.4, 0.06, "#c2673a"]]),
      cell("toast", [[GYEOL, "excited", "stand", 0.17], [NURI, "happy", "peek", 0.74]], [["walnut", 0.93, 0.1], ["cream", 0.93, 0.9]]),
      cell("wave", [[DOREU, "wink", "peek", 0.5, { edge: "left" }], [GEUMDORI, "happy", "stand", 0.86]], [["bread", 0.1, 0.92]]),
      cell("oval", [[MONGMONG, "happy", "stand", 0.8], [HERO, "surprised", "peek", 0.26]], [["strawberry", 0.08, 0.1]], [["또 먹자", 0.52, 0.07, "#c2673a"]]),
    ],
  },
  {
    id: "booth-space", label: "우주 여행", title: "우주에서 놀러 왔어", paper: ["#c5c4f7", "#dcdafd", "check"], ribbon: "#8f7fe6", line: "#4a4190", scatter: ["spark", "star"],
    single: cell("porthole", [[GYEOL, "cool", "peek", 0.4, { edge: "right" }]], [["ufo", 0.82, 0.06], ["planet", 0.12, 0.08], ["rocket", 0.5, 0.96]]),
    cells: [
      cell("porthole", [[HERO, "cheer", "stand", 0.18]], [["planet", 0.9, 0.1], ["ufo", 0.12, 0.09]], [["도착!", 0.63, 0.93, "#6a57d6"]]),
      cell("cloud", [[GYEOL, "cool", "peek", 0.72], [BICHI, "excited", "peek", 0.42, { edge: "left" }]], [["star", 0.95, 0.08], ["star", 0.05, 0.92]]),
      cell("bubble", [[NURI, "happy", "stand", 0.84]], [["rocket", 0.05, 0.12]], [["지구 안녕", 0.45, 0.06, "#6a57d6"]]),
      cell("oval", [[MONGMONG, "happy", "stand", 0.17], [SUNI, "surprised", "peek", 0.5, { edge: "top" }]], [["planet", 0.92, 0.92]]),
      cell("porthole", [[HERO, "love", "peek", 0.3], [NEBEU, "happy", "peek", 0.76]], [["ufo", 0.88, 0.08]]),
      cell("cloud", [[TWINS, "surprised", "stand", 0.83]], [["star", 0.07, 0.1], ["rocket", 0.06, 0.86]], [["또 올게", 0.38, 0.94, "#6a57d6"]]),
    ],
  },
  {
    id: "booth-spa", label: "따끈 온천", title: "따끈따끈 유성온천", paper: ["#cdeff0", "#e2f8f6", "drops"], ribbon: "#5fbfc9", line: "#35707e", scatter: ["bubble"],
    single: cell("cloud", [[DOREU, "love", "peek", 0.36, { edge: "left" }]], [["smallDuck", 0.5, 0.925], ["towel", 0.1, 0.05], ["bubble", 0.92, 0.07]], [], { water: 0.1 }),
    cells: [
      cell("cloud", [[HERO, "happy", "peek", 0.24]], [["smallDuck", 0.84, 0.86], ["bubble", 0.94, 0.12]], [["따끈~", 0.64, 0.09, "#2f93a6"]], { water: 0.17 }),
      cell("oval", [[NEBEU, "happy", "stand", 0.83], [SUNI, "wink", "peek", 0.42, { edge: "left" }]], [["bucket", 0.1, 0.92], ["towel", 0.9, 0.06]]),
      cell("cloud", [[DOREU, "sleepy", "peek", 0.74], [BICHI, "happy", "peek", 0.27]], [["bubble", 0.05, 0.12], ["smallDuck", 0.51, 0.9]], [], { water: 0.17 }),
      cell("wave", [[EUNSUNI, "love", "stand", 0.17]], [["egg", 0.87, 0.93], ["egg", 0.95, 0.94], ["bubble", 0.95, 0.1]], [["맥반석 달걀", 0.48, 0.06, "#2f93a6"]]),
      cell("oval", [[DONGI, "sleepy", "stand", 0.78]], [["towel", 0.1, 0.08]], [["노곤노곤", 0.58, 0.08, "#2f93a6"]]),
      cell("cloud", [[NURI, "excited", "peek", 0.28], [HERO, "love", "peek", 0.74]], [["bucket", 0.94, 0.12], ["smallDuck", 0.5, 0.9]], [], { water: 0.17 }),
    ],
  },
  {
    id: "booth-picnic", label: "대전 소풍", title: "오늘은 대전 소풍", paper: ["#cfeaff", "#e4f4ff", "stripe"], ribbon: "#6fbf7f", line: "#3f5f86", scatter: ["flower", "cloud"],
    single: cell("round", [[SUNI, "cheer", "peek", 0.36, { edge: "right" }]], [["cherry", 0.94, 0.09], ["balloon", 0.06, 0.09], ["basket", 0.5, 0.965]]),
    cells: [
      cell("arch", [[HERO, "dance", "stand", 0.17]], [["balloon", 0.94, 0.2], ["flower", 0.86, 0.94], ["flower", 0.95, 0.9]], [["출발!", 0.55, 0.94, "#3f9a5a"]]),
      cell("ticket", [[TWINS, "happy", "stand", 0.85], [NURI, "wave", "peek", 0.25]], [["cloud", 0.12, 0.05], ["camera", 0.52, 0.95]]),
      cell("cloud", [[EUNSUNI, "happy", "peek", 0.7], [GEUMDORI, "cool", "peek", 0.42, { edge: "left" }]], [["cherry", 0.95, 0.14], ["basket", 0.1, 0.9]]),
      cell("flower", [[DONGI, "happy", "stand", 0.22]], [["tree", 0.95, 0.84], ["flower", 0.93, 0.08]], [["바람 좋다", 0.42, 0.09, "#3f9a5a"]]),
      cell("wave", [[SUNI, "cheer", "stand", 0.84]], [["cloud", 0.88, 0.04], ["flower", 0.05, 0.94], ["flower", 0.14, 0.96]]),
      cell("arch", [[HERO, "love", "peek", 0.27], [GYEOL, "wink", "peek", 0.75]], [["balloon", 0.05, 0.2], ["camera", 0.5, 0.96]]),
    ],
  },
  {
    id: "booth-face", label: "나도 꿈씨", title: "나도 꿈씨패밀리", paper: ["#fff1b8", "#fff8dc", "dots"], ribbon: "#b79af0", line: INK, scatter: ["star", "smallHeart"],
    single: cell("wave", [[SUNI, "love", "peek", 0.42, { edge: "right" }], [NURI, "happy", "peek", 0.3, { edge: "left" }]], [["camera", 0.9, 0.05], ["star", 0.08, 0.05]]),
    // 얼굴을 넣는 컷입니다. 큰 캐릭터 얼굴 한가운데가 창이 됩니다.
    cells: [
      cell("face", [], [["star", 0.07, 0.86], ["smallHeart", 0.95, 0.2]], [], { face: HERO }),
      cell("face", [], [["heart", 0.94, 0.85], ["star", 0.06, 0.16]], [], { face: SUNI }),
      cell("face", [], [["star", 0.94, 0.16], ["flower", 0.06, 0.86]], [], { face: NURI }),
      cell("face", [], [["heart", 0.06, 0.18], ["star", 0.94, 0.86]], [], { face: DOREU }),
      cell("face", [], [["star", 0.06, 0.86]], [], { face: GEUMDORI }),
      cell("face", [], [["heart", 0.94, 0.86]], [], { face: GYEOL }),
    ],
  },
];

const SIZE = 128;
const FEET = 115;
const makeCanvas = (width, height) => Object.assign(document.createElement("canvas"), { width, height });
const scatterValue = (seed) => { const value = Math.sin(seed * 91.7) * 9631.31; return value - Math.floor(value); };

// ── 컷 창 ──

// 창 안쪽이 1인 표입니다. 테두리와 캐릭터 가리기가 모두 이 표를 봅니다.
function makeMask(box, shape) {
  const { x, y, w, h } = box;
  const isIn = WINDOW_SHAPES[shape](w / 2, h / 2);
  const inside = new Uint8Array(w * h);
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) inside[j * w + i] = isIn(i + 0.5 - w / 2, j + 0.5 - h / 2) ? 1 : 0;
  const at = (px, py) => (px >= x && py >= y && px < x + w && py < y + h ? inside[(py - y) * w + px - x] : 0);
  return { ...box, at };
}

function paintMask(context, mask, grow, color) {
  // 가장자리를 grow 칸 넓혀 칠합니다. 한 줄씩 이어진 칸을 묶어 칠합니다.
  const spread = [];
  for (let dy = -grow; dy <= grow; dy += 1) spread.push([dy, Math.round(Math.sqrt(grow * grow - dy * dy))]);
  context.fillStyle = color;
  for (let y = mask.y; y < mask.y + mask.h; y += 1) {
    let start = -1;
    for (let x = mask.x; x <= mask.x + mask.w; x += 1) {
      const isIn = mask.at(x, y);
      if (isIn && start < 0) start = x;
      if (!isIn && start >= 0) {
        for (const [dy, half] of spread) context.fillRect(start - half, y + dy, x - start + half * 2, 1);
        start = -1;
      }
    }
  }
}

// ── 캐릭터 ──

const resolve = (who, heroes, order) => (who === HERO ? heroes[order % Math.max(1, heroes.length)] || KKUMDORI : who);

// 창 뒤에서 내미는 캐릭터입니다. 창 안에 들어온 만큼만 보이고, 두 손으로 테두리를 잡습니다.
function drawPeek(context, mask, ref, emotion, at, { edge = "bottom", flip = false, depth = 0 }) {
  const face = getFace(ref);
  if (!face) return;
  const turns = { bottom: 0, left: 1, top: 2, right: 3 }[edge];
  const isSide = turns % 2 === 1;
  // 몸 한가운데가 지나는 자리에서 창의 끝을 찾습니다.
  const along = Math.round(isSide ? mask.y + mask.h * at : mask.x + mask.w * at);
  const step = turns === 0 || turns === 3 ? -1 : 1;
  const findEdge = (line) => {
    let spot = isSide ? (step > 0 ? mask.x : mask.x + mask.w - 1) : (step > 0 ? mask.y : mask.y + mask.h - 1);
    const end = isSide ? mask.w : mask.h;
    for (let i = 0; i < end / 2 && !(isSide ? mask.at(spot, line) : mask.at(line, spot)); i += 1) spot += step;
    return spot;
  };
  const { neck, skin } = face.figure;
  const reach = Math.min(94, neck + 10);
  const rim = findEdge(along);
  const layer = makeCanvas(context.canvas.width, context.canvas.height);
  const paint = layer.getContext("2d");
  const place = (target, line, draw) => {
    target.save();
    if (isSide) target.translate(rim + (step < 0 ? 1 : 0), line);
    else target.translate(line, rim + (step < 0 ? 1 : 0));
    target.rotate((turns * Math.PI) / 2);
    draw(target);
    target.restore();
  };
  // 물이 있는 컷에서는 물 위로 얼굴이 다 나오게 올립니다.
  place(paint, along, (target) => drawPose(target, ref, emotion, -SIZE / 2, -reach - depth, flip));
  // 창 밖으로 나간 부분을 지웁니다.
  const image = paint.getImageData(mask.x, mask.y, mask.w, mask.h);
  for (let y = 0; y < mask.h; y += 1) for (let x = 0; x < mask.w; x += 1) if (!mask.at(mask.x + x, mask.y + y)) image.data[(y * mask.w + x) * 4 + 3] = 0;
  paint.clearRect(0, 0, layer.width, layer.height);
  paint.putImageData(image, mask.x, mask.y);
  context.drawImage(layer, 0, 0);
  if (depth > 0) return;
  // 테두리를 잡은 두 손입니다. 창이 둥글면 손도 테두리를 따라갑니다.
  [-27, 27].forEach((offset) => {
    const line = along + offset;
    const hold = findEdge(line);
    const [cx, cy] = isSide ? [hold, line] : [line, hold];
    const [rx, ry] = isSide ? [6, 8] : [8, 6];
    [[skin.line, 1], [skin.base, 0]].forEach(([color, grow]) => {
      context.fillStyle = color;
      for (let y = -ry - grow; y <= ry + grow; y += 1) {
        const half = Math.round((rx + grow) * Math.sqrt(Math.max(0, 1 - (y / (ry + grow + 0.5)) ** 2)));
        context.fillRect(cx - half, cy + y, half * 2 + 1, 1);
      }
    });
  });
}

// ── 얼굴을 넣는 컷 ──

// 두 배로 키우면서 계단진 모서리를 다듬습니다. (Scale2x)
function doubleUp(source) {
  const { width, height } = source;
  const plain = makeCanvas(width, height);
  plain.getContext("2d").drawImage(source, 0, 0);
  const input = new Uint32Array(plain.getContext("2d").getImageData(0, 0, width, height).data.buffer);
  const output = new Uint32Array(width * height * 4);
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : input[y * width + x]);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [p, up, right, left, down] = [at(x, y), at(x, y - 1), at(x + 1, y), at(x - 1, y), at(x, y + 1)];
      const o = (y * width * 2 + x) * 2;
      output[o] = left === up && left !== down && up !== right ? up : p;
      output[o + 1] = up === right && up !== left && right !== down ? right : p;
      output[o + width * 2] = down === left && down !== right && left !== up ? left : p;
      output[o + width * 2 + 1] = right === down && right !== up && down !== left ? right : p;
    }
  }
  const canvas = makeCanvas(width * 2, height * 2);
  canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(output.buffer), width * 2, height * 2), 0, 0);
  return canvas;
}

const heads = new Map();
function getHead(ref) {
  if (!heads.has(ref)) heads.set(ref, doubleUp(doubleUp(getFace(ref).image)));
  return heads.get(ref);
}

const CARDS = ["#d9efff", "#ffe0ea", "#e4f6d4", "#ece2ff", "#ffe6c9", "#dff5f2"];

// 색지 위에 큰 얼굴을 붙이고, 얼굴 자리를 창으로 돌려줍니다.
function drawFaceCell(context, area, ref, theme, index) {
  const face = getFace(ref);
  if (!face) return null;
  const card = makeMask(area, "round");
  paintMask(context, card, 5, "#ffffff");
  paintMask(context, card, 2, theme.line);
  paintMask(context, card, 0, CARDS[index % CARDS.length]);
  const { eyes, neck, skin } = face.figure;
  const eyeY = (eyes[0][1] + eyes[1][1]) / 2 - 2;
  // 머리 위의 별까지 색지 안에 들어오는 크기입니다. 네 배로 키운 그림에서 줄여 씁니다.
  const scale = Math.min(area.w / 78, (area.h - 8) / 76, 4);
  const [cx, cy] = [Math.round(area.x + area.w / 2), Math.round(area.y + 4 + Math.max(eyeY - 15, (area.h / scale) * 0.44) * scale)];
  const layer = makeCanvas(area.w, area.h);
  const paint = layer.getContext("2d");
  paint.drawImage(getHead(ref), Math.round(cx - area.x - 64 * scale), Math.round(cy - area.y - eyeY * scale), Math.round(SIZE * scale), Math.round(SIZE * scale));
  paint.globalCompositeOperation = "destination-in";
  const shape = makeCanvas(area.w, area.h);
  paintMask(shape.getContext("2d"), { ...card, x: 0, y: 0, at: (x, y) => card.at(x + area.x, y + area.y) }, 0, "#000000");
  paint.drawImage(shape, 0, 0);
  context.drawImage(layer, area.x, area.y);
  const [rx, ry] = [Math.round(23 * scale), Math.round(Math.min(18, neck - eyeY - 2) * scale)];
  return { box: { x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2 }, line: skin.line };
}

// ── 글과 소품 ──

/** 글자를 도트로 찍습니다. 번진 가장자리를 없애 캐릭터와 같은 도트로 보이게 합니다. */
function drawWord(context, text, x, y, size, color, outline, grow = 3) {
  const canvas = makeCanvas(Math.ceil(text.length * size * 1.1) + 20, size + 20);
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  paint.font = `700 ${size}px "Galmuri11", "Noto Sans KR", sans-serif`;
  paint.textAlign = "center";
  paint.textBaseline = "middle";
  paint.fillText(text, canvas.width / 2, canvas.height / 2);
  const { data } = paint.getImageData(0, 0, canvas.width, canvas.height);
  const [left, top] = [Math.round(x - canvas.width / 2), Math.round(y - canvas.height / 2)];
  const layers = outline ? [[outline, grow], [color, 0]] : [[color, 0]];
  layers.forEach(([fill, wide]) => {
    context.fillStyle = fill;
    for (let j = 0; j < canvas.height; j += 1) {
      for (let i = 0; i < canvas.width; i += 1) if (data[(j * canvas.width + i) * 4 + 3] > 110) context.fillRect(left + i - wide, top + j - wide, wide * 2 + 1, wide * 2 + 1);
    }
  });
}

function drawProp(context, name, x, y) {
  const picture = getProp(name);
  context.drawImage(picture, Math.round(x - picture.width / 2), Math.round(y - picture.height / 2));
}

function drawTitle(context, theme, x, y) {
  const half = Math.round(theme.title.length * 11.2) + 16;
  // 양 끝이 갈라진 리본입니다.
  [[theme.line, 2], [theme.ribbon, 0]].forEach(([color, grow]) => {
    context.fillStyle = color;
    [-1, 1].forEach((side) => {
      for (let j = -11 - grow; j <= 11 + grow; j += 1) {
        const notch = Math.round((1 - Math.abs(j) / 12) * 8);
        const from = half - 6;
        const width = 22 + grow - Math.max(0, notch);
        context.fillRect(side > 0 ? x + from : x - from - width, y + 5 + j, width, 1);
      }
    });
    context.fillRect(x - half - grow, y - 16 - grow, (half + grow) * 2, 32 + grow * 2);
  });
  context.fillStyle = "rgba(255, 255, 255, 0.35)";
  context.fillRect(x - half, y - 16, half * 2, 3);
  drawWord(context, theme.title, x, y + 1, 22, "#ffffff", theme.line, 2);
}

// ── 한 장 ──

function drawPaper(context, [base, light, pattern]) {
  const { width, height } = context.canvas;
  context.fillStyle = base;
  context.fillRect(0, 0, width, height);
  context.fillStyle = light;
  for (let y = 0; y < height; y += 1) {
    let start = -1;
    for (let x = 0; x <= width; x += 1) {
      const isLight = x < width && PAPERS[pattern](x, y);
      if (isLight && start < 0) start = x;
      if (!isLight && start >= 0) { context.fillRect(start, y, x - start, 1); start = -1; }
    }
  }
}

function drawCell(context, theme, design, area, heroes, heroOrder, index) {
  let window = { x: area.x + 5, y: area.y + 5, w: area.w - 10, h: area.h - 10 };
  let { line } = theme;
  let shape = design.shape;
  if (design.face) {
    const head = drawFaceCell(context, area, resolve(design.face, heroes, heroOrder), theme, index);
    shape = head ? "oval" : "cloud";
    if (head) { window = head.box; line = head.line; }
  }
  const mask = makeMask(window, shape);
  if (!design.face) paintMask(context, mask, 6, "#ffffff");
  paintMask(context, mask, 2, line);
  context.save();
  context.globalCompositeOperation = "destination-out";
  paintMask(context, mask, 0, "#000000");
  context.restore();

  // 창 뒤에서 내미는 캐릭터, 물, 창 앞에 선 캐릭터 순서로 놓습니다.
  const cast = design.cast.map((item) => [resolve(item[0], heroes, heroOrder), ...item.slice(1)]);
  cast.filter((item) => item[2] === "peek").forEach(([ref, emotion, , at, options]) => drawPeek(context, mask, ref, emotion, at, { ...options, depth: design.water && !options?.edge ? Math.round(mask.h * design.water * 0.8) : 0 }));
  if (design.water) {
    const surface = mask.y + mask.h * (1 - design.water);
    for (let y = Math.floor(surface) - 6; y < mask.y + mask.h; y += 1) {
      for (let x = mask.x; x < mask.x + mask.w; x += 1) {
        const depth = y - surface - Math.sin(x / 8) * 2.4;
        if (depth < 0 || !mask.at(x, y)) continue;
        context.fillStyle = depth < 3 ? "#ffffff" : (x + y * 3) % 34 < 9 && y % 7 === 0 ? "#c9f2f7" : "#8fdbe6";
        context.fillRect(x, y, 1, 1);
      }
    }
  }
  const floor = Math.round(design.face ? area.y + area.h : window.y + window.h + 2);
  cast.filter((item) => item[2] === "stand").forEach(([ref, emotion, , at, options]) => {
    const x = Math.round(area.x + area.w * at);
    // 둥근 창에서도 몸이 종이 밖으로 나가지 않게 합니다.
    const left = Math.min(context.canvas.width - 114, Math.max(-14, x - SIZE / 2));
    drawPose(context, ref, emotion, left, floor - FEET, options?.flip);
  });
  design.props.forEach(([name, x, y]) => drawProp(context, name, area.x + area.w * x, area.y + area.h * y));
  design.words.forEach(([text, x, y, color]) => drawWord(context, text, area.x + area.w * x, area.y + area.h * y, 22, color, "#ffffff"));
}

// 빈 종이에만 작은 소품을 흩뿌립니다. 컷과 제목, 아래 글자리는 비워 두고 서로 떨어뜨립니다.
function scatterProps(context, theme, areas, foot) {
  const { width, height } = context.canvas;
  const placed = [];
  for (let i = 0; i < 260 && placed.length < 30; i += 1) {
    const [x, y] = [scatterValue(i + 1) * width, scatterValue(i + 200) * height];
    const isFree = areas.every((area) => x < area.x + 4 || y < area.y + 4 || x > area.x + area.w - 4 || y > area.y + area.h - 4)
      && (y < height - foot || Math.abs(x - width / 2) > 145)
      && placed.every(([px, py]) => Math.hypot(px - x, py - y) > 44);
    if (!isFree) continue;
    drawProp(context, theme.scatter[placed.length % theme.scatter.length], x, y);
    placed.push([x, y]);
  }
}

/** 한 장짜리 프레임의 너비(도트 칸 수)입니다. */
export const SINGLE_WIDTH = 360;
const sheets = new Map();
const SHEET_LIMIT = 16;

/** 캐릭터 그림이나 글꼴을 새로 받았을 때 다시 그리게 한다. */
export const clearBoothSheets = () => sheets.clear();

/**
 * 입력: 프레임의 주제, { layout 컷 틀, aspect 한 장짜리의 가로/세로 비율, heroes 고른 꿈돌이 경로들 }.
 * 출력: 창이 뚫린 도트 캔버스. 사진 위에 그대로 키워 얹는다.
 * 역할: 주제 하나를 어떤 틀에나 맞춰 그린다. 같은 것을 다시 부르면 그려 둔 것을 돌려준다.
 * 호출 예시: getBoothSheet(theme, { layout: "strip4", heroes: ["/assets/ggumdori/bread_lv1_128.png"] })
 */
export function getBoothSheet(theme, { layout, aspect = 0.75, heroes: picked = [] }) {
  // 표정을 그릴 수 없는 옛 꿈돌이는 프레임에 세우지 않습니다.
  const heroes = picked.filter(getFace);
  const key = [theme.id, layout, layout === "single" ? aspect.toFixed(3) : "", ...heroes].join("|");
  const found = sheets.get(key);
  if (found) {
    sheets.delete(key);
    sheets.set(key, found);
    return found;
  }
  const frame = getBoothLayout(layout);
  const [width, height] = frame ? [frame.width, frame.height] : [SINGLE_WIDTH, Math.round(SINGLE_WIDTH / aspect)];
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  const areas = frame
    ? getCellRects({ layout }).map((rect) => ({ x: Math.round(rect.x * width), y: Math.round(rect.y * height), w: Math.round(rect.w * width), h: Math.round(rect.h * height) }))
    : [{ x: 10, y: 46, w: width - 20, h: height - 60 }];
  drawPaper(context, theme.paper);
  scatterProps(context, theme, areas, frame ? frame.foot : 0);
  drawTitle(context, theme, Math.round(width / 2), 24);
  let heroOrder = 0;
  areas.forEach((area, i) => {
    const design = frame ? theme.cells[i] : theme.single;
    drawCell(context, theme, design, area, heroes, heroOrder, i);
    if (design.face === HERO || design.cast.some(([who]) => who === HERO)) heroOrder += 1;
  });
  sheets.set(key, canvas);
  if (sheets.size > SHEET_LIMIT) sheets.delete(sheets.keys().next().value);
  return canvas;
}

/**
 * 입력: 포토부스 프레임, 여러 컷인지 여부.
 * 출력: 그 프레임이 사진에 그리는 국문 글 목록.
 * 역할: 국문을 모르는 사람이 무슨 글이 찍히는지 고르기 전에 알게 한다.
 * 호출 예시: listBoothWords(getFrame("booth-bread").booth, true)
 */
export function listBoothWords(theme, isMany) {
  const cells = isMany ? theme.cells : [theme.single];
  return [...new Set([theme.title, ...cells.flatMap(({ words = [] }) => words.map(([word]) => word))])];
}
