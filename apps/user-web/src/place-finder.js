// 장소 검색 창입니다. 같은 검색으로 "추천받을 기준 장소"를 정하거나 "가고 싶은 곳"을 저장합니다.
// 어떤 장소가 있는지, 고른 뒤의 일은 app.js가 함수로 넘겨줍니다.

import { createPlaceRow } from "./place-picker.js";
import { suggestPlaces, toSearchKey } from "./place-search.js";
import { createSign } from "./pictures.js";

// 글자를 멈춘 뒤 서버에서 찾기까지 기다리는 시간(ms)입니다.
const SEARCH_DELAY = 350;
// 이보다 짧은 말은 결과가 너무 많아 서버에서 찾지 않습니다.
const MIN_REMOTE_LENGTH = 2;
// 이름이 같고 이만큼 가까우면 같은 곳으로 봅니다. 위도와 경도의 차이이며 약 100m입니다.
const SAME_SPOT_DEGREES = 0.001;

// 검색의 두 가지 쓰임입니다.
const FINDER_MODES = [
  { key: "base", label: "기준 장소", sign: "flag" },
  { key: "wish", label: "가고 싶은 곳", sign: "heart" },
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
  const isSameSpot = (left, right) => (left.roadAddress && right.roadAddress && left.roadAddress.startsWith(right.roadAddress))
    || (Math.abs(left.placeLatitude - right.placeLatitude) < SAME_SPOT_DEGREES
      && Math.abs(left.placeLongitude - right.placeLongitude) < SAME_SPOT_DEGREES);
  return found.reduce((kept, place) => (
    [...places, ...kept].some((known) =>
      toSearchKey(known.placeNameKo) === toSearchKey(place.placeNameKo) && isSameSpot(known, place))
      ? kept
      : [...kept, place]
  ), []);
}

/**
 * 입력: {
 *   mode: "base" | "wish", onMode(mode): 쓰임이 바뀌었을 때 할 일,
 *   findPlaces(query): 받아 둔 장소에서 찾은 목록, allPlaces(): 비슷한 이름을 권할 때 볼 전체 장소,
 *   findMore(query): 서버에서 더 찾은 장소의 Promise, createIdle(mode): 아무것도 적지 않았을 때 보여 줄 요소,
 *   onPick(place, mode): 줄을 눌렀을 때 할 일, createSaveButton(place): 하트 단추,
 *   createThumb(place), describe(place), t: 문장 틀 번역 함수,
 * }.
 * 출력: { body, refresh }. refresh()는 장소 자료가 늦게 왔을 때 결과만 다시 그린다.
 * 역할: 적는 대로 찾고, 맞는 이름이 없으면 짐작되는 장소를 권한다.
 * 호출 예시: openSheetPanel(sheet, "어디로 갈까요?", id, createPlaceFinder(options).body, close)
 */
export function createPlaceFinder(options) {
  const { onMode, findPlaces, allPlaces, findMore, createIdle, onPick, createSaveButton, createThumb, describe, t } = options;
  let { mode } = options;
  let query = "";
  // 서버에서 더 찾은 장소입니다. status는 "idle" | "loading" | "ready" | "failed"입니다.
  let more = { status: "idle", places: [] };
  let version = 0;
  let timer = 0;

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
  search.append(icon, input);
  const results = element("div", "place-finder__results");
  results.setAttribute("aria-live", "polite");

  const createRow = (place) => createPlaceRow({
    name: place.placeName,
    thumb: createThumb(place),
    detail: describe(place),
    onOpen: () => onPick(place, mode),
    buttons: mode === "wish" ? [createSaveButton(place)] : [],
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
    const known = findPlaces(query);
    const nodes = [...known, ...dropKnownPlaces(known, more.places)].map(createRow);
    if (more.status === "loading" && nodes.length === 0) {
      nodes.push(element("p", "data-note", "찾는 중이에요."));
    }
    // 이름이 맞는 관광지가 없으면, 가게나 주소를 찾았더라도 짐작되는 곳을 함께 권합니다.
    if (known.length === 0 && more.status !== "loading") {
      const suggestions = suggestPlaces(allPlaces(), query);
      if (suggestions.length > 0) {
        nodes.push(element("h3", "section-title", "혹시 이 장소를 찾으시나요?"), ...suggestions.map(createRow));
      } else if (nodes.length === 0) {
        nodes.push(element("p", "data-note", more.status === "failed"
          ? "위치를 검색하지 못했어요. 다시 시도해주세요."
          : "비슷한 이름도 찾지 못했어요. 주소로도 찾을 수 있어요."));
      }
    }
    results.replaceChildren(...nodes);
  };

  const searchMore = async () => {
    clearTimeout(timer);
    const current = ++version;
    try {
      const places = await findMore(query);
      if (current !== version) {
        return;
      }
      more = { status: "ready", places };
    } catch {
      if (current !== version) {
        return;
      }
      more = { status: "failed", places: [] };
    }
    render();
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
    // 앞서 찾던 말의 결과가 늦게 와도 지금 적는 말과 섞이지 않게 합니다.
    version += 1;
    clearTimeout(timer);
    const isLongEnough = toSearchKey(query).length >= MIN_REMOTE_LENGTH;
    more = { status: isLongEnough ? "loading" : "idle", places: [] };
    if (isLongEnough) {
      timer = setTimeout(searchMore, SEARCH_DELAY);
    }
    render();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing && toSearchKey(query).length >= MIN_REMOTE_LENGTH) {
      event.preventDefault();
      searchMore();
    }
  });

  render();
  body.append(tabs, search, results);
  return { body, refresh: render };
}
