// @ts-check
// 심사용 계정으로 들어온 사람에게 핵심 기능을 차례로 보여 주는 "심사 둘러보기"입니다.
// 순서는 공모전에 낸 기능설명서를 따릅니다. 누르면 무엇이 열리는지는 app.js가 정합니다.

/** @typedef {{ id: string, sign: string, title: string, text: string, actions: { id: string, label: string }[] }} ReviewStep */

/** @type {ReviewStep[]} */
export const REVIEW_STEPS = [
  {
    id: "map", sign: "map", title: "주변 퀘스트 찾기",
    text: "지도와 목록에서 종류를 고르고 가까운 퀘스트부터 봐요.",
    actions: [{ id: "map", label: "지도 보기" }, { id: "list", label: "목록 보기" }],
  },
  {
    id: "plan", sign: "planned", title: "계획 모드",
    text: "가고 싶은 곳을 정해 그 둘레의 퀘스트를 미리 보고 저장해요.",
    actions: [{ id: "plan", label: "위치 정하기" }],
  },
  {
    id: "gps", sign: "pin", title: "위치로 방문 인증",
    text: "‘퀘스트 시작’을 누르고 ‘완료 인증’을 눌러요. 심사용 계정은 어디에서나 도착한 것으로 확인해요.",
    actions: [{ id: "gps", label: "퀘스트 열기" }],
  },
  {
    id: "receipt", sign: "receipt", title: "영수증으로 구매 인증",
    text: "퀘스트를 시작한 뒤 ‘심사용 예시 영수증으로 시험하기’를 누르면 영수증 없이도 해 볼 수 있어요.",
    actions: [{ id: "receipt", label: "퀘스트 열기" }],
  },
  {
    id: "collection", sign: "book", title: "꿈돌이 도감과 완료 이력",
    text: "‘심사용 예시’로 적힌 기록은 미리 채워 두었어요. 나머지는 퀘스트를 끝내면 채워져요.",
    actions: [{ id: "collection", label: "도감 보기" }, { id: "records", label: "완료 이력 보기" }],
  },
  {
    id: "voice", sign: "speaker", title: "영어와 음성 안내",
    text: "관광지 상세 화면에서 소개를 영어로 읽고, 음성 안내 단추로 들어요.",
    actions: [{ id: "voice", label: "관광지 열기" }, { id: "english", label: "영어로 바꾸기" }],
  },
];

/**
 * 입력: 태그 이름, 클래스, 글.
 * 출력: 새 요소.
 * 역할: 안내 한 줄을 이루는 요소를 짧게 만든다.
 * 호출 예시: element("strong", "", "계획 모드")
 */
function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 단추를 눌렀을 때 그 기능을 여는 함수.
 * 출력: 심사 둘러보기 시트 본문.
 * 역할: 기능마다 할 일 한 줄과 바로 여는 단추를 보여 준다.
 * 호출 예시: createReviewGuideBody((id) => openReviewStep(id))
 *
 * @param {(id: string) => void} onOpen
 */
export function createReviewGuideBody(onOpen) {
  const body = element("div", "quest-sheet__body review-guide");
  const list = element("ol", "review-guide__list");
  list.append(...REVIEW_STEPS.map(({ sign, title, text, actions }) => {
    const row = element("li", "review-guide__step");
    const picture = document.createElement("img");
    picture.className = "sign";
    picture.src = `/assets/signs/${sign}.svg`;
    picture.alt = "";
    const words = element("div", "review-guide__words");
    const buttons = element("div", "review-guide__actions");
    buttons.append(...actions.map(({ id, label }) => {
      const button = /** @type {HTMLButtonElement} */ (element("button", "px-button px-button--ghost", label));
      button.type = "button";
      button.dataset.reviewStep = id;
      // 같은 이름의 단추가 여럿이라 무엇을 여는지 함께 읽어 줍니다.
      button.setAttribute("aria-description", title);
      button.addEventListener("click", () => onOpen(id));
      return button;
    }));
    words.append(element("strong", "", title), element("p", "", text), buttons);
    row.append(picture, words);
    return row;
  }));
  body.append(
    element("p", "px-body", "핵심 기능을 하나씩 바로 열어 볼 수 있어요. 순서와 상관없이 골라 보세요."),
    list,
    element("p", "data-note", "닫은 뒤에는 맨 위 ‘메뉴’나 ‘내 정보’의 ‘심사 둘러보기’에서 다시 열어요."),
  );
  return body;
}
