// 가게에서 쓸 수 있는 결제 수단(온통대전, 온누리상품권)의 표시, 지도 표식, 안내, 필터를 만듭니다.
// 어느 곳에서 쓸 수 있는지는 서버가 공식 가맹점 목록과 이름·주소를 대조해 정합니다. 여기서는 받은 값만 보여 줍니다.

/**
 * 결제 수단 목록입니다. 화면에 나오는 순서이기도 합니다.
 * key는 place.paymentMethods 값, mark는 핀과 태그에 쓰는 한 글자입니다.
 * 수단을 더하려면 여기와 ontong.css의 색, 번역 사전만 고치면 됩니다.
 */
export const PAYMENT_METHODS = [
  {
    key: "ontong",
    label: "온통대전",
    mark: "온",
    tag: "온통대전 사용 가능",
    about: "온통대전은 대전에서 쓰는 지역화폐 카드예요. 이 가게에서 쓸 수 있어요.",
    // 출처의 이용허락범위 제한은 없지만 기준일을 알 수 있게 함께 보여 줍니다.
    source: "대전광역시 온통대전 가맹점 목록 {date} 기준이에요. 그 뒤로 바뀌었을 수 있으니 결제 전에 매장에서 확인해 주세요.",
  },
  {
    key: "onnuri",
    label: "온누리상품권",
    mark: "누",
    tag: "온누리상품권 사용 가능",
    about: "온누리상품권은 전통시장과 상점가 가맹점에서 쓰는 상품권이에요.",
    source: "소상공인시장진흥공단 온누리상품권 가맹점 목록 {date} 기준이에요. 그 뒤로 바뀌었을 수 있으니 결제 전에 매장에서 확인해 주세요.",
  },
];

// 필터에서 결제 수단 대신 고르는 전통시장·상점가 값입니다.
export const MARKET_FILTER = "market";
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 글자를 textContent로만 넣는다.
 * 호출 예시: element("p", "data-note", "안내")
 */
function element(tagName, className, text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 서버가 준 장소 객체.
 * 출력: 퀘스트에 펼쳐 넣을 { paymentMethods, paymentDetails }.
 * 역할: 아는 수단이고 기준일 형식이 맞는 값만 남긴다.
 * 호출 예시: { ...readPayments(place) }
 */
export function readPayments(place) {
  const received = Array.isArray(place?.paymentMethods) ? place.paymentMethods : [];
  const paymentDetails = {};
  for (const { key } of PAYMENT_METHODS) {
    const detail = place?.paymentDetails?.[key];
    if (received.includes(key) && DATE_PATTERN.test(String(detail?.asOf || ""))) {
      paymentDetails[key] = detail;
    }
  }
  return { paymentMethods: Object.keys(paymentDetails), paymentDetails };
}

/**
 * 입력: 퀘스트.
 * 출력: 시장·상점가 안에서 온누리상품권을 받는 가게 수. 시장이 아니면 0.
 * 역할: 가게 한 곳과 시장 전체를 구분한다.
 * 호출 예시: getMarketMerchants(quest) > 0
 */
export function getMarketMerchants(quest) {
  const count = Number(quest.paymentDetails?.onnuri?.marketMerchants);
  return Number.isInteger(count) && count > 0 ? count : 0;
}

/**
 * 입력: 퀘스트 목록과 필터 값("" 전체, 결제 수단 key, MARKET_FILTER).
 * 출력: 보여 줄 퀘스트 목록.
 * 역할: 고른 수단을 쓸 수 있는 곳이나 시장만 남긴다.
 * 호출 예시: const visible = filterPayment(quests, "onnuri")
 */
export function filterPayment(quests, filter) {
  if (!filter) {
    return quests;
  }
  return quests.filter((quest) => (
    filter === MARKET_FILTER ? getMarketMerchants(quest) > 0 : Boolean(quest.paymentMethods?.includes(filter))
  ));
}

/**
 * 입력: 결제 수단.
 * 출력: 한 글자 표식.
 * 역할: 태그와 핀이 같은 모양을 쓰게 한다. 글자는 태그에도 있으므로 읽어 주지 않는다.
 * 호출 예시: const mark = createMark(PAYMENT_METHODS[0])
 */
function createMark({ key, mark }) {
  const node = element("span", `pay-mark pay-mark--${key}`, mark);
  node.setAttribute("aria-hidden", "true");
  return node;
}

/**
 * 입력: 퀘스트.
 * 출력: 쓸 수 있는 결제 수단 정보 목록.
 * 역할: 화면마다 같은 순서로 보여 준다.
 * 호출 예시: getMethods(quest).map(createMark)
 */
function getMethods(quest) {
  return PAYMENT_METHODS.filter(({ key }) => quest.paymentMethods?.includes(key));
}

/**
 * 입력: 결제 수단.
 * 출력: 표식과 문구가 든 태그.
 * 역할: 색만으로 구분하지 않도록 글자를 함께 쓴다.
 * 호출 예시: const tag = createMethodTag(PAYMENT_METHODS[0])
 */
function createMethodTag(method) {
  const tag = element("span", "px-tag pay-tag");
  tag.append(createMark(method), element("span", "", method.tag));
  return tag;
}

/**
 * 입력: 퀘스트.
 * 출력: 카드에 붙일 태그 묶음. 쓸 수 있는 수단이 없으면 null.
 * 역할: 목록에서 어떤 결제 수단을 쓸 수 있는지 바로 알아보게 한다.
 * 호출 예시: const tags = createOntongTag(quest)
 */
export function createOntongTag(quest) {
  const methods = getMethods(quest);
  if (!methods.length) {
    return null;
  }
  const tags = element("span", "pay-tags");
  if (getMarketMerchants(quest)) {
    tags.append(element("span", "px-tag pay-tag pay-tag--market", "전통시장·상점가"));
  }
  tags.append(...methods.map(createMethodTag));
  return tags;
}

/**
 * 입력: 온누리상품권 대조 정보와 번역 함수.
 * 출력: 받는 상품권 형태와 시장 안 가맹점 수를 알리는 문장 목록.
 * 역할: 종이만 받는 가게에 디지털 상품권을 들고 가는 일을 막는다.
 * 호출 예시: describeOnnuri({ paper: true, digital: false }, message)
 */
export function describeOnnuri(detail, t) {
  const count = getMarketMerchants({ paymentDetails: { onnuri: detail } });
  if (count) {
    return [t("이곳에는 온누리상품권을 받는 가게가 {count}곳 있어요. 받지 않는 가게도 있으니 가게마다 확인해 주세요.", { count })];
  }
  if (detail.paper && detail.digital) {
    return ["이 가게는 종이와 디지털 상품권을 모두 받아요."];
  }
  return [detail.digital ? "이 가게는 디지털 상품권만 받아요." : "이 가게는 종이 상품권만 받아요."];
}

/**
 * 입력: 퀘스트와 숫자·날짜를 끼운 문장을 화면 언어로 바꾸는 함수.
 * 출력: 상세 시트의 안내 상자. 쓸 수 있는 수단이 없으면 null.
 * 역할: 각 결제 수단이 무엇인지와 자료 기준일을 함께 알려 헛걸음을 줄인다.
 * 호출 예시: const panel = createOntongPanel(quest, message)
 */
export function createOntongPanel(quest, t) {
  const methods = getMethods(quest);
  if (!methods.length) {
    return null;
  }
  const panel = element("section", "px-panel ontong-panel");
  for (const method of methods) {
    const detail = quest.paymentDetails[method.key];
    const lines = method.key === "onnuri" ? [method.about, ...describeOnnuri(detail, t)] : [method.about];
    panel.append(
      createMethodTag(method),
      ...lines.map((line) => element("p", "px-body", line)),
      element("p", "data-note", t(method.source, { date: detail.asOf })),
    );
  }
  return panel;
}

/**
 * 입력: 퀘스트.
 * 출력: 지도 핀에 얹을 표식 묶음. 쓸 수 있는 수단이 없으면 null.
 * 역할: 핀 그림은 그대로 두고 왼쪽 위에 '온', '누' 글자만 더한다.
 * 호출 예시: const pin = createOntongPin(quest)
 */
export function createOntongPin(quest) {
  const methods = getMethods(quest);
  if (!methods.length) {
    return null;
  }
  const pin = element("span", "ontong-pin");
  pin.setAttribute("aria-hidden", "true");
  pin.append(...methods.map(createMark));
  return pin;
}

/**
 * 입력: 네이버 지도 마커 아이콘과 퀘스트.
 * 출력: 쓸 수 있는 수단이 있으면 표식을 더한 아이콘, 아니면 받은 아이콘.
 * 역할: 마커 마크업을 만드는 코드를 건드리지 않고 표식을 얹는다.
 * 호출 예시: icon: withOntongPin(buildNaverPlaceMarkerIcon(place, false, null), place)
 */
export function withOntongPin(icon, quest) {
  const pin = createOntongPin(quest);
  return pin ? { ...icon, content: icon.content.replace("</button>", `${pin.outerHTML}</button>`) } : icon;
}

/**
 * 입력: 전체 퀘스트와 지금 고른 필터 값.
 * 출력: 고를 수 있는 필터 [{ key, label }].
 * 역할: 주변에 없는 선택지는 빼고, 고른 것은 끌 수 있도록 남긴다.
 * 호출 예시: getPaymentFilters(state.recommendations, state.questsPayment)
 */
export function getPaymentFilters(quests, selected) {
  return [...PAYMENT_METHODS, { key: MARKET_FILTER, label: "전통시장·상점가" }]
    .filter(({ key }) => key === selected || filterPayment(quests, key).length > 0)
    .map(({ key, label }) => ({ key, label }));
}

/**
 * 입력: 필터 영역, 전체 퀘스트, 고른 필터 값, 고를 때 부를 함수.
 * 출력: 없음.
 * 역할: 고를 것이 없으면 필터를 숨긴다. 선택지가 그대로면 버튼을 다시 만들지 않아 초점이 유지된다.
 * 호출 예시: syncPaymentFilter(section, state.recommendations, state.questsPayment, onSelect)
 */
export function syncPaymentFilter(section, quests, selected, onSelect) {
  if (!section) {
    return;
  }
  const filters = getPaymentFilters(quests, selected);
  section.hidden = filters.length === 0;
  const signature = filters.map(({ key }) => key).join(",");
  const row = section.querySelector(".chip-row");
  if (row.dataset.filters !== signature) {
    row.dataset.filters = signature;
    section.querySelector(".section-title").textContent = "쓸 수 있는 상품권";
    section.setAttribute("aria-label", "쓸 수 있는 상품권");
    row.setAttribute("aria-label", "쓸 수 있는 상품권");
    row.replaceChildren(...[{ key: "", label: "전체" }, ...filters].map(({ key, label }) => {
      const button = element("button", "chip-button", label);
      button.type = "button";
      button.dataset.paymentFilter = key;
      button.addEventListener("click", () => onSelect(key));
      return button;
    }));
  }
  row.querySelectorAll("[data-payment-filter]").forEach((button) => {
    const isActive = button.dataset.paymentFilter === selected;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}
