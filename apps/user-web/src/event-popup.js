// 대전에서 열리는 축제와 행사를 알리는 시트를 만듭니다. 언제 띄울지와 통신은 app.js가 맡습니다.

import { externalLink } from "./naver-tools.js";
import { createPlaceRow } from "./place-picker.js";

// 이미 알린 행사를 기기에 보관하는 키입니다.
export const SEEN_EVENTS_KEY = "questbook:user-web:seen-events";

// 대전시가 운영하는 대전관광 누리집의 축제 목록입니다. 공개 API가 없어 내용을 옮기지 않고 연결만 합니다.
const DAEJEON_TOUR_EVENTS_URL = "https://daejeontour.co.kr/festival_djt";

/**
 * 입력: 행사(normalizeRecommendation 결과), 오늘 날짜.
 * 출력: 행사와 회차, 시작 여부를 구분하는 값.
 * 역할: 예정 소식과 시작 소식을 한 번씩만 알린다. 같은 축제도 다음 회차면 다시 알린다.
 * 호출 예시: getEventKey(event, "2026-12-23") === "123:2026-12-31:soon"
 */
export function getEventKey(event, todayKey) {
  return `${event.placeContentId}:${event.availableFrom}:${event.availableFrom > todayKey ? "soon" : "open"}`;
}

/**
 * 입력: 저장된 JSON 문자열 또는 null.
 * 출력: 이미 알린 행사 값 목록.
 * 역할: 저장 값이 없거나 깨졌어도 빈 목록으로 시작한다.
 * 호출 예시: parseSeenEvents(localStorage.getItem(SEEN_EVENTS_KEY))
 */
export function parseSeenEvents(raw) {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

/**
 * 입력: 행사 목록, 이미 알린 값 목록, 오늘 날짜.
 * 출력: 아직 알리지 않은 소식이 있으면 true.
 * 역할: 앱을 열 때마다 같은 팝업이 뜨지 않게 한다.
 * 호출 예시: if (hasNewEvents(events, seen, todayKey)) openEventSheet()
 */
export function hasNewEvents(events, seen, todayKey) {
  return events.some((event) => !seen.includes(getEventKey(event, todayKey)));
}

/**
 * 입력: 행사, 오늘 날짜, 날짜를 화면 언어로 바꾸는 함수, 문장 틀 번역 함수.
 * 출력: { isOpen: 지금 열리는지, status: "오늘까지" 같은 상태, period: 기간 }.
 * 역할: 지금 갈 수 있는지와 며칠 남았는지를 날짜를 세지 않고 알게 한다.
 * 호출 예시: describeEvent(event, "2026-12-23", formatContextDate, message).status
 */
export function describeEvent({ availableFrom: start, availableUntil: end }, todayKey, formatDay, t) {
  const isOpen = start <= todayKey;
  const daysLeft = Math.round((Date.parse(start) - Date.parse(todayKey)) / 86_400_000);
  const status = isOpen
    ? t(end === todayKey ? "오늘까지 열려요" : "지금 열려요")
    : daysLeft === 1 ? t("내일 시작해요") : t("{days}일 뒤 시작해요", { days: daysLeft });
  return { isOpen, status, period: start === end ? formatDay(start) : `${formatDay(start)} ~ ${formatDay(end)}` };
}

/**
 * 입력: {
 *   events: 행사 목록, todayKey: 오늘 날짜, formatDay: 날짜 표시 함수, t: 문장 틀 번역 함수,
 *   createThumb(event): 사진이나 그림, createSave(event): 하트 단추, onOpen(event): 행사를 눌렀을 때 할 일, onClose(): 닫기,
 * }.
 * 출력: 행사 시트 본문.
 * 역할: 행사마다 상태, 기간, 장소를 보여 주고 상세와 대전관광 누리집으로 잇는다.
 * 호출 예시: openSheetPanel(sheet, "대전 축제·행사", "event-sheet-title", createEventBody(options), closeEventSheet)
 */
export function createEventBody({ events, todayKey, formatDay, t, createThumb, createSave, onOpen, onClose }) {
  const body = document.createElement("div");
  body.className = "quest-sheet__body event-list";
  events.forEach((event) => {
    const { isOpen, status, period } = describeEvent(event, todayKey, formatDay, t);
    const row = createPlaceRow({
      name: event.placeName,
      thumb: createThumb(event),
      detail: period,
      onOpen: () => onOpen(event),
      buttons: [createSave(event)],
    });
    row.classList.add("event-row");
    const badge = document.createElement("span");
    badge.className = "event-row__status";
    badge.classList.toggle("is-open", isOpen);
    badge.textContent = status;
    row.querySelector(".place-row__text").prepend(badge);
    if (event.roadAddress) {
      const address = document.createElement("span");
      address.className = "place-row__detail";
      // 주소는 국문 자료뿐이라 그대로 둡니다.
      address.dataset.keepKorean = "true";
      address.textContent = event.roadAddress;
      row.querySelector(".place-row__text").append(address);
    }
    body.append(row);
  });

  const note = document.createElement("p");
  note.className = "data-note";
  note.textContent = events.length > 0
    ? "관광정보 제공: 한국관광공사(TourAPI)"
    : "앞으로 한 달 안에 알려 드릴 행사를 찾지 못했어요.";
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "px-button px-button--primary";
  closeButton.textContent = "확인";
  closeButton.addEventListener("click", onClose);
  body.append(
    note,
    externalLink(DAEJEON_TOUR_EVENTS_URL, "px-button px-button--ghost", "대전관광 누리집에서 더 보기"),
    closeButton,
  );
  return body;
}
