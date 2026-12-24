// 대전관광 누리집에서 확인한 이용 정보를 보여 주는 화면입니다: 장소의 운영 시간, 관광안내소, 투어, 걷기 길.
// 이름, 주소, 전화번호, 시간 같은 사실만 옮기고 소개 글과 사진은 옮기지 않습니다. 자세한 내용은 누리집으로 잇습니다.
import { externalLink, naverMapSearchUrl } from "./naver-tools.js";
import { createSign } from "./pictures.js";

// 이 화면에 함께 적는 출처입니다.
export const TOUR_SITE_SOURCE = "출처: 대전관광 누리집(대전광역시), 2026년 12월 23일 확인";

const SITE = "https://daejeontour.co.kr";

// 급할 때 거는 번호입니다. 모두 전국 어디서나 지역 번호 없이 겁니다.
const URGENT_CALLS = [
  { name: "다쳤거나 불이 났을 때", phone: "119", note: "구급차와 소방차를 불러요." },
  { name: "도난이나 범죄를 당했을 때", phone: "112", note: "경찰이 도와줘요." },
  { name: "말이 통하지 않을 때", phone: "1330", note: "관광공사가 하루 내내 여러 나라 말로 안내해요." },
];

// 관광객이 바로 찾아가 물어볼 수 있는 곳입니다. 주소는 지도에서 찾을 수 있게 국문으로 둡니다.
const HELP_DESKS = [
  { name: "대전역 관광안내소", address: "동구 중앙로 215 대전역 3층", phone: "042-221-1905" },
  { name: "대전트래블라운지", address: "동구 중앙로 187-1", phone: "042-226-8410", note: "매일 09:00~21:00, 짐을 무료로 맡아 줘요. 설과 추석 연휴에는 쉬어요." },
  { name: "서대전역 관광안내소", address: "중구 오류로 23 서대전역 3층", phone: "042-523-1338" },
  { name: "대전복합터미널 관광안내소", address: "동구 동서대로1695번길 30", phone: "042-633-1355" },
  { name: "유성복합터미널 관광안내소", address: "유성구 유성대로 693", phone: "042-861-1330" },
];

// 전화로 예약하거나 물어보는 투어입니다.
const TOURS = [
  { name: "문화관광해설사", phone: "042-226-8413", note: "유적지와 박물관에서 해설을 들을 수 있어요." },
  { name: "대전시티투어", phone: "042-254-4555", note: "버스로 여러 명소를 돌아요." },
  { name: "대전사이언스투어", phone: "042-865-0557", note: "과학 시설을 둘러보는 투어예요." },
  { name: "대전스토리투어", phone: "042-252-3305", note: "해설을 들으며 동네를 걸어요." },
];

// 짧은 길부터 적습니다.
const WALKS = [
  { name: "시청 앞 가로수길", km: 2, minutes: 40 },
  { name: "뿌리공원 둘레길", km: 2.5, minutes: 60 },
  { name: "현충원 산책길", km: 3.5, minutes: 70 },
  { name: "월평공원 습지길", km: 4, minutes: 80 },
  { name: "보문산 산책길", km: 4.5, minutes: 90 },
  { name: "흑석 노루벌길", km: 4.5, minutes: 90 },
  { name: "추동 호반길", km: 5, minutes: 100 },
  { name: "식장산 숲길", km: 8, minutes: 180 },
  { name: "계족산 황톳길", km: 14.5, minutes: 300 },
];

// 누리집에서 이어 볼 읽을거리입니다.
const READINGS = [
  { label: "추천코스", path: "/recommend_djt" },
  { label: "지하철 여행", path: "/subway_djt" },
  { label: "대전 구석구석", path: "/find_djt" },
  { label: "이달의 대전", path: "/month_djt" },
  { label: "가이드북", path: "/guide_book_djt" },
];

/**
 * 입력: 태그명, 클래스, 글.
 * 출력: DOM 요소.
 * 역할: 글을 textContent로만 넣어 요소를 만든다.
 * 호출 예시: element("p", "data-note", "안내")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 전화번호.
 * 출력: 누르면 전화를 거는 링크.
 * 역할: 번호를 옮겨 적지 않고 바로 물어보게 한다.
 * 호출 예시: createPhoneLink("042-221-1905").href === "tel:042-221-1905"
 */
function createPhoneLink(phone) {
  const link = element("a", "help-row__phone", phone);
  link.href = `tel:${phone}`;
  link.prepend(createSign("phone"));
  return link;
}

/**
 * 입력: 서버 visitInfo(없으면 null), 문장 틀 번역 함수, 날짜 언어 태그.
 * 출력: 화면 언어로 적은 { hours, closed, guide, phone }. 모르는 값은 "".
 * 역할: 요일과 시각을 언어에 맞는 문장으로 바꾼다.
 * 호출 예시: describeVisitInfo(quest.visitInfo, t, "ko-KR").closed === "월요일"
 */
export function describeVisitInfo(info, t, locale) {
  // 2024년 1월 1일은 월요일이라 요일 번호(0 월요일)를 그대로 더하면 됩니다.
  const weekdays = (info?.closedWeekdays || []).map((day) => (
    new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + day))
  ));
  return {
    hours: info?.opens ? `${info.opens}~${info.closes}` : "",
    closed: weekdays.length ? new Intl.ListFormat(locale, { type: "unit", style: "short" }).format(weekdays) : "",
    guide: info?.guideHours?.length ? t("{open}~{close}에 해설을 들을 수 있어요", { open: info.guideHours[0], close: info.guideHours[1] }) : "",
    phone: info?.phone || "",
  };
}

/**
 * 입력: describeVisitInfo 결과, 문장 틀 번역 함수.
 * 출력: 코스 정류장에 붙일 운영 시간 한 줄. 모르면 "".
 * 역할: 코스를 훑으면서 운영 시간과 쉬는 날을 확인하게 한다.
 * 호출 예시: formatStopHours({ hours: "09:00~17:00", closed: "월요일" }, t) === "운영 09:00~17:00 · 월요일 휴무"
 */
export function formatStopHours({ hours, closed }, t) {
  return [hours && t("운영 {hours}", { hours }), closed && t("{days} 휴무", { days: closed })].filter(Boolean).join(" · ");
}

/**
 * 입력: 관광공사가 준 편의 정보 목록, describeVisitInfo 결과.
 * 출력: 비어 있던 이용 시간, 휴무일, 문의처와 해설사 시간을 채운 목록.
 * 역할: 관광공사 값이 있으면 그대로 두고, 없는 항목만 누리집 값으로 채운다. 채운 항목은 isFromTourSite로 알린다.
 * 호출 예시: fillAmenities([], { hours: "", closed: "", guide: "", phone: "042-221-1905" })
 */
export function fillAmenities(amenities, visit) {
  const labels = new Set(amenities.map(({ label }) => (label === "영업시간" ? "이용 시간" : label)));
  const extras = [
    { label: "이용 시간", value: visit.hours },
    { label: "휴무일", value: visit.closed },
    { label: "해설사", value: visit.guide },
    { label: "문의처", value: visit.phone },
  ].filter(({ label, value }) => value && !labels.has(label));
  return [...amenities, ...extras.map((extra) => ({ ...extra, isFromTourSite: true }))];
}

/**
 * 입력: 제목 그림 이름, 제목, 줄 목록.
 * 출력: 제목과 목록이 든 구역.
 * 역할: 안내소, 투어, 걷기 길을 같은 모양으로 보여 준다.
 * 호출 예시: createHelpSection("help", "관광안내소", rows)
 */
function createHelpSection(sign, titleText, rows) {
  const section = element("section", "help-section");
  const title = element("h3", "section-title help-section__title");
  title.append(createSign(sign), element("span", "", titleText));
  const list = element("ul", "help-list");
  list.append(...rows);
  section.append(title, list);
  return section;
}

/**
 * 입력: 이름, 주소, 안내, 전화번호(없는 값은 생략).
 * 출력: 목록 한 줄.
 * 역할: 이름 옆에 전화 링크를 두고 아래에 주소와 안내를 적는다.
 * 호출 예시: createHelpRow({ name: "대전시티투어", phone: "042-254-4555" })
 */
function createHelpRow({ name, address, note, phone }) {
  const row = element("li", "help-row");
  const text = element("div", "help-row__text");
  text.append(element("strong", "", name));
  if (address) {
    // 주소가 국문뿐이라 읽지 못해도 찾아갈 수 있게 지도로 잇습니다. 괄호와 층은 지도 검색을 방해해 이름으로 찾습니다.
    text.append(element("span", "", address), externalLink(naverMapSearchUrl(name), "help-row__map", "지도에서 보기"));
  }
  if (note) {
    text.append(element("span", "", note));
  }
  row.append(text);
  if (phone) {
    row.append(createPhoneLink(phone));
  }
  return row;
}

/**
 * 입력: 문장 틀 번역 함수, 분을 글로 바꾸는 함수, 앱 이용 방법을 여는 함수.
 * 출력: 여행 도우미 시트 본문.
 * 역할: 도움받을 곳, 투어, 걷기 길, 더 읽을거리를 출처와 함께 보여 준다.
 * 호출 예시: openSheetPanel(sheet, "여행 도우미", "travel-help-title", createTravelHelpBody({ t, formatDuration, onHowTo }), closeTravelHelp)
 */
export function createTravelHelpBody({ t, formatDuration, onHowTo }) {
  const body = element("div", "quest-sheet__body travel-help");
  // '도움'을 누른 사람은 앱 쓰는 방법을 찾는 경우도 많아 맨 위에서 이어 줍니다.
  const howTo = element("button", "px-button px-button--ghost", "앱 이용 방법");
  howTo.type = "button";
  howTo.addEventListener("click", onHowTo);
  body.append(
    howTo,
    createHelpSection("phone", "급할 때", URGENT_CALLS.map(createHelpRow)),
    createHelpSection("help", "관광안내소", HELP_DESKS.map(createHelpRow)),
    createHelpSection("bus", "해설과 투어", TOURS.map(createHelpRow)),
    createHelpSection("walk", "걷기 좋은 길", WALKS.map(({ name, km, minutes }) => createHelpRow({
      name, note: t("{km}km · {duration}", { km, duration: formatDuration(minutes) }),
    }))),
  );
  const links = element("div", "help-links");
  links.append(...READINGS.map(({ label, path }) => externalLink(`${SITE}${path}`, "px-button px-button--ghost", label)));
  const readings = element("section", "help-section");
  readings.append(element("h3", "section-title", "대전관광 누리집에서 더 읽기"), links);
  body.append(readings, element("p", "data-note", TOUR_SITE_SOURCE), element("p", "data-note", "시간과 전화번호는 바뀔 수 있으니 가기 전에 확인해 주세요."));
  return body;
}
