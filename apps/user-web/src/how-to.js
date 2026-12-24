// @ts-check
// 앱을 쓰는 방법을 언제든 다시 볼 수 있게 모은 화면입니다. 처음부터 끝까지의 순서와, 막히기 쉬운 곳의 답을 적습니다.
// 단추 이름을 적을 때는 화면에 보이는 이름을 그대로 씁니다.
import { createSign } from "./pictures.js";

/** 퀘스트 하나를 끝내기까지의 순서입니다. */
export const HOW_TO_STEPS = [
  { sign: "map", title: "가고 싶은 곳을 골라요", text: "홈이나 퀘스트에서 카드를 누르면 할 일과 가는 시간이 나와요." },
  { sign: "quest", title: "‘퀘스트 시작’을 눌러요", text: "가기 전에 미리 눌러도 돼요. 마음이 바뀌면 그만둘 수 있어요." },
  { sign: "pin", title: "도착해서 ‘완료 인증’을 눌러요", text: "장소에서 100m 안이면 내 위치로 확인해요." },
  { sign: "stamp", title: "경험치와 새 친구를 받아요", text: "레벨이 오르고, 만난 꿈돌이는 도감에 모여요." },
];

/** 자주 막히는 곳과 답입니다. */
export const HOW_TO_QUESTIONS = [
  {
    question: "완료 인증이 안 돼요",
    answer: "장소에서 100m 안인지 보고, 하늘이 보이는 곳에서 다시 눌러 주세요. 위치를 꺼 두었으면 브라우저 설정에서 이 사이트의 위치를 허용해 주세요.",
  },
  {
    question: "대전에 없어도 볼 수 있나요?",
    answer: "네. 맨 위 메뉴에서 ‘계획 모드’를 고르면 원하는 곳과 날짜로 미리 둘러볼 수 있어요. 완료 인증만 그곳에 가서 해요.",
  },
  {
    question: "위치 말고 다른 인증도 있나요?",
    answer: "사진 올리기, 퀴즈 풀기, 도장 모으기, 영수증으로 확인하는 퀘스트도 있어요. 카드를 누르면 무엇을 해야 하는지 나와요.",
  },
  {
    question: "꿈돌이는 어떻게 만나나요?",
    answer: "같은 종류의 서로 다른 퀘스트를 끝낼수록 새 친구를 만나요. 도감에서 꿈돌이를 누르면 조건이 나와요.",
  },
  {
    question: "로그인하지 않으면 기록이 사라지나요?",
    answer: "이 기기에서는 그대로 남아요. 브라우저 기록을 지우면 찾을 수 없으니, 오래 쓰려면 ‘내 정보’의 ‘계정과 로그인’에서 아이디를 만들어 주세요.",
  },
];

/**
 * 입력: 태그명, 클래스, 글.
 * 출력: DOM 요소.
 * 역할: 글을 textContent로만 넣어 요소를 만든다.
 * 호출 예시: element("p", "data-note", "안내")
 *
 * @param {string} tagName
 * @param {string} [className]
 * @param {string} [text]
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 인증에서 막혀 열었는지 여부, 퀘스트를 고르러 갈 때와 화면 안내를 다시 볼 때 부를 함수.
 * 출력: 이용 방법 시트 본문.
 * 역할: 순서를 먼저 보여 주고, 막히기 쉬운 물음은 접어 둔다. 인증에서 막혀 왔으면 그 답을 펴 둔다.
 * 호출 예시: openSheetPanel(sheet, "이용 방법", "travel-help-title", createHowToBody({ onStart, onReplay }), closeTravelHelp)
 *
 * @param {{ isStuck?: boolean, onStart: () => void, onReplay: () => void }} options
 */
export function createHowToBody({ isStuck = false, onStart, onReplay }) {
  const steps = element("ol", "how-to__steps");
  steps.append(...HOW_TO_STEPS.map(({ sign, title, text }) => {
    const step = element("li", "how-to__step");
    const words = element("div", "how-to__words");
    words.append(element("strong", "", title), element("span", "", text));
    step.append(createSign(sign), words);
    return step;
  }));

  const questions = element("section", "help-section");
  questions.append(element("h3", "section-title", "자주 묻는 것"), ...HOW_TO_QUESTIONS.map(({ question, answer }, index) => {
    const item = /** @type {HTMLDetailsElement} */ (element("details", "how-to__question"));
    item.open = isStuck && index === 0;
    item.append(element("summary", "", question), element("p", "", answer));
    return item;
  }));

  const start = /** @type {HTMLButtonElement} */ (element("button", "px-button px-button--primary", "퀘스트 고르러 가기"));
  start.type = "button";
  start.addEventListener("click", onStart);
  const replay = /** @type {HTMLButtonElement} */ (element("button", "px-button px-button--ghost", "화면 안내 다시 보기"));
  replay.type = "button";
  replay.addEventListener("click", onReplay);
  const actions = element("div", "how-to__actions");
  actions.append(start, replay);

  const body = element("div", "quest-sheet__body how-to");
  // 인증에서 막혀 온 사람은 순서보다 답을 먼저 봅니다.
  body.append(...(isStuck ? [questions, steps] : [steps, questions]), actions);
  return body;
}
