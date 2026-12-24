// 장태산 하늘 비행: 메타세쿼이아 숲 위를 날며 별을 모으는 게임입니다.
import { drawNumber, loadFriend, loadScene, makeCanvas, oval, rect } from "./art.js";

// 화면 높이를 1로 본 규칙입니다. gap 은 빈틈, speed 는 1초에 지나가는 거리입니다.
const LEVELS = [
  { gap: 0.36, speed: 0.24, hearts: 3, goal: 25 },
  { gap: 0.3, speed: 0.29, hearts: 3, goal: 35 },
  { gap: 0.25, speed: 0.34, hearts: 2, goal: 50 },
];
const GRAVITY = 1.75;
const FLAP = -0.52;
const SAFE_MS = 1500;
const SPACING = 0.46;
export const BODY = 0.03;

/**
 * 입력: 난이도(0~2), 0~1 난수 함수.
 * 출력: 비행 상태와 update(ms)·flap().
 * 역할: 떨어지고 날아오르는 움직임과 부딪힘을 정한다. 정해진 수의 나무를 지나면 전망대에 닿는다.
 * 호출 예시: const flight = createFlight(1); flight.flap(); flight.update(16);
 */
export function createFlight(level = 1, random = Math.random) {
  const rule = LEVELS[level];
  const flight = {
    y: 0.42, speedY: 0, distance: 0, passed: 0, stars: 0, hearts: rule.hearts, maxHearts: rule.hearts, goal: rule.goal, gap: rule.gap,
    safeFor: 0, gates: [], events: [], over: false, isClear: false, score: 0,
  };
  let last = 0.45;

  function addGate() {
    // 앞 나무와 높이 차이를 줄여 언제나 지나갈 수 있게 합니다.
    const low = 0.12 + rule.gap / 2;
    const high = 0.84 - rule.gap / 2;
    last = Math.min(high, Math.max(low, last + (random() - 0.5) * 0.36));
    const at = flight.gates.length ? flight.gates[flight.gates.length - 1].at + SPACING : 0.9;
    flight.gates.push({ at, center: last, hasStar: random() < 0.6, index: flight.made = (flight.made || 0) + 1 });
  }

  flight.flap = () => { if (!flight.over) flight.speedY = FLAP; };
  flight.update = (ms) => {
    if (flight.over) return;
    const seconds = ms / 1000;
    flight.speedY = Math.min(0.75, flight.speedY + GRAVITY * seconds);
    flight.y += flight.speedY * seconds;
    if (flight.y < 0.08) { flight.y = 0.08; flight.speedY = 0; }
    flight.distance += rule.speed * (1 + flight.passed * 0.006) * seconds;
    flight.safeFor = Math.max(0, flight.safeFor - ms);
    while (flight.gates.length < 5) addGate();

    let isHit = flight.y > 0.9;
    if (isHit) flight.speedY = FLAP * 1.15;
    flight.gates.forEach((gate) => {
      const away = gate.at - flight.distance;
      if (Math.abs(away) < 0.045 + BODY && Math.abs(flight.y - gate.center) > rule.gap / 2 - BODY) isHit = true;
      if (gate.hasStar && Math.abs(away) < 0.05 && Math.abs(flight.y - gate.center) < 0.08) {
        gate.hasStar = false;
        flight.stars += 1;
        flight.score += 10;
        flight.events.push("star");
      }
      if (!gate.isPassed && away < -0.06) {
        gate.isPassed = true;
        flight.passed += 1;
        flight.score += 5;
        flight.events.push("pass");
      }
    });
    flight.gates = flight.gates.filter((gate) => gate.at - flight.distance > -0.5);
    if (isHit && !flight.safeFor) {
      flight.hearts -= 1;
      flight.safeFor = SAFE_MS;
      flight.events.push("hurt");
      flight.over = flight.hearts === 0;
    }
    if (!flight.over && flight.passed >= flight.goal) {
      flight.over = true;
      flight.isClear = true;
      flight.score += flight.hearts * 50;
      flight.events.push("clear");
    }
  };
  return flight;
}

/** 메타세쿼이아 한 그루입니다. 화면 높이에 맞춰 한 번만 그립니다. */
function paintTree(height, [dark, light]) {
  const canvas = makeCanvas(76, height);
  const context = canvas.getContext("2d");
  rect(context, "#6b4a5c", 32, 20, 12, height);
  rect(context, "#a87c6a", 34, 20, 8, height);
  for (let y = 0; y < height; y += 2) {
    const half = Math.min(26, 2 + y * 0.14) + (y % 26) * 0.38;
    rect(context, "#6b4a5c", 38 - half - 1, y, half * 2 + 2, 2);
    rect(context, dark, 38 - half, y, half * 2, 2);
    rect(context, light, 38 - half, y, half * 0.9, 2);
  }
  return canvas;
}

/** 하늘 비행 화면을 만든다. */
export async function createFlightGame({ figure, time, motion, level, onEvent }) {
  const [scene, friend] = await Promise.all([loadScene(time), loadFriend(figure, ["happy", "surprised"])]);
  const flight = createFlight(level);
  const effects = [];
  let trees = [];
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let flapAge = 999;

  const getTall = () => size.height - size.top;
  const toY = (rate) => size.top + rate * getTall();
  const getX = () => Math.round(size.width * 0.28);

  function flap() {
    flight.flap();
    flapAge = 0;
    onEvent("tick");
  }

  return {
    update(ms) {
      clock += ms;
      flapAge += ms;
      flight.update(ms);
      flight.events.splice(0).forEach((event) => {
        if (event === "star") {
          effects.push({ y: toY(flight.y) - 70, age: 0 });
          onEvent("bread");
        } else if (event === "hurt") {
          onEvent("hurt");
        } else if (event === "clear") {
          onEvent("stop", "스카이타워에 도착했어요!");
        } else if (flight.passed === Math.round(flight.goal / 2)) {
          onEvent("stop", "절반 왔어요! 스카이타워가 보여요");
        }
      });
      effects.forEach((effect) => { effect.age += ms; });
      while (effects[0]?.age > 600) effects.shift();
    },
    resize(next) {
      size = next;
      const colors = time === "night" ? [["#4c7d8b", "#6aa0a6"]] : [["#5fb884", "#8fdda4"], ["#d9823f", "#f4b06a"], ["#c9703f", "#e8985c"]];
      trees = colors.map((pair) => paintTree(Math.ceil(getTall()), pair));
    },
    press() { flap(); },
    key(key) {
      if (key !== " " && key !== "ArrowUp") return false;
      flap();
      return true;
    },
    draw(context) {
      const { width, height, top } = size;
      const ground = toY(0.94);
      const { palette } = scene;
      const bands = palette.sky.length;
      palette.sky.forEach((color, i) => rect(context, color, 0, top + (ground - top) * (i / bands), width, (ground - top) / bands + 1));
      if (scene.clouds) {
        for (let i = 0; i < 5; i += 1) {
          const span = width + 180;
          const x = ((i * 131 - (motion.isStill ? 0 : flight.distance * 90)) % span + span) % span - 150;
          context.drawImage(scene.clouds, (i % 4) * 64, 0, 64, 20, Math.round(x), Math.round(top + 40 + ((i * 83) % 260)), 128, 40);
        }
      }
      // 먼 산과 숲은 천천히 지나갑니다.
      const drift = motion.isStill ? 0 : flight.distance * 60;
      for (let x = 0; x < width; x += 4) {
        const far = Math.sin((x + drift) / 74) * 26 + Math.sin((x + drift) / 31) * 9;
        rect(context, palette.water[1], x, ground - 130 - far, 4, 130 + far);
      }
      for (let x = 0; x < width; x += 4) {
        const near = Math.sin((x + drift * 2) / 52) * 14 + (Math.floor((x + drift * 2) / 12) % 2) * 9;
        rect(context, palette.bank, x, ground - 56 - near, 4, 56 + near);
      }

      const unit = getTall();
      const x0 = getX();
      flight.gates.forEach((gate) => {
        const x = Math.round(x0 + (gate.at - flight.distance) * unit);
        if (x < -80 || x > width + 80) return;
        const low = Math.round(toY(gate.center + flight.gap / 2));
        const high = Math.round(toY(gate.center - flight.gap / 2));
        if (gate.index === flight.goal) {
          // 마지막은 스카이타워 전망대입니다.
          rect(context, "#6b4a5c", x - 14, low, 28, ground - low);
          rect(context, "#d9d6e6", x - 12, low, 24, ground - low);
          for (let y = low + 20; y < ground; y += 24) rect(context, "#9d96b8", x - 12, y, 24, 3);
          rect(context, "#6b4a5c", x - 38, low - 2, 76, 20);
          rect(context, "#ff9aae", x - 36, low, 72, 16);
          rect(context, "#ffffff", x - 32, low + 4, 64, 5);
        } else {
          context.drawImage(trees[gate.index % trees.length], x - 38, low);
        }
        // 위쪽은 솜구름 기둥이 막습니다.
        oval(context, "rgba(255, 255, 255, 0.94)", x, high - 14, 36, 14);
        for (let y = high - 34; y > top - 30; y -= 26) oval(context, y % 52 < 26 ? "#ffffff" : "#eef3ff", x + (y % 52 < 26 ? 4 : -4), y, 34, 22);
        if (gate.hasStar) {
          const y = toY(gate.center) + (motion.isStill ? 0 : Math.sin(clock / 200) * 4);
          [[0, -14, 4, 28], [-14, -3, 28, 6], [-8, -8, 16, 16]].forEach(([dx, dy, w, h]) => rect(context, "#6b4a5c", x + dx - 2, y + dy - 2, w + 4, h + 4));
          [[0, -14, 4, 28], [-14, -3, 28, 6], [-8, -8, 16, 16]].forEach(([dx, dy, w, h]) => rect(context, "#ffd35c", x + dx, y + dy, w, h));
          rect(context, "#fff3b8", x - 5, y - 6, 5, 5);
        }
      });
      rect(context, palette.grass[0], 0, ground, width, height - ground);
      rect(context, palette.blade, 0, ground, width, 4);

      {
        const picture = flight.isClear ? friend.happy : flight.safeFor > SAFE_MS - 500 ? friend.surprised : friend.calm;
        context.save();
        // 부딪힌 뒤 잠깐은 반투명합니다. 빠른 깜박임은 눈에 부담이 되어 쓰지 않습니다.
        if (flight.safeFor && !flight.over) context.globalAlpha = 0.55;
        context.translate(x0, Math.round(toY(flight.y)));
        if (!motion.isStill) context.rotate(Math.max(-0.3, Math.min(0.5, flight.speedY * 0.7)));
        // 풍선 두 개를 잡고 납니다. 누르면 풍선이 통통 튑니다.
        const lift = flapAge < 160 && !motion.isStill ? -5 : 0;
        [[-16, "#ff8fa3", "#ffc0cc"], [16, "#7fb0ee", "#d3eaff"]].forEach(([dx, base, light]) => {
          rect(context, "#6d4d5c", dx / 2, -40, 1, 30);
          oval(context, "#6b4a5c", dx, -52 + lift, 15, 18);
          oval(context, base, dx, -52 + lift, 14, 17);
          oval(context, light, dx - 5, -58 + lift, 3, 4);
        });
        context.drawImage(picture, -40, -40, 80, 80);
        context.restore();
      }
      effects.forEach((effect) => drawNumber(context, "+10", x0, effect.y - (motion.isStill ? 0 : effect.age / 26), "#ffe08a", 4));
    },
    getHud: () => ({ score: flight.score, hearts: flight.hearts, maxHearts: flight.maxHearts, step: `${flight.passed}/${flight.goal}` }),
    isOver: () => flight.over,
    getResult: () => ({ score: flight.score, isClear: flight.isClear, line: "나무 {count}그루를 넘고 별 {stars}개를 모았어요", values: { count: flight.passed, stars: flight.stars } }),
  };
}
