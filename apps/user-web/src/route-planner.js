// 저장한 곳을 도는 코스 A·B·C를 견주고 고르는 시트입니다. 순서 계산은 route-optimizer.js, 저장은 app.js가 맡습니다.

import { createCategoryIcon, createSign } from "./pictures.js";
import { changeLegMode, planRoutes, ROUTE_GOALS, ROUTE_MODES } from "./route-optimizer.js";
import { LEG_STYLES } from "./travel-estimate.js";

// 고른 이동 방법과 인원을 기기에 보관하는 키입니다.
export const ROUTE_CHOICE_KEY = "questbook:user-web:route-choice";
// 한 번에 순서를 정하는 최대 장소 수입니다. 하루에 도는 수보다 넉넉합니다.
export const MAX_ROUTE_PLACES = 10;
const MAX_PEOPLE = 8;
const LETTERS = "ABCD";
// 이보다 멀면 구간을 걷기로 바꾸는 단추를 보여 주지 않습니다.
const WALK_CHOICE_METERS = 2500;
// 이보다 적게 줄면 자랑하지 않습니다. 어림값의 오차 안입니다.
const MIN_SAVED_MINUTES = 5;
const LEFT_REASONS = {
  time: "시간이 모자라요", far: "고른 방법으로는 멀어요", closed: "이날은 열지 않아요", unknown: "위치를 몰라요",
};

/**
 * 입력: 태그 이름, CSS 클래스, 글.
 * 출력: DOM 요소.
 * 역할: 이 파일의 요소를 짧게 만든다.
 * 호출 예시: element("p", "data-note", "어림값이에요.")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 클래스, 화면에 보이지 않는 이름, 눌렀을 때 할 일, 고른 상태(고르는 단추가 아니면 undefined), 다시 그린 뒤 초점을 되찾을 이름.
 * 출력: 단추.
 * 역할: 그림만 있는 단추도 화면 낭독기가 읽을 수 있게 한다.
 * 호출 예시: button("route-mode", "택시", onClick, true, "mode-taxi")
 */
function button(className, label, onClick, isPressed, focusKey) {
  const node = element("button", className);
  node.type = "button";
  node.dataset.focusKey = focusKey;
  if (label) {
    node.setAttribute("aria-label", label);
    node.title = label;
  }
  if (isPressed !== undefined) {
    node.setAttribute("aria-pressed", String(isPressed));
  }
  node.addEventListener("click", onClick);
  return node;
}

/**
 * 입력: 저장된 JSON 문자열 또는 null, 취향 조사의 여행자 답.
 * 출력: { modes, people }.
 * 역할: 지난번에 고른 방법을 이어 쓰고, 처음이면 취향 조사에 맞춰 고른다.
 * 호출 예시: parseRouteChoice(localStorage.getItem(ROUTE_CHOICE_KEY), state.preference.traveler)
 */
export function parseRouteChoice(raw, traveler) {
  const fallback = { modes: ["walk", "transit", "taxi", ...(traveler?.transport === "bike" ? ["bike"] : [])], people: 1 };
  try {
    const saved = JSON.parse(raw || "null");
    const modes = ROUTE_MODES.filter((mode) => saved.modes.includes(mode));
    return { modes: modes.length > 0 ? modes : fallback.modes, people: Math.min(MAX_PEOPLE, Math.max(1, Math.round(saved.people) || 1)) };
  } catch {
    return fallback;
  }
}

/**
 * 입력: 코스 목록, 취향 조사의 여행자 답.
 * 출력: 먼저 보여 줄 코스의 순서.
 * 역할: 거동이 불편하면 덜 걷는 코스, 택시나 차를 타면 빠른 코스, 걷거나 버스를 타면 알뜰한 코스를 먼저 편다.
 * 호출 예시: pickFirstCourse(courses, { transport: "transit" })
 */
export function pickFirstCourse(courses, traveler) {
  const goal = traveler?.needs?.length > 0 ? "lessWalk"
    : { taxi: "fast", car: "fast", walk: "cheap", transit: "cheap" }[traveler?.transport] || "balanced";
  return Math.max(0, courses.findIndex(({ goals }) => goals.includes(goal)));
}

/**
 * 입력: 자정부터의 분.
 * 출력: 5분 단위로 올린 "HH:MM".
 * 역할: 오늘 일정의 도착 시각과 같은 방식으로 적는다.
 * 호출 예시: toClock(612) === "10:15"
 */
export function toClock(minutes) {
  const rounded = Math.ceil(minutes / 5) * 5;
  return `${String(Math.floor(rounded / 60) % 24).padStart(2, "0")}:${String(rounded % 60).padStart(2, "0")}`;
}

/**
 * 입력: {
 *   dateKey, startTime(분), start: 출발 좌표(모르면 null), candidates: [{ place, name }], pickedIds: 처음에 고른 장소 식별자,
 *   choice: { modes, people }, traveler, comparesOrder: 지금 순서와 견줄지 여부,
 *   dayStrip: 날짜 단추 목록, saveLabel, onChoice(choice), onSave(course), formatDistance, locale, t: 문장 틀 번역 함수,
 * }.
 * 출력: { body, refresh(candidates), getPicked() }. body는 시트 본문, refresh()는 늦게 온 운영 시간을 넣어 다시 계산하고, getPicked()는 고른 장소 식별자를 준다.
 * 역할: 이동 방법이나 갈 곳을 바꿀 때마다 코스를 바로 다시 계산해 보여 준다.
 * 호출 예시: openSheetPanel(sheet, title, id, createRoutePlanner(options).body, close)
 */
export function createRoutePlanner(options) {
  const { dateKey, startTime, start, traveler, comparesOrder, dayStrip, saveLabel, onChoice, onSave, formatDistance, locale, t } = options;
  let { candidates } = options;
  const picked = new Set(options.pickedIds);
  const choice = { ...options.choice };
  let result = null;
  let selected = 0;
  const body = element("div", "quest-sheet__body route-planner");
  const formatWon = (won) => t("{fare}원", { fare: won.toLocaleString(locale) });
  const formatMinutes = (minutes) => t(minutes >= 60 ? "{hours}시간 {minutes}분" : "{minutes}분", { hours: Math.floor(minutes / 60), minutes: minutes % 60 });

  const isLocated = ({ place }) => Number.isFinite(place.placeLatitude) && Number.isFinite(place.placeLongitude);
  const calculate = (keepsGoal = false) => {
    const goal = keepsGoal && result?.courses[selected]?.goals[0];
    const places = candidates.filter((item) => picked.has(item.place.instanceId) && isLocated(item)).map(({ place }) => place);
    result = planRoutes({ places, start, startTime, dateKey, traveler, ...choice });
    const kept = goal ? result.courses.findIndex(({ goals }) => goals.includes(goal)) : -1;
    selected = kept >= 0 ? kept : pickFirstCourse(result.courses, traveler);
  };
  const nameOf = (place) => candidates.find((item) => item.place.instanceId === place.instanceId)?.name || place.placeName;

  // 다시 그려도 누르던 단추에 초점이 남게 합니다.
  const update = (change) => {
    const focusKey = document.activeElement?.dataset?.focusKey;
    change();
    render();
    if (focusKey) {
      body.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
    }
  };
  const setChoice = (next) => update(() => {
    Object.assign(choice, next);
    onChoice({ ...choice });
    calculate(true);
  });

  const createModes = () => {
    const row = element("div", "route-modes");
    const modes = element("div", "route-modes__list");
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", "타고 갈 것 고르기");
    modes.append(...ROUTE_MODES.map((mode) => {
      const isOn = choice.modes.includes(mode);
      const toggle = button("route-mode", LEG_STYLES[mode].label, () => {
        const next = ROUTE_MODES.filter((each) => (each === mode ? !isOn : choice.modes.includes(each)));
        // 마지막 하나까지 끄면 갈 방법이 없습니다.
        if (next.length > 0) {
          setChoice({ modes: next });
        }
      }, isOn, `mode-${mode}`);
      toggle.append(createSign(LEG_STYLES[mode].sign));
      return toggle;
    }));
    const people = element("div", "route-people");
    people.setAttribute("role", "group");
    people.setAttribute("aria-label", "함께 가는 사람 수");
    const step = (offset, label, text) => {
      const node = button("route-people__step", label, () => setChoice({ people: choice.people + offset }), undefined, `people${offset}`);
      node.textContent = text;
      node.disabled = choice.people + offset < 1 || choice.people + offset > MAX_PEOPLE;
      return node;
    };
    const count = element("strong", "", t("{count}명", { count: choice.people }));
    count.setAttribute("aria-live", "polite");
    people.append(step(-1, "한 명 줄이기", "−"), count, step(1, "한 명 늘리기", "+"));
    row.append(modes, people);
    return row;
  };

  const createPlaces = () => {
    const box = element("details", "route-places");
    box.open = Boolean(body.querySelector(".route-places")?.open) || picked.size < 2;
    const summary = element("summary");
    summary.dataset.focusKey = "places";
    summary.append(createSign("heart"), element("span", "", t("갈 곳 {picked}/{total}", { picked: picked.size, total: candidates.length })));
    const list = element("div", "route-places__list");
    list.append(...candidates.map(({ place, name }) => {
      const id = place.instanceId;
      const chip = button("route-place", "", () => update(() => {
        if (picked.has(id)) {
          picked.delete(id);
        } else {
          picked.add(id);
        }
        calculate(true);
      }), picked.has(id), `place-${id}`);
      chip.disabled = !picked.has(id) && picked.size >= MAX_ROUTE_PLACES;
      chip.append(createCategoryIcon(place.category), element("span", "", name));
      return chip;
    }));
    box.append(summary, list);
    if (picked.size >= MAX_ROUTE_PLACES) {
      box.append(element("p", "data-note", t("한 번에 {count}곳까지 고를 수 있어요.", { count: MAX_ROUTE_PLACES })));
    }
    return box;
  };

  const createTabs = () => {
    const tabs = element("div", "route-tabs");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "가는 순서 고르기");
    tabs.append(...result.courses.map(({ goals, totals }, index) => {
      const tab = button("route-tab", "", () => update(() => { selected = index; }), index === selected, `tab-${index}`);
      const head = element("span", "route-tab__head");
      head.append(element("strong", "", LETTERS[index]), ...goals.map((goal) => element("span", "route-tab__goal", ROUTE_GOALS[goal].label)));
      const facts = element("span", "route-tab__facts");
      facts.append(...[
        ["clock", "이동 시간", formatMinutes(totals.minutes)],
        ["walk", "걷는 거리", formatDistance(totals.walkMeters)],
        ["coin", "이동 비용", formatWon(totals.fareWon)],
      ].map(([sign, label, value]) => {
        const fact = element("span", "route-tab__fact");
        fact.append(createSign(sign), element("span", "px-sr-only", label), element("span", "", value));
        return fact;
      }));
      tab.append(head, facts);
      return tab;
    }));
    return tabs;
  };

  const createLegRow = (course, { leg }, index) => {
    const row = element("div", "route-leg");
    const modes = element("div", "route-leg__modes");
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", "이 구간만 바꾸기");
    // 고르지 않은 방법이라도 이 구간만 타 볼 수 있게 합니다. 자전거는 위에서 골랐을 때만 보입니다.
    const shown = ROUTE_MODES.filter((mode) => mode === leg.mode
      || (mode === "walk" ? leg.distanceMeters <= WALK_CHOICE_METERS : mode !== "bike" || choice.modes.includes("bike")));
    modes.append(...shown.map((mode) => {
      const toggle = button("route-leg__mode", LEG_STYLES[mode].label, () => update(() => {
        result.courses[selected] = changeLegMode(course, index, mode);
      }), mode === leg.mode, `leg-${index}-${mode}`);
      toggle.append(createSign(LEG_STYLES[mode].sign));
      return toggle;
    }));
    const text = element("span", "route-leg__text");
    text.append(
      element("strong", "", t("약 {minutes}분", { minutes: leg.minutes })),
      element("span", "", leg.fareWon > 0 ? formatWon(leg.fareWon) : formatDistance(leg.distanceMeters)),
    );
    row.append(modes, text);
    return row;
  };

  const createStops = (course) => {
    const list = element("ol", "route-stops-plan");
    list.append(...course.stops.map((stop, index) => {
      const { place, window, arrive, begin, isLate } = stop;
      const item = element("li", "route-stop");
      if (stop.leg) {
        item.append(createLegRow(course, stop, index));
      }
      const line = element("div", "route-stop__line");
      const text = element("span", "route-stop__text");
      text.append(element("strong", "", nameOf(place)));
      const notes = [
        begin - arrive >= MIN_SAVED_MINUTES && t(window.startsAt === null ? "{time}에 문을 열어요" : "{time}에 시작해요", { time: toClock(begin) }),
        isLate && "문을 닫거나 너무 늦어요",
        window.closes !== null && window.isKnown && !isLate && t("{time}까지 해요", { time: toClock(Math.min(window.closes, 24 * 60 - 5)) }),
        place.availableUntil && !window.isKnown && "운영 시간을 확인해 주세요",
      ].filter(Boolean);
      text.append(...notes.map((note) => element("span", `route-stop__note${isLate ? " is-late" : ""}`, note)));
      line.append(element("i", "", String(index + 1)), createCategoryIcon(place.category), text, element("time", "", toClock(arrive)));
      item.append(line);
      return item;
    }));
    return list;
  };

  const createLeft = (course) => {
    const unknown = candidates.filter((item) => picked.has(item.place.instanceId) && !isLocated(item)).map(({ place }) => ({ place, reason: "unknown" }));
    const left = [...(course?.left || []), ...result.closed, ...unknown];
    const box = element("div", "route-left");
    box.hidden = left.length === 0;
    const list = element("ul");
    list.append(...left.map(({ place, reason }) => {
      const row = element("li");
      row.append(element("strong", "", nameOf(place)), element("span", "", LEFT_REASONS[reason]));
      return row;
    }));
    box.append(element("p", "", "이번 코스에서 빠진 곳"), list);
    return box;
  };

  function render() {
    const course = result.courses[selected];
    const days = element("div", "day-strip route-days");
    days.append(...dayStrip);
    const parts = [days, createModes(), createPlaces()];
    if (!course) {
      parts.push(element("p", "empty-message", picked.size === 0 ? "갈 곳을 골라 주세요." : "이날은 갈 수 있는 곳이 없어요. 날짜나 타고 갈 것을 바꿔 보세요."), createLeft());
      body.replaceChildren(...parts);
      return;
    }
    parts.push(createTabs());
    const saved = comparesOrder && result.before ? result.before.minutes - course.totals.minutes : 0;
    if (saved >= MIN_SAVED_MINUTES) {
      const praise = element("p", "route-praise");
      praise.append(createSign("clock"), element("span", "", t("지금 순서보다 이동이 약 {minutes}분 짧아요", { minutes: saved })));
      parts.push(praise);
    }
    const save = button("px-button px-button--primary route-save", "", () => onSave(course), undefined, "save");
    save.append(createSign("calendar"), element("span", "", saveLabel));
    const footer = element("div", "place-picker__footer");
    footer.append(save);
    parts.push(
      createStops(course),
      element("p", "route-end", t("{time}쯤 끝나요", { time: toClock(course.totals.endTime) })),
      createLeft(course),
      element("p", "data-note", "거리로 어림한 시간과 요금이에요. 버스 노선과 배차는 지도 앱에서 확인해 주세요."),
      footer,
    );
    body.replaceChildren(...parts);
  }

  calculate();
  render();
  return {
    body,
    getPicked: () => [...picked],
    refresh(nextCandidates) {
      update(() => {
        candidates = nextCandidates;
        calculate(true);
      });
    },
  };
}
