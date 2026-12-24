// 카메라로 하는 게임에 나오는 도트 그림입니다. art.js 가 다른 그림과 함께 내보냅니다.
import { drawSprite, oval, rect } from "./pixel.js";

const LINE = "#4a3a70";

const GRASS = "#83cf8f";
const bush = (c, x, y, r) => { oval(c, "#5fb884", x, y, r, r * 0.8); oval(c, "#8fdda4", x - r * 0.25, y - r * 0.25, r * 0.6, r * 0.42); };

/** 한빛탑: 원뿔 몸통 위 원반 전망대와 붉은 첨탑, 앞의 음악분수입니다. */
const drawHanbit = () => drawSprite(200, 180, (c) => {
  oval(c, GRASS, 100, 168, 98, 11);
  bush(c, 22, 158, 16); bush(c, 178, 156, 18); bush(c, 46, 162, 11); bush(c, 154, 163, 11);
  // 아래로 갈수록 휘어 넓어지는 몸통입니다.
  for (let y = 62; y < 164; y += 1) {
    const half = Math.round(9 + 27 * ((y - 62) / 102) ** 2.3);
    rect(c, "#eae5f5", 100 - half, y, half * 2, 1);
    rect(c, "#ffffff", 100 - half, y, Math.max(3, half * 0.7), 1);
    rect(c, "#c3b8de", 100 + half * 0.5, y, Math.ceil(half * 0.5), 1);
  }
  [78, 94, 110, 126].forEach((y) => rect(c, "#8cc4f0", 97, y, 6, 8));
  rect(c, "#7f6bc4", 90, 146, 20, 18); rect(c, "#b9e4ff", 93, 149, 6, 15); rect(c, "#b9e4ff", 101, 149, 6, 15);
  // 전망대 원반입니다.
  oval(c, "#a79fc0", 100, 62, 39, 9); oval(c, "#ffffff", 100, 55, 45, 10);
  rect(c, "#5aa9d8", 60, 46, 81, 9); for (let x = 62; x < 140; x += 9) rect(c, "#b9e4ff", x, 47, 6, 6);
  oval(c, "#ff8a5c", 100, 44, 37, 7); oval(c, "#ffb48f", 92, 41, 24, 4);
  rect(c, "#ffffff", 89, 30, 22, 11); rect(c, "#c3b8de", 104, 30, 7, 11);
  for (let y = 4; y < 31; y += 1) { const half = 1 + Math.floor((y - 4) / 8); rect(c, Math.floor(y / 5) % 2 ? "#ffffff" : "#ef4f54", 100 - half, y, half * 2 + 1, 1); }
  // 물줄기입니다.
  [58, 142].forEach((x) => { for (let i = -10; i <= 10; i += 1) rect(c, i % 2 ? "#d9f7ff" : "#8cd3ee", x + i, 146 + (i * i) / 6, 2, 5); });
  [58, 142].forEach((x) => { oval(c, "#8cd3ee", x, 165, 19, 4); oval(c, "#d9f7ff", x, 164, 12, 2); });
}, LINE);

/** 빵집 골목: 줄무늬 차양과 갓 구운 빵 진열대입니다. */
const drawBakery = () => drawSprite(200, 160, (c) => {
  rect(c, "#e6c9a4", 2, 148, 196, 11);
  rect(c, "#fff0dc", 16, 26, 168, 122); rect(c, "#f0d2b2", 164, 26, 20, 122);
  rect(c, "#b0603f", 10, 16, 180, 12); rect(c, "#d9805a", 10, 16, 180, 4);
  for (let i = 0; i < 12; i += 1) {
    const color = i % 2 ? "#ffffff" : "#ff8fa3";
    rect(c, color, 10 + i * 15, 46, 15, 16); oval(c, color, 17 + i * 15, 62, 7, 5);
    rect(c, "rgba(93, 76, 128, 0.14)", 10 + i * 15, 57, 15, 4);
  }
  // 커다란 튀김소보로 간판입니다.
  oval(c, "#8a5427", 100, 24, 33, 20); oval(c, "#d99648", 100, 23, 31, 18); oval(c, "#f0bd6e", 97, 18, 26, 12);
  for (let i = 0; i < 40; i += 1) { const [turn, far] = [i * 2.4, Math.sqrt(i / 40)]; rect(c, ["#ffe2a6", "#b9702d", "#f9d795"][i % 3], 99 + Math.cos(turn) * far * 26, 21 + Math.sin(turn) * far * 14, 4, 3); }
  rect(c, "#8a6157", 26, 76, 100, 72); rect(c, "#ffe8a8", 30, 80, 92, 42); rect(c, "#fff6d8", 30, 80, 92, 8);
  rect(c, "#b98a62", 26, 120, 100, 6); rect(c, "#d9b48a", 30, 128, 92, 18);
  [[44, 112], [66, 112], [88, 112], [110, 112], [55, 98], [77, 98], [99, 98]].forEach(([x, y], i) => {
    oval(c, "#a65c28", x, y, 10, 8); oval(c, i % 3 === 1 ? "#f2cd8c" : "#dd9850", x, y - 1, 9, 6); oval(c, "#ffe2a6", x - 3, y - 4, 4, 1);
  });
  rect(c, "#7f6bc4", 138, 78, 30, 70); rect(c, "#b9e4ff", 143, 84, 20, 34); rect(c, "#ffffff", 145, 86, 4, 16); oval(c, "#ffd35c", 161, 126, 2, 2);
}, "#5d3a4c");

/** 대전시민천문대: 언덕 위 은빛 지붕과 별을 보는 망원경입니다. */
const drawObservatory = () => drawSprite(200, 170, (c) => {
  oval(c, GRASS, 100, 160, 98, 26); c.clearRect(0, 169, 200, 1);
  bush(c, 20, 142, 14); bush(c, 182, 142, 15);
  rect(c, "#fbf8ff", 38, 92, 124, 54); rect(c, "#d9d2ec", 136, 92, 26, 54);
  rect(c, "#8f7fd6", 34, 86, 132, 8); rect(c, "#b9a9ee", 34, 86, 132, 3);
  for (let y = 0; y < 62; y += 1) {
    const half = Math.round(54 * Math.sqrt(1 - ((61 - y) / 62) ** 2));
    rect(c, "#d5dcec", 100 - half, 24 + y, half * 2 + 1, 1);
    rect(c, "#ffffff", 100 - half * 0.82, 24 + y, half * 0.6, 1);
    rect(c, "#aab4cc", 100 + half * 0.62, 24 + y, half * 0.38, 1);
  }
  [44, 60, 74].forEach((y) => { const half = 54 * Math.sqrt(1 - ((85 - y) / 62) ** 2); rect(c, "#b7c0d6", 100 - half, y, half * 2, 1); });
  // 열린 지붕 사이의 밤하늘과 망원경입니다.
  for (let y = 26; y < 86; y += 1) rect(c, "#3b3a78", 104 + (y - 26) * 0.08, y, 26 - Math.max(0, 40 - y), 1);
  [[112, 48], [124, 60], [116, 72]].forEach(([x, y]) => rect(c, "#ffe9a0", x, y, 2, 2));
  for (let i = 0; i < 44; i += 1) { rect(c, "#d99f3c", 112 + i, 70 - i * 0.9, 9, 12); rect(c, "#ffd35c", 112 + i, 70 - i * 0.9, 9, 8); }
  for (let i = 0; i < 7; i += 1) rect(c, "#8f7fd6", 153 + i, 34 - i * 0.9, 12, 14);
  rect(c, "#7f6bc4", 86, 112, 28, 34); rect(c, "#ffe89a", 90, 116, 9, 30); rect(c, "#ffe89a", 101, 116, 9, 30);
  [50, 68, 122, 140].forEach((x) => { rect(c, "#6fa8d8", x, 106, 11, 16); rect(c, "#c8e8ff", x, 106, 5, 7); });
}, LINE);

/** 갑천 자전거길: 엑스포다리가 보이는 강가에 세운 초록 타슈입니다. */
const drawRiverBike = () => drawSprite(200, 160, (c) => {
  rect(c, "#7fcdea", 2, 76, 196, 38); rect(c, "#68bfe0", 2, 98, 196, 16);
  [[20, 86], [64, 104], [120, 92], [164, 106]].forEach(([x, y]) => rect(c, "#d9f2ff", x, y, 18, 2));
  // 멀리 보이는 엑스포다리의 두 아치입니다.
  [["#7fb0ee", 8], ["#ff8f8a", 0]].forEach(([color, dx]) => { for (let i = 0; i <= 160; i += 1) { const turn = (i / 160) * Math.PI; rect(c, color, 100 + dx - Math.cos(turn) * 84, 78 - Math.sin(turn) * 52, 5, 5); } });
  for (let x = 30; x < 176; x += 14) rect(c, "#ffffff", x, 78 - Math.sin(Math.acos(Math.max(-1, Math.min(1, (x - 100) / 84)))) * 48, 2, Math.sin(Math.acos(Math.max(-1, Math.min(1, (x - 100) / 84)))) * 48);
  rect(c, "#eae5f5", 6, 76, 188, 8); rect(c, "#c3b8de", 6, 82, 188, 3);
  rect(c, GRASS, 2, 112, 196, 14); rect(c, "#f6dcbf", 2, 124, 196, 34); for (let x = 10; x < 190; x += 34) rect(c, "#ffffff", x, 151, 18, 3);
  const ring = (x, y) => { for (let i = 0; i < 80; i += 1) { const turn = (i / 80) * Math.PI * 2; rect(c, "#4a3a70", x + Math.cos(turn) * 23 - 2, y + Math.sin(turn) * 23 - 2, 5, 5); } for (let i = 0; i < 4; i += 1) for (let k = -20; k <= 20; k += 1) rect(c, "#cfc8e2", x + Math.cos(i * 0.785) * k, y + Math.sin(i * 0.785) * k, 1, 1); oval(c, "#ffd35c", x, y, 4, 4); };
  ring(62, 128); ring(140, 128);
  const bar = (x1, y1, x2, y2, color, w) => { for (let i = 0; i <= 60; i += 1) rect(c, color, x1 + ((x2 - x1) * i) / 60 - w / 2, y1 + ((y2 - y1) * i) / 60 - w / 2, w, w); };
  [["#1f8a66", 8], ["#3dbb8c", 5]].forEach(([color, w]) => { bar(62, 128, 84, 92, color, w); bar(84, 92, 100, 128, color, w); bar(62, 128, 100, 128, color, w); bar(100, 128, 130, 92, color, w); bar(86, 100, 128, 94, color, w); bar(140, 128, 127, 80, color, w); });
  rect(c, "#4a3a70", 72, 84, 26, 7); bar(127, 80, 114, 76, "#4a3a70", 5);
  rect(c, "#ffe08a", 134, 82, 26, 18); rect(c, "#d99f3c", 134, 88, 26, 2); rect(c, "#d99f3c", 134, 94, 26, 2);
}, "");

export const CAMERA_ART = {
  iconCamera: () => {
    const rows = ["...####.....", "############", "####....####", "###..##..###", "###.####.###", "###..##..###", "####....####", "############"];
    return drawSprite(24, 16, (c) => rows.forEach((row, y) => [...row].forEach((dot, x) => { if (dot === "#") rect(c, LINE, x * 2, y * 2, 2, 2); })), "");
  },
  hanbit: drawHanbit, bakery: drawBakery, starDome: drawObservatory, riverBike: drawRiverBike,
  // 매운 청양고추입니다.
  pepper: () => drawSprite(48, 48, (c) => {
    for (let i = 0; i <= 30; i += 1) {
      const rate = i / 30;
      const [x, y, r] = [33 - rate * 21 - Math.sin(rate * Math.PI) * 2, 14 + rate * 25 + Math.sin(rate * Math.PI) * 5, 7 * (1 - rate ** 2.4) + 1];
      oval(c, "#c02f3c", x, y, r, r);
    }
    for (let i = 0; i <= 24; i += 1) {
      const rate = i / 30;
      oval(c, "#ef4f54", 32 - rate * 21 - Math.sin(rate * Math.PI) * 3, 13 + rate * 25 + Math.sin(rate * Math.PI) * 4, 5 * (1 - rate ** 2) + 0.5, 5 * (1 - rate ** 2) + 0.5);
    }
    rect(c, "#ffc0b8", 27, 13, 3, 5); rect(c, "#ffc0b8", 24, 19, 2, 4);
    oval(c, "#4f9e63", 35, 9, 6, 4); rect(c, "#4f9e63", 37, 3, 3, 6); rect(c, "#8fdda4", 32, 7, 4, 2);
  }, "#6b2a3c"),
};
