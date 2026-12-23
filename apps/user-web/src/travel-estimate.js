// "오늘" 탭에서 장소 사이의 이동 거리·시간·비용을 계산합니다. 통신과 화면은 다루지 않습니다.
//
// 네이버 지도 Directions 5는 자동차 경로만 줍니다. 가까운 곳은 걷는다고 보고 직선거리로 어림하고,
// 먼 곳은 네이버 응답이 있으면 그 값을, 없으면 대전 택시 요금표로 어림한 값을 씁니다.

// 걷기·차량 기준입니다. 서버 application/course_planner.py와 같은 값입니다.
const STREET_DETOUR_FACTOR = 1.3;
const WALK_METERS_PER_MINUTE = 67;
const WALK_LIMIT_METERS = 1500;
const RIDE_METERS_PER_MINUTE = 330;

// 대전 중형택시 요금입니다. 2026-11-01 시행: 기본 1.65km 4,800원, 이후 125m마다 100원.
// 느리게 갈 때 붙는 시간 요금과 심야 할증은 넣지 않습니다.
const TAXI_BASE_WON = 4800;
const TAXI_BASE_METERS = 1650;
const TAXI_STEP_METERS = 125;
const TAXI_STEP_WON = 100;

// 대전 시내버스 성인 교통카드 요금입니다. (2024-01-01 시행)
export const BUS_FARE_WON = 1500;

/**
 * 입력: 두 좌표 { latitude, longitude }.
 * 출력: 직선거리(m).
 * 역할: 지구를 구로 보고 두 지점의 거리를 잰다.
 * 호출 예시: straightMeters(station, bakery)
 */
export function straightMeters(from, to) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeGap = toRadians(to.latitude - from.latitude);
  const longitudeGap = toRadians(to.longitude - from.longitude);
  const chord = Math.sin(latitudeGap / 2) ** 2
    + Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.sin(longitudeGap / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(chord));
}

/**
 * 입력: 길 거리(m).
 * 출력: 택시 요금(원).
 * 역할: 네이버 응답이 없을 때 거리 요금만으로 어림한다.
 * 호출 예시: estimateTaxiFare(1650) === 4800
 */
export function estimateTaxiFare(meters) {
  return TAXI_BASE_WON + Math.ceil(Math.max(0, meters - TAXI_BASE_METERS) / TAXI_STEP_METERS) * TAXI_STEP_WON;
}

/**
 * 입력: 하루 계획 항목.
 * 출력: { latitude, longitude }. 좌표가 없으면 null.
 * 역할: 직접 적은 곳처럼 위치를 모르는 항목을 가려낸다.
 * 호출 예시: const point = getPoint(item)
 */
function getPoint(item) {
  return Number.isFinite(item.placeLatitude) && Number.isFinite(item.placeLongitude)
    ? { latitude: item.placeLatitude, longitude: item.placeLongitude } : null;
}

/**
 * 입력: 방문 순서대로 놓은 하루 계획 항목.
 * 출력: 항목마다 바로 앞 장소에서 오는 이동 하나. 첫 항목이나 위치를 모르는 구간은 null, 장소가 없는 식사·휴식은 undefined.
 *       이동은 { key, from, to, path, mode, distanceMeters, minutes, fareWon, isNaver }. path는 지도에 그릴 좌표다.
 * 역할: 네이버 응답을 기다리지 않고도 바로 보여 줄 어림값을 만든다.
 * 호출 예시: const legs = buildLegs(items)
 */
export function buildLegs(items) {
  // 장소가 없는 식사나 휴식은 머문 자리에서 하는 일로 보고, 그 앞 장소에서 이동을 이어 갑니다.
  const isBreak = (item) => Boolean(item.slot) && !getPoint(item);
  return items.map((item, index) => {
    if (isBreak(item)) {
      return undefined;
    }
    const previous = items.slice(0, index).filter((other) => !isBreak(other)).at(-1);
    const from = previous ? getPoint(previous) : null;
    const to = getPoint(item);
    if (!from || !to) {
      return null;
    }
    const distanceMeters = Math.round(straightMeters(from, to) * STREET_DETOUR_FACTOR);
    const isWalk = distanceMeters <= WALK_LIMIT_METERS;
    return {
      key: [from.latitude, from.longitude, to.latitude, to.longitude].map((value) => value.toFixed(4)).join(),
      from,
      to,
      path: [from, to],
      mode: isWalk ? "walk" : "taxi",
      distanceMeters,
      minutes: Math.max(1, Math.round(distanceMeters / (isWalk ? WALK_METERS_PER_MINUTE : RIDE_METERS_PER_MINUTE))),
      fareWon: isWalk ? 0 : estimateTaxiFare(distanceMeters),
      isNaver: false,
    };
  });
}

/**
 * 입력: 어림한 이동, 택시 예상 응답(없으면 undefined).
 * 출력: 네이버 값으로 바꾼 이동. 쓸 수 없는 응답이면 어림한 이동 그대로.
 * 역할: 키가 없거나 경로를 못 찾아도 화면이 비지 않게 한다.
 * 호출 예시: const leg = applyNaverEstimate(estimated, response)
 */
export function applyNaverEstimate(leg, response) {
  if (!leg || leg.mode !== "taxi" || !response?.available) {
    return leg;
  }
  const road = (response.path || []).map(([longitude, latitude]) => ({ latitude, longitude }));
  return {
    ...leg,
    // 도로는 장소 앞길에서 시작하고 끝나므로, 핀과 이어지게 두 장소를 앞뒤에 붙입니다.
    path: road.length > 1 ? [leg.from, ...road, leg.to] : leg.path,
    distanceMeters: response.distanceMeters,
    minutes: response.minutes,
    fareWon: response.fareWon || leg.fareWon,
    isNaver: true,
  };
}

/**
 * 입력: buildLegs()가 돌려준 이동 목록.
 * 출력: 합계 { distanceMeters, minutes, fareWon, rideCount, unknownCount }. 아는 구간이 없으면 null.
 * 역할: 하루 이동을 한눈에 보게 더하고, 위치를 몰라 빠진 구간 수도 알린다.
 * 호출 예시: const totals = sumLegs(legs)
 */
export function sumLegs(legs) {
  const known = legs.filter(Boolean);
  if (known.length === 0) {
    return null;
  }
  const add = (field) => known.reduce((total, leg) => total + leg[field], 0);
  return {
    distanceMeters: add("distanceMeters"),
    minutes: add("minutes"),
    fareWon: add("fareWon"),
    rideCount: known.filter((leg) => leg.mode === "taxi").length,
    // 첫 장소에는 앞 구간이 없으므로 세지 않습니다.
    unknownCount: legs.slice(1).filter((leg) => leg === null).length,
  };
}

/**
 * 입력: 하루 계획 항목, 같은 순서의 이동 목록, 출발 시각 "HH:MM".
 * 출력: { arrivals, endTime }. arrivals는 아직 안 간 곳의 도착 시각이고 다녀온 곳은 "". 자정을 넘기면 시각은 "".
 * 역할: 지금(또는 아침에) 출발하면 언제 어디에 있을지 알려 준다. 모르는 이동은 0분으로 본다.
 * 호출 예시: getPlanTimes(items, legs, "10:00").arrivals[1] === "10:40"
 */
export function getPlanTimes(items, legs, startTime) {
  const [hour, minute] = startTime.split(":").map(Number);
  // 5분 단위로 올려 적습니다. 어림값을 분 단위로 적으면 정확해 보여서 오해를 줍니다.
  const format = (total) => {
    const rounded = Math.ceil(total / 5) * 5;
    return rounded < 24 * 60
      ? `${String(Math.floor(rounded / 60)).padStart(2, "0")}:${String(rounded % 60).padStart(2, "0")}` : "";
  };
  let clock = hour * 60 + minute;
  const arrivals = items.map((item, index) => {
    if (item.visited) {
      return "";
    }
    clock += legs[index]?.minutes || 0;
    const arrival = format(clock);
    clock += Math.max(0, Number(item.estimatedMinutes) || 0);
    return arrival;
  });
  return { arrivals, endTime: items.some((item) => !item.visited) ? format(clock) : "" };
}
