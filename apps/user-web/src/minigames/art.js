// 미니 게임에 나오는 그림을 도트로 그리는 파일입니다. 이미지 파일 없이 코드로 만들고 한 번만 그려 둡니다.
// 도트 한 칸은 꿈돌이와 같은 CSS 1px 입니다.
import { createGgumdoriSprite, getFaceRef } from "../ggumdori-sprite.js";

const LINE = "#6b4a5c";
const DEFAULT_FIGURE = "/assets/ggumdori/default-1.gif";
const HELMET_FIGURE = "/assets/ggumdori/tashu_lv1_128.png";

// 시간대별 풀밭·길·물 색입니다. 배경 장면(pixel-world.js)의 시간대와 맞춥니다.
export const PALETTES = {
  day: {
    sky: ["#7cc6f5", "#93d2f8", "#aee0fb", "#cdeefd"], grass: ["#a9e2b4", "#9bd9a9"], blade: "#7fc995", road: ["#f6dcbf", "#f0d2b2"],
    edge: "#ffffff", water: ["#68bfe0", "#7fcdea"], bank: "#83cf8f",
  },
  sunset: {
    sky: ["#b89ae6", "#d3a8e8", "#f3b3d0", "#ffcfc0"], grass: ["#bcd6a4", "#b0cb9a"], blade: "#98b98a", road: ["#f7d3bd", "#efc6b0"],
    edge: "#fff4e0", water: ["#c79ad6", "#d9abd9"], bank: "#a3c293",
  },
  night: {
    sky: ["#3a3f80", "#474a8c", "#5c5ba4", "#7c72bd"], grass: ["#5b8f98", "#53858f"], blade: "#457582", road: ["#9c93bd", "#9087b3"],
    edge: "#e6def8", water: ["#4659a6", "#5267b4"], bank: "#4c7d8b",
  },
};

export function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function rect(context, color, x, y, w, h) {
  context.fillStyle = color;
  context.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** 가장자리가 번지지 않게 한 줄씩 채우는 타원입니다. */
export function oval(context, color, cx, cy, rx, ry) {
  context.fillStyle = color;
  for (let y = -Math.floor(ry); y <= Math.floor(ry); y += 1) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.4) ** 2))));
    context.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2 + 1, 1);
  }
}

/** 칠한 곳의 바깥 한 칸을 선으로 두릅니다. */
function addOutline(canvas, color = LINE) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  const { data } = context.getImageData(0, 0, width, height);
  const filled = (x, y) => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] > 0;
  context.fillStyle = color;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) {
        context.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}

function drawArt(context, rows, colors, left, top, scale = 1) {
  rows.forEach((row, y) => [...row].forEach((key, x) => {
    if (key !== ".") rect(context, colors[key], left + x * scale, top + y * scale, scale, scale);
  }));
}

function draw(width, height, paint, line = LINE) {
  const canvas = makeCanvas(width, height);
  paint(canvas.getContext("2d"));
  return line ? addOutline(canvas, line) : canvas;
}

// 꿈돌이와 같은 눈입니다. 두더지도 같은 세계의 친구로 보이게 합니다.
const INK = { "#": "#33262e", l: "#6d4d5c", w: "#ffffff" };
const EYES = {
  open: [".###.", "#ww##", "#ww##", "#w###", "#####", "#####", "#####", "#####", "##ll#", "#lll#", ".###."],
  dizzy: ["#.....#", "##...##", ".##.##.", "..###..", ".##.##.", "##...##", "#.....#"],
};
function eye(context, kind, cx, cy) {
  const rows = EYES[kind];
  drawArt(context, rows, INK, cx - (rows[0].length >> 1), cy - (rows.length >> 1));
}

const FURS = {
  mole: { base: "#c99b80", shade: "#b18069", light: "#dcb49b", muzzle: "#f6dfca" },
  gold: { base: "#ffd76e", shade: "#efb64c", light: "#ffeca8", muzzle: "#fff6d8" },
};

/** 두더지 한 마리입니다. kind: mole·helmet·cracked·gold, isHit: 맞은 표정 */
function drawMole(kind, isHit) {
  const fur = FURS[kind === "gold" ? "gold" : "mole"];
  return draw(80, 96, (c) => {
    // 귀와 몸통
    oval(c, fur.shade, 15, 26, 7, 7);
    oval(c, fur.shade, 65, 26, 7, 7);
    oval(c, "#ffb3c4", 15, 27, 3, 3);
    oval(c, "#ffb3c4", 65, 27, 3, 3);
    oval(c, fur.shade, 40, 42, 30, 32);
    rect(c, fur.shade, 10, 42, 61, 52);
    oval(c, fur.base, 38, 40, 28, 29);
    rect(c, fur.base, 10, 42, 56, 52);
    oval(c, fur.light, 30, 20, 9, 4);
    // 볼·주둥이·코
    oval(c, "#ff9f9a", 19, 53, 6, 4);
    oval(c, "#ff9f9a", 61, 53, 6, 4);
    oval(c, fur.muzzle, 40, 57, 15, 11);
    oval(c, "#e8697f", 40, 50, 6, 4);
    rect(c, "#ffc0cc", 37, 48, 3, 2);
    if (isHit) {
      oval(c, "#8d4a5a", 40, 62, 4, 4);
      oval(c, "#ff9aa8", 40, 64, 3, 2);
    } else {
      rect(c, LINE, 40, 55, 1, 5);
      rect(c, LINE, 36, 60, 9, 1);
      rect(c, "#ffffff", 37, 61, 3, 5);
      rect(c, "#ffffff", 41, 61, 3, 5);
    }
    eye(c, isHit ? "dizzy" : "open", 27, 41);
    eye(c, isHit ? "dizzy" : "open", 53, 41);
    // 앞발
    [16, 64].forEach((x) => {
      oval(c, fur.muzzle, x, 82, 9, 8);
      rect(c, LINE, x - 4, 76, 1, 5);
      rect(c, LINE, x, 75, 1, 5);
      rect(c, LINE, x + 4, 76, 1, 5);
    });
    if (kind === "helmet" || kind === "cracked") {
      // 공사장 안전모입니다. 한 번 맞으면 금이 갑니다.
      oval(c, "#f2b544", 40, 24, 27, 20);
      oval(c, "#ffd35c", 38, 22, 24, 17);
      rect(c, "#ffe99a", 24, 12, 8, 3);
      rect(c, "#f2b544", 36, 4, 9, 22);
      rect(c, "#ffd35c", 37, 4, 5, 22);
      rect(c, LINE, 9, 27, 63, 1);
      rect(c, "#ffd35c", 8, 28, 65, 5);
      rect(c, "#f2b544", 8, 32, 65, 2);
      rect(c, LINE, 9, 34, 63, 1);
      if (kind === "cracked") {
        [[50, 8], [48, 11], [51, 14], [49, 17], [53, 20], [55, 15]].forEach(([x, y]) => rect(c, LINE, x, y, 2, 3));
      }
    }
  });
}

/** 뿅망치입니다. */
const drawHammer = () => draw(84, 64, (c) => {
  rect(c, "#ffd35c", 40, 27, 42, 9);
  rect(c, "#f2b544", 40, 33, 42, 3);
  rect(c, "#ff8fa3", 10, 4, 26, 56);
  rect(c, "#ffb3c4", 12, 6, 5, 52);
  [16, 30, 44].forEach((y) => rect(c, "#d8607a", 10, y, 26, 3));
  rect(c, "#7fb0ee", 5, 1, 36, 8);
  rect(c, "#7fb0ee", 5, 55, 36, 8);
  rect(c, "#d3eaff", 7, 2, 32, 2);
});

/** 튀김소보로입니다. */
const drawBread = () => draw(40, 34, (c) => {
  oval(c, "#c97f45", 20, 18, 17, 13);
  oval(c, "#e5a35c", 19, 16, 16, 11);
  [[9, 14], [15, 9], [22, 8], [29, 12], [13, 18], [20, 15], [27, 19], [18, 23], [32, 17], [10, 21]].forEach(([x, y], i) => {
    oval(c, i % 3 ? "#f6c67c" : "#ffdf9f", x, y, 3, 2);
    rect(c, "#b96f3a", x - 1, y + 3, 4, 1);
  });
});

const HEART = [".rr.rr.", "rwrrrrr", "rrrrrrr", "rrrrrrr", ".rrrrd.", "..rrd..", "...d..."];
const drawHeart = (isFull = true) => draw(30, 30, (c) => drawArt(
  c, HEART, isFull ? { r: "#ff7f9c", w: "#ffffff", d: "#d8607a" } : { r: "#d8cdeb", w: "#ece6f7", d: "#c3b6dc" }, 1, 1, 4,
));

const drawCone = () => draw(54, 58, (c) => {
  oval(c, "#d9603f", 27, 50, 25, 6);
  rect(c, "#ff8a5c", 4, 44, 46, 6);
  for (let y = 0; y < 44; y += 1) {
    const half = 4 + Math.round(y * 0.34);
    const isBand = (y > 13 && y < 22) || (y > 31 && y < 39);
    rect(c, isBand ? "#ffffff" : "#ff8a5c", 27 - half, y + 3, half * 2, 1);
    rect(c, isBand ? "#dcd4ec" : "#e56f45", 27 + Math.round(half * 0.35), y + 3, half * 0.65, 1);
  }
});

const drawBarricade = () => draw(98, 60, (c) => {
  [14, 78].forEach((x) => {
    rect(c, "#8f86a8", x, 6, 6, 50);
    rect(c, "#c9c2dc", x, 6, 2, 50);
    rect(c, "#8f86a8", x - 7, 52, 20, 5);
  });
  [10, 31].forEach((top) => {
    rect(c, "#ffffff", 2, top, 94, 14);
    for (let i = -1; i < 6; i += 1) {
      for (let y = 0; y < 14; y += 1) {
        const x = Math.max(2, 2 + i * 20 + y);
        const end = Math.min(96, 12 + i * 20 + y);
        if (end > x) rect(c, "#ff7f7a", x, top + y, end - x, 1);
      }
    }
    rect(c, "rgba(93, 76, 128, 0.2)", 2, top + 11, 94, 3);
  });
  [17, 81].forEach((x) => { oval(c, "#ffd35c", x, 5, 4, 4); rect(c, "#fff6d8", x - 2, 3, 2, 2); });
});

const drawPuddle = () => draw(86, 28, (c) => {
  oval(c, "#5fa8dc", 42, 14, 40, 11);
  oval(c, "#5fa8dc", 60, 18, 23, 8);
  oval(c, "#8ccbf0", 40, 13, 34, 8);
  rect(c, "#d9f2ff", 20, 9, 18, 2);
  rect(c, "#d9f2ff", 42, 9, 5, 2);
  rect(c, "#d9f2ff", 52, 17, 14, 2);
}, "#4b86bd");

const drawRock = () => draw(72, 46, (c) => {
  oval(c, "#9088ab", 36, 30, 33, 14);
  oval(c, "#9088ab", 31, 20, 21, 17);
  oval(c, "#b7afd0", 28, 18, 16, 12);
  oval(c, "#b7afd0", 48, 27, 14, 7);
  oval(c, "#d8d1ea", 23, 13, 7, 4);
  rect(c, "#8dd2a0", 6, 38, 9, 5);
  rect(c, "#8dd2a0", 54, 39, 12, 4);
});

// 길가의 벚나무·나무·가로등입니다.
const drawTree = (dark, base, light) => draw(96, 128, (c) => {
  rect(c, "#a87c6a", 42, 78, 12, 48);
  rect(c, "#8a6157", 49, 78, 5, 48);
  [[48, 48, 40, 34], [24, 58, 22, 20], [72, 60, 22, 20]].forEach(([x, y, rx, ry]) => oval(c, dark, x, y, rx, ry));
  [[42, 40, 32, 26], [22, 52, 17, 14], [66, 52, 18, 13]].forEach(([x, y, rx, ry]) => oval(c, base, x, y, rx, ry));
  [[32, 28, 13, 7], [58, 34, 9, 5], [18, 47, 7, 4], [68, 47, 7, 4]].forEach(([x, y, rx, ry]) => oval(c, light, x, y, rx, ry));
  [[60, 66], [34, 70], [48, 58], [80, 66], [26, 64]].forEach(([x, y]) => rect(c, base, x, y, 5, 3));
});

const drawLamp = () => draw(40, 132, (c) => {
  rect(c, "#8f86a8", 17, 22, 6, 106);
  rect(c, "#c9c2dc", 17, 22, 2, 106);
  rect(c, "#8f86a8", 11, 124, 18, 6);
  rect(c, "#7f6bc4", 8, 18, 24, 5);
  oval(c, "#ffe89a", 20, 11, 10, 8);
  rect(c, "#ffffff", 14, 6, 5, 4);
});

/** 구간을 지날 때 통과하는 아치입니다. 엑스포다리의 붉고 푸른 두 아치를 닮았습니다. */
const drawGate = () => draw(400, 190, (c) => {
  for (let i = 0; i <= 200; i += 1) {
    const angle = (i / 200) * Math.PI;
    const x = 200 - Math.cos(angle) * 188;
    const y = 184 - Math.sin(angle) * 168;
    rect(c, "#8dbdf0", x - 6, y + 9, 12, 9);
    rect(c, "#ff8f8a", x - 6, y - 3, 12, 11);
    rect(c, "#ffc0b8", x - 6, y - 3, 12, 3);
  }
  rect(c, "#7f6bc4", 96, 22, 208, 34);
  rect(c, "#a592e0", 96, 22, 208, 4);
  for (let i = 0; i < 9; i += 1) rect(c, i % 2 ? "#ffe08a" : "#ffb7cb", 108 + i * 22, 34, 12, 12);
});

/** 두더지가 나오는 흙구멍입니다. back 은 구멍, front 는 앞쪽 흙더미입니다. */
function drawHole(part) {
  return draw(120, 60, (c) => {
    if (part === "back") {
      oval(c, "#b98f72", 60, 30, 56, 24);
      oval(c, "#d3ab8b", 57, 27, 52, 20);
      oval(c, "#5b4256", 60, 28, 44, 15);
      oval(c, "#43304a", 60, 31, 40, 11);
    } else {
      for (let x = 14; x <= 106; x += 1) {
        const edge = Math.sqrt(Math.max(0, 1 - ((x - 60) / 45) ** 2));
        const top = 28 + Math.round(15 * edge);
        const bottom = 30 + Math.round(24 * Math.sqrt(Math.max(0, 1 - ((x - 60) / 57) ** 2)));
        rect(c, "#d3ab8b", x, top, 1, bottom - top);
        rect(c, "#e6c3a4", x, top, 1, 2);
        rect(c, "#b98f72", x, bottom - 4, 1, 4);
      }
      [[30, 47], [48, 51], [76, 50], [92, 44]].forEach(([x, y]) => rect(c, "#a57a60", x, y, 4, 2));
    }
  }, part === "back" ? "#8a6157" : "");
}

/** 구멍 안쪽만 남기는 가림판입니다. 발밑이 땅 위로 보이지 않게 합니다. */
const drawHoleMask = () => draw(120, 180, (c) => {
  rect(c, "#000000", 0, 0, 120, 148);
  oval(c, "#000000", 60, 148, 44, 15);
}, "");

const RECIPES = {
  mole: () => drawMole("mole"), moleHit: () => drawMole("mole", true),
  helmet: () => drawMole("helmet"), helmetHit: () => drawMole("cracked", true), cracked: () => drawMole("cracked"),
  gold: () => drawMole("gold"), goldHit: () => drawMole("gold", true),
  hammer: drawHammer, bread: drawBread, heart: drawHeart, heartEmpty: () => drawHeart(false),
  cone: drawCone, barricade: drawBarricade, puddle: drawPuddle, rock: drawRock,
  cherry: () => drawTree("#f292b4", "#ffb3cb", "#ffd9e4"), tree: () => drawTree("#5fb884", "#82d19a", "#b4ebb0"),
  lamp: drawLamp, gate: drawGate, holeBack: () => drawHole("back"), holeFront: () => drawHole("front"), holeMask: drawHoleMask,
};
const cache = new Map();

/** 이름으로 그림을 꺼냅니다. 처음 쓸 때 한 번만 그립니다. */
export function getSprite(name) {
  if (!cache.has(name)) cache.set(name, RECIPES[name]());
  return cache.get(name);
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });
}


/** 두더지 사이에 끼어 있는 대표 캐릭터입니다. { calm, hurt } 두 표정을 돌려줍니다. */
export async function loadFriend(ref) {
  const canvas = document.createElement("canvas");
  const sprite = createGgumdoriSprite(canvas);
  sprite.setStill(true);
  if (!await sprite.setFigure(ref)) await sprite.setFigure(DEFAULT_FIGURE);
  const copy = () => draw(128, 128, (c) => c.drawImage(canvas, 0, 0), "");
  const calm = copy();
  sprite.play("sad");
  const hurt = copy();
  sprite.destroy();
  return { calm, hurt };
}

// 가장 넓게 칠해진 색을 살색으로 봅니다. 캐릭터마다 색이 달라도 이름을 적어 두지 않아도 됩니다.
function getSkin(context) {
  const { data } = context.getImageData(44, 34, 40, 30);
  const counts = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]) {
      const key = data.slice(i, i + 3).join();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  const [color] = [...counts].sort((a, b) => b[1] - a[1])[0] || ["255,200,151"];
  return [...color.split(",").map(Number), 255];
}

// 목이 없고 몸이 넓은 캐릭터는 머리만 떼어 낼 수 없습니다. 목 높이의 폭으로 알아봅니다.
function isRound(image) {
  const canvas = makeCanvas(128, 128);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 84, 128, 1);
  let width = 0;
  for (let x = 0; x < 128; x += 1) if (data[x * 4 + 3]) width += 1;
  return width > 64;
}

/** 타슈를 탄 대표 캐릭터의 뒷모습입니다. 페달을 밟는 네 장을 돌려줍니다. */
export async function loadRider(ref) {
  // 모자가 없는 기본 꿈돌이에게는 안전모를 씌웁니다. 바탕 그림이 없는 캐릭터도 이 모습으로 대신합니다.
  const helmet = getFaceRef(HELMET_FIGURE);
  const plain = getFaceRef(DEFAULT_FIGURE);
  const face = getFaceRef(ref) || plain;
  const needsHelmet = face === plain || face.includes("/tashu_");
  const [image, cap] = await Promise.all([
    loadImage(needsHelmet ? plain : face).catch(() => loadImage(plain)),
    needsHelmet ? loadImage(face === plain ? helmet : face) : null,
  ]);

  // 옷과 소품이 붙은 꿈돌이가 아니면서 몸이 둥근 캐릭터는 짐받이에 앉아 이쪽을 봅니다.
  const isCostume = needsHelmet || /_lv\d/.test(face);
  const passenger = !isCostume && isRound(image) ? (await loadFriend(ref)).calm : null;
  let skin;
  // 앞모습에서 볼을 지우고 배를 가리면 뒷모습이 됩니다.
  const back = draw(128, 128, (c) => {
    // 손에 든 소품은 빼고 머리와 모자만 씁니다. 소품이 없는 캐릭터는 늘어진 귀까지 살립니다.
    c.drawImage(image, 0, 0, 128, isCostume ? 70 : 84, 0, 0, 128, isCostume ? 70 : 84);
    if (isCostume) c.drawImage(image, 32, 70, 65, 14, 32, 70, 65, 14);
    skin = getSkin(c);
    [36, 73].forEach((left) => {
      const pixels = c.getImageData(left, 62, 19, 14);
      const { data } = pixels;
      for (let i = 0; i < data.length; i += 4) {
        const distance = Math.abs(data[i] - skin[0]) + Math.abs(data[i + 1] - skin[1]) + Math.abs(data[i + 2] - skin[2]);
        if (data[i + 3] && distance < 130) data.set(skin, i);
      }
      c.putImageData(pixels, left, 62);
    });
    // 수염이나 턱끈처럼 얼굴 앞에만 있는 것도 가립니다.
    oval(c, `rgb(${skin.slice(0, 3).join()})`, 64, 69, 26, 11);
    // 타슈 꿈돌이 그림에는 옆모습 자전거가 붙어 있어 안전모만 가져옵니다.
    if (cap) c.drawImage(cap, 32, 0, 64, 52, 32, 0, 64, 52);
  }, "");
  const tone = (rate) => `rgb(${skin.slice(0, 3).map((value) => Math.round(value * rate)).join()})`;
  const [base, shade, line] = [tone(1), tone(0.88), tone(0.55)];

  return [0, 1, 2, 3].map((frame) => draw(128, 150, (c) => {
    const pedal = [8, 0, -8, 0][frame];
    // 손잡이
    rect(c, "#5a5470", 28, 88, 72, 4);
    [24, 94].forEach((x) => { rect(c, "#33262e", x, 86, 11, 8); rect(c, "#6d6088", x + 1, 87, 9, 2); });
    // 뒷바퀴와 흙받이
    oval(c, "#3f3358", 64, 124, 8, 24);
    oval(c, "#8f86a8", 64, 124, 4, 19);
    oval(c, "#3f3358", 64, 124, 2, 15);
    // 다리: 한쪽이 올라가면 다른 쪽이 내려갑니다.
    (passenger ? [] : [[46, pedal], [82, -pedal]]).forEach(([x, drop]) => {
      oval(c, line, x, 112 + drop / 2, 10, 14);
      oval(c, base, x, 112 + drop / 2, 9, 13);
      rect(c, "#5a5470", x - 10, 129 + drop, 20, 4);
      oval(c, line, x, 126 + drop, 11, 6);
      oval(c, shade, x, 126 + drop, 10, 5);
    });
    rect(c, "#4fae7b", 57, 96, 15, 26);
    rect(c, "#86d8a4", 59, 96, 4, 26);
    // 반사등과 번호판
    rect(c, "#ffffff", 55, 108, 19, 9);
    rect(c, "#4fae7b", 58, 111, 13, 3);
    oval(c, "#ff5f6d", 64, 122, 4, 3);
    rect(c, "#ffc0c8", 62, 120, 3, 2);
    if (passenger) {
      rect(c, "#5a5470", 40, 102, 48, 5);
      c.drawImage(passenger, 0, -10);
      return;
    }
    // 몸통과 안장
    oval(c, line, 64, 92, 21, 15);
    oval(c, base, 64, 92, 20, 14);
    oval(c, shade, 64, 101, 15, 5);
    [[40, 86], [88, 86]].forEach(([x, y]) => { oval(c, line, x, y, 9, 7); oval(c, base, x, y, 8, 6); });
    oval(c, "#5a5470", 64, 104, 13, 5);
    oval(c, "#7d7598", 63, 102, 10, 2);
    c.drawImage(back, 0, 0);
  }, ""));
}

const DIGITS = {
  0: "755557", 1: "262227", 2: "717447", 3: "717117", 4: "555711", 5: "747117", 6: "747557", 7: "711222", 8: "757557", 9: "755717",
  "+": "002720", "-": "000700", x: "005250",
};
/** 3x6 도트 숫자로 점수를 적습니다. */
export function drawNumber(context, text, cx, cy, color, scale = 3) {
  const width = text.length * 4 * scale - scale;
  const paint = (dx, dy, fill) => [...text].forEach((key, i) => [...(DIGITS[key] || "000000")].forEach((bits, y) => {
    for (let x = 0; x < 3; x += 1) {
      if (Number(bits) & (4 >> x)) rect(context, fill, cx - width / 2 + (i * 4 + x) * scale + dx, cy + y * scale + dy, scale, scale);
    }
  }));
  [[-2, 0], [2, 0], [0, -2], [0, 2], [2, 2], [-2, 2]].forEach(([dx, dy]) => paint(dx, dy, "#4a3a70"));
  paint(0, 0, color);
}

/** 대전 풍경 층을 받습니다. 없으면 하늘만 그립니다. */
export async function loadScene(time) {
  const [back, clouds] = await Promise.all(["back", "clouds"].map((layer) =>
    loadImage(`/assets/scene/daejeon-${time}-${layer}.png`).catch(() => null)));
  return { back, clouds, palette: PALETTES[time] };
}

/** 하늘·구름·도시를 그립니다. ground 는 풀밭이 시작되는 높이, camera 는 장면 원본의 왼쪽 끝입니다. */
export function drawScene(context, scene, width, ground, camera, now) {
  const { palette } = scene;
  const bandHeight = ground / 4;
  palette.sky.forEach((color, i) => rect(context, color, 0, Math.floor(i * bandHeight), width, Math.ceil(bandHeight) + 1));
  if (scene.clouds) {
    for (let i = 0; i < 4; i += 1) {
      const span = width + 160;
      const x = ((i * 137 + (now / 1000) * (3 + i)) % span) - 140;
      context.drawImage(scene.clouds, i * 64, 0, 64, 20, Math.round(x), Math.round(ground * 0.22 + (i % 3) * 22), 128, 40);
    }
  }
  if (scene.back) {
    // 장면 원본에서 풀밭이 시작되는 줄이 107 입니다.
    const left = Math.max(0, Math.min(400 - width / 2, camera));
    context.drawImage(scene.back, left, 0, width / 2, 107, 0, Math.round(ground - 214), width, 214);
  }
}
