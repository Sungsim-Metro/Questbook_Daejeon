// @ts-check
// 이 기기에 남은 앱 자료를 세고, 지우고, 다른 기기로 옮길 묶음을 만드는 파일입니다.
// 저장하는 곳은 여러 파일에 나뉘어 있지만 이름은 모두 아래 앞말로 시작합니다.
import { DAY_PLAN_KEY } from "./day-plan.js";
import { SAVED_PLACES_KEY } from "./saved-places.js";

const PREFIXES = ["questbook:", "questbook."];

// 지난 일정은 이만큼만 기기에 남깁니다. 날짜마다 장소 정보가 함께 들어 계속 쌓이면 저장 공간이 모자라집니다.
const KEEP_PLAN_DAYS = 400;

// 옮길 자료입니다. 완료 기록과 도감은 서버에 있어 계정만 이으면 따라옵니다.
const TRANSFER_KEYS = { plans: DAY_PLAN_KEY, saved: SAVED_PLACES_KEY };

/**
 * 입력: 저장소, 저장 이름.
 * 출력: 읽은 값. 없거나 읽을 수 없으면 null.
 * 역할: 저장소가 막힌 브라우저나 깨진 값에서도 화면이 멈추지 않게 한다.
 * 호출 예시: readJson(localStorage, DAY_PLAN_KEY)
 */
function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

/**
 * 입력: 저장소.
 * 출력: { days: 일정이 있는 날 수, saved: 저장한 곳 수, bytes: 앱이 쓴 크기 }.
 * 역할: 무엇이 얼마나 저장되어 있는지 숫자로 보여 주게 한다.
 * 호출 예시: const { days, saved } = countDeviceData(localStorage)
 */
export function countDeviceData(storage) {
  const plans = readJson(storage, DAY_PLAN_KEY) || {};
  const saved = readJson(storage, SAVED_PLACES_KEY) || [];
  return {
    days: Object.values(plans).filter((plan) => plan?.items?.length > 0).length,
    saved: Array.isArray(saved) ? saved.length : Object.keys(saved).length,
    bytes: listKeys(storage).reduce((sum, key) => sum + key.length * 2 + (storage.getItem(key) || "").length * 2, 0),
  };
}

/**
 * 입력: 저장소.
 * 출력: 이 앱이 쓰는 저장 이름 목록.
 * 역할: 같은 주소의 다른 자료(지도, 로그인 회사)는 건드리지 않게 가린다.
 * 호출 예시: listKeys(localStorage)
 */
function listKeys(storage) {
  return Object.keys(storage).filter((key) => PREFIXES.some((prefix) => key.startsWith(prefix)));
}

/**
 * 입력: 저장소 목록, 남겨 둘 저장 이름.
 * 출력: 없음.
 * 역할: 여러 사람이 쓰는 기기에서 이 앱이 남긴 것을 모두 지운다.
 * 호출 예시: eraseDeviceData([localStorage, sessionStorage])
 */
export function eraseDeviceData(storages, kept = []) {
  storages.forEach((storage) => listKeys(storage).filter((key) => !kept.includes(key)).forEach((key) => storage.removeItem(key)));
}

/**
 * 입력: 저장소.
 * 출력: 다른 기기로 함께 보낼 { plans, saved }.
 * 역할: 기기에만 있는 일정과 저장한 곳을 옮기기 코드에 실어 보낸다.
 * 호출 예시: body.data = packDeviceData(localStorage)
 */
export function packDeviceData(storage) {
  return Object.fromEntries(Object.entries(TRANSFER_KEYS)
    .map(([name, key]) => [name, readJson(storage, key)])
    .filter(([, value]) => value));
}

/**
 * 입력: 저장소, 옮겨 온 자료.
 * 출력: 없음.
 * 역할: 비어 있는 것만 채워, 새 기기에서 이미 적은 일정을 덮어쓰지 않는다. 일정은 날짜마다 따진다.
 * 호출 예시: unpackDeviceData(localStorage, payload.data)
 */
export function unpackDeviceData(storage, data) {
  Object.entries(TRANSFER_KEYS).forEach(([name, key]) => {
    const incoming = data?.[name];
    if (!incoming || typeof incoming !== "object") {
      return;
    }
    const current = readJson(storage, key);
    const next = Array.isArray(incoming)
      ? (current?.length ? current : incoming)
      : { ...incoming, ...current };
    storage.setItem(key, JSON.stringify(next));
  });
}

/**
 * 입력: 날짜별 일정, 오늘 날짜(YYYY-MM-DD).
 * 출력: 오래 지난 날을 뺀 일정.
 * 역할: 기한 없이 쌓이지 않게 한다. 완료한 퀘스트는 서버의 모험 기록에 남아 있다.
 * 호출 예시: dropOldPlans(plans, "2026-12-24")
 */
export function dropOldPlans(plans, todayKey) {
  const oldest = new Date(new Date(`${todayKey}T00:00:00Z`).getTime() - KEEP_PLAN_DAYS * 86400000).toISOString().slice(0, 10);
  return Object.fromEntries(Object.entries(plans).filter(([dateKey]) => dateKey >= oldest));
}
