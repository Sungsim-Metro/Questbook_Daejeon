// 타슈 여정의 관문마다 서 있는 대표 관광지 그림입니다. 바닥 줄이 그림의 맨 아래입니다.
import { drawSprite, oval, rect } from "./pixel.js";

const INK = "#5d4c80";

/** 기와지붕입니다. x 는 가운데, half 는 처마 끝까지의 폭입니다. */
function drawRoof(c, x, y, half, tall, [dark, base, light]) {
  for (let i = 0; i < tall; i += 1) {
    const rate = i / (tall - 1);
    const wide = Math.round(half * (0.5 + 0.5 * rate ** 1.6));
    rect(c, i % 4 === 3 ? dark : base, x - wide, y + i, wide * 2, 1);
  }
  for (let i = -half + 6; i < half - 4; i += 8) rect(c, dark, x + i * 0.82, y + tall * 0.45, 2, tall * 0.55);
  rect(c, light, x - half * 0.5, y - 3, half, 4);
  [-1, 1].forEach((side) => rect(c, light, x + side * half - (side > 0 ? 4 : 0), y + tall - 5, 4, 4));
}

function drawFlowers(c, x, y, wide, tall, colors) {
  oval(c, "#5fae74", x, y, wide, tall);
  for (let i = 0; i < wide * 1.3; i += 1) {
    const angle = i * 2.4;
    const far = Math.sqrt(i / (wide * 1.3)) * 0.92;
    rect(c, colors[i % colors.length], x + Math.cos(angle) * far * wide - 1, y + Math.sin(angle) * far * tall - 1, 3, 3);
  }
}

/** 유성온천: 김이 오르는 족욕탕과 기와 정자, 온천 깃발입니다. */
const drawSpa = () => drawSprite(200, 150, (c) => {
  rect(c, "#cfc8e2", 4, 134, 192, 14);
  [42, 158].forEach((x) => { rect(c, "#a8604a", x - 4, 62, 8, 74); rect(c, "#cf8566", x - 4, 62, 3, 74); });
  [80, 120].forEach((x) => rect(c, "#8f4f3d", x - 3, 62, 6, 60));
  drawRoof(c, 100, 26, 92, 36, ["#4c5a80", "#6b7ba6", "#9aaad0"]);
  rect(c, "#e9b25c", 34, 60, 132, 6);
  oval(c, "#a79fc0", 100, 126, 76, 18);
  oval(c, "#eae5f5", 100, 123, 74, 16);
  oval(c, "#4fb3c9", 100, 122, 64, 11);
  oval(c, "#7fd4e0", 98, 123, 56, 7);
  [[56, 121], [98, 126], [128, 120]].forEach(([x, y]) => rect(c, "#e6fbfc", x, y, 16, 2));
  // 김 세 줄기와 온천 표시입니다.
  [70, 100, 130].forEach((x, i) => { for (let y = 0; y < 34; y += 2) rect(c, "#ffffff", x + Math.sin(y / 5 + i) * 4, 76 + y, 5, 2); });
  rect(c, "#8a6157", 184, 48, 4, 88);
  rect(c, "#ff8fa3", 156, 44, 32, 28);
  oval(c, "#ffffff", 171, 63, 10, 4);
  oval(c, "#ff8fa3", 171, 61, 8, 3);
  [165, 170, 175].forEach((x) => rect(c, "#ffffff", x, 48, 2, 10));
}, INK);

/** 유림공원: 연못 위 나무다리와 정자, 가을 국화 언덕입니다. */
const drawYurim = () => drawSprite(200, 150, (c) => {
  oval(c, "#8fd09a", 100, 132, 98, 16);
  [[24, 84, "#5fb884", "#8fdda4"], [176, 78, "#e8935c", "#ffc08a"]].forEach(([x, y, dark, light]) => {
    rect(c, "#8a6157", x - 3, y, 7, 50);
    oval(c, dark, x, y - 6, 20, 24);
    oval(c, light, x - 5, y - 12, 12, 13);
  });
  // 정자
  [76, 100, 124].forEach((x) => { rect(c, "#a8604a", x - 3, 52, 6, 52); });
  rect(c, "#cf8566", 68, 92, 64, 6);
  rect(c, "#e0b88c", 66, 102, 68, 7);
  drawRoof(c, 100, 24, 50, 30, ["#3f7d64", "#5fa583", "#a5dcb9"]);
  rect(c, "#ffd35c", 97, 13, 6, 9);
  // 연못과 다리
  oval(c, "#4a9fc4", 100, 130, 74, 13);
  oval(c, "#8ad4ec", 98, 131, 64, 9);
  for (let i = 0; i <= 60; i += 1) {
    const y = 126 - Math.sin((i / 60) * Math.PI) * 15;
    rect(c, "#8a4f3f", 70 + i, y, 2, 7);
    rect(c, "#d9765c", 70 + i, y, 2, 3);
    if (i % 10 === 0) rect(c, "#d9765c", 70 + i, y - 10, 3, 11);
  }
  drawFlowers(c, 30, 134, 28, 12, ["#ffe08a", "#ffb3cb", "#ffffff"]);
  drawFlowers(c, 170, 134, 28, 12, ["#ffd35c", "#d8a5f0", "#ff9f7a"]);
}, INK);

/** 한밭수목원: 야자수가 비치는 유리 온실과 꽃밭입니다. */
const drawArboretum = () => drawSprite(200, 150, (c) => {
  const glass = (x, half, tall) => {
    for (let i = 0; i < tall; i += 1) {
      const wide = i < half ? Math.round(Math.sqrt(half * half - (half - i) ** 2)) : half;
      rect(c, i % 14 < 2 ? "#f4fbff" : "#b9ecec", x - wide, 128 - tall + i, wide * 2, 1);
    }
    for (let k = -half + 14; k < half; k += 14) {
      const top = half - Math.sqrt(Math.max(0, half * half - k * k));
      rect(c, "#f4fbff", x + k, 128 - tall + top, 2, tall - top);
    }
  };
  glass(42, 36, 62);
  glass(158, 36, 62);
  glass(100, 50, 102);
  // 유리 너머의 야자수와 넓은 잎입니다.
  const palm = (x, base, tall) => {
    rect(c, "#b08562", x - 2, base - tall, 4, tall);
    for (let i = 0; i < 15; i += 1) [-1, 1].forEach((side) => { rect(c, "#4fae7b", x + side * i - 1, base - tall - 3 + (i * i) / 16, 3, 4); rect(c, "#7fcf9a", x + side * i * 0.7, base - tall - 9 + (i * i) / 30, 3, 3); });
  };
  palm(86, 124, 52);
  palm(116, 124, 38);
  palm(42, 124, 28);
  palm(158, 124, 28);
  rect(c, "#7f6bc4", 90, 100, 22, 28);
  rect(c, "#d9f7f8", 93, 104, 7, 24);
  rect(c, "#d9f7f8", 102, 104, 7, 24);
  rect(c, "#e6dff5", 2, 126, 196, 6);
  drawFlowers(c, 44, 138, 42, 10, ["#ff9aae", "#ffffff", "#ffe08a"]);
  drawFlowers(c, 156, 138, 42, 10, ["#b9a5ee", "#ffb3cb", "#ffffff"]);
  rect(c, "#f6dcbf", 88, 130, 26, 18);
}, INK);

/** 중앙시장: 둥근 지붕 아케이드와 줄무늬 차양, 과일 좌판입니다. */
const drawMarket = () => drawSprite(200, 150, (c) => {
  rect(c, "#fff0dc", 12, 58, 176, 90);
  // 둥근 아케이드 지붕
  for (let i = 0; i < 46; i += 1) {
    const wide = Math.round(94 * Math.sqrt(1 - ((46 - i) / 47) ** 2));
    rect(c, i % 10 < 2 ? "#ffffff" : "#8cc4f0", 100 - wide, 14 + i, wide * 2, 1);
  }
  for (let k = -72; k <= 72; k += 18) rect(c, "#ffffff", 100 + k, 60 - Math.sqrt(1 - (k / 96) ** 2) * 45, 2, Math.sqrt(1 - (k / 96) ** 2) * 45);
  rect(c, "#d8607a", 6, 58, 188, 14);
  rect(c, "#ff9aae", 6, 58, 188, 4);
  for (let x = 16; x < 186; x += 14) rect(c, "#ffe08a", x, 64, 6, 5);
  // 안쪽 골목과 등불
  rect(c, "#7d5f86", 72, 74, 56, 74);
  rect(c, "#f2c9a0", 84, 122, 32, 26);
  [80, 96, 112].forEach((x) => { rect(c, "#ffffff", x + 3, 74, 1, 8); oval(c, "#ff8f6b", x + 4, 88, 5, 6); rect(c, "#ffe08a", x + 2, 86, 4, 3); });
  [[14, "#4fae7b"], [130, "#ff8fa3"]].forEach(([left, color], side) => {
    for (let i = 0; i < 7; i += 1) { rect(c, i % 2 ? "#ffffff" : color, left + i * 8, 80, 8, 18); oval(c, i % 2 ? "#ffffff" : color, left + 3 + i * 8, 98, 3, 3); }
    rect(c, "#a87c6a", left, 120, 56, 28);
    rect(c, "#d9a878", left, 118, 56, 6);
    for (let i = 0; i < 6; i += 1) oval(c, [["#ff7f7f", "#ffd35c", "#8fdda4"], ["#ffb27a", "#e8935c", "#fff0b8"]][side][i % 3], left + 6 + i * 9, 114, 4, 4);
    for (let i = 0; i < 3; i += 1) { rect(c, "#8a6157", left + 4 + i * 18, 128, 14, 16); rect(c, "#c99b6f", left + 6 + i * 18, 130, 10, 12); }
  });
}, INK);

/** 엑스포다리: 길 위로 엇갈려 걸린 붉은 아치와 푸른 아치입니다. */
const drawBridge = () => drawSprite(520, 280, (c) => {
  const arch = (cx, half, tall, [dark, base, light]) => {
    const steps = 420;
    const at = (i) => { const angle = (i / steps) * Math.PI; return [cx - Math.cos(angle) * half, 272 - Math.sin(angle) * tall]; };
    for (let i = 0; i <= steps; i += 26) { const [x, y] = at(i); if (Math.abs(x - 260) > 184) rect(c, "#d9d3ea", x, y, 3, 272 - y); }
    for (let i = 0; i <= steps; i += 1) {
      const [x, y] = at(i);
      rect(c, dark, x - 8, y + 2, 16, 12);
      rect(c, base, x - 8, y - 6, 16, 13);
      rect(c, light, x - 8, y - 6, 16, 4);
    }
  };
  arch(290, 216, 250, ["#4f7fc0", "#7fb0ee", "#c4deff"]);
  arch(230, 216, 226, ["#c0506a", "#ff8f8a", "#ffc9c2"]);
  [0, 456].forEach((x) => { rect(c, "#a79fc0", x + 2, 236, 60, 42); rect(c, "#e6dff5", x + 2, 236, 60, 7); rect(c, "#c9c2dc", x + 10, 250, 44, 28); });
}, INK);

/** 대전역: 물결 지붕 역사와 시계, 뒤로 솟은 쌍둥이 빌딩입니다. 여정의 끝이라 길을 가로막고 섭니다. */
const drawStation = () => drawSprite(520, 280, (c) => {
  [[176, 6], [276, 16]].forEach(([x, y]) => {
    rect(c, "#7c92bd", x, y, 68, 180);
    rect(c, "#a9bfe0", x, y, 52, 180);
    for (let row = y + 8; row < 150; row += 12) for (let k = 0; k < 4; k += 1) rect(c, (row + k) % 5 ? "#d9ecff" : "#ffe9a8", x + 5 + k * 12, row, 8, 7);
  });
  rect(c, "#e9e4f6", 14, 142, 492, 136);
  // 물결 지붕
  for (let x = 4; x < 516; x += 2) {
    const y = 128 - Math.sin((x / 520) * Math.PI) * 18 + Math.sin(x / 42) * 5;
    rect(c, "#5f86c4", x, y, 2, 20);
    rect(c, "#8cc4f0", x, y, 2, 11);
    rect(c, "#d3eaff", x, y, 2, 4);
  }
  for (let x = 24; x < 496; x += 30) { rect(c, "#8fc9e6", x, 160, 24, 58); rect(c, "#cfeefa", x + 3, 163, 7, 52); }
  rect(c, "#ff9aae", 14, 222, 492, 7);
  // 가운데 출입구
  rect(c, "#7f6bc4", 178, 176, 164, 102);
  rect(c, "#ffe9b8", 188, 206, 144, 72);
  [188, 226, 264, 302].forEach((x) => { rect(c, "#8fc9e6", x, 210, 30, 68); rect(c, "#e0f7ff", x + 4, 214, 6, 60); });
  oval(c, "#ffffff", 260, 132, 21, 21);
  oval(c, "#fff6d8", 260, 132, 17, 17);
  rect(c, INK, 259, 119, 3, 15);
  rect(c, INK, 260, 132, 10, 3);
  // 양옆의 빵집과 나무
  [[40, "#ffd35c"], [420, "#8fdda4"]].forEach(([x, color]) => { rect(c, color, x, 232, 60, 10); rect(c, "#a87c6a", x + 4, 242, 52, 36); rect(c, "#fff6d8", x + 10, 247, 40, 18); });
  [128, 382].forEach((x) => { rect(c, "#8a6157", x - 3, 246, 7, 32); oval(c, "#5fb884", x, 236, 20, 22); oval(c, "#9ae0ae", x - 5, 229, 11, 11); });
}, INK);

export const LANDMARK_ART = { spaPark: drawSpa, yurim: drawYurim, arboretum: drawArboretum, market: drawMarket, expoBridge: drawBridge, daejeonStation: drawStation };
