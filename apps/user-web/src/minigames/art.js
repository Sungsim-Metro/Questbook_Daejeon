// 미니 게임에 나오는 그림을 도트로 그리는 파일입니다. 이미지 파일 없이 코드로 만들고 한 번만 그려 둡니다.
// 도트 한 칸은 꿈돌이와 같은 CSS 1px 입니다.
import { FAMILY_FIGURES } from "../family-figures.js";
import { createGgumdoriSprite, getFaceRef } from "../ggumdori-sprite.js";
import { CAMERA_ART } from "./camera-art.js";
import { DRUM_ART } from "./drums.js";
import { LANDMARK_ART } from "./landmarks.js";
import { FOOD_ART, PLACE_ART } from "./daejeon-art.js";
import { drawSprite, makeCanvas, oval, rect } from "./pixel.js";

export { drawSprite, makeCanvas, oval, rect };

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

function drawArt(context, rows, colors, left, top, scale = 1) {
  rows.forEach((row, y) => [...row].forEach((key, x) => {
    if (key !== ".") rect(context, colors[key], left + x * scale, top + y * scale, scale, scale);
  }));
}

// 꿈돌이와 같은 눈입니다. 다른 동물도 같은 세계의 친구로 보이게 합니다.
const INK = { "#": "#33262e", l: "#6d4d5c", w: "#ffffff" };
const EYES = {
  open: [".###.", "#ww##", "#ww##", "#w###", "#####", "#####", "#####", "#####", "##ll#", "#lll#", ".###."],
};
function eye(context, kind, cx, cy) {
  const rows = EYES[kind];
  drawArt(context, rows, INK, cx - (rows[0].length >> 1), cy - (rows.length >> 1));
}

const HEART = [".rr.rr.", "rwrrrrr", "rrrrrrr", "rrrrrrr", ".rrrrd.", "..rrd..", "...d..."];
const drawHeart = (isFull = true) => drawSprite(30, 30, (c) => drawArt(
  c, HEART, isFull ? { r: "#ff7f9c", w: "#ffffff", d: "#d8607a" } : { r: "#d8cdeb", w: "#ece6f7", d: "#c3b6dc" }, 1, 1, 4,
));

const drawCone = () => drawSprite(54, 58, (c) => {
  oval(c, "#d9603f", 27, 50, 25, 6);
  rect(c, "#ff8a5c", 4, 44, 46, 6);
  for (let y = 0; y < 44; y += 1) {
    const half = 4 + Math.round(y * 0.34);
    const isBand = (y > 13 && y < 22) || (y > 31 && y < 39);
    rect(c, isBand ? "#ffffff" : "#ff8a5c", 27 - half, y + 3, half * 2, 1);
    rect(c, isBand ? "#dcd4ec" : "#e56f45", 27 + Math.round(half * 0.35), y + 3, half * 0.65, 1);
  }
});

const drawBarricade = () => drawSprite(98, 60, (c) => {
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

const drawPuddle = () => drawSprite(86, 28, (c) => {
  oval(c, "#5fa8dc", 42, 14, 40, 11);
  oval(c, "#5fa8dc", 60, 18, 23, 8);
  oval(c, "#8ccbf0", 40, 13, 34, 8);
  rect(c, "#d9f2ff", 20, 9, 18, 2);
  rect(c, "#d9f2ff", 42, 9, 5, 2);
  rect(c, "#d9f2ff", 52, 17, 14, 2);
}, "#4b86bd");

const drawRock = () => drawSprite(72, 46, (c) => {
  oval(c, "#9088ab", 36, 30, 33, 14);
  oval(c, "#9088ab", 31, 20, 21, 17);
  oval(c, "#b7afd0", 28, 18, 16, 12);
  oval(c, "#b7afd0", 48, 27, 14, 7);
  oval(c, "#d8d1ea", 23, 13, 7, 4);
  rect(c, "#8dd2a0", 6, 38, 9, 5);
  rect(c, "#8dd2a0", 54, 39, 12, 4);
});

// 길가의 벚나무·나무·가로등입니다.
const drawTree = (dark, base, light) => drawSprite(96, 128, (c) => {
  rect(c, "#a87c6a", 42, 78, 12, 48);
  rect(c, "#8a6157", 49, 78, 5, 48);
  [[48, 48, 40, 34], [24, 58, 22, 20], [72, 60, 22, 20]].forEach(([x, y, rx, ry]) => oval(c, dark, x, y, rx, ry));
  [[42, 40, 32, 26], [22, 52, 17, 14], [66, 52, 18, 13]].forEach(([x, y, rx, ry]) => oval(c, base, x, y, rx, ry));
  [[32, 28, 13, 7], [58, 34, 9, 5], [18, 47, 7, 4], [68, 47, 7, 4]].forEach(([x, y, rx, ry]) => oval(c, light, x, y, rx, ry));
  [[60, 66], [34, 70], [48, 58], [80, 66], [26, 64]].forEach(([x, y]) => rect(c, base, x, y, 5, 3));
});

const drawLamp = () => drawSprite(40, 132, (c) => {
  rect(c, "#8f86a8", 17, 22, 6, 106);
  rect(c, "#c9c2dc", 17, 22, 2, 106);
  rect(c, "#8f86a8", 11, 124, 18, 6);
  rect(c, "#7f6bc4", 8, 18, 24, 5);
  oval(c, "#ffe89a", 20, 11, 10, 8);
  rect(c, "#ffffff", 14, 6, 5, 4);
});

/** 구간을 지날 때 통과하는 아치입니다. 현판의 이름은 tashu.js 가 적습니다. 엑스포다리의 붉고 푸른 두 아치를 닮았습니다. */
const drawGate = () => drawSprite(400, 190, (c) => {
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
});

/** 유성온천의 돌 족욕탕입니다. back 은 물, front 는 앞쪽 돌입니다. */
function drawBath(part) {
  return drawSprite(120, 60, (c) => {
    if (part === "back") {
      oval(c, "#a79fc0", 60, 30, 56, 24);
      oval(c, "#cfc8e2", 57, 27, 52, 20);
      oval(c, "#4fb3c9", 60, 28, 44, 15);
      oval(c, "#7fd4e0", 60, 31, 40, 11);
      [[34, 30, 14], [66, 34, 18], [52, 26, 8]].forEach(([x, y, w]) => rect(c, "#d9f7f8", x, y, w, 2));
    } else {
      for (let x = 14; x <= 106; x += 1) {
        const edge = Math.sqrt(Math.max(0, 1 - ((x - 60) / 45) ** 2));
        const top = 28 + Math.round(15 * edge);
        const bottom = 30 + Math.round(24 * Math.sqrt(Math.max(0, 1 - ((x - 60) / 57) ** 2)));
        rect(c, "#cfc8e2", x, top, 1, bottom - top);
        rect(c, "#eae5f5", x, top, 1, 2);
        rect(c, "#a79fc0", x, bottom - 4, 1, 4);
      }
      [28, 46, 64, 82, 98].forEach((x) => rect(c, "#a79fc0", x, 40 - Math.abs(x - 60) / 8 + 3, 2, 9));
    }
  }, part === "back" ? "#6d6088" : "");
}

/** 사진기 화면 모서리입니다. 누른 자리에서 찰칵합니다. */
const drawFrame = () => drawSprite(96, 96, (c) => {
  [[0, 0, 1, 1], [95, 0, -1, 1], [0, 95, 1, -1], [95, 95, -1, -1]].forEach(([x, y, dx, dy]) => {
    for (let i = 1; i < 24; i += 1) {
      rect(c, "#ffffff", x + dx * i, y + dy, 1, 1);
      rect(c, "#ffffff", x + dx * i, y + dy * 2, 1, 1);
      rect(c, "#ffffff", x + dx * i, y + dy * 3, 1, 1);
      rect(c, "#ffffff", x + dx, y + dy * i, 1, 1);
      rect(c, "#ffffff", x + dx * 2, y + dy * i, 1, 1);
      rect(c, "#ffffff", x + dx * 3, y + dy * i, 1, 1);
    }
  });
}, "#4a3a70");

/** 머리에 얹는 양머리 수건입니다. */
const drawTowel = () => drawSprite(76, 32, (c) => {
  oval(c, "#ffffff", 38, 20, 28, 10);
  [10, 66].forEach((x) => { oval(c, "#ffffff", x, 18, 9, 9); oval(c, "#ffc0cc", x, 18, 5, 5); oval(c, "#ffffff", x, 18, 2, 2); });
  rect(c, "#ffc0cc", 16, 22, 45, 2);
});

/** 온천에 뜬 금빛 오리입니다. */
const drawDuck = () => drawSprite(80, 90, (c) => {
  oval(c, "#efb64c", 40, 62, 32, 24);
  oval(c, "#ffd76e", 38, 58, 30, 21);
  oval(c, "#efb64c", 40, 28, 22, 20);
  oval(c, "#ffd76e", 38, 26, 20, 18);
  oval(c, "#fff3b8", 30, 15, 7, 4);
  oval(c, "#ff8a5c", 40, 36, 10, 4);
  rect(c, "#d9603f", 32, 36, 17, 1);
  eye(c, "open", 28, 26);
  eye(c, "open", 52, 26);
  oval(c, "#ff9f9a", 20, 34, 4, 3);
  oval(c, "#ff9f9a", 60, 34, 4, 3);
  oval(c, "#efb64c", 14, 58, 8, 12);
  oval(c, "#efb64c", 66, 58, 8, 12);
});

/** 구멍 안쪽만 남기는 가림판입니다. 발밑이 땅 위로 보이지 않게 합니다. */
const drawHoleMask = () => drawSprite(120, 180, (c) => {
  rect(c, "#000000", 0, 0, 120, 148);
  oval(c, "#000000", 60, 148, 44, 15);
}, "");

/** 글꼴에 없는 조작 아이콘입니다. #을 2px 점으로 찍습니다. */
const drawIcon = (rows) => {
  const canvas = makeCanvas(rows[0].length * 2, rows.length * 2);
  const c = canvas.getContext("2d");
  rows.forEach((row, y) => [...row].forEach((dot, x) => { if (dot === "#") rect(c, "#4a3a70", x * 2, y * 2, 2, 2); }));
  return canvas;
};
const ICON_TURN = ["...####..#..", "..######.##.", ".##...#####.", "##.....####.", "##....#####.", "##..........", "##........##", ".##......##.", "..########..", "...######..."];
const ICON_DROP = ["....##....", "....##....", "....##....", ".########.", "..######..", "...####...", "....##....", "..........", "##########", "##########"];
const ICON_FRIENDS = ["..##....##..", ".####..####.", ".####..####.", "..##....##..", ".####..####.", "############", "############"];
const ICON_SLIDE = ["..#......#..", ".##......##.", "############", "############", ".##......##.", "..#......#.."];

const RECIPES = {
  iconTurn: () => drawIcon(ICON_TURN), iconDrop: () => drawIcon(ICON_DROP), iconSlide: () => drawIcon(ICON_SLIDE), iconFriends: () => drawIcon(ICON_FRIENDS),
  duck: drawDuck, towel: drawTowel, frame: drawFrame, heart: drawHeart, heartEmpty: () => drawHeart(false),
  cone: drawCone, barricade: drawBarricade, puddle: drawPuddle, rock: drawRock,
  cherry: () => drawTree("#f292b4", "#ffb3cb", "#ffd9e4"), tree: () => drawTree("#5fb884", "#82d19a", "#b4ebb0"),
  lamp: drawLamp, gate: drawGate, bathBack: () => drawBath("back"), bathFront: () => drawBath("front"), bathMask: drawHoleMask,
  ...FOOD_ART, ...PLACE_ART, ...LANDMARK_ART, ...DRUM_ART, ...CAMERA_ART,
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


/**
 * 입력: 캐릭터 그림 경로, 표정 이름들.
 * 출력: { calm, 표정이름... } 멈춘 그림들.
 * 역할: 도감과 같은 코드로 표정을 그려, 캐릭터 그림이 바뀌어도 게임에 그대로 반영되게 한다.
 * 호출 예시: const { calm, happy } = await loadFriend(ref, ["happy"])
 */
export async function loadFriend(ref, emotions = []) {
  const canvas = document.createElement("canvas");
  const sprite = createGgumdoriSprite(canvas);
  sprite.setStill(true);
  if (!await sprite.setFigure(ref)) await sprite.setFigure(DEFAULT_FIGURE);
  const copy = () => drawSprite(128, 128, (c) => c.drawImage(canvas, 0, 0), "");
  const pictures = { calm: copy() };
  emotions.forEach((name) => { sprite.play(name); pictures[name] = copy(); });
  sprite.destroy();
  return pictures;
}

/** 꿈씨패밀리의 그림 경로입니다. 이름은 도감 자료에서 가져옵니다. */
export const FAMILY_REFS = Object.keys(FAMILY_FIGURES).map((name) => `/assets/ggumdori/${name}_128.png`);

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
  const back = drawSprite(128, 128, (c) => {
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

  return [0, 1, 2, 3].map((frame) => drawSprite(128, 150, (c) => {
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
