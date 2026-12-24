// 타슈 라이딩의 규칙과 그림입니다. 규칙(createTashuRide)은 화면 없이도 실행됩니다.
import { drawNumber, drawScene, getSprite, loadRider, loadScene, makeCanvas, oval, rect } from "./art.js";

const FAR = 90;
const LANES = [0, 1, 2];
const MAX_HEARTS = 3;
const SAFE_MS = 1500;
// 대전 서쪽 끝 수통골에서 동쪽 대전역까지, 전체 길이에 대한 비율로 놓은 정거장입니다. isWide 는 길 위로 걸쳐 서는 그림입니다.
export const STOPS = [
  { rate: 0.17, name: "유성온천", art: "spaPark" },
  { rate: 0.34, name: "유림공원", art: "yurim" },
  { rate: 0.5, name: "한밭수목원", art: "arboretum" },
  { rate: 0.66, name: "엑스포다리", art: "expoBridge", isWide: true },
  { rate: 0.83, name: "중앙시장", art: "market" },
  { rate: 1, name: "대전역", art: "daejeonStation", isWide: true },
];
// 난이도별 길이(m)·처음 속도·최고 속도·두 줄이 막힐 비율입니다.
const LEVELS = [
  { goal: 700, start: 11, top: 20, crowd: 0.15, gap: 0.98 },
  { goal: 1200, start: 13, top: 27, crowd: 0.35, gap: 0.98 },
  { goal: 2400, start: 24, top: 52, crowd: 0.95, gap: 0.6 },
];
// 꿈돌이가 흘린 빵입니다. [그림, 점수, 나올 비율] 순서이고 딸기시루가 가장 귀합니다.
const BREADS = [["bread", 10, 0.5], ["chive", 15, 0.2], ["croquette", 15, 0.16], ["cream", 25, 0.08], ["strawberry", 50, 0.06]];

/**
 * 입력: 난이도(0~2), 0~1 난수 함수.
 * 출력: 한 번 달리기의 상태와 update(ms)·steer(-1|1).
 * 역할: 장애물과 빵을 놓고 부딪힘을 판정한다. 지나갈 수 있는 길을 항상 한 줄 남기고, 대전역에 닿으면 끝난다.
 * 호출 예시: const ride = createTashuRide(1); ride.steer(1); ride.update(16);
 */
export function createTashuRide(level = 1, random = Math.random) {
  const rule = LEVELS[level];
  const ride = {
    goal: rule.goal, distance: 0, speed: rule.start, bread: 0, points: 0, hearts: MAX_HEARTS, lane: 1, x: 1, safeFor: 0, over: false, isClear: false,
    items: [], events: [], stop: 0,
  };
  let nextRow = 45;
  let openLane = 1;

  function addRow(at) {
    const progress = ride.distance / rule.goal;
    // 비워 둔 길은 한 번에 한 줄씩만 옮겨, 손이 닿지 않는 자리에 놓이지 않게 합니다.
    const choices = LANES.filter((lane) => Math.abs(lane - openLane) <= 1);
    openLane = choices[Math.floor(random() * choices.length)];
    const others = LANES.filter((lane) => lane !== openLane);
    const blocked = random() < rule.crowd * (0.6 + progress * 0.6) ? others : [others[Math.floor(random() * 2)]];
    // 가로막이는 두 줄이 막힐 때 섞어 멀리서도 알아보게 합니다.
    const kinds = ["cone", "puddle", "rock", "barricade"];
    blocked.forEach((lane) => ride.items.push({ kind: kinds[Math.floor(random() * kinds.length)], lane, at }));
    if (ride.hearts < MAX_HEARTS && random() < 0.12) {
      ride.items.push({ kind: "heart", lane: openLane, at });
    } else if (random() < 0.7) {
      // 튀김소보로는 세 개씩, 다른 빵은 하나씩 떨어져 있습니다.
      let dice = random();
      const [art, points] = BREADS.find(([, , rate]) => (dice -= rate) < 0) || BREADS[0];
      (art === "bread" ? [0, 4, 8] : [4]).forEach((gap) => ride.items.push({ kind: "bread", art, points, lane: openLane, at: at + gap }));
    }
  }

  ride.steer = (direction) => {
    if (!ride.over) ride.lane = Math.min(2, Math.max(0, ride.lane + direction));
  };

  ride.update = (ms) => {
    if (ride.over) return;
    const seconds = ms / 1000;
    const target = rule.start + (rule.top - rule.start) * Math.min(1, (ride.distance / rule.goal) * 1.3);
    // 부딪히면 느려졌다가 다시 빨라집니다.
    ride.speed += (target - ride.speed) * Math.min(1, seconds * 1.4);
    ride.distance += ride.speed * seconds;
    ride.safeFor = Math.max(0, ride.safeFor - ms);
    const move = seconds / 0.13;
    ride.x += Math.max(-move, Math.min(move, ride.lane - ride.x));

    while (nextRow < Math.min(ride.distance + FAR, rule.goal - 25)) {
      addRow(nextRow);
      // 빨라져도 다음 줄까지 gap 초를 남깁니다.
      nextRow += Math.max(17, target * rule.gap);
    }
    ride.items = ride.items.filter((item) => {
      if (item.taken) return false;
      if (!item.passed && item.at <= ride.distance) {
        item.passed = true;
        if (Math.abs(ride.x - item.lane) < 0.55) {
          if (item.kind === "bread") {
            ride.bread += 1;
            ride.points += item.points;
            ride.events.push({ type: "bread", points: item.points });
            return false;
          }
          if (item.kind === "heart") {
            ride.hearts = Math.min(MAX_HEARTS, ride.hearts + 1);
            ride.events.push("heart");
            return false;
          }
          if (!ride.safeFor) {
            ride.hearts -= 1;
            ride.safeFor = SAFE_MS;
            ride.speed *= 0.45;
            ride.events.push(item.kind === "puddle" ? "splash" : "hurt");
            ride.over = ride.hearts === 0;
          }
        }
      }
      return item.at > ride.distance - 5;
    });
    if (STOPS[ride.stop] && ride.distance >= STOPS[ride.stop].rate * rule.goal) {
      ride.events.push("stop");
      ride.stop += 1;
      if (!ride.over && ride.stop === STOPS.length) {
        ride.over = true;
        ride.isClear = true;
        ride.points += ride.hearts * 50;
      }
    }
  };

  ride.getScore = () => Math.floor(ride.distance) + ride.points;
  return ride;
}

/** 아치의 현판에 관문 이름을 적은 그림입니다. */
function paintGate(name) {
  const gate = getSprite("gate");
  const canvas = makeCanvas(gate.width, gate.height);
  const context = canvas.getContext("2d");
  context.drawImage(gate, 0, 0);
  context.fillStyle = "#ffffff";
  context.font = '700 24px "Galmuri11", "Pretendard Variable", sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(name, gate.width / 2, 42, 196);
  return canvas;
}

// 멀수록 작아지는 정도입니다. 숫자가 클수록 멀리까지 크게 보입니다.
const LENS = 9;
const toScale = (ahead) => LENS / (ahead + LENS);

/** 타슈 라이딩 화면을 만든다. 공통 틀(index.js)이 update·draw·press·key 를 부른다. */
export async function createTashuGame({ figure, time, motion, level, t, onEvent }) {
  const [rider, scene] = await Promise.all([loadRider(figure), loadScene(time)]);
  const ride = createTashuRide(level);
  const gates = STOPS.map((stop) => paintGate(t(stop.name)));
  const effects = [];
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let wheel = 0;

  const getHorizon = () => size.top + Math.min(200, size.height * 0.22);
  const getFeet = () => size.height - Math.min(96, size.height * 0.13);
  const getLaneWidth = () => Math.min(132, size.width * 0.29);
  const toScreen = (lane, ahead) => {
    const scale = toScale(ahead);
    const horizon = getHorizon();
    return { x: size.width / 2 + (lane - 1) * getLaneWidth() * scale, y: horizon + (getFeet() - horizon) * scale, scale };
  };

  function place(context, name, lane, ahead, lift = 0, zoom = 1) {
    const sprite = typeof name === "string" ? getSprite(name) : name;
    const { x, y, scale } = toScreen(lane, ahead);
    const w = Math.max(1, Math.round(sprite.width * scale * zoom));
    const h = Math.max(1, Math.round(sprite.height * scale * zoom));
    context.drawImage(sprite, Math.round(x - w / 2), Math.round(y - h - lift * scale), w, h);
  }

  function drawRoad(context) {
    const { width, height } = size;
    const { palette } = scene;
    const horizon = getHorizon();
    const reach = getFeet() - horizon;
    const lane = getLaneWidth();
    const center = width / 2;
    for (let y = Math.floor(horizon); y < height; y += 2) {
      const scale = Math.max(0.004, (y + 1 - horizon) / reach);
      const at = LENS / scale - LENS + ride.distance;
      // 먼 곳의 줄무늬는 자글거리므로 한 색으로 칠합니다.
      const isOdd = scale > 0.12 && Math.floor(at / 7) % 2;
      const half = 1.62 * lane * scale;
      rect(context, palette.grass[isOdd ? 1 : 0], 0, y, width, 2);
      // 왼쪽으로 갑천이 흐릅니다.
      const river = center - 3.1 * lane * scale;
      if (river > 0) {
        rect(context, palette.water[scale > 0.2 && Math.floor(at / 3 + clock / 500) % 2 ? 1 : 0], 0, y, river, 2);
        rect(context, palette.bank, river - 6 * scale, y, 10 * scale, 2);
      }
      rect(context, palette.road[isOdd ? 1 : 0], center - half, y, half * 2, 2);
      const line = Math.max(1, 6 * scale);
      rect(context, palette.edge, center - half, y, line, 2);
      rect(context, palette.edge, center + half - line, y, line, 2);
      if (scale > 0.06 && Math.floor(at / 3) % 2) {
        rect(context, palette.edge, center - lane * scale / 2 - line / 2, y, line, 2);
        rect(context, palette.edge, center + lane * scale / 2 - line / 2, y, line, 2);
      }
    }
  }

  return {
    update(ms) {
      clock += ms;
      ride.update(ms);
      wheel += (ride.speed * ms) / 1000;
      const { x } = toScreen(ride.x, 0);
      ride.events.splice(0).forEach((event) => {
        if (event.type === "bread") {
          effects.push({ type: "points", points: event.points, x, y: getFeet() - 150, age: 0, life: 600 });
          onEvent(event.points >= 50 ? "gold" : "bread", event.points >= 50 ? "귀한 딸기시루를 찾았어요!" : "");
          return;
        }
        const text = event !== "stop" ? "" : ride.isClear ? "대전역에 도착했어요!" : { template: "{place} 통과!", place: STOPS[ride.stop - 1].name };
        if (event === "splash" || event === "hurt") effects.push({ type: event, x, y: getFeet() - 20, age: 0, life: 480 });
        onEvent(event === "splash" ? "hurt" : event, text);
      });
      effects.forEach((effect) => { effect.age += ms; });
      for (let i = effects.length - 1; i >= 0; i -= 1) if (effects[i].age >= effects[i].life) effects.splice(i, 1);
    },
    resize(next) { size = next; },
    press(x) { ride.steer(x < size.width / 2 ? -1 : 1); },
    swipe(direction) { ride.steer(direction); },
    demo() {
      const { lane } = ride;
      const ahead = ride.items.filter((item) => !item.passed && item.at - ride.distance < ride.speed * 0.9);
      const blocks = ahead.filter((item) => item.kind !== "bread" && item.kind !== "heart");
      const row = blocks.filter((item) => item.at === blocks[0].at).map((item) => item.lane);
      const treat = ahead.find((item) => item.kind === "bread" && !row.includes(item.lane));
      const want = treat ? treat.lane : row.includes(lane) ? [1, 0, 2].filter((i) => !row.includes(i)).sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane))[0] : lane;
      if (want === lane || Math.abs(ride.x - lane) > 0.1) return null;
      ride.steer(Math.sign(want - lane));
      return [size.width * (want < lane ? 0.2 : 0.8), size.height * 0.6];
    },
    key(key) {
      const direction = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }[key];
      if (direction) ride.steer(direction);
      return Boolean(direction);
    },
    draw(context) {
      const { width } = size;
      // 달린 만큼 강 건너 풍경이 대전역 쪽으로 흘러갑니다.
      drawScene(context, scene, width, getHorizon(), motion.isStill ? 20 : 10 + ride.distance / 8, motion.isStill ? 0 : clock);
      drawRoad(context);

      // 길가 나무와 가로등은 12m 마다 좌우로 하나씩 섭니다.
      const things = [];
      const first = Math.floor(ride.distance / 12);
      for (let i = first; i < first + 9; i += 1) {
        const ahead = i * 12 - ride.distance;
        if (ahead > -4) {
          things.push({ ahead, name: ["cherry", "lamp", "tree"][i % 3], lane: 3.35, zoom: 1.5 });
          things.push({ ahead: ahead + 6, name: ["lamp", "cherry", "cherry"][i % 3], lane: -1.2, zoom: 1.3 });
        }
      }
      const gate = STOPS[ride.stop]?.rate * ride.goal - ride.distance;
      // 관문마다 이름을 적은 아치와 그곳의 대표 관광지가 함께 다가옵니다.
      if (gate < FAR) {
        const stop = STOPS[ride.stop];
        const wide = (getLaneWidth() * 3.5) / 400;
        things.push({ ahead: gate, name: gates[ride.stop], lane: 1, zoom: wide });
        if (stop.isWide) things.push({ ahead: gate + 3, name: stop.art, lane: 1, zoom: wide * 1.25 });
        else things.push({ ahead: gate + 2, name: stop.art, lane: 4.2, zoom: wide * 1.8 });
      }
      ride.items.forEach((item) => things.push({ ahead: item.at - ride.distance, name: item.art || item.kind, lane: item.lane, floats: item.kind === "bread" || item.kind === "heart", isItem: true }));
      // 길가 명소를 가리는 바로 앞의 나무와 가로등은 비켜 둡니다.
      const spot = things.find((thing) => thing.lane === 4.2)?.ahead;
      if (spot) things.splice(0, things.length, ...things.filter(({ lane, ahead }) => lane !== 3.35 || ahead > spot || ahead < spot - 34));
      things.sort((a, b) => b.ahead - a.ahead);

      const paint = (thing) => {
        if (!thing.isItem) {
          place(context, thing.name, thing.lane, thing.ahead, 0, thing.zoom);
          return;
        }
        const { x, y, scale } = toScreen(thing.lane, thing.ahead);
        if (thing.name !== "puddle") oval(context, "rgba(74, 58, 112, 0.22)", x, y - 2, 34 * scale, 7 * scale);
        place(context, thing.name, thing.lane, thing.ahead, thing.floats ? 18 + (motion.isStill ? 0 : Math.sin(clock / 180) * 5) : 0, getLaneWidth() / 104);
      };
      things.filter((thing) => thing.ahead > 0).forEach(paint);

      // 부딪힌 뒤 잠깐은 반투명하고 다시 부딪히지 않습니다. 빠른 깜박임은 눈에 부담이 되어 쓰지 않습니다.
      {
        const { x, y } = toScreen(ride.x, 0);
        oval(context, "rgba(74, 58, 112, 0.28)", x, y - 1, 32, 7);
        context.save();
        if (ride.safeFor && !ride.over) context.globalAlpha = 0.55;
        context.translate(Math.round(x), Math.round(y));
        if (!motion.isStill) context.rotate((ride.lane - ride.x) * 0.14);
        const picture = rider[Math.floor(wheel / 1.6) % 4];
        context.drawImage(picture, -64, -148 + (motion.isStill ? 0 : Math.floor(wheel / 1.6) % 2));
        context.restore();
      }
      things.filter((thing) => thing.ahead <= 0).forEach(paint);

      effects.forEach((effect) => {
        const rate = effect.age / effect.life;
        if (effect.type === "points") {
          drawNumber(context, `+${effect.points}`, effect.x, effect.y - (motion.isStill ? 0 : rate * 24), "#ffe08a", 4);
          return;
        }
        const color = effect.type === "splash" ? "#8ccbf0" : "#ffffff";
        for (let i = 0; i < 9; i += 1) {
          const angle = Math.PI + (i / 8) * Math.PI;
          rect(context, color, effect.x + Math.cos(angle) * (20 + rate * 60), effect.y + Math.sin(angle) * (16 + rate * 60) + rate * rate * 50, 6, 6);
        }
      });
    },
    getHud: () => ({ score: ride.getScore(), hearts: ride.hearts, maxHearts: MAX_HEARTS, progress: Math.min(1, ride.distance / ride.goal), step: `${Math.max(0, Math.ceil(ride.goal - ride.distance))}m` }),
    isOver: () => ride.over,
    getResult: () => ({
      score: ride.getScore(),
      isClear: ride.isClear,
      line: ride.isClear ? "흘린 빵 {count}개를 모아 대전역에 도착했어요" : "빵 {count}개를 줍고 {place}까지 왔어요",
      values: { count: ride.bread },
      names: { place: ride.stop ? STOPS[ride.stop - 1].name : "수통골" },
    }),
  };
}
