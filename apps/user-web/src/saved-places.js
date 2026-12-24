// 가고 싶은 곳(하트로 저장한 장소)을 이 기기에 보관합니다. 화면은 app.js가 그립니다.
//
// 날짜를 정하지 않은 곳은 여기에, 날짜를 정한 곳은 day-plan.js에 둡니다. 같은 곳이 양쪽에 있어도 됩니다.

import { isSamePlace, toPlanItem } from "./day-plan.js";
import { createSign } from "./pictures.js";

// 브라우저에 저장할 장소 목록의 키입니다.
export const SAVED_PLACES_KEY = "questbook:user-web:saved-places";

/**
 * 입력: 저장된 JSON 문자열 또는 null.
 * 출력: 저장한 장소 목록. 최근에 저장한 곳이 앞에 온다.
 * 역할: 저장 값이 없거나 깨졌어도 빈 목록으로 시작한다.
 * 호출 예시: const places = parseSavedPlaces(localStorage.getItem(SAVED_PLACES_KEY))
 */
export function parseSavedPlaces(raw) {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.filter((place) => place?.instanceId && place.placeName) : [];
  } catch (error) {
    return [];
  }
}

/**
 * 입력: 저장한 장소 목록, 장소.
 * 출력: 저장한 곳이면 true.
 * 역할: 하트를 채울지 정한다.
 * 호출 예시: isPlaceSaved(state.savedPlaces, quest)
 */
export function isPlaceSaved(savedPlaces, place) {
  return savedPlaces.some((saved) => isSamePlace(saved, place));
}

/**
 * 입력: 저장한 장소 목록, 장소.
 * 출력: 새 목록. 없던 곳이면 맨 앞에 더하고, 있던 곳이면 뺀다.
 * 역할: 하트를 누를 때마다 저장과 취소를 오간다.
 * 호출 예시: const next = toggleSavedPlace(state.savedPlaces, quest)
 */
export function toggleSavedPlace(savedPlaces, place) {
  return isPlaceSaved(savedPlaces, place)
    ? savedPlaces.filter((saved) => !isSamePlace(saved, place))
    : [toPlanItem(place), ...savedPlaces];
}

/**
 * 입력: 장소, 저장했는지 여부, 문장 틀 번역 함수, 눌렀을 때 할 일.
 * 출력: 하트와 "저장" 글자가 있는 단추.
 * 역할: 장소가 나오는 모든 화면에서 같은 모양, 같은 자리의 저장 단추를 쓴다.
 * 호출 예시: card.append(createSaveButton({ place, isSaved, t: message, onToggle }))
 */
export function createSaveButton({ place, isSaved, t, onToggle }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "save-button";
  // 다른 화면에서 저장을 바꿔도 이 단추를 찾아 맞출 수 있게 장소를 기억합니다.
  button.placeRef = place;
  updateSaveButton(button, isSaved, t);
  button.addEventListener("click", () => onToggle(place));
  return button;
}

/**
 * 입력: createSaveButton()이 만든 단추, 저장했는지 여부, 문장 틀 번역 함수.
 * 출력: 없음.
 * 역할: 목록을 다시 그리지 않고 하트만 바꿔, 보던 자리와 초점을 지킨다.
 * 호출 예시: updateSaveButton(button, true, message)
 */
export function updateSaveButton(button, isSaved, t) {
  const label = document.createElement("span");
  // 사진 저장과 뜻이 달라, 언어에 따라 다른 낱말을 쓸 수 있게 열쇠를 나눕니다.
  label.textContent = isSaved ? "저장함" : t("장소 저장");
  button.replaceChildren(createSign(isSaved ? "heart" : "heart-empty"), label);
  button.setAttribute("aria-pressed", String(isSaved));
  button.setAttribute("aria-label", t("{place} 저장", { place: button.placeRef.placeName }));
}
