// 농악 합주에 쓰는 네 악기를 48×48 도트 그림으로 그립니다.
import { drawSprite, oval, rect } from "./pixel.js";

/** 악기 그림 네 가지입니다. 내려오는 장단과 발판에 함께 씁니다. */
const PAINTERS = {
  janggu: (c) => {
    for (let x = 0; x < 40; x += 1) { const half = 6 + Math.abs(x - 20) * 0.5; rect(c, x < 5 || x > 34 ? "#fff6e4" : "#d9603f", 4 + x, 24 - half, 1, half * 2); if (x >= 5 && x <= 34) rect(c, "#ff9a78", 4 + x, 24 - half, 1, 3); }
    for (let x = 6; x < 34; x += 1) rect(c, "#ffe08a", 4 + x, 24 + Math.sin(x / 3.2) * (5 + Math.abs(x - 20) * 0.35), 2, 2);
  },
  buk: (c) => {
    oval(c, "#b8503f", 24, 27, 19, 16);
    oval(c, "#fff6e4", 24, 21, 19, 13);
    oval(c, "#ffffff", 21, 18, 12, 7);
    for (let k = -15; k <= 15; k += 6) rect(c, "#ffe08a", 24 + k, 34 - Math.abs(k) / 4, 2, 6);
    [["#d8607a", 0], ["#4f7fc0", 5]].forEach(([color, x]) => oval(c, color, 21 + x, 21, 3, 4));
  },
  kkwaeng: (c) => {
    oval(c, "#c9902c", 24, 25, 16, 16);
    oval(c, "#ffd35c", 23, 23, 14, 14);
    oval(c, "#fff0a0", 20, 19, 6, 5);
    oval(c, "#e9b23c", 24, 25, 5, 5);
    rect(c, "#d8607a", 22, 2, 4, 9);
  },
  jing: (c) => {
    oval(c, "#a8702c", 24, 26, 20, 20);
    oval(c, "#e0a548", 23, 24, 18, 18);
    oval(c, "#c98a34", 24, 25, 12, 12);
    oval(c, "#f7cf7a", 21, 21, 7, 6);
    [14, 32].forEach((x) => rect(c, "#4f7fc0", x, 1, 3, 9));
  },
};

export const DRUM_ART = Object.fromEntries(Object.entries(PAINTERS).map(([name, paint]) => [name, () => drawSprite(48, 48, paint, "#5d3a4c")]));
