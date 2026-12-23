// 처음 시작할 때 한 번 묻는 취향 조사 화면입니다. 그림을 눌러 답하면 그 답으로 추천 코스를 만듭니다.
// 상태 저장과 통신은 app.js가 맡고, 여기서는 받은 값으로 요소만 만듭니다.
import { createCategoryIcon, createCategoryTile, createSign } from "./pictures.js";
import { COURSE_LABELS, COURSE_MINUTES } from "./tourist-tools.js";

// 서버가 관심사로 저장하는 6개 카테고리입니다. 색과 그림은 pictures.js가 정하고, icons는 함께 보여 줄 그림입니다.
export const TASTE_CATEGORIES = [
  { code: "market", icons: ["bread", "noodle", "market"], label: "빵·맛집·시장" },
  { code: "nature", icons: ["nature"], label: "자연·산책" },
  { code: "science", icons: ["science"], label: "과학·우주" },
  { code: "downtown", icons: ["downtown"], label: "원도심·역사" },
  { code: "nightview", icons: ["nightview"], label: "전망·야경" },
  { code: "mobility", icons: ["mobility", "sport"], label: "타슈·레저" },
];

// 여행 속도입니다. code는 서버가 저장하는 값이고, stops는 하루에 도는 곳의 수를 점으로 보여 줍니다.
export const TASTE_PACES = [
  { code: "여유롭게", category: "spa", face: "spa_lv1", stops: 2, label: "여유롭게", hint: "적게 돌고 오래 머물러요" },
  { code: "보통", category: "nature", face: "default-1", stops: 4, label: "적당히", hint: "쉬엄쉬엄 둘러봐요" },
  { code: "알차게", category: "festival", face: "tashu_lv1", stops: 6, label: "알차게", hint: "되도록 많이 돌아요" },
];

const STEP_TITLES = ["무엇을 좋아하세요?", "어떻게 다닐까요?", "시간이 얼마나 있나요?"];
const STEP_COPY = ["여러 개 골라도 돼요", "하나만 골라 주세요", "고르면 바로 코스를 만들어요"];
// 남은 시간(분)마다 쓰는 시계 그림과 색입니다.
const HOUR_LOOKS = {
  60: { sign: "hours-1", category: "spa" }, 120: { sign: "hours-2", category: "nature" },
  240: { sign: "hours-half", category: "festival" }, 480: { sign: "hours-day", category: "noodle" },
};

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
 * 입력: 지금까지의 답(categories, pace)과 답이 바뀔 때 할 일.
 * 출력: 단계별 선택 버튼 목록.
 * 역할: 좋아하는 것은 여러 개를 켜고 끄고, 속도와 시간은 누르면 바로 다음으로 넘어간다.
 * 호출 예시: createTiles({ step: 0, answers, onToggle, onPace, onMinutes })
 */
function createTiles({ step, answers, onToggle, onPace, onMinutes }) {
  if (step === 0) {
    return TASTE_CATEGORIES.map(({ code, icons, label }) => {
      const tile = createTile({
        category: code, label, art: icons.map(createCategoryIcon),
        isPicked: answers.categories.includes(code),
        onClick: () => tile.setAttribute("aria-pressed", String(onToggle(code))),
      });
      return tile;
    });
  }
  if (step === 1) {
    return TASTE_PACES.map(({ code, category, face, stops, label, hint }) => {
      const tile = createTile({
        category, label, art: [createFace(face)],
        isPicked: answers.pace === code, onClick: () => onPace(code),
      });
      const route = element("span", "taste-route");
      route.setAttribute("aria-hidden", "true");
      route.append(...Array.from({ length: stops }, () => element("i")));
      tile.append(element("span", "taste-hint", hint), route);
      return tile;
    });
  }
  return COURSE_MINUTES.map((minutes) => createTile({
    category: HOUR_LOOKS[minutes].category, label: COURSE_LABELS[minutes], art: [createSign(HOUR_LOOKS[minutes].sign)],
    isPicked: false, onClick: () => onMinutes(minutes),
  }));
}

/**
 * 입력: 조사 상태(step, isFirst, categories, pace, isSaving, error)와 단계 이동·선택·건너뛰기 동작, 문장 틀 번역 함수.
 * 출력: 조사 화면 패널.
 * 역할: 한 화면에 질문 하나만 두고 그림을 눌러 답하게 한다.
 * 호출 예시: layer.append(createTasteSurvey({ survey, t: message, onToggle, onPace, onMinutes, onStep, onSkip }))
 */
export function createTasteSurvey({ survey, t, onToggle, onPace, onMinutes, onStep, onSkip }) {
  const { step } = survey;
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
  steps.setAttribute("aria-label", t("질문 {count}개 중 {step}번째", { count: STEP_TITLES.length, step: step + 1 }));
  STEP_TITLES.forEach((_title, index) => steps.append(element("i", index <= step ? "is-done" : "")));
  const skip = button("taste-survey__skip", survey.isFirst ? "건너뛰기" : "닫기", onSkip);
  skip.disabled = survey.isSaving;
  bar.append(back, steps, skip);

  const title = element("h2", "taste-survey__title", STEP_TITLES[step]);
  title.id = "taste-survey-title";
  title.tabIndex = -1;
  panel.append(bar, title, element("p", "taste-survey__copy", STEP_COPY[step]));

  if (survey.isSaving) {
    const loading = element("p", "taste-survey__loading", "취향에 맞는 길을 찾는 중이에요.");
    loading.setAttribute("role", "status");
    loading.prepend(createFace("default-1"));
    panel.append(loading);
    return panel;
  }

  const next = button("primary-action taste-survey__next", "다음", () => onStep(step + 1));
  next.disabled = survey.categories.length === 0;
  const tiles = element("div", "taste-survey__tiles");
  tiles.dataset.step = String(step);
  tiles.setAttribute("role", "group");
  tiles.setAttribute("aria-labelledby", "taste-survey-title");
  tiles.append(...createTiles({
    step, answers: survey, onPace, onMinutes,
    onToggle: (code) => {
      const isPicked = onToggle(code);
      next.disabled = survey.categories.length === 0;
      return isPicked;
    },
  }));
  panel.append(tiles);
  if (survey.error) {
    const error = element("p", "taste-survey__error", survey.error);
    error.setAttribute("role", "alert");
    panel.append(error);
  }
  if (step === 0) {
    panel.append(next);
  }
  return panel;
}
