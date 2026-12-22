// 타슈 라이딩의 규칙과 그림입니다. 규칙(createTashuRide)은 화면 없이도 실행됩니다.
import { drawNumber, drawScene, getSprite, loadRider, loadScene, oval, rect } from "./art.js";

const FAR = 90;
const LANES = [0, 1, 2];
const MAX_HEARTS = 3;
const SAFE_MS = 1500;
const BREAD_POINTS = 10;

// 지나가는 갑천 구간입니다. 엑스포다리에서 상류로 달립니다.
export const STOPS = [
  { at: 200, name: "엑스포다리" },
  { at: 500, name: "한밭수목원" },
  { at: 1000, name: "유림공원" },
  { at: 1600, name: "유성온천" },
];

/**
 * 입력: 0~1 난수 함수.
 * 출력: 한 번 달리기의 상태와 update(ms)·steer(-1|1).
 * 역할: 장애물과 빵을 놓고 부딪힘을 판정한다. 지나갈 수 있는 길을 항상 한 줄 남긴다.
 * 호출 예시: const ride = createTashuRide(); ride.steer(1); ride.update(16);
 */
export function createTashuRide(random = Math.random) {
  const ride = {
    distance: 0, speed: 13, bread: 0, hearts: MAX_HEARTS, lane: 1, x: 1, safeFor: 0, over: false,
    items: [], events: [], stop: 0,
  };
  let nextRow = 45;
  let openLane = 1;

  function addRow(at) {
    const progress = Math.min(1, ride.distance / 1500);
    // 비워 둔 길은 한 번에 한 줄씩만 옮겨, 손이 닿지 않는 자리에 놓이지 않게 합니다.
    const choices = LANES.filter((lane) => Math.abs(lane - openLane) <= 1);
    openLane = choices[Math.floor(random() * choices.length)];
    const others = LANES.filter((lane) => lane !== openLane);
    const blocked = random() < 0.3 + progress * 0.45 ? others : [others[Math.floor(random() * 2)]];
    // 가로막이는 두 줄이 막힐 때 섞어 멀리서도 알아보게 합니다.
    const kinds = ["cone", "puddle", "rock", "barricade"];
    blocked.forEach((lane) => ride.items.push({ kind: kinds[Math.floor(random() * kinds.length)], lane, at }));
    if (ride.hearts < MAX_HEARTS && random() < 0.12) {
      ride.items.push({ kind: "heart", lane: openLane, at });
    } else if (random() < 0.7) {
      [0, 4, 8].forEach((gap) => ride.items.push({ kind: "bread", lane: openLane, at: at + gap }));
    }
  }

  ride.steer = (direction) => {
    if (!ride.over) ride.lane = Math.min(2, Math.max(0, ride.lane + direction));
  };

  ride.update = (ms) => {
    if (ride.over) return;
    const seconds = ms / 1000;
    const target = Math.min(34, 13 + ride.distance / 75);
    // 부딪히면 느려졌다가 다시 빨라집니다.
    ride.speed += (target - ride.speed) * Math.min(1, seconds * 1.4);
    ride.distance += ride.speed * seconds;
    ride.safeFor = Math.max(0, ride.safeFor - ms);
    const move = seconds / 0.13;
    ride.x += Math.max(-move, Math.min(move, ride.lane - ride.x));

    while (nextRow < ride.distance + FAR) {
      addRow(nextRow);
      // 빨라져도 다음 줄까지 약 1초를 남깁니다.
      nextRow += Math.max(17, target * 0.98);
    }
    ride.items = ride.items.filter((item) => {
      if (item.taken) return false;
      if (!item.passed && item.at <= ride.distance) {
        item.passed = true;
        if (Math.abs(ride.x - item.lane) < 0.55) {
          if (item.kind === "bread") {
            ride.bread += 1;
            ride.events.push("bread");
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
    if (STOPS[ride.stop] && ride.distance >= STOPS[ride.stop].at) {
      ride.events.push("stop");
      ride.stop += 1;
    }
  };

  ride.getScore = () => Math.floor(ride.distance) + ride.bread * BREAD_POINTS;
  return ride;
}

// 멀수록 작아지는 정도입니다. 숫자가 클수록 멀리까지 크게 보입니다.
const LENS = 9;
const toScale = (ahead) => LENS / (ahead + LENS);

/** 타슈 라이딩 화면을 만든다. 공통 틀(index.js)이 update·draw·press·key 를 부른다. */
export async function createTashuGame({ figure, time, isStill, onEvent }) {
  const [rider, scene] = await Promise.all([loadRider(figure), loadScene(time)]);
  const ride = createTashuRide();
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
    const sprite = getSprite(name);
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
        const text = event === "stop" ? { template: "{place} 통과!", place: STOPS[ride.stop - 1].name } : "";
        if (event === "bread") effects.push({ type: "points", x, y: getFeet() - 150, age: 0, life: 600 });
        if (event === "splash" || event === "hurt") effects.push({ type: event, x, y: getFeet() - 20, age: 0, life: 480 });
        onEvent(event === "splash" ? "hurt" : event, text);
      });
      effects.forEach((effect) => { effect.age += ms; });
      for (let i = effects.length - 1; i >= 0; i -= 1) if (effects[i].age >= effects[i].life) effects.splice(i, 1);
    },
    resize(next) { size = next; },
    press(x) { ride.steer(x < size.width / 2 ? -1 : 1); },
    swipe(direction) { ride.steer(direction); },
    key(key) {
      const direction = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }[key];
      if (direction) ride.steer(direction);
      return Boolean(direction);
    },
    draw(context) {
      const { width } = size;
      // 달린 만큼 강 건너 풍경이 엑스포다리에서 과학관 쪽으로 흘러갑니다.
      drawScene(context, scene, width, getHorizon(), isStill ? 20 : 10 + ride.distance / 8, isStill ? 0 : clock);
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
      const gate = STOPS[ride.stop]?.at - ride.distance;
      if (gate < FAR) things.push({ ahead: gate, name: "gate", lane: 1, zoom: (getLaneWidth() * 3.5) / 400 });
      ride.items.forEach((item) => things.push({ ahead: item.at - ride.distance, name: item.kind, lane: item.lane, isItem: true }));
      things.sort((a, b) => b.ahead - a.ahead);

      const paint = (thing) => {
        if (!thing.isItem) {
          place(context, thing.name, thing.lane, thing.ahead, 0, thing.zoom);
          return;
        }
        const floats = thing.name === "bread" || thing.name === "heart";
        const { x, y, scale } = toScreen(thing.lane, thing.ahead);
        if (thing.name !== "puddle") oval(context, "rgba(74, 58, 112, 0.22)", x, y - 2, 34 * scale, 7 * scale);
        place(context, thing.name, thing.lane, thing.ahead, floats ? 18 + (isStill ? 0 : Math.sin(clock / 180) * 5) : 0, getLaneWidth() / 104);
      };
      things.filter((thing) => thing.ahead > 0).forEach(paint);

      // 부딪힌 뒤에는 잠깐 깜박이며 다시 부딪히지 않습니다.
      if (ride.over || !ride.safeFor || isStill || Math.floor(ride.safeFor / 110) % 2) {
        const { x, y } = toScreen(ride.x, 0);
        oval(context, "rgba(74, 58, 112, 0.28)", x, y - 1, 32, 7);
        context.save();
        context.translate(Math.round(x), Math.round(y));
        if (!isStill) context.rotate((ride.lane - ride.x) * 0.14);
        const picture = rider[Math.floor(wheel / 1.6) % 4];
        context.drawImage(picture, -64, -148 + (isStill ? 0 : Math.floor(wheel / 1.6) % 2));
        context.restore();
      }
      things.filter((thing) => thing.ahead <= 0).forEach(paint);

      effects.forEach((effect) => {
        const rate = effect.age / effect.life;
        if (effect.type === "points") {
          drawNumber(context, `+${BREAD_POINTS}`, effect.x, effect.y - (isStill ? 0 : rate * 24), "#ffe08a", 4);
          return;
        }
        const color = effect.type === "splash" ? "#8ccbf0" : "#ffffff";
        for (let i = 0; i < 9; i += 1) {
          const angle = Math.PI + (i / 8) * Math.PI;
          rect(context, color, effect.x + Math.cos(angle) * (20 + rate * 60), effect.y + Math.sin(angle) * (16 + rate * 60) + rate * rate * 50, 6, 6);
        }
      });
    },
    getHud: () => ({ score: ride.getScore(), hearts: ride.hearts, distance: Math.floor(ride.distance) }),
    isOver: () => ride.over,
    getResult: () => ({
      score: ride.getScore(),
      line: "{distance}m 달리고 튀김소보로 {count}개를 모았어요",
      values: { distance: Math.floor(ride.distance), count: ride.bread },
    }),
  };
}
