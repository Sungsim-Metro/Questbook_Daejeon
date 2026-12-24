// 밀가루 두 포대: 같은 빵을 밀어 합쳐 딸기시루까지 만드는 게임입니다. (2048 방식)
import { getSprite, rect } from "./art.js";

// 합칠 때마다 다음 빵이 됩니다. 마지막이 목표인 딸기시루입니다.
export const BREADS = [
  ["flour", "밀가루"], ["steamed", "찐빵"], ["redbean", "단팥빵"], ["soboro", "소보로빵"], ["bread", "튀김소보로"], ["chive", "부추빵"],
  ["croquette", "고로케"], ["croissant", "크루아상"], ["roll", "롤케이크"], ["cream", "생크림케이크"], ["strawberry", "딸기시루"],
];
const TILE_COLORS = ["#fbf4e2", "#fff0dc", "#ffe6c8", "#ffdcae", "#ffd094", "#e6f3c8", "#ffc7a0", "#ffe08a", "#e2d8fb", "#d3eaff", "#ffc0cc"];
// 난이도별 판 크기와 찐빵이 바로 나올 비율, 처음 놓이는 탄 빵(못 움직이는 칸) 수입니다.
const LEVELS = [{ side: 5, steamed: 0.1, burnt: 0 }, { side: 4, steamed: 0.1, burnt: 0 }, { side: 5, steamed: 0.25, burnt: 5 }];
const BURNT = -2;

/**
 * 입력: 난이도(0~2), 0~1 난수 함수.
 * 출력: 판 상태와 slide("left"|"right"|"up"|"down").
 * 역할: 빵을 한쪽으로 밀고 같은 빵을 합친다. 더 밀 곳이 없으면 끝난다.
 * 호출 예시: const oven = createOven(1); oven.slide("left");
 */
export function createOven(level = 1, random = Math.random) {
  const rule = LEVELS[level];
  const { side } = rule;
  const oven = { side, cells: Array(side * side).fill(-1), moves: [], added: -1, score: 0, biggest: 0, over: false, isClear: false };

  function add() {
    const empty = oven.cells.flatMap((kind, i) => (kind === -1 ? [i] : []));
    if (!empty.length) return;
    const at = empty[Math.floor(random() * empty.length)];
    oven.cells[at] = random() < rule.steamed ? 1 : 0;
    oven.added = at;
  }

  // 미는 방향의 앞쪽부터 칸 번호를 늘어놓은 줄들입니다.
  const getLines = (direction) => [...Array(side).keys()].map((line) => {
    const cells = [...Array(side).keys()].map((i) => (direction === "left" || direction === "right" ? line * side + i : i * side + line));
    return direction === "right" || direction === "down" ? cells.reverse() : cells;
  });

  function plan(direction) {
    const next = Array(side * side).fill(-1);
    const moves = [];
    let points = 0;
    let made = -1;
    getLines(direction).forEach((line) => {
      let target = 0;
      let canMerge = false;
      line.forEach((cell, i) => {
        const kind = oven.cells[cell];
        if (kind === -1) return;
        if (kind === BURNT) {
          next[cell] = BURNT;
          target = i + 1;
          canMerge = false;
          return;
        }
        if (canMerge && next[line[target - 1]] === kind && kind < BREADS.length - 1) {
          next[line[target - 1]] = kind + 1;
          moves.push({ from: cell, to: line[target - 1], kind, isMerged: true });
          points += 2 ** (kind + 2);
          made = Math.max(made, kind + 1);
          canMerge = false;
          return;
        }
        next[line[target]] = kind;
        moves.push({ from: cell, to: line[target], kind, isMerged: false });
        target += 1;
        canMerge = true;
      });
    });
    return { next, moves, points, made, isMoved: moves.some(({ from, to }) => from !== to) };
  }

  /** 민다. 움직이지 않으면 null, 움직이면 새로 만든 가장 큰 빵 번호(없으면 -1)를 돌려준다. */
  oven.slide = (direction) => {
    if (oven.over) return null;
    const result = plan(direction);
    if (!result.isMoved) return null;
    oven.cells = result.next;
    oven.moves = result.moves;
    oven.score += result.points;
    const isNew = result.made > oven.biggest;
    oven.biggest = Math.max(oven.biggest, result.made);
    add();
    if (oven.biggest === BREADS.length - 1) {
      oven.isClear = true;
      oven.over = true;
    } else if (!["left", "right", "up", "down"].some((way) => plan(way).isMoved)) {
      oven.over = true;
    }
    return { made: result.made, isNew };
  };

  // 탄 빵은 서로 붙지 않게 놓아 길이 막히지 않게 합니다.
  if (rule.burnt) {
    const spots = [6, 8, 12, 16, 18];
    spots.slice(0, rule.burnt - 2 - Math.floor(random() * 2)).forEach((at) => { oven.cells[at] = BURNT; });
  }
  add();
  add();
  return oven;
}

/** 빵 합치기 화면을 만든다. */
export async function createBakeryGame({ motion, level, onEvent }) {
  const oven = createOven(level);
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let slideAge = 999;
  let hasMoved = false;
  let start = null;

  function getLayout() {
    const board = Math.min(size.width - 24, size.height - size.top - 150, 480);
    const gap = 6;
    const tile = Math.floor((board - gap * (oven.side + 1)) / oven.side);
    const wide = tile * oven.side + gap * (oven.side + 1);
    return { tile, gap, wide, left: Math.round((size.width - wide) / 2), top: Math.round(size.top + 116 + Math.max(0, (size.height - size.top - 140 - wide) * 0.35)) };
  }
  const getSpot = (cell, { tile, gap, left, top }) => ({
    x: left + gap + (cell % oven.side) * (tile + gap), y: top + gap + Math.floor(cell / oven.side) * (tile + gap),
  });

  function slide(direction) {
    const result = oven.slide(direction);
    if (!result) return;
    slideAge = 0;
    const isFirst = !hasMoved;
    hasMoved = true;
    if (isFirst && oven.cells.includes(BURNT)) {
      onEvent("tick", "탄 빵은 움직이지 않아요!");
      return;
    }
    if (result.made < 0) {
      onEvent("tick");
    } else {
      const [, name] = BREADS[result.made];
      onEvent(result.made > 5 ? "gold" : "bread", result.isNew && result.made > 1 ? { template: "갓 구운 {bread}!", names: { bread: name } } : "");
    }
  }

  function drawTile(context, kind, x, y, tile, zoom = 1) {
    const side = Math.round(tile * zoom);
    const shift = Math.round((tile - side) / 2);
    rect(context, "#5d4c80", x + shift, y + shift, side, side);
    rect(context, kind === BURNT ? "#5b4256" : TILE_COLORS[kind], x + shift + 2, y + shift + 2, side - 4, side - 4);
    if (kind === BURNT) {
      rect(context, "#8a6157", x + tile * 0.25, y + tile * 0.3, tile * 0.5, tile * 0.12);
      rect(context, "#8a6157", x + tile * 0.25, y + tile * 0.58, tile * 0.5, tile * 0.12);
      return;
    }
    const picture = getSprite(BREADS[kind][0]);
    // 도트가 고르게 보이도록 1배나 1.5배로만 키웁니다.
    const art = tile >= 80 ? 72 : 48;
    context.drawImage(picture, Math.round(x + (tile - art * zoom) / 2), Math.round(y + (tile - art * zoom) / 2), art * zoom, art * zoom);
  }

  return {
    update(ms) {
      clock += ms;
      slideAge += ms;
    },
    resize(next) { size = next; },
    pointer(type, x, y) {
      if (type === "down") start = [x, y];
      if (type === "cancel") start = null;
      if ((type === "move" || type === "up") && start) {
        const [dx, dy] = [x - start[0], y - start[1]];
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 26) {
          slide(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down");
          start = null;
        }
      }
    },
    key(key) {
      const direction = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }[key];
      if (direction) slide(direction);
      return Boolean(direction);
    },
    draw(context) {
      const { width, height, top: hud } = size;
      const layout = getLayout();
      const { tile, wide, left, top } = layout;
      // 빵집 벽과 진열대
      rect(context, "#fff0dc", 0, hud, width, height);
      for (let y = hud, i = 0; y < height; y += 24, i += 1) {
        for (let x = i % 2 ? -24 : 0; x < width; x += 48) rect(context, "#ffe6c8", x, y, 24, 24);
      }
      for (let x = 0; x < width; x += 28) rect(context, (x / 28) % 2 ? "#ffffff" : "#4fae7b", x, hud, 28, 22);
      rect(context, "#3f8f63", 0, hud + 22, width, 3);
      // 지금까지 만든 빵을 진열합니다. 아직이면 그림자로 둡니다.
      const gap = (width - 16) / BREADS.length;
      BREADS.forEach(([name], i) => {
        const x = Math.round(8 + gap * i + gap / 2);
        const isMade = i <= oven.biggest;
        rect(context, isMade ? "#ffffff" : "#e8d3bd", x - gap / 2 + 1, hud + 46, gap - 2, 34);
        if (isMade) context.drawImage(getSprite(name), x - 12, hud + 50, 24, 24);
        else rect(context, "#cdb29a", x - 2, hud + 60, 4, 4);
      });
      rect(context, "#a87c6a", 0, hud + 80, width, 8);

      rect(context, "#5d4c80", left - 4, top - 4, wide + 8, wide + 12);
      rect(context, "#c99b6f", left - 2, top - 2, wide + 4, wide + 8);
      oven.cells.forEach((kind, cell) => {
        const { x, y } = getSpot(cell, layout);
        rect(context, "#e0b88c", x, y, tile, tile);
        if (kind === BURNT) drawTile(context, BURNT, x, y, tile);
      });
      const rate = motion.isStill ? 1 : Math.min(1, slideAge / 110);
      if (rate < 1) {
        oven.moves.forEach(({ from, to, kind }) => {
          const a = getSpot(from, layout);
          const b = getSpot(to, layout);
          drawTile(context, kind, Math.round(a.x + (b.x - a.x) * rate), Math.round(a.y + (b.y - a.y) * rate), tile);
        });
      } else {
        const pop = motion.isStill ? 0 : Math.max(0, 1 - Math.abs(slideAge - 170) / 60);
        const merged = new Set(oven.moves.filter((move) => move.isMerged).map((move) => move.to));
        oven.cells.forEach((kind, cell) => {
          if (kind < 0) return;
          const { x, y } = getSpot(cell, layout);
          const grow = motion.isStill || cell !== oven.added ? 1 : Math.min(1, Math.max(0.3, (slideAge - 110) / 110));
          drawTile(context, kind, x, y, tile, merged.has(cell) ? 1 + pop * 0.1 : grow);
        });
      }
    },
    getHud: () => ({ score: oven.score, progress: oven.biggest / (BREADS.length - 1), step: `${oven.biggest + 1}/${BREADS.length}` }),
    isOver: () => oven.over,
    getResult: () => ({ score: oven.score, isClear: oven.isClear, line: "가장 크게 만든 빵: {bread}", names: { bread: BREADS[oven.biggest][1] } }),
  };
}
