// 대전역 화물칸 채우기: 내려오는 짐을 돌려 쌓아 한 줄을 채우면 열차에 실립니다.
import { drawNumber, drawScene, loadScene, rect } from "./art.js";

export const COLUMNS = 10;
export const ROWS = 17;
// 난이도별 짐이 한 칸 내려오는 시간(ms), 목표 줄 수, 가장 빠를 때의 시간, 바닥에서 버티는 시간, 처음부터 쌓여 있는 줄 수입니다.
const LEVELS = [
  { pace: 850, goal: 12, fastest: 90, rest: 420, junk: 0 },
  { pace: 600, goal: 25, fastest: 90, rest: 420, junk: 0 },
  { pace: 260, goal: 40, fastest: 70, rest: 330, junk: 6 },
];
const LINE_POINTS = [0, 100, 250, 450, 700];

// 짐 모양입니다. 숫자는 정사각형 상자 안에서 칠할 칸의 번호입니다.
const SHAPES = [
  { size: 4, cells: [4, 5, 6, 7] }, { size: 2, cells: [0, 1, 2, 3] }, { size: 3, cells: [1, 3, 4, 5] }, { size: 3, cells: [1, 2, 3, 4] },
  { size: 3, cells: [0, 1, 4, 5] }, { size: 3, cells: [0, 3, 4, 5] }, { size: 3, cells: [2, 3, 4, 5] },
];
// 짐마다 색(그늘·바탕·윗빛)이 다릅니다. 밀가루·온천 수건·타슈 부품 같은 대전역의 짐입니다.
const COLORS = [
  ["#5a96cc", "#8cc4f0", "#d3eaff"], ["#d99f3c", "#ffd35c", "#fff3b8"], ["#8f7fd6", "#b9a5ee", "#e2d8fb"], ["#4fae7b", "#86d8a4", "#ccf4d4"],
  ["#d8607a", "#ff9aae", "#ffd5dd"], ["#5f7fd0", "#90aaf0", "#d4defc"], ["#d97f45", "#ffb27a", "#ffe0c4"],
];

const getCells = ({ kind, turn, x, y }) => {
  const { size, cells } = SHAPES[kind];
  return cells.map((cell) => {
    let [cx, cy] = [cell % size, Math.floor(cell / size)];
    for (let i = 0; i < turn; i += 1) [cx, cy] = [size - 1 - cy, cx];
    return [x + cx, y + cy];
  });
};

/**
 * 입력: 난이도(0~2), 0~1 난수 함수.
 * 출력: 화물칸 상태와 update(ms)·move(-1|1)·turn()·soft()·drop().
 * 역할: 짐을 내리고 쌓고, 찬 줄을 열차에 실어 보낸다. 목표 줄 수를 채우면 끝난다.
 * 호출 예시: const yard = createBlockYard(1); yard.move(-1); yard.drop();
 */
export function createBlockYard(level = 1, random = Math.random) {
  const rule = LEVELS[level];
  const yard = {
    grid: Array.from({ length: ROWS }, () => Array(COLUMNS).fill(-1)), piece: null, next: 0,
    score: 0, lines: 0, goal: rule.goal, over: false, isClear: false, events: [],
  };
  let bag = [];
  let fall = 0;
  let rest = 0;

  // 일곱 모양을 한 번씩 섞어 내보내 같은 짐만 계속 나오지 않게 합니다.
  const draw = () => {
    if (!bag.length) bag = [0, 1, 2, 3, 4, 5, 6].map((kind) => [random(), kind]).sort((a, b) => a[0] - b[0]).map(([, kind]) => kind);
    return bag.pop();
  };
  const fits = (piece) => getCells(piece).every(([x, y]) => x >= 0 && x < COLUMNS && y < ROWS && (y < 0 || yard.grid[y][x] < 0));
  const tryPiece = (change) => {
    const next = { ...yard.piece, ...change };
    if (yard.over || !fits(next)) return false;
    yard.piece = next;
    rest = 0;
    return true;
  };

  function spawn() {
    const kind = yard.next;
    yard.next = draw();
    yard.piece = { kind, turn: 0, x: Math.floor((COLUMNS - SHAPES[kind].size) / 2), y: kind === 0 ? -1 : 0 };
    fall = 0;
    rest = 0;
    if (!fits(yard.piece)) yard.over = true;
  }

  function lock() {
    getCells(yard.piece).forEach(([x, y]) => { if (y >= 0) yard.grid[y][x] = yard.piece.kind; });
    const kept = yard.grid.filter((row) => row.some((cell) => cell < 0));
    const cleared = ROWS - kept.length;
    if (cleared) {
      yard.grid = [...Array.from({ length: cleared }, () => Array(COLUMNS).fill(-1)), ...kept];
      yard.lines += cleared;
      yard.score += LINE_POINTS[cleared];
      yard.events.push({ type: "line", count: cleared, points: LINE_POINTS[cleared] });
      if (yard.lines >= yard.goal) {
        yard.over = true;
        yard.isClear = true;
        return;
      }
    } else {
      yard.events.push({ type: "lock" });
    }
    spawn();
  }

  yard.getPace = () => Math.max(rule.fastest, rule.pace * 0.94 ** yard.lines);
  yard.update = (ms) => {
    if (yard.over) return;
    fall += ms;
    if (fits({ ...yard.piece, y: yard.piece.y + 1 })) {
      if (fall >= yard.getPace()) {
        fall = 0;
        yard.piece.y += 1;
      }
    } else {
      // 바닥에 닿아도 잠깐은 옆으로 밀어 넣을 수 있습니다.
      rest += ms;
      if (rest > rule.rest) lock();
    }
  };
  yard.move = (direction) => tryPiece({ x: yard.piece.x + direction });
  yard.turn = () => {
    const turn = (yard.piece.turn + 1) % 4;
    // 벽이나 짐에 걸리면 옆·위로 한두 칸 비켜 돌립니다.
    return [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]].some(([dx, dy]) => tryPiece({ turn, x: yard.piece.x + dx, y: yard.piece.y + dy }));
  };
  yard.soft = () => {
    const isMoved = tryPiece({ y: yard.piece.y + 1 });
    if (isMoved) { fall = 0; yard.score += 1; }
    return isMoved;
  };
  yard.getGhost = () => {
    const ghost = { ...yard.piece };
    while (fits({ ...ghost, y: ghost.y + 1 })) ghost.y += 1;
    return ghost;
  };
  yard.drop = () => {
    if (yard.over) return;
    const ghost = yard.getGhost();
    yard.score += (ghost.y - yard.piece.y) * 2;
    yard.piece = ghost;
    lock();
  };
  yard.getCells = getCells;
  // 상에서는 앞 열차가 남긴 짐이 구멍 하나씩만 비운 채 쌓여 있습니다.
  for (let i = 0; i < rule.junk; i += 1) {
    const hole = Math.floor(random() * COLUMNS);
    yard.grid[ROWS - 1 - i] = Array.from({ length: COLUMNS }, (_, x) => (x === hole ? -1 : (i + x) % SHAPES.length));
  }
  yard.next = draw();
  spawn();
  return yard;
}

function drawBox(context, kind, x, y, side) {
  const [dark, base, light] = COLORS[kind];
  const edge = Math.max(2, Math.round(side * 0.12));
  rect(context, "#5d4c80", x, y, side, side);
  rect(context, dark, x + 1, y + 1, side - 2, side - 2);
  rect(context, base, x + 1, y + 1, side - 2 - edge, side - 2 - edge);
  rect(context, light, x + 1, y + 1, side - 2 - edge, edge);
  // 짐을 묶은 끈입니다.
  rect(context, dark, x + Math.round(side / 2) - 1, y + 1, 2, side - 2);
}

/** 화물칸 채우기 화면을 만든다. */
export async function createBlocksGame({ time, motion, level, onEvent }) {
  const scene = await loadScene(time);
  const yard = createBlockYard(level);
  const effects = [];
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let train = 9999;
  let start = null;

  function getLayout() {
    const bottom = 92;
    const header = 58;
    const cell = Math.floor(Math.min((size.width - 20) / COLUMNS, (size.height - size.top - bottom - header) / ROWS));
    return { cell, left: Math.round((size.width - cell * COLUMNS) / 2), top: size.top + header };
  }

  function act(name) {
    if (yard.over) return;
    if (name === "left" || name === "right") { if (yard.move(name === "left" ? -1 : 1)) onEvent("tick"); }
    else if (name === "turn") { if (yard.turn()) onEvent("crack"); }
    else if (name === "down") yard.soft();
    else yard.drop();
  }

  /** 예시 화면이 짐을 놓을 자리를 고른다. 구멍과 높이가 가장 적은 곳이다. */
  function choose() {
    let best = null;
    for (let turn = 0; turn < 4; turn += 1) {
      for (let x = -2; x < COLUMNS; x += 1) {
        const at = (y) => yard.getCells({ ...yard.piece, turn, x, y });
        const isFree = (y) => at(y).every(([cx, cy]) => cx >= 0 && cx < COLUMNS && cy < ROWS && (cy < 0 || yard.grid[cy][cx] < 0));
        let { y } = yard.piece;
        if (!isFree(y)) continue;
        while (isFree(y + 1)) y += 1;
        const cells = at(y);
        const holes = cells.filter(([cx, cy]) => cy + 1 < ROWS && yard.grid[cy + 1]?.[cx] < 0 && !cells.some(([ox, oy]) => ox === cx && oy === cy + 1)).length;
        const cost = holes * 6 - cells.reduce((sum, [, cy]) => sum + cy, 0);
        if (!best || cost < best.cost) best = { cost, turn, x };
      }
    }
    return best;
  }
  let plan = null;
  let planned = null;
  let nextMove = 500;

  return {
    demo() {
      if (clock < nextMove) return null;
      nextMove = clock + 260;
      if (planned !== yard.lines * 1000 + yard.grid.flat().filter((cell) => cell >= 0).length) {
        planned = yard.lines * 1000 + yard.grid.flat().filter((cell) => cell >= 0).length;
        plan = choose();
      }
      const { cell, left, top } = getLayout();
      const spot = [left + (yard.piece.x + 1.5) * cell, top + (yard.piece.y + 3) * cell];
      const name = !plan ? "drop" : yard.piece.turn !== plan.turn ? "turn" : yard.piece.x === plan.x ? "drop" : yard.piece.x > plan.x ? "left" : "right";
      act(name);
      return spot;
    },
    // 화면 아래에 놓는 버튼입니다. [이름, 글자나 icon 그림 이름, 읽어 줄 말, 누르고 있으면 되풀이]
    buttons: [["left", "◀", "왼쪽으로", true], ["right", "▶", "오른쪽으로", true], ["turn", "iconTurn", "돌리기"], ["down", "▼", "천천히 내리기", true], ["drop", "iconDrop", "바로 내려놓기"]],
    act,
    update(ms) {
      clock += ms;
      train += ms;
      yard.update(ms);
      yard.events.splice(0).forEach((event) => {
        if (event.type === "lock") {
          onEvent("hit");
          return;
        }
        train = 0;
        effects.push({ points: event.points, age: 0, life: 900 });
        onEvent(event.count >= 3 ? "stop" : "gold", { template: "화물 {count}줄 출발!", values: { count: event.count } });
      });
      effects.forEach((effect) => { effect.age += ms; });
      if (effects[0]?.age >= effects[0]?.life) effects.shift();
    },
    resize(next) { size = next; },
    // 옆으로 밀면 따라 움직이고, 톡 누르면 돌고, 아래로 빠르게 밀면 내려놓습니다.
    pointer(type, x, y) {
      const { cell } = getLayout();
      if (type === "down") {
        start = { x, y, at: clock, startY: y, isMoved: false };
      } else if (type === "move" && start) {
        while (Math.abs(x - start.x) >= cell * 0.8) {
          const direction = Math.sign(x - start.x);
          act(direction < 0 ? "left" : "right");
          start.x += direction * cell * 0.8;
          start.isMoved = true;
        }
      } else if (type === "up" && start) {
        if (!start.isMoved && y - start.startY > 50) act("drop");
        else if (!start.isMoved && Math.abs(y - start.startY) < 16) act("turn");
        start = null;
      } else {
        start = null;
      }
    },
    key(key) {
      const name = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "turn", ArrowDown: "down", " ": "drop" }[key];
      if (name) act(name);
      return Boolean(name);
    },
    draw(context) {
      const { width, height } = size;
      const { cell, left, top } = getLayout();
      drawScene(context, scene, width, size.top + 214, 190, motion.isStill ? 0 : clock);
      rect(context, "#8f86a8", 0, size.top + 214, width, height);
      for (let y = size.top + 230; y < height; y += 22) rect(context, "#7d7598", 0, y, width, 6);

      // 화물칸
      const w = cell * COLUMNS;
      const h = cell * ROWS;
      rect(context, "#5d4c80", left - 6, top - 4, w + 12, h + 12);
      rect(context, "#c0567a", left - 4, top - 4, w + 8, h + 10);
      rect(context, "#fbf8ff", left, top, w, h);
      for (let x = 0; x < COLUMNS; x += 2) rect(context, "#f0eaf9", left + x * cell, top, cell, h);
      yard.grid.forEach((row, y) => row.forEach((kind, x) => { if (kind >= 0) drawBox(context, kind, left + x * cell, top + y * cell, cell); }));
      if (!yard.over) {
        yard.getCells(yard.getGhost()).forEach(([x, y]) => {
          if (y < 0) return;
          rect(context, COLORS[yard.piece.kind][0], left + x * cell + 2, top + y * cell + 2, cell - 4, cell - 4);
          rect(context, "#fbf8ff", left + x * cell + 4, top + y * cell + 4, cell - 8, cell - 8);
        });
        yard.getCells(yard.piece).forEach(([x, y]) => { if (y >= 0) drawBox(context, yard.piece.kind, left + x * cell, top + y * cell, cell); });
      }

      // 다음 짐과 떠나는 열차
      rect(context, "#5d4c80", left - 6, top - 54, 82, 44);
      rect(context, "#fbf8ff", left - 4, top - 52, 78, 40);
      const cells = getCells({ kind: yard.next, turn: 0, x: 0, y: 0 });
      const wide = Math.max(...cells.map(([x]) => x)) + 1;
      const low = Math.min(...cells.map(([, y]) => y));
      const tall = Math.max(...cells.map(([, y]) => y)) + 1 - low;
      cells.forEach(([x, y]) => drawBox(context, yard.next, left + 35 - wide * 8 + x * 16, top - 32 - tall * 8 + (y - low) * 16, 16));
      rect(context, "#5d4c80", left + 84, top - 16, w - 78, 4);
      const run = motion.isStill ? 60 : (train / 1600) * (w + 120);
      if (train < 1600) {
        context.save();
        context.beginPath();
        context.rect(left + 84, top - 54, w - 78, 40);
        context.clip();
        for (let i = 0; i < 4; i += 1) {
          const x = left + 60 + run - i * 46;
          rect(context, "#5d4c80", x, top - 44, 42, 26);
          rect(context, i ? "#ff9aae" : "#7fb0ee", x + 2, top - 42, 38, 20);
          rect(context, "#ffffff", x + 6, top - 38, i ? 0 : 26, 8);
          [8, 30].forEach((wheel) => rect(context, "#3f3358", x + wheel, top - 20, 6, 4));
        }
        context.restore();
      }
      effects.forEach((effect) => drawNumber(context, `+${effect.points}`, width / 2, top + h * 0.4 - (motion.isStill ? 0 : (effect.age / effect.life) * 30), "#ffe08a", 5));
    },
    getHud: () => ({ score: yard.score, progress: Math.min(1, yard.lines / yard.goal), step: `${Math.min(yard.lines, yard.goal)}/${yard.goal}` }),
    isOver: () => yard.over,
    getResult: () => ({ score: yard.score, isClear: yard.isClear, line: "화물 {count}줄을 열차에 실어 보냈어요", values: { count: yard.lines } }),
  };
}
