// 처음 시작할 때 한 번 묻는 취향 조사 화면입니다. 그림을 눌러 답하면 그 답으로 추천 코스를 만듭니다.
// 상태 저장과 통신은 app.js가 맡고, 여기서는 받은 값으로 요소만 만듭니다.
import { createCategoryIcon, createCategoryTile, createSign } from "./pictures.js";
import { COURSE_LABELS, COURSE_MINUTES } from "./tourist-tools.js";

// 관광 스타일입니다. code는 서버 domain/traveler.py의 STYLE_CATEGORIES와 같고, category는 함께 저장하는 관심사입니다.
// art는 색과 그림을 정하는 pictures.js의 카테고리 이름입니다.
export const TASTE_STYLES = [
  { code: "food", category: "market", art: "noodle", label: "맛집" },
  { code: "cafe", category: "market", art: "bread", label: "빵·카페" },
  { code: "market", category: "market", art: "market", label: "쇼핑·시장" },
  { code: "history", category: "downtown", art: "heritage", label: "역사·원도심" },
  { code: "culture", category: "downtown", art: "culture", label: "미술·공연" },
  { code: "science", category: "science", art: "science", label: "과학·우주" },
  { code: "sport", category: "mobility", art: "sport", label: "스포츠·레저" },
  { code: "nature", category: "nature", art: "nature", label: "자연·산책" },
  { code: "spa", category: "mobility", art: "spa", label: "온천·휴식" },
  { code: "festival", category: "downtown", art: "festival", label: "축제·행사" },
  { code: "bike", category: "mobility", art: "tashu", label: "자전거 타슈" },
  { code: "nightview", category: "nightview", art: "nightview", label: "전망·야경" },
];

// 이동 방법입니다. 그림은 안내 그림(sign)입니다.
export const TASTE_TRANSPORTS = [
  { code: "walk", category: "nature", sign: "walk", label: "걷기" },
  { code: "transit", category: "tashu", sign: "bus", label: "버스·지하철" },
  { code: "taxi", category: "festival", sign: "taxi", label: "택시" },
  { code: "car", category: "science", sign: "car", label: "자동차" },
  { code: "bike", category: "spa", sign: "bike", label: "자전거" },
];

// 한 번 이동할 때 괜찮은 최대 시간(분)입니다. 0은 상관없다는 뜻입니다.
export const TASTE_TRAVEL_MINUTES = [
  { minutes: 15, label: "15분까지" }, { minutes: 30, label: "30분까지" },
  { minutes: 60, label: "1시간까지" }, { minutes: 0, label: "상관없어요" },
];

export const TASTE_AGES = [
  { code: "teen", category: "festival", face: "baseball_lv1", label: "10대" },
  { code: "young", category: "nature", face: "default-1", label: "20~30대" },
  { code: "middle", category: "science", face: "culture_lv1", label: "40~50대" },
  { code: "senior", category: "spa", face: "history_lv1", label: "60대 이상" },
];

// 걷는 거리와 쉬는 간격을 줄이는 이유입니다. 여러 개를 고르면 서버가 가장 여유로운 쪽에 맞춥니다.
// isHealth는 건강을 알 수 있는 항목이라, 따로 동의를 받아야 서버가 저장합니다.
export const TASTE_NEEDS = [
  { code: "senior", category: "culture", sign: "cane", label: "어르신과 함께" },
  { code: "child", category: "festival", sign: "child", label: "어린이와 함께" },
  { code: "stroller", category: "spa", sign: "stroller", label: "유모차" },
  { code: "wheelchair", category: "science", sign: "wheelchair", label: "휠체어", isHealth: true },
  { code: "pregnant", category: "noodle", sign: "pregnant", label: "임신 중", isHealth: true },
  { code: "knee", category: "nature", sign: "knee", label: "오래 걷기 힘들어요", isHealth: true },
];

// 여행 속도입니다. code는 서버가 저장하는 값이고, stops는 하루에 도는 곳의 수를 점으로 보여 줍니다.
export const TASTE_PACES = [
  { code: "여유롭게", category: "spa", face: "spa_lv1", stops: 2, label: "여유롭게", hint: "적게 돌고 오래 머물러요" },
  { code: "보통", category: "nature", face: "default-1", stops: 4, label: "적당히", hint: "쉬엄쉬엄 둘러봐요" },
  { code: "알차게", category: "festival", face: "tashu_lv1", stops: 6, label: "알차게", hint: "되도록 많이 돌아요" },
];

// 한 화면에 하나씩 묻는 질문입니다. name은 CSS가 단추 배치를 고르는 값입니다.
const STEPS = [
  { name: "styles", title: "무엇을 좋아하세요?", copy: "여러 개 골라도 돼요" },
  { name: "transport", title: "어떻게 이동하세요?", copy: "고른 방법으로 이동 시간을 계산해요" },
  { name: "age", title: "나이대를 알려 주세요", copy: "식사와 쉬는 시간을 맞춰 드려요" },
  { name: "needs", title: "배려가 필요한가요?", copy: "덜 걷고 자주 쉬는 코스로 바꿔요" },
  { name: "pace", title: "어떻게 다닐까요?", copy: "하나만 골라 주세요" },
  { name: "stay", title: "대전에 얼마나 있나요?", copy: "고르면 바로 코스를 만들어요" },
];
const FIRST_STEPS = ["styles", "stay"];
// 머무는 시간(분)마다 쓰는 그림과 색입니다.
const STAY_LOOKS = {
  60: { sign: "hours-1", category: "spa" }, 120: { sign: "hours-2", category: "nature" },
  240: { sign: "hours-half", category: "festival" }, 480: { sign: "hours-day", category: "noodle" },
  960: { sign: "days-2", category: "culture" }, 1440: { sign: "days-3", category: "science" },
};

/**
 * 입력: 고른 관광 스타일 코드 목록.
 * 출력: 서버가 관심사로 저장하는 카테고리 목록. 겹치면 한 번만 넣는다.
 * 역할: 홈 추천처럼 6개 관심사를 쓰는 화면에도 같은 취향이 반영되게 한다.
 * 호출 예시: getStyleCategories(["food", "cafe"]) // ["market"]
 */
export function getStyleCategories(styles) {
  return [...new Set(TASTE_STYLES.filter(({ code }) => styles.includes(code)).map(({ category }) => category))];
}

/**
 * 입력: 저장된 관심사와 여행자 답.
 * 출력: 조사 화면에 미리 골라 둘 스타일 코드 목록.
 * 역할: 자세한 스타일을 묻기 전에 답한 계정은 관심사에 속한 스타일을 모두 골라 둔다.
 * 호출 예시: getSavedStyles({ categories: ["science"], traveler: {} }) // ["science"]
 */
export function getSavedStyles({ categories, traveler }) {
  return traveler?.styles?.length
    ? [...traveler.styles]
    : TASTE_STYLES.filter(({ category }) => categories.includes(category)).map(({ code }) => code);
}

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 글자를 textContent로만 넣는다.
 * 호출 예시: element("span", "taste-hint", "쉬엄쉬엄 둘러봐요")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 클래스, 글자, 눌렀을 때 할 일.
 * 출력: 버튼 요소.
 * 역할: 폼 제출로 동작하지 않는 버튼을 만든다.
 * 호출 예시: button("primary-action", "다음", onNext)
 */
function button(className, text, onClick) {
  const node = element("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

/**
 * 입력: 얼굴 그림 이름.
 * 출력: 읽어 주지 않는 꿈돌이 얼굴.
 * 역할: 이름은 옆의 글자가 말하므로 그림은 화면 읽기에서 뺀다.
 * 호출 예시: createFace("default-1")
 */
function createFace(name) {
  const image = element("img", "taste-face");
  image.src = `/assets/ggumdori/face/${name}.png`;
  image.alt = "";
  image.draggable = false;
  return image;
}

/**
 * 입력: 색을 정하는 카테고리, 큰 그림 요소들, 이름, 선택 여부, 눌렀을 때 할 일.
 * 출력: 그림이 큰 선택 버튼.
 * 역할: 다른 화면의 카테고리 단추와 색, 선택 표시를 함께 쓴다.
 * 호출 예시: createTile({ category: "nature", art: [icon], label: "자연·산책", isPicked: true, onClick })
 */
function createTile({ category, art, label, isPicked, onClick }) {
  const tile = createCategoryTile(category, label);
  const frame = element("span", "taste-art");
  frame.append(...art);
  tile.querySelector(".category-icon").replaceWith(frame);
  tile.setAttribute("aria-pressed", String(isPicked));
  tile.addEventListener("click", onClick);
  return tile;
}

/**
 * 입력: 하나만 고르는 버튼 목록과 고른 버튼. 고른 것이 없으면 null.
 * 출력: 없음.
 * 역할: 화면을 다시 그리지 않고 고른 표시만 옮겨, 스크롤과 초점을 지킨다.
 * 호출 예시: markPicked(tiles, tile)
 */
function markPicked(choices, picked) {
  choices.forEach((choice) => choice.setAttribute("aria-pressed", String(choice === picked)));
}

/**
 * 입력: 질문 이름, 지금까지의 답, 여러 개 고르기(onToggle)·하나 고르기(onPick)·머무는 시간 고르기(onMinutes) 동작.
 * 출력: 단계별 선택 버튼 목록.
 * 역할: 여러 개 고르는 질문은 켜고 끄고, 하나만 고르는 질문은 누르면 답이 바뀐다.
 * 호출 예시: createTiles({ name: "styles", answers, onToggle, onPick, onMinutes })
 */
function createTiles({ name, answers, onToggle, onPick, onMinutes }) {
  if (name === "styles" || name === "needs") {
    return (name === "styles" ? TASTE_STYLES : TASTE_NEEDS).map(({ code, category, art, sign, label }) => {
      const tile = createTile({
        category: art || category, label, art: [art ? createCategoryIcon(art) : createSign(sign)],
        isPicked: answers[name].includes(code),
        onClick: () => tile.setAttribute("aria-pressed", String(onToggle(name, code))),
      });
      return tile;
    });
  }
  if (name === "transport") {
    const tiles = TASTE_TRANSPORTS.map(({ code, category, sign, label }) => {
      const tile = createTile({
        category, label, art: [createSign(sign)],
        isPicked: answers.transport === code,
        onClick: () => {
          // 고른 것을 다시 누르면 답을 지웁니다.
          const isPicked = tile.getAttribute("aria-pressed") !== "true";
          markPicked(tiles, isPicked ? tile : null);
          onPick("transport", isPicked ? code : "");
        },
      });
      return tile;
    });
    return tiles;
  }
  if (name === "age") {
    const tiles = TASTE_AGES.map(({ code, category, face, label }) => {
      const tile = createTile({
        category, label, art: [createFace(face)], isPicked: answers.ageGroup === code,
        onClick: () => {
          markPicked(tiles, tile);
          onPick("ageGroup", code);
        },
      });
      return tile;
    });
    return tiles;
  }
  if (name === "pace") {
    const tiles = TASTE_PACES.map(({ code, category, face, stops, label, hint }) => {
      const tile = createTile({
        category, label, art: [createFace(face)],
        isPicked: answers.pace === code,
        onClick: () => {
          markPicked(tiles, tile);
          onPick("pace", code);
        },
      });
      const route = element("span", "taste-route");
      route.setAttribute("aria-hidden", "true");
      route.append(...Array.from({ length: stops }, () => element("i")));
      tile.append(element("span", "taste-hint", hint), route);
      return tile;
    });
    return tiles;
  }
  return COURSE_MINUTES.map((minutes) => createTile({
    category: STAY_LOOKS[minutes].category, label: COURSE_LABELS[minutes], art: [createSign(STAY_LOOKS[minutes].sign)],
    isPicked: false, onClick: () => onMinutes(minutes),
  }));
}

/**
 * 입력: 고른 최대 이동 시간(분), 고를 때 할 일.
 * 출력: "한 번에 얼마나 이동할 수 있는지" 고르는 칸.
 * 역할: 이동 방법과 함께 답하도록 같은 화면 아래에 둔다.
 * 호출 예시: panel.append(createTravelMinutes(30, onPick))
 */
function createTravelMinutes(picked, onPick) {
  const group = element("div", "taste-minutes");
  group.setAttribute("role", "group");
  group.setAttribute("aria-labelledby", "taste-minutes-title");
  const title = element("h3", "taste-minutes__title", "한 번에 얼마나 이동해도 괜찮나요?");
  title.id = "taste-minutes-title";
  const choices = element("div", "taste-minutes__choices");
  const buttons = TASTE_TRAVEL_MINUTES.map(({ minutes, label }) => {
    const choice = button("taste-minutes__choice", label, () => {
      markPicked(buttons, choice);
      onPick("maxTravelMinutes", minutes);
    });
    choice.setAttribute("aria-pressed", String(minutes === picked));
    return choice;
  });
  choices.append(...buttons);
  group.append(title, choices);
  return group;
}

/**
 * 입력: 고른 배려 항목 코드 목록.
 * 출력: 건강을 알 수 있는 항목이 들어 있는지 여부.
 * 역할: 따로 동의를 받아야 하는지 정한다.
 * 호출 예시: hasHealthNeed(["child", "knee"]) // true
 */
export function hasHealthNeed(needs) {
  return TASTE_NEEDS.some(({ code, isHealth }) => isHealth && needs.includes(code));
}

/**
 * 입력: 이미 동의했는지, 체크를 바꿨을 때 할 일.
 * 출력: 건강 정보 동의 칸.
 * 역할: 무엇을, 왜, 언제까지 쓰는지와 고르지 않아도 된다는 것을 체크하기 전에 알린다.
 * 호출 예시: panel.append(createHealthConsent(false, onChange))
 */
function createHealthConsent(isAgreed, onChange) {
  const box = element("div", "taste-consent");
  const row = element("div", "consent-row");
  const label = element("label", "consent-check");
  const input = element("input");
  input.type = "checkbox";
  input.checked = isAgreed;
  input.setAttribute("aria-describedby", "taste-consent-copy");
  input.addEventListener("change", () => onChange(input.checked));
  label.append(input, element("span", "", "건강 정보를 쓰는 데 동의합니다. (선택)"));
  const link = element("a", "consent-row__view", "보기");
  Object.assign(link, { href: "/policy/privacy.html", target: "_blank", rel: "noopener" });
  link.setAttribute("aria-label", "개인정보 처리방침 보기");
  row.append(label, link);
  const copy = element("p", "taste-consent__copy", "휠체어, 임신 중, 오래 걷기 힘듦은 건강과 관련된 정보예요. 코스를 맞추는 데만 쓰고, 선택을 풀고 저장하면 지워요. 고르지 않아도 코스를 만들 수 있어요.");
  copy.id = "taste-consent-copy";
  box.append(copy, row);
  return box;
}

/**
 * 입력: 조사 상태(step, isFirst, styles, transport, maxTravelMinutes, ageGroup, needs, healthConsent, pace, isSaving, error)와
 *       고르기·단계 이동·건너뛰기 동작, 문장 틀 번역 함수.
 * 출력: 조사 화면 패널.
 * 역할: 한 화면에 질문 하나만 두고 그림을 눌러 답하게 한다.
 * 호출 예시: layer.append(createTasteSurvey({ survey, t: message, onToggle, onPick, onMinutes, onStep, onSkip }))
 */
export function createTasteSurvey({ survey, t, onToggle, onPick, onMinutes, onStep, onSkip }) {
  const { step } = survey;
  // 처음 온 사람에게는 추천에 꼭 필요한 두 가지만 묻습니다. 나머지는 코스 화면의 "더 맞추기"에서 고릅니다.
  const questions = survey.isFirst ? STEPS.filter((item) => FIRST_STEPS.includes(item.name)) : STEPS;
  const { name, title: question, copy } = questions[step];
  const panel = element("section", "taste-survey__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "taste-survey-title");

  const bar = element("div", "taste-survey__bar");
  const back = button("taste-survey__back", "", () => onStep(step - 1));
  back.setAttribute("aria-label", "이전 질문");
  const backIcon = element("span", "px-icon px-icon--sm", "arrow_back");
  backIcon.setAttribute("aria-hidden", "true");
  back.append(backIcon);
  back.classList.toggle("is-hidden", step === 0);
  back.disabled = step === 0 || survey.isSaving;
  const steps = element("span", "taste-survey__steps");
  steps.setAttribute("role", "img");
  steps.setAttribute("aria-label", t("질문 {count}개 중 {step}번째", { count: questions.length, step: step + 1 }));
  questions.forEach((_step, index) => steps.append(element("i", index <= step ? "is-done" : "")));
  const skip = button("taste-survey__skip", survey.isFirst ? "건너뛰기" : "닫기", onSkip);
  skip.disabled = survey.isSaving;
  bar.append(back, steps, skip);

  const title = element("h2", "taste-survey__title", question);
  title.id = "taste-survey-title";
  title.tabIndex = -1;
  panel.append(bar, title, element("p", "taste-survey__copy", copy));
  if (name === "age" || name === "needs") {
    // 건강과 관련된 답이라 어디에 쓰는지와 답하지 않아도 된다는 것을 고르기 전에 알립니다.
    panel.append(element("p", "taste-survey__privacy", "코스를 맞추는 데만 쓰고 계정에 저장해요. 답하지 않아도 돼요."));
  }

  if (survey.isSaving) {
    const loading = element("p", "taste-survey__loading", "취향에 맞는 길을 찾는 중이에요.");
    loading.setAttribute("role", "status");
    loading.prepend(createFace("default-1"));
    panel.append(loading);
    return panel;
  }

  const needsConsent = () => name === "needs" && hasHealthNeed(survey.needs) && !survey.healthConsent;
  const isBlocked = () => needsConsent() || (name === "styles" && survey.styles.length === 0);
  // 답하지 않아도 되는 질문은 아무것도 고르지 않았을 때 넘어가는 말을 다르게 보여 줍니다.
  const getNextLabel = () => {
    if (name === "needs" && survey.needs.length === 0) {
      return "해당 없어요";
    }
    // 단추가 왜 눌리지 않는지 단추에서 바로 알립니다.
    if (name === "styles" && survey.styles.length === 0) {
      return "하나 이상 골라 주세요";
    }
    if (needsConsent()) {
      return "동의하거나 선택을 풀어 주세요";
    }
    return name === "age" && !survey.ageGroup ? "말하지 않을래요" : "다음";
  };
  const next = button("primary-action taste-survey__next", getNextLabel(), () => onStep(step + 1));
  next.disabled = isBlocked();
  const consent = createHealthConsent(survey.healthConsent, (isAgreed) => {
    onPick("healthConsent", isAgreed);
    syncNext();
  });
  // 이미 번역된 버튼의 글자를 바꾸는 것이라 여기서 화면 언어로 옮깁니다.
  const syncNext = () => {
    next.disabled = isBlocked();
    next.textContent = t(getNextLabel());
    consent.hidden = name !== "needs" || !hasHealthNeed(survey.needs);
  };
  consent.hidden = name !== "needs" || !hasHealthNeed(survey.needs);
  const tiles = element("div", "taste-survey__tiles");
  tiles.dataset.step = name;
  tiles.setAttribute("role", "group");
  tiles.setAttribute("aria-labelledby", "taste-survey-title");
  tiles.append(...createTiles({
    name, answers: survey, onPick, onMinutes,
    onToggle: (field, code) => {
      const isPicked = onToggle(field, code);
      // 건강과 관련된 항목을 모두 풀면 동의도 거둡니다. 다시 고르면 새로 묻습니다.
      if (field === "needs" && !hasHealthNeed(survey.needs) && survey.healthConsent) {
        onPick("healthConsent", false);
        consent.querySelector("input").checked = false;
      }
      syncNext();
      return isPicked;
    },
  }));
  panel.append(tiles, ...(name === "needs" ? [consent] : []));
  if (name === "stay") {
    // 일정을 정하지 못했으면 반나절 코스부터 보여 줍니다. 시간은 코스 화면에서 언제든 바꿉니다.
    panel.append(button("px-button px-button--ghost", "아직 몰라요", () => onMinutes(240)));
  }
  if (name === "transport") {
    panel.append(createTravelMinutes(survey.maxTravelMinutes, onPick));
  }
  if (survey.error) {
    const error = element("p", "taste-survey__error", survey.error);
    error.setAttribute("role", "alert");
    panel.append(error);
  }
  if (name !== "pace" && name !== "stay") {
    panel.append(next);
  }
  return panel;
}
