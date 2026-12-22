// 화면 위쪽 산책로에 사는 대표 캐릭터입니다. 모든 화면이 한 마리를 함께 씁니다.
// 배경을 누르면 그 자리로 걷고, 끌면 들려 다니고, 초점을 둔 채 방향키로도 움직입니다.
//
// app.js 는 이 파일을 직접 부르지 않고 이벤트만 보냅니다.
//   questbook:companion { ref, name }     대표 캐릭터가 바뀜
//   questbook:emote { emotion, text }     상황에 맞는 반응
import { createGgumdoriSprite, REACTIONS } from "./ggumdori-sprite.js";
import { formatMessage, SUPPORTED_UI_LANGUAGES, getLanguageMeta } from "./i18n/index.js";

const SPRITE_SIZE = 128;
// 혼자 거닐 때와 사용자가 부를 때의 빠르기(초당 px)입니다.
const STROLL_SPEED = 34;
const WALK_SPEED = 120;
// 방향키 한 번에 걷는 거리입니다.
const KEY_STEP = 36;
// 이만큼 움직이면 누르기가 아니라 끌기로 봅니다.
const DRAG_SLOP = 8;
// 사용자가 옮겨 둔 자리에 이만큼 머문 뒤 다시 혼자 거닙니다.
const STAY_AFTER_MOVE = 20000;
const SLEEP_AFTER = 45000;

// 누를 때마다 차례로 보여 줄 반응과 말입니다.
const TAPS = [
  ["happy", "반가워요!"],
  ["love", "같이 다녀서 좋아요"],
  ["surprised", "앗, 깜짝이야!"],
  ["excited", "오늘은 어디로 갈까요?"],
  ["sad", "간지러워요…"],
];

// 화면을 처음 열 때 한 번씩만 건네는 말입니다.
const GREETINGS = {
  home: ["happy", "바닥을 누르면 그리로 갈게요!"],
  adventure: ["excited", "모험을 이어가요!"],
  quests: ["surprised", "새 퀘스트가 있을까요?"],
  collection: ["love", "친구들을 모아 봐요"],
  me: ["happy", "여기까지 잘 왔어요"],
};

function startCompanion(stage) {
  const button = stage.querySelector(".companion");
  const canvas = stage.querySelector(".companion__sprite");
  const fallback = stage.querySelector(".companion__image");
  const bubble = stage.querySelector(".companion__bubble");
  const body = document.body;
  const systemMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const sprite = createGgumdoriSprite(canvas);
  const greeted = new Set();

  let position = 0;
  let tapCount = 0;
  let bubbleTimer = 0;
  let walkTimer = 0;
  let busyUntil = 0;
  let lastTouch = performance.now();
  let isWalking = false;
  // 누르고 있는 손가락의 시작 자리입니다. 끌기 시작하면 isDragging 이 켜집니다.
  let grab = null;
  let hasDragged = false;

  const isStill = () => systemMotion.matches || body.dataset.reducedMotion === "true";
  // 앱이 문서에 적어 둔 언어로 말합니다.
  const phrase = (korean, values = {}) => formatMessage(korean, values, SUPPORTED_UI_LANGUAGES
    .find((language) => getLanguageMeta(language).html === document.documentElement.lang) || "kor");
  const getLimit = () => Math.max(0, stage.clientWidth - SPRITE_SIZE);
  const clamp = (x) => Math.min(getLimit(), Math.max(0, x));

  function say(text) {
    window.clearTimeout(bubbleTimer);
    bubble.textContent = text;
    bubble.hidden = !text;
    if (text) {
      // 가장자리에 서 있어도 말풍선이 화면 밖으로 나가지 않게 안쪽으로 밉니다.
      const half = bubble.offsetWidth / 2;
      const center = position + SPRITE_SIZE / 2;
      const inside = Math.min(Math.max(center, half), stage.clientWidth - half);
      bubble.style.setProperty("--shift", `${Math.round(inside - center)}px`);
      bubbleTimer = window.setTimeout(() => { bubble.hidden = true; }, 2600);
    }
  }

  function react(emotion, text) {
    if (!REACTIONS[emotion]) return;
    stopWalking();
    busyUntil = performance.now() + REACTIONS[emotion];
    sprite.play(emotion);
    say(text || "");
  }

  function moveTo(x, seconds, y = 0) {
    position = x;
    button.style.transitionDuration = `${seconds}s`;
    button.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }

  // 걷는 도중에도 지금 보이는 자리에서 새 목적지로 이어서 걷습니다.
  function walkTo(x, speed, onArrive) {
    const target = clamp(x);
    window.clearTimeout(walkTimer);
    stopWalking();
    if (isStill()) {
      moveTo(target, 0);
      onArrive?.();
      return;
    }
    const distance = Math.abs(target - position);
    if (distance < 2) {
      onArrive?.();
      return;
    }
    // 멈춘 자리를 먼저 화면에 반영해야 그 자리에서부터 움직입니다.
    void button.offsetWidth;
    sprite.setFacing(target < position ? -1 : 1);
    sprite.setBase("walk");
    isWalking = true;
    const seconds = distance / speed;
    moveTo(target, seconds);
    walkTimer = window.setTimeout(() => {
      isWalking = false;
      sprite.setBase("idle");
      onArrive?.();
    }, seconds * 1000);
  }

  const rest = (wait) => {
    window.clearTimeout(walkTimer);
    walkTimer = window.setTimeout(wander, wait);
  };

  // 사용자가 부른 자리로 걷고, 한동안 그 자리에 머뭅니다.
  function comeTo(x) {
    lastTouch = performance.now();
    busyUntil = 0;
    say("");
    walkTo(x, WALK_SPEED, () => rest(STAY_AFTER_MOVE));
  }

  // 걷다가 눌리면 지금 보이는 자리에 멈춥니다. (button.style.translate 는 이미 목적지를 가리킵니다)
  function stopWalking() {
    if (!isWalking) return;
    isWalking = false;
    const box = button.getBoundingClientRect();
    if (box.width) moveTo(box.left - stage.getBoundingClientRect().left, 0);
    sprite.setBase("idle");
  }

  function wander() {
    const now = performance.now();
    if (!document.hidden && !isStill() && now > busyUntil && !grab) {
      if (now - lastTouch > SLEEP_AFTER) {
        sprite.setBase("sleepy");
        rest(2000);
        return;
      }
      if (getLimit() > 40) {
        walkTo(Math.random() * getLimit(), STROLL_SPEED, () => rest(2600 + Math.random() * 3600));
        return;
      }
      sprite.setBase("idle");
    }
    rest(2600 + Math.random() * 3600);
  }

  function onViewChange() {
    // 화면이 바뀌어도 서 있던 자리를 지킵니다.
    stopWalking();
    sprite.setBase("idle");
    moveTo(clamp(position), 0);
    rest(3200);

    const view = body.dataset.activeView;
    if (document.querySelector("#app-views")?.hidden === false && GREETINGS[view] && !greeted.has(view)) {
      greeted.add(view);
      const [emotion, korean] = GREETINGS[view];
      react(emotion, phrase(korean));
    }
  }

  button.addEventListener("click", () => {
    // 끌어다 놓은 직후의 click 은 인사로 치지 않습니다.
    if (hasDragged) {
      hasDragged = false;
      return;
    }
    const [emotion, korean] = TAPS[tapCount % TAPS.length];
    tapCount += 1;
    react(emotion, phrase(korean));
    navigator.vibrate?.(12);
  });

  // 캐릭터를 끌면 들려 다니다가, 놓은 자리의 산책로로 내려옵니다.
  button.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    hasDragged = false;
    stopWalking();
    window.clearTimeout(walkTimer);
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
    }
    // 배경 밖으로 나가지 않게 위로는 배경 높이까지만 듭니다.
    moveTo(clamp(grab.from + dx), 0, Math.min(0, Math.max(SPRITE_SIZE - stage.clientHeight - 24, dy)));
  });
  const letGo = (event) => {
    if (grab?.id !== event.pointerId) return;
    grab = null;
    if (hasDragged) {
      button.classList.remove("is-held");
      sprite.setBase("idle");
      moveTo(position, isStill() ? 0 : 0.22);
      window.setTimeout(() => react("happy", phrase("여기가 좋아요!")), isStill() ? 0 : 220);
    }
    rest(STAY_AFTER_MOVE);
  };
  button.addEventListener("pointerup", letGo);
  button.addEventListener("pointercancel", letGo);

  // 배경의 빈 곳을 누르면 그 자리로 걸어갑니다. 버튼과 카드를 누른 것은 건드리지 않습니다.
  document.querySelector("#main-content")?.addEventListener("click", (event) => {
    const box = stage.getBoundingClientRect();
    if (event.clientY > box.bottom + 8 || event.target.closest("button, a, input, select, textarea, label, .px-panel, .profile-panel")) return;
    comeTo(event.clientX - box.left - SPRITE_SIZE / 2);
  });

  button.addEventListener("keydown", (event) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    stopWalking();
    comeTo(position + direction * KEY_STEP);
  });

  window.addEventListener("resize", () => {
    stopWalking();
    moveTo(clamp(position), 0);
  });

  // 손가락이나 커서가 있는 쪽을 바라봅니다.
  window.addEventListener("pointermove", (event) => sprite.lookAt(event.clientX, event.clientY), { passive: true });
  window.addEventListener("pointerdown", (event) => {
    lastTouch = performance.now();
    sprite.lookAt(event.clientX, event.clientY);
  }, { passive: true });

  document.addEventListener("questbook:companion", async (event) => {
    const { ref, name } = event.detail;
    const isDrawn = await sprite.setFigure(ref);
    canvas.hidden = !isDrawn;
    // 바탕 그림이 없는 옛 캐릭터는 원래 이미지를 그대로 보여 줍니다.
    fallback.hidden = isDrawn;
    if (!isDrawn && fallback.getAttribute("src") !== ref) fallback.src = ref;
    button.setAttribute("aria-label", phrase("{name}에게 인사하기", { name: phrase(name) }));
  });
  document.addEventListener("questbook:emote", (event) => react(event.detail.emotion, event.detail.text));

  const applyMotion = () => sprite.setStill(isStill());
  new MutationObserver((records) => {
    if (records.some((record) => record.attributeName === "data-active-view")) onViewChange();
    else applyMotion();
  }).observe(body, { attributes: true, attributeFilter: ["data-active-view", "data-reduced-motion"] });
  const views = document.querySelector("#app-views");
  if (views) new MutationObserver(onViewChange).observe(views, { attributes: true, attributeFilter: ["hidden"] });
  systemMotion.addEventListener("change", applyMotion);

  void sprite.setFigure("/assets/ggumdori/default-1.gif");
  applyMotion();
  moveTo(getLimit() / 2, 0);
  onViewChange();
}

const stage = document.querySelector("#companion-stage");
if (stage) {
  startCompanion(stage);
}
