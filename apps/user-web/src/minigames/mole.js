// 두더지 잡기의 규칙과 그림입니다. 규칙(createMoleRound)은 화면 없이도 실행됩니다.
import { drawNumber, drawScene, getSprite, loadFriend, loadScene, rect } from "./art.js";

export const ROUND_MS = 40000;
const HOLES = 9;
const RISE_MS = 130;
const HIT_MS = 420;
const POINTS = { mole: 10, helmet: 30, gold: 50, friend: -20 };

/**
 * 입력: 0~1 난수 함수.
 * 출력: 한 판의 상태와 update(ms)·hit(구멍 번호).
 * 역할: 두더지가 나오는 때와 점수를 정한다. 시간이 갈수록 빨라진다.
 * 호출 예시: const round = createMoleRound(); round.update(16); round.hit(4);
 */
export function createMoleRound(random = Math.random) {
  const round = { score: 0, combo: 0, bestCombo: 0, caught: 0, left: ROUND_MS, over: false, holes: Array(HOLES).fill(null) };
  let untilNext = 300;

  function pickKind(progress) {
    const dice = random();
    if (dice < 0.14) return "friend";
    if (dice < 0.21) return "gold";
    return progress > 0.25 && dice < 0.39 ? "helmet" : "mole";
  }

  round.update = (ms) => {
    if (round.over) return;
    round.left = Math.max(0, round.left - ms);
    round.over = round.left === 0;
    const progress = 1 - round.left / ROUND_MS;
    round.holes = round.holes.map((item) => {
      if (!item) return null;
      item.age += ms;
      if (item.hitAt !== null) return item.age - item.hitAt < HIT_MS ? item : null;
      return item.age < item.stay + RISE_MS * 2 ? item : null;
    });
    untilNext -= ms;
    if (untilNext > 0 || round.over) return;
    untilNext = 820 - 420 * progress;
    const empty = round.holes.flatMap((item, i) => (item ? [] : [i]));
    if (HOLES - empty.length >= 2 + Math.floor(progress * 3)) return;
    const kind = pickKind(progress);
    const stay = (kind === "gold" ? 700 : kind === "helmet" ? 1500 : 1200) - 450 * progress;
    round.holes[empty[Math.floor(random() * empty.length)]] = { kind, age: 0, stay, hitAt: null, cracked: false };
  };

  /** 구멍을 때린 결과(miss·crack·mole·helmet·gold·friend)와 점수를 돌려준다. */
  round.hit = (index) => {
    const item = round.holes[index];
    if (round.over || !item || item.hitAt !== null) {
      round.combo = 0;
      return { result: "miss", points: 0 };
    }
    if (item.kind === "helmet" && !item.cracked) {
      // 안전모가 한 번 막아 줍니다. 다시 때릴 시간을 줍니다.
      item.cracked = true;
      item.age = RISE_MS;
      return { result: "crack", points: 0 };
    }
    item.hitAt = item.age;
    let points = POINTS[item.kind];
    if (item.kind === "friend") {
      round.combo = 0;
      points = -Math.min(round.score, -points);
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

/** 두더지 잡기 화면을 만든다. 공통 틀(index.js)이 update·draw·press·key 를 부른다. */
export async function createMoleGame({ figure, time, isStill, onEvent }) {
  const [friend, scene] = await Promise.all([loadFriend(figure), loadScene(time)]);
  const round = createMoleRound();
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
      reach: rowHeight,
    };
  }

  function strike(index) {
    const { result, points } = round.hit(index);
    const { x, y } = getHole(index);
    effects.push({ type: "hammer", x, y: y - 62, age: 0, life: 240 });
    if (result !== "miss") effects.push({ type: "stars", x, y: y - 66, age: 0, life: 380, gold: result === "gold" });
    if (points) effects.push({ type: "points", x, y: y - 118, age: 0, life: 750, points });
    onEvent({ miss: "miss", crack: "crack", friend: "hurt", gold: "gold" }[result] || "hit", result === "friend" ? "앗, 우리 친구예요!" : "");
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
      // 머리부터 흙더미까지를 한 칸으로 보고 가장 가까운 구멍을 고릅니다.
      let best = -1;
      let nearest = Infinity;
      for (let i = 0; i < HOLES; i += 1) {
        const hole = getHole(i);
        const distance = Math.hypot(x - hole.x, (y - (hole.y - 40)) * 0.8);
        if (distance < nearest) [nearest, best] = [distance, i];
      }
      if (nearest < size.width / 6 + 24) strike(best);
    },
    key(key) {
      // 숫자판과 같은 자리의 구멍을 때립니다.
      if (!/^[1-9]$/.test(key)) return false;
      strike([6, 7, 8, 3, 4, 5, 0, 1, 2][Number(key) - 1]);
      return true;
    },
    draw(context) {
      const { width, height } = size;
      const ground = getGround();
      const { palette } = scene;
      drawScene(context, scene, width, ground, 215, isStill ? 0 : clock);
      // 잔디를 깎은 줄무늬입니다.
      for (let y = ground, i = 0; y < height; y += 48, i += 1) rect(context, palette.grass[i % 2], 0, y, width, 48);
      rect(context, palette.blade, 0, ground, width, 3);
      for (let i = 0; i < 60; i += 1) {
        const x = (i * 97) % width;
        const y = ground + 12 + ((i * 61) % Math.max(1, height - ground - 20));
        if (i % 6) {
          rect(context, palette.blade, x, y, 3, 6);
          rect(context, palette.blade, x + 6, y + 2, 3, 4);
        } else {
          rect(context, ["#ffb3cb", "#fff0a0", "#ffffff"][i % 3], x - 3, y, 9, 3);
          rect(context, ["#ffb3cb", "#fff0a0", "#ffffff"][i % 3], x, y - 3, 3, 9);
          rect(context, "#ffd35c", x, y, 3, 3);
        }
      }
      // 울타리
      for (let x = 6; x < width; x += 26) {
        rect(context, "#fbf8ff", x, ground - 16, 8, 24);
        rect(context, "#d8cdeb", x + 6, ground - 16, 2, 24);
      }
      rect(context, "#fbf8ff", 0, ground - 9, width, 5);
      rect(context, "#d8cdeb", 0, ground - 4, width, 2);

      round.holes.forEach((item, index) => {
        const { x, y } = getHole(index);
        context.drawImage(getSprite("holeBack"), x - 60, y - 30);
        if (item) {
          const isHit = item.hitAt !== null;
          const isFriend = item.kind === "friend";
          const picture = isFriend ? friend[isHit ? "hurt" : "calm"]
            : getSprite(isHit ? `${item.kind}Hit` : item.cracked ? "cracked" : item.kind);
          // 가림판은 구멍 가운데가 148번째 줄에 옵니다.
          const tall = isFriend ? 84 : 90;
          const squash = isHit && item.age - item.hitAt < 110 ? 14 : 0;
          const top = Math.round(148 + 6 - tall * getRise(item)) + squash;
          layer.globalCompositeOperation = "source-over";
          layer.clearRect(0, 0, 120, 180);
          layer.imageSmoothingEnabled = false;
          layer.drawImage(picture, Math.round(60 - picture.width / 2), top - (isFriend ? 14 : 0), picture.width, picture.height - squash);
          layer.globalCompositeOperation = "destination-in";
          layer.drawImage(getSprite("holeMask"), 0, 0);
          context.drawImage(stage, x - 60, y - 148);
        }
        context.drawImage(getSprite("holeFront"), x - 60, y - 30);
      });

      effects.forEach((effect) => {
        const rate = effect.age / effect.life;
        if (effect.type === "hammer") {
          context.save();
          context.translate(effect.x + 52, effect.y + 6);
          context.rotate(isStill || rate > 0.3 ? -0.1 : 0.9 - rate * 3.3);
          context.drawImage(getSprite("hammer"), -78, -34);
          context.restore();
        } else if (effect.type === "stars") {
          for (let i = 0; i < 7; i += 1) {
            const angle = (i / 7) * Math.PI * 2;
            const far = 24 + rate * 44;
            const x = effect.x + Math.cos(angle) * far;
            const y = effect.y + Math.sin(angle) * far * 0.8;
            const dot = rate > 0.6 ? 2 : 4;
            rect(context, effect.gold ? "#ffd35c" : "#ffffff", x - dot, y, dot * 3, dot);
            rect(context, effect.gold ? "#ffd35c" : "#ffffff", x, y - dot, dot, dot * 3);
          }
        } else {
          drawNumber(context, effect.points > 0 ? `+${effect.points}` : String(effect.points), effect.x, effect.y - (isStill ? 0 : rate * 26),
            effect.points < 0 ? "#ff9aa8" : effect.points >= 50 ? "#ffe08a" : "#ffffff", 4);
        }
      });
    },
    getHud: () => ({ score: round.score, time: round.left / ROUND_MS, seconds: Math.ceil(round.left / 1000), combo: round.combo }),
    isOver: () => round.over,
    getResult: () => ({ score: round.score, line: "잡은 두더지 {count}마리 · 최고 {combo}연속", values: { count: round.caught, combo: round.bestCombo } }),
  };
}
