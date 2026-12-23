// 산책로에 서 있는 캐릭터 한 명입니다. 걷고, 말하고, 끌려 다니는 일만 맡습니다.
// 누구와 언제 무엇을 할지는 companion.js 가 정합니다.
import { createGgumdoriSprite, REACTIONS } from "./ggumdori-sprite.js";

export const SPRITE_SIZE = 128;
// 나란히 설 때 이웃과 벌리는 거리입니다. 몸 너비(약 76px)보다 조금 좁아 어깨가 살짝 겹칩니다.
const SIDE_BY_SIDE = 72;
// 이만큼 움직이면 누르기가 아니라 끌기로 봅니다.
const DRAG_SLOP = 8;
// 말풍선이 몸 옆에서 시작하는 자리와, 글이 읽히는 가장 좁은 폭·가장 넓은 폭입니다. (app-shell.css 와 같은 값)
const BUBBLE_START = 104;
const BUBBLE_MIN = 100;
const BUBBLE_MAX = 148;

/**
 * 입력: 대표가 설 자리, 사람 수, 설 수 있는 가장 오른쪽 자리.
 * 출력: { leader, friends } — 대표의 자리와 왼쪽부터 늘어놓은 친구들의 자리.
 * 역할: 대표를 원하는 자리에 두고 양옆에 친구를 세운다. 끝에 몰리면 줄 전체가 안쪽으로 들어온다.
 * 호출 예시: lineUp(100, 3, 216) // { leader: 100, friends: [28, 172] }
 */
export function lineUp(x, count, limit) {
  const gap = count > 1 ? Math.min(SIDE_BY_SIDE, limit / (count - 1)) : 0;
  const leader = Math.min(limit, Math.max(0, x));
  const roomLeft = gap ? Math.floor(leader / gap + 0.001) : 0;
  const roomRight = gap ? Math.floor((limit - leader) / gap + 0.001) : 0;
  // 가운데 서는 것이 기본이고, 한쪽 자리가 모자라면 반대쪽에 더 세웁니다.
  const left = Math.min(count - 1, Math.max(Math.min(Math.ceil((count - 1) / 2), roomLeft), count - 1 - roomRight));
  const start = Math.min(limit - gap * (count - 1), Math.max(0, leader - left * gap));
  const spots = Array.from({ length: count }, (_, index) => start + index * gap);
  const [spot] = spots.splice(left, 1);
  return { leader: spot, friends: spots };
}

/**
 * 입력: 설 수 있는 가장 오른쪽 자리, 다른 캐릭터들의 자리, 난수 함수.
 * 출력: 다음에 걸어갈 자리.
 * 역할: 몇 군데를 골라 보고 다른 캐릭터와 가장 덜 겹치는 곳을 택한다.
 * 호출 예시: pickSpot(216, [0, 120])
 */
export function pickSpot(limit, others, random = Math.random) {
  const getGap = (x) => Math.min(SIDE_BY_SIDE, ...others.map((other) => Math.abs(other - x)));
  return Array.from({ length: others.length ? 8 : 1 }, () => random() * limit)
    .reduce((best, x) => (getGap(x) > getGap(best) ? x : best));
}

/**
 * 입력: 말하는 캐릭터의 자리, 다른 캐릭터들의 자리, 무대 너비.
 * 출력: { side, width } — 말풍선을 띄울 쪽과 최대 너비.
 * 역할: 글이 들어갈 만큼 넓은 쪽 가운데 다른 얼굴을 덜 가리는 쪽을 고른다.
 * 호출 예시: placeBubble(0, [80], 344) // { side: "right", width: 148 }
 */
export function placeBubble(x, others, stageWidth) {
  const sides = [
    { side: "right", room: stageWidth - x - BUBBLE_START, isCovered: (other) => other > x },
    { side: "left", room: x + SPRITE_SIZE - BUBBLE_START, isCovered: (other) => other < x },
  ].map(({ side, room, isCovered }) => ({
    side,
    room,
    crowd: others.filter((other) => isCovered(other) && Math.abs(other - x) < BUBBLE_START + BUBBLE_MAX - SPRITE_SIZE / 2).length,
  }));
  const [best] = sides.sort((a, b) => (b.room >= BUBBLE_MIN) - (a.room >= BUBBLE_MIN) || a.crowd - b.crowd || b.room - a.room);
  return { side: best.side, width: Math.min(BUBBLE_MAX, Math.max(BUBBLE_MIN, Math.floor(best.room))) };
}

/**
 * 입력: 무대, .companion 버튼, 다음 함수들.
 *   isStill() 움직임을 줄였는지 · getOthers() 다른 캐릭터들의 자리
 *   onTap() 눌림 · onLift() 들림 · onDrop() 내려놓음 · onIdle() 쉬는 시간이 끝남
 * 출력: 캐릭터를 움직이는 함수 묶음.
 * 역할: 버튼 하나에 그림·걷기·말풍선·끌기를 붙인다.
 * 호출 예시: const actor = createActor(stage, button, handlers)
 */
export function createActor(stage, button, { isStill, getOthers, onTap, onLift, onDrop, onIdle }) {
  const canvas = button.querySelector(".companion__sprite");
  const fallback = button.querySelector(".companion__image");
  const bubble = button.querySelector(".companion__bubble");
  const sprite = createGgumdoriSprite(canvas);

  let position = 0;
  let bubbleTimer = 0;
  let walkTimer = 0;
  let dropTimer = 0;
  let busyUntil = 0;
  let isWalking = false;
  // 누르고 있는 손가락의 시작 자리입니다. 끌기 시작하면 hasDragged 가 켜집니다.
  let grab = null;
  let hasDragged = false;

  const getLimit = () => Math.max(0, stage.clientWidth - SPRITE_SIZE);
  const clamp = (x) => Math.min(getLimit(), Math.max(0, x));

  function moveTo(x, seconds, y = 0) {
    position = x;
    button.style.transitionDuration = `${seconds}s`;
    button.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }

  // 걷다가 눌리면 지금 보이는 자리에 멈춥니다. (button.style.translate 는 이미 목적지를 가리킵니다)
  function stopWalking() {
    if (!isWalking) return;
    isWalking = false;
    const box = button.getBoundingClientRect();
    if (box.width) moveTo(box.left - stage.getBoundingClientRect().left, 0);
    sprite.setBase("idle");
  }

  function rest(wait) {
    window.clearTimeout(walkTimer);
    walkTimer = window.setTimeout(onIdle, wait);
  }

  function say(text) {
    window.clearTimeout(bubbleTimer);
    bubble.textContent = text;
    bubble.hidden = !text;
    button.classList.toggle("is-talking", Boolean(text));
    if (!text) return;
    const { side, width } = placeBubble(position, getOthers(), stage.clientWidth);
    bubble.dataset.side = side;
    bubble.style.maxInlineSize = `${width}px`;
    // 긴 말은 읽을 시간을 더 줍니다.
    bubbleTimer = window.setTimeout(() => say(""), Math.min(4600, Math.max(2600, text.length * 90)));
  }

  function react(emotion, text = "") {
    if (!REACTIONS[emotion]) return;
    stopWalking();
    busyUntil = performance.now() + REACTIONS[emotion];
    sprite.play(emotion);
    say(text);
  }

  // 걷는 도중에도 지금 보이는 자리에서 새 목적지로 이어서 걷습니다. 닿으면 stay 만큼 쉽니다.
  function walkTo(x, speed, stay, onArrive) {
    const target = clamp(x);
    window.clearTimeout(walkTimer);
    stopWalking();
    const arrive = () => {
      isWalking = false;
      sprite.setBase("idle");
      rest(stay);
      onArrive?.();
    };
    const distance = Math.abs(target - position);
    if (isStill() || distance < 2) {
      moveTo(target, 0);
      arrive();
      return;
    }
    // 멈춘 자리를 먼저 화면에 반영해야 그 자리에서부터 움직입니다.
    void button.offsetWidth;
    sprite.setFacing(target < position ? -1 : 1);
    sprite.setBase("walk");
    isWalking = true;
    moveTo(target, distance / speed);
    walkTimer = window.setTimeout(arrive, (distance / speed) * 1000);
  }

  button.addEventListener("click", () => {
    // 끌어다 놓은 직후의 click 은 인사로 치지 않습니다.
    if (hasDragged) {
      hasDragged = false;
      return;
    }
    onTap();
  });

  // 캐릭터를 끌면 들려 다니다가, 놓은 자리의 산책로로 내려옵니다.
  button.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    hasDragged = false;
    stopWalking();
    window.clearTimeout(walkTimer);
    window.clearTimeout(dropTimer);
    grab = { id: event.pointerId, x: event.clientX, y: event.clientY, from: position };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointermove", (event) => {
    if (grab?.id !== event.pointerId) return;
    const dx = event.clientX - grab.x;
    const dy = event.clientY - grab.y;
    if (!hasDragged && Math.hypot(dx, dy) < DRAG_SLOP) return;
    if (!hasDragged) {
      hasDragged = true;
      busyUntil = 0;
      say("");
      sprite.stop();
      sprite.setBase("held");
      button.classList.add("is-held");
      onLift();
    }
    // 배경 밖으로 나가지 않게 위로는 배경 높이까지만 듭니다.
    moveTo(clamp(grab.from + dx), 0, Math.min(0, Math.max(SPRITE_SIZE - stage.clientHeight - 24, dy)));
  });
  const letGo = (event) => {
    if (grab?.id !== event.pointerId) return;
    grab = null;
    // 혼자 거닐기는 onDrop·onTap 이 정한 만큼 쉰 뒤 이어집니다.
    rest(3200);
    if (!hasDragged) return;
    button.classList.remove("is-held");
    sprite.setBase("idle");
    const seconds = isStill() ? 0 : 0.22;
    moveTo(position, seconds);
    dropTimer = window.setTimeout(onDrop, seconds * 1000);
  };
  button.addEventListener("pointerup", letGo);
  button.addEventListener("pointercancel", letGo);

  return {
    button,
    sprite,
    getLimit,
    moveTo,
    walkTo,
    stopWalking,
    rest,
    say,
    react,
    /** 걷는 중이면 목적지, 서 있으면 지금 자리. */
    getPosition: () => position,
    isFree: () => !grab && performance.now() > busyUntil,
    /** 다른 캐릭터를 기다리는 동안 혼자 걸어가지 않게 한다. */
    holdFor(milliseconds) {
      stopWalking();
      busyUntil = performance.now() + milliseconds;
    },
    /** 하던 동작과 말을 멈춘다. */
    calm() {
      busyUntil = 0;
      sprite.stop();
      say("");
    },
    /** 화면이 바뀌거나 너비가 달라져도 서 있던 자리를 지킨다. */
    settle() {
      stopWalking();
      moveTo(clamp(position), 0);
    },
    async setFigure(ref) {
      const isDrawn = await sprite.setFigure(ref);
      canvas.hidden = !isDrawn;
      // 바탕 그림이 없는 옛 캐릭터는 원래 이미지를 그대로 보여 줍니다.
      fallback.hidden = isDrawn;
      if (!isDrawn && fallback.getAttribute("src") !== ref) fallback.src = ref;
    },
    remove() {
      [bubbleTimer, walkTimer, dropTimer].forEach((timer) => window.clearTimeout(timer));
      sprite.destroy();
      button.remove();
    },
  };
}
