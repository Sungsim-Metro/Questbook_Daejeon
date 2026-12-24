// 관광객용 화면 조각(기사님 주소 카드, 날씨 안내, 한산한 날, 반나절 코스)을 만듭니다.
// 상태와 통신은 app.js가 맡고, 여기서는 받은 값으로 요소만 만듭니다.
// 숫자가 끼워지는 문장은 app.js의 message()를 t로 받아 화면 언어에 맞춥니다.

import { COURSE_THEMES, getPlaceTip, GUIDEBOOK_URL } from "./course-themes.js";
import { externalLink } from "./naver-tools.js";
import { createCategoryIcon, createFact, createSectionTitle, createSign } from "./pictures.js";
import { stripPlaceName } from "./quest-view.js";
import { describeVisitInfo, formatStopHours, TOUR_SITE_SOURCE } from "./travel-help.js";

// 실내 장소를 먼저 권하는 날씨입니다. 서버 application/weather_fit.py와 같은 값입니다.
const INDOOR_FIRST_NOTES = {
  rain: "비 예보가 있어 실내 퀘스트를 먼저 보여드려요.",
  snow: "눈 예보가 있어 실내 퀘스트를 먼저 보여드려요.",
  hot: "많이 더워서 실내 퀘스트를 먼저 보여드려요.",
  cold: "많이 추워서 실내 퀘스트를 먼저 보여드려요.",
};

// 집중률 단계의 표시 이름입니다.
const CROWD_LABELS = { quiet: "한산", normal: "보통", busy: "붐빔" };

// 하루 코스의 시간(분)입니다. 서버가 한 번에 만드는 가장 긴 코스와 같습니다.
export const DAY_COURSE_MINUTES = 480;
// 추천 코스에서 고를 수 있는 머무는 시간(분)입니다. 1시간은 기차를 기다리는 사람이 쓰고,
// 하루를 넘으면 하루 코스를 날마다 하나씩 만듭니다.
export const COURSE_MINUTES = [60, 120, 240, 480, 960, 1440];
export const DEFAULT_COURSE_MINUTES = 240;
export const COURSE_LABELS = { 60: "1시간", 120: "2시간", 240: "반나절", 480: "하루", 960: "1박 2일", 1440: "2박 3일" };
// 시간만큼 색칠한 시계 그림입니다. 홈의 시간 단추와 같습니다.
const COURSE_SIGNS = { 60: "hours-1", 120: "hours-2", 240: "hours-half", 480: "hours-day", 960: "days-2", 1440: "days-3" };

// 이동 방법마다의 그림과 문장입니다. 키는 서버 course_planner.py의 travelMode입니다.
const TRAVEL_LOOKS = {
  walk: { sign: "walk", text: "걸어서 {minutes}분" },
  ride: { sign: "bus", text: "버스·택시로 {minutes}분" },
  taxi: { sign: "taxi", text: "택시로 {minutes}분" },
  car: { sign: "car", text: "자동차로 {minutes}분" },
  bike: { sign: "bike", text: "자전거로 {minutes}분" },
};

// 이 시간에 이곳을 권하는 이유입니다. 키는 서버 course_planner.py의 reason입니다.
const REASON_LABELS = {
  snack: "간식 시간", digest: "소화시키며 산책", morning: "머리가 맑은 오전에", calm: "나른한 오후엔 실내에서",
  active: "몸이 풀린 시간에", relax: "하루 피로 풀기", night: "저녁 풍경 보기", shelter: "날씨를 피해 실내로",
};
// 이 시각 전에 도착하는 식사는 점심으로 부릅니다.
const DINNER_START = "15:00";

// 마지막 정류장에 이보다 늦게 도착하면 막차를 확인하라고 알립니다.
const LATE_STOP_TIME = "20:30";
// 대전교통공사 누리집의 역 정보(첫차와 막차)와 영문 첫 화면입니다.
const SUBWAY_TIMES_URL = "https://www.djtc.kr/kor/stationInfo.do?menuIdx=38";
const SUBWAY_ENGLISH_URL = "https://www.djtc.kr/eng/index.do";

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 글자를 textContent로만 넣어 서버 문자열이 마크업으로 해석되지 않게 한다.
 * 호출 예시: element("p", "data-note", "안내")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 클래스, 글자, 눌렀을 때 할 일.
 * 출력: 버튼 요소.
 * 역할: 화면 조각 안의 버튼을 같은 방식으로 만든다.
 * 호출 예시: button("primary-action", "담기", save)
 */
function button(className, text, onClick) {
  const node = element("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

/**
 * 입력: 날씨 상황 코드.
 * 출력: 실내를 먼저 권해야 하는지 여부.
 * 역할: 목록 정렬과 안내 문구가 같은 기준을 쓰게 한다.
 * 호출 예시: isIndoorFirst("rain") === true
 */
export function isIndoorFirst(situation) {
  return Object.keys(INDOOR_FIRST_NOTES).includes(situation);
}

/**
 * 입력: 날씨 상황 코드.
 * 출력: 안내 요소. 평소 날씨면 null.
 * 역할: 순서가 바뀐 이유를 목록 바로 위에서 알린다.
 * 호출 예시: const note = createWeatherNote("rain")
 */
export function createWeatherNote(situation) {
  return isIndoorFirst(situation) ? element("p", "weather-note", INDOOR_FIRST_NOTES[situation]) : null;
}

/**
 * 입력: 국문 장소명, 국문 주소, 화면 언어로 된 장소명, 주소 복사 동작.
 * 출력: 기사님께 보여 줄 카드 본문.
 * 역할: 한국어를 못해도 화면만 보여 주면 목적지가 전해지게 한다. 카드 안의 큰 글자는 번역하지 않는다.
 * 호출 예시: panel.append(createTaxiCardBody({ nameKo: "성심당 본점", address: "...", localName: "Sungsimdang", onCopy }))
 */
export function createTaxiCardBody({ nameKo, address, localName, onCopy }) {
  const body = element("div", "quest-sheet__body taxi-card");
  body.append(element("p", "px-body", "이 화면을 기사님께 보여 주세요."));

  const card = element("section", "taxi-card__board");
  card.lang = "ko";
  card.translate = false;
  // 화면 번역이 이 영역의 국문을 바꾸지 않게 하는 표시입니다. (applyUiLanguage)
  card.dataset.keepKorean = "true";
  card.append(element("p", "taxi-card__ask", "기사님, 여기로 가 주세요."), element("strong", "taxi-card__name", nameKo));
  if (address) {
    card.append(element("p", "taxi-card__address", address));
  }
  body.append(card);

  if (localName && localName !== nameKo) {
    body.append(element("p", "data-note", localName));
  }
  if (address) {
    body.append(button("px-button px-button--ghost", "주소 복사", onCopy));
  } else {
    body.append(element("p", "data-note", "정확한 주소가 없는 곳이라 이름만 보여드려요."));
  }
  return body;
}

/**
 * 입력: 장소 ID, 혼잡 예보 응답(아직 없으면 undefined 또는 "loading"), 날짜 표기 로케일, 오늘 날짜 키, 문장 틀 번역 함수.
 * 출력: 혼잡도 칸. 눌러서 일주일을 펼친다. 예보가 없으면 숨긴 칸이다.
 * 역할: 오늘 단계와 가장 한산한 날을 한 줄로 먼저 말하고, 날짜별 단계는 색과 글자로 함께 보여 준다.
 * 호출 예시: const panel = createCrowdPanel({ contentId, forecast, locale: "ko-KR", todayKey, t: message })
 */
export function createCrowdPanel({ contentId, forecast, locale, todayKey, t }) {
  const panel = element("details", "px-panel crowd-panel");
  // 응답이 오면 이 칸만 갈아 끼우는 데 씁니다.
  panel.dataset.crowd = contentId;
  // 예보가 없는 곳에는 빈 칸을 남기지 않습니다.
  if (!forecast?.available) {
    panel.hidden = true;
    return panel;
  }
  const summary = element("summary", "crowd-panel__summary");
  summary.append(createSectionTitle("calendar", "혼잡도 예측"));
  panel.append(summary);
  // 날짜 키를 요일과 날짜로 바꿉니다. 한국 날짜라 정오 기준으로 풀어 시간대에 흔들리지 않게 합니다.
  const toDate = (dateKey) => new Date(`${dateKey}T12:00:00+09:00`);
  const dayName = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "Asia/Seoul" });
  const fullDay = new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Seoul" });

  const today = forecast.days.find((day) => day.date === todayKey);
  if (today) {
    const level = element("span", "crowd-panel__level");
    level.dataset.level = today.level;
    level.append(element("span", "", "오늘"), " ", element("span", "", CROWD_LABELS[today.level]));
    summary.append(level);
  }
  summary.append(
    element("span", "crowd-panel__more", "일주일 보기"),
    element("span", "crowd-panel__best", forecast.quietestDate === todayKey
      ? t("일주일 중 오늘이 가장 한산해요.")
      : t("가장 한산한 날은 {date}이에요.", { date: fullDay.format(toDate(forecast.quietestDate)) })),
  );

  const list = element("ol", "crowd-days");
  forecast.days.forEach((day) => {
    const row = element("li", "crowd-day");
    row.dataset.level = day.level;
    row.classList.toggle("is-quietest", day.date === forecast.quietestDate);
    const bar = element("span", "crowd-day__bar");
    bar.setAttribute("aria-hidden", "true");
    bar.style.setProperty("--rate", `${Math.max(8, day.rate)}%`);
    row.append(
      bar,
      element("span", "crowd-day__level", CROWD_LABELS[day.level]),
      element("span", "crowd-day__name", day.date === todayKey ? "오늘" : dayName.format(toDate(day.date))),
    );
    list.append(row);
  });
  panel.append(list, element("p", "data-note", "한국관광공사 방문 집중률 예측이에요. 실제와 다를 수 있어요."));
  return panel;
}

/**
 * 입력: 코스 정류장 목록과 출발 시각("HH:MM").
 * 출력: 정류장마다 도착하는 시각 목록. 5분 단위로 맞춘다.
 * 역할: "몇 분 뒤"보다 읽기 쉬운 시각을 코스와 공유 글에 함께 쓴다.
 * 호출 예시: getStopTimes(stops, "10:00") // ["10:05", "10:50"]
 */
export function getStopTimes(stops, startTime) {
  const [hour, minute] = startTime.split(":").map(Number);
  return stops.map(({ leg }) => {
    const total = Math.round((hour * 60 + minute + Number(leg.arrivalMinutes || 0)) / 5) * 5;
    return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  });
}

/**
 * 입력: 코스 정류장 정보(reason, slot)와 도착 시각("HH:MM").
 * 출력: 이 시간에 가는 이유 이름표. 알릴 이유가 없으면 null.
 * 역할: 식사, 소화, 간식, 날씨를 고려한 순서라는 것을 짧게 알린다.
 * 호출 예시: createReason({ reason: "meal", slot: "meal" }, "12:10")
 */
function createReason(leg, time) {
  const label = leg.reason === "meal" ? (time < DINNER_START ? "점심 식사" : "저녁 식사") : REASON_LABELS[leg.reason];
  if (!label) {
    return null;
  }
  const reason = element("span", "course-stop__reason", label);
  reason.dataset.slot = leg.slot || "";
  return reason;
}

/**
 * 입력: 고른 테마 코드, 테마를 눌렀을 때 할 일.
 * 출력: 옆으로 넘기는 여행 테마 단추 줄과 고른 테마의 한 줄 소개.
 * 역할: 그림을 눌러 어떤 여행을 할지 고르게 한다.
 * 호출 예시: body.append(...createThemePicker("night", onTheme))
 */
function createThemePicker(picked, onTheme) {
  const row = element("div", "course-themes");
  row.setAttribute("role", "group");
  COURSE_THEMES.forEach(({ code, art, label }) => {
    const chip = button("course-theme", "", () => onTheme(code));
    chip.dataset.category = art;
    chip.setAttribute("aria-pressed", String(code === picked));
    chip.append(createCategoryIcon(art), element("span", "", label));
    row.append(chip);
  });
  const { copy } = COURSE_THEMES.find(({ code }) => code === picked);
  const question = element("h3", "course__question", "어떤 여행을 할까요?");
  question.id = "course-theme-title";
  row.setAttribute("aria-labelledby", question.id);
  return [question, row, ...(copy ? [element("p", "course-themes__copy", copy)] : [])];
}

/**
 * 입력: 코스 상태(status, minutes, theme, days, day, course, stops, times), 담기·보내기·시간 변경·테마 변경·날짜 바꾸기·퀘스트 열기 동작, 시간·거리 표기 함수.
 * 출력: 반나절 코스 시트 본문.
 * 역할: 남은 시간을 고르면 이동 순서대로 갈 곳과 걸리는 시간을 보여 주고 한 번에 계획에 담게 한다.
 * 호출 예시: panel.append(createCourseBody({ view: state.courseSheet, t: message, formatDuration, saveLabel, onMinutes, onOpenQuest, onSave, onShare }))
 */
export function createCourseBody({ view, t, locale, formatDuration, saveLabel, onMinutes, onTheme, onSurvey, onDay, onOpenQuest, onSave, onShare, createArt }) {
  const body = element("div", "quest-sheet__body course");
  const question = element("h3", "course__question", "대전에 얼마나 있나요?");
  question.id = "course-minutes-title";

  const choices = element("div", "time-tiles");
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-labelledby", question.id);
  COURSE_MINUTES.forEach((minutes) => {
    const chip = button("time-tile", "", () => onMinutes(minutes));
    chip.append(createSign(COURSE_SIGNS[minutes]), element("span", "", COURSE_LABELS[minutes]));
    chip.setAttribute("aria-pressed", String(minutes === view.minutes));
    choices.append(chip);
  });
  const options = element("details", "course__options");
  const picked = element("summary");
  picked.append(
    element("strong", "", COURSE_LABELS[view.minutes] || ""), element("span", "", COURSE_THEMES.find(({ code }) => code === view.theme).label),
    element("b", "course__change", "바꾸기"),
  );
  options.append(
    picked, question, choices, ...createThemePicker(view.theme, onTheme),
    button("px-button px-button--ghost", "이동 방법과 걷는 거리 더 맞추기", onSurvey),
  );
  // 코스가 나온 뒤에는 고른 것을 한 줄로 접어 첫 정류장이 바로 보이게 합니다.
  options.open = view.status === "failed" || (view.status !== "loading" && view.stops.length === 0);
  body.append(options);

  if (view.status === "loading") {
    body.append(element("p", "empty-message", "코스를 만드는 중이에요."));
    return body;
  }
  if (view.status === "failed") {
    body.append(
      element("p", "empty-message", "코스를 만들지 못했어요."),
      button("px-button px-button--primary", "다시 시도", () => onMinutes(view.minutes)),
    );
    return body;
  }
  if (view.days.length > 1) {
    const days = element("div", "course__days");
    days.setAttribute("role", "group");
    days.setAttribute("aria-label", "날짜 고르기");
    view.days.forEach((_day, index) => {
      const day = button("course__day", t("{day}일째", { day: index + 1 }), () => onDay(index));
      day.setAttribute("aria-pressed", String(index === view.day));
      days.append(day);
    });
    body.append(days);
  }
  if (view.stops.length === 0) {
    body.append(element("p", "empty-message", "이 시간 안에 들를 만한 퀘스트가 없어요. 시간을 늘려 보세요."));
    return body;
  }

  const { course } = view;
  const summary = element("div", "fact-tiles course__summary");
  summary.append(
    createFact("pin", t("{count}곳", { count: view.stops.length }), "move"),
    createFact("clock", formatDuration(course.totalMinutes), "time"),
    createFact("xp", t("경험치 {xp}", { xp: course.rewardXp }), "reward"),
  );
  body.append(summary);
  if (course.startsTomorrow) {
    body.append(element("p", "data-note", course.startHour === 15
      ? "지금 출발하기에는 늦어서, 내일 오후 3시에 출발하는 코스로 만들었어요."
      : "지금 출발하기에는 늦어서, 내일 아침 10시에 출발하는 코스로 만들었어요."));
  }
  if (view.theme && !view.stops.some(({ leg }) => leg.matchesTheme)) {
    body.append(element("p", "data-note", "이 테마에서 지금 갈 만한 곳이 없어서 취향대로 만들었어요."));
  }
  if (course.isTravelRelaxed) {
    body.append(element("p", "data-note", "고른 이동 방법과 시간 안에는 갈 곳이 없어서, 조금 더 멀리까지 찾았어요."));
  }
  const note = createWeatherNote(course.situation);
  if (note) {
    body.append(note);
  }

  const list = element("ol", "course__stops");
  view.stops.forEach(({ quest, leg }, index) => {
    const travel = TRAVEL_LOOKS[leg.travelMode] || TRAVEL_LOOKS.ride;
    const card = button("course-stop__card", "", () => onOpenQuest(quest.instanceId));
    card.dataset.category = quest.category;
    card.append(
      createArt(quest),
      element("strong", "course-stop__place", quest.placeName),
      element("span", "course-stop__quest", stripPlaceName(quest.questTitle, quest.placeName)),
      element("span", "course-stop__stay", t("머무는 시간 {time}", { time: formatDuration(leg.stayMinutes) })),
    );
    const reason = createReason(leg, view.times[index]);
    if (reason) {
      card.append(reason);
    }
    if (leg.matchesPreference) {
      card.append(element("span", "course-stop__taste", "♥ 내 취향"));
    }
    const hours = formatStopHours(describeVisitInfo(quest.visitInfo, t, locale), t);
    if (hours) {
      card.append(element("span", "course-stop__hours", hours));
    }
    const tip = getPlaceTip(quest.placeNameKo);
    if (tip) {
      card.append(element("span", "course-stop__tip", tip));
    }
    const row = element("li", "course-stop");
    if (leg.restBeforeMinutes > 0) {
      const rest = element("span", "course-stop__rest");
      rest.append(createSign("rest"), element("span", "", t("앉아서 {minutes}분 쉬어 가요", { minutes: leg.restBeforeMinutes })));
      row.append(rest);
    }
    const legLine = element("span", "course-stop__leg");
    legLine.append(createFact(travel.sign, t(travel.text, { minutes: leg.travelMinutes }), "move"));
    legLine.append(element("strong", "course-stop__time", t("{time} 도착", { time: view.times[index] })));
    row.append(legLine, card);
    list.append(row);
  });
  if (view.times.at(-1) >= LATE_STOP_TIME) {
    // 밤늦게 끝나면 돌아갈 방법을 먼저 확인하게 합니다.
    const late = element("p", "course__late");
    late.append(
      createSign("bus"), element("span", "", "늦게 끝나는 코스예요. 막차 시간을 미리 확인해 주세요."),
      externalLink(locale.startsWith("ko") ? SUBWAY_TIMES_URL : SUBWAY_ENGLISH_URL, "", "대전 도시철도 시간 보기"),
    );
    body.append(late);
  }
  body.append(
    list,
    button("primary-action", saveLabel, onSave),
    button("px-button px-button--ghost course__share", "일행에게 보내기", onShare),
    element("p", "data-note", "이동 시간은 직선거리로, 머무는 시간은 장소 종류로 어림한 값이에요."),
  );
  if (view.stops.some(({ quest }) => quest.visitInfo || getPlaceTip(quest.placeNameKo))) {
    body.append(
      element("p", "data-note", "장소 도움말은 대전시 관광 안내 자료를 참고해 새로 썼어요. 가기 전에 운영 시간을 확인해 주세요."),
      element("p", "data-note", TOUR_SITE_SOURCE),
      externalLink(GUIDEBOOK_URL, "course__guide", "대전시 안내책자 보기"),
    );
  }
  return body;
}
