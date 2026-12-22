// 온통대전(대전 지역화폐) 가맹점 표시, 지도 표식, 안내, 필터를 만듭니다.
// 어느 곳이 가맹점인지는 서버가 대전시 목록과 이름·주소를 대조해 정합니다. 여기서는 받은 값만 보여 줍니다.

// 가맹점 정보의 출처입니다. 이용허락범위 제한은 없지만 기준일을 알 수 있게 함께 보여 줍니다.
const SOURCE_NOTE = "대전광역시 온통대전 가맹점 목록 {date} 기준이에요. 그 뒤로 바뀌었을 수 있으니 결제 전에 매장에서 확인해 주세요.";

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
 * 출력: 가맹점 자료 기준일(YYYY-MM-DD). 가맹점이 아니면 "".
 * 역할: 형식이 맞는 값만 가맹점으로 인정한다.
 * 호출 예시: readOntongDate({ ontongAsOf: "2026-11-06" }) === "2026-11-06"
 */
export function readOntongDate(place) {
  const value = String(place?.ontongAsOf || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

/**
 * 입력: 퀘스트 목록과 필터 켜짐 여부.
 * 출력: 보여 줄 퀘스트 목록.
 * 역할: 필터가 켜지면 가맹점만 남긴다.
 * 호출 예시: const visible = filterOntong(quests, true)
 */
export function filterOntong(quests, isOn) {
  return isOn ? quests.filter((quest) => quest.ontongAsOf) : quests;
}

/**
 * 입력: 퀘스트.
 * 출력: 카드에 붙일 표시. 가맹점이 아니면 null.
 * 역할: 목록에서 온통대전을 쓸 수 있는 가게를 바로 알아보게 한다.
 * 호출 예시: const tag = createOntongTag(quest)
 */
export function createOntongTag(quest) {
  return quest.ontongAsOf ? element("span", "px-tag ontong-tag", "온통대전 사용 가능") : null;
}

/**
 * 입력: 퀘스트와 숫자·날짜를 끼운 문장을 화면 언어로 바꾸는 함수.
 * 출력: 상세 시트의 안내 상자. 가맹점이 아니면 null.
 * 역할: 온통대전이 무엇인지와 자료 기준일을 함께 알려 헛걸음을 줄인다.
 * 호출 예시: const panel = createOntongPanel(quest, message)
 */
export function createOntongPanel(quest, t) {
  if (!quest.ontongAsOf) {
    return null;
  }
  const panel = element("section", "px-panel ontong-panel");
  panel.append(
    createOntongTag(quest),
    element("p", "px-body", "온통대전은 대전에서 쓰는 지역화폐 카드예요. 이 가게에서 쓸 수 있어요."),
    element("p", "data-note", t(SOURCE_NOTE, { date: quest.ontongAsOf })),
  );
  return panel;
}

/**
 * 입력: 퀘스트.
 * 출력: 간단 지도 핀에 얹을 표식. 가맹점이 아니면 null.
 * 역할: 핀 그림은 그대로 두고 왼쪽 위에 작은 표식만 더한다.
 * 호출 예시: const pin = createOntongPin(quest)
 */
export function createOntongPin(quest) {
  if (!quest.ontongAsOf) {
    return null;
  }
  const pin = element("span", "ontong-pin", "₩");
  pin.setAttribute("aria-hidden", "true");
  return pin;
}

/**
 * 입력: 네이버 지도 마커 아이콘과 퀘스트.
 * 출력: 가맹점이면 표식을 더한 아이콘, 아니면 받은 아이콘.
 * 역할: 마커 마크업을 만드는 코드를 건드리지 않고 표식을 얹는다.
 * 호출 예시: icon: withOntongPin(buildNaverPlaceMarkerIcon(place, false, null), place)
 */
export function withOntongPin(icon, quest) {
  const pin = createOntongPin(quest);
  return pin ? { ...icon, content: icon.content.replace("</button>", `${pin.outerHTML}</button>`) } : icon;
}

/**
 * 입력: 필터 영역, 전체 퀘스트, 필터 켜짐 여부.
 * 출력: 없음.
 * 역할: 주변에 가맹점이 없으면 필터를 숨기고, 켜져 있으면 끌 수 있도록 남긴다.
 * 호출 예시: syncOntongFilter(select("#ontong-filter"), state.recommendations, state.questsOntongOnly)
 */
export function syncOntongFilter(section, quests, isOn) {
  if (!section) {
    return;
  }
  section.hidden = !isOn && !quests.some((quest) => quest.ontongAsOf);
  section.querySelectorAll("[data-ontong-only]").forEach((button) => {
    const isActive = (button.dataset.ontongOnly === "true") === isOn;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}
