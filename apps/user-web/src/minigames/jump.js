// 단체 줄넘기: 폰 하나를 함께 누르며 때를 맞춰 다 같이 뛰는 협동 게임입니다.
import { drawNumber, drawScene, FAMILY_REFS, loadFriend, loadScene, oval, rect } from "./art.js";
import { drawPad, findPad, keyToPad, layoutPads, PLAYER_COLORS } from "./pads.js";

// 난이도별 줄이 한 바퀴 도는 시간(ms), 가장 빠를 때의 시간, 목표 횟수입니다. 상에서는 빠르기가 자꾸 바뀌고, 발이 떠 있어야 하는 시간(edge)도 빠듯합니다.
const LEVELS = [
  { period: 1500, fastest: 1100, goal: 20 },
  { period: 1250, fastest: 820, goal: 30 },
  { period: 920, fastest: 470, goal: 50, sway: true, edge: 85 },
];
const REST_MS = 1500;
const TOGETHER_MS = 110;
const FRIENDS = 4;

/**
 * 입력: 난이도(0~2), 사람 수(1~4), 0~1 난수 함수.
 * 출력: 줄과 뛰는 친구들의 상태, update(ms)·jump(번호).
 * 역할: 줄이 발밑을 지날 때 모두 떠 있었는지 판정한다. 혼자면 나머지 셋은 알아서 뛴다.
 * 호출 예시: const rope = createJumpRope(1, 2); rope.jump(0); rope.update(16);
 */
export function createJumpRope(level = 1, players = 1, random = Math.random) {
  const rule = LEVELS[level];
  // phase 는 0(발밑)에서 1(다시 발밑)까지 도는 줄의 자리입니다.
  const rope = {
    phase: 0.02, period: rule.period, rest: 0, count: 0, best: 0, streak: 0, together: 0, score: 0, hearts: 3, goal: rule.goal,
    over: false, isClear: false, events: [],
    jumpers: Array.from({ length: players === 1 ? FRIENDS : players }, (_, i) => ({ isPlayer: i < players, air: -1, jitter: 0, isTripped: false })),
  };
  rope.getAirTime = () => Math.min(560, rope.period * 0.6);
  /** 줄이 발밑에 올 때까지 남은 시간(ms)이다. */
  rope.getLeft = () => (rope.rest > 0 ? Infinity : (1 - rope.phase) * rope.period);

  rope.jump = (index) => {
    const jumper = rope.jumpers[index];
    if (rope.over || rope.rest > 0 || !jumper || jumper.air >= 0) return false;
    jumper.air = 0;
    return true;
  };

  function pass() {
    const airTime = rope.getAirTime();
    // 함께 뛰는 사람이 많을수록 다 같이 맞추기 어려우니 조금 너그럽게 봅니다.
    const edge = rule.edge ? rule.edge - (players - 1) * 8 : 50;
    // 막 뛰었거나 거의 내려온 발은 줄에 걸립니다.
    const tripped = rope.jumpers.filter(({ air }) => air < edge || air > airTime - edge);
    if (tripped.length) {
      tripped.forEach((jumper) => { jumper.isTripped = true; });
      rope.hearts -= 1;
      rope.streak = 0;
      rope.rest = REST_MS;
      rope.over = rope.hearts === 0;
      rope.events.push({ type: "trip" });
      return;
    }
    const airs = rope.jumpers.map(({ air }) => air);
    const isTogether = Math.max(...airs) - Math.min(...airs) <= TOGETHER_MS;
    rope.count += 1;
    rope.streak += 1;
    rope.best = Math.max(rope.best, rope.streak);
    const points = 10 + (isTogether ? 5 : 0) + Math.min(10, Math.floor(rope.streak / 5) * 2);
    rope.score += points;
    if (isTogether) rope.together += 1;
    rope.events.push({ type: "pass", points, isTogether });
    if (rope.count >= rule.goal) {
      rope.isClear = true;
      rope.over = true;
      rope.score += rope.hearts * 50;
      rope.events.push({ type: "clear" });
      return;
    }
    const speed = rule.period - (rule.period - rule.fastest) * (rope.count / rule.goal);
    if (!rule.sway) {
      rope.period = speed;
    } else if (rope.count % 4 === 0) {
      const rate = [0.85, 1, 1.3][Math.floor(random() * 3)];
      if (rate !== 1) rope.events.push({ type: rate < 1 ? "fast" : "slow" });
      rope.period = Math.max(rule.fastest, speed * rate);
    }
    rope.jumpers.forEach((jumper) => { jumper.jitter = (random() - 0.5) * 60; });
  }

  rope.update = (ms) => {
    if (rope.over) return;
    if (rope.rest > 0) {
      rope.rest -= ms;
      if (rope.rest <= 0) {
        rope.rest = 0;
        rope.phase = 0.02;
        rope.jumpers.forEach((jumper) => { jumper.isTripped = false; });
      }
    }
    const airTime = rope.getAirTime();
    rope.jumpers.forEach((jumper, i) => {
      if (jumper.air >= 0) jumper.air = jumper.air + ms >= airTime ? -1 : jumper.air + ms;
      else if (!jumper.isPlayer && rope.getLeft() <= airTime / 2 + jumper.jitter) rope.jump(i);
    });
    if (rope.rest > 0) return;
    rope.phase += ms / rope.period;
    if (rope.phase >= 1) {
      rope.phase -= 1;
      pass();
    }
  };
  return rope;
}

/** 단체 줄넘기 화면을 만든다. */
export async function createJumpGame({ figure, time, motion, level, players, onEvent }) {
  // 뛰는 친구는 대표 캐릭터부터, 줄을 돌리는 둘은 남은 가족입니다.
  const refs = [figure, ...FAMILY_REFS.filter((ref) => ref !== figure)].slice(0, FRIENDS + 2);
  const [scene, ...friends] = await Promise.all([loadScene(time), ...refs.map((ref) => loadFriend(ref, ["happy", "surprised", "sad"]))]);
  const rope = createJumpRope(level, players);
  const turners = friends.slice(FRIENDS);
  const effects = [];
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let dust = 999;
  let down = [];

  const getPads = () => layoutPads(players, size);
  const getFloor = () => getPads().top - 34;

  function press(index) {
    if (index < 0) return;
    down[index] = clock;
    if (rope.jump(index)) onEvent("crack");
  }

  return {
    update(ms) {
      clock += ms;
      dust += ms;
      rope.update(ms);
      rope.events.splice(0).forEach((event) => {
        if (event.type === "pass") {
          dust = 0;
          effects.push({ points: event.points, isTogether: event.isTogether, age: 0 });
          const isTen = rope.count % 10 === 0 && !rope.isClear;
          onEvent(event.isTogether ? "bread" : "tick", isTen ? { template: "{count}번 넘었어요!", values: { count: rope.count } } : "");
        } else if (event.type === "trip") {
          onEvent("hurt", rope.over ? "" : "줄에 걸렸어요! 다시 하나, 둘!");
        } else if (event.type === "clear") {
          onEvent("stop", "모두 함께 해냈어요!");
        } else {
          onEvent("count", event.type === "fast" ? "줄이 빨라져요!" : "줄이 느려져요!");
        }
      });
      effects.forEach((effect) => { effect.age += ms; });
      while (effects[0]?.age > 700) effects.shift();
    },
    resize(next) { size = next; },
    press(x, y) { press(findPad(getPads(), x, y)); },
    demo() {
      // 줄이 발밑에 왔을 때 가장 높이 뜨도록, 모두 한꺼번에 누릅니다.
      if (rope.getLeft() > rope.getAirTime() / 2 + 10 || rope.jumpers[0].air >= 0) return null;
      const { pads } = getPads();
      pads.forEach((pad, i) => press(i));
      return pads.map((pad) => [pad.x + pad.w / 2, pad.y + pad.h / 2]);
    },
    key(key) {
      const index = keyToPad(key, players);
      press(index);
      return index >= 0;
    },
    draw(context) {
      const { width, height } = size;
      const layout = getPads();
      const floor = getFloor();
      const ground = floor - 74;
      drawScene(context, scene, width, ground, 36, motion.isStill ? 0 : clock);
      // 엑스포다리 앞 광장의 바닥 무늬입니다.
      rect(context, scene.palette.road[0], 0, ground, width, height - ground);
      for (let y = ground, i = 0; y < height; y += 22, i += 1) {
        rect(context, scene.palette.edge, 0, y, width, 2);
        for (let x = (i % 2) * 34; x < width; x += 68) rect(context, scene.palette.road[1], x, y + 2, 34, 20);
      }
      for (let x = 0; x < width; x += 20) rect(context, ["#ff8fa3", "#ffe08a", "#8fdda4", "#8cc4f0"][(x / 20) % 4], x + 3, size.top + 12 + Math.sin((x / width) * Math.PI) * 16, 13, 14);
      rect(context, "rgba(93, 76, 128, 0.18)", 0, floor + 3, width, 3);

      const hands = floor - 62;
      const angle = rope.phase * Math.PI * 2;
      const isResting = rope.rest > 0;
      const reach = Math.cos(angle);
      const sag = isResting ? 66 : reach * (reach > 0 ? 68 : 142);
      const drawRope = () => {
        for (let i = 0; i <= 96; i += 1) {
          const rate = i / 96;
          const x = 30 + (width - 60) * rate;
          const y = hands + sag * Math.sin(rate * Math.PI) ** 0.75;
          rect(context, "#5d4c80", x - 3, y - 3, 7, 7);
          rect(context, i % 12 < 6 ? "#ff8fa3" : "#ffffff", x - 2, y - 2, 5, 5);
        }
      };
      const drawTurner = (picture, x) => {
        oval(context, "rgba(74, 58, 112, 0.25)", x, floor + 2, 24, 5);
        context.drawImage(picture, Math.round(x - 48), floor - 90, 96, 96);
      };
      // 줄은 머리 위로 갈 때 친구들 뒤로, 내려올 때 앞으로 지나갑니다.
      const isBehind = !isResting && Math.sin(angle) > 0;
      if (isBehind) drawRope();
      const { jumpers } = rope;
      const gap = Math.min(92, (width - 132) / Math.max(1, jumpers.length - 1));
      jumpers.forEach((jumper, i) => {
        const x = width / 2 + (i - (jumpers.length - 1) / 2) * gap;
        const rate = jumper.air >= 0 ? jumper.air / rope.getAirTime() : 0;
        const lift = Math.sin(rate * Math.PI) * 58;
        const mood = jumper.isTripped ? "sad" : rope.isClear ? "happy" : jumper.air >= 0 ? "happy" : "calm";
        oval(context, "rgba(74, 58, 112, 0.28)", x, floor + 2, 30 - lift / 5, 6);
        const shake = jumper.isTripped && !motion.isStill ? Math.sin(clock / 40) * 3 : 0;
        context.drawImage(friends[i][mood], Math.round(x - 64 + shake), Math.round(floor - 118 - lift));
        if (jumper.isPlayer && players > 1) {
          // 누가 누구인지 발밑의 색 깃발로 알립니다.
          rect(context, "#4a3a70", x - 13, floor + 9, 26, 12);
          rect(context, PLAYER_COLORS[i][1], x - 11, floor + 11, 22, 8);
        }
      });
      drawTurner(isResting ? turners[0].surprised : turners[0].calm, 20);
      drawTurner(isResting ? turners[1].surprised : turners[1].calm, width - 20);
      if (!isBehind) drawRope();
      if (dust < 240 && !motion.isStill) for (let i = 0; i < 8; i += 1) rect(context, "#ffffff", width / 2 + (i - 3.5) * 34 + (i % 2 ? 1 : -1) * dust / 16, floor + 2 - dust / 26, 5, 4);

      const best = rope.getLeft() - rope.getAirTime() / 2;
      layout.pads.forEach((pad, i) => {
        const isCue = level < 2 && Math.abs(best) < 110 && jumpers[i].air < 0;
        drawPad(context, pad, PLAYER_COLORS[i], { isDown: clock - (down[i] ?? -999) < 130, isCue }, (x, y) => {
          const side = Math.min(72, pad.h - 14);
          context.drawImage(friends[i].calm, 18, 14, 92, 92, Math.round(x - side / 2), Math.round(y - side / 2), side, side);
        });
      });
      effects.forEach((effect) => {
        const y = floor - 210 - (motion.isStill ? 0 : effect.age / 24);
        drawNumber(context, `+${effect.points}`, width / 2, y, effect.isTogether ? "#ffe08a" : "#ffffff", effect.isTogether ? 6 : 4);
      });
    },
    getHud: () => ({ score: rope.score, hearts: rope.hearts, progress: rope.count / rope.goal, step: `${rope.count}/${rope.goal}` }),
    isOver: () => rope.over,
    getResult: () => ({ score: rope.score, isClear: rope.isClear, line: "줄을 {count}번 넘고 {together}번은 딱 맞춰 뛰었어요", values: { count: rope.count, together: rope.together } }),
  };
}
