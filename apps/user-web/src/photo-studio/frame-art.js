// 프레임에 들어가는 작은 기호, 풍경, 오려 내는 모양, 화면 틀입니다. frames.js 가 골라 씁니다.
// 좌표는 모두 도트 단위입니다. 너비는 늘 200칸이고 높이는 사진 비율에 따라 달라집니다.
import { drawMark } from "../ggumdori-sprite.js";

const COLUMNS = 200;

const ART_COLORS = {
  k: "#5d4c80", w: "#ffffff", y: "#ffd84d", p: "#ff9dbb", d: "#e0688f", r: "#e2603c", o: "#f59a3c", b: "#cfe6ff", s: "#ffb02e",
};
const ART = {
  star: ["....y....", "...yyy...", "yyyywyyyy", ".yyyyyyy.", "..yyyyy..", ".yyy.yyy.", ".yy...yy."],
  petal: [".pp.pp.", "ppppppp", "ppwpwpp", ".ppdpp.", "ppwpwpp", "ppp.ppp", ".p...p."],
  leaf: ["...r...", ".r.r.r.", ".rrorr.", "rrororr", ".rrorr.", "..ror..", "...o..."],
  snow: ["...w...", ".w.w.w.", "..www..", "wwwbwww", "..www..", ".w.w.w.", "...w..."],
  sun: ["s..s..s", ".syyys.", ".yyyyy.", "syywyys", ".yyyyy.", ".syyys.", "s..s..s"],
};

/** 기호 하나를 가운데 자리에 그린다. 꿈돌이와 함께 쓰는 기호와 이 파일의 기호를 모두 쓸 수 있다. */
export function paintMark(context, name, x, y, scale) {
  const rows = ART[name];
  if (!rows) {
    drawMark(context, name, x, y, scale);
    return;
  }
  const [left, top] = [x - (rows[0].length * scale) / 2, y - (rows.length * scale) / 2];
  rows.forEach((row, j) => [...row].forEach((key, i) => {
    if (key === ".") return;
    context.fillStyle = ART_COLORS[key];
    // 이웃한 도트 사이에 틈이 보이지 않게 조금 겹칩니다.
    context.fillRect(left + i * scale, top + j * scale, scale * 1.04, scale * 1.04);
  }));
}

// 도트 좌표로 네모를 칠하는 붓입니다. 양 끝을 반올림해 이웃한 네모가 정확히 맞닿습니다.
function makeBrush(context, dot) {
  return (color, x, y, w, h) => {
    const [left, top] = [Math.round(x * dot), Math.round(y * dot)];
    context.fillStyle = color;
    context.fillRect(left, top, Math.round((x + w) * dot) - left, Math.round((y + h) * dot) - top);
  };
}

// 늘 같은 자리에 흩뿌리는 0~1 사이의 값입니다. 미리보기와 저장본의 모양이 같아야 합니다.
const scatter = (seed) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

// 물결 한 줄입니다. top 아래를 끝까지 칠합니다.
function wave(brush, color, top, rows, size, length, shift) {
  for (let x = 0; x < COLUMNS; x += 2) {
    const y = Math.round(top + Math.sin(((x + shift) / length) * Math.PI * 2) * size);
    brush(color, x, y, 2, rows - y);
  }
}

// 초록색 타슈 자전거입니다. 
const BIKE = [
  "............kkkk......................", "..............kk....kkkkk.............", "..............gg....k.................", "..............gg....gg................",
  "..............ggggggggg...............", "............ggggggggggg...............", "............gg.gg....ggg..............", "...kkkkk...gg...gg..gg.gg..kkkkk......",
  ".kk.....kkgg....gg.gg...gkk.....kk....", ".k......wkg......ggg.....kgw.....k....", "k......w.gk......ggg....k..gw.....k...", "k.......gkkkkkkkkkkk....k...k.....k...",
  "k.....w..wk......kkk....k..w.w....k...", ".k...w...k.........k.....k......wk....", ".kk.....kk..........k....kk.....kk....", "...kkkkk...................kkkkk......",
];
const BIKE_COLORS = { k: "#4a3f63", g: "#2fa56b", w: "#ffffff" };
function drawBike(brush, left, top) {
  BIKE.forEach((row, y) => [...row].forEach((key, x) => { if (key !== ".") brush(BIKE_COLORS[key], left + x * 1.25, top + y * 1.25, 1.25, 1.25); }));
}

/** 사진 아래에 까는 풍경입니다. */
export const SCENES = {
  // 한빛탑과 엑스포다리가 켜진 밤입니다.
  expo(context, width, height, dot) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    const ground = rows - 12;
    [[4, 18, 12], [24, 26, 13], [41, 15, 14], [146, 20, 14], [163, 30, 13], [180, 17, 16]].forEach(([x, tall, wide], i) => {
      brush("#262858", x, ground - tall, wide, tall);
      for (let y = 3; y < tall - 2; y += 5) {
        for (let w = 2; w < wide - 2; w += 4) if (scatter(x + y * 3 + w * 7 + i) > 0.4) brush("#ffd97a", x + w, ground - tall + y, 2, 2);
      }
    });
    // 한빛탑: 넓은 받침에서 뾰족하게 올라가고 가운데에 전망대가 있습니다.
    for (let y = 0; y < 52; y += 1) {
      const half = y < 16 ? 1 : 1.5 + ((y - 16) / 36) ** 2 * 7;
      brush(y % 6 < 1 ? "#ffe9a8" : "#eef0ff", 74 - half, ground - 52 + y, half * 2, 1);
    }
    brush("#ff8fae", 64, ground - 34, 20, 3);
    brush("#ffe9a8", 62, ground - 31, 24, 3);
    brush("#c9cdf2", 66, ground - 28, 16, 2);
    brush("#ff6b7d", 73, ground - 56, 2, 4);
    // 엑스포다리의 빨강과 파랑 두 아치입니다.
    [["#ff7a6b", 92, 20], ["#6fb6ff", 104, 16]].forEach(([color, left, tall]) => {
      for (let i = 0; i <= 38; i += 1) {
        const y = ground - 4 - Math.sin((i / 38) * Math.PI) * tall;
        brush(color, left + i, y, 1.5, 3);
        if (i % 5 === 2) brush("#8f94cf", left + i, y + 3, 1, ground - 4 - y - 3);
      }
    });
    brush("#eef0ff", 88, ground - 4, 58, 3);
    brush("#23265c", 0, ground, COLUMNS, rows - ground);
    // 물에 비친 불빛입니다.
    for (let i = 0; i < 26; i += 1) brush(["#ffd97a", "#ff9d92", "#8cc4ff"][i % 3], scatter(i + 3) * 190 + 2, ground + 2 + Math.floor(scatter(i + 40) * 4) * 2, 6, 1);
  },
  ride(context, width, height, dot, drawPicture) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    [[20, 6, 26], [92, 4, 22], [152, 7, 30]].forEach(([x, y, w]) => {
      brush("#ffffff", x, y + 3, w, 5);
      brush("#ffffff", x + 5, y, w - 12, 4);
    });
    wave(brush, "#8bd19b", rows - 24, rows, 3, 100, 10);
    wave(brush, "#6fc086", rows - 17, rows, 2, 66, 30);
    brush("#f6dcbf", 0, rows - 12, COLUMNS, 9);
    for (let x = 4; x < COLUMNS; x += 16) brush("#ffffff", x, rows - 8, 8, 1.5);
    for (let i = 0; i < 16; i += 1) brush(["#ffffff", "#ffd84d", "#ff9dbb"][i % 3], scatter(i + 9) * 196, rows - 15 + (i % 2) * 13, 2, 2);
    drawBike(brush, 22, rows - 30);
    drawPicture(context, "tree", 176 * dot, height - 32 * dot, 44 * dot);
  },
  spa(context, width, height, dot, drawPicture) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    wave(brush, "#ffffff", rows - 21, rows, 1.5, 40, 0);
    wave(brush, "#86d3e6", rows - 19, rows, 1.5, 40, 0);
    wave(brush, "#68bfe0", rows - 10, rows, 1, 28, 12);
    // 피어오르는 김입니다.
    [[22, 0], [98, 5], [150, 2]].forEach(([x, lift]) => {
      for (let y = 0; y < 22; y += 1) brush("rgba(255, 255, 255, 0.85)", x + Math.round(Math.sin(y / 3.2) * 3), rows - 27 - lift - y, 3, 1);
    });
    drawPicture(context, "duck", 58 * dot, height - 21 * dot, 26 * dot);
    drawPicture(context, "duck", 176 * dot, height - 18 * dot, 20 * dot);
  },
  petals(context, width, height, dot) {
    const rows = height / dot;
    // 위쪽 모서리에서 뻗은 가지와 흩날리는 꽃잎입니다.
    const brush = makeBrush(context, dot);
    [1, -1].forEach((side) => {
      const at = (x) => (side > 0 ? x : COLUMNS - x - 4);
      for (let i = 0; i < 44; i += 1) brush("#8a5a4a", at(i), 9 + Math.round(Math.sin(i / 7) * 3), 4, i < 24 ? 3 : 2);
      for (let i = 0; i < 34; i += 1) brush("#8a5a4a", at(8 + Math.round(Math.sin(i / 6) * 2)), i, 3, 1);
      [[8, 8], [20, 13], [30, 6], [42, 12], [11, 22], [6, 34], [24, 3]].forEach(([x, y]) => paintMark(context, "petal", (at(x) + 2) * dot, y * dot, dot * 1.5));
    });
    for (let i = 0; i < 12; i += 1) {
      const isLeft = i % 2 === 0;
      brush(i % 3 ? "#ffb3cb" : "#ffffff", isLeft ? 10 + scatter(i) * 14 : 176 + scatter(i) * 14, rows * (0.3 + 0.055 * i), 3, 2);
    }
  },
  waves(context, width, height, dot, drawPicture) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    wave(brush, "#ffffff", rows - 25, rows, 3, 50, 0);
    wave(brush, "#5cbfe6", rows - 22, rows, 3, 50, 0);
    wave(brush, "#ffffff", rows - 15, rows, 2, 40, 14);
    wave(brush, "#3a9fd4", rows - 13, rows, 2, 40, 14);
    wave(brush, "#ffe6ad", rows - 5, rows, 1, 66, 0);
    drawPicture(context, "duck", 160 * dot, height - 27 * dot, 28 * dot);
  },
  leaves(context, width, height, dot) {
    const rows = height / dot;
    // 바닥에 쌓인 낙엽입니다. 가장자리로 갈수록 높이 쌓입니다.
    for (let i = 0; i < 46; i += 1) {
      const x = (i / 45) * COLUMNS;
      const pile = 5 + 14 * Math.abs(x / 100 - 1) ** 2;
      paintMark(context, "leaf", x * dot, (rows - 3 - scatter(i + 5) * pile) * dot, dot * (1.2 + scatter(i) * 0.7));
    }
    for (let i = 0; i < 8; i += 1) paintMark(context, "leaf", (i % 2 ? 186 - scatter(i) * 8 : 14 + scatter(i) * 8) * dot, rows * (0.12 + i * 0.09) * dot, dot * 1.2);
  },
  snow(context, width, height, dot) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    // 위에는 고드름, 아래에는 쌓인 눈입니다.
    brush("#ffffff", 0, 0, COLUMNS, 6);
    for (let x = 0; x < COLUMNS; x += 8) {
      const long = 4 + Math.round(scatter(x + 2) * 9);
      for (let y = 0; y < long; y += 1) brush("#ffffff", x + (y / long) * 3, 6 + y, 6 * (1 - y / long) + 1, 1);
    }
    wave(brush, "#dbe8ff", rows - 17, rows, 3, 100, 60);
    wave(brush, "#ffffff", rows - 13, rows, 3, 66, 0);
    // 눈사람입니다.
    const disc = (color, cx, cy, r) => {
      for (let y = -r; y <= r; y += 1) {
        const half = Math.round(Math.sqrt(r * r - y * y + r * 0.5));
        brush(color, cx - half, cy + y, half * 2 + 1, 1);
      }
    };
    disc("#7f98cc", 172, rows - 18, 12);
    disc("#7f98cc", 172, rows - 34, 9);
    disc("#ffffff", 172, rows - 18, 11);
    disc("#ffffff", 172, rows - 34, 8);
    brush("#e2607d", 164, rows - 28, 18, 3);
    brush("#e2607d", 176, rows - 26, 4, 8);
    [[168, -37], [175, -37]].forEach(([x, y]) => brush("#3f3358", x, rows + y, 2, 3));
    brush("#f59a3c", 171, rows - 33, 5, 2);
    for (let i = 0; i < 14; i += 1) brush("#ffffff", i % 2 ? 180 + scatter(i) * 14 : 6 + scatter(i) * 14, rows * (0.15 + i * 0.05), 2, 2);
  },
};

const isInHeart = (x, y) => {
  const [a, b] = [x * 1.2, -y * 1.2 + 0.12];
  return (a * a + b * b - 1) ** 3 - a * a * b ** 3 <= 0;
};
// 가운데 타원 둘레에 동그라미 열 개를 붙인 뭉게구름입니다.
const PUFFS = Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * Math.PI * 2) * 0.7, Math.sin((i / 10) * Math.PI * 2) * 0.72]);
const isInCloud = (x, y) => x * x + y * y < 0.56 || PUFFS.some(([cx, cy]) => (x - cx) ** 2 + (y - cy) ** 2 <= 0.086);

// isIn 이 참인 곳만 사진이 보입니다. 가장자리에 흰 선을 두르고, 바깥 전체를 현재 경로로 남깁니다.
function cutOut(isIn, stretch) {
  return (context, width, height, dot, lineColor) => {
    const step = 2;
    const rows = height / dot;
    // 세로로 긴 사진에서는 모양도 조금 길어져 사진이 더 많이 보입니다.
    const half = 96;
    const tall = Math.min(rows / 2 - 4, half * stretch);
    const line = 3 / half;
    const brush = makeBrush(context, dot);
    const outside = [];
    for (let y = 0; y < rows; y += step) {
      const v = (y + 1 - rows / 2) / tall;
      let start = -1;
      for (let x = 0; x <= COLUMNS; x += step) {
        const u = (x + 1 - COLUMNS / 2) / half;
        const isOut = x < COLUMNS && !isIn(u, v);
        if (isOut && start < 0) start = x;
        if (!isOut && start >= 0) { outside.push([start, y, x - start]); start = -1; }
        if (!isOut && x < COLUMNS && ![[line, 0], [-line, 0], [0, line], [0, -line]].every(([i, j]) => isIn(u + i, v + j))) brush(lineColor, x, y, step, step);
      }
    }
    context.beginPath();
    outside.forEach(([x, y, w]) => {
      const [left, top] = [Math.round(x * dot), Math.round(y * dot)];
      context.rect(left, top, Math.round((x + w) * dot) - left, Math.round((y + step) * dot) - top);
    });
  };
}

/** 사진을 오려 내는 모양입니다. */
export const SHAPES = { heart: cutOut(isInHeart, 1.25), cloud: cutOut(isInCloud, 1.3) };

// 안쪽 네모만 비우고 둘레를 칠합니다. sides 는 [위, 오른쪽, 아래, 왼쪽] 두께입니다.
function border(brush, color, rows, [top, right, bottom, left]) {
  brush(color, 0, 0, COLUMNS, top);
  brush(color, 0, rows - bottom, COLUMNS, bottom);
  brush(color, 0, top, left, rows - top - bottom);
  brush(color, COLUMNS - right, top, right, rows - top - bottom);
}

function outline(brush, color, x, y, w, h, line = 1.5) {
  brush(color, x, y, w, line);
  brush(color, x, y + h - line, w, line);
  brush(color, x, y, line, h);
  brush(color, x + w - line, y, line, h);
}

function write(context, text, x, y, size, color, align = "center") {
  context.font = `700 ${size}px "Galmuri11", sans-serif`;
  context.textAlign = align;
  context.textBaseline = "middle";
  context.fillStyle = color;
  context.fillText(text, x, y);
}

/** 사진을 담는 화면 틀입니다. */
export const WINDOWS = {
  stamp(context, width, height, dot, { colors }) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    border(brush, colors[0], rows, [13, 13, 13, 13]);
    outline(brush, colors[2], 12, 12, 176, rows - 24, 1);
    // 우표 둘레의 구멍입니다. 바탕을 비우지 않고 어두운 종이색을 채워 어느 사진에서나 우표로 보입니다.
    const holes = (length) => {
      const count = Math.round(length / 10);
      return Array.from({ length: count }, (_, i) => ((i + 0.5) * length) / count);
    };
    const hole = (x, y) => { brush("#8f7f9f", x - 2.5, y - 1.5, 5, 3); brush("#8f7f9f", x - 1.5, y - 2.5, 3, 5); };
    holes(COLUMNS).forEach((x) => { hole(x, 0); hole(x, rows); });
    holes(rows).forEach((y) => { hole(0, y); hole(COLUMNS, y); });
    // 오른쪽 위에 찍힌 물결 소인입니다.
    for (let line = 0; line < 4; line += 1) {
      for (let x = 0; x < 44; x += 1) brush("rgba(194, 64, 95, 0.8)", 150 + x, 24 + line * 5 + Math.round(Math.sin(x / 4) * 1.5), 1, 1.2);
    }
    write(context, "DAEJEON", 17 * dot, height - 6.5 * dot, dot * 7.5, "#7d6a55", "left");
    write(context, "QUESTBOOK", width - 17 * dot, height - 6.5 * dot, dot * 7.5, "#7d6a55", "right");
  },
  console(context, width, height, dot, { colors }) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    const foot = 50;
    border(brush, colors[0], rows, [16, 14, foot, 14]);
    brush("#b5ebdc", 0, 0, COLUMNS, 3);
    brush("#69b9a4", 0, rows - 4, COLUMNS, 4);
    // 화면 둘레의 짙은 테입니다.
    outline(brush, colors[2], 9, 11, 182, rows - foot - 6, 5);
    brush("#ff7fa3", 12, 4, 4, 4);
    write(context, "QUESTBOOK DAEJEON", width / 2, 6 * dot, dot * 7, colors[2]);
    const top = rows - 38;
    brush(colors[2], 26, top + 9, 28, 10);
    brush(colors[2], 35, top, 10, 28);
    brush("#6a5c8c", 38, top + 12, 4, 4);
    const pad = (color, x, y) => {
      brush(colors[2], x - 8, y - 6, 16, 12); brush(colors[2], x - 6, y - 8, 12, 16);
      brush(color, x - 6, y - 5, 12, 10); brush(color, x - 5, y - 6, 10, 12);
      brush("rgba(255, 255, 255, 0.7)", x - 4, y - 4, 3, 2);
    };
    pad("#ff7fa3", 172, top + 8);
    pad("#ffd84d", 150, top + 18);
    [84, 104].forEach((x) => { brush(colors[2], x, top + 20, 14, 5); brush("#6a5c8c", x + 1, top + 21, 12, 2); });
  },
  quest(context, width, height, dot, { colors }) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    border(brush, colors[0], rows, [6, 6, 6, 6]);
    outline(brush, colors[2], 3, 3, 194, rows - 6, 1.5);
    // 꿈돌이가 서는 아래쪽을 피해 위쪽에 대화 상자를 둡니다.
    brush(colors[0], 10, 10, 180, 36);
    brush("#fff8e6", 13, 13, 174, 30);
    outline(brush, colors[2], 14.5, 14.5, 171, 27, 1.5);
    write(context, "QUEST CLEAR!", width / 2, 24 * dot, dot * 13, "#5d4c80");
    write(context, "DAEJEON  +100 EXP", width / 2, 35 * dot, dot * 7, "#e0688f");
    [30, 170].forEach((x) => paintMark(context, "star", x * dot, 28 * dot, dot * 2.2));
    // 대화 상자 아래의 체력 칸입니다.
    brush(colors[0], 10, 50, 58, 16);
    [0, 1, 2, 3].forEach((i) => paintMark(context, "heart", (20 + i * 12.5) * dot, 58 * dot, dot * 1.4));
  },
  desktop(context, width, height, dot, { colors }) {
    const brush = makeBrush(context, dot);
    const rows = height / dot;
    border(brush, colors[0], rows, [22, 6, 14, 6]);
    outline(brush, colors[2], 0, 0, COLUMNS, rows, 2);
    brush("#ff9dbb", 2, 2, 196, 15);
    brush(colors[2], 2, 17, 196, 1.5);
    outline(brush, colors[2], 5, 21, 190, rows - 34, 1.5);
    write(context, "DAEJEON.EXE", 9 * dot, 9.8 * dot, dot * 9, "#ffffff", "left");
    ["#fff8e6", "#fff8e6", "#ffd84d"].forEach((color, i) => {
      const x = 156 + i * 14;
      brush(colors[2], x, 4, 11, 11);
      brush(color, x + 1.5, 5.5, 8, 8);
    });
    brush(colors[2], 159, 11, 5, 1.5);
    outline(brush, colors[2], 173, 7.5, 5, 4.5, 1);
    [0, 1, 2, 3, 4].forEach((i) => { brush(colors[2], 187 + i, 7 + i, 1.2, 1.2); brush(colors[2], 191 - i, 7 + i, 1.2, 1.2); });
    write(context, "LOADING HAPPINESS", 9 * dot, height - 7 * dot, dot * 6.5, colors[2], "left");
    outline(brush, colors[2], 116, rows - 11, 78, 8, 1);
    for (let i = 0; i < 9; i += 1) brush("#ff9dbb", 118 + i * 8, rows - 9, 6, 4);
  },
};
