// 산책로의 캐릭터와 이야기하는 화면입니다. 무대 바로 아래에 펼쳐, 캐릭터가 몸짓으로 답하는 모습이 함께 보입니다.
// 무엇이라 답할지는 companion-guide.js 가 정하고, 장소 줄과 시트 열기는 app.js 가 함수로 넘겨줍니다.
import { answer, followUp, getTips, openTalk, readLine } from "./companion-guide.js";
import { toTraditional } from "./i18n/traditional.js";
import { naverMapSearchUrl } from "./naver-tools.js";
import { createCategoryIcon, createSign } from "./pictures.js";

// 대화가 길어져도 화면이 무거워지지 않게 이만큼만 남깁니다.
const MAX_LOG = 40;

const TEXTS = {
  close: ["대화 닫기", "Close chat", "会話を閉じる", "关闭对话"],
  placeholder: ["무엇이든 물어봐요", "Ask me anything", "何でも聞いてね", "想问什么都可以"],
  send: ["보내기", "Send", "送信", "发送"],
  choices: ["고를 수 있는 답", "Suggested replies", "返事の候補", "可选回答"],
  walk: ["걸어서 {minutes}분", "{minutes} min walk", "徒歩{minutes}分", "步行{minutes}分钟"],
  taxi: ["택시로 {minutes}분", "{minutes} min by taxi", "タクシー{minutes}分", "打车{minutes}分钟"],
  search: ["네이버 지도에서 찾기", "Find on NAVER Map", "NAVER地図で探す", "用NAVER地图查找"],
  loading: ["생각하는 중", "Thinking", "考え中", "思考中"],
};

// 답 아래에 붙는 큰 단추입니다. [안내 그림(없으면 게임기 아이콘), 글]
const ACTION_LOOKS = {
  directions: ["map", ["길찾기", "Directions", "経路", "导航"]],
  weather: ["outdoor", ["시간별 날씨", "Hourly forecast", "時間ごとの天気", "逐时天气"]],
  events: ["calendar", ["행사 모두 보기", "All events", "イベント一覧", "全部活动"]],
  course: ["course", ["코스 열기", "Open the route", "コースを開く", "打开路线"]],
  saved: ["heart", ["저장한 곳 모두", "All saved", "保存した場所すべて", "全部收藏"]],
  home: ["map", ["지도에서 내 위치 보기", "See where I am", "地図で現在地を見る", "在地图上看我的位置"]],
  help: ["note", ["여행 도우미 열기", "Open travel help", "旅行サポートを開く", "打开旅行助手"]],
  "how-to": ["help", ["앱 이용 방법", "How to use the app", "アプリの使い方", "使用方法"]],
  photo: ["camera", ["사진 찍기", "Take a photo", "写真を撮る", "拍照"]],
  today: ["calendar", ["오늘 일정 보기", "See today's plan", "今日の予定を見る", "查看今日行程"]],
  quests: ["quest", ["퀘스트 보기", "See quests", "クエストを見る", "查看任务"]],
  games: ["", ["게임 하러 가기", "Go play", "ゲームで遊ぶ", "去玩游戏"]],
};

function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className) {
  const node = element("button", className);
  node.type = "button";
  return node;
}

function createIcon(name) {
  const icon = element("span", "px-icon px-icon--sm", name);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

/**
 * 입력: {
 *   root: 대화가 들어갈 빈 요소, stage: 산책로 요소, getContext(): companion-guide.js 가 쓰는 앱 상황,
 *   prepare(): 장소와 날씨를 받아 오는 Promise, setParty(party): 동행을 기억하기,
 *   createPlaceItem({ place, detail }): 저장·일정 단추가 달린 장소 줄, createEventItem(event): 행사 줄,
 *   createDirections(place, className): 길찾기 링크(없으면 null), run(action): 답에 딸린 일을 하기,
 * }.
 * 출력: { isOpen(), close(), forget() }. close()는 나눈 말을 남기고, forget()은 지운다.
 * 역할: 캐릭터를 누르면 대화를 열고, 단추나 글로 물으면 답과 장소를 이어 붙인다. 다른 캐릭터를 누르면 그 캐릭터가 이어서 말한다.
 * 호출 예시: const guideTalk = createGuideTalk({ root: select("#guide-talk"), stage: select("#app-stage"), ...adapters })
 */
export function createGuideTalk({ root, stage, getContext, prepare, setParty, createPlaceItem, createEventItem, createDirections, run }) {
  const body = document.body;
  // 지금 말하는 캐릭터 { ref, name } 입니다.
  let speaker = null;
  // 남아 있는 대화의 언어입니다. 언어를 바꾸면 앞의 말을 이어서 보여 주지 않습니다.
  let logLanguage = "";
  // 바로 앞의 { message, reply } 입니다. "응", "다른 곳은?" 같은 말을 알아듣는 데 씁니다.
  let last = null;
  let returnFocus = null;
  // 답을 기다리는 사이 닫거나 다시 물으면 늦게 온 답은 버립니다.
  let turn = 0;
  // 이번 대화에서 이미 보여 준 장소입니다.
  const seen = new Set();

  const say = (line, values) => {
    const { language } = getContext();
    const text = readLine(language, line, values);
    return language === "cht" ? toTraditional(text) : text;
  };

  const title = element("h2", "guide-talk__name");
  title.id = "guide-talk-title";
  title.tabIndex = -1;
  const closeButton = button("px-button px-button--ghost guide-talk__close");
  closeButton.append(createIcon("close"));
  const head = element("div", "guide-talk__head");
  head.append(title, closeButton);

  const log = element("div", "guide-talk__log");
  log.setAttribute("role", "log");
  const choices = element("div", "guide-talk__choices");
  choices.setAttribute("role", "group");

  const form = element("form", "guide-talk__form");
  const input = element("input", "guide-talk__input");
  input.type = "text";
  input.maxLength = 100;
  input.autocomplete = "off";
  input.enterKeyHint = "send";
  const sendButton = element("button", "px-button guide-talk__send");
  sendButton.append(createSign("send"));
  form.append(input, sendButton);

  root.setAttribute("role", "dialog");
  root.setAttribute("aria-labelledby", title.id);
  root.append(head, log, choices, form);

  const act = (emotion) => document.dispatchEvent(new CustomEvent("questbook:emote", { detail: { emotion, text: "", ref: speaker.ref } }));

  // 무대 아래부터 화면 끝까지, 키보드가 올라오면 키보드 위까지 씁니다.
  function fit() {
    const { height, offsetTop } = window.visualViewport || { height: window.innerHeight, offsetTop: 0 };
    const top = Math.max(stage.getBoundingClientRect().bottom, offsetTop);
    root.style.insetBlockStart = `${top}px`;
    root.style.blockSize = `${Math.max(160, offsetTop + height - top)}px`;
  }

  function append(node) {
    log.append(node);
    while (log.children.length > MAX_LOG) log.firstElementChild.remove();
    // 긴 답은 첫 줄부터 읽게 답의 머리에 맞춥니다.
    log.scrollTop = node.offsetTop - log.offsetTop - 8;
  }

  function createBubble(text) {
    const bubble = element("p", "guide-talk__say", text);
    bubble.dataset.keepKorean = "true";
    return bubble;
  }

  // 캐릭터의 말에는 얼굴을 붙입니다. 이야기 도중에 다른 캐릭터를 불러도 누가 한 말인지 압니다.
  function createLine(text) {
    const face = element("img", "guide-talk__face");
    face.alt = "";
    face.src = speaker.ref;
    const node = element("div", "guide-talk__line");
    node.append(face, createBubble(text));
    return node;
  }

  function appendMine(text) {
    const mine = createBubble(text);
    mine.classList.add("guide-talk__say--mine");
    append(mine);
  }

  function describePick({ place, trip, reason }) {
    return [
      trip && say(TEXTS[trip.mode === "walk" ? "walk" : "taxi"], { minutes: trip.minutes }),
      reason && say(reason),
    ].filter(Boolean).join(" · ") || place.roadAddress || "";
  }

  function createAction(action) {
    if (action.type === "directions") return createDirections(action.place, "px-button guide-talk__action");
    if (action.type === "call") {
      const link = element("a", "px-button guide-talk__action", action.number);
      link.href = `tel:${action.number}`;
      return link;
    }
    if (action.type === "search") {
      const link = element("a", "px-button guide-talk__action");
      Object.assign(link, { href: naverMapSearchUrl(action.query), target: "_blank", rel: "noopener noreferrer" });
      link.append(createSign("map"), element("span", "", say(TEXTS.search)));
      return link;
    }
    const [sign, label] = ACTION_LOOKS[action.view || action.type];
    const node = button("px-button guide-talk__action");
    node.append(sign ? createSign(sign) : createIcon("sports_esports"), element("span", "", say(label)));
    node.addEventListener("click", () => run(action));
    return node;
  }

  function createChoice({ art, sign, icon, label, message }) {
    const text = say(label);
    const node = button("guide-talk__choice");
    node.append(icon ? createIcon(icon) : art ? createCategoryIcon(art) : createSign(sign), element("span", "", text));
    node.addEventListener("click", () => void ask(message, text));
    return node;
  }

  function show(reply, message) {
    last = { message, reply };
    if (reply.party) setParty(reply.party);
    const turnNode = element("article", "guide-talk__turn");
    const text = say(reply.line, reply.values).trim();
    turnNode.append(createLine(text));
    reply.places?.forEach((pick) => {
      seen.add(pick.place.instanceId);
      turnNode.append(createPlaceItem({ place: pick.place, detail: describePick(pick) }));
    });
    reply.events?.forEach((event) => turnNode.append(createEventItem(event)));
    const actions = (reply.actions || []).map(createAction).filter(Boolean);
    if (actions.length > 0) {
      const row = element("div", "guide-talk__actions");
      row.append(...actions);
      turnNode.append(row);
    }
    append(turnNode);
    // 추천 답을 눌러 온 답이면 새 추천 답으로 초점을 옮겨 이어서 고르게 합니다.
    const wasChoosing = choices.contains(document.activeElement) || (document.activeElement === body && isChosen);
    choices.replaceChildren(...reply.chips.map(createChoice));
    choices.scrollLeft = 0;
    if (wasChoosing) (choices.firstElementChild || input).focus({ preventScroll: true });
    isChosen = false;
    if (reply.effect === "dance") document.dispatchEvent(new CustomEvent("questbook:dance"));
    else act(reply.emotion);
  }

  // 자료가 아직 없으면 받아 온 뒤에 답합니다. 기다리는 동안 점 세 개를 보여 줍니다.
  async function reply(createReply, message) {
    turn += 1;
    const mine = turn;
    // 답을 기다리는 동안 추천 답을 또 눌러 같은 질문이 두 번 들어가지 않게 합니다. 답이 오면 새 추천 답으로 바뀝니다.
    isChosen = choices.contains(document.activeElement);
    [...choices.children].forEach((choice) => { choice.disabled = true; });
    const dots = element("p", "guide-talk__say guide-talk__dots", "···");
    dots.setAttribute("aria-label", say(TEXTS.loading));
    const timer = window.setTimeout(() => append(dots), 120);
    await prepare();
    window.clearTimeout(timer);
    dots.remove();
    if (mine === turn && speaker) show(createReply(getContext()), message);
  }

  async function ask(message, text) {
    appendMine(text);
    await reply((context) => answer(context, message, speaker.ref, seen), message);
  }

  // 방금 보낸 말이 추천 답 단추를 누른 것인지 여부입니다. 단추를 잠그면 초점이 사라지므로 미리 기억합니다.
  let isChosen = false;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    const next = followUp(text, last);
    if (next?.action) {
      appendMine(text);
      if (next.action.type === "directions") createDirections(next.action.place, "").click();
      else if (next.action.type !== "call") run(next.action);
      return;
    }
    void ask(next || { text }, text);
  });

  function setSpeaker(next) {
    speaker = next;
    // 이름은 화면 사전이 옮깁니다. 옷을 입지 않은 꿈돌이는 도감 이름 대신 그냥 꿈돌이라고 부릅니다.
    title.textContent = next.name.replace(/^기본 /, "");
    closeButton.setAttribute("aria-label", say(TEXTS.close));
    choices.setAttribute("aria-label", say(TEXTS.choices));
    input.placeholder = say(TEXTS.placeholder);
    input.setAttribute("aria-label", say(TEXTS.placeholder));
    sendButton.setAttribute("aria-label", say(TEXTS.send));
  }

  function close() {
    if (!speaker) return;
    speaker = null;
    turn += 1;
    root.hidden = true;
    delete body.dataset.talkOpen;
    log.querySelector(".guide-talk__dots")?.remove();
    returnFocus?.focus?.({ preventScroll: true });
  }

  // 장소를 보러 다녀와도 추천받은 말이 남게 닫을 때는 지우지 않고, 언어나 사용자가 바뀔 때만 지웁니다.
  function forget() {
    close();
    last = null;
    log.replaceChildren();
    choices.replaceChildren();
    seen.clear();
  }

  function open({ ref, name, tip, line }) {
    const isSame = speaker?.ref === ref;
    if (isSame && !tip) {
      // 이야기하던 캐릭터를 또 누르면 제 말버릇을 한마디 합니다.
      append(createLine(line.text));
      return;
    }
    const { language } = getContext();
    if (language !== logLanguage) forget();
    logLanguage = language;
    if (!speaker) returnFocus = document.activeElement;
    setSpeaker({ ref, name });
    root.hidden = false;
    body.dataset.talkOpen = "true";
    window.scrollTo(0, 0);
    fit();
    void reply((context) => openTalk(context, ref, tip), tip?.message || { topic: "hello" });
    title.focus({ preventScroll: true });
  }

  closeButton.addEventListener("click", close);
  document.addEventListener("questbook:talk", (event) => open(event.detail));
  // 캐릭터가 먼저 말을 걸기 직전에 지금 전할 소식을 넘깁니다. (companion.js)
  document.addEventListener("questbook:need-tips", () => {
    const tips = getTips(getContext()).map(({ line, values, ...tip }) => ({ ...tip, text: say(line, values) }));
    document.dispatchEvent(new CustomEvent("questbook:tips", { detail: { tips } }));
  });
  window.addEventListener("resize", () => speaker && fit());
  window.visualViewport?.addEventListener("resize", () => speaker && fit());
  window.visualViewport?.addEventListener("scroll", () => speaker && fit());

  return { isOpen: () => Boolean(speaker), close, forget };
}

/** 검사에서 모든 문장이 네 언어를 갖췄는지 볼 때 쓴다. */
export const TALK_TEXTS = [...Object.values(TEXTS), ...Object.values(ACTION_LOOKS).map(([, label]) => label)];
