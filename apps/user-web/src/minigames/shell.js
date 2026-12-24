// 칼국수 그릇 야바위: 호두과자가 든 그릇을 눈으로 따라가 찾는 게임입니다.
import { drawNumber, getSprite, loadFriend, oval, rect } from "./art.js";

export const ROUNDS = 10;
// 난이도별 그릇 수, 첫 판에 섞는 횟수, 한 번 섞는 시간(ms)입니다.
const LEVELS = [
  { bowls: 3, swaps: 3, pace: 620 },
  { bowls: 3, swaps: 5, pace: 430 },
  { bowls: 4, swaps: 6, pace: 360 },
];

/**
 * 입력: 난이도(0~2), 0~1 난수 함수.
 * 출력: 한 판의 상태와 update(ms)·choose(자리).
 * 역할: 그릇을 섞고 고른 답을 판정한다. 판마다 더 많이, 더 빨리 섞는다.
 * 호출 예시: const table = createShellTable(1); table.update(16); table.choose(0);
 */
export function createShellTable(level = 1, random = Math.random) {
  const rule = LEVELS[level];
  // order[자리] = 그릇 번호, prize = 호두과자가 든 그릇 번호
  const table = {
    bowls: rule.bowls, order: [...Array(rule.bowls).keys()], prize: 0, phase: "show", age: 0, swap: null,
    round: 1, score: 0, hearts: 3, streak: 0, found: 0, picked: -1, over: false, events: [],
  };
  let left = 0;

  const getPace = () => Math.max(170, rule.pace * 0.93 ** (table.round - 1));

  function startRound() {
    table.prize = Math.floor(random() * rule.bowls);
    table.phase = "show";
    table.age = 0;
    table.picked = -1;
    left = rule.swaps + Math.floor((table.round - 1) / 2);
  }

  function nextSwap() {
    if (left === 0) {
      table.phase = "choose";
      table.swap = null;
      return;
    }
    left -= 1;
    const from = Math.floor(random() * rule.bowls);
    const to = (from + 1 + Math.floor(random() * (rule.bowls - 1))) % rule.bowls;
    table.phase = "shuffle";
    table.swap = { from, to };
  }

  table.update = (ms) => {
    if (table.over) return;
    table.age += ms;
    if (table.phase === "show" && table.age > 1300) {
      table.age = 0;
      nextSwap();
    } else if (table.phase === "shuffle" && table.age >= getPace()) {
      const { from, to } = table.swap;
      [table.order[from], table.order[to]] = [table.order[to], table.order[from]];
      table.age = 0;
      nextSwap();
    } else if (table.phase === "reveal" && table.age > 1300) {
      if (table.hearts === 0 || table.round === ROUNDS) {
        table.over = true;
        return;
      }
      table.round += 1;
      startRound();
    }
  };
  table.getProgress = () => (table.phase === "shuffle" ? Math.min(1, table.age / getPace()) : 0);

  /** 자리를 고른다. 고를 때가 아니면 null, 아니면 맞았는지를 돌려준다. */
  table.choose = (slot) => {
    if (table.phase !== "choose" || slot < 0 || slot >= rule.bowls) return null;
    const isRight = table.order[slot] === table.prize;
    table.picked = slot;
    table.phase = "reveal";
    table.age = 0;
    if (isRight) {
      table.streak += 1;
      table.found += 1;
      table.score += 20 + (table.streak - 1) * 5;
    } else {
      table.streak = 0;
      table.hearts -= 1;
    }
    return isRight;
  };
  startRound();
  return table;
}

/** 야바위 화면을 만든다. */
export async function createShellGame({ figure, motion, level, onEvent }) {
  const keeper = await loadFriend(figure, ["happy", "sad", "surprised"]);
  const table = createShellTable(level);
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let gain = 0;
  let wasPhase = "show";

  const getCounter = () => size.top + (size.height - size.top) * 0.5;
  // 그릇이 셋이면 한 줄, 넷이면 두 줄로 놓습니다.
  const getSlot = (slot) => {
    const isGrid = table.bowls === 4;
    const columns = isGrid ? 2 : table.bowls;
    const gap = Math.min(isGrid ? 160 : 126, size.width / columns);
    return {
      x: size.width / 2 + ((slot % columns) - (columns - 1) / 2) * gap,
      y: getCounter() + (size.height - getCounter()) * 0.5 + 36 + (isGrid ? (Math.floor(slot / 2) - 0.5) * 124 + 14 : 0),
    };
  };

  function choose(slot) {
    const before = table.score;
    const isRight = table.choose(slot);
    if (isRight === null) return;
    gain = table.score - before;
    onEvent(isRight ? "gold" : "hurt", isRight ? "" : "앗, 다른 그릇이었어요!");
  }

  return {
    update(ms) {
      clock += ms;
      table.update(ms);
      if (table.phase === "choose" && wasPhase !== "choose") onEvent("count", "호두과자는 어디에 있을까요?");
      wasPhase = table.phase;
    },
    resize(next) { size = next; },
    press(x, y) {
      for (let slot = 0; slot < table.bowls; slot += 1) {
        const at = getSlot(slot);
        if (Math.abs(x - at.x) < 62 && y > at.y - 100 && y < at.y + 24) choose(slot);
      }
    },
    key(key) {
      if (!/^[1-4]$/.test(key)) return false;
      choose(Number(key) - 1);
      return true;
    },
    draw(context) {
      const { width, height, top } = size;
      const counter = getCounter();
      // 시장 골목: 불 켜진 천막과 가게입니다.
      rect(context, "#ffe9d4", 0, top, width, counter - top);
      for (let x = 0; x < width; x += 26) rect(context, (x / 26) % 2 ? "#ffffff" : "#ff8fa3", x, top, 26, 40);
      for (let x = 0; x < width; x += 26) oval(context, (x / 26) % 2 ? "#ffffff" : "#ff8fa3", x + 12, top + 40, 12, 8);
      [0.12, 0.88].forEach((rate) => {
        const x = width * rate;
        rect(context, "#6d4d5c", x - 1, top + 46, 2, 26);
        oval(context, "rgba(255, 240, 160, 0.5)", x, top + 88, 28, 28);
        oval(context, "#ffe08a", x, top + 86, 14, 13);
      });
      // 선반의 빵과 국수
      ["bread", "noodle", "walnut", "chive", "noodle", "croquette"].forEach((name, i) => {
        const x = (width * (i + 0.5)) / 6;
        if (Math.abs(x - width / 2) > 62) context.drawImage(getSprite(name), Math.round(x - 24), Math.round(counter - 104));
      });
      rect(context, "#c99b6f", 0, counter - 56, width, 8);
      const mood = table.phase === "reveal" ? (table.order[table.picked] === table.prize ? "happy" : "sad") : table.phase === "choose" ? "surprised" : "calm";
      const hop = table.phase === "shuffle" && !motion.isStill ? Math.round(Math.abs(Math.sin(clock / 120)) * 5) : 0;
      context.drawImage(keeper[mood], Math.round(width / 2 - 96), Math.round(counter - 172 - hop), 192, 192);
      rect(context, "#d39a68", 0, counter, width, height - counter);
      rect(context, "#f0c08f", 0, counter, width, 10);
      for (let y = counter + 50; y < height; y += 54) rect(context, "#c48a59", 0, y, width, 3);

      const progress = table.getProgress();
      const isLifted = (slot) => (table.phase === "show" && table.age < 950 && table.order[slot] === table.prize)
        || (table.phase === "reveal" && (slot === table.picked || table.order[slot] === table.prize));
      const slots = [...Array(table.bowls).keys()].map((slot) => {
        const at = { ...getSlot(slot), slot };
        if (table.swap && (slot === table.swap.from || slot === table.swap.to)) {
          const isFrom = slot === table.swap.from;
          const target = getSlot(isFrom ? table.swap.to : table.swap.from);
          // 서로 앞뒤로 비켜 가며 자리를 바꿉니다.
          at.x += (target.x - at.x) * progress;
          at.y += (target.y - at.y) * progress + Math.sin(progress * Math.PI) * (isFrom ? 26 : -26);
        }
        return at;
      });
      slots.sort((a, b) => a.y - b.y).forEach(({ x, y, slot }) => {
        oval(context, "rgba(74, 58, 112, 0.25)", x, y, 52, 11);
        const isUp = isLifted(slot);
        if (isUp && table.order[slot] === table.prize) context.drawImage(getSprite("walnut"), Math.round(x - 24), Math.round(y - 42));
        context.drawImage(getSprite("bowl"), Math.round(x - 52), Math.round(y - 70 - (isUp ? 52 : 0)));
      });
      if (table.phase === "reveal" && gain && mood === "happy") {
        const at = getSlot(table.picked);
        drawNumber(context, `+${gain}`, at.x, at.y - 160 - (motion.isStill ? 0 : Math.min(1, table.age / 600) * 14), "#ffe08a", 4);
      }
    },
    getHud: () => ({ score: table.score, hearts: table.hearts, step: `${table.round}/${ROUNDS}` }),
    isOver: () => table.over,
    getResult: () => ({ score: table.score, isClear: table.hearts > 0, line: "{total}판 중 {count}판에서 호두과자를 찾았어요", values: { count: table.found, total: table.round } }),
  };
}
