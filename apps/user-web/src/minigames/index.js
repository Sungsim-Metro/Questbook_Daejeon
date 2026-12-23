// 미니 게임의 입구 카드와 공통 틀(시작·점수·일시정지·결과)입니다.
//
// app.js 는 이 파일을 직접 부르지 않고 문서 이벤트로만 이어집니다.
//   받는 이벤트  questbook:companion { ref }        대표 캐릭터가 바뀜
//                questbook:open-game { game }       게임 열기 (GAMES 의 이름)
//                questbook:close-game               뒤로가기로 닫기
//   보내는 이벤트 questbook:show-quests { category } 관련 퀘스트 보기
//
// 새 게임은 GAMES 에 한 줄을 더하고, 아래를 갖춘 객체를 만들면 됩니다. 만드는 함수는 { figure, time, isStill, level, players, language, t, onEvent } 를 받습니다.
//   필수  update(ms) · resize({ width, height, top }) · draw(context) · getHud() · isOver() · getResult() · key(key)
//   조작  press(x, y), press + swipe(-1|1), pointer("down|move|up|cancel", x, y) 가운데 하나
//   선택  buttons 목록과 act(이름): 화면 아래에 조작 버튼을 놓습니다. view(화면 요소): 글이 많은 게임이 캔버스 위에 겹칩니다.
//   여럿이 함께 하는 게임은 GAMES 에 players(고를 수 있는 사람 수)를 적습니다. press 는 손가락마다 따로 불립니다.
import { formatMessage, getLanguageMeta, SUPPORTED_UI_LANGUAGES } from "../i18n/index.js";
import { getSprite, loadFriend, makeCanvas } from "./art.js";
import { createBakeryGame } from "./bakery.js";
import { createBlocksGame } from "./blocks.js";
import { paintCard } from "./cards.js";
import { createFlightGame } from "./flight.js";
import { createJumpGame } from "./jump.js";
import { createMemoryGame } from "./memory.js";
import { createMergeGame } from "./merge.js";
import { createNongakGame } from "./nongak.js";
import { createQuizGame } from "./quiz.js";
import { createShellGame } from "./shell.js";
import { createSound } from "./sound.js";
import { createSpaGame } from "./spa.js";
import { createTashuGame } from "./tashu.js";

const BEST_KEY = "questbook:user-web:minigame-best";
const LEVEL_KEY = "questbook:user-web:minigame-level";
const PLAYERS_KEY = "questbook:user-web:minigame-players";
const LEVELS = ["하", "중", "상"];
const DEFAULT_FIGURE = "/assets/ggumdori/default-1.gif";

// line 은 목록의 한 줄 이야기, story 는 시작 화면의 이야기(지어낸 것), fact 는 결과 화면에 나오는 실제 대전 이야기입니다.
const GAMES = {
  quiz: {
    title: "대전 척척박사 퀴즈", line: "역사부터 전설까지, 대전을 얼마나 알까요?", create: createQuizGame, category: "culture",
    story: "꿈돌이가 척척박사 모자를 걸고 퀴즈를 열었어요. 역사, 문화, 시사, 꿈돌이, 엑스포, 과학, 유래, 전통, 관광지, 전설 열 가지 주제를 여행해 보세요.",
    guide: [
      ["dome", "주제마다 한 문제씩, 모두 열 문제가 나와요."],
      ["tower", "빨리 맞히고 이어서 맞히면 점수가 커져요."],
      ["heart", "세 번 틀리면 끝나요. 답을 고르면 풀이가 나와요."],
    ],
    fact: "문제는 백과사전과 대전시 누리집, 신문 기사에서 확인했어요. 풀이 아래에서 출처를 볼 수 있어요.",
  },
  jump: {
    title: "단체 줄넘기", line: "폰 하나로 때를 맞춰 함께 뛰어요", create: createJumpGame, category: "festival", players: [1, 2, 3, 4],
    story: "엑스포다리 앞 광장에서 꿈씨패밀리 줄넘기 잔치가 열렸어요. 폰을 가운데 두고 둘러앉아, 하나 둘 셋에 다 같이 뛰어 보세요!",
    guide: [
      ["friend", "저마다 자기 색 발판을 맡아 누르면 뛰어요."],
      ["iconDrop", "줄이 발밑에 오기 바로 전에 누르세요."],
      ["heart", "한 명이라도 세 번 걸리면 끝나요. 딱 맞춰 뛰면 5점 더!"],
    ],
    fact: "1993년 대전엑스포는 93일 동안 열렸고, 1,400만 명이 넘게 다녀갔어요.",
  },
  nongak: {
    title: "웃다리농악 합주", line: "악기를 나눠 맡아 함께 장단을 맞춰요", create: createNongakGame, category: "heritage", players: [1, 2, 3, 4],
    story: "고택 마당에 잔치가 벌어졌어요. 장구, 북, 꽹과리, 징을 나눠 맡고 내려오는 장단에 맞춰 신나게 두드려 주세요.",
    guide: [
      ["janggu", "악기가 줄에 닿는 순간 아래 발판을 누르세요."],
      ["friend", "노란 줄로 이어진 장단은 다 함께 쳐요."],
      ["heart", "놓치면 위쪽의 흥 막대가 줄어요. 비면 끝나요."],
    ],
    fact: "웃다리농악은 충청과 경기 지역의 농악이에요. 1989년 대전시 무형유산이 되었고, 칠채가락과 무동놀이로 이름났어요.",
  },
  tashu: {
    title: "타슈 타고 대전역까지", line: "꿈돌이가 흘린 빵을 주워 대전을 가로질러요", create: createTashuGame, category: "tashu",
    story: "꿈돌이가 구멍 난 빵 봉투를 메고 대전역으로 떠났어요! 서쪽 끝 수통골에서 타슈를 타고, 길에 떨어진 빵을 주워 대전역까지 가져다주세요.",
    guide: [
      ["cone", "화면 왼쪽·오른쪽을 누르거나 밀어서 길을 바꾸세요."],
      ["bread", "빵을 주우며 관문마다 서 있는 대전 명소를 지나요."],
      ["heart", "장애물에 세 번 부딪히면 여정이 끝나요."],
    ],
    fact: "타슈는 2009년에 시작한 대전의 공영자전거예요. 2026년에는 한 해 이용이 800만 건을 넘었어요.",
  },
  spa: {
    title: "유성온천 인증샷", line: "족욕탕에서 쏙 나온 친구를 찰칵 찍어요", create: createSpaGame, category: "spa",
    story: "꿈씨패밀리가 유성온천 족욕탕에서 숨바꼭질을 해요. 얼굴을 내민 순간을 놓치지 말고 여행 앨범을 채워 주세요.",
    guide: [
      ["friend", "족욕탕에서 나온 친구를 톡 눌러 찍으세요."],
      ["towel", "수건을 쓴 친구는 두 번, 오리는 재빨리!"],
      ["asleep", "잠든 친구를 깨우면 점수가 깎여요."],
    ],
    fact: "유성온천은 조선을 세운 이성계가 찾았다는 이야기가 전해 와요. 지금은 야외 족욕체험장에서 무료로 발을 담글 수 있어요.",
  },
  shell: {
    title: "칼국수 그릇 야바위", line: "호두과자를 숨긴 칼국수 그릇을 찾아요", create: createShellGame, category: "market",
    story: "중앙시장 칼국수집에서 손님이 줄을 서자 주인이 내기를 걸었어요. 호두과자가 든 그릇을 열 번 찾아내면 오늘 칼국수는 공짜!",
    guide: [
      ["walnut", "호두과자가 어느 그릇에 들어가는지 보세요."],
      ["bowl", "그릇이 멈추면 호두과자가 든 그릇을 누르세요."],
      ["heart", "세 번 틀리면 끝나요. 이어서 맞히면 점수가 커져요."],
    ],
    fact: "전쟁이 끝난 뒤 구호 밀가루가 대전역 일대로 모이면서 칼국수가 널리 퍼졌어요. 2023년 대전의 칼국수 전문점은 727곳이었어요.",
  },
  memory: {
    title: "대전 명소 기억 카드", line: "뒤섞인 여행 사진의 짝을 맞춰요", create: createMemoryGame, category: "culture",
    story: "바람이 불어 대전 여행 사진이 모두 뒤집혔어요. 같은 명소 사진 두 장씩 짝을 맞춰 앨범을 되살려 주세요.",
    guide: [
      ["tower", "처음 2초 동안 사진의 자리를 외우세요."],
      ["bridge", "카드 두 장을 뒤집어 같은 명소를 찾으세요."],
      ["dome", "빨리 끝낼수록 남은 시간만큼 점수를 더 받아요."],
    ],
    fact: "한빛탑은 1993년 대전엑스포를 기념해 세운 높이 93m의 탑이에요. 엑스포과학공원에서 만날 수 있어요.",
  },
  blocks: {
    title: "대전역 화물칸 채우기", line: "열차가 떠나기 전에 짐을 빈틈없이 실어요", create: createBlocksGame, category: "heritage",
    story: "전국으로 갈 짐이 대전역에 쏟아져 내려요. 빈틈없이 한 줄을 채우면 그 줄의 짐이 열차에 실려 떠나요.",
    guide: [
      ["iconSlide", "옆으로 밀어 짐을 옮기고, 톡 눌러 돌리세요."],
      ["iconDrop", "아래로 빠르게 밀면 바로 내려놓아요."],
      ["station", "한 번에 여러 줄을 채우면 점수가 커져요."],
    ],
    fact: "대전은 1905년 경부선, 1914년 호남선이 놓이면서 두 철길이 만나는 도시로 자랐어요.",
  },
  merge: {
    title: "꿈씨패밀리 합치기", line: "같은 친구끼리 만나면 쑥 자라요", create: createMergeGame, category: "science",
    story: "과학관의 신기한 비눗방울 상자에 꿈씨패밀리가 들어갔어요. 같은 친구끼리 닿으면 더 큰 친구가 태어나요!",
    guide: [
      ["friend", "손가락을 옆으로 움직여 자리를 고르고 놓으세요."],
      ["heart", "같은 친구 둘이 닿으면 더 큰 친구가 돼요."],
      ["cone", "친구들이 점선 위까지 쌓이면 끝나요."],
    ],
    fact: "꿈돌이는 1993년 대전엑스포의 마스코트예요. 지금은 꿈순이와 아이들까지 꿈씨패밀리가 되어 대전을 알리고 있어요.",
  },
  bakery: {
    title: "밀가루 두 포대", line: "찐빵에서 딸기시루까지 빵을 키워요", create: createBakeryGame, category: "bread",
    story: "대전역 앞 작은 찐빵집에 밀가루 두 포대가 도착했어요. 같은 빵끼리 합쳐 새 빵을 굽고, 딸기시루까지 완성해 보세요.",
    guide: [
      ["flour", "위·아래·왼쪽·오른쪽으로 밀면 빵이 모두 움직여요."],
      ["steamed", "같은 빵 둘이 만나면 다음 빵이 구워져요."],
      ["strawberry", "더 밀 곳이 없으면 끝나요. 딸기시루가 목표예요."],
    ],
    fact: "성심당은 대흥동성당에서 받은 밀가루 두 포대로 대전역 앞에서 찐빵을 팔며 시작했어요.",
  },
  flight: {
    title: "장태산 하늘 비행", line: "풍선을 잡고 숲 위 스카이타워로 가요", create: createFlightGame, category: "nature",
    story: "장태산 메타세쿼이아 숲에 별이 떨어졌어요. 풍선을 잡고 나무 사이를 날아 별을 모으며 스카이타워까지 가 보세요.",
    guide: [
      ["friend", "화면을 누르면 위로 떠올라요."],
      ["tree", "나무와 구름 사이의 빈틈으로 지나가세요."],
      ["heart", "부딪히면 하트가 줄고, 다 잃으면 끝나요."],
    ],
    fact: "장태산자연휴양림에는 메타세쿼이아가 6천 그루 넘게 자라요. 높이 27m 스카이타워에 오르면 숲이 한눈에 보여요.",
  },
};

let figure = DEFAULT_FIGURE;
let session = null;

const getLanguage = () => SUPPORTED_UI_LANGUAGES.find((language) => getLanguageMeta(language).html === document.documentElement.lang) || "kor";
const t = (template, values) => formatMessage(template, values || {}, getLanguage());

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

function readRecord(key) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch (error) {
    return {};
  }
}

function saveRecord(key, name, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ ...readRecord(key), [name]: value }));
  } catch (error) {
    // 저장이 막힌 브라우저에서도 이번 판은 그대로 할 수 있습니다.
  }
}

// 기록은 난이도마다 따로 둡니다. 이름은 "tashu:0" 처럼 게임과 난이도를 잇습니다.
const getBest = (game, level) => Number(readRecord(BEST_KEY)[`${game}:${level}`]) || 0;

/** 최고 기록이면 저장하고 true 를 돌려준다. */
function saveBest(game, level, score) {
  if (score <= getBest(game, level)) return false;
  saveRecord(BEST_KEY, `${game}:${level}`, score);
  return true;
}

function readLevel(game) {
  const level = readRecord(LEVEL_KEY)[game];
  return LEVELS[level] ? level : 0;
}

const formatBest = (game, level) => {
  const best = getBest(game, level);
  return best ? t("최고 {score}점", { score: best.toLocaleString() }) : t("아직 기록이 없어요");
};

/** 지난번에 고른 사람 수이다. 여럿이 하는 게임이 아니면 1이다. */
function readPlayers(game) {
  const options = GAMES[game].players || [1];
  const saved = readRecord(PLAYERS_KEY)[game];
  return options.includes(saved) ? saved : options[Math.min(1, options.length - 1)];
}

/** 목록에는 기록이 있는 가장 높은 난이도의 최고 점수를 적는다. */
function formatCardBest(game) {
  const level = [2, 1, 0].find((item) => getBest(game, item));
  if (level === undefined) return t("아직 기록이 없어요");
  return t("{level} · 최고 {score}점", { level: t(LEVELS[level]), score: getBest(game, level).toLocaleString() });
}

/* ── 게임 목록 ── */

function renderEntry() {
  const entry = document.querySelector("#minigame-entry");
  if (!entry) return;
  const row = element("div", "minigame-cards");
  Object.entries(GAMES).forEach(([game, info]) => {
    const card = button("px-card minigame-card", "", () => openGame(game));
    card.dataset.game = game;
    const view = element("span", "minigame-card__view");
    paintCard(game, figure).then((canvas) => view.append(picture(canvas, ""))).catch(() => {});
    if (info.players) view.append(element("span", "minigame-card__badge", t("함께하기")));
    card.append(view, element("strong", "minigame-card__title", t(info.title)), element("span", "minigame-card__line", t(info.line)),
      element("span", "minigame-card__best", formatCardBest(game)));
    row.append(card);
  });
  entry.replaceChildren(row);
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
  let level = readLevel(game);
  let players = readPlayers(game);
  let loading = 0;
  let repeat = 0;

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
  // 화면을 밀기 어려운 게임은 아래에 조작 버튼을 둡니다. (게임의 buttons)
  const pad = element("div", "minigame__pad");
  pad.hidden = true;
  const stage = element("div", "minigame__stage");
  stage.hidden = true;
  root.append(canvas, stage, hud, toast, pad, panel);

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
    const key = JSON.stringify([state.score, state.seconds, state.hearts, state.step]);
    const rate = state.time ?? state.progress ?? 0;
    hud.style.setProperty("--rate", `${Math.round(rate * 1000) / 10}%`);
    if (key === hudText) return;
    hudText = key;
    score.textContent = state.score.toLocaleString();
    score.setAttribute("aria-label", `${t("점수")} ${state.score}`);
    const labels = [];
    const parts = [];
    if (state.hearts !== undefined) {
      const row = element("span", "minigame__hearts");
      row.append(...Array.from({ length: state.maxHearts || 3 }, (_, i) => picture(getSprite(i < state.hearts ? "heart" : "heartEmpty"), "")));
      parts.push(row);
      labels.push(`${t("남은 하트")} ${state.hearts}`);
    }
    if (state.seconds !== undefined) {
      parts.push(element("span", "minigame__step", String(state.seconds)));
      labels.push(`${t("남은 시간")} ${state.seconds}`);
    } else if (state.step) {
      parts.push(element("span", "minigame__step", state.step));
      labels.push(`${t("진행")} ${state.step}`);
    }
    gauge.className = `minigame__gauge${state.hearts !== undefined ? " minigame__gauge--hearts" : ""}${state.seconds <= 10 ? " is-hurry" : ""}`;
    hud.classList.toggle("has-route", state.hearts !== undefined && state.progress !== undefined);
    gauge.setAttribute("role", "img");
    gauge.setAttribute("aria-label", labels.join(", "));
    gauge.replaceChildren(...parts);
    if (state.combo > combo && state.combo % 5 === 0) say(t("{count}연속!", { count: state.combo }), 800);
    combo = state.combo;
  }

  // 문구에 끼우는 이름(장소·빵)도 화면 언어로 옮긴 뒤 넣습니다.
  function fill({ template, values = {}, names = {}, place }) {
    const words = Object.entries({ ...names, ...(place && { place }) }).map(([key, name]) => [key, t(name)]);
    return t(template, { ...values, ...Object.fromEntries(words) });
  }

  function onEvent(name, text) {
    sound.play(name);
    if (text) say(typeof text === "string" ? t(text) : fill(text), 1500);
  }

  function showPanel(...children) {
    pad.hidden = true;
    stage.hidden = true;
    panel.replaceChildren(...children);
    panel.scrollTop = 0;
    panel.hidden = false;
    panel.querySelector(".primary-action")?.focus({ preventScroll: true });
  }

  function guideIcon(sprite) {
    const box = element("span", "minigame__guide-icon");
    if (sprite === "friend") loadFriend(figure).then(({ calm }) => box.append(picture(calm, ""))).catch(() => {});
    else if (sprite === "asleep") loadFriend(figure, ["sleepy"]).then(({ sleepy }) => box.append(picture(sleepy, ""))).catch(() => {});
    else box.append(picture(getSprite(sprite), ""));
    return box;
  }

  /** 사람 수 고르기입니다. 폰 하나를 함께 누르는 게임에만 나옵니다. */
  function playerPicker(onChange) {
    const group = element("div", "minigame__levels minigame__levels--players");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", t("함께할 사람 수"));
    const options = info.players.map((count) => button("minigame__level", t("{count}명", { count }), () => {
      players = count;
      saveRecord(PLAYERS_KEY, game, players);
      options.forEach((option, i) => option.setAttribute("aria-pressed", String(info.players[i] === players)));
      onChange();
    }));
    options.forEach((option, i) => option.setAttribute("aria-pressed", String(info.players[i] === players)));
    group.append(element("span", "minigame__levels-label", t("사람 수")), ...options);
    return group;
  }

  /** 난이도 고르기입니다. 고르면 뒤의 게임 화면과 최고 기록이 함께 바뀝니다. */
  function levelPicker(onChange) {
    const group = element("div", "minigame__levels");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", t("난이도 선택"));
    const options = LEVELS.map((name, i) => button("minigame__level", t(name), () => {
      level = i;
      saveRecord(LEVEL_KEY, game, level);
      options.forEach((option, k) => option.setAttribute("aria-pressed", String(k === level)));
      onChange();
    }));
    options.forEach((option, k) => option.setAttribute("aria-pressed", String(k === level)));
    group.append(element("span", "minigame__levels-label", t("난이도")), ...options);
    return group;
  }

  function showReady() {
    phase = "ready";
    const list = element("ul", "minigame__guide");
    info.guide.forEach(([sprite, text]) => {
      const row = element("li");
      row.append(guideIcon(sprite), element("span", "", t(text)));
      list.append(row);
    });
    const best = element("p", "minigame__best", formatBest(game, level));
    const actions = element("div", "minigame__actions");
    if (info.players) actions.append(playerPicker(() => load().catch(showFailure)));
    actions.append(levelPicker(() => {
      best.textContent = formatBest(game, level);
      load().catch(showFailure);
    }), best, button("primary-action", t("게임 시작"), begin));
    showPanel(element("h2", "page-title", t(info.title)), element("p", "minigame__story", t(info.story)), list, actions);
  }

  function showFailure() {
    if (phase === "closed") return;
    showPanel(element("p", "px-body", t("게임을 불러오지 못했어요. 다시 시도해 주세요.")), button("primary-action", t("그만하기"), close));
  }

  /** 글이 많은 게임(퀴즈)의 화면 요소를 캔버스 위에 겹칩니다. 놀이 중에만 보입니다. */
  function showView() {
    stage.replaceChildren(...(play?.view ? [play.view] : []));
    stage.hidden = !play?.view || (phase !== "play" && phase !== "over");
  }

  function release() {
    window.clearInterval(repeat);
    repeat = 0;
  }

  function renderPad() {
    pad.replaceChildren(...(play.buttons || []).map(([name, glyph, label, isRepeated]) => {
      const node = element("button", "minigame__pad-button");
      node.append(glyph.startsWith("icon") ? picture(getSprite(glyph), "") : glyph);
      node.type = "button";
      node.setAttribute("aria-label", t(label));
      const press = () => { if (phase === "play") play.act(name); };
      node.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        release();
        press();
        // 누르고 있으면 잠시 뒤부터 되풀이합니다.
        if (!isRepeated) return;
        let wait = 3;
        repeat = window.setInterval(() => { if (wait > 0) wait -= 1; else press(); }, 70);
      });
      ["pointerup", "pointercancel", "pointerleave"].forEach((type) => node.addEventListener(type, release));
      // 화면 낭독기와 키보드의 누르기입니다. 손가락으로 누른 것은 위에서 이미 처리했습니다.
      node.addEventListener("click", (event) => { if (event.detail === 0) press(); });
      return node;
    }));
  }

  async function load() {
    play = null;
    loading += 1;
    const turn = loading;
    const next = await info.create({ figure, time: body.dataset.time || "day", isStill, level, players, language: getLanguageMeta(getLanguage()).html.slice(0, 2), t, onEvent });
    // 난이도를 빠르게 바꾸면 마지막에 고른 것만 씁니다.
    if (phase === "closed" || turn !== loading) return;
    play = next;
    hudText = "";
    combo = 0;
    renderPad();
    showView();
    resize();
    renderHud();
  }

  function begin() {
    if (!play) return;
    panel.hidden = true;
    pad.hidden = !play.buttons;
    phase = "count";
    let left = 3;
    const step = () => {
      if (left === 0) {
        sound.play("go");
        toast.hidden = true;
        phase = "play";
        showView();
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
    phase = "ready";
    panel.hidden = true;
    try {
      await load();
      begin();
    } catch (error) {
      showFailure();
    }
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
    release();
    touch = null;
    toast.hidden = true;
    showPanel(element("h2", "page-title", t("잠깐 멈췄어요")), button("primary-action", t("계속하기"), begin),
      button("secondary-action", t("그만하기"), close));
  }

  function showResult() {
    const result = play.getResult();
    const isRecord = saveBest(game, level, result.score);
    toast.hidden = true;
    const praise = [result.isClear && "성공!", isRecord && "새 최고 기록!"].filter(Boolean);
    const fact = element("section", "minigame__fact");
    fact.append(element("strong", "", t("대전 이야기")), element("p", "", t(info.fact)));
    const more = element("div", "minigame__more");
    more.append(
      button("secondary-action", t("난이도 바꾸기"), () => { showReady(); load().catch(showFailure); }),
      button("secondary-action", t("관련 퀘스트 보기"), () => {
        close();
        document.dispatchEvent(new CustomEvent("questbook:show-quests", { detail: { category: info.category } }));
      }),
    );
    showPanel(
      element("p", "page-kicker", (praise.length ? praise : ["게임 끝!"]).map((word) => t(word)).join(" ")),
      element("h2", "page-title minigame__result", t("{score}점", { score: result.score.toLocaleString() })),
      element("p", "px-body", fill({ ...result, template: result.line })),
      element("p", "minigame__best", `${t("난이도")} ${t(LEVELS[level])} · ${formatBest(game, level)}`),
      fact,
      button("primary-action", t("한 번 더"), restart),
      more,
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

  // 밀면 그 방향으로, 그냥 누르면 누른 자리로 조작합니다. pointer 가 있는 게임은 손가락의 움직임을 그대로 받습니다.
  let touch = null;
  const getPoint = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (phase !== "play") return;
    const point = getPoint(event);
    if (play.pointer) {
      touch = { id: event.pointerId };
      canvas.setPointerCapture?.(event.pointerId);
      play.pointer("down", ...point);
      return;
    }
    if (!play.swipe) {
      play.press(...point);
      return;
    }
    touch = { id: event.pointerId, x: event.clientX, point, used: false };
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (touch?.id !== event.pointerId || phase !== "play") return;
    if (play.pointer) {
      play.pointer("move", ...getPoint(event));
      return;
    }
    const moved = event.clientX - touch.x;
    if (Math.abs(moved) > 28) {
      play.swipe(Math.sign(moved));
      // 손을 떼지 않고 계속 밀면 한 줄씩 더 옮깁니다.
      Object.assign(touch, { x: event.clientX, used: true });
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (touch?.id !== event.pointerId) return;
    if (play.pointer) {
      if (phase === "play") play.pointer("up", ...getPoint(event));
    } else if (!touch.used && phase === "play") play.press(...touch.point);
    touch = null;
  });
  canvas.addEventListener("pointercancel", () => {
    play?.pointer?.("cancel", 0, 0);
    touch = null;
  });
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
    release();
    observer.disconnect();
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("visibilitychange", onHidden);
    sound.close();
    layer.hidden = true;
    layer.replaceChildren();
    shell.inert = false;
    delete body.dataset.minigameOpen;
    session = null;
    renderEntry();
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
  load().catch(showFailure);
  return { close };
}

document.addEventListener("questbook:companion", (event) => {
  const next = event.detail?.ref || DEFAULT_FIGURE;
  if (next === figure) return;
  figure = next;
  renderEntry();
});
document.addEventListener("questbook:open-game", (event) => openGame(event.detail?.game));
document.addEventListener("questbook:close-game", () => session?.close());
// 화면 언어를 바꾸면 숫자가 끼워진 문장까지 다시 씁니다.
new MutationObserver(() => renderEntry()).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
renderEntry();
