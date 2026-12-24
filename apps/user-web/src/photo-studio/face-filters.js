// @ts-check
// 얼굴에 씌우는 도트 필터입니다. 얼굴 너비를 64칸으로 보고 그려, 얼굴이 멀거나 가까워도 같은 모양으로 붙습니다.
import { getSprite } from "../minigames/art.js";
import { drawSprite, makeCanvas, oval, rect } from "../minigames/pixel.js";
import { getProp } from "./booth-art.js";

/** @typedef {import("./face-pose.js").Pose} Pose */
/**
 * spot 은 얼굴에서 붙일 곳, x·y 는 거기서 그림 한가운데까지의 칸 수입니다. isFlat 이면 고개를 돌린 만큼 좁아지고, isOpen 이면 입을 벌렸을 때만 나옵니다.
 * @typedef {{ art: string, spot: string, x?: number, y?: number, scale?: number, flip?: boolean, isFlat?: boolean, isOpen?: boolean }} Part
 */

const FACE_DOTS = 64;
const INK = "#4f3d63";

function drawStar(c, color, light, cx, cy) {
  const rows = [1, 1, 2, 2, 3, 9, 8, 7, 6, 5, 6, 6, 7];
  rows.forEach((half, i) => rect(c, color, cx - half, cy - 6 + i, half * 2 + 1, 1));
  for (let i = 0; i < 4; i += 1) c.clearRect(cx - i, cy + 3 + i, i * 2 + 1, 1);
  rect(c, light, cx - 2, cy - 2, 3, 2);
}

const drawEar = (skin, inner) => drawSprite(24, 28, (c) => {
  oval(c, skin, 12, 14, 9, 11);
  oval(c, inner, 13, 15, 5, 7);
}, INK);

// 머리에서 휘어 나온 더듬이와 끝에 달린 별입니다.
const drawAntenna = (color, light) => drawSprite(44, 38, (c) => {
  for (let i = 0; i <= 60; i += 1) {
    const angle = (i / 60) * Math.PI * 0.95;
    rect(c, "#9a5b52", 25 + Math.cos(angle) * 11, 22 - Math.sin(angle) * 17 + (i < 12 ? (12 - i) * 1.1 : 0), 3, 3);
  }
  drawStar(c, color, light, 13, 23);
}, INK);

const drawBlush = (color, light) => drawSprite(18, 12, (c) => {
  oval(c, color, 9, 6, 7, 4);
  oval(c, light, 7, 5, 3, 1);
}, "");

/** @type {Record<string, () => HTMLCanvasElement>} */
const ART = {
  peachEar: () => drawEar("#ffc48f", "#ff9f95"),
  pinkEar: () => drawEar("#ffb3c8", "#ff86a6"),
  blueAntenna: () => drawAntenna("#6fa8ee", "#d5e8ff"),
  goldAntenna: () => drawAntenna("#ffd84d", "#fff6c4"),
  blush: () => drawBlush("#ff8f8f", "#ffc1b8"),
  pinkBlush: () => drawBlush("#ff7f9f", "#ffc7d6"),
  bow: () => drawSprite(46, 30, (c) => {
    oval(c, "#8ea6f0", 12, 14, 10, 10); oval(c, "#8ea6f0", 33, 14, 10, 10);
    oval(c, "#b9c8ff", 10, 10, 5, 4); oval(c, "#b9c8ff", 31, 10, 5, 4);
    oval(c, "#6f86d8", 16, 16, 3, 5); oval(c, "#6f86d8", 29, 16, 3, 5);
    oval(c, "#a9baf8", 22.5, 14, 5, 6);
  }, INK),
  bunnyEar: () => drawSprite(28, 58, (c) => {
    oval(c, "#8579d6", 14, 29, 11, 26); oval(c, "#a9a0ee", 12, 24, 6, 17); oval(c, "#cbc5fb", 10, 15, 3, 6);
  }, INK),
  eyeStar: () => drawSprite(38, 38, (c) => {
    const [cx, cy] = [19, 20];
    for (let y = 0; y < 38; y += 1) {
      for (let x = 0; x < 38; x += 1) {
        const angle = Math.atan2(y - cy, x - cx) + Math.PI / 2;
        const slice = (Math.PI * 2) / 5;
        const near = Math.abs((((angle % slice) + slice * 1.5) % slice) - slice / 2);
        // 가운데를 비워 눈이 별 속에서 보이게 합니다.
        const reach = 8.2 / Math.cos(slice / 2 - near) + (1 - near / (slice / 2)) * 8.6;
        const far = Math.hypot(x - cx, (y - cy) * 1);
        if (far < reach && Math.hypot((x - cx) / 8.5, (y - cy) / 5.5) > 1) rect(c, far > reach - 2.5 ? "#6fa8ee" : "#9cc7fb", x, y, 1, 1);
      }
    }
  }, INK),
  explorerHat: () => drawSprite(100, 52, (c) => {
    oval(c, "#a8713f", 50, 40, 47, 8); oval(c, "#c48a50", 50, 38, 45, 6);
    oval(c, "#c48a50", 50, 22, 27, 18); rect(c, "#c48a50", 23, 22, 55, 16);
    oval(c, "#dba869", 41, 14, 12, 7); rect(c, "#a8713f", 47, 5, 7, 10);
    rect(c, "#6b4a3a", 23, 30, 55, 7);
    oval(c, "#ffd84d", 50, 33, 6, 6); oval(c, "#fffbe6", 50, 33, 4, 4); rect(c, "#e2675f", 50, 30, 1, 4); rect(c, "#5a7fc4", 50, 34, 1, 3);
    oval(c, "#ff7fa3", 77, 18, 3, 11); oval(c, "#ffc7d6", 77, 14, 1, 6);
  }, INK),
  gat: () => drawSprite(116, 58, (c) => {
    oval(c, "#3c3346", 58, 46, 55, 8); oval(c, "#554962", 58, 44, 52, 5);
    for (let y = 0; y < 38; y += 1) rect(c, "#3c3346", 36 - y * 0.12, 5 + y, 44 + y * 0.24, 1);
    rect(c, "#554962", 41, 8, 6, 28); rect(c, "#2b2434", 32, 36, 52, 6);
  }, "#241d2e"),
  beads: () => drawSprite(12, 62, (c) => {
    for (let i = 0; i < 9; i += 1) oval(c, i % 3 === 2 ? "#e2675f" : i % 3 ? "#ffd27a" : "#8fd0c4", 6, 5 + i * 6.4, 2, 2);
  }, "#3c3346"),
  soboroHat: () => drawSprite(84, 44, (c) => {
    oval(c, "#d99648", 42, 26, 39, 15); oval(c, "#eab566", 42, 20, 36, 15); oval(c, "#f6cd86", 34, 13, 20, 7);
    // 소보로 알갱이는 늘 같은 자리에 놓입니다.
    for (let i = 0; i < 74; i += 1) {
      const angle = i * 2.4;
      const far = Math.sqrt(i / 74);
      rect(c, ["#ffe2a6", "#c77f35", "#f9d795"][i % 3], 41 + Math.cos(angle) * far * 34, 20 + Math.sin(angle) * far * 13, i % 4 ? 3 : 4, 2);
    }
  }, "#8a5427"),
  crumbs: () => drawSprite(16, 12, (c) => {
    [[2, 3], [8, 2], [5, 7], [11, 7]].forEach(([x, y]) => rect(c, "#eab566", x, y, 3, 2));
  }, "#a8713f"),
  sheepTowel: () => drawSprite(120, 46, (c) => {
    // 양옆을 동그랗게 만 찜질방 수건입니다.
    oval(c, "#fffaf2", 60, 27, 42, 14); rect(c, "#fffaf2", 22, 28, 77, 13);
    [[16, 26], [103, 26]].forEach(([x, y]) => {
      oval(c, "#fffaf2", x, y, 14, 15); oval(c, "#ecdcd6", x, y, 10, 11); oval(c, "#fffaf2", x, y, 7, 8); oval(c, "#ecdcd6", x, y, 3, 4);
    });
    rect(c, "#ff9dbb", 32, 32, 57, 3); rect(c, "#ff9dbb", 32, 37, 57, 1);
  }, INK),
  whiteHair: () => drawSprite(112, 86, (c) => {
    // 삐죽삐죽 뻗친 흰 머리입니다. 아래쪽 가운데는 얼굴이 보이게 비웁니다.
    for (let i = 0; i <= 14; i += 1) {
      const angle = Math.PI * (1.12 - (i / 14) * 1.24);
      const reach = i % 2 ? 50 : 41;
      for (let far = 24; far < reach; far += 1) {
        const wide = Math.max(1, (reach - far) * 0.55);
        oval(c, far > reach - 9 ? "#dfe6f2" : "#ffffff", 56 + Math.cos(angle) * far, 54 - Math.sin(angle) * far * 0.98, wide, wide);
      }
    }
    c.globalCompositeOperation = "destination-out";
    oval(c, "#000000", 56, 70, 30, 36);
    c.globalCompositeOperation = "source-over";
  }, "#7f8aa5"),
  roundGlasses: () => drawSprite(72, 26, (c) => {
    [18, 53].forEach((x) => { oval(c, "#5a6b8c", x, 13, 12, 11); c.globalCompositeOperation = "destination-out"; oval(c, "#000000", x, 13, 9, 8); c.globalCompositeOperation = "source-over"; });
    rect(c, "#5a6b8c", 30, 10, 12, 3); rect(c, "#5a6b8c", 1, 10, 6, 3); rect(c, "#5a6b8c", 65, 10, 6, 3);
    [[12, 8], [47, 8]].forEach(([x, y]) => { rect(c, "#ffffff", x, y, 3, 2); rect(c, "#ffffff", x - 1, y + 2, 2, 2); });
  }, ""),
  mustache: () => drawSprite(44, 16, (c) => {
    oval(c, "#ffffff", 14, 8, 11, 5); oval(c, "#ffffff", 29, 8, 11, 5); rect(c, "#dfe6f2", 8, 11, 28, 1);
  }, "#7f8aa5"),
  helmet: () => {
    const size = 132;
    return drawSprite(size, size, (c) => {
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const far = Math.hypot(x - 65.5, y - 65.5);
          if (far < 63 && far > 50) rect(c, far > 59 ? "#d5dcec" : far > 54 ? "#ffffff" : "#b9a7f0", x, y, 1, 1);
        }
      }
      // 유리에 비친 빛입니다.
      for (let i = 0; i < 26; i += 1) { const angle = Math.PI * (1.1 + i * 0.011); rect(c, "#ffffff", 65 + Math.cos(angle) * 44, 65 + Math.sin(angle) * 44, 4, 3); }
      rect(c, "#ff9dbb", 2, 56, 9, 20); rect(c, "#ff9dbb", 121, 56, 9, 20);
    }, INK);
  },
  sunglasses: () => drawSprite(76, 26, (c) => {
    rect(c, "#2b2434", 2, 4, 72, 5);
    [[6, 0], [42, 0]].forEach(([x]) => {
      rect(c, "#2b2434", x, 5, 28, 12); rect(c, "#2b2434", x + 3, 17, 22, 3); rect(c, "#2b2434", x + 6, 20, 15, 2);
      [[4, 0], [8, 0], [6, 1]].forEach(([dx, dy]) => rect(c, "#ffffff", x + dx, 8 + dy * 3, 3, 3));
      rect(c, "#6fa8ee", x + 14, 14, 8, 3);
    });
  }, ""),
};

const both = (art, spot, x, y, more = {}) => [
  { art, spot: `left${spot}`, x: -x, y, ...more }, { art, spot: `right${spot}`, x, y, flip: true, ...more },
];

/** @type {{ id: string, label: string, hint?: string, parts: Part[] }[]} */
export const FACE_FILTERS = [
  { id: "none", label: "없음", parts: [] },
  { id: "ggumdori", label: "꿈돌이", parts: [...both("peachEar", "Ear", 4, -26), ...both("blush", "Cheek", 2, 0), { art: "blueAntenna", spot: "head", x: -8, y: -30 }] },
  { id: "suni", label: "꿈순이", parts: [...both("pinkEar", "Ear", 4, -26), ...both("pinkBlush", "Cheek", 2, 0), { art: "goldAntenna", spot: "head", x: 10, y: -30, flip: true }, { art: "bow", spot: "head", x: -20, y: -12 }] },
  { id: "mongmong", label: "몽몽", parts: [{ art: "bunnyEar", spot: "head", x: -17, y: -36 }, { art: "bunnyEar", spot: "head", x: 17, y: -36, flip: true }, { art: "eyeStar", spot: "leftEye", isFlat: true }, ...both("pinkBlush", "Cheek", 2, 2)] },
  { id: "explorer", label: "모험가", parts: [{ art: "explorerHat", spot: "head", y: -16 }] },
  { id: "gat", label: "선비", parts: [...both("beads", "Ear", 0, 30), { art: "gat", spot: "head", y: -20 }] },
  { id: "bread", label: "소보로빵", hint: "입을 크게 벌려 보세요. 빵이 나와요.", parts: [{ art: "soboroHat", spot: "head", y: -13 }, ...both("crumbs", "Cheek", 0, 6), { art: "soboro", spot: "mouth", y: 6, scale: 0.7, isOpen: true }] },
  { id: "spa", label: "양머리 수건", hint: "입을 크게 벌려 보세요. 달걀이 나와요.", parts: [...both("pinkBlush", "Cheek", 2, 0), { art: "sheepTowel", spot: "head", y: -15 }, { art: "egg", spot: "mouth", y: 6, isOpen: true }] },
  { id: "scientist", label: "과학자", parts: [{ art: "whiteHair", spot: "eyes", y: -16 }, { art: "roundGlasses", spot: "eyes", y: 1, isFlat: true }, { art: "mustache", spot: "mouth", y: -10, isFlat: true }] },
  { id: "space", label: "우주 헬멧", parts: [{ art: "helmet", spot: "center", y: -6 }, { art: "spark", spot: "rightEar", x: 26, y: -44 }] },
  { id: "sunglasses", label: "도트 선글라스", parts: [{ art: "sunglasses", spot: "eyes", y: 3, isFlat: true }] },
];

export const getFaceFilter = (id) => FACE_FILTERS.find((filter) => filter.id === id) || FACE_FILTERS[0];

/** @type {Map<string, HTMLCanvasElement>} */
const cache = new Map();
function getArt(name) {
  // 빵과 달걀은 미니 게임과 포토부스에 있는 그림을 함께 씁니다.
  if (!cache.has(name)) cache.set(name, ART[name] ? ART[name]() : name === "soboro" ? getSprite(name) : getProp(name));
  return /** @type {HTMLCanvasElement} */ (cache.get(name));
}

/**
 * 입력: 캔버스, 필터 이름, 얼굴 자리들, 얼굴 자리의 기준이 되는 너비와 높이.
 * 출력: 없음.
 * 역할: 얼굴마다 필터를 그린다. 뒤에 있는 작은 얼굴부터 그려 앞사람의 모자가 가려지지 않게 한다.
 * 호출 예시: drawFaceFilter(context, "ggumdori", poses, canvas.width, canvas.height)
 * @param {CanvasRenderingContext2D} context
 * @param {string} id
 * @param {Pose[]} poses
 * @param {number} width
 * @param {number} height
 */
export function drawFaceFilter(context, id, poses, width, height) {
  const { parts } = getFaceFilter(id);
  if (parts.length === 0) return;
  context.save();
  context.imageSmoothingEnabled = false;
  [...poses].sort((a, b) => a.size - b.size).forEach((pose) => {
    const dot = (pose.size * width) / FACE_DOTS;
    parts.forEach(({ art, spot, x = 0, y = 0, scale = 1, flip, isFlat, isOpen }) => {
      if (isOpen && !pose.isOpen) return;
      const picture = getArt(art);
      const place = pose.spots[spot];
      context.save();
      context.translate(place.x * width, place.y * height);
      context.rotate(pose.angle);
      context.scale(dot, dot);
      context.translate(x, y);
      context.scale((flip ? -1 : 1) * (isFlat ? pose.turn : 1) * scale, scale);
      context.drawImage(picture, -picture.width / 2, -picture.height / 2);
      context.restore();
    });
  });
  context.restore();
}

// 고르기 단추에 쓰는 얼굴입니다. 누구의 얼굴도 아닌 도트 그림입니다.
/** @type {Pose} */
const SAMPLE_POSE = {
  size: 0.42, angle: 0, turn: 1, isOpen: false,
  spots: {
    head: { x: 0.5, y: 0.44 }, eyes: { x: 0.5, y: 0.6 }, leftEye: { x: 0.4, y: 0.6 }, nose: { x: 0.5, y: 0.68 }, mouth: { x: 0.5, y: 0.77 }, center: { x: 0.5, y: 0.65 },
    leftEar: { x: 0.29, y: 0.62 }, rightEar: { x: 0.71, y: 0.62 }, leftCheek: { x: 0.38, y: 0.71 }, rightCheek: { x: 0.62, y: 0.71 },
  },
};

/** 고르기 단추에 필터를 쓴 얼굴을 그린다. */
export function drawFaceSample(context, id, size) {
  const face = makeCanvas(64, 64);
  const c = /** @type {CanvasRenderingContext2D} */ (face.getContext("2d"));
  rect(c, "#cfe3f2", 0, 0, 64, 64);
  oval(c, "#6b4a3a", 32, 36, 16, 17); rect(c, "#6b4a3a", 16, 36, 33, 14);
  oval(c, "#ffdcc2", 32, 41, 13, 15);
  rect(c, "#6b4a3a", 20, 27, 25, 5);
  rect(c, INK, 25, 37, 2, 4); rect(c, INK, 38, 37, 2, 4);
  rect(c, "#d6596a", 29, 48, 7, 3);
  context.save();
  context.imageSmoothingEnabled = false;
  // 작은 단추에서도 무엇인지 보이게 얼굴 둘레를 키웁니다.
  context.translate(size * 0.5, size * 0.56);
  context.scale(1.25, 1.25);
  context.translate(-size * 0.5, -size * 0.56);
  context.drawImage(face, 0, 0, size, size);
  drawFaceFilter(context, id, [SAMPLE_POSE], size, size);
  context.restore();
}
