// 하루 계획에 장소를 넣는 시트입니다. 저장한 곳, 종류별 장소, 이름 검색, 직접 적기를 한 화면에 모읍니다.
// 어떤 장소가 있는지, 넣고 빼는 일은 app.js가 함수로 넘겨줍니다.

import { dropKnownPlaces } from "./place-finder.js";
import { createRemoteSearch } from "./place-search.js";
import { createCategoryTile, createSavedTile, createSign } from "./pictures.js";

/**
 * 입력: 태그 이름, CSS 클래스, 글.
 * 출력: DOM 요소.
 * 역할: 이 파일의 요소를 짧게 만든다.
 * 호출 예시: element("p", "data-note", "찾은 곳이 없어요.")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: { 장소 이름, 사진이나 그림, 이름 아래 글, 이름을 눌렀을 때 할 일(없으면 누를 수 없음), 오른쪽 단추 목록 }.
 * 출력: 장소 한 줄.
 * 역할: 저장한 곳 목록과 장소 넣기 시트가 같은 줄 모양을 쓴다.
 * 호출 예시: list.append(createPlaceRow({ name, thumb, detail, onOpen, buttons: [addButton] }))
 */
export function createPlaceRow({ name, thumb, detail, onOpen, buttons }) {
  const row = element("article", "place-row");
  const main = element(onOpen ? "button" : "div", "place-row__main");
  if (onOpen) {
    main.type = "button";
    main.addEventListener("click", onOpen);
  }
  const text = element("span", "place-row__text");
  text.append(element("strong", "", name), element("span", "place-row__detail", detail));
  main.append(thumb, text);
  row.append(main, ...buttons);
  return row;
}

/**
 * 입력: 장소 이름, 넣었는지 여부, 문장 틀 번역 함수, 눌렀을 때 할 일.
 * 출력: "넣기"와 "넣었어요"를 오가는 단추.
 * 역할: 넣은 뒤에도 같은 자리를 다시 눌러 바로 뺄 수 있게 한다.
 * 호출 예시: createAddButton({ name, isAdded: false, t: message, onClick })
 */
export function createAddButton({ name, isAdded, t, onClick }) {
  const button = element("button", "add-button");
  button.type = "button";
  button.setAttribute("aria-pressed", String(isAdded));
  button.setAttribute("aria-label", t("{place} 일정에 넣기", { place: name }));
  button.append(createSign(isAdded ? "stamp" : "calendar"), element("span", "", isAdded ? "넣었어요" : "넣기"));
  button.addEventListener("click", onClick);
  return button;
}

/**
 * 입력: {
 *   categories: [{ key, label }], hasSaved: 저장한 곳이 있는지,
 *   listPlaces({ groups, query }): groups는 함께 고른 종류이고 비면 전체, 보여 줄 장소와 안내 글 { places, note },
 *   findMore(query): 네이버에서 더 찾은 장소의 Promise,
 *   countAdded(): 그날 담긴 장소 수, isAdded(place), onToggle(place), onWrite(글), onDone(),
 *   createThumb(place), describe(place), t: 문장 틀 번역 함수,
 * }.
 * 출력: { body, refresh }. body는 시트 본문, refresh()는 장소 자료가 늦게 왔을 때 목록만 다시 그린다.
 * 역할: 시트를 닫지 않고 여러 곳을 이어서 넣게 한다. 넣을 때마다 목록이 움직이지 않게 단추만 바꾼다.
 * 호출 예시: openSheetPanel(sheet, title, id, createPlacePicker(options).body, close)
 */
export function createPlacePicker(options) {
  const { categories, hasSaved, listPlaces, findMore, countAdded, isAdded, onToggle, onWrite, onDone, createThumb, describe, t } = options;
  // 저장한 곳이 있으면 그것부터 보여 줍니다.
  let groups = hasSaved ? ["saved"] : [];
  let query = "";
  const remote = createRemoteSearch(findMore, () => renderResults());

  const body = element("div", "quest-sheet__body place-picker");

  const search = element("div", "place-picker__search");
  const icon = element("span", "px-icon px-icon--sm", "search");
  icon.setAttribute("aria-hidden", "true");
  const input = element("input");
  input.type = "search";
  input.maxLength = 40;
  input.autocomplete = "off";
  input.placeholder = "장소 이름을 적어 보세요";
  input.setAttribute("aria-label", "장소 이름을 적어 보세요");
  search.append(icon, input);

  const tiles = element("div", "category-tiles category-tiles--row");
  tiles.setAttribute("role", "group");
  tiles.setAttribute("aria-label", "관광 카테고리 선택");
  const results = element("div", "place-picker__results");
  results.setAttribute("aria-live", "polite");
  const doneButton = element("button", "px-button px-button--primary place-picker__done");
  doneButton.type = "button";
  doneButton.addEventListener("click", onDone);
  const footer = element("div", "place-picker__footer");
  footer.append(doneButton);

  const showCount = () => {
    const count = countAdded();
    doneButton.textContent = count > 0 ? t("{count}곳 담았어요 · 일정 보기", { count }) : t("닫기");
  };

  const renderResults = () => {
    [...tiles.children].forEach((tile) => tile.setAttribute("aria-pressed", String(
      !query && (tile.dataset.category === "all" ? groups.length === 0 : groups.includes(tile.dataset.category)),
    )));
    const { places, note } = listPlaces({ groups, query });
    const createRow = (place) => {
      const createButton = () => createAddButton({
        name: place.placeName, isAdded: isAdded(place), t,
        onClick: (event) => {
          onToggle(place);
          const next = createButton();
          event.currentTarget.replaceWith(next);
          next.focus({ preventScroll: true });
          showCount();
        },
      });
      return createPlaceRow({ name: place.placeName, thumb: createThumb(place), detail: describe(place), buttons: [createButton()] });
    };
    results.replaceChildren(...places.map(createRow));
    if (query) {
      const { status, found } = remote.result;
      const shops = dropKnownPlaces(places, found || []);
      if (status === "loading") {
        results.append(element("p", "data-note", "찾는 중이에요."));
      } else if (shops.length > 0) {
        results.append(element("h3", "section-title", "네이버에서 찾은 곳"), ...shops.map(createRow));
      }
      // 관광공사 자료에 없는 식당이나 숙소도 적어 둘 수 있습니다.
      const writeButton = element("button", "place-picker__write");
      writeButton.type = "button";
      const text = element("span");
      text.append(element("strong", "", t("\"{text}\" 그대로 적기", { text: query })), element("span", "place-row__detail", "식당, 숙소, 할 일도 적을 수 있어요"));
      writeButton.append(createSign("pencil"), text);
      writeButton.addEventListener("click", () => {
        onWrite(query);
        input.value = "";
        query = "";
        renderResults();
        showCount();
      });
      results.append(writeButton);
    }
    // 관광지 목록에 없어도 네이버에서 찾았으면 "없는 이름"이라고 하지 않습니다.
    if (note && !(places.length === 0 && results.querySelector(".place-row"))) {
      results.prepend(element("p", "data-note", note));
    }
  };

  const allTiles = [createSavedTile(), ...categories.map(({ key, label }) => createCategoryTile(key, label))];
  allTiles.forEach((tile) => tile.addEventListener("click", () => {
    const { category } = tile.dataset;
    // 여러 개를 함께 고르고, 고른 것을 다시 누르면 그것만 뺍니다.
    groups = category === "all" ? [] : groups.includes(category) ? groups.filter((group) => group !== category) : [...groups, category];
    query = "";
    input.value = "";
    renderResults();
  }));
  tiles.append(...allTiles);
  input.addEventListener("input", () => {
    query = input.value.trim();
    remote.type(query);
    renderResults();
  });

  renderResults();
  showCount();
  body.append(search, tiles, results, footer);
  return { body, refresh: renderResults };
}
