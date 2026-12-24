// 가게가 지금 열었는지, 문을 닫았거나 옮겼는지, 대표 메뉴와 값이 얼마인지 보여 줍니다.
// 폐업, 휴업, 이전은 구청에 신고된 자료로 서버가 판단하고, 영업 중인지는 알려진 영업시간으로 여기서 계산합니다.
import { externalLink, naverMapSearchUrl } from "./naver-tools.js";
import { formatAsOf } from "./readable-text.js";

const WEEKDAYS = "일월화수목금토";
const DAY_MINUTES = 24 * 60;
const MINUTE_MS = 60_000;
const KOREA_OFFSET_MS = 9 * 60 * MINUTE_MS;
// 쉬는 주를 "마지막 주"로 적은 값입니다.
const LAST_WEEK = 9;
// 목록에 적을 메뉴 수와 상세에 적을 메뉴 수입니다.
const SUMMARY_MENU_COUNT = 2;
const PANEL_MENU_COUNT = 8;
const FOOD_KINDS = ["food", "cafe", "bread"];
// 영업시간과 메뉴를 적어 둔 자료입니다. 앞에 있을수록 먼저 씁니다.
const SOURCES = {
  taste: "대전광역시 「대전의 맛」 책자 {date} 기준이에요.",
  goodprice: "행정안전부 착한가격업소 목록 {date} 기준이에요.",
  noodle: "대전광역시 「누들이야기」 책자 {date} 기준이에요.",
};
// 관광공사가 주는 음식점 정보의 열쇠입니다. 이 칸에 보여 주므로 이용 정보에서는 뺍니다.
const AMENITY_KEYS = ["opentimefood", "restdatefood", "firstmenu", "treatmenu"];
// 구청에 신고된 상태를 알리는 말입니다. tone은 색을 정합니다.
const REPORTED = {
  closed: { tone: "closed", label: "폐업", about: "구청에 폐업 신고가 되어 있어요." },
  moved: { tone: "closed", label: "이전", about: "이 자리는 문을 닫고 다른 곳으로 옮긴 것으로 보여요." },
  paused: { tone: "closed", label: "휴업", about: "구청에 휴업 신고가 되어 있어요." },
  opening: { tone: "rest", label: "영업 예정", about: "아직 문을 열기 전이에요." },
};

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 글자를 textContent로만 넣는다.
 * 호출 예시: element("p", "data-note", "안내")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: "HH:MM".
 * 출력: 자정부터 지난 분.
 * 역할: 시각을 견줄 수 있게 바꾼다.
 * 호출 예시: toMinutes("10:30") === 630
 */
function toMinutes(text) {
  const [hours, minutes] = text.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * 입력: 분.
 * 출력: "HH:MM". 자정을 넘긴 시각은 다음 날 시각으로 적는다.
 * 역할: 언어와 상관없이 같은 모양으로 적는다.
 * 호출 예시: toClock(1500) === "01:00"
 */
function toClock(minutes) {
  const rest = minutes === DAY_MINUTES ? minutes : minutes % DAY_MINUTES;
  return `${String(Math.floor(rest / 60)).padStart(2, "0")}:${String(rest % 60).padStart(2, "0")}`;
}

/**
 * 입력: "월~목,토", "매일", "평일", "주말".
 * 출력: 요일 번호 목록. 일요일이 0이다.
 * 역할: "금~수"처럼 주를 넘어가는 범위도 푼다.
 * 호출 예시: parseDays("금~일") // [5, 6, 0]
 */
function parseDays(text) {
  const named = { "매일": "월~일", "평일": "월~금", "주말": "토~일" }[text] || text;
  return named.split(",").flatMap((part) => {
    const [first, last = first] = part.split("~").map((day) => WEEKDAYS.indexOf(day));
    return Array.from({ length: (last - first + 7) % 7 + 1 }, (_, index) => (first + index) % 7);
  });
}

/**
 * 입력: "월~금 11:00-20:00 / 토 11:00-14:30".
 * 출력: [{ days, open, close, isUntilSoldOut }]. 시각은 분이고, 자정을 넘기면 close가 1440보다 크다.
 * 역할: 책자에서 옮긴 영업시간을 계산할 수 있게 한다.
 * 호출 예시: parseHours("매일 04:00-01:00")[0].close === 1500
 */
export function parseHours(text) {
  return String(text || "").split(" / ").filter(Boolean).map((part) => {
    const [days, range] = part.split(" ");
    const [open, close] = range.split("-");
    const start = toMinutes(open);
    const isUntilSoldOut = close === "소진";
    const end = isUntilSoldOut ? DAY_MINUTES : toMinutes(close);
    return { days: parseDays(days), open: start, close: end > start ? end : end + DAY_MINUTES, isUntilSoldOut };
  });
}

/**
 * 입력: "월·화"(매주) 또는 "2·4수"(둘째·넷째 주)를 빈칸으로 이은 값.
 * 출력: [{ weeks, days }]. weeks가 비면 매주다.
 * 역할: 쉬는 날을 계산하고 여러 언어로 적을 수 있게 한다.
 * 호출 예시: parseClosed("2·4수") // [{ weeks: [2, 4], days: [3] }]
 */
export function parseClosed(text) {
  return String(text || "").split(" ").filter(Boolean).map((rule) => ({
    weeks: (rule.match(/\d/g) || []).map(Number),
    days: [...rule].map((letter) => WEEKDAYS.indexOf(letter)).filter((day) => day >= 0),
  }));
}

/**
 * 입력: 관광공사가 준 영업시간과 쉬는 날 글자.
 * 출력: { hours, isSure } 또는 null.
 * 역할: 시각이 하나뿐이고 쉬는 요일이 분명할 때만 계산에 쓴다. 나머지는 적힌 글자만 보여 준다.
 * 호출 예시: readTourHours("10:30~21:00", "매주 월요일")
 */
export function readTourHours(hoursText, closedText) {
  const ranges = [...String(hoursText || "").matchAll(/(\d{1,2}:\d{2})\s*[~∼～-]\s*(\d{1,2}:\d{2})/g)];
  const isPlain = ranges.length === 1 && !/[월화수목금토일]요일|평일|주말|휴게|브레이크|break/i.test(hoursText);
  if (!isPlain) {
    return null;
  }
  const isAlwaysOpen = /연중\s*무휴|없음/.test(closedText || "");
  const weekly = String(closedText || "").trim().match(/^매주\s*([월화수목금토일])요일$/);
  return {
    hours: [{
      days: parseDays("매일").filter((day) => day !== WEEKDAYS.indexOf(weekly?.[1] || "?")),
      open: toMinutes(ranges[0][1]),
      close: toMinutes(ranges[0][2]) + (toMinutes(ranges[0][2]) <= toMinutes(ranges[0][1]) ? DAY_MINUTES : 0),
      isUntilSoldOut: false,
    }],
    // 쉬는 날을 정확히 모르면 열려 있다고 단정하지 않습니다.
    isSure: isAlwaysOpen || Boolean(weekly),
  };
}

/**
 * 입력: 장소, 관광공사 이용 정보 목록.
 * 출력: {
 *   hours, breakTime, closed, notes, isSure, hoursSource: { key, asOf },
 *   menus: [{ name, price? }], menuSource: { key, asOf }, tourTexts: { hours, closed },
 * }. 아는 것이 없으면 빈 값.
 * 역할: 여러 자료 가운데 시간은 최근 책자를, 메뉴는 값이 적힌 자료를 먼저 쓴다.
 * 호출 예시: getShopInfo(place, detail.amenities).menus
 */
export function getShopInfo(place, amenities = []) {
  const known = Object.keys(SOURCES).filter((key) => place.awards?.[key]);
  const hoursKey = known.find((key) => place.awards[key].hours);
  const withMenus = known.filter((key) => Array.isArray(place.awards[key].menus) && place.awards[key].menus.length > 0);
  const menuKey = withMenus.find((key) => place.awards[key].menus.some(({ price }) => price > 0)) || withMenus[0];
  const amenity = (key) => amenities.find((item) => item.key === key)?.value || "";
  const detail = place.awards?.[hoursKey] || {};
  const tourTexts = hoursKey ? { hours: "", closed: "" } : { hours: amenity("opentimefood"), closed: amenity("restdatefood") };
  // 최근 책자에 쉬는 시간이 없어도 다른 책자에 있으면 알리되, 확실하지 않다고 적습니다.
  const breakText = detail.break || known.map((key) => place.awards[key].break).find(Boolean) || "";
  const tour = readTourHours(tourTexts.hours, tourTexts.closed);
  const tourMenus = [amenity("firstmenu"), amenity("treatmenu")].flatMap((text) => text.split(/\s*[/,]\s*(?!\d{3})/))
    .filter(Boolean).map((name) => ({ name }));
  return {
    hours: hoursKey ? parseHours(detail.hours) : tour?.hours || [],
    breakTime: breakText ? breakText.split("-").map(toMinutes) : null,
    closed: parseClosed(detail.closed),
    notes: detail.notes || [],
    isSure: hoursKey ? breakText === (detail.break || "") : Boolean(tour?.isSure),
    hoursSource: hoursKey ? { key: hoursKey, asOf: detail.asOf } : null,
    menus: menuKey ? place.awards[menuKey].menus : [...new Map(tourMenus.map((menu) => [menu.name, menu])).values()],
    menuSource: menuKey ? { key: menuKey, asOf: place.awards[menuKey].asOf } : null,
    tourTexts,
  };
}

/**
 * 입력: 장소.
 * 출력: 문을 닫았거나 옮겨서 찾아가면 안 되는 곳인지 여부.
 * 역할: 목록과 지도에서 헛걸음할 곳을 권하지 않게 한다.
 * 호출 예시: places.filter((place) => !isShopGone(place))
 */
export function isShopGone(place) {
  return ["closed", "moved"].includes(place.shopStatus?.code);
}

/**
 * 입력: 날짜 값. 한국 시각을 UTC 자리에 옮겨 둔 것이다.
 * 출력: 그날이 쉬는 주의 쉬는 요일인지 여부.
 * 역할: "매월 둘째·넷째 주 수요일"과 "마지막 주"를 계산한다.
 * 호출 예시: isMonthlyClosed(parseClosed("2·4수"), koreaDate)
 */
function isMonthlyClosed(closed, koreaDate) {
  const day = koreaDate.getUTCDate();
  const lastDay = new Date(Date.UTC(koreaDate.getUTCFullYear(), koreaDate.getUTCMonth() + 1, 0)).getUTCDate();
  return closed.some(({ weeks, days }) => weeks.length > 0 && days.includes(koreaDate.getUTCDay())
    && (weeks.includes(Math.ceil(day / 7)) || (weeks.includes(LAST_WEEK) && day + 7 > lastDay)));
}

/**
 * 입력: 장소, getShopInfo()가 준 정보, 지금 시각(Date).
 * 출력: { tone, label, values, about }. 알 수 없으면 null. label은 t()로 옮길 틀이다.
 * 역할: 신고된 폐업·이전·휴업을 먼저 알리고, 영업 중이면 시각으로 열렸는지 계산한다.
 * 호출 예시: getShopState(place, getShopInfo(place), new Date())?.label === "영업 중"
 */
export function getShopState(place, info, now) {
  const reported = REPORTED[place.shopStatus?.code];
  if (reported) {
    return { ...reported, values: {} };
  }
  if (info.hours.length === 0) {
    // 신고 자료로는 문을 닫지 않았다는 것까지만 알 수 있습니다.
    return place.shopStatus?.code === "open" ? { tone: "known", label: "폐업 신고 없음", values: {}, about: "" } : null;
  }
  const korea = new Date(now.getTime() + KOREA_OFFSET_MS);
  const minutes = korea.getUTCHours() * 60 + korea.getUTCMinutes();
  const hoursOn = (daysAgo) => {
    const date = new Date(korea.getTime() - daysAgo * DAY_MINUTES * MINUTE_MS);
    return isMonthlyClosed(info.closed, date) ? [] : info.hours.filter(({ days }) => days.includes(date.getUTCDay()));
  };
  // 어제 밤 늦게까지 여는 가게는 오늘 새벽에도 열려 있습니다.
  const isLateNight = hoursOn(1).some(({ close }) => minutes < close - DAY_MINUTES);
  const today = hoursOn(0);
  const current = today.find(({ open, close }) => minutes >= open && minutes < close);
  const weekday = korea.getUTCDay();
  // "5~8월은 월요일도 영업"처럼 오늘에 걸리는 안내가 있으면 계산이 틀릴 수 있습니다.
  const hasException = info.notes.some((note) => note.includes(`${WEEKDAYS[weekday]}요일`)
    || (note.startsWith("주말") && [0, 6].includes(weekday)));
  const about = info.isSure && !hasException ? "" : "쉬는 날이나 시간이 다를 수 있어요.";
  if (current && !isLateNight && info.breakTime && minutes >= info.breakTime[0] && minutes < info.breakTime[1]) {
    return { tone: "rest", label: "쉬는 시간 · {time}에 다시 열어요", values: { time: toClock(info.breakTime[1]) }, about };
  }
  if (isLateNight || current) {
    const close = isLateNight ? Math.max(...hoursOn(1).map((item) => item.close)) : current.close;
    if (!isLateNight && current.isUntilSoldOut) {
      return { tone: "open", label: "영업 중 · 재료가 떨어지면 닫아요", values: {}, about };
    }
    return current?.close - current?.open >= DAY_MINUTES
      ? { tone: "open", label: "영업 중 · 24시간", values: {}, about }
      : { tone: "open", label: "영업 중 · {time}까지", values: { time: toClock(close) }, about };
  }
  if (today.length === 0) {
    return { tone: "rest", label: "오늘 쉬는 날", values: {}, about };
  }
  const next = today.find(({ open }) => minutes < open);
  return next
    ? { tone: "rest", label: "영업 전 · {time}에 열어요", values: { time: toClock(next.open) }, about }
    : { tone: "rest", label: "오늘 영업 끝", values: {}, about };
}

/**
 * 입력: 요일 번호 목록, 화면 언어의 locale, 문장 틀 번역 함수.
 * 출력: "월~금" 같은 요일 글자.
 * 역할: 이어진 요일은 줄여 적는다.
 * 호출 예시: describeDays([1, 2, 3], "ko-KR", t) === "월~수"
 */
function describeDays(days, locale, t) {
  if (days.length === 7) {
    return t("매일");
  }
  // 2026-02-01은 일요일입니다.
  const name = (day) => new Date(Date.UTC(2026, 1, 1 + day)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" });
  const runs = [];
  days.forEach((day) => {
    const run = runs.at(-1);
    if (run && (run.at(-1) + 1) % 7 === day) {
      run.push(day);
    } else {
      runs.push([day]);
    }
  });
  return runs.map((run) => (run.length > 2 ? `${name(run[0])}~${name(run.at(-1))}` : run.map(name).join("·"))).join("·");
}

/**
 * 입력: getShopInfo()가 준 정보, locale, 문장 틀 번역 함수.
 * 출력: [이름, 값] 줄 목록.
 * 역할: 영업시간, 쉬는 시간, 쉬는 날을 화면 언어로 적는다. 관광공사 글자는 받은 그대로 적는다.
 * 호출 예시: describeHours(info, "ko-KR", t) // [["영업시간", ["매일 08:00~22:00"]]]
 */
export function describeHours(info, locale, t) {
  if (!info.hoursSource) {
    return [["영업시간", [info.tourTexts.hours]], ["쉬는 날", [info.tourTexts.closed]]].filter(([, [text]]) => text);
  }
  const hours = info.hours.map(({ days, open, close, isUntilSoldOut }) => {
    const day = describeDays(days, locale, t);
    if (close - open >= DAY_MINUTES) {
      return t("{days} 24시간", { days: day });
    }
    return isUntilSoldOut ? t("{days} {open}부터 재료가 떨어질 때까지", { days: day, open: toClock(open) }) : `${day} ${toClock(open)}~${toClock(close)}`;
  });
  const weeks = info.closed.map((rule) => {
    const days = describeDays(rule.days, locale, t);
    if (rule.weeks.length === 0) {
      return t("매주 {days}", { days });
    }
    return rule.weeks.includes(LAST_WEEK) ? t("매월 마지막 주 {days}", { days }) : t("매월 {weeks}번째 {days}", { weeks: rule.weeks.join("·"), days });
  });
  return [
    ["영업시간", hours],
    ["쉬는 시간", info.breakTime ? [info.breakTime.map(toClock).join("~")] : []],
    ["쉬는 날", [...weeks, ...info.notes.map((note) => t(note))]],
  ].filter(([, texts]) => texts.length > 0);
}

/**
 * 입력: getShopState()가 준 상태, 문장 틀 번역 함수.
 * 출력: 상태 태그.
 * 역할: 색만으로 구분하지 않도록 글자를 함께 쓴다.
 * 호출 예시: createStateTag(state, t)
 */
function createStateTag({ tone, label, values }, t) {
  return element("span", `shop-state shop-state--${tone}`, t(label, values));
}

/**
 * 입력: 원 단위 값, 문장 틀 번역 함수.
 * 출력: "8,000원" 같은 글자.
 * 역할: 목록과 상세가 같은 모양으로 값을 적게 한다.
 * 호출 예시: formatPrice(8000, t) === "8,000원"
 */
export function formatPrice(price, t) {
  return t("{price}원", { price: Number(price).toLocaleString("ko-KR") });
}

/**
 * 입력: 장소, 지금 시각, 문장 틀 번역 함수.
 * 출력: 목록에 붙일 상태와 대표 메뉴 한 줄. 아는 것이 없으면 null.
 * 역할: 상세를 열지 않아도 지금 갈 수 있는지와 얼마쯤인지 알게 한다.
 * 호출 예시: row.append(...[createShopSummary(place, new Date(), message)].filter(Boolean))
 */
export function createShopSummary(place, now, t) {
  const info = getShopInfo(place);
  const state = getShopState(place, info, now);
  const picks = info.menus.slice(0, SUMMARY_MENU_COUNT);
  // 한 줄에 두 언어가 섞이지 않게, 메뉴 이름을 모두 옮길 수 있을 때만 옮긴 이름을 씁니다.
  const isTranslated = picks.every(({ name }) => t(name) !== name);
  const menus = picks.map(({ name, price }) => `${isTranslated ? t(name) : name}${price > 0 ? ` ${formatPrice(price, t)}` : ""}`);
  if (!state && menus.length === 0) {
    return null;
  }
  const line = element("p", "shop-summary");
  if (state) {
    line.append(createStateTag(state, t));
  }
  if (menus.length) {
    const text = element("span", "shop-summary__menu", menus.join(" · "));
    // 이미 화면 언어로 적었으므로 조각마다 다시 옮기지 않습니다.
    text.dataset.keepKorean = "true";
    line.append(text);
  }
  return line;
}

/**
 * 입력: { place, amenities, now, locale, t, onOrder }. onOrder는 메뉴로 주문 카드를 여는 동작이고, 필요 없으면 비운다.
 * 출력: 영업 상태, 시간, 메뉴와 값, 출처를 담은 칸. 가게가 아니거나 알릴 것이 없으면 숨긴 칸.
 * 역할: 늦게 온 관광공사 정보로 갈아 끼울 수 있도록 늘 같은 자리를 차지한다.
 * 호출 예시: body.append(createShopInfoPanel({ place, amenities, now: new Date(), locale: "ko-KR", t: message }))
 */
export function createShopInfoPanel({ place, amenities, now, locale, t, onOrder = null }) {
  const panel = element("section", "px-panel shop-info");
  panel.dataset.shopInfo = place.placeContentId;
  const info = getShopInfo(place, amenities);
  const state = getShopState(place, info, now);
  const rows = describeHours(info, locale, t);
  panel.hidden = !isFoodPlace(place) || (!state && rows.length === 0 && info.menus.length === 0);
  if (panel.hidden) {
    return panel;
  }
  panel.append(element("h3", "section-title", "영업 정보와 메뉴"));
  if (state) {
    const box = element("div", "shop-info__state");
    box.append(createStateTag(state, t));
    const { code, date, until, address, asOf } = place.shopStatus || {};
    const facts = [state.about && t(state.about)];
    if (REPORTED[code]) {
      facts.push(
        date && t(code === "opening" ? "영업 허가일: {date}" : "신고한 날: {date}", { date }),
        until && t("다시 여는 날: {date}", { date: until }),
        address && t("옮긴 곳: {address}", { address }),
        asOf && t("행정안전부 영업 허가 자료를 {date}에 확인했어요.", { date: asOf }),
      );
    }
    box.append(...facts.filter(Boolean).map((text) => element("p", "shop-info__fact", text)));
    panel.append(box);
  }
  if (place.shopStatus?.code === "mayHaveMoved") {
    panel.append(element("p", "shop-info__fact", t("주소가 바뀌었을 수 있어요. 새 주소로 보이는 곳: {address}", { address: place.shopStatus.address })));
  }
  if (rows.length) {
    const list = element("dl", "shop-info__hours");
    rows.forEach(([name, texts]) => {
      const value = element("dd");
      value.append(...texts.map((text) => element("span", "", text)));
      list.append(element("dt", "", name), value);
    });
    panel.append(list);
  }
  if (place.placeKind === "food") {
    // 1인분을 파는지 알려 주는 자료가 없어, 아는 척하지 않고 확인하는 방법을 알립니다.
    panel.append(element("p", "shop-info__fact", "혼자라면 1인분도 되는지 전화로 확인해 보세요."));
  }
  if (info.menus.length) {
    const list = element("ul", "shop-menu");
    list.append(...info.menus.slice(0, PANEL_MENU_COUNT).map(({ name, price }) => {
      const row = element("li", "shop-menu__row");
      row.append(element("span", "", name), ...(price > 0 ? [element("strong", "shop-menu__price", formatPrice(price, t))] : []));
      return row;
    }));
    panel.append(element("h4", "shop-info__title", "대표 메뉴"), list);
    if (onOrder) {
      const order = element("button", "px-button px-button--primary shop-info__link", "점원에게 보여주기");
      order.type = "button";
      order.addEventListener("click", () => onOrder(info.menus.slice(0, PANEL_MENU_COUNT)));
      panel.append(order);
    }
  }
  const sources = [info.hoursSource, info.menuSource].filter(Boolean)
    // 추천한 이유 칸이 같은 자료의 이름을 밝히면 날짜만 적습니다.
    .map(({ key, asOf }) => t(place.awards?.[key] ? "시간과 메뉴는 {date} 기준이에요." : SOURCES[key], { date: formatAsOf(asOf) }));
  panel.append(...[...new Set(sources)].map((text) => element("p", "shop-info__source", text)));
  const link = externalLink(naverMapSearchUrl(place.placeNameKo || place.placeName), "px-button px-button--ghost shop-info__link", "네이버 지도에서 지금 상태 보기");
  panel.append(element("p", "data-note", "시간과 값은 바뀔 수 있으니 가기 전에 확인해 주세요."), link);
  return panel;
}

/**
 * 입력: 장소.
 * 출력: 먹을 곳인지 여부.
 * 역할: 공원이나 박물관에 메뉴 칸을 붙이지 않는다.
 * 호출 예시: isFoodPlace({ placeKind: "food" }) === true
 */
export function isFoodPlace(place) {
  return FOOD_KINDS.includes(place.placeKind);
}

/**
 * 입력: 장소, 이용 정보 목록.
 * 출력: 메뉴 칸에 이미 나온 영업시간, 휴무일, 메뉴를 뺀 목록.
 * 역할: 같은 말을 상세에 두 번 적지 않는다.
 * 호출 예시: createPlaceAmenities(withoutShopAmenities(place, filled))
 */
export function withoutShopAmenities(place, amenities) {
  return isFoodPlace(place) ? amenities.filter(({ key }) => !AMENITY_KEYS.includes(key)) : amenities;
}
