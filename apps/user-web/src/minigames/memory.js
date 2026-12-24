// @ts-check
// 대전 명소 기억 카드: 같은 명소 카드 두 장을 찾는 게임입니다.
import { getSprite, loadFriend, loadScene, drawScene, rect } from "./art.js";
import { PLACES } from "./daejeon-art.js";

// 난이도별 짝 수, 줄마다 카드 수, 제한 시간(초)입니다.
const LEVELS = [
  { pairs: 6, columns: 3, seconds: 60 },
  { pairs: 8, columns: 4, seconds: 60 },
  { pairs: 10, columns: 4, seconds: 60 },
];
const PEEK_MS = 2200;
const HIDE_MS = 750;

/**
 * 입력: 난이도(0~2), 0~1 난수 함수, 시간을 잴지 여부.
 * 출력: 한 판의 상태와 update(ms)·flip(카드 번호).
 * 역할: 카드를 섞고 짝을 판정한다. 남은 시간이 점수가 된다.
 * 호출 예시: const deck = createMemoryDeck(0); deck.flip(3);
 */
export function createMemoryDeck(level = 1, random = Math.random, isTimed = true) {
  const rule = LEVELS[level];
  const total = rule.seconds * 1000;
  const pick = [...PLACES.keys()];
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const kinds = shuffle(pick).slice(0, rule.pairs);
  const deck = {
    columns: rule.columns, total, left: total, peek: PEEK_MS, found: 0, pairs: rule.pairs, turns: 0, score: 0, streak: 0, over: false,
    cards: shuffle([...kinds, ...kinds]).map((kind) => ({ kind, isUp: false, isDone: false, turn: 0 })),
  };
  let open = [];
  let hideIn = 0;

  deck.update = (ms) => {
    if (deck.over) return;
    if (deck.peek > 0) deck.peek -= ms;
    else if (isTimed) deck.left = Math.max(0, deck.left - ms);
    if (hideIn > 0) {
      hideIn -= ms;
      if (hideIn <= 0) closeOpen();
    }
    deck.cards.forEach((card) => {
      const target = card.isUp || card.isDone || deck.peek > 0 ? 1 : 0;
      card.turn += Math.max(-ms / 140, Math.min(ms / 140, target - card.turn));
    });
    if (deck.left === 0) deck.over = true;
  };

  function closeOpen() {
    open.forEach((card) => { card.isUp = false; });
    open = [];
    hideIn = 0;
  }

  /** 카드를 뒤집는다. 결과(null·open·match·wrong·clear)를 돌려준다. */
  deck.flip = (index) => {
    const card = deck.cards[index];
    if (deck.over || deck.peek > 0 || !card || card.isDone || (card.isUp && !hideIn)) return null;
    // 틀린 두 장이 덮이기 전에 다음 카드를 눌러도 기다리지 않습니다.
    if (hideIn) closeOpen();
    card.isUp = true;
    open.push(card);
    if (open.length < 2) return "open";
    deck.turns += 1;
    if (open[0].kind !== open[1].kind) {
      deck.streak = 0;
      hideIn = HIDE_MS;
      return "wrong";
    }
    open.forEach((item) => { item.isDone = true; });
    open = [];
    deck.found += 1;
    deck.streak += 1;
    deck.score += 20 + (deck.streak - 1) * 10;
    if (deck.found < deck.pairs) return "match";
    if (isTimed) deck.score += Math.ceil(deck.left / 1000) * 3;
    deck.over = true;
    return "clear";
  };
  return deck;
}

/** 카드 뒤집기 화면을 만든다. */
export async function createMemoryGame({ figure, time, motion, level, isTimed, onEvent }) {
  const [scene, friend] = await Promise.all([loadScene(time), loadFriend(figure)]);
  const deck = createMemoryDeck(level, Math.random, isTimed);
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let cursor = -1;

  function getLayout() {
    const rows = Math.ceil(deck.cards.length / deck.columns);
    const gap = 8;
    const area = size.height - size.top - 32;
    const side = Math.min((size.width - 24 - gap * (deck.columns - 1)) / deck.columns, ((area - gap * (rows - 1)) / rows) / 1.18);
    const w = Math.floor(side);
    const h = Math.floor(side * 1.18);
    return {
      w, h, gap,
      left: Math.round((size.width - w * deck.columns - gap * (deck.columns - 1)) / 2),
      top: Math.round(size.top + (size.height - size.top - h * rows - gap * (rows - 1)) / 2),
    };
  }

  function flip(index) {
    const result = deck.flip(index);
    if (result === "match" || result === "clear") onEvent(result === "clear" ? "stop" : "gold", { template: "찾았어요! {place}", place: PLACES[deck.cards[index].kind][1] });
    else if (result) onEvent(result === "wrong" ? "miss" : "crack");
  }

  return {
    update(ms) { clock += ms; deck.update(ms); },
    resize(next) { size = next; },
    press(x, y) {
      const { w, h, gap, left, top } = getLayout();
      const column = Math.floor((x - left) / (w + gap));
      const row = Math.floor((y - top) / (h + gap));
      if (column >= 0 && column < deck.columns && row >= 0) flip(row * deck.columns + column);
    },
    key(key) {
      const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -deck.columns, ArrowDown: deck.columns }[key];
      if (move) cursor = cursor < 0 ? 0 : (cursor + move + deck.cards.length) % deck.cards.length;
      else if ((key === " " || key === "Enter") && cursor >= 0) flip(cursor);
      else return false;
      return true;
    },
    draw(context) {
      const { width, height } = size;
      const ground = size.top + Math.min(200, size.height * 0.24);
      drawScene(context, scene, width, ground, 100, motion.isStill ? 0 : clock);
      rect(context, scene.palette.grass[0], 0, ground, width, height - ground);
      const { w, h, gap, left, top } = getLayout();
      deck.cards.forEach((card, index) => {
        const x = left + (index % deck.columns) * (w + gap);
        const y = top + Math.floor(index / deck.columns) * (h + gap);
        // 뒤집히는 동안 가로로 좁아집니다.
        const turn = motion.isStill ? Math.round(card.turn) : card.turn;
        const wide = Math.max(4, Math.round(w * Math.abs(turn * 2 - 1)));
        const cardX = Math.round(x + (w - wide) / 2);
        const isFront = turn > 0.5;
        rect(context, "rgba(74, 58, 112, 0.25)", cardX, y + 4, wide, h);
        rect(context, index === cursor ? "#d64566" : "#5d4c80", cardX, y, wide, h);
        rect(context, isFront ? (card.isDone ? "#fff0b8" : "#ffffff") : "#b9a5ee", cardX + 2, y + 2, wide - 4, h - 4);
        const inner = Math.max(0, wide - 14);
        if (isFront) {
          const tall = Math.min(inner, h - 14);
          context.drawImage(getSprite(PLACES[card.kind][0]), cardX + 7, Math.round(y + (h - (w - 14)) / 2), inner, Math.min(w - 14, tall > 0 ? w - 14 : 0));
        } else {
          rect(context, "#a592e0", cardX + 6, y + 6, inner + 2, h - 12);
          context.drawImage(friend.calm, 20, 10, 88, 88, cardX + 9, Math.round(y + (h - w + 18) / 2), Math.max(1, wide - 18), w - 18);
        }
      });
    },
    getHud: () => ({
      score: deck.score, combo: deck.streak,
      ...(isTimed && { time: deck.left / deck.total, seconds: Math.ceil(deck.left / 1000), turnLeft: Math.ceil(deck.left / 1000), turnTotal: deck.total / 1000 }),
    }),
    isOver: () => deck.over,
    getResult: () => ({ score: deck.score, isClear: deck.found === deck.pairs, line: "{turns}번 뒤집어 명소 {count}곳을 찾았어요", values: { turns: deck.turns, count: deck.found } }),
  };
}
