// 대전의 빵·음식(48x48)과 명소(56x56) 그림입니다. art.js 의 getSprite 로 꺼내 씁니다.
import { drawSprite, oval, rect } from "./pixel.js";

const food = (paint) => () => drawSprite(48, 48, paint);
const place = (paint) => () => drawSprite(56, 56, paint);

// 밑동·몸통·윗빛을 겹친 둥근 빵의 바탕입니다.
function bun(c, [dark, base, light], cy = 27, rx = 20, ry = 15) {
  oval(c, dark, 24, cy + 2, rx, ry);
  oval(c, base, 24, cy, rx - 1, ry - 1);
  oval(c, light, 17, cy - ry * 0.55, 6, 2);
}

// 소보로 부스러기입니다.
function crumbs(c, top, light, dark) {
  [[12, 22], [18, 16], [26, 14], [34, 18], [38, 25], [15, 29], [23, 23], [31, 25], [21, 34], [36, 32], [28, 33]].forEach(([x, y], i) => {
    oval(c, i % 3 ? light : top, x, y, 3, 2);
    rect(c, dark, x - 1, y + 3, 4, 1);
  });
}

function strawberry(c, x, y) {
  oval(c, "#e8435c", x, y, 5, 5);
  rect(c, "#e8435c", x - 2, y + 5, 5, 2);
  rect(c, "#ff9aa8", x - 3, y - 2, 2, 2);
  rect(c, "#ffe08a", x + 1, y + 1, 1, 1);
  rect(c, "#ffe08a", x - 1, y + 3, 1, 1);
  rect(c, "#5fb884", x - 3, y - 5, 7, 2);
}

export const FOOD_ART = {
  // 1950년에 받은 밀가루 포대
  flour: food((c) => {
    rect(c, "#e8dcc4", 9, 10, 30, 34);
    rect(c, "#fbf4e2", 9, 10, 25, 34);
    rect(c, "#d8c6a4", 13, 4, 22, 6);
    rect(c, "#c0392f", 11, 9, 26, 2);
    rect(c, "#7fb0ee", 15, 20, 18, 14);
    oval(c, "#ffffff", 24, 27, 5, 4);
  }),
  steamed: food((c) => {
    bun(c, ["#d9cfe6", "#fbf8ff", "#ffffff"]);
    [[24, 15, 24, 21], [18, 17, 21, 22], [30, 17, 27, 22]].forEach(([x, y, a, b]) => { rect(c, "#d9cfe6", x, y, 2, 3); rect(c, "#d9cfe6", a, b, 2, 2); });
  }),
  redbean: food((c) => {
    bun(c, ["#a9612f", "#d08a4b", "#f1c08a"]);
    [[21, 20], [26, 22], [23, 25], [28, 18], [18, 24]].forEach(([x, y]) => rect(c, "#3f3040", x, y, 2, 1));
  }),
  soboro: food((c) => { bun(c, ["#d9a35c", "#f2cd8c", "#ffeec4"]); crumbs(c, "#fff3d0", "#ffe2a8", "#cf9a55"); }),
  bread: food((c) => { bun(c, ["#b06a34", "#dd9850", "#ffd699"]); crumbs(c, "#ffdf9f", "#f6c67c", "#a9622f"); }),
  chive: food((c) => {
    bun(c, ["#b9793c", "#e8b163", "#ffe0a0"]);
    oval(c, "#fff3d0", 24, 31, 13, 5);
    for (let i = 0; i < 7; i += 1) rect(c, i % 2 ? "#4f9e63" : "#7fcf6a", 13 + i * 3, 28 + (i % 3) * 2, 3, 3);
  }),
  croquette: food((c) => {
    oval(c, "#a65c28", 24, 28, 21, 12);
    oval(c, "#d9843a", 24, 26, 20, 11);
    [[12, 24], [18, 20], [26, 19], [33, 23], [22, 27], [30, 29], [15, 30]].forEach(([x, y]) => rect(c, "#f2b368", x, y, 3, 2));
  }),
  croissant: food((c) => {
    oval(c, "#b9702f", 24, 26, 21, 13);
    oval(c, "#e6a24e", 24, 23, 19, 11);
    [12, 20, 28, 36].forEach((x) => rect(c, "#b9702f", x, 15, 2, 20));
    [15, 23, 31].forEach((x) => rect(c, "#ffd48a", x, 15, 3, 5));
    c.clearRect(16, 34, 17, 14);
  }),
  roll: food((c) => {
    oval(c, "#c98a4b", 24, 25, 19, 19);
    oval(c, "#ffe6b0", 24, 25, 17, 17);
    oval(c, "#ffffff", 24, 25, 12, 12);
    oval(c, "#ffe6b0", 24, 25, 9, 9);
    oval(c, "#ffffff", 26, 26, 5, 5);
    oval(c, "#ffe6b0", 27, 27, 2, 2);
  }),
  cream: food((c) => {
    rect(c, "#ffe6b0", 7, 22, 34, 20);
    rect(c, "#ffffff", 7, 28, 34, 5);
    rect(c, "#ffffff", 5, 16, 38, 8);
    [8, 18, 28, 37].forEach((x) => rect(c, "#ffffff", x, 24, 4, 4));
    strawberry(c, 24, 11);
  }),
  // 딸기가 층마다 가득한 케이크
  strawberry: food((c) => {
    rect(c, "#7a4a3a", 5, 36, 38, 8);
    rect(c, "#ffffff", 5, 31, 38, 5);
    rect(c, "#7a4a3a", 5, 24, 38, 8);
    [9, 18, 27, 36].forEach((x) => { oval(c, "#e8435c", x, 34, 4, 3); rect(c, "#ff9aa8", x - 2, 32, 2, 1); });
    rect(c, "#ffffff", 5, 20, 38, 5);
    [10, 24, 38].forEach((x) => strawberry(c, x, 15));
    [17, 31].forEach((x) => strawberry(c, x, 10));
  }),
  walnut: food((c) => {
    oval(c, "#a9672f", 24, 26, 17, 16);
    oval(c, "#d99a55", 23, 24, 15, 14);
    rect(c, "#a9672f", 23, 11, 2, 28);
    [[14, 18], [13, 26], [17, 33], [31, 17], [33, 26], [29, 33]].forEach(([x, y]) => rect(c, "#a9672f", x, y, 4, 2));
    oval(c, "#ffd9a0", 17, 15, 3, 2);
  }),
  noodle: food((c) => {
    oval(c, "#fff3d0", 24, 20, 19, 8);
    for (let i = 0; i < 6; i += 1) rect(c, "#e6c98a", 9 + i * 5, 16 + (i % 2) * 3, 5, 2);
    oval(c, "#7fcf6a", 18, 17, 3, 2);
    oval(c, "#ff8a5c", 30, 18, 3, 2);
    for (let y = 22; y < 42; y += 1) {
      const half = Math.round(21 * Math.sqrt(1 - ((y - 22) / 24) ** 2));
      rect(c, "#a3cdfb", 24 - half, y, half * 2, 1);
      rect(c, "#d3eaff", 24 - half, y, 4, 1);
    }
    rect(c, "#5a7fc0", 4, 26, 40, 2);
    rect(c, "#8fb4e6", 16, 41, 16, 3);
  }),
};

export const PLACE_ART = {
  // 엎어 놓은 칼국수 그릇 (야바위)
  bowl: () => drawSprite(104, 78, (c) => {
    for (let y = 6; y < 72; y += 1) {
      const half = Math.round(50 * Math.sqrt(1 - ((72 - y) / 70) ** 2));
      rect(c, "#8fb4e6", 52 - half, y, half * 2, 1);
      rect(c, "#a3cdfb", 52 - half, y, half * 1.6, 1);
      rect(c, "#d3eaff", 52 - half * 0.7, y, half * 0.22, 1);
    }
    rect(c, "#8fb4e6", 34, 1, 36, 7);
    rect(c, "#5a7fc0", 7, 52, 90, 4);
    rect(c, "#ffffff", 3, 66, 98, 7);
    [22, 44, 66].forEach((x) => { oval(c, "#5a7fc0", x + 7, 40, 4, 3); rect(c, "#d3eaff", x + 6, 39, 3, 2); });
  }),
  bridge: place((c) => {
    rect(c, "#cdeefd", 1, 1, 54, 54);
    rect(c, "#68bfe0", 1, 40, 54, 15);
    [["#7fb0ee", 5], ["#ff7f7a", 0]].forEach(([color, shift]) => {
      for (let i = 0; i <= 60; i += 1) rect(c, color, 28 + shift - Math.cos((i / 60) * Math.PI) * 21 - 2, 37 - Math.sin((i / 60) * Math.PI) * 24, 4, 4);
    });
    rect(c, "#ffe6cf", 1, 37, 54, 4);
    [10, 19, 28, 37, 46].forEach((x) => rect(c, "#ffffff", x, 24, 1, 13));
    [10, 44].forEach((x) => rect(c, "#d8c3ae", x, 41, 5, 8));
  }),
  tower: place((c) => {
    rect(c, "#cdeefd", 1, 1, 54, 54);
    rect(c, "#8dd2a0", 1, 47, 54, 8);
    rect(c, "#8f86a8", 27, 3, 2, 8);
    rect(c, "#ff7f7a", 26, 9, 4, 3);
    oval(c, "#f0d9c0", 28, 17, 12, 5);
    rect(c, "#7fb0ee", 17, 16, 23, 3);
    for (let y = 22; y < 50; y += 1) {
      const half = 4 + Math.round(((y - 22) / 28) ** 2 * 8);
      rect(c, "#ffe9d4", 28 - half, y, half * 2, 1);
      rect(c, "#dcc3aa", 28 + half * 0.4, y, half * 0.6, 1);
    }
    rect(c, "#7fb0ee", 27, 28, 3, 20);
  }),
  dome: place((c) => {
    rect(c, "#474a8c", 1, 1, 54, 54);
    [[8, 8], [20, 5], [44, 9], [50, 20], [6, 22], [34, 7]].forEach(([x, y]) => rect(c, "#fff0a0", x, y, 2, 2));
    oval(c, "#ffd9b8", 28, 33, 19, 18);
    oval(c, "#fff0dc", 22, 24, 7, 5);
    rect(c, "#f3f0fa", 4, 34, 48, 15);
    [8, 16, 24, 32, 40, 47].forEach((x) => rect(c, "#7fb0ee", x, 38, 3, 10));
    rect(c, "#8dd2a0", 1, 49, 54, 6);
  }),
  station: place((c) => {
    rect(c, "#aee0fb", 1, 1, 54, 54);
    [[13, 6], [30, 3]].forEach(([x, y]) => {
      rect(c, "#8aa9cc", x, y, 13, 40);
      rect(c, "#a9c6e2", x, y, 8, 40);
      rect(c, "#fff0dc", x + 5, y + 2, 1, 34);
    });
    rect(c, "#ffe6cf", 5, 34, 46, 12);
    [9, 18, 27, 36, 44].forEach((x) => rect(c, "#7fb0ee", x, 38, 5, 5));
    rect(c, "#5d4c80", 1, 50, 54, 2);
    rect(c, "#c9c2dc", 1, 46, 54, 4);
  }),
  forest: place((c) => {
    rect(c, "#cdeefd", 1, 1, 54, 54);
    rect(c, "#d8a878", 1, 47, 54, 8);
    [[12, 4, "#c9703f", "#e8985c"], [44, 6, "#5fb884", "#8fdda4"], [28, 2, "#d9823f", "#f4b06a"]].forEach(([x, top, dark, light]) => {
      rect(c, "#8a6157", x - 1, 38, 4, 14);
      for (let y = top; y < 42; y += 1) {
        const half = 1 + Math.round(((y - top) / 40) * 9 + ((y - top) % 6) / 2);
        rect(c, dark, x - half, y, half * 2 + 1, 1);
        rect(c, light, x - half, y, half, 1);
      }
    });
  }),
  lake: place((c) => {
    rect(c, "#ffcfc0", 1, 1, 54, 54);
    oval(c, "#fff0a0", 40, 13, 6, 6);
    oval(c, "#8f9fd6", 14, 28, 18, 12);
    oval(c, "#a9b8e6", 42, 30, 18, 9);
    rect(c, "#68bfe0", 1, 29, 54, 26);
    [[8, 34, 14], [28, 38, 18], [12, 44, 10], [34, 49, 14]].forEach(([x, y, w]) => rect(c, "#d9f2ff", x, y, w, 1));
    rect(c, "#a87c6a", 1, 41, 26, 3);
    [4, 13, 22].forEach((x) => rect(c, "#8a6157", x, 36, 2, 13));
  }),
  spa: place((c) => {
    rect(c, "#ffe3ec", 1, 1, 54, 54);
    oval(c, "#a79fc0", 28, 41, 24, 11);
    oval(c, "#cfc8e2", 28, 39, 23, 10);
    oval(c, "#7fd4e0", 28, 39, 18, 7);
    rect(c, "#d9f7f8", 18, 38, 12, 2);
    [16, 28, 40].forEach((x) => [[0, 27], [2, 23], [2, 19], [0, 15], [-2, 11], [0, 7]].forEach(([dx, y]) => rect(c, "#ff8fa3", x + dx - 1, y, 3, 4)));
  }),
  bike: place((c) => {
    rect(c, "#d9f2df", 1, 1, 54, 54);
    rect(c, "#f6dcbf", 1, 44, 54, 11);
    [14, 42].forEach((x) => { oval(c, "#3f3358", x, 37, 10, 10); oval(c, "#d9f2df", x, 37, 7, 7); rect(c, "#8f86a8", x, 28, 1, 18); rect(c, "#8f86a8", x - 9, 37, 18, 1); });
    for (let i = 0; i < 14; i += 1) { rect(c, "#4fae7b", 14 + i, 36 - i, 3, 3); rect(c, "#4fae7b", 27 + i * 0.9, 36 - i, 3, 3); }
    rect(c, "#4fae7b", 14, 36, 15, 3);
    rect(c, "#4fae7b", 25, 22, 16, 3);
    rect(c, "#4fae7b", 39, 17, 3, 21);
    rect(c, "#33262e", 36, 15, 9, 3);
    rect(c, "#33262e", 21, 17, 11, 4);
  }),
  lion: place((c) => {
    rect(c, "#fff0b8", 1, 1, 54, 54);
    oval(c, "#c9743a", 28, 29, 22, 22);
    oval(c, "#e8985c", 28, 28, 19, 19);
    oval(c, "#ffd98f", 28, 30, 14, 13);
    [22, 34].forEach((x) => { rect(c, "#33262e", x - 1, 25, 3, 5); rect(c, "#ffffff", x - 1, 25, 1, 2); });
    oval(c, "#fff6d8", 28, 36, 6, 4);
    oval(c, "#b8505f", 28, 33, 3, 1);
    rect(c, "#33262e", 28, 35, 1, 3);
    [17, 39].forEach((x) => oval(c, "#ff9f9a", x, 34, 2, 2));
  }),
  windmill: place((c) => {
    rect(c, "#7c72bd", 1, 1, 54, 54);
    rect(c, "#f3b3d0", 1, 26, 54, 14);
    [[4, 34, 8], [14, 30, 6], [40, 32, 9], [50, 28, 5]].forEach(([x, y, w]) => { rect(c, "#5c5ba4", x, y, w, 12); rect(c, "#ffe08a", x + 2, y + 3, 2, 2); });
    rect(c, "#5b8f98", 1, 42, 54, 13);
    for (let y = 22; y < 50; y += 1) rect(c, "#fbf8ff", 28 - 4 - (y - 22) / 6, y, 8 + (y - 22) / 3, 1);
    rect(c, "#c0567a", 22, 18, 13, 5);
    rect(c, "#8a6157", 26, 41, 5, 9);
    for (let i = 3; i < 17; i += 1) [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([dx, dy]) => rect(c, "#ffe9d4", 28 + dx * i, 20 + dy * i, 3, 3));
  }),
};

// 카드 뒤집기에 나오는 그림과 이름입니다. 위에서부터 난이도에 맞게 골라 씁니다.
export const PLACES = [
  ["bridge", "엑스포다리"], ["tower", "한빛탑"], ["dome", "국립중앙과학관"], ["station", "대전역"], ["forest", "장태산"],
  ["lake", "대청호"], ["spa", "유성온천"], ["bike", "타슈"], ["lion", "오월드"], ["windmill", "대동하늘공원"],
];
