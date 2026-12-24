// 게임 목록의 카드 그림입니다. 168x92 한 장에 게임의 한 장면을 그립니다.
import { paintQuizScene } from "./quiz-scenes.js";
import { loadPoser } from "./poser.js";
import { FAMILY_REFS, getSprite, loadFriend, loadRider, makeCanvas, oval, rect } from "./art.js";

const WIDTH = 168;
const HEIGHT = 92;
const LINE = "#5d4c80";

/** 함께 하는 게임 표지에 대표 캐릭터와 겹치지 않는 친구 둘을 고른다. */
const getOthers = (figure) => [FAMILY_REFS[0], FAMILY_REFS[4], FAMILY_REFS[2]].filter((ref) => ref !== figure).slice(0, 2);

const PAINTERS = {
  async quiz(c, figure) {
    const friend = await loadFriend(figure, ["happy"]);
    c.drawImage(paintQuizScene("expo", WIDTH * 2, HEIGHT * 2, 144), 0, 0);
    c.drawImage(friend.happy, 40, 2, 88, 88);
    [[118, 8, "#ffe08a"], [22, 26, "#ff9aae"]].forEach(([x, y, color]) => {
      rect(c, LINE, x, y, 24, 24);
      rect(c, color, x + 2, y + 2, 20, 20);
      [[8, 6, 8, 3], [13, 6, 3, 7], [10, 11, 3, 4], [10, 17, 3, 3]].forEach(([dx, dy, w, h]) => rect(c, LINE, x + dx, y + dy, w, h));
    });
  },
  async jump(c, figure) {
    const [a, b, d] = await Promise.all([figure, ...getOthers(figure)].map((ref) => loadFriend(ref, ["happy"])));
    rect(c, "#aee0fb", 0, 0, WIDTH, 66);
    rect(c, "#f6dcbf", 0, 64, WIDTH, 28);
    for (let x = 0; x < WIDTH; x += 14) rect(c, ["#ff8fa3", "#ffe08a", "#8fdda4", "#8cc4f0"][(x / 14) % 4], x + 2, 3 + Math.sin((x / WIDTH) * Math.PI) * 6, 9, 9);
    [[b, 34], [a, 84], [d, 134]].forEach(([friend, x]) => { oval(c, "#d9b98f", x, 82, 16, 3); c.drawImage(friend.happy, x - 32, 12, 64, 64); });
    for (let i = 0; i <= 84; i += 1) { const y = 58 + Math.sin((i / 84) * Math.PI) * 28; rect(c, LINE, i * 2 - 1, y - 1, 4, 5); rect(c, i % 8 < 4 ? "#ff8fa3" : "#ffffff", i * 2, y, 2, 3); }
  },
  async nongak(c, figure) {
    const friends = await Promise.all([figure, ...getOthers(figure)].map((ref) => loadFriend(ref, ["happy"])));
    c.drawImage(paintQuizScene("tradition", WIDTH * 2, HEIGHT * 2, 150), 0, 0);
    friends.forEach(({ happy }, i) => {
      const x = 34 + i * 50;
      c.drawImage(happy, x - 32, 24, 64, 64);
      rect(c, "#3a3450", x - 11, 32, 22, 4);
      rect(c, "#3a3450", x - 6, 26, 12, 7);
      for (let k = 0; k < 12; k += 1) rect(c, "#ffffff", x + k * 1.7, 24 - Math.sin(k / 3) * 6, 2, 2);
      oval(c, LINE, x, 78, 13, 10);
      oval(c, ["#ff9a78", "#fff6e4", "#ffd35c"][i], x, 77, 11, 8);
    });
  },
  async tashu(c, figure) {
    const [frame] = await loadRider(figure);
    rect(c, "#aee0fb", 0, 0, WIDTH, 34);
    rect(c, "#a9e2b4", 0, 32, WIDTH, 60);
    for (let y = 34; y < HEIGHT; y += 2) {
      const half = 14 + (y - 34) * 1.05;
      rect(c, "#7fcdea", 0, y, 56 - (y - 34) * 0.95, 2);
      rect(c, "#f6dcbf", 84 - half, y, half * 2, 2);
      if (y % 16 < 8) [-0.36, 0.36].forEach((lane) => rect(c, "#ffffff", 84 + half * lane, y, 2, 2));
    }
    c.drawImage(getSprite("station"), 70, 8, 28, 28);
    c.drawImage(getSprite("strawberry"), 20, 46);
    c.drawImage(getSprite("bread"), 114, 40);
    c.drawImage(frame, 34, -8, 100, Math.round((frame.height / frame.width) * 100));
  },
  async spa(c, figure) {
    const [friend, other] = await Promise.all([loadFriend(figure, ["happy"]), loadFriend(FAMILY_REFS[4])]);
    rect(c, "#aee0fb", 0, 0, WIDTH, HEIGHT);
    for (let x = 0; x < WIDTH; x += 14) { rect(c, "#c99b6f", x, 18, 12, 40); rect(c, "#e0b88c", x, 18, 4, 40); }
    rect(c, "#f6dcbf", 0, 56, WIDTH, 36);
    [[46, friend.happy], [126, other.calm]].forEach(([x, picture]) => {
      c.drawImage(getSprite("bathBack"), x - 45, 50, 90, Math.round(getSprite("bathBack").height * 0.75));
      c.drawImage(picture, 0, 0, 128, 86, x - 40, 14, 80, 54);
      c.drawImage(getSprite("bathFront"), x - 45, 50, 90, Math.round(getSprite("bathFront").height * 0.75));
    });
    c.drawImage(getSprite("frame"), 6, 6, 80, 80);
  },
  async bites(c, figure) {
    const friend = await loadPoser(figure);
    rect(c, "#ffe6c8", 0, 0, WIDTH, HEIGHT);
    for (let x = 0; x < WIDTH; x += 24) rect(c, "#fff0dc", x, 0, 12, HEIGHT);
    c.drawImage(friend.open, 34, 6, 100, 100);
    [["bread", 66, -4, 38], ["soboro", 14, 12, 34], ["bread", 122, 26, 34], ["pepper", 124, -8, 32]].forEach(([name, x, y, side]) => c.drawImage(getSprite(name), x, y, side, side));
  },
  async poses(c, figure) {
    const friend = await loadFriend(figure, ["happy"]);
    rect(c, "#aee0fb", 0, 0, WIDTH, HEIGHT);
    rect(c, "#a9e2b4", 0, 68, WIDTH, 24);
    c.drawImage(getSprite("hanbit"), -14, 4, 90, 81);
    c.drawImage(getSprite("starDome"), 98, 18, 76, 65);
    c.save();
    c.translate(84, 54);
    c.rotate(-0.3);
    c.drawImage(friend.happy, -40, -42, 80, 80);
    c.restore();
    c.drawImage(getSprite("frame"), 42, 4, 84, 84);
  },
  shell(c) {
    rect(c, "#ffe9d4", 0, 0, WIDTH, HEIGHT);
    for (let x = 0; x < WIDTH; x += 14) rect(c, (x / 14) % 2 ? "#ffffff" : "#ff8fa3", x, 0, 14, 14);
    rect(c, "#d39a68", 0, 56, WIDTH, 36);
    rect(c, "#f0c08f", 0, 56, WIDTH, 5);
    const bowl = getSprite("bowl");
    c.drawImage(getSprite("walnut"), 65, 44, 38, 38);
    [[0, 38], [116, 38], [58, 8]].forEach(([x, y]) => c.drawImage(bowl, x, y, 52, 39));
  },
  memory(c) {
    rect(c, "#a9e2b4", 0, 0, WIDTH, HEIGHT);
    [["tower", 10], ["dome", 63], ["", 116]].forEach(([name, x], i) => {
      const y = i === 1 ? 10 : 18;
      rect(c, LINE, x, y, 44, 58);
      rect(c, name ? "#ffffff" : "#b9a5ee", x + 2, y + 2, 40, 54);
      if (name) c.drawImage(getSprite(name), x + 3, y + 9, 38, 38);
      else { rect(c, "#a592e0", x + 7, y + 7, 30, 44); rect(c, "#ffffff", x + 19, y + 22, 6, 14); rect(c, "#ffffff", x + 15, y + 26, 14, 6); }
    });
  },
  blocks(c) {
    rect(c, "#d3eaff", 0, 0, WIDTH, HEIGHT);
    const colors = { a: ["#ffd35c", "#d99f3c"], b: ["#8cc4f0", "#5a96cc"], c: ["#b9a5ee", "#8f7fd6"], d: ["#86d8a4", "#4fae7b"], e: ["#ff9aae", "#d8607a"], f: ["#ffb27a", "#d97f45"] };
    ["....cc....", "...cc.....", "..........", "a.dd....ff", "aadddbeeef", "abbbbb.eff"].forEach((row, y) => [...row].forEach((name, x) => {
      if (name === ".") return;
      rect(c, LINE, 14 + x * 14, 4 + y * 14, 14, 14);
      rect(c, colors[name][1], 15 + x * 14, 5 + y * 14, 12, 12);
      rect(c, colors[name][0], 15 + x * 14, 5 + y * 14, 10, 10);
    }));
    c.drawImage(getSprite("station"), 118, 2, 42, 42);
    rect(c, "#8a6157", 0, 88, WIDTH, 4);
  },
  async merge(c, figure) {
    const [big, ...small] = await Promise.all([figure, ...FAMILY_REFS.slice(0, 4)].map((ref) => loadFriend(ref, ["happy"])));
    rect(c, "#f3f8ff", 0, 0, WIDTH, HEIGHT);
    [[84, 48, 40, big.happy, "#fff0b8"], [28, 66, 24, small[0].calm, "#ffd5dd"], [140, 66, 24, small[1].calm, "#d9f7c8"], [34, 22, 17, small[2].calm, "#dbe8ff"], [138, 22, 17, small[3].calm, "#e2d8fb"]]
      .forEach(([x, y, r, picture, color]) => {
        oval(c, LINE, x, y, r, r);
        oval(c, color, x, y, r - 2, r - 2);
        const side = Math.round(r * 1.66);
        c.drawImage(picture, 10, 10, 108, 108, Math.round(x - side / 2), Math.round(y - side / 2), side, side);
      });
  },
  bakery(c) {
    rect(c, "#c99b6f", 0, 0, WIDTH, HEIGHT);
    ["flour", "flour", "steamed", "redbean", "bread", "strawberry"].forEach((name, i) => {
      const [x, y] = [21 + (i % 3) * 43, 4 + Math.floor(i / 3) * 43];
      rect(c, LINE, x, y, 40, 40);
      rect(c, ["#fbf4e2", "#fbf4e2", "#fff0dc", "#ffe6c8", "#ffd094", "#ffc0cc"][i], x + 2, y + 2, 36, 36);
      c.drawImage(getSprite(name), x + 2, y + 2, 36, 36);
    });
  },
  async flight(c, figure) {
    const friend = await loadFriend(figure, ["happy"]);
    rect(c, "#aee0fb", 0, 0, WIDTH, HEIGHT);
    [[24, 20], [96, 12]].forEach(([x, y]) => { oval(c, "#ffffff", x, y, 16, 6); oval(c, "#ffffff", x + 8, y - 5, 9, 6); });
    [[18, 48, "#5fb884", "#8fdda4"], [124, 34, "#d9823f", "#f4b06a"], [150, 56, "#5fb884", "#8fdda4"]].forEach(([x, top, dark, light]) => {
      for (let y = top; y < HEIGHT; y += 2) {
        const half = 2 + (y - top) * 0.28 + ((y - top) % 12) * 0.4;
        rect(c, dark, x - half, y, half * 2, 2);
        rect(c, light, x - half, y, half, 2);
      }
    });
    [[56, "#ff8fa3"], [86, "#7fb0ee"]].forEach(([x, color]) => { oval(c, "#6b4a5c", x, 14, 11, 13); oval(c, color, x, 14, 10, 12); rect(c, "#6d4d5c", x, 27, 1, 10); });
    c.drawImage(friend.happy, 35, 20, 72, 72);
  },
};

/**
 * 입력: 게임 이름, 대표 캐릭터 그림 주소.
 * 출력: 카드 그림 canvas.
 * 호출 예시: card.append(await paintCard("spa", figure));
 */
export async function paintCard(game, figure) {
  const canvas = makeCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  await PAINTERS[game](context, figure);
  return canvas;
}
