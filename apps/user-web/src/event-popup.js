// @ts-check
// 대전에서 열리는 축제와 행사를 알리는 시트를 만듭니다. 언제 띄울지와 통신은 app.js가 맡습니다.

import { externalLink } from "./naver-tools.js";
import { createCategoryIcon } from "./pictures.js";
import { createPlaceRow } from "./place-picker.js";

// 이미 알린 행사를 기기에 보관하는 키입니다.
export const SEEN_EVENTS_KEY = "questbook:user-web:seen-events";

// 대전시가 운영하는 대전관광 누리집의 축제 목록입니다. 행사 이름, 기간, 장소의 출처로 밝힙니다.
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

// 자주 바뀌는 누리집 분류입니다. 축제 뒤에 보여 주고, 이것만으로는 팝업을 띄우지 않습니다.
const STAGE_KINDS = ["공연", "전시"];

/**
 * 입력: 대전관광 누리집 행사(서버 cityEvents 항목).
 * 출력: 한국관광공사 행사와 같은 이름의 값을 쓰는 행사.
 * 역할: 팝업에서 한국관광공사 행사와 함께 보여 준다. 저장할 때는 toEventPlace()로 장소처럼 바꾼다.
 * 호출 예시: payload.cityEvents.map(toCityEvent)
 */
export function toCityEvent({ id, title, kind, eventStart, eventEnd, venue, url, eventHours }) {
  return {
    placeContentId: `djt-${id}`, placeName: title, kind, venue, url: String(url || "").startsWith("https://") ? url : "",
    availableFrom: eventStart, availableUntil: eventEnd, eventHours: eventHours || null,
  };
}

/**
 * 입력: 누리집에 적힌 행사 장소.
 * 출력: 지도에서 찾을 수 있는 건물이나 동네 이름.
 * 역할: "대전시립미술관 - 1전시실", "중앙시장 내 화월통 일원"처럼 덧붙은 말을 뗀다.
 * 호출 예시: getVenueName("중앙시장 내 화월통 일원") === "중앙시장"
 */
export function getVenueName(venue) {
  return String(venue || "").split(/\s+-\s+|[,(]|\s+내\s+/)[0].replace(/\s*(일원|일대)$/, "").trim();
}

/**
 * 입력: 행사 장소, 대전 전체 장소 목록.
 * 출력: 행사가 열리는 장소. 모르면 undefined.
 * 역할: 누리집은 좌표를 주지 않아, 이미 받아 둔 장소에서 같은 이름을 찾는다. 이름이 여럿 맞으면 가장 긴 것이 정확하다.
 * 호출 예시: findVenuePlace("대전예술의전당 아트홀", state.mapPlaces)
 */
export function findVenuePlace(venue, places) {
  const toKey = (text) => String(text || "").replace(/[^\p{L}\p{N}]/gu, "");
  const key = toKey(getVenueName(venue));
  return places
    .map((place) => ({ place, name: toKey(place.placeNameKo || place.placeName) }))
    .filter(({ name }) => name.length >= 4 && key.startsWith(name))
    .sort((left, right) => right.name.length - left.name.length)[0]?.place;
}

/**
 * 입력: 누리집 행사, 행사가 열리는 장소(모르면 undefined).
 * 출력: 저장하고 일정에 넣을 수 있는 장소.
 * 역할: 행사 이름으로 저장하되, 이동 시간과 지도에는 열리는 곳의 좌표를 쓴다.
 * 호출 예시: toEventPlace(event, findVenuePlace(event.venue, state.mapPlaces))
 */
export function toEventPlace(event, venuePlace) {
  return {
    instanceId: `event:${event.placeContentId}`,
    placeName: event.placeName,
    placeNameKo: event.placeName,
    venue: event.venue,
    roadAddress: venuePlace?.roadAddress || event.venue,
    category: STAGE_KINDS.includes(event.kind) ? "culture" : "festival",
    placeLatitude: venuePlace?.placeLatitude ?? null,
    placeLongitude: venuePlace?.placeLongitude ?? null,
    estimatedMinutes: STAGE_KINDS.includes(event.kind) ? 90 : 60,
    availableFrom: event.availableFrom,
    availableUntil: event.availableUntil,
    eventHours: event.eventHours,
  };
}

/**
 * 입력: 행사 목록, 오늘 날짜.
 * 출력: 끝난 행사를 뺀 새 목록. 축제가 먼저, 공연과 전시가 다음이다. 진행 중인 행사는 곧 끝나는 순서, 예정 행사는 곧 시작하는 순서다.
 * 역할: 두 곳에서 받은 행사를 서두를 순서로 섞는다.
 * 호출 예시: sortEvents([...places, ...cityEvents], todayKey)
 */
export function sortEvents(events, todayKey) {
  const rank = (event) => (STAGE_KINDS.includes(event.kind) ? "1" : "0")
    + (event.availableFrom > todayKey ? `1${event.availableFrom}` : `0${event.availableUntil}`);
  return events.filter((event) => event.availableUntil >= todayKey)
    .sort((left, right) => rank(left).localeCompare(rank(right)));
}

/**
 * 입력: 행사 목록, 이미 알린 값 목록, 오늘 날짜.
 * 출력: 아직 알리지 않은 소식이 있으면 true.
 * 역할: 앱을 열 때마다 같은 팝업이 뜨지 않게 한다. 자주 바뀌는 공연과 전시만으로는 띄우지 않는다.
 * 호출 예시: if (hasNewEvents(events, seen, todayKey)) openEventSheet()
 */
export function hasNewEvents(events, seen, todayKey) {
  return events.some((event) => !STAGE_KINDS.includes(event.kind) && !seen.includes(getEventKey(event, todayKey)));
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
 * 입력: 누리집의 분류(축제, 행사, 공연, 전시).
 * 출력: 분류 그림.
 * 역할: 허락받지 않은 포스터 대신 앱의 그림으로 종류를 알린다.
 * 호출 예시: createKindThumb("공연")
 */
function createKindThumb(kind) {
  const thumb = document.createElement("span");
  thumb.className = "place-row__thumb is-icon";
  thumb.append(createCategoryIcon(STAGE_KINDS.includes(kind) ? "culture" : "festival"));
  return thumb;
}

/**
 * 입력: 누리집 행사, 문장 틀 번역 함수.
 * 출력: 누리집 상세를 새 창으로 여는 링크.
 * 역할: 행사마다 출처를 바로 확인하게 한다.
 * 호출 예시: buttons: [createSourceLink(event, t)]
 */
function createSourceLink(event, t) {
  const link = externalLink(event.url, "text-link event-row__link", "자세히");
  link.setAttribute("aria-label", t("{place} 대전관광 누리집에서 보기", { place: event.placeName }));
  return link;
}

/**
 * 입력: {
 *   events: 행사 목록, todayKey: 오늘 날짜, formatDay: 날짜 표시 함수, t: 문장 틀 번역 함수,
 *   pendingNote: 아직 받지 못했음을 알리는 줄(다 받았으면 null),
 *   createThumb(event): 사진이나 그림, createActions(event): 저장과 일정에 넣기 단추 목록, onOpen(event): 행사를 눌렀을 때 할 일, onClose(): 닫기,
 * }.
 * 출력: 행사 시트 본문.
 * 역할: 행사마다 상태, 기간, 장소를 보여 주고 그 자리에서 저장하거나 일정에 넣게 한다. 누리집 행사는 출처인 누리집 상세로 잇는다.
 * 호출 예시: openSheetPanel(sheet, "대전 축제·행사", "event-sheet-title", createEventBody(options), closeEventSheet)
 */
export function createEventBody({ events, todayKey, formatDay, t, pendingNote = null, createThumb, createActions, onOpen, onClose }) {
  const body = document.createElement("div");
  body.className = "quest-sheet__body event-list";
  events.forEach((event) => {
    const { isOpen, status, period } = describeEvent(event, todayKey, formatDay, t);
    const row = createPlaceRow({
      name: event.placeName,
      thumb: event.url ? createKindThumb(event.kind) : createThumb(event),
      detail: period,
      onOpen: event.url ? null : () => onOpen(event),
      buttons: [],
    });
    row.dataset.eventId = event.placeContentId;
    const actions = document.createElement("div");
    actions.className = "event-row__actions";
    actions.append(...createActions(event));
    row.append(actions);
    // 누리집은 국문 이름만 줍니다.
    if (event.url) {
      row.querySelector("strong").dataset.keepKorean = "true";
    }
    row.classList.add("event-row");
    const badge = document.createElement("span");
    badge.className = "event-row__status";
    badge.classList.toggle("is-open", isOpen);
    badge.textContent = status;
    row.querySelector(".place-row__text").prepend(badge);
    const place = event.venue || event.roadAddress;
    if (place) {
      const address = document.createElement("span");
      address.className = "place-row__detail";
      // 장소와 주소는 국문 자료뿐이라 그대로 둡니다.
      address.dataset.keepKorean = "true";
      address.textContent = place;
      row.querySelector(".place-row__text").append(address);
    }
    if (event.url) {
      row.querySelector(".place-row__text").append(createSourceLink(event, t));
    }
    body.append(row);
  });

  const note = events.length === 0 && pendingNote ? pendingNote : document.createElement("p");
  if (note !== pendingNote) {
    note.className = "data-note";
    note.textContent = events.length > 0
      ? "출처: 대전관광 누리집(대전광역시), 한국관광공사(TourAPI)"
      : "앞으로 한 달 안에 알려 드릴 행사를 찾지 못했어요.";
  }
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
