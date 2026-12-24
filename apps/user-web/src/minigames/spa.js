// 유성온천 인증샷: 족욕탕에서 나온 꿈씨 친구를 눌러 사진을 찍는 게임입니다.
import { drawNumber, drawScene, FAMILY_REFS, getSprite, loadFriend, loadScene, rect } from "./art.js";

export const ROUND_MS = 40000;
const HOLES = 9;
const RISE_MS = 130;
const HIT_MS = 420;
const POINTS = { friend: 10, towel: 30, duck: 50, asleep: -20 };
// 난이도별 나오는 간격·머무는 시간·한꺼번에 나오는 수·자는 친구의 비율입니다.
const LEVELS = [
  { gap: 1000, stay: 1700, crowd: 1, asleep: 0.08, goal: 20 },
  { gap: 820, stay: 1250, crowd: 2, asleep: 0.14, goal: 40 },
  { gap: 430, stay: 500, crowd: 4, asleep: 0.3, goal: 60, wake: 3 },
];

/**
 * 입력: 난이도(0~2), 0~1 난수 함수, 친구 수.
 * 출력: 한 판의 상태와 update(ms)·hit(탕 번호).
 * 역할: 친구가 나오는 때와 점수를 정한다. 시간이 갈수록 빨라진다.
 * 호출 예시: const round = createSpaRound(1); round.update(16); round.hit(4);
 */
export function createSpaRound(level = 1, random = Math.random, figures = 1) {
  const rule = LEVELS[level];
  const round = { score: 0, combo: 0, bestCombo: 0, caught: 0, goal: rule.goal, isClear: false, left: ROUND_MS, over: false, holes: Array(HOLES).fill(null) };
  let untilNext = 300;

  function pickKind(progress) {
    const dice = random();
    if (dice < rule.asleep) return "asleep";
    if (dice < rule.asleep + 0.07) return "duck";
    return progress > 0.2 && dice < rule.asleep + 0.25 ? "towel" : "friend";
  }

  round.update = (ms) => {
    if (round.over) return;
    round.left = Math.max(0, round.left - ms);
    round.over = round.left === 0;
    if (round.over) round.isClear = round.caught >= rule.goal;
    const progress = 1 - round.left / ROUND_MS;
    round.holes = round.holes.map((item) => {
      if (!item) return null;
      item.age += ms;
      if (item.hitAt !== null) return item.age - item.hitAt < HIT_MS ? item : null;
      return item.age < item.stay + RISE_MS * 2 ? item : null;
    });
    untilNext -= ms;
    if (untilNext > 0 || round.over) return;
    untilNext = rule.gap * (1 - 0.45 * progress);
    const empty = round.holes.flatMap((item, i) => (item ? [] : [i]));
    if (HOLES - empty.length >= rule.crowd + Math.floor(progress * 3)) return;
    const kind = pickKind(progress);
    const stay = rule.stay * ({ duck: 0.6, towel: 1.3 }[kind] || 1) * (1 - 0.3 * progress);
    round.holes[empty[Math.floor(random() * empty.length)]] = {
      kind, age: 0, stay, hitAt: null, bare: false, figure: Math.floor(random() * figures),
    };
  };

  /** 탕을 누른 결과(miss·bare·friend·towel·duck·asleep)와 점수를 돌려준다. */
  round.hit = (index) => {
    const item = round.holes[index];
    if (round.over || !item || item.hitAt !== null) {
      round.combo = 0;
      return { result: "miss", points: 0 };
    }
    if (item.kind === "towel" && !item.bare) {
      // 수건을 먼저 벗기고 다시 눌러야 얼굴이 나옵니다. 누를 시간을 다시 줍니다.
      item.bare = true;
      item.age = RISE_MS;
      return { result: "bare", points: 0 };
    }
    item.hitAt = item.age;
    let points = POINTS[item.kind];
    if (item.kind === "asleep") {
      round.combo = 0;
      points = -Math.min(round.score, -points);
      // 상에서는 잠든 친구를 깨우면 찍은 사진도 줄어듭니다.
      round.caught = Math.max(0, round.caught - (rule.wake || 0));
    } else {
      round.combo += 1;
      round.caught += 1;
      round.bestCombo = Math.max(round.bestCombo, round.combo);
      points += Math.min(round.combo - 1, 10);
    }
    round.score += points;
    return { result: item.kind, points };
  };
  return round;
}

/** 얼마나 올라와 있는지(0~1)입니다. */
function getRise(item) {
  if (item.hitAt !== null) return Math.min(1, 2 - ((item.age - item.hitAt) / HIT_MS) * 2);
  if (item.age < RISE_MS) return item.age / RISE_MS;
  return Math.min(1, Math.max(0, (item.stay + RISE_MS * 2 - item.age) / RISE_MS));
}

/** 유성온천 인증샷 화면을 만든다. 공통 틀(index.js)이 update·draw·press·key 를 부른다. */
export async function createSpaGame({ figure, time, motion, level, onEvent }) {
  const [scene, ...friends] = await Promise.all([
    loadScene(time), ...[figure, ...FAMILY_REFS].map((ref) => loadFriend(ref, ["happy", "surprised", "sleepy"])),
  ]);
  const round = createSpaRound(level, Math.random, friends.length);
  const effects = [];
  const stage = document.createElement("canvas");
  stage.width = 120;
  stage.height = 180;
  const layer = stage.getContext("2d");
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;

  const getGround = () => size.top + Math.min(190, size.height * 0.2);
  function getHole(index) {
    const ground = getGround();
    const rowHeight = Math.min(190, (size.height - ground - 24) / 3);
    const first = ground + (size.height - ground - rowHeight * 3) / 2;
    return {
      x: Math.round(size.width * (1 / 6 + (index % 3) / 3)),
      y: Math.round(first + rowHeight * (Math.floor(index / 3) + 1) - 34),
    };
  }

  function strike(index) {
    const { result, points } = round.hit(index);
    const { x, y } = getHole(index);
    effects.push({ type: "frame", x, y: y - 46, age: 0, life: 260, isEmpty: result === "miss" });
    if (result !== "miss" && result !== "asleep") effects.push({ type: "stars", x, y: y - 56, age: 0, life: 380, gold: result === "duck" });
    if (points) effects.push({ type: "points", x, y: y - 118, age: 0, life: 750, points });
    onEvent({ miss: "miss", bare: "crack", asleep: "hurt", duck: "gold" }[result] || "shot", result === "asleep" ? "쉿, 자고 있었어요!" : "");
  }

  return {
    update(ms) {
      clock += ms;
      round.update(ms);
      effects.forEach((effect) => { effect.age += ms; });
      for (let i = effects.length - 1; i >= 0; i -= 1) if (effects[i].age >= effects[i].life) effects.splice(i, 1);
    },
    resize(next) { size = next; },
    press(x, y) {
      // 머리부터 족욕탕까지를 한 칸으로 보고 가장 가까운 탕을 고릅니다.
      let best = -1;
      let nearest = Infinity;
      for (let i = 0; i < HOLES; i += 1) {
        const hole = getHole(i);
        const distance = Math.hypot(x - hole.x, (y - (hole.y - 40)) * 0.8);
        if (distance < nearest) [nearest, best] = [distance, i];
      }
      if (nearest < size.width / 6 + 24) strike(best);
    },
    demo() {
      const index = round.holes.findIndex((item) => item && item.hitAt === null && item.kind !== "asleep" && item.age > (item.bare ? 420 : 460));
      if (index < 0) return null;
      strike(index);
      const { x, y } = getHole(index);
      return [x, y - 40];
    },
    key(key) {
      // 숫자판과 같은 자리의 탕을 누릅니다.
      if (!/^[1-9]$/.test(key)) return false;
      strike([6, 7, 8, 3, 4, 5, 0, 1, 2][Number(key) - 1]);
      return true;
    },
    draw(context) {
      const { width, height } = size;
      const ground = getGround();
      const { palette } = scene;
      drawScene(context, scene, width, ground, 130, motion.isStill ? 0 : clock);
      // 나무 바닥입니다.
      for (let y = ground, i = 0; y < height; y += 32, i += 1) {
        rect(context, palette.road[i % 2], 0, y, width, 32);
        rect(context, "rgba(93, 76, 128, 0.16)", 0, y + 30, width, 2);
        for (let x = (i * 71) % 130; x < width; x += 130) rect(context, "rgba(93, 76, 128, 0.16)", x, y, 2, 30);
      }
      // 노천탕 울타리
      for (let x = 0; x < width; x += 18) {
        rect(context, "#c99b6f", x, ground - 26, 16, 34);
        rect(context, "#e0b88c", x, ground - 26, 5, 34);
      }
      rect(context, "#a87c6a", 0, ground - 18, width, 4);
      rect(context, "#a87c6a", 0, ground - 2, width, 4);

      round.holes.forEach((item, index) => {
        const { x, y } = getHole(index);
        context.drawImage(getSprite("bathBack"), x - 60, y - 30);
        if (item) {
          const isHit = item.hitAt !== null;
          const isDuck = item.kind === "duck";
          const mood = item.kind === "asleep" ? (isHit ? "surprised" : "sleepy") : isHit ? "happy" : "calm";
          const picture = isDuck ? getSprite("duck") : friends[item.figure][mood];
          // 가림판은 탕 가운데가 148번째 줄에 옵니다.
          const top = Math.round(148 + 6 - (isDuck ? 70 : 84) * getRise(item));
          layer.globalCompositeOperation = "source-over";
          layer.clearRect(0, 0, 120, 180);
          layer.drawImage(picture, Math.round(60 - picture.width / 2), top - (isDuck ? 0 : 14));
          if (item.kind === "towel" && !item.bare) layer.drawImage(getSprite("towel"), 22, top + 4);
          layer.globalCompositeOperation = "destination-in";
          layer.drawImage(getSprite("bathMask"), 0, 0);
          context.drawImage(stage, x - 60, y - 148);
        }
        context.drawImage(getSprite("bathFront"), x - 60, y - 30);
        // 김이 피어오릅니다.
        for (let i = 0; i < 3; i += 1) {
          const rise = motion.isStill ? 0.4 : ((clock / 2200 + i / 3 + index * 0.17) % 1);
          rect(context, `rgba(255, 255, 255, ${0.5 * (1 - rise)})`, x - 34 + i * 32 + Math.sin(rise * 6 + i) * 4, y - 14 - rise * 40, 6, 6);
        }
      });

      effects.forEach((effect) => {
        const rate = effect.age / effect.life;
        if (effect.type === "frame") {
          const side = motion.isStill ? 96 : Math.round(120 - Math.min(1, rate * 3) * 24);
          if (!effect.isEmpty && rate < 0.35 && !motion.isStill) rect(context, "rgba(255, 255, 255, 0.55)", effect.x - side / 2, effect.y - side / 2, side, side);
          context.drawImage(getSprite("frame"), effect.x - side / 2, effect.y - side / 2, side, side);
        } else if (effect.type === "stars") {
          for (let i = 0; i < 7; i += 1) {
            const angle = (i / 7) * Math.PI * 2;
            const far = 40 + rate * 36;
            const dot = rate > 0.6 ? 2 : 4;
            const x = effect.x + Math.cos(angle) * far;
            const y = effect.y + Math.sin(angle) * far * 0.8;
            rect(context, effect.gold ? "#ffd35c" : "#ffffff", x - dot, y, dot * 3, dot);
            rect(context, effect.gold ? "#ffd35c" : "#ffffff", x, y - dot, dot, dot * 3);
          }
        } else {
          drawNumber(context, effect.points > 0 ? `+${effect.points}` : String(effect.points), effect.x, effect.y - (motion.isStill ? 0 : rate * 26),
            effect.points < 0 ? "#ff9aa8" : effect.points >= 50 ? "#ffe08a" : "#ffffff", 4);
        }
      });
    },
    getHud: () => ({ score: round.score, time: round.left / ROUND_MS, seconds: Math.ceil(round.left / 1000), step: `${round.caught}/${round.goal}`, combo: round.combo }),
    isOver: () => round.over,
    getResult: () => ({ score: round.score, isClear: round.isClear, line: "인증샷 {count}장 · 최고 {combo}연속", values: { count: round.caught, combo: round.bestCombo } }),
  };
}
