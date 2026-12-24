// 대전 표정 여행: 명소마다 나오는 동작을 고개와 입으로 따라 하는 게임입니다.
import { drawNumber, drawScene, getSprite, loadScene, rect } from "./art.js";
import { drawWindowFrame, layoutWindow } from "./face-cam.js";
import { loadPoser } from "./poser.js";
import { drawSoft, loadSoftArt } from "./soft-art.js";

/** @typedef {"open" | "up" | "down" | "left" | "right" | "near"} Move */
// 명소와 거기서 하는 동작입니다. 왼쪽과 오른쪽은 거울처럼 보이는 화면의 쪽입니다.
const STOPS = [
  { place: "한빛탑", art: "hanbit", move: "up", text: "꼭대기까지 올려다보기" },
  { place: "빵집 골목", art: "bakery", move: "open", text: "입 크게 벌려 한 입!" },
  { place: "대전시민천문대", art: "starDome", move: "near", text: "망원경에 얼굴 가까이" },
  { place: "유성온천", art: "spaPark", move: "down", text: "고개 숙여 족욕탕 보기" },
  { place: "엑스포다리", art: "expoBridge", move: "left", text: "고개를 왼쪽으로 갸웃" },
  { place: "갑천 자전거길", art: "riverBike", move: "right", text: "고개를 오른쪽으로 갸웃" },
];
// 난이도별 한 동작의 시간(ms), 끝으로 갈수록 줄어드는 비율, 버티는 시간, 목표입니다. pair 는 입까지 함께 벌리는 비율입니다.
const LEVELS = [
  { limit: 6500, shrink: 0.2, hold: 250, goal: 8, pair: 0 },
  { limit: 4300, shrink: 0.3, hold: 300, goal: 12, pair: 0 },
  { limit: 3200, shrink: 0.35, hold: 300, goal: 16, pair: 0.5 },
];
const REST_MS = 850;
const SOFT = [...STOPS.map(({ art }) => art), "ggumdori-calm", "ggumdori-happy", "ggumdori-sad", "ggumdori-open"];
// 시작할 때의 얼굴과 견주어 이만큼 달라지면 그 동작으로 봅니다. 기울기는 라디안, 끄덕임은 얼굴 너비에 대한 비율입니다.
const TILT = 0.22;
const NOD = 0.06;
const NEAR = 1.2;

/**
 * 입력: 얼굴 자리(face-pose.js 의 getPose), 창의 가로/세로 비율.
 * 출력: 크기, 기울기, 눈에서 코까지의 길이(nod), 입을 벌렸는지.
 * 역할: 동작을 알아보는 데 쓰는 값만 뽑는다. 올려다보면 nod 가 짧아지고 숙이면 길어진다.
 * 호출 예시: const face = readFace(cam.poses[0], 0.75)
 */
export function readFace({ size, angle, turn, isOpen, spots }, aspect) {
  const dx = spots.nose.x - spots.eyes.x;
  const dy = (spots.nose.y - spots.eyes.y) / aspect;
  return { size, angle, isOpen, nod: (dy * Math.cos(angle) - dx * Math.sin(angle)) / (size * turn) };
}

/** 시작할 때의 얼굴(base)과 견주어 지금 하고 있는 동작들을 돌려준다. */
export function findMoves(face, base) {
  /** @type {Set<Move>} */
  const moves = new Set();
  if (face.isOpen) moves.add("open");
  if (face.angle - base.angle < -TILT) moves.add("left");
  if (face.angle - base.angle > TILT) moves.add("right");
  if (face.nod - base.nod < -NOD) moves.add("up");
  if (face.nod - base.nod > NOD) moves.add("down");
  if (face.size > base.size * NEAR) moves.add("near");
  return moves;
}

/**
 * 입력: 난이도(0~2), 0~1 난수 함수.
 * 출력: 지금 명소(stop)와 해야 할 동작(moves), update(ms, 하고 있는 동작들).
 * 역할: 동작을 잠깐 버티면 다음 명소로 가고, 시간이 다 되면 하트를 잃는다. 같은 동작이 이어서 나오지 않는다.
 * 호출 예시: const tour = createPoseTour(1); tour.update(16, new Set(["up"]));
 */
export function createPoseTour(level = 1, random = Math.random) {
  const rule = LEVELS[level];
  const tour = { stop: STOPS[0], moves: [], total: rule.limit, left: rule.limit, held: 0, rest: 0, count: 0, combo: 0, bestCombo: 0, score: 0, hearts: 3, goal: rule.goal, isHit: false, over: false, isClear: false, events: [] };
  let bag = [];

  function next() {
    if (!bag.length) bag = [...STOPS].sort(() => random() - 0.5);
    if (bag.at(-1) === tour.stop) bag.unshift(bag.pop());
    tour.stop = bag.pop();
    // 다가가거나 고개를 숙이면서 입을 벌리면 입 모양을 알아보기 어려워, 나머지에만 붙입니다.
    const canPair = ["up", "left", "right"].includes(tour.stop.move);
    tour.moves = canPair && random() < rule.pair ? [tour.stop.move, "open"] : [tour.stop.move];
    tour.total = rule.limit * (1 - rule.shrink * (tour.count / rule.goal)) * (tour.moves.length > 1 ? 1.15 : 1);
    Object.assign(tour, { left: tour.total, held: 0 });
  }

  tour.update = (ms, done) => {
    if (tour.over) return;
    if (tour.rest > 0) {
      tour.rest -= ms;
      if (tour.rest <= 0) next();
      return;
    }
    const isDoing = tour.moves.every((move) => done.has(move));
    // 얼굴 찾기가 한두 장면 흔들려도 처음부터 다시 버티지 않게 천천히 줄입니다.
    tour.held = isDoing ? tour.held + ms : Math.max(0, tour.held - ms);
    tour.left = Math.max(0, tour.left - ms);
    if (tour.held >= rule.hold) {
      tour.count += 1;
      tour.combo += 1;
      tour.bestCombo = Math.max(tour.bestCombo, tour.combo);
      const points = 10 + Math.round((tour.left / tour.total) * 10) + Math.min(10, tour.combo - 1) + (tour.moves.length > 1 ? 10 : 0);
      tour.score += points;
      tour.isHit = true;
      tour.events.push({ type: "hit", points });
      tour.rest = REST_MS;
      if (tour.count >= rule.goal) {
        Object.assign(tour, { over: true, isClear: true, score: tour.score + tour.hearts * 30 });
        tour.events.push({ type: "clear" });
      }
    } else if (tour.left === 0) {
      tour.hearts -= 1;
      tour.combo = 0;
      tour.isHit = false;
      tour.rest = REST_MS;
      tour.over = tour.hearts === 0;
      tour.events.push({ type: "miss" });
    }
  };
  tour.getHold = () => Math.min(1, tour.held / rule.hold);
  next();
  return tour;
}

/** 대전 표정 여행 화면을 만든다. cam 이 없으면(예시 화면) 대표 캐릭터가 대신 따라 한다. */
export async function createPosesGame({ figure, time, motion, level, cam, isDemo, t, onEvent }) {
  const [scene, friend, soft] = await Promise.all([loadScene(time), loadPoser(figure), loadSoftArt(SOFT)]);
  const getArt = (name) => soft[name] || getSprite(name);
  const tour = createPoseTour(level);
  let size = { width: 390, height: 800, top: 64 };
  let win = layoutWindow(size, 176);
  let clock = 0;
  let base = null;
  let points = 0;
  let actor = new Set();

  // 글은 캔버스 대신 화면 요소로 두어 언어와 글자 크기를 따르게 합니다.
  const view = document.createElement("div");
  view.className = "minigame-pose";
  const place = document.createElement("strong");
  const action = document.createElement("span");
  const words = document.createElement("p");
  words.className = "minigame-pose__card";
  // 다음 동작을 화면 낭독기도 바로 읽습니다.
  words.setAttribute("role", "status");
  const extra = document.createElement("span");
  words.append(place, action, extra);
  view.append(words);
  let shown = null;

  /** 창과 글 사이에 명소를 크게 그릴 높이이다. 낮은 화면이면 0 이고, 창 안의 작은 그림만 보인다. */
  function getRoom() {
    const room = size.height - 118 - (win.y + win.h) - 16;
    return room >= 90 ? room : 0;
  }
  function getFace() {
    const biggest = (cam?.poses || []).reduce((best, pose) => (!best || pose.size > best.size ? pose : best), null);
    return biggest && readFace(biggest, win.w / win.h);
  }
  function getMoves() {
    if (isDemo) return actor;
    const face = getFace();
    return face && base ? findMoves(face, base) : new Set();
  }
  function showWords() {
    if (shown === tour.moves) return;
    shown = tour.moves;
    place.textContent = t(tour.stop.place);
    action.textContent = t(tour.stop.text);
    extra.textContent = tour.moves.length > 1 ? t("+ 입도 크게 벌리기") : "";
    extra.hidden = tour.moves.length < 2;
  }
  function layoutView() {
    view.style.setProperty("--pose-top", `${getRoom() ? size.height - 118 : win.y + win.h + 14}px`);
    view.style.setProperty("--pose-width", `${win.w}px`);
  }

  /** 대표 캐릭터가 동작을 보여 준다. */
  function drawActor(context, moves, cx, cy, side) {
    const sway = motion.isStill ? 1 : 0.75 + Math.sin(clock / 220) * 0.25;
    const has = (move) => (moves.includes(move) ? sway : 0);
    const look = moves.includes("open") ? "open" : tour.rest > 0 ? (tour.isHit ? "happy" : "sad") : "calm";
    const scale = 1 + has("near") * 0.4 + (moves[0] === "open" ? 0.25 : 0);
    context.save();
    context.translate(cx, cy + (has("down") - has("up")) * side * 0.1);
    context.rotate((has("right") - has("left")) * 0.38);
    context.scale(scale, scale * (1 - has("up") * 0.08 - has("down") * 0.12));
    drawSoft(context, soft[`ggumdori-${look}`] || friend[look], -side / 2, -side / 2, side, side);
    context.restore();
    // 어느 쪽으로 움직이는지 화살표로도 알려 줍니다.
    const [ax, ay] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[moves[0]] || [0, 0];
    if (!ax && !ay) return;
    const far = side * 0.36 + sway * 6;
    for (let i = 0; i < 5; i += 1) {
      const half = 10 - i * 2;
      const [x, y] = [cx + ax * (far + i * 3), cy + ay * (far + i * 3)];
      rect(context, "#ff7fa3", x - (ay ? half : 1), y - (ax ? half : 1), ay ? half * 2 : 3, ax ? half * 2 : 3);
    }
  }

  layoutView();
  showWords();
  return {
    view,
    /** 준비하는 동안의 얼굴을 기준으로 삼는다. 사람마다 얼굴과 폰 높이가 달라서다. */
    aim() {
      const face = getFace();
      if (!face) return;
      const mix = (key) => (base ? base[key] + (face[key] - base[key]) * 0.35 : face[key]);
      base = { size: mix("size"), angle: mix("angle"), nod: mix("nod") };
    },
    update(ms) {
      clock += ms;
      tour.update(ms, getMoves());
      showWords();
      tour.events.splice(0).forEach((event) => {
        if (event.type === "hit") { points = event.points; onEvent("shot"); }
        else if (event.type === "clear") onEvent("stop", "대전 한 바퀴를 다 돌았어요!");
        else onEvent("hurt", tour.over ? "" : "아쉬워요! 다음 명소로 가요");
      });
    },
    resize(next) {
      size = next;
      win = layoutWindow(size, 176);
      cam?.setWindow(win);
      layoutView();
    },
    press() {},
    key: () => false,
    demo() {
      // 동작이 나오고 조금 뒤에 따라 합니다.
      actor = new Set(tour.rest <= 0 && tour.total - tour.left > 1100 ? tour.moves : []);
      return null;
    },
    draw(context) {
      const { width, height } = size;
      const floor = win.y + win.h;
      const ground = getRoom() ? floor + 12 + getRoom() - 14 : Math.min(height - 30, floor + (height - floor) * 0.55);
      drawScene(context, scene, width, ground, 60, motion.isStill ? 0 : clock);
      rect(context, scene.palette.grass[0], 0, ground, width, height - ground);
      for (let y = ground, i = 0; y < height; y += 24, i += 1) if (i % 2) rect(context, scene.palette.grass[1], 0, y, width, 24);

      const room = getRoom();
      if (room) {
        // 지금 온 명소가 창 아래에 크게 나타납니다.
        const art = getArt(tour.stop.art);
        const scale = Math.min(room / art.height, (width * 0.8) / art.width, 1.25);
        const age = Math.min(1, (tour.total - tour.left) / 260);
        const rise = motion.isStill || tour.rest > 0 ? 0 : (1 - age) ** 2 * 26;
        drawSoft(context, art, Math.round(width / 2 - (art.width * scale) / 2), Math.round(floor + 12 + room - art.height * scale + rise), Math.round(art.width * scale), Math.round(art.height * scale));
      }

      const isLive = cam?.draw(context, motion.isStill ? undefined : clock);
      if (!isLive) {
        for (let y = 0, i = 0; y < win.h; y += 24, i += 1) rect(context, i % 2 ? "#e2f1ff" : "#d3e9fc", win.x, win.y + y, win.w, Math.min(24, win.h - y));
      }
      context.save();
      context.beginPath();
      context.rect(win.x, win.y, win.w, win.h);
      context.clip();
      if (!isLive && isDemo) drawActor(context, actor.size ? tour.moves : [], win.x + win.w / 2, win.y + win.h * 0.62, win.w * 0.72);
      if (tour.rest > 0 && tour.isHit) {
        // 찰칵, 인증샷이 찍힙니다.
        const rate = 1 - Math.max(0, tour.rest) / REST_MS;
        if (rate < 0.18 && !motion.isStill) rect(context, `rgba(255, 255, 255, ${0.7 * (1 - rate / 0.18)})`, win.x, win.y, win.w, win.h);
        const side = Math.round(Math.min(win.w * 0.74, win.h - 170));
        context.drawImage(getSprite("frame"), Math.round(win.x + (win.w - side) / 2), Math.round(win.y + 124 + (win.h - 158 - side) / 2), side, side);
        drawNumber(context, `+${points}`, win.x + win.w / 2, win.y + win.h * 0.8 - (motion.isStill ? 0 : rate * 20), "#ffe08a", 7);
      }
      // 오른쪽 위에 따라 할 동작, 낮은 화면에서는 왼쪽 위에 명소입니다.
      const tile = Math.round(Math.min(104, win.w * 0.29));
      [win.x + 8, win.x + win.w - tile - 8].forEach((x, i) => {
        if (!i && room) return;
        rect(context, "#5d4c80", x, win.y + 8, tile, tile);
        rect(context, i ? "#fff0b8" : "#dff1ff", x + 3, win.y + 11, tile - 6, tile - 6);
        context.save();
        context.beginPath();
        context.rect(x + 3, win.y + 11, tile - 6, tile - 6);
        context.clip();
        if (i) drawActor(context, tour.rest > 0 ? [] : tour.moves, x + tile / 2, win.y + 8 + tile / 2, tile * 0.96);
        else {
          const art = getArt(tour.stop.art);
          const fit = (tile - 10) / Math.max(art.width, art.height);
          drawSoft(context, art, Math.round(x + (tile - art.width * fit) / 2), Math.round(win.y + 8 + (tile - art.height * fit) / 2), art.width * fit, art.height * fit);
        }
        context.restore();
      });
      // 남은 시간과, 동작을 버티고 있는 정도입니다.
      const bar = win.w - 24;
      rect(context, "#5d4c80", win.x + 10, win.y + win.h - 24, bar + 4, 16);
      rect(context, "#ffffff", win.x + 12, win.y + win.h - 22, bar, 12);
      const rate = tour.rest > 0 ? 0 : tour.left / tour.total;
      rect(context, rate < 0.3 ? "#ff8fa3" : "#7fcf9a", win.x + 12, win.y + win.h - 22, bar * rate, 12);
      if (tour.rest <= 0) rect(context, "#ffd35c", win.x + 12, win.y + win.h - 22, bar * tour.getHold(), 12);
      context.restore();
      drawWindowFrame(context, win);
    },
    getHud: () => ({ score: tour.score, hearts: tour.hearts, step: `${tour.count}/${tour.goal}`, progress: tour.count / tour.goal, combo: tour.combo }),
    isOver: () => tour.over,
    getResult: () => ({ score: tour.score, isClear: tour.isClear, line: "명소 {count}곳에서 표정을 맞혔어요 · 최고 {combo}연속", values: { count: tour.count, combo: tour.bestCombo } }),
  };
}
