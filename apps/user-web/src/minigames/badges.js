// 게임 뱃지 그림: 도감 뱃지의 테두리를 그대로 쓰고 가운데에 게임마다 다른 그림을 얹습니다.
import { loadPoser } from "./poser.js";
import { FAMILY_REFS, getSprite, loadFriend, loadImage, makeCanvas, oval, rect } from "./art.js";

const LINE = "#3d2b6b";
const SIZE = 64;
const DEFAULT_REF = "/assets/ggumdori/default-1.gif";

/** 가운데 그림입니다. 32×32 칸에 그리고, 한 점은 2px입니다. */
const EMBLEMS = {
  quiz(c) {
    [["#ffe08a", 0], [LINE, 1]].forEach(([color, layer]) => {
      if (!layer) { rect(c, LINE, 4, 2, 24, 28); rect(c, color, 6, 4, 20, 24); return; }
      [[11, 7, 10, 4], [19, 9, 4, 8], [14, 14, 7, 4], [14, 16, 4, 4], [14, 22, 4, 4]].forEach(([x, y, w, h]) => rect(c, color, x, y, w, h));
    });
  },
  jump(c) {
    for (let i = 0; i <= 40; i += 1) {
      const angle = Math.PI * (i / 40);
      const [x, y] = [16 - Math.cos(angle) * 12, 9 + Math.sin(angle) * 17];
      rect(c, i % 8 < 4 ? "#ef6f86" : LINE, x - 1, y - 1, 4, 4);
    }
    [2, 26].forEach((x) => { rect(c, LINE, x, 0, 6, 12); rect(c, "#ffd35c", x + 2, 2, 2, 8); });
  },
  nongak(c) { c.drawImage(getSprite("janggu"), 0, 0, 32, 32); },
  tashu(c) {
    [[6, 22], [26, 22]].forEach(([x, y]) => { oval(c, LINE, x, y, 6, 6); oval(c, "#ffffff", x, y, 4, 4); rect(c, LINE, x - 1, y - 1, 2, 2); });
    [[8, 8, 6, 2], [10, 10, 2, 6], [6, 18, 10, 2], [10, 14, 12, 2], [16, 16, 2, 4], [18, 16, 2, 2], [20, 8, 2, 8], [22, 16, 2, 4], [24, 20, 2, 2], [6, 18, 2, 4], [20, 6, 6, 2]].forEach(([x, y, w, h]) => rect(c, "#2f9e7e", x, y, w, h));
  },
  async bites(c) { c.drawImage((await loadPoser(DEFAULT_REF)).faceOpen, 0, 2, 30, 30); c.drawImage(getSprite("bread"), 12, 0, 20, 20); },
  async poses(c) {
    c.drawImage((await loadPoser(DEFAULT_REF)).faceTilt, 2, 2, 28, 28);
    [[0, 0, 1, 1], [32, 0, -1, 1], [0, 32, 1, -1], [32, 32, -1, -1]].forEach(([x, y, dx, dy]) => {
      rect(c, LINE, dx > 0 ? x : x - 8, dy > 0 ? y : y - 2, 8, 2);
      rect(c, LINE, dx > 0 ? x : x - 2, dy > 0 ? y : y - 8, 2, 8);
    });
  },
  spa(c) { c.drawImage(getSprite("duck"), 0, 0, getSprite("duck").width, getSprite("duck").height, 0, 0, 32, 32); },
  blocks(c) {
    [[0, 20, "#ef8a6a"], [10, 20, "#ef8a6a"], [20, 20, "#7fb0ee"], [10, 10, "#ef8a6a"], [20, 10, "#7fb0ee"], [20, 0, "#7fb0ee"]].forEach(([x, y, color]) => {
      rect(c, LINE, x, y, 12, 12);
      rect(c, color, x + 2, y + 2, 8, 8);
      rect(c, "#ffffff", x + 2, y + 2, 4, 2);
    });
  },
  async merge(c) {
    const [big, small] = await Promise.all([FAMILY_REFS[0], FAMILY_REFS[4]].map((ref) => loadFriend(ref)));
    [[12, 18, 13, big], [26, 8, 7, small]].forEach(([x, y, r, friend]) => {
      oval(c, LINE, x, y, r, r);
      oval(c, "#ffffff", x, y, r - 2, r - 2);
      c.drawImage(friend.calm, 20, 14, 88, 88, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
    });
  },
};
const cache = new Map();

/** 게임과 난이도의 뱃지 그림을 만든다. 아직 못 받은 뱃지는 연보라 실루엣이다. */
export function paintBadge(game, level, isWon) {
  const name = `${game}:${isWon ? level : "locked"}`;
  if (!cache.has(name)) {
    cache.set(name, (async () => {
      const frame = await loadImage(`/assets/badge/badge_game_${isWon ? `lv${level + 1}` : "locked"}_64.png`);
      const badge = makeCanvas(SIZE, SIZE);
      const c = badge.getContext("2d");
      c.drawImage(frame, 0, 0);
      oval(c, isWon ? "#dff6f4" : "#e7e5f3", 31, 27, 19, 19);
      const emblem = makeCanvas(32, 32);
      const e = emblem.getContext("2d");
      e.imageSmoothingEnabled = false;
      await EMBLEMS[game]?.(e);
      if (!isWon) {
        e.globalCompositeOperation = "source-atop";
        e.globalAlpha = 0.78;
        rect(e, "#c3bbdd", 0, 0, 32, 32);
      }
      c.drawImage(emblem, 15, 11);
      return badge;
    })());
  }
  return cache.get(name);
}
