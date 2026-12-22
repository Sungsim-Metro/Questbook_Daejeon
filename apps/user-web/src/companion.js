// 화면 위쪽 산책로에 사는 대표 꿈돌이입니다. 다섯 화면이 한 마리를 함께 씁니다.
//
// app.js 는 이 파일을 직접 부르지 않고 이벤트만 보냅니다.
//   questbook:companion { ref, name }     대표 꿈돌이가 바뀜
//   questbook:emote { emotion, text }     상황에 맞는 반응
import { createGgumdoriSprite, REACTIONS } from "./ggumdori-sprite.js";
import { formatMessage, SUPPORTED_UI_LANGUAGES, getLanguageMeta } from "./i18n/index.js";

const SPRITE_SIZE = 128;
const WALK_SPEED = 34;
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
  home: ["happy", "저를 눌러 보세요!"],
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

  const isStill = () => systemMotion.matches || body.dataset.reducedMotion === "true";
  // 앱이 문서에 적어 둔 언어로 말합니다.
  const phrase = (korean, values = {}) => formatMessage(korean, values, SUPPORTED_UI_LANGUAGES
    .find((language) => getLanguageMeta(language).html === document.documentElement.lang) || "kor");
  const isHome = () => body.dataset.activeView === "home" && document.querySelector("#app-views")?.hidden === false;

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

  function moveTo(x, seconds) {
    position = x;
    button.style.transitionDuration = `${seconds}s`;
    button.style.translate = `${Math.round(x)}px 0`;
  }

  // 걷다가 눌리면 지금 보이는 자리에 멈춥니다.
  function stopWalking() {
    if (!isWalking) return;
    isWalking = false;
    const box = button.getBoundingClientRect();
    if (box.width) moveTo(box.left - stage.getBoundingClientRect().left, 0);
    sprite.setBase("idle");
  }

  function wander() {
    window.clearTimeout(walkTimer);
    const now = performance.now();
    let wait = 2600 + Math.random() * 3600;
    if (!document.hidden && !isStill() && now > busyUntil) {
      if (now - lastTouch > SLEEP_AFTER) {
        sprite.setBase("sleepy");
        walkTimer = window.setTimeout(wander, 2000);
        return;
      }
      const limit = stage.clientWidth - SPRITE_SIZE;
      if (!isHome() && limit > 40) {
        const target = Math.random() * limit;
        const seconds = Math.abs(target - position) / WALK_SPEED;
        moveTo(target, seconds);
        sprite.setBase("walk");
        isWalking = true;
        wait = seconds * 1000;
        walkTimer = window.setTimeout(() => {
          isWalking = false;
          sprite.setBase("idle");
          walkTimer = window.setTimeout(wander, 2600 + Math.random() * 3600);
        }, wait);
        return;
      }
      sprite.setBase("idle");
    }
    walkTimer = window.setTimeout(wander, wait);
  }

  function onViewChange() {
    // 홈에서는 프로필 카드 왼쪽에 서고, 다른 화면에서는 산책로를 걷습니다.
    const home = isHome();
    stage.dataset.place = home ? "home" : "path";
    const limit = Math.max(0, stage.clientWidth - SPRITE_SIZE);
    isWalking = false;
    sprite.setBase("idle");
    moveTo(home ? -24 : Math.min(limit, Math.max(0, limit / 2)), isStill() ? 0 : 0.6);
    window.clearTimeout(walkTimer);
    walkTimer = window.setTimeout(wander, 3200);

    const view = body.dataset.activeView;
    if (document.querySelector("#app-views")?.hidden === false && GREETINGS[view] && !greeted.has(view)) {
      greeted.add(view);
      const [emotion, korean] = GREETINGS[view];
      react(emotion, phrase(korean));
    }
  }

  button.addEventListener("click", () => {
    const [emotion, korean] = TAPS[tapCount % TAPS.length];
    tapCount += 1;
    react(emotion, phrase(korean));
    navigator.vibrate?.(12);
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
    // 바탕 그림이 없는 옛 꿈돌이는 원래 이미지를 그대로 보여 줍니다.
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
  onViewChange();
}

const stage = document.querySelector("#companion-stage");
if (stage) {
  startCompanion(stage);
}
