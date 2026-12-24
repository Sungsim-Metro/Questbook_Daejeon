// @ts-check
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
// 중형택시 한 대에 타는 손님 수입니다.
const TAXI_SEATS = 4;

// 대전 시내버스 성인 교통카드 요금입니다. (2024-01-01 시행)
export const BUS_FARE_WON = 1500;

// 버스·지하철은 노선 자료가 없어 어림합니다. 정류장까지 앞뒤로 걷는 거리, 기다리는 시간, 정차를 포함한 속도입니다.
export const TRANSIT_WALK_METERS = 400;
const TRANSIT_WAIT_MINUTES = 8;
const TRANSIT_METERS_PER_MINUTE = 300;
// 공영자전거 타슈입니다. 빌리고 돌려주는 시간과, 시내에서 천천히 타는 속도입니다. 한 시간 안에 돌려주면 무료입니다.
const BIKE_HANDLING_MINUTES = 4;
const BIKE_METERS_PER_MINUTE = 200;

// 이동 방법마다의 그림, 이름, 걸리는 시간을 적는 문장입니다. 화면 어디서나 같은 표를 씁니다.
export const LEG_STYLES = {
  walk: { sign: "walk", label: "걷기", text: "걸어서 약 {minutes}분" },
  transit: { sign: "bus", label: "버스·지하철", text: "버스로 약 {minutes}분" },
  taxi: { sign: "taxi", label: "택시", text: "택시로 약 {minutes}분" },
  bike: { sign: "bike", label: "타슈", text: "자전거로 약 {minutes}분" },
};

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
 * 입력: 출발과 도착 좌표, 이동 방법(비우면 가까운 곳은 걷기, 먼 곳은 택시), { 버스를 타는 사람 수, 1분에 걷는 거리 }.
 * 출력: 이동 { key, from, to, path, mode, distanceMeters, walkMeters, cars, minutes, fareWon, isNaver }.
 * 역할: 경로 계산과 일정 화면이 같은 시간과 요금을 쓰게 한다. 택시비는 네 명마다 차 한 대, 버스비는 사람마다 더한다.
 * 호출 예시: estimateLeg(station, bakery, "transit", { people: 2 }).fareWon === 3000
 */
export function estimateLeg(from, to, mode = "", { people = 1, walkSpeed = WALK_METERS_PER_MINUTE } = {}) {
  const distanceMeters = Math.round(straightMeters(from, to) * STREET_DETOUR_FACTOR);
  const chosen = mode || (distanceMeters <= WALK_LIMIT_METERS ? "walk" : "taxi");
  const cars = Math.ceil(people / TAXI_SEATS);
  const { walkMeters = 0, minutes, fareWon = 0 } = {
    walk: () => ({ walkMeters: distanceMeters, minutes: distanceMeters / walkSpeed }),
    transit: () => ({
      walkMeters: TRANSIT_WALK_METERS,
      minutes: TRANSIT_WALK_METERS / walkSpeed + TRANSIT_WAIT_MINUTES + distanceMeters / TRANSIT_METERS_PER_MINUTE,
      fareWon: BUS_FARE_WON * people,
    }),
    taxi: () => ({ minutes: distanceMeters / RIDE_METERS_PER_MINUTE, fareWon: estimateTaxiFare(distanceMeters) * cars }),
    bike: () => ({ minutes: BIKE_HANDLING_MINUTES + distanceMeters / BIKE_METERS_PER_MINUTE }),
  }[chosen]();
  return {
    key: [from.latitude, from.longitude, to.latitude, to.longitude].map((value) => value.toFixed(4)).join(),
    from, to, path: [from, to], mode: chosen, distanceMeters, walkMeters, cars,
    minutes: Math.max(1, Math.round(minutes)), fareWon, isNaver: false,
  };
}

/**
 * 입력: 방문 순서대로 놓은 하루 계획 항목.
 * 출력: 항목마다 바로 앞 장소에서 오는 이동 하나. 첫 항목이나 위치를 모르는 구간은 null, 장소가 없는 식사·휴식은 undefined.
 *       이동의 모양은 estimateLeg()와 같다. path는 지도에 그릴 좌표다.
 * 역할: 네이버 응답을 기다리지 않고도 바로 보여 줄 어림값을 만든다.
 *       고른 이동 방법(item.routeLeg)은 앞 장소가 그대로일 때만 쓴다. 순서가 바뀌면 거리로 다시 정한다.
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
    const chosen = item.routeLeg?.fromId === (previous.instanceId || "") && LEG_STYLES[item.routeLeg.mode] ? item.routeLeg : {};
    return estimateLeg(from, to, chosen.mode, chosen);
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
    fareWon: response.fareWon ? response.fareWon * leg.cars : leg.fareWon,
    isNaver: true,
  };
}

/**
 * 입력: buildLegs()가 돌려준 이동 목록.
 * 출력: 합계 { distanceMeters, walkMeters, minutes, fareWon, rideCount, unknownCount }. 아는 구간이 없으면 null.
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
    walkMeters: add("walkMeters"),
    minutes: add("minutes"),
    fareWon: add("fareWon"),
    rideCount: known.filter((leg) => leg.fareWon > 0).length,
    // 첫 장소에는 앞 구간이 없으므로 세지 않습니다.
    unknownCount: legs.slice(1).filter((leg) => leg === null).length,
  };
}

/**
 * 입력: 하루 계획 항목, 같은 순서의 이동 목록, 출발 시각 "HH:MM".
 * 출력: { arrivals, endTime }. arrivals는 아직 안 간 곳의 도착 시각이고 다녀온 곳은 "". 자정을 넘기면 시각은 "".
 * 역할: 지금(또는 아침에) 출발하면 언제 어디에 있을지 알려 준다. 모르는 이동은 0분으로 본다.
 *       문 여는 시각(item.opensAt)보다 일찍 닿으면 그때까지 기다린다.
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
    const [openHour, openMinute] = (item.opensAt || "00:00").split(":").map(Number);
    clock = Math.max(clock, openHour * 60 + openMinute);
    clock += Math.max(0, Number(item.estimatedMinutes) || 0);
    return arrival;
  });
  return { arrivals, endTime: items.some((item) => !item.visited) ? format(clock) : "" };
}
