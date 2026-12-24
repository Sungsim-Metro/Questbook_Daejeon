// @ts-check
// 현장 퀴즈, 시간 맞춰 가기, 도장 걷기 퀘스트의 문제 칸, 도장판, 모아 보기 칸을 만듭니다.
// 정답과 도장은 서버가 확인합니다. 여기서는 받은 값만 보여 줍니다.
import { createSign } from "./pictures.js";

/** 특별한 퀘스트의 종류입니다. key는 서버의 quest.kind와 같고, 순서가 화면에 나오는 순서입니다. */
export const SPECIAL_KINDS = [
  { key: "quiz", label: "문제 맞히기", sign: "pencil" },
  { key: "time", label: "시간 맞추기", sign: "clock" },
  { key: "walk", label: "도장 걷기", sign: "stamp" },
];

/**
 * 입력: 태그 이름, CSS 클래스, 글.
 * 출력: 요소.
 * 역할: 서버의 글을 textContent로만 넣는다.
 * 호출 예시: element("p", "data-note", "불러오는 중이에요.")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 서버가 준 퀘스트.
 * 출력: { kind, radiusMeters, quiz, stamps }. 일반 퀘스트면 kind가 ""이다.
 * 역할: 화면이 쓰는 값만 정해진 모양으로 남긴다.
 * 호출 예시: readSpecialQuest(item.quest).kind === "walk"
 */
export function readSpecialQuest(quest) {
  const kind = SPECIAL_KINDS.some(({ key }) => key === quest?.kind) ? quest.kind : "";
  const choices = Array.isArray(quest?.quiz?.choices) ? quest.quiz.choices.map(String) : [];
  return {
    kind,
    radiusMeters: Number(quest?.radiusMeters) || 100,
    quiz: kind === "quiz" && choices.length > 1 ? { question: String(quest.quiz.question || ""), choices } : null,
    stamps: kind === "walk" && Array.isArray(quest.stamps) ? quest.stamps : [],
  };
}

/**
 * 입력: 화면용 퀘스트, 번역 함수.
 * 출력: 카드에 붙일 한 줄. 일반 퀘스트면 "".
 * 역할: 상세를 열지 않아도 언제 무엇을 하는 퀘스트인지 알게 한다.
 * 호출 예시: describeSpecialQuest(quest, message) === "도장 1/4"
 */
export function describeSpecialQuest(quest, t) {
  if (quest.kind === "quiz") {
    return t("도착해서 문제 하나를 풀어요");
  }
  if (quest.kind === "time") {
    return t("{start}부터 {end}까지 할 수 있어요", { start: quest.openTime, end: quest.closeTime });
  }
  if (quest.kind === "walk") {
    return t("도장 {done}/{total}", { done: quest.stamps.filter(({ stampedAt }) => stampedAt).length, total: quest.stamps.length });
  }
  return "";
}

/**
 * 입력: { quiz, name(라디오 묶음 이름), selected(고른 번호), isLocked, onPick(번호) }.
 * 출력: 문제와 보기 칸.
 * 역할: 키보드와 화면 읽기 프로그램으로도 고를 수 있게 라디오 단추를 쓴다.
 * 호출 예시: work.append(createQuizPanel({ quiz, name: quest.instanceId, selected, isLocked: false, onPick }))
 */
export function createQuizPanel({ quiz, name, selected, isLocked, onPick }) {
  const panel = element("fieldset", "quiz-panel");
  panel.append(element("legend", "quiz-panel__question", quiz.question));
  quiz.choices.forEach((choice, index) => {
    const row = element("label", "quiz-panel__choice");
    const radio = /** @type {HTMLInputElement} */ (element("input"));
    radio.type = "radio";
    radio.name = `quiz-${name}`;
    radio.value = String(index);
    radio.checked = selected === index;
    radio.disabled = isLocked;
    radio.addEventListener("change", () => onPick(index));
    row.append(radio, element("span", "", choice));
    panel.append(row);
  });
  return panel;
}

/**
 * 입력: { stamps, t, createRoute(도장 자리) => 길찾기 링크 또는 null }.
 * 출력: 들를 곳과 받은 도장을 보여 주는 목록.
 * 역할: 어디가 남았는지 보고 바로 길을 찾게 한다.
 * 호출 예시: work.append(createStampPanel({ stamps: quest.stamps, t: message, createRoute }))
 */
export function createStampPanel({ stamps, t, createRoute }) {
  const list = element("ol", "stamp-panel");
  list.setAttribute("aria-label", t("도장판"));
  list.append(...stamps.map((stamp, index) => {
    const isStamped = Boolean(stamp.stampedAt);
    const row = element("li", `stamp-panel__stop${isStamped ? " is-stamped" : ""}`);
    const mark = element("span", "stamp-panel__mark", isStamped ? "" : String(index + 1));
    if (isStamped) {
      mark.append(createSign("stamp"));
    }
    const route = isStamped ? null : createRoute(stamp);
    row.append(mark, element("strong", "stamp-panel__name", stamp.name), route || element("span", "stamp-panel__state", isStamped ? "찍었어요" : ""));
    return row;
  }));
  return list;
}

/**
 * 입력: { quests, selected(고른 종류, 전체면 ""), status(loading | ready | failed), createCard, onSelect(종류), onRetry }.
 * 출력: "색다른 퀘스트" 칸.
 * 역할: 흩어져 있는 특별한 퀘스트를 한자리에서 종류별로 고르게 한다.
 * 호출 예시: links.append(createSpecialSection({ quests, selected: "", status: "ready", createCard, onSelect, onRetry }))
 */
export function createSpecialSection({ quests, selected, status, createCard, onSelect, onRetry }) {
  const section = element("section", "special-section");
  const chips = element("div", "chip-row chip-row--scroll");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "퀘스트 종류");
  chips.append(...[{ key: "", label: "전체", sign: "" }, ...SPECIAL_KINDS].map(({ key, label, sign }) => {
    const chip = /** @type {HTMLButtonElement} */ (element("button", "chip-button"));
    if (sign) {
      const picture = element("span", "chip-button__signs");
      picture.append(createSign(sign));
      chip.append(picture);
    }
    chip.append(element("span", "", label));
    chip.type = "button";
    chip.dataset.specialKind = key || "all";
    chip.classList.toggle("is-active", key === selected);
    chip.setAttribute("aria-pressed", String(key === selected));
    chip.addEventListener("click", () => onSelect(key));
    return chip;
  }));
  section.append(element("h3", "quest-cards__title", "색다른 퀘스트"), chips);
  // 고른 칩이 줄 밖에 있으면 화면에 붙은 뒤 보이는 자리로 넘깁니다.
  requestAnimationFrame(() => {
    const active = /** @type {HTMLElement | null} */ (chips.querySelector(".is-active"));
    if (active) {
      chips.scrollLeft = active.offsetLeft - chips.offsetLeft - (chips.clientWidth - active.offsetWidth) / 2;
    }
  });
  if (status === "failed") {
    const retry = /** @type {HTMLButtonElement} */ (element("button", "px-button px-button--ghost", "다시 시도"));
    retry.type = "button";
    retry.addEventListener("click", onRetry);
    section.append(element("p", "data-note", "색다른 퀘스트를 불러오지 못했어요."), retry);
  } else if (status !== "ready") {
    section.append(element("p", "data-note", "퀘스트를 불러오는 중이에요."));
  } else {
    section.append(...quests.filter(({ kind }) => !selected || kind === selected).map(createCard));
  }
  return section;
}
