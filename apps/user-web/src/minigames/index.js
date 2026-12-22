// 미니 게임의 입구 카드와 공통 틀(시작·점수·일시정지·결과)입니다.
//
// app.js 는 이 파일을 직접 부르지 않고 문서 이벤트로만 이어집니다.
//   받는 이벤트  questbook:companion { ref }        대표 캐릭터가 바뀜
//                questbook:open-game { game }       게임 열기 (mole·tashu)
//                questbook:close-game               뒤로가기로 닫기
//   보내는 이벤트 questbook:show-quests { category } 관련 퀘스트 보기
//
// 새 게임은 GAMES 에 한 줄을 더하고, update·draw·press·getHud·isOver·getResult 를 갖춘 객체를 만들면 됩니다.
import { formatMessage, getLanguageMeta, SUPPORTED_UI_LANGUAGES } from "../i18n/index.js";
import { getSprite, loadFriend, loadRider, makeCanvas } from "./art.js";
import { createMoleGame } from "./mole.js";
import { createSound } from "./sound.js";
import { createTashuGame } from "./tashu.js";

const BEST_KEY = "questbook:user-web:minigame-best";
const DEFAULT_FIGURE = "/assets/ggumdori/default-1.gif";

const GAMES = {
  mole: {
    title: "두더지 잡기", subtitle: "한밭수목원 두더지 소동", create: createMoleGame,
    guide: [
      ["mole", "구멍에서 나온 두더지를 톡 누르세요."],
      ["helmet", "안전모를 쓴 두더지는 두 번, 금빛 두더지는 재빨리!"],
      ["friend", "우리 친구를 누르면 점수가 깎여요."],
    ],
    category: "nature", questLabel: "자연 퀘스트 보기",
  },
  tashu: {
    title: "타슈 라이딩", subtitle: "갑천 자전거길 달리기", create: createTashuGame,
    guide: [
      ["cone", "화면 왼쪽·오른쪽을 누르거나 밀어서 길을 바꾸세요."],
      ["bread", "튀김소보로를 모으면 점수가 올라요."],
      ["heart", "장애물에 세 번 부딪히면 끝나요."],
    ],
    category: "tashu", questLabel: "타슈 퀘스트 보기",
  },
};

let figure = DEFAULT_FIGURE;
let session = null;

const t = (template, values) => formatMessage(template, values || {}, SUPPORTED_UI_LANGUAGES
  .find((language) => getLanguageMeta(language).html === document.documentElement.lang) || "kor");

function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(className, text, onClick) {
  const node = element("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

function iconButton(icon, label, onClick) {
  const node = button("minigame__icon-button", "", onClick);
  // 아이콘 글꼴에 없는 일시정지 표시는 막대 두 개로 그립니다.
  const glyph = icon === "pause" ? element("span", "minigame__bars") : element("span", "px-icon px-icon--sm", icon);
  glyph.setAttribute("aria-hidden", "true");
  node.append(glyph);
  node.setAttribute("aria-label", label);
  return node;
}

// 그림은 한 장을 함께 쓰므로 화면에 붙일 때는 복사합니다.
function picture(source, className) {
  const copy = makeCanvas(source.width, source.height);
  copy.getContext("2d").drawImage(source, 0, 0);
  copy.className = className;
  copy.setAttribute("aria-hidden", "true");
  return copy;
}

function readBest() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(BEST_KEY) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch (error) {
    return {};
  }
}

/** 최고 기록이면 저장하고 true 를 돌려준다. */
function saveBest(game, score) {
  const best = readBest();
  if (score <= (Number(best[game]) || 0)) return false;
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify({ ...best, [game]: score }));
  } catch (error) {
    // 저장이 막힌 브라우저에서도 이번 판의 결과는 보여 줍니다.
  }
  return true;
}

const formatBest = (game) => {
  const best = Number(readBest()[game]) || 0;
  return best ? t("최고 {score}점", { score: best.toLocaleString() }) : t("아직 기록이 없어요");
};

/* ── 모험 중 화면의 입구 카드 ── */

async function renderEntry() {
  const entry = document.querySelector("#minigame-entry");
  if (!entry) return;
  const title = element("h3", "section-title", t("쉬어 가는 미니 게임"));
  const row = element("div", "minigame-cards");
  Object.entries(GAMES).forEach(([game, info]) => {
    const card = button("px-card minigame-card", "", () => openGame(game));
    card.dataset.game = game;
    const view = element("span", "minigame-card__view");
    if (game === "mole") {
      view.append(picture(getSprite("holeBack"), "minigame-card__hole"), picture(getSprite("mole"), "minigame-card__mole"),
        picture(getSprite("holeFront"), "minigame-card__hole"));
    } else {
      loadRider(figure).then((frames) => view.append(picture(frames[0], "minigame-card__rider"))).catch(() => {});
    }
    card.append(view, element("strong", "minigame-card__title", t(info.title)), element("span", "minigame-card__best", formatBest(game)));
    row.append(card);
  });
  entry.replaceChildren(title, row);
}

/* ── 게임 화면 ── */

function openGame(game) {
  if (!GAMES[game] || session) return;
  session = startSession(game, GAMES[game], document.activeElement);
}

function startSession(game, info, opener) {
  const body = document.body;
  const layer = document.querySelector("#minigame-layer");
  const shell = document.querySelector(".app-shell");
  const isStill = body.dataset.reducedMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sound = createSound();

  // 시작 안내(ready) → 준비(count) → 놀이(play) ⇄ 멈춤(pause) → 결과(over)
  let phase = "ready";
  let play = null;
  let request = 0;
  let last = 0;
  let timer = 0;
  let toastTimer = 0;
  let hudText = "";
  let combo = 0;

  const root = element("section", "minigame");
  root.dataset.game = game;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", t(info.title));

  const canvas = element("canvas", "minigame__canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", t("게임 화면"));
  const context = canvas.getContext("2d");

  const hud = element("header", "minigame__hud");
  const gauge = element("div", "minigame__gauge");
  const score = element("strong", "minigame__score", "0");
  const pauseButton = iconButton("pause", t("게임 멈추기"), pause);
  hud.append(iconButton("close", t("게임 닫기"), close), gauge, score, pauseButton);
  const toast = element("p", "minigame__toast");
  toast.setAttribute("role", "status");
  toast.hidden = true;
  const panel = element("div", "minigame__panel px-panel");
  root.append(canvas, hud, toast, panel);

  function resize() {
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (!width || !height) return;
    canvas.width = width;
    canvas.height = height;
    context.imageSmoothingEnabled = false;
    play?.resize({ width, height, top: hud.offsetHeight });
    play?.draw(context);
  }

  function say(text, life = 1100) {
    window.clearTimeout(toastTimer);
    toast.textContent = text;
    toast.hidden = !text;
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, life);
  }

  function renderHud() {
    const state = play.getHud();
    const key = JSON.stringify([state.score, state.seconds, state.hearts]);
    if (state.time !== undefined) gauge.style.setProperty("--time", `${Math.round(state.time * 1000) / 10}%`);
    if (key === hudText) return;
    hudText = key;
    score.textContent = state.score.toLocaleString();
    score.setAttribute("aria-label", `${t("점수")} ${state.score}`);
    if (state.hearts !== undefined) {
      gauge.classList.add("minigame__gauge--hearts");
      gauge.setAttribute("role", "img");
      gauge.setAttribute("aria-label", `${t("남은 하트")} ${state.hearts}`);
      gauge.replaceChildren(...[0, 1, 2].map((i) => picture(getSprite(i < state.hearts ? "heart" : "heartEmpty"), "minigame__heart")));
    } else {
      gauge.classList.toggle("is-hurry", state.seconds <= 10);
      gauge.setAttribute("role", "img");
      gauge.setAttribute("aria-label", `${t("남은 시간")} ${state.seconds}`);
      gauge.replaceChildren(element("span", "minigame__time", String(state.seconds)));
    }
    if (state.combo > combo && state.combo % 5 === 0) say(t("{count}연속!", { count: state.combo }), 800);
    combo = state.combo;
  }

  function onEvent(name, text) {
    sound.play(name);
    if (text) say(typeof text === "string" ? t(text) : t(text.template, { place: t(text.place) }), 1500);
  }

  function showPanel(...children) {
    panel.replaceChildren(...children);
    panel.hidden = false;
    panel.querySelector(".primary-action")?.focus({ preventScroll: true });
  }

  function showReady() {
    const list = element("ul", "minigame__guide");
    info.guide.forEach(([sprite, text]) => {
      const row = element("li");
      const box = element("span", "minigame__guide-icon");
      if (sprite === "friend") loadFriend(figure).then(({ calm }) => box.append(picture(calm, ""))).catch(() => {});
      else box.append(picture(getSprite(sprite), ""));
      row.append(box, element("span", "", t(text)));
      list.append(row);
    });
    showPanel(element("p", "page-kicker", t(info.subtitle)), element("h2", "page-title", t(info.title)), list,
      element("p", "minigame__best", formatBest(game)), button("primary-action", t("게임 시작"), begin));
  }

  async function load() {
    play = null;
    const next = await info.create({ figure, time: body.dataset.time || "day", isStill, onEvent });
    if (phase === "closed") return;
    play = next;
    hudText = "";
    combo = 0;
    resize();
    renderHud();
  }

  function begin() {
    if (!play) return;
    panel.hidden = true;
    phase = "count";
    let left = 3;
    const step = () => {
      if (left === 0) {
        sound.play("go");
        toast.hidden = true;
        phase = "play";
        last = performance.now();
        request = window.requestAnimationFrame(tick);
        return;
      }
      sound.play("count");
      say(String(left), 700);
      left -= 1;
      timer = window.setTimeout(step, 600);
    };
    step();
    canvas.focus?.();
  }

  async function restart() {
    panel.hidden = true;
    await load();
    begin();
  }

  function tick(now) {
    if (phase !== "play") return;
    // 화면이 잠깐 끊겨도 멀리 건너뛰지 않게 하고, 첫 장면의 시각이 시작보다 이른 경우도 막습니다.
    play.update(Math.max(0, Math.min(50, now - last)));
    last = now;
    play.draw(context);
    renderHud();
    if (play.isOver()) {
      phase = "over";
      sound.play("end");
      timer = window.setTimeout(showResult, 700);
      return;
    }
    request = window.requestAnimationFrame(tick);
  }

  function pause() {
    if (phase !== "play" && phase !== "count") return;
    window.clearTimeout(timer);
    window.cancelAnimationFrame(request);
    phase = "pause";
    toast.hidden = true;
    showPanel(element("h2", "page-title", t("잠깐 멈췄어요")), button("primary-action", t("계속하기"), begin),
      button("secondary-action", t("그만하기"), close));
  }

  function showResult() {
    const result = play.getResult();
    const isRecord = saveBest(game, result.score);
    toast.hidden = true;
    showPanel(
      element("p", "page-kicker", t(isRecord ? "새 최고 기록!" : "게임 끝!")),
      element("h2", "page-title minigame__result", t("{score}점", { score: result.score.toLocaleString() })),
      element("p", "px-body", t(result.line, result.values)),
      element("p", "minigame__best", formatBest(game)),
      button("primary-action", t("한 번 더"), restart),
      element("p", "minigame__invite", t("진짜 대전에서도 만나 볼까요?")),
      button("secondary-action", t(info.questLabel), () => {
        close();
        document.dispatchEvent(new CustomEvent("questbook:show-quests", { detail: { category: info.category } }));
      }),
    );
  }

  function onKey(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (phase === "play" || phase === "count") pause();
      else close();
    } else if (phase === "play" && play.key(event.key)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  // 밀면 그 방향으로, 그냥 누르면 누른 자리로 조작합니다. 두더지는 누르는 순간 반응합니다.
  let touch = null;
  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (phase !== "play") return;
    const box = canvas.getBoundingClientRect();
    const point = [event.clientX - box.left, event.clientY - box.top];
    if (!play.swipe) {
      play.press(...point);
      return;
    }
    touch = { id: event.pointerId, x: event.clientX, point, used: false };
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (touch?.id !== event.pointerId || phase !== "play") return;
    const moved = event.clientX - touch.x;
    if (Math.abs(moved) > 28) {
      play.swipe(Math.sign(moved));
      // 손을 떼지 않고 계속 밀면 한 줄씩 더 옮깁니다.
      Object.assign(touch, { x: event.clientX, used: true });
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (touch?.id !== event.pointerId) return;
    if (!touch.used && phase === "play") play.press(...touch.point);
    touch = null;
  });
  canvas.addEventListener("pointercancel", () => { touch = null; });
  // 앱의 가장자리 밀기(메뉴 열기)가 게임 중에 반응하지 않게 합니다.
  ["touchstart", "touchend"].forEach((type) => root.addEventListener(type, (event) => event.stopPropagation(), { passive: true }));

  const onHidden = () => { if (document.hidden) pause(); };
  const observer = new ResizeObserver(resize);

  function close() {
    if (phase === "closed") return;
    phase = "closed";
    window.clearTimeout(timer);
    window.clearTimeout(toastTimer);
    window.cancelAnimationFrame(request);
    observer.disconnect();
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("visibilitychange", onHidden);
    sound.close();
    layer.hidden = true;
    layer.replaceChildren();
    shell.inert = false;
    delete body.dataset.minigameOpen;
    session = null;
    void renderEntry();
    const back = opener?.dataset?.game ? document.querySelector(`.minigame-card[data-game="${opener.dataset.game}"]`) : opener;
    back?.focus?.({ preventScroll: true });
  }

  layer.replaceChildren(root);
  layer.hidden = false;
  shell.inert = true;
  body.dataset.minigameOpen = "true";
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("visibilitychange", onHidden);
  observer.observe(root);
  showReady();
  load().catch(() => {
    if (phase === "closed") return;
    showPanel(element("p", "px-body", t("게임을 불러오지 못했어요. 다시 시도해 주세요.")), button("primary-action", t("그만하기"), close));
  });
  return { close };
}

document.addEventListener("questbook:companion", (event) => {
  const next = event.detail?.ref || DEFAULT_FIGURE;
  if (next === figure) return;
  figure = next;
  void renderEntry();
});
document.addEventListener("questbook:open-game", (event) => openGame(event.detail?.game));
document.addEventListener("questbook:close-game", () => session?.close());
// 화면 언어를 바꾸면 숫자가 끼워진 문장까지 다시 씁니다.
new MutationObserver(() => void renderEntry()).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
void renderEntry();
