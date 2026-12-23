// "오늘" 탭의 날짜 줄, 다음 갈 곳 카드, 날짜 고르기 시트를 만듭니다. 상태와 저장은 app.js가 맡습니다.

import { createFact, createSign } from "./pictures.js";

// 날짜 줄에 한 번에 보이는 날 수입니다. 어제부터 닷새 뒤까지입니다.
const STRIP_DAY_COUNT = 7;
// 장소를 넣거나 옮길 때 고를 수 있는 날 수입니다. 오늘부터 2주입니다.
const PICK_DAY_COUNT = 14;

/**
 * 입력: 태그 이름, CSS 클래스, 글.
 * 출력: DOM 요소.
 * 역할: 이 파일의 요소를 짧게 만든다.
 * 호출 예시: element("strong", "next-stop__name", "성심당")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 날짜 키, 더할 날 수.
 * 출력: 옮긴 날짜 키.
 * 역할: 시간대와 관계없이 달력 날짜만 더한다.
 * 호출 예시: shiftDateKey("2026-12-31", 1) === "2027-01-01"
 */
export function shiftDateKey(dateKey, dayCount) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + dayCount);
  return date.toISOString().slice(0, 10);
}

/**
 * 입력: 보고 있는 날짜, 오늘 날짜.
 * 출력: 날짜 줄에 놓을 날짜 키 7개.
 * 역할: 평소에는 어제부터 보여 주고, 먼 날을 골랐으면 그날을 가운데에 둔다.
 * 호출 예시: listStripDays("2026-12-23", "2026-12-23")[0] === "2026-12-22"
 */
export function listStripDays(selectedKey, todayKey) {
  const first = shiftDateKey(todayKey, -1);
  const isNear = selectedKey >= first && selectedKey <= shiftDateKey(first, STRIP_DAY_COUNT - 1);
  const start = isNear ? first : shiftDateKey(selectedKey, -3);
  return Array.from({ length: STRIP_DAY_COUNT }, (_, index) => shiftDateKey(start, index));
}

/**
 * 입력: { 날짜, 오늘 날짜, 그날 장소 수, 고른 날인지, 화면 언어 로케일, 문장 틀 번역 함수, 눌렀을 때 할 일 }.
 * 출력: 요일, 날짜, 장소 수가 있는 날짜 단추.
 * 역할: 어느 날에 몇 곳이 있는지 누르기 전에 알린다.
 * 호출 예시: createDayButton({ dateKey, todayKey, count: 3, isPicked: true, locale, t: message, onPick })
 */
function createDayButton({ dateKey, todayKey, count, isPicked, isDisabled = false, locale, t, onPick }) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  const format = (options) => date.toLocaleDateString(locale, { ...options, timeZone: "UTC" });
  const button = element("button", "day-button");
  button.type = "button";
  button.dataset.date = dateKey;
  button.disabled = isDisabled;
  button.setAttribute("aria-pressed", String(isPicked));
  button.classList.toggle("is-today", dateKey === todayKey);
  button.classList.toggle("is-sunday", date.getUTCDay() === 0);
  button.setAttribute("aria-label", [
    format({ month: "long", day: "numeric", weekday: "long" }),
    dateKey === todayKey ? t("오늘") : "",
    count > 0 ? t("{count}곳", { count }) : "",
  ].filter(Boolean).join(", "));
  // 장소 수는 점으로 보여 줍니다. 네 곳부터는 점을 세기 어려워 셋까지만 찍습니다.
  const dots = element("span", "day-button__dots");
  dots.append(...Array.from({ length: Math.min(count, 3) }, () => element("i")));
  button.append(
    element("span", "day-button__week", dateKey === todayKey ? t("오늘") : format({ weekday: "short" })),
    element("strong", "", String(date.getUTCDate())),
    dots,
  );
  button.addEventListener("click", () => onPick(dateKey));
  return button;
}

/**
 * 입력: { 날짜 목록, 고른 날짜, 오늘 날짜, 날짜별 장소 수를 세는 함수, 로케일, 번역 함수, 눌렀을 때 할 일 }.
 * 출력: 날짜 단추 목록.
 * 역할: 하루씩 넘기지 않고 이번 여행의 날을 한 번에 고르게 한다.
 * 호출 예시: strip.replaceChildren(...createDayStrip({ days, selectedKey, todayKey, countOf, locale, t, onPick }))
 */
export function createDayStrip({ days, selectedKey, todayKey, countOf, locale, t, onPick }) {
  return days.map((dateKey) => createDayButton({
    dateKey, todayKey, count: countOf(dateKey), isPicked: dateKey === selectedKey, locale, t, onPick,
  }));
}

/**
 * 입력: { 안내 문장, 오늘 날짜, 고를 수 있는 첫날과 마지막 날(정해지지 않았으면 ""), 이미 들어 있는 날짜 목록, 장소 수를 세는 함수, 로케일, 번역 함수, 눌렀을 때 할 일 }.
 * 출력: 2주치 날짜를 고르는 시트 본문.
 * 역할: 장소를 넣거나 옮길 날을 달력을 열지 않고 고르게 한다.
 * 호출 예시: openSheetPanel(sheet, title, id, createDayPicker({ note, todayKey, pickedDays, countOf, locale, t, onPick }), close)
 */
export function createDayPicker({ note, todayKey, from = "", until = "", pickedDays, countOf, locale, t, onPick }) {
  const body = element("div", "quest-sheet__body day-picker");
  const grid = element("div", "day-picker__grid");
  grid.append(...Array.from({ length: PICK_DAY_COUNT }, (_, index) =>
    // 2주보다 늦게 시작하는 행사는 시작하는 날부터 보여 줍니다.
    shiftDateKey(from > shiftDateKey(todayKey, PICK_DAY_COUNT - 1) ? from : todayKey, index)).map((dateKey) =>
    createDayButton({
      dateKey, todayKey, count: countOf(dateKey), isPicked: pickedDays.includes(dateKey),
      isDisabled: !pickedDays.includes(dateKey) && Boolean(from && dateKey < from || until && dateKey > until), locale, t, onPick,
    })));
  body.append(element("p", "day-picker__note", note), grid);
  return body;
}

/**
 * 입력: { 장소 이름, 주소(모르면 ""), 사진이나 그림, 도착 시각, 이동(모르면 null), 단추 목록, 번역 함수 }.
 * 출력: 다음 갈 곳 카드.
 * 역할: 다니는 중에 탭을 열면 어디로, 어떻게, 언제 가는지 맨 먼저 보이게 한다.
 * 호출 예시: box.append(createNextStop({ name, thumb, arrival: "13:50", leg, buttons, t: message }))
 */
export function createNextStop({ name, address = "", thumb, arrival, leg, buttons, t }) {
  const facts = element("div", "next-stop__facts");
  if (leg) {
    facts.append(createFact(leg.mode === "walk" ? "walk" : "taxi",
      t(leg.mode === "walk" ? "걸어서 약 {minutes}분" : "택시로 약 {minutes}분", { minutes: leg.minutes }), "move"));
  }
  if (arrival) {
    facts.append(createFact("clock", t("{time} 도착", { time: arrival })));
  }
  const text = element("div", "next-stop__text");
  text.append(element("span", "next-stop__label", "다음 갈 곳"), element("strong", "next-stop__name", name), facts);
  if (address) {
    const line = element("span", "next-stop__address", address);
    // 주소는 간판과 지도에서 찾을 수 있게 국문 그대로 둡니다.
    line.dataset.keepKorean = "true";
    text.append(line);
  }
  const place = element("div", "next-stop__place");
  place.append(thumb, text);
  const actions = element("div", "next-stop__actions");
  actions.append(...buttons);
  const card = element("div", "next-stop");
  card.append(place, actions);
  return card;
}

/**
 * 입력: 그림 이름, 글, 눌렀을 때 할 일, CSS 클래스.
 * 출력: 그림이 붙은 단추.
 * 역할: 할 일을 글과 그림으로 함께 알린다.
 * 호출 예시: createSignButton("taxi", "기사님께 보여주기", onClick)
 */
export function createSignButton(sign, label, onClick, className = "px-button px-button--ghost") {
  const button = element("button", className);
  button.type = "button";
  button.append(createSign(sign), element("span", "", label));
  button.addEventListener("click", onClick);
  return button;
}
