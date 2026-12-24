// 튀김소보로 받아먹기: 카메라에 비친 얼굴로, 떨어지는 빵 밑에서 입을 벌려 받아먹는 게임입니다.
import { drawNumber, drawScene, getSprite, loadScene, oval, rect } from "./art.js";
import { drawMouthRing, drawWindowFrame, layoutWindow } from "./face-cam.js";
import { loadPoser } from "./poser.js";
import { drawSoft, loadSoftArt } from "./soft-art.js";

export const ROUND_MS = 45000;
const BREADS = ["bread", "bread", "bread", "soboro", "redbean", "chive", "croquette"];
const SOFT = [...new Set(BREADS), "strawberry", "pepper", "basket", "ggumdori-calm", "ggumdori-happy", "ggumdori-open"];
const POINTS = { bread: 10, cake: 50 };
// 빵의 반지름과 입이 닿는 거리입니다. 카메라 창의 너비가 1 입니다.
const ITEM = 0.075;
// 난이도별 나오는 간격, 떨어지는 시간(ms), 고추의 비율, 다음 빵까지의 가장 먼 거리, 목표입니다. bite 는 한 번 벌린 입이 버티는 시간입니다.
const LEVELS = [
  { gap: 1150, fall: 3300, pepper: 0.12, step: 0.3, goal: 22, bite: Infinity },
  { gap: 900, fall: 2600, pepper: 0.24, step: 0.4, goal: 32, bite: 1500 },
  { gap: 620, fall: 1900, pepper: 0.34, step: 0.5, goal: 46, bite: 800 },
];

/**
 * 입력: 난이도(0~2), 0~1 난수 함수.
 * 출력: 떨어지는 빵의 상태와 update(ms, 입 목록, 창의 높이). 자리와 높이는 창 너비를 1로 잰 값이다.
 * 역할: 벌린 입에 닿은 빵과 고추를 판정한다. 여럿이 함께 받아먹어도 된다.
 * 호출 예시: const rain = createBreadRain(1); rain.update(16, [{ x: 0.5, y: 0.8, reach: 0.12, isOpen: true }], 1.33);
 */
export function createBreadRain(level = 1, random = Math.random) {
  const rule = LEVELS[level];
  const rain = { score: 0, eaten: 0, combo: 0, bestCombo: 0, hearts: 3, goal: rule.goal, left: ROUND_MS, over: false, isClear: false, items: [], events: [], bites: [] };
  let untilNext = 400;
  let lastX = 0.5;

  function drop(progress) {
    const dice = random();
    const isPepper = dice < rule.pepper;
    // 빵은 고개로 따라갈 수 있는 거리에, 고추는 아무 데나 떨어집니다.
    const x = isPepper ? 0.2 + random() * 0.6 : Math.min(0.8, Math.max(0.2, lastX + (random() * 2 - 1) * rule.step));
    if (!isPepper) lastX = x;
    const kind = isPepper ? "pepper" : dice > 0.96 ? "cake" : "bread";
    const art = { pepper: "pepper", cake: "strawberry" }[kind] || BREADS[Math.floor(random() * BREADS.length)];
    rain.items.push({ kind, art, x, y: -ITEM, speed: (1.15 - random() * 0.15) * (1 + progress * 0.25) });
  }

  rain.update = (ms, mouths, tall) => {
    if (rain.over) return;
    rain.left = Math.max(0, rain.left - ms);
    const progress = 1 - rain.left / ROUND_MS;
    untilNext -= ms;
    if (untilNext <= 0) {
      drop(progress);
      untilNext += rule.gap * (1 - 0.3 * progress);
    }
    // 입마다 벌리고 있은 시간을 잽니다. 오래 벌리고만 있으면 다물었다 다시 벌려야 합니다.
    rain.bites = mouths.map(({ isOpen }, i) => (isOpen ? (rain.bites[i] || 0) + ms : 0));
    rain.items = rain.items.filter((item) => {
      item.y += (ms / rule.fall) * tall * item.speed;
      const eater = mouths.findIndex((mouth, i) => mouth.isOpen && rain.bites[i] <= rule.bite && Math.hypot(mouth.x - item.x, mouth.y - item.y) < mouth.reach + ITEM * 0.6);
      if (eater < 0) {
        if (item.y < tall + ITEM) return true;
        if (item.kind !== "pepper") rain.combo = 0;
        return false;
      }
      if (item.kind === "pepper") {
        rain.hearts -= 1;
        rain.combo = 0;
        rain.events.push({ type: "pepper", x: item.x, y: item.y });
      } else {
        rain.eaten += 1;
        rain.combo += 1;
        rain.bestCombo = Math.max(rain.bestCombo, rain.combo);
        const points = POINTS[item.kind] + Math.min(10, rain.combo - 1);
        rain.score += points;
        rain.events.push({ type: item.kind, x: item.x, y: item.y, points });
      }
      return false;
    });
    rain.over = rain.left === 0 || rain.hearts <= 0;
    if (rain.over) rain.isClear = rain.hearts > 0 && rain.eaten >= rule.goal;
  };
  /** 입을 너무 오래 벌리고 있어 다시 벌려야 하는지이다. */
  rain.isTired = (index) => rain.bites[index] > rule.bite;
  return rain;
}

/** 튀김소보로 받아먹기 화면을 만든다. cam 이 없으면(예시 화면) 대표 캐릭터가 대신 받아먹는다. */
export async function createBitesGame({ figure, time, motion, level, cam, isDemo, onEvent }) {
  const [scene, friend, soft] = await Promise.all([loadScene(time), loadPoser(figure), loadSoftArt(SOFT)]);
  const getArt = (name) => soft[name] || getSprite(name);
  const rain = createBreadRain(level);
  const effects = [];
  const actor = { x: 0.5, isOpen: false };
  let size = { width: 390, height: 800, top: 64 };
  let win = layoutWindow(size);
  let clock = 0;
  let mood = "calm";
  let moodLeft = 0;

  const getTall = () => win.h / win.w;
  function getMouths() {
    if (isDemo) return [{ x: actor.x, y: getTall() * 0.72, reach: 0.1, isOpen: actor.isOpen }];
    return (cam?.poses || []).map(({ size: face, isOpen, spots }) => ({ x: spots.mouth.x, y: spots.mouth.y * getTall(), reach: Math.max(0.07, face * 0.28), isOpen }));
  }
  const toScreen = (x, y) => [win.x + x * win.w, win.y + y * win.w];
  function feel(next) { mood = next; moodLeft = 700; }

  return {
    update(ms) {
      clock += ms;
      moodLeft -= ms;
      if (moodLeft < 0) mood = "calm";
      rain.update(ms, getMouths(), getTall());
      rain.events.splice(0).forEach((event) => {
        effects.push({ ...event, age: 0 });
        if (event.type === "pepper") { onEvent("hurt", rain.over ? "" : "앗, 매워요!"); feel("sad"); }
        else { onEvent(event.type === "cake" ? "gold" : "bread", event.type === "cake" ? "귀한 딸기시루를 먹었어요!" : ""); feel("happy"); }
      });
      effects.forEach((effect) => { effect.age += ms; });
      while (effects[0]?.age > 700) effects.shift();
    },
    resize(next) {
      size = next;
      win = layoutWindow(size);
      cam?.setWindow(win);
    },
    press() {},
    key: () => false,
    demo() {
      // 가장 낮게 내려온 빵을 따라가고, 고추가 오면 입을 다뭅니다.
      const near = (item) => Math.abs(item.y - getTall() * 0.72);
      const target = rain.items.filter((item) => item.kind !== "pepper" && item.y < getTall() * 0.8).sort((a, b) => b.y - a.y)[0];
      if (target) actor.x += Math.max(-0.014, Math.min(0.014, target.x - actor.x));
      const pepper = rain.items.some((item) => item.kind === "pepper" && near(item) < 0.3 && Math.abs(item.x - actor.x) < 0.25);
      actor.isOpen = Boolean(target) && near(target) < 0.24 && !pepper;
      return null;
    },
    draw(context) {
      const { width, height } = size;
      const floor = win.y + win.h;
      // 위아래 남는 자리는 대전 거리입니다.
      const ground = Math.min(height - 40, floor + Math.max(60, (height - floor) * 0.45));
      drawScene(context, scene, width, ground, 36, motion.isStill ? 0 : clock);
      rect(context, scene.palette.road[0], 0, ground, width, height - ground);
      for (let x = 0; x < width; x += 48) rect(context, scene.palette.road[1], x, ground + 6, 24, height - ground);
      rect(context, scene.palette.edge, 0, ground, width, 4);

      if (!cam?.draw(context, motion.isStill ? undefined : clock)) {
        for (let y = 0, i = 0; y < win.h; y += 24, i += 1) rect(context, i % 2 ? "#fff0dc" : "#ffe6c8", win.x, win.y + y, win.w, Math.min(24, win.h - y));
        if (isDemo) {
          const [x, y] = toScreen(actor.x, getTall() * 0.72);
          const look = actor.isOpen ? "open" : mood === "happy" ? "happy" : "calm";
          const guide = soft[`ggumdori-${look}`];
          // 그림마다 입의 높이가 달라, 입이 actor 의 자리에 오도록 맞춥니다.
          const side = Math.round(win.w * (guide ? 0.6 : 0.8));
          context.save();
          context.beginPath();
          context.rect(win.x, win.y, win.w, win.h);
          context.clip();
          drawSoft(context, guide || friend[look], Math.round(x - side / 2), Math.round(y - side * (guide ? 0.81 : 0.52)), side, side);
          context.restore();
        }
      }

      context.save();
      context.beginPath();
      context.rect(win.x, win.y, win.w, win.h);
      context.clip();
      // 입이 닿는 자리입니다. 노란 고리면 먹을 수 있고, 회색이면 다물었다 다시 벌려야 합니다.
      if (!isDemo) {
        getMouths().forEach(({ x, y, reach, isOpen }, i) => {
          const [cx, cy] = toScreen(x, y);
          drawMouthRing(context, cx, cy, (reach + 0.015) * win.w, !isOpen ? "closed" : rain.isTired(i) ? "tired" : "ready");
        });
      }
      const side = Math.round(win.w * ITEM * 2.1);
      rain.items.forEach((item) => {
        const [x, y] = toScreen(item.x, item.y);
        // 밝은 화면에서도 보이게 흰 바탕을 깝니다. 고추는 붉은 바탕입니다.
        oval(context, item.kind === "pepper" ? "rgba(255, 120, 130, 0.45)" : "rgba(255, 255, 255, 0.5)", x, y, side * 0.56, side * 0.56);
        drawSoft(context, getArt(item.art), x - side / 2, y - side / 2, side, side);
      });
      effects.forEach((effect) => {
        const [x, y] = toScreen(effect.x, effect.y);
        const rate = effect.age / 700;
        const isBad = effect.type === "pepper";
        if (!motion.isStill) {
          for (let k = 0; k < 8; k += 1) {
            const angle = (k / 8) * Math.PI * 2 + 0.3;
            rect(context, isBad ? "#ff6b6b" : k % 2 ? "#ffe2a6" : "#d99648", x + Math.cos(angle) * (16 + rate * 46), y + Math.sin(angle) * (16 + rate * 40) + rate * rate * 30, 6, 6);
          }
        }
        if (effect.points) drawNumber(context, `+${effect.points}`, x, y - 44 - (motion.isStill ? 0 : rate * 24), effect.type === "cake" ? "#ffe08a" : "#ffffff", 4);
      });
      context.restore();
      drawWindowFrame(context, win);

      // 대표 캐릭터가 아래에서 응원합니다. 예시 화면에서는 창 안에서 직접 받아먹습니다.
      if (isDemo) return;
      const rest = height - floor;
      const tall = Math.min(128, rest + 10);
      const hop = mood === "happy" && !motion.isStill ? Math.abs(Math.sin(clock / 90)) * 8 : 0;
      context.drawImage(friend[mood] || friend.calm, Math.round(width / 2 - tall / 2), Math.round(Math.min(height - tall, ground - tall * 0.62) - hop), tall, tall);
      // 먹은 만큼 바구니에 빵이 쌓입니다.
      const [bx, by] = [Math.round(width / 2 + tall * 0.78), Math.round(Math.min(height - 14, ground + tall * 0.3))];
      for (let i = 0; i < Math.min(10, Math.ceil((rain.eaten / rain.goal) * 10)); i += 1) {
        const row = i < 4 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3;
        const place = i - [0, 4, 7, 9][row];
        drawSoft(context, getArt(i % 3 === 1 ? "soboro" : "bread"), bx - (4 - row) * 9 + place * 18 - 6, by - 38 - row * 11, 30, 30);
      }
      if (soft.basket) return void drawSoft(context, soft.basket, bx - 50, by - 29, 100, 50);
      rect(context, "#8a5427", bx - 42, by - 20, 84, 22);
      rect(context, "#d9a35c", bx - 40, by - 18, 80, 18);
      for (let x = 0; x < 80; x += 10) rect(context, "#b9793c", bx - 40 + x, by - 18 + (x % 20 ? 9 : 0), 10, 9);
      rect(context, "#f2cd8c", bx - 44, by - 22, 88, 5);
    },
    getHud: () => ({ score: rain.score, hearts: rain.hearts, seconds: Math.ceil(rain.left / 1000), step: `${rain.eaten}/${rain.goal}`, combo: rain.combo }),
    isOver: () => rain.over,
    getResult: () => ({ score: rain.score, isClear: rain.isClear, line: "빵 {count}개를 받아먹었어요 · 최고 {combo}연속", values: { count: rain.eaten, combo: rain.bestCombo } }),
  };
}
