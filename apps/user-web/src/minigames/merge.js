// 꿈씨패밀리 합치기: 같은 친구끼리 부딪히면 더 큰 친구가 됩니다. (과일 합치기 방식)
import { drawNumber, drawScene, FAMILY_REFS, loadFriend, loadScene, makeCanvas, oval, rect } from "./art.js";

// 가로 360 을 기준으로 한 크기입니다. 뒤로 갈수록 큽니다.
export const BOX = { width: 360, height: 520 };
export const RADII = [16, 22, 29, 37, 46, 56, 67, 79, 92];
const COLORS = ["#ffd5dd", "#ffe9a8", "#dbe8ff", "#d9f7c8", "#ffe0c4", "#e2d8fb", "#c9f3ee", "#ffd0e6", "#fff0b8"];
// 난이도별 나오는 친구 종류, 넘치면 끝나는 선의 높이, 만나면 이기는 친구, 저절로 떨어질 때까지의 시간(ms)입니다.
const LEVELS = [{ kinds: 3, line: 70, target: 5 }, { kinds: 4, line: 90, target: 7 }, { kinds: 5, line: 200, target: 8, hurry: 2200 }];
const GRAVITY = 1500;
const STEP = 1 / 120;

/**
 * 입력: 난이도(0~2), 0~1 난수 함수.
 * 출력: 상자 상태와 update(ms)·drop(x).
 * 역할: 공이 떨어지고 구르고 합쳐지는 움직임을 계산한다. 선 위에 오래 머물면 끝난다.
 * 호출 예시: const box = createMergeBox(1); box.drop(180); box.update(16);
 */
export function createMergeBox(level = 1, random = Math.random) {
  const rule = LEVELS[level];
  const pick = () => Math.floor(random() * rule.kinds);
  const box = { balls: [], next: pick(), after: pick(), line: rule.line, target: rule.target, hurry: rule.hurry || 0, idle: 0, isClear: false, wait: 0, score: 0, biggest: 0, over: false, events: [] };
  let remain = 0;

  box.drop = (x) => {
    if (box.over || box.wait > 0) return false;
    const r = RADII[box.next];
    const ballX = Math.min(BOX.width - r, Math.max(r, x)) + (random() - 0.5) * 0.4;
    box.balls.push({ kind: box.next, x: ballX, y: -r + 10, px: ballX, py: -r + 10, r, age: 0, high: 0, spin: 0 });
    box.next = box.after;
    box.after = pick();
    box.wait = 480;
    box.idle = 0;
    return true;
  };

  // 위치만으로 속도를 셈하는 방식이라 공이 많이 쌓여도 튀지 않습니다.
  function step() {
    const { balls } = box;
    balls.forEach((ball) => {
      // 갑자기 커진 친구에게 밀린 공이 상자 밖으로 튕겨 나가지 않게 빠르기를 묶습니다.
      const vx = Math.max(-3, Math.min(3, (ball.x - ball.px) * 0.985));
      const vy = Math.max(-1.6, Math.min(9, (ball.y - ball.py) * 0.995 + GRAVITY * STEP * STEP));
      [ball.px, ball.py] = [ball.x, ball.y];
      ball.x += vx;
      ball.y += vy;
      ball.spin += vx / ball.r;
      ball.age += STEP * 1000;
    });
    for (let pass = 0; pass < 4; pass += 1) {
      for (let i = 0; i < balls.length; i += 1) {
        const a = balls[i];
        if (a.gone) continue;
        for (let j = i + 1; j < balls.length; j += 1) {
          const b = balls[j];
          if (b.gone || a.gone) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const reach = a.r + b.r;
          const gap = dx * dx + dy * dy;
          if (gap >= reach * reach) continue;
          if (a.kind === b.kind && a.kind < RADII.length - 1) {
            b.gone = true;
            a.kind += 1;
            a.r = RADII[a.kind];
            [a.x, a.y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
            [a.px, a.py, a.age] = [a.x, a.y, 0];
            const points = ((a.kind + 1) * (a.kind + 2)) / 2;
            box.score += points;
            box.biggest = Math.max(box.biggest, a.kind);
            box.events.push({ kind: a.kind, x: a.x, y: a.y, points });
            continue;
          }
          const distance = Math.sqrt(gap) || 0.01;
          const push = ((reach - distance) / distance) * 0.5;
          const share = (b.r * b.r) / (a.r * a.r + b.r * b.r);
          a.x -= dx * push * 2 * share;
          a.y -= dy * push * 2 * share;
          b.x += dx * push * 2 * (1 - share);
          b.y += dy * push * 2 * (1 - share);
        }
        a.x = Math.min(BOX.width - a.r, Math.max(a.r, a.x));
        if (a.y > BOX.height - a.r) {
          a.y = BOX.height - a.r;
          // 바닥에서는 미끄러짐이 줄어듭니다.
          a.px += (a.x - a.px) * 0.1;
        }
      }
    }
    if (balls.some((ball) => ball.gone)) box.balls = balls.filter((ball) => !ball.gone);
  }

  box.update = (ms) => {
    if (box.over) return;
    box.wait = Math.max(0, box.wait - ms);
    if (!box.wait) box.idle += ms;
    remain += ms / 1000;
    while (remain >= STEP) {
      step();
      remain -= STEP;
    }
    // 막 떨어진 공은 빼고, 선 위에 1.6초 머문 공이 있으면 끝납니다.
    box.balls.forEach((ball) => { ball.high = ball.age > 700 && ball.y - ball.r < box.line ? ball.high + ms : 0; });
    box.danger = Math.max(0, ...box.balls.map((ball) => ball.high));
    if (box.danger > 1600) box.over = true;
    if (box.biggest >= rule.target) {
      box.isClear = true;
      box.over = true;
    }
  };
  return box;
}

/** 합치기 화면을 만든다. */
export async function createMergeGame({ figure, time, motion, level, onEvent }) {
  // 도감의 가족 여덟에, 가장 큰 자리는 대표 캐릭터입니다. 대표가 가족이면 겹치지 않게 뺍니다.
  const family = FAMILY_REFS.filter((ref) => !figure.includes(ref.replace(/^.*\/|_128\.png$/g, "")));
  const refs = [...family.slice(0, RADII.length - 1).reverse(), figure];
  const [scene, ...friends] = await Promise.all([loadScene(time), ...refs.map((ref) => loadFriend(ref, ["happy"]))]);
  const box = createMergeBox(level);
  const effects = [];
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let aim = BOX.width / 2;

  // 크기마다 비눗방울 한 장을 미리 그려 두고 돌려 씁니다.
  let bubbles = [];
  function paintBubbles(scale) {
    bubbles = RADII.map((radius, kind) => {
      const r = Math.round(radius * scale);
      const canvas = makeCanvas(r * 2 + 2, r * 2 + 2);
      const context = canvas.getContext("2d");
      context.imageSmoothingEnabled = false;
      oval(context, "#5d4c80", r, r, r, r);
      oval(context, COLORS[kind], r, r, r - 2, r - 2);
      // 그림의 몸통이 있는 자리만 잘라 방울 안에 맞춥니다.
      const inner = Math.round(r * 1.66);
      context.drawImage(friends[kind].calm, 10, 10, 108, 108, Math.round(r - inner / 2), Math.round(r - inner / 2), inner, inner);
      oval(context, "rgba(255, 255, 255, 0.75)", r * 0.55, r * 0.42, Math.max(2, r * 0.16), Math.max(1, r * 0.09));
      return canvas;
    });
  }

  function getLayout() {
    const scale = Math.min((size.width - 24) / BOX.width, (size.height - size.top - 110) / BOX.height);
    return { scale, left: Math.round((size.width - BOX.width * scale) / 2), top: Math.round(size.height - 20 - BOX.height * scale) };
  }

  return {
    update(ms) {
      clock += ms;
      box.update(ms);
      if (box.hurry && box.idle > box.hurry && box.drop(aim)) onEvent("tick");
      box.events.splice(0).forEach((event) => {
        effects.push({ ...event, age: 0, life: 650 });
        const isLast = event.kind === box.target;
        onEvent(event.kind > 5 ? "gold" : "bread", isLast ? "목표 친구가 태어났어요!" : "");
      });
      effects.forEach((effect) => { effect.age += ms; });
      while (effects[0]?.age >= effects[0]?.life) effects.shift();
    },
    resize(next) {
      size = next;
      paintBubbles(getLayout().scale);
    },
    pointer(type, x) {
      const { scale, left } = getLayout();
      if (type === "cancel") return;
      aim = Math.min(BOX.width, Math.max(0, (x - left) / scale));
      if (type === "up" && box.drop(aim)) onEvent("tick");
    },
    demo() {
      if (box.wait || box.idle < 500) return null;
      // 같은 친구가 있으면 그 위로, 없으면 빈 쪽으로 떨어뜨립니다.
      const same = box.balls.filter((ball) => ball.kind === box.next).sort((a, b) => a.y - b.y)[0];
      aim = same ? same.x : [60, 180, 300].sort((a, b) => box.balls.filter((ball) => Math.abs(ball.x - a) < 60).length - box.balls.filter((ball) => Math.abs(ball.x - b) < 60).length)[0];
      if (box.drop(aim)) onEvent("tick");
      const { scale, left, top } = getLayout();
      return [left + aim * scale, top + 60];
    },
    key(key) {
      if (key === "ArrowLeft" || key === "ArrowRight") aim = Math.min(BOX.width, Math.max(0, aim + (key === "ArrowLeft" ? -14 : 14)));
      else if (key === " " || key === "ArrowDown") { if (box.drop(aim)) onEvent("tick"); }
      else return false;
      return true;
    },
    draw(context) {
      const { width, height } = size;
      const { scale, left, top } = getLayout();
      const w = BOX.width * scale;
      const h = BOX.height * scale;
      drawScene(context, scene, width, size.top + 214, 215, motion.isStill ? 0 : clock);
      rect(context, scene.palette.grass[0], 0, size.top + 214, width, height);
      // 과학관의 유리 상자
      rect(context, "#5d4c80", left - 8, top - 4, w + 16, h + 14);
      rect(context, "#b9a5ee", left - 6, top - 4, w + 12, h + 12);
      rect(context, "#f3f8ff", left, top - 4, w, h + 4);
      for (let y = 40; y < h; y += 60) rect(context, "#e2edfb", left + 6, top + y, 12, 3);
      const isDanger = box.danger > 300;
      const lineY = top + box.line * scale;
      for (let x = 0; x < w; x += 16) rect(context, isDanger && Math.floor(clock / 160) % 2 ? "#d64566" : "#ff9aae", left + x, lineY, 9, 3);

      const place = (kind, x, y, spin = 0) => {
        const picture = bubbles[kind];
        context.save();
        context.translate(Math.round(left + x * scale), Math.round(top + y * scale));
        if (!motion.isStill) context.rotate(spin);
        context.drawImage(picture, -picture.width / 2, -picture.height / 2);
        context.restore();
      };
      if (!box.over) {
        const r = RADII[box.next];
        const x = Math.min(BOX.width - r, Math.max(r, aim));
        for (let y = r + 12; y < BOX.height; y += 18) rect(context, "rgba(93, 76, 128, 0.2)", left + x * scale - 1, top + y * scale, 2, 8);
        if (!box.wait) place(box.next, x, -r + 10);
      }
      // 상에서는 이 막대가 다 줄면 친구가 저절로 떨어집니다.
      if (box.hurry && !box.over) {
        rect(context, "#5d4c80", left, top - 22, w, 10);
        rect(context, "#ff9aae", left + 2, top - 20, (w - 4) * Math.max(0, 1 - box.idle / box.hurry), 6);
      }
      box.balls.forEach((ball) => place(ball.kind, ball.x, ball.y, ball.spin));
      // 다음 친구
      rect(context, "#5d4c80", width - 62, size.top + 8, 54, 54);
      rect(context, "#ffffff", width - 60, size.top + 10, 50, 50);
      const picture = bubbles[box.after];
      const side = Math.min(46, picture.width);
      context.drawImage(picture, Math.round(width - 35 - side / 2), Math.round(size.top + 35 - side / 2), side, side);

      effects.forEach((effect) => {
        const rate = effect.age / effect.life;
        const x = left + effect.x * scale;
        const y = top + effect.y * scale;
        if (!motion.isStill) {
          for (let i = 0; i < 8; i += 1) {
            const angle = (i / 8) * Math.PI * 2;
            const far = RADII[effect.kind] * scale * (0.9 + rate * 0.6);
            rect(context, "#ffd35c", x + Math.cos(angle) * far, y + Math.sin(angle) * far, 5, 5);
          }
        }
        drawNumber(context, `+${effect.points}`, x, y - 10 - (motion.isStill ? 0 : rate * 24), "#ffe08a", 3);
      });
    },
    getHud: () => ({ score: box.score, progress: Math.min(1, box.biggest / box.target), step: `${box.biggest + 1}/${box.target + 1}` }),
    isOver: () => box.over,
    getResult: () => ({ score: box.score, isClear: box.isClear, line: "{total}단계 중 {count}단계 친구까지 만났어요", values: { count: box.biggest + 1, total: box.target + 1 } }),
  };
}
