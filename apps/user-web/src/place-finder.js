// 장소 검색 창입니다. 같은 검색으로 "추천받을 기준 장소"를 정하거나 "장소 찾기"을 저장합니다.
// 어떤 장소가 있는지, 고른 뒤의 일은 app.js가 함수로 넘겨줍니다.

import { createPlaceRow } from "./place-picker.js";
import { createRemoteSearch, createSearchRetry, suggestPlaces, toSearchKey } from "./place-search.js";
import { createSign } from "./pictures.js";

// 이름이 같고 이만큼 가까우면 같은 곳으로 봅니다. 위도와 경도의 차이이며 약 100m입니다.
const SAME_SPOT_DEGREES = 0.001;

// 검색의 두 가지 쓰임입니다.
const FINDER_MODES = [
  { key: "base", label: "기준 위치", sign: "flag" },
  { key: "wish", label: "장소 찾기", sign: "heart" },
];

/**
 * 입력: 태그 이름, CSS 클래스, 글.
 * 출력: DOM 요소.
 * 역할: 이 파일의 요소를 짧게 만든다.
 * 호출 예시: element("p", "data-note", "찾는 중이에요.")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 이미 보여 줄 장소와 서버에서 더 찾은 장소.
 * 출력: 앞 목록에 없는 장소만 남긴 뒤 목록.
 * 역할: 관광지 목록과 가게 자료에 모두 있는 곳이 두 번 나오지 않게 한다.
 * 호출 예시: [...places, ...dropKnownPlaces(places, found)]
 */
export function dropKnownPlaces(places, found) {
  // 관광공사는 "성심당", 네이버는 "성심당 본점"처럼 본점을 다르게 적습니다.
  const nameOf = (place) => toSearchKey(place.placeNameKo).replace(/본점$/, "");
  const isSameSpot = (left, right) => (left.roadAddress && right.roadAddress && left.roadAddress.startsWith(right.roadAddress))
    || (Math.abs(left.placeLatitude - right.placeLatitude) < SAME_SPOT_DEGREES
      && Math.abs(left.placeLongitude - right.placeLongitude) < SAME_SPOT_DEGREES);
  return found.reduce((kept, place) => (
    [...places, ...kept].some((known) =>
      nameOf(known) === nameOf(place) && isSameSpot(known, place))
      ? kept
      : [...kept, place]
  ), []);
}

/**
 * 입력: {
 *   mode: "base" | "wish", onMode(mode): 쓰임이 바뀌었을 때 할 일,
 *   query: 처음부터 적어 둘 검색어(없으면 ""), onQuery(query): 검색어가 바뀌었을 때 할 일,
 *   findPlaces(query): 받아 둔 장소에서 찾은 목록, allPlaces(): 비슷한 이름을 권할 때 볼 전체 장소,
 *   findMore(query): 서버에서 더 찾은 { stores: 가맹점, shops: 네이버 결과 }의 Promise, createIdle(mode): 아무것도 적지 않았을 때 보여 줄 요소,
 *   onPick(place, mode): 줄을 눌렀을 때 할 일, createButtons(place): 저장과 일정에 넣기 단추,
 *   createThumb(place), describe(place), t: 문장 틀 번역 함수,
 * }.
 * 출력: { body, refresh }. refresh()는 장소 자료가 늦게 왔을 때 결과만 다시 그린다.
 * 역할: 적는 대로 찾고, 맞는 이름이 없으면 짐작되는 장소를 권한다.
 * 호출 예시: openSheetPanel(sheet, "어디로 갈까요?", id, createPlaceFinder(options).body, close)
 */
export function createPlaceFinder(options) {
  const { onMode, onQuery, findPlaces, allPlaces, findMore, createIdle, onPick, createButtons, createThumb, describe, t } = options;
  let { mode } = options;
  let query = options.query || "";
  const remote = createRemoteSearch(findMore, () => render());

  const body = element("div", "quest-sheet__body place-finder");
  const tabs = element("div", "segments");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "검색으로 할 일");
  const search = element("label", "place-picker__search");
  const icon = element("span", "px-icon px-icon--sm", "search");
  icon.setAttribute("aria-hidden", "true");
  const input = element("input");
  input.type = "search";
  input.maxLength = 40;
  input.autocomplete = "off";
  input.placeholder = "장소 이름이나 주소";
  input.setAttribute("aria-label", "장소 이름이나 주소");
  input.enterKeyHint = "search";
  input.value = query;
  search.append(icon, input);
  const results = element("div", "place-finder__results");
  results.setAttribute("aria-live", "polite");

  const createRow = (place) => createPlaceRow({
    name: place.placeName,
    thumb: createThumb(place),
    detail: describe(place),
    onOpen: () => onPick(place, mode),
    buttons: mode === "wish" ? createButtons(place) : [],
  });

  const render = () => {
    [...tabs.children].forEach((tab) => {
      const isActive = tab.dataset.mode === mode;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-pressed", String(isActive));
    });
    if (!query) {
      results.replaceChildren(createIdle(mode));
      return;
    }
    const { status, found } = remote.result;
    const known = findPlaces(query);
    const stores = dropKnownPlaces(known, found?.stores || []);
    // 네이버 결과는 약관에 따라 다른 결과와 섞지 않고 따로 묶어 받은 순서대로 보여 줍니다.
    const shops = dropKnownPlaces(known, found?.shops || []);
    const nodes = [...known, ...dropKnownPlaces(shops, stores)].map(createRow);
    if (status === "loading") {
      nodes.push(element("p", "data-note", "찾는 중이에요."));
    }
    // 적은 말이 이름에 들어간 곳이 하나도 없으면 짐작되는 곳을 먼저 권합니다.
    const key = toSearchKey(query);
    const isFound = known.length > 0 || [...stores, ...shops].some((place) => toSearchKey(place.placeNameKo).includes(key));
    if (!isFound && status !== "loading") {
      const suggestions = suggestPlaces(allPlaces(), query);
      if (suggestions.length > 0) {
        nodes.push(element("h3", "section-title", "혹시 이 장소를 찾으시나요?"), ...suggestions.map(createRow));
      }
    }
    if (shops.length > 0) {
      nodes.push(element("h3", "section-title", "네이버에서 찾은 곳"), ...shops.map(createRow));
    }
    if (nodes.length === 0) {
      nodes.push(element("p", "data-note", status === "failed"
        ? "인터넷이 불안정해 더 찾지 못했어요."
        : query.length < 2 ? "두 글자부터 찾을 수 있어요." : "비슷한 이름도 찾지 못했어요. 주소로도 찾을 수 있어요."));
    }
    if (status === "failed") {
      if (known.length + shops.length > 0) {
        // 앱 안에서 찾은 곳만 보여 줄 때도 덜 찾았다는 것을 알립니다.
        nodes.push(element("p", "data-note", "인터넷이 불안정해 더 찾지 못했어요."));
      }
      nodes.push(createSearchRetry(() => remote.retry(query)));
    }
    results.replaceChildren(...nodes);
  };

  FINDER_MODES.forEach(({ key, label, sign }) => {
    const tab = element("button", "segment");
    tab.type = "button";
    tab.dataset.mode = key;
    tab.append(createSign(sign), element("span", "", t(label)));
    tab.addEventListener("click", () => {
      mode = key;
      onMode(mode);
      render();
    });
    tabs.append(tab);
  });
  input.addEventListener("input", () => {
    query = input.value.trim();
    onQuery(query);
    remote.type(query);
    render();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      remote.searchNow(query);
      // 결과를 가린 키보드를 내립니다.
      input.blur();
    }
  });

  if (query) remote.retry(query);
  else render();
  body.append(tabs, search, results);
  return { body, refresh: render };
}
