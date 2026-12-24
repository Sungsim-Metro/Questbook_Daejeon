// @ts-check
// 외국어 화면에서 점원에게 보여 줄 주문 카드를 만듭니다. 큰 글자는 국문 그대로 두고, 고르는 단추만 화면 언어로 돕습니다.
import { element } from "./naver-tools.js";

// 한 메뉴에서 고를 수 있는 가장 많은 수입니다.
const MAX_COUNT = 9;
// 점원에게 함께 전할 말입니다. 둘 가운데 하나만 고릅니다.
const REQUESTS = [
  "먹고 갈게요",
  "포장할게요",
];

/**
 * 입력: 메뉴 이름과 수 목록 [{ name, count }], 함께 전할 말.
 * 출력: 점원이 읽을 국문 문장 목록.
 * 역할: "튀김소보로 2개 주세요."처럼 바로 알아듣는 말로 바꾼다. 고른 것이 없으면 메뉴를 봐 달라는 말만 남긴다.
 * 호출 예시: createOrderLines([{ name: "튀김소보로", count: 2 }], "포장할게요")
 */
export function createOrderLines(picks, request = "") {
  const lines = picks.filter(({ count }) => count > 0).map(({ name, count }) => `${name} ${count}개`);
  return [
    ...(lines.length ? [...lines, "주세요."] : ["안녕하세요. 주문할게요."]),
    ...(request ? [`${request}.`] : []),
  ];
}

/**
 * 입력: 메뉴 목록 [{ name, price }], 값 표기 함수, 문장 번역 함수.
 * 출력: 주문 카드 본문.
 * 역할: 메뉴를 누르면 위의 국문 문장이 바뀐다. 말을 못해도 화면만 보여 주면 주문이 전해진다.
 * 호출 예시: openSheetPanel(sheet, "점원에게 보여주기", "taxi-sheet-title", createOrderCardBody({ menus, formatPrice, t: message }), close)
 */
export function createOrderCardBody({ menus, formatPrice, t }) {
  const body = element("div", "quest-sheet__body taxi-card");
  const board = element("section", "taxi-card__board order-card__board");
  board.lang = "ko";
  board.translate = false;
  // 화면 번역이 이 영역의 국문을 바꾸지 않게 하는 표시입니다. (applyUiLanguage)
  board.dataset.keepKorean = "true";
  const picks = menus.map(({ name }) => ({ name, count: 0 }));
  let request = "";
  const drawBoard = () => board.replaceChildren(
    ...createOrderLines(picks, request).map((line) => element("p", "order-card__line", line)),
  );

  const list = element("ul", "order-card__menus");
  menus.forEach(({ name, price }, index) => {
    const row = element("li", "order-card__menu");
    const text = element("span", "order-card__name");
    const korean = element("strong", "", name);
    korean.lang = "ko";
    korean.dataset.keepKorean = "true";
    text.append(korean);
    const facts = [t(name) === name ? "" : t(name), price > 0 ? formatPrice(price, t) : ""].filter(Boolean).join(" · ");
    if (facts) {
      const line = element("span", "order-card__meaning", facts);
      line.dataset.keepKorean = "true";
      text.append(line);
    }
    const count = element("output", "order-card__count", "0");
    const step = (label, sign, amount) => {
      const button = element("button", "px-button px-button--ghost order-card__step", sign);
      button.type = "button";
      button.setAttribute("aria-label", t(label, { menu: t(name) }));
      button.addEventListener("click", () => {
        picks[index].count = Math.min(MAX_COUNT, Math.max(0, picks[index].count + amount));
        count.textContent = String(picks[index].count);
        drawBoard();
      });
      return button;
    };
    row.append(text, step("{menu} 하나 빼기", "−", -1), count, step("{menu} 하나 더하기", "+", 1));
    list.append(row);
  });

  const requests = element("div", "chip-row");
  const chips = REQUESTS.map((label) => {
    const chip = element("button", "chip-button", label);
    chip.type = "button";
    chip.setAttribute("aria-pressed", "false");
    chip.addEventListener("click", () => {
      request = request === label ? "" : label;
      chips.forEach((other, index) => {
        const isOn = REQUESTS[index] === request;
        other.classList.toggle("is-active", isOn);
        other.setAttribute("aria-pressed", String(isOn));
      });
      drawBoard();
    });
    return chip;
  });
  requests.append(...chips);

  drawBoard();
  body.append(board, element("p", "px-body", "메뉴를 고르고 이 화면을 점원에게 보여 주세요."), list, requests);
  return body;
}
