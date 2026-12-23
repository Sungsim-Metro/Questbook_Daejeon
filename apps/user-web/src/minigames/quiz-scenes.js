// 대전 퀴즈의 주제별 배경입니다. 절반 크기로 그려 두 배로 키우므로 점이 큼직하게 보입니다.
import { makeCanvas, oval, rect } from "./pixel.js";
import { getSprite } from "./art.js";

const LINE = "#5d4c80";
const seeded = (seed) => () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

function sky(c, w, ground, colors) {
  const tall = ground / colors.length;
  colors.forEach((color, i) => rect(c, color, 0, Math.floor(i * tall), w, Math.ceil(tall) + 1));
}

function stars(c, w, tall, count, color = "#ffffff") {
  const random = seeded(7);
  for (let i = 0; i < count; i += 1) {
    const [x, y] = [random() * w, random() * tall];
    rect(c, color, x, y, 1, 1);
    if (i % 6 === 0) { rect(c, color, x - 1, y, 3, 1); rect(c, color, x, y - 1, 1, 3); }
  }
}

function hills(c, w, ground, tall, color, phase) {
  for (let x = 0; x < w; x += 1) {
    const y = tall * (0.6 + 0.4 * Math.sin(x / 23 + phase)) + Math.sin(x / 9 + phase) * 2;
    rect(c, color, x, ground - y, 1, y);
  }
}

function hanok(c, x, ground, half) {
  rect(c, "#d9cfe8", x - half + 4, ground - 4, half * 2 - 8, 4);
  rect(c, "#fff6e4", x - half + 9, ground - 26, half * 2 - 18, 22);
  for (let k = -half + 9; k <= half - 9; k += Math.max(10, half / 3)) rect(c, "#8f4f3d", x + k - 1, ground - 26, 3, 22);
  for (let k = -half + 14; k < half - 12; k += 6) rect(c, "#e2c9a4", x + k, ground - 22, 1, 14);
  for (let i = 0; i < 14; i += 1) {
    const wide = half * (0.62 + 0.38 * (i / 13) ** 1.7);
    rect(c, i % 3 === 2 ? "#4c5a80" : "#6b7ba6", x - wide, ground - 40 + i, wide * 2, 1);
  }
  rect(c, "#9aaad0", x - half * 0.62, ground - 42, half * 1.24, 2);
}

// 주제마다 이름, 문제 카드의 색, 배경을 그리는 함수입니다. c 는 화면, g 는 땅의 높이, m 은 가로 가운데입니다.
export const QUIZ_THEMES = {
  history: { title: "역사", color: "#e8c49a", paint(c, w, h, g, m) {
    sky(c, w, g, ["#f6e2c4", "#f9e9cf", "#fdf1dd"]);
    hills(c, w, g, 26, "#dcc3a4", 1);
    // 옛 역사와 증기 기관차
    rect(c, "#b8705c", m - 88, g - 40, 56, 40);
    for (let i = 0; i < 12; i += 1) rect(c, "#7d5148", m - 92 - (i > 8 ? 2 : 0) + (12 - i) * 1.5, g - 52 + i, 64 - (12 - i) * 3, 1);
    [-82, -66, -50].forEach((x) => { rect(c, "#fff0c4", m + x, g - 32, 9, 13); rect(c, "#7d5148", m + x + 4, g - 32, 1, 13); });
    rect(c, "#7d5148", m - 66, g - 15, 10, 15);
    rect(c, "#4b4460", m + 38, g - 26, 36, 18);
    rect(c, "#6b6388", m + 38, g - 26, 36, 5);
    rect(c, "#4b4460", m + 74, g - 38, 20, 30);
    rect(c, "#ffe9a8", m + 78, g - 33, 11, 9);
    rect(c, "#4b4460", m + 44, g - 38, 7, 13);
    [44, 57, 70, 85].forEach((x) => { oval(c, "#3a3450", m + x, g - 6, 6, 6); oval(c, "#d96b5c", m + x, g - 6, 3, 3); });
    [[48, 46, 5], [54, 54, 7], [64, 62, 9]].forEach(([x, y, r]) => oval(c, "#ffffff", m + x, g - y, r, r * 0.7));
    rect(c, "#c9a880", 0, g, w, h - g);
    for (let x = 0; x < w; x += 9) rect(c, "#8a6a56", x, g + 3, 6, 3);
    rect(c, "#75688c", 0, g + 1, w, 2);
  } },
  culture: { title: "문화", color: "#ffb3cb", paint(c, w, h, g, m) {
    rect(c, "#fff0dc", 0, 0, w, g);
    for (let x = 0; x < w; x += 12) rect(c, "#ffe6c8", x, 0, 6, g);
    // 액자와 빵 진열대
    [[-84, 14, 34, 28, "#8cc4f0", "#fff0a0"], [52, 10, 34, 34, "#ff9aae", "#7f6bc4"]].forEach(([x, y, a, b, back, front]) => {
      rect(c, "#a87c3f", m + x - 3, y - 3, a + 6, b + 6);
      rect(c, "#ffd35c", m + x - 2, y - 2, a + 4, b + 4);
      rect(c, back, m + x, y, a, b);
      oval(c, front, m + x + a / 2, y + b / 2, 7, 7);
      for (let i = 0; i < 5; i += 1) rect(c, "#4a3a70", m + x + 5 + i * 5, y + b - 10 + (i % 2) * 3, 3, 6);
    });
    [[-96, ["bread", "chive"]], [52, ["roll", "strawberry"]]].forEach(([x, names]) => {
      rect(c, "#a87c6a", m + x, g - 14, 46, 14);
      rect(c, "#d9a878", m + x, g - 16, 46, 4);
      names.forEach((name, i) => c.drawImage(getSprite(name), m + x + 1 + i * 22, g - 36, 22, 22));
    });
    [0, w - 16].forEach((x, side) => { for (let i = 0; i < 16; i += 1) rect(c, i % 5 < 3 ? "#d8607a" : "#b8486a", x + i, 0, 1, g - 40 + (side ? i : 16 - i)); });
    rect(c, "#c98a5c", 0, g, w, h - g);
    for (let x = 0; x < w; x += 26) rect(c, "#b0744a", x, g, 1, h - g);
  } },
  now: { title: "시사", color: "#a9c4f5", paint(c, w, h, g, m) {
    sky(c, w, g, ["#3e4a86", "#4c5ca0", "#6274b8"]);
    const random = seeded(3);
    for (let x = 0; x < w; x += 15) {
      const tall = 22 + random() * 34;
      rect(c, "#2f3968", x, g - tall, 13, tall);
      for (let y = g - tall + 4; y < g - 3; y += 6) for (let k = 2; k < 11; k += 4) if (random() < 0.5) rect(c, "#ffe08a", x + k, y, 2, 3);
    }
    // 뉴스 화면과 수소 트램
    [[-94], [48]].forEach(([x], i) => {
      rect(c, "#d9e4ff", m + x, 10, 46, 30);
      rect(c, i ? "#ff9aae" : "#8cc4f0", m + x + 2, 12, 42, 26);
      rect(c, "#ffffff", m + x + 2, 30, 42, 8);
      rect(c, "#d64566", m + x + 4, 32, 10, 4);
      [18, 30].forEach((k) => rect(c, "#7a86b8", m + x + k, 33, 9, 2));
      if (i) c.drawImage(getSprite("bike"), m + x + 14, 12, 18, 18);
      else [8, 15, 22].forEach((k, j) => rect(c, "#ffffff", m + x + k, 27 - j * 4, 5, 3 + j * 4));
    });
    [-98, 44].forEach((x) => {
      rect(c, "#ffffff", m + x, g - 20, 54, 17);
      rect(c, "#4fc3a1", m + x, g - 9, 54, 4);
      for (let k = 4; k < 50; k += 12) rect(c, "#5c8fc0", m + x + k, g - 17, 9, 6);
      [8, 24, 42].forEach((k) => rect(c, "#2f3055", m + x + k, g - 3, 6, 3));
    });
    rect(c, "#8b8fb8", 0, g, w, h - g);
    rect(c, "#d9dcf5", 0, g + 1, w, 1);
    rect(c, "#d9dcf5", 0, g + 5, w, 1);
  } },
  kkumdori: { title: "꿈돌이", color: "#ffe08a", paint(c, w, h, g, m) {
    sky(c, w, g, ["#3a2f6b", "#4b3d86", "#6350a4"]);
    stars(c, w, g, 70);
    oval(c, "#ff9f7a", m - 68, 30, 17, 17);
    oval(c, "#ffc49a", m - 73, 25, 9, 8);
    for (let i = -28; i <= 28; i += 1) rect(c, "#ffe08a", m - 68 + i, 31 + i * 0.28, 1, 2);
    oval(c, "#8cc4f0", m + 74, 44, 11, 11);
    oval(c, "#c4e6ff", m + 71, 41, 5, 5);
    // 혜성
    for (let i = 0; i < 26; i += 1) rect(c, i % 3 ? "#d3eaff" : "#ffffff", m + 50 + i, 18 - i * 0.4, 2, Math.max(1, 5 - i / 6));
    oval(c, "#fff3b8", m + 49, 20, 4, 4);
    for (let x = 0; x < w; x += 1) { const y = 8 * Math.sqrt(Math.max(0, 1 - ((x - m) / (w * 0.62)) ** 2)); rect(c, "#ffd97a", x, g + 4 - y, 1, h); rect(c, "#fff0b8", x, g + 4 - y, 1, 2); }
    [[-70, 6, 9], [58, 8, 11], [-30, 14, 6], [86, 15, 6]].forEach(([x, y, r]) => { oval(c, "#e0b050", m + x, g + y, r, 3); oval(c, "#c99a3f", m + x, g + y - 1, r - 2, 1); });
  } },
  expo: { title: "엑스포", color: "#9fd8f2", paint(c, w, h, g, m) {
    sky(c, w, g, ["#8ed0f8", "#aee0fb", "#d3f0ff"]);
    [[-70, 14], [20, 9], [84, 26]].forEach(([x, y]) => { oval(c, "#ffffff", m + x, y, 14, 4); oval(c, "#ffffff", m + x + 5, y - 3, 8, 4); });
    hills(c, w, g, 16, "#8fd09a", 2);
    // 한빛탑
    const t = m - 66;
    for (let i = 0; i < 70; i += 1) { const wide = 3 + Math.max(0, i - 40) * 0.42; rect(c, i > 48 ? "#d9cfc4" : "#c9d4ea", t - wide, g - 70 + i, wide * 2, 1); rect(c, "#ffffff", t - wide, g - 70 + i, 2, 1); }
    oval(c, "#7f9fd0", t, g - 44, 14, 5);
    oval(c, "#d3eaff", t, g - 46, 12, 3);
    rect(c, "#ff8f8a", t - 1, g - 82, 2, 13);
    // 돔 전시관과 만국기
    oval(c, "#a592e0", m + 72, g, 28, 25);
    oval(c, "#c9bcf5", m + 67, g - 3, 19, 17);
    for (let k = -20; k <= 20; k += 10) rect(c, "#8f7fd6", m + 72 + k, g - 22 + Math.abs(k) / 2, 1, 22);
    for (let x = 0; x < w; x += 9) { const y = 3 + Math.sin((x / w) * Math.PI) * 9; rect(c, LINE, x, y, 9, 1); rect(c, ["#ff8fa3", "#ffe08a", "#8fdda4", "#8cc4f0"][(x / 9) % 4], x + 2, y + 1, 5, 6); }
    [[-34, 34, "#ff8fa3"], [40, 28, "#ffd35c"], [30, 46, "#8fdda4"]].forEach(([x, y, color]) => { oval(c, color, m + x, y, 5, 6); rect(c, "#ffffff", m + x - 2, y - 3, 2, 2); rect(c, "#9a90b8", m + x, y + 7, 1, 9); });
    rect(c, "#f6dcbf", 0, g, w, h - g);
    for (let x = 0; x < w; x += 14) rect(c, "#e6c4a0", x + 4, g + 6, 8, 2);
  } },
  science: { title: "과학", color: "#a5e6d8", paint(c, w, h, g, m) {
    sky(c, w, g, ["#2f4a78", "#3d6294", "#5384b4"]);
    stars(c, w, g * 0.7, 34, "#d3f0ff");
    // 발사대의 로켓
    const r = m + 70;
    rect(c, "#c9584f", r + 14, g - 66, 4, 66);
    for (let y = g - 62; y < g; y += 9) rect(c, "#e88a72", r + 10, y, 12, 2);
    for (let i = 0; i < 12; i += 1) rect(c, "#ff8f8a", r - i * 0.6, g - 72 + i, i * 1.2 + 1, 1);
    rect(c, "#ffffff", r - 7, g - 60, 14, 48);
    rect(c, "#c9d4ea", r + 3, g - 60, 4, 48);
    rect(c, "#5f86c4", r - 7, g - 42, 14, 4);
    oval(c, "#8cc4f0", r, g - 50, 3, 3);
    [-11, 7].forEach((x) => rect(c, "#ff8f8a", r + x, g - 20, 5, 12));
    oval(c, "#ffe08a", r, g - 7, 5, 6);
    // 인공태양 도넛
    const t = m - 68;
    oval(c, "#8f9cc0", t, g - 26, 30, 25);
    oval(c, "#c4cfe8", t, g - 28, 27, 21);
    oval(c, "#ff9f5c", t, g - 28, 21, 15);
    oval(c, "#ffe08a", t, g - 28, 17, 11);
    oval(c, "#ffffff", t, g - 28, 11, 6);
    oval(c, "#8f9cc0", t, g - 28, 6, 3);
    [-30, 27].forEach((x) => rect(c, "#6f7ca4", t + x, g - 30, 4, 30));
    rect(c, "#7f93b8", 0, g, w, h - g);
    for (let x = 0; x < w; x += 18) rect(c, "#6a7ea6", x, g, 1, h - g);
    rect(c, "#c4d6f0", 0, g, w, 2);
  } },
  origin: { title: "유래", color: "#d9c9a0", paint(c, w, h, g, m) {
    rect(c, "#a87c6a", 0, 0, w, h);
    for (let x = 0; x < w; x += 22) rect(c, "#96695a", x, 0, 2, h);
    // 옛 지도 두루마리
    rect(c, "#8a6157", 10, 8, w - 20, 6);
    rect(c, "#fbeecb", 16, 13, w - 32, g - 14);
    rect(c, "#eedbad", 16, 13, w - 32, 3);
    for (let i = 0; i < 9; i += 1) {
      const x = 26 + i * ((w - 60) / 8);
      const side = i < 3 || i > 5 ? 1 : 0;
      if (side) for (let k = 0; k < 14; k += 1) { rect(c, "#7f9a6a", x - k * 0.7, 26 + (i % 3) * 8 + k, 1, 1); rect(c, "#7f9a6a", x + k * 0.7, 26 + (i % 3) * 8 + k, 1, 1); if (k % 3 === 0) rect(c, "#a5c08a", x - k * 0.4, 26 + (i % 3) * 8 + k, k * 0.8, 1); }
    }
    for (let x = 20; x < w - 20; x += 1) rect(c, "#7fb0d0", x, g - 20 + Math.sin(x / 13) * 5, 2, 3);
    // 넓은 밭(한밭)
    [[m - 78, g - 34], [m + 56, g - 38]].forEach(([x, y]) => { rect(c, "#c98a5c", x, y, 24, 16); for (let k = 2; k < 16; k += 4) rect(c, "#8fb86a", x + 1, y + k, 22, 2); });
    // 밭 전(田) 자 도장
    rect(c, "#d64566", w - 36, 19, 13, 13);
    [[2, 2], [7, 2], [2, 7], [7, 7]].forEach(([x, y]) => rect(c, "#fbeecb", w - 36 + x, 19 + y, 4, 4));
    rect(c, "#8a6157", 10, g - 3, w - 20, 6);
    rect(c, "#75504a", 0, g + 3, w, h - g);
  } },
  tradition: { title: "전통", color: "#f2b0a0", paint(c, w, h, g, m) {
    sky(c, w, g, ["#ffd9c0", "#ffe6cf", "#fff2df"]);
    hills(c, w, g, 30, "#e6bfae", 0.4);
    hanok(c, m - 64, g, 40);
    hanok(c, m + 68, g, 36);
    // 청사초롱
    rect(c, "#8a6157", 0, 5, w, 1);
    for (let x = 10; x < w; x += 24) { rect(c, "#8a6157", x + 4, 5, 1, 4); rect(c, "#d8607a", x, 9, 9, 7); rect(c, "#4f7fc0", x, 16, 9, 6); rect(c, "#ffe08a", x + 3, 11, 3, 8); rect(c, "#d8607a", x + 4, 22, 1, 5); }
    rect(c, "#ecd2ae", 0, g, w, h - g);
    for (let x = 0; x < w; x += 17) rect(c, "#d9b98f", x, g + 5 + (x % 3) * 4, 7, 2);
  } },
  sights: { title: "관광지", color: "#a9e2b4", paint(c, w, h, g, m) {
    sky(c, w, g, ["#9ad8fa", "#bde8fc", "#ddf5ff"]);
    oval(c, "#fff3b8", m + 26, 16, 9, 9);
    hills(c, w, g - 8, 34, "#a5d8c4", 1.6);
    hills(c, w, g - 8, 20, "#7fc4a4", 3);
    // 대청호와 메타세쿼이아, 스카이타워
    rect(c, "#6fbfe4", 0, g - 12, w, 13);
    for (let x = 4; x < w; x += 21) rect(c, "#d3f3ff", x, g - 9 + (x % 4) * 2, 9, 1);
    [[-96, 50], [-80, 60], [-64, 46], [66, 44], [96, 54]].forEach(([x, tall], i) => {
      rect(c, "#8a6157", m + x - 1, g - 8, 3, 9);
      for (let y = 0; y < tall; y += 1) { const half = 1 + y * 0.16 + (y % 8) * 0.35; rect(c, i % 2 ? "#e08a52" : "#4fae7b", m + x - half, g - tall - 6 + y, half * 2, 1); rect(c, i % 2 ? "#f4b06a" : "#86d8a4", m + x - half, g - tall - 6 + y, half, 1); }
    });
    rect(c, "#b0a8c8", m + 80, g - 58, 5, 58);
    rect(c, "#ff9aae", m + 73, g - 64, 19, 6);
    rect(c, "#ffffff", m + 75, g - 62, 15, 2);
    rect(c, "#c98a5c", 0, g, w, h - g);
    rect(c, "#8fd09a", 0, g, w, 3);
    for (let x = 6; x < w; x += 19) rect(c, "#d9a070", x, g + 8, 9, 2);
  } },
  legend: { title: "전설", color: "#c9b8f5", paint(c, w, h, g, m) {
    sky(c, w, g, ["#2c2a5e", "#403a7c", "#5a4f9a"]);
    stars(c, w, g * 0.7, 40, "#fff3c4");
    oval(c, "#fff0b8", m + 58, 26, 17, 17);
    oval(c, "#fffbe4", m + 54, 22, 9, 8);
    hills(c, w, g, 34, "#3b3570", 2.4);
    hills(c, w, g, 18, "#4f4a8a", 0.2);
    // 온천에 내려앉은 학
    const x = m - 66;
    oval(c, "#5fb8cc", x, g + 2, 34, 6);
    oval(c, "#a5e6ee", x, g + 2, 26, 3);
    [[-18, 0], [2, 5], [20, 2]].forEach(([k, up]) => { for (let i = 0; i < 16; i += 1) rect(c, "#cfd8f5", x + k + Math.sin(i / 2.4) * 2, g - 8 - up - i, 2, 1); });
    rect(c, "#3a3450", x - 1, g - 16, 1, 16);
    rect(c, "#3a3450", x + 4, g - 16, 1, 16);
    oval(c, "#ffffff", x + 2, g - 22, 11, 6);
    rect(c, "#3a3450", x + 9, g - 23, 6, 4);
    for (let i = 0; i < 17; i += 1) rect(c, "#ffffff", x - 8 - Math.sin(i / 6) * 3, g - 25 - i, 3, 1);
    rect(c, "#ffffff", x - 10, g - 44, 6, 4);
    rect(c, "#e0506a", x - 9, g - 46, 4, 2);
    rect(c, "#ffd35c", x - 16, g - 42, 6, 1);
    rect(c, "#544a86", 0, g + 7, w, h - g);
    for (let k = 3; k < w; k += 16) rect(c, "#6d62a4", k, g + 11, 6, 2);
  } },
};

/** 주제 배경 한 장을 그린다. ground 는 캐릭터가 서는 높이(그린 뒤의 화면 기준)이다. */
export function paintQuizScene(theme, width, height, ground) {
  const [w, h] = [Math.ceil(width / 2), Math.ceil(height / 2)];
  const canvas = makeCanvas(w, h);
  QUIZ_THEMES[theme].paint(canvas.getContext("2d"), w, h, Math.round(ground / 2), Math.round(w / 2));
  return canvas;
}
