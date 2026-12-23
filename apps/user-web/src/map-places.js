// 지도에 어떤 장소를 어떤 크기로 그릴지 정하는 순수 함수 모음입니다. DOM과 지도 SDK를 쓰지 않습니다.

// 이 배율부터 일반 장소도 한 단계 크게 그리고 이름표를 답니다. 그 전에는 명소, 시장, 고른 곳만 답니다.
const STREET_ZOOM = 16;
// 더 확대할 수 없는 배율입니다. 같은 건물의 장소도 고를 수 있게 겹쳐도 모두 그립니다.
const MAX_DETAIL_ZOOM = 20;
// 핀 크기별 폭과 높이, 좌표에 닿는 끝점(px)입니다. 22x26 도트 그림을 1배, 1.5배, 2배로 그립니다.
export const PIN_SIZES = {
  small: { width: 22, height: 26, anchorX: 11, anchorY: 25 },
  medium: { width: 33, height: 39, anchorX: 16.5, anchorY: 37.5 },
  large: { width: 44, height: 52, anchorX: 22, anchorY: 50 },
};
const SIZE_STEPS = Object.keys(PIN_SIZES);
// 핀 둘레에 비워 둘 여백(px)입니다.
const PIN_GAP = 6;
// 핀 오른쪽 위에 붙는 "+3" 표시가 핀 밖으로 나가는 길이(px)입니다.
const MORE_MARK = { top: 8, right: 16 };
// 숫자로 묶은 표시의 크기(px)입니다. 많이 모인 곳일수록 크게 그립니다.
const CLUSTER_SIZES = [{ from: 30, size: 40 }, { from: 10, size: 34 }, { from: 0, size: 28 }];
// 이 거리(px) 안에 모인 장소를 숫자 하나로 묶습니다. 동네 배율부터는 가게를 하나씩 볼 수 있게 덜 묶습니다.
const CLUSTER_REACH = { far: 92, street: 48 };
// 같은 자리의 장소를 끝까지 확대해 펼칠 때 한 칸의 크기(px)입니다.
const SPREAD_STEP = 48;
// 이름표의 글자 폭과 안쪽 여백, 높이, 최대 폭(px)입니다. map-places.css와 styles.css의 값과 같아야 합니다.
const LABEL = { wide: 12, narrow: 8, padding: 14, height: 18, maxWidth: 92, featuredMaxWidth: 132 };
// 내 위치 캐릭터와 이름표가 덮는 자리입니다. 바닥 원의 중심에서 잰 거리(px)입니다.
const PLAYER_BOX = { left: -32, top: -57, right: 32, bottom: 32 };
// 전용 그림이 있는 대표 명소입니다. art는 marker-spot-*.svg의 이름이고, name은 국문 장소명입니다.
// 이름에 명소가 들어간 축제, 캠핑장, 호텔은 섞이지 않게 이름 전체를 비교합니다.
const LANDMARKS = [
  { art: "sungsimdang", name: /^성심당/ },
  { art: "arboretum", name: /^(대전 ?)?한밭수목원/ },
  { art: "hotspring", name: /^유성온천( ?(공원|지구|족욕장|족욕체험장|야외족욕체험장))?$/ },
  { art: "hanbit", name: /^(대전 ?)?(한빛탑|엑스포과학공원)/ },
  { art: "expobridge", name: /^(대전 ?)?엑스포다리/ },
  { art: "science", name: /^국립중앙과학관/ },
  { art: "oworld", name: /^(대전 ?)?오월드$/ },
  { art: "jangtaesan", name: /^장태산( ?자연휴양림)?$/ },
  { art: "gyejoksan", name: /^계족산( ?황톳길)?$/ },
  { art: "daedong", name: /^(대전 ?)?대동하늘공원/ },
  { art: "ppuri", name: /^(대전 ?)?뿌리공원/ },
  { art: "daecheong", name: /^대청호( ?(오백리길|자연수변공원))?$/ },
  { art: "ballpark", name: /볼파크|이글스파크/ },
  { art: "skyroad", name: /^(대전 ?|으능정이 ?)*스카이로드$/ },
];
// 백화점이나 마트가 아닌 전통시장을 가려내는 이름입니다. 국문 이름으로만 판단합니다.
const TRADITIONAL_MARKET_NAME = /시장|오일장|5일장/;

/**
 * 입력: 화면용 장소.
 * 출력: 전통시장이면 true.
 * 역할: 쇼핑으로 분류된 곳 가운데 시장만 골라 지도에서 눈에 띄게 한다.
 * 호출 예시: isTraditionalMarket({ placeKind: "market", placeNameKo: "중앙시장" }) === true
 */
export function isTraditionalMarket(place) {
  // 예시 자료처럼 세부 종류가 없으면 분류로 대신합니다. "시장"이 들어간 식당은 빼야 합니다.
  const isShopping = place?.placeKind ? place.placeKind === "market" : place?.category === "market";
  return isShopping && TRADITIONAL_MARKET_NAME.test(place.placeNameKo || place.placeName || "");
}

/**
 * 입력: 화면용 장소.
 * 출력: 대표 명소면 전용 그림 이름, 아니면 빈 문자열.
 * 역할: 화면 언어와 상관없이 국문 장소명으로 명소를 알아본다.
 * 호출 예시: getLandmarkArt({ placeNameKo: "성심당 본점" }) === "sungsimdang"
 */
export function getLandmarkArt(place) {
  // 끝에 붙는 "(대전)" 같은 지역 표시는 비교에서 뺍니다.
  const name = String(place?.placeNameKo || place?.placeName || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  return LANDMARKS.find((landmark) => landmark.name.test(name))?.art || "";
}

/**
 * 입력: 화면용 장소, 지도 배율, 선택 여부, 일정 순번(없으면 null).
 * 출력: 핀 크기 이름, 이름표 여부, 시장과 명소 여부, 겹칠 때의 순서.
 * 역할: 동네가 보이는 배율까지는 명소와 시장만 크게 그리고, 고른 곳은 항상 가장 크게 그리도록 정한다.
 * 호출 예시: getPinLook(place, 14, false, null).size === "small"
 */
export function getPinLook(place, zoom, isSelected, itineraryOrder) {
  const isMarket = isTraditionalMarket(place);
  const isLandmark = Boolean(getLandmarkArt(place));
  const isFeatured = isMarket || isLandmark || Boolean(itineraryOrder);
  return {
    size: isSelected ? "large" : isFeatured || zoom >= STREET_ZOOM ? "medium" : "small",
    hasLabel: isSelected || isFeatured || zoom >= STREET_ZOOM,
    isMarket,
    isLandmark,
    // 내 위치(1000)보다는 항상 아래입니다.
    zIndex: isSelected ? 95 : itineraryOrder ? 90 : isFeatured ? 50 : 10,
  };
}

/**
 * 입력: 위도와 경도, 지도 배율.
 * 출력: 웹 메르카토르 화면 픽셀 좌표.
 * 역할: 두 핀이 화면에서 겹치는지 지도 SDK 없이 판단한다.
 * 호출 예시: const { x, y } = toWorldPixel(36.35, 127.38, 14)
 */
function toWorldPixel(latitude, longitude, zoom) {
  const scale = 256 * 2 ** zoom;
  const sine = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * scale,
  };
}

/**
 * 입력: 핀 끝의 화면 좌표, 핀 모양, 장소.
 * 출력: 핀 상자와 이름표 상자.
 * 역할: 핀과 그 아래 이름표가 화면에서 차지하는 자리를 구한다.
 * 호출 예시: const { pin, label } = measurePin({ x: 100, y: 100 }, look, place)
 */
function measurePin(point, look, place) {
  const size = PIN_SIZES[look.size];
  const pin = {
    left: point.x - size.anchorX, right: point.x - size.anchorX + size.width,
    top: point.y - size.anchorY, bottom: point.y - size.anchorY + size.height,
  };
  const textWidth = [...place.placeName].reduce(
    (width, letter) => width + (letter.charCodeAt(0) > 255 ? LABEL.wide : LABEL.narrow), LABEL.padding,
  );
  const half = Math.min(textWidth, look.isMarket || look.isLandmark ? LABEL.featuredMaxWidth : LABEL.maxWidth) / 2;
  return {
    pin, label: { left: point.x - half, right: point.x + half, top: pin.bottom, bottom: pin.bottom + LABEL.height },
  };
}

function isOverlapping(left, right, gap) {
  return left.left - gap < right.right && left.right + gap > right.left
    && left.top - gap < right.bottom && left.bottom + gap > right.top;
}

/**
 * 입력: 화면 픽셀 좌표, 지도 배율.
 * 출력: 위도와 경도.
 * 역할: toWorldPixel()을 거꾸로 계산해, 펼친 핀을 지도 좌표로 옮긴다.
 * 호출 예시: const { latitude, longitude } = fromWorldPixel({ x, y }, 20)
 */
function fromWorldPixel({ x, y }, zoom) {
  const scale = 256 * 2 ** zoom;
  return {
    latitude: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / scale))) * 180) / Math.PI,
    longitude: (x / scale) * 360 - 180,
  };
}

/**
 * 입력: 묶인 장소 수.
 * 출력: 숫자 표시 한 변의 크기(px).
 * 역할: 많이 모인 곳을 크기로도 알아보게 한다.
 * 호출 예시: getClusterSize(12) === 34
 */
export function getClusterSize(count) {
  return CLUSTER_SIZES.find(({ from }) => count >= from).size;
}

/**
 * 입력: 화면 좌표 두 개.
 * 출력: 가로와 세로 거리 가운데 긴 쪽(px).
 * 역할: 핀과 숫자는 네모라서, 이 거리가 네모 한 변보다 길면 겹치지 않는다.
 * 호출 예시: getGap({ x: 0, y: 0 }, { x: 30, y: 50 }) === 50
 */
function getGap(left, right) {
  return Math.max(Math.abs(left.x - right.x), Math.abs(left.y - right.y));
}

/**
 * 입력: 숫자로 묶인 장소들, 지금 배율.
 * 출력: 그 장소들이 갈라져 보이는 가장 낮은 배율.
 * 역할: 숫자를 눌렀을 때 얼마나 확대할지 정한다. 한 건물에 모인 곳이면 끝까지 확대해 펼친다.
 * 호출 예시: getClusterZoom(places, 14) === 16
 */
export function getClusterZoom(places, zoom) {
  for (let next = Math.floor(zoom) + 1; next < MAX_DETAIL_ZOOM; next += 1) {
    const reach = next >= STREET_ZOOM ? CLUSTER_REACH.street : CLUSTER_REACH.far;
    const points = places.map((place) => toWorldPixel(place.placeLatitude, place.placeLongitude, next));
    if (points.some((point) => getGap(point, points[0]) >= reach)) {
      return next;
    }
  }
  return MAX_DETAIL_ZOOM;
}

/**
 * 입력: 원하는 화면 좌표, 그 자리에 놓을 수 있는지 묻는 함수.
 * 출력: 비어 있는 가장 가까운 화면 좌표.
 * 역할: 같은 건물의 장소를 끝까지 확대했을 때 둘레로 펼쳐 하나씩 누를 수 있게 한다.
 * 호출 예시: const spot = findFreeSpot(point, (spot) => isFree(spot))
 */
function findFreeSpot(point, isFreeAt) {
  if (isFreeAt(point)) {
    return point;
  }
  for (let ring = 1; ring <= 8; ring += 1) {
    for (let step = 0; step < ring * 8; step += 1) {
      const angle = (step / (ring * 8)) * 2 * Math.PI;
      const spot = {
        x: point.x + Math.cos(angle) * ring * SPREAD_STEP, y: point.y + Math.sin(angle) * ring * SPREAD_STEP,
      };
      if (isFreeAt(spot)) {
        return spot;
      }
    }
  }
  return point;
}

/**
 * 입력: 추천 장소, 대전 전체 장소, 지도 범위({ south, west, north, east }), 배율, 고른 장소 ID, 내 위치(없으면 null).
 * 출력: 지금 화면에 그릴 목록. 핀은 { place, look, latitude, longitude, more }이고, 숫자 표시는 { cluster, latitude, longitude }이다.
 *       more는 그 핀에 가려진 장소 수, cluster는 숫자 하나로 묶은 장소들이다.
 * 역할: 고른 곳, 명소와 시장, 추천 순으로 핀을 놓고, 나머지는 가까운 것끼리 숫자로 묶는다.
 *       어떤 장소도 말없이 빠지지 않게, 핀 옆이라 숫자를 놓을 자리가 없으면 그 핀에 "+3"처럼 더한다.
 * 호출 예시: layoutMapPins({ recommendations, mapPlaces, bounds, zoom: 12, selectedId: "", player: null })
 */
export function layoutMapPins({ recommendations, mapPlaces, bounds, zoom, selectedId, player }) {
  const recommendedIds = new Set(recommendations.map((place) => place.placeContentId).filter(Boolean));
  const rankPlace = (place, isRecommended) => {
    if (place.instanceId === selectedId) {
      return 0;
    }
    return getLandmarkArt(place) ? 1 : isTraditionalMarket(place) ? 2 : isRecommended ? 3 : 4;
  };
  const ranked = [
    ...recommendations.map((place) => ({ place, rank: rankPlace(place, true) })),
    ...mapPlaces
      .filter((place) => !recommendedIds.has(place.placeContentId))
      .map((place) => ({ place, rank: rankPlace(place, false) })),
  ].map((entry) => ({ ...entry, point: toWorldPixel(entry.place.placeLatitude, entry.place.placeLongitude, zoom) }))
    .sort((left, right) => left.rank - right.rank);

  const playerPixel = player && toWorldPixel(player.lat, player.lng, zoom);
  const playerBox = playerPixel && {
    left: playerPixel.x + PLAYER_BOX.left, right: playerPixel.x + PLAYER_BOX.right,
    top: playerPixel.y + PLAYER_BOX.top, bottom: playerPixel.y + PLAYER_BOX.bottom,
  };
  const usedBoxes = [];
  const isFree = (box, gap) => !usedBoxes.some((used) => isOverlapping(box, used, gap));
  const isBehindPlayer = (box) => Boolean(playerBox) && isOverlapping(box, playerBox, 0);

  // 화면 밖까지 한꺼번에 자리를 정해야 지도를 조금씩 밀 때 핀이 나타났다 사라지거나 숫자가 바뀌지 않습니다.
  const pins = [];
  const addPin = ({ place, rank }, point) => {
    const look = getPinLook(place, zoom, rank === 0, null);
    const { pin, label } = measurePin(point, look, place);
    const hasLabel = look.hasLabel && (rank === 0 || isFree(label, 2));
    usedBoxes.push(
      { ...pin, top: pin.top - MORE_MARK.top, right: pin.right + MORE_MARK.right }, ...(hasLabel ? [label] : []),
    );
    pins.push({ place, look: { ...look, hasLabel }, point, more: 0, isSelected: rank === 0 });
  };

  const waiting = [];
  ranked.forEach((entry) => {
    const { place, rank, point } = entry;
    const measure = (spot) => measurePin(spot, getPinLook(place, zoom, rank === 0, null), place).pin;
    if (rank === 0) {
      addPin(entry, point);
    } else if (zoom >= MAX_DETAIL_ZOOM) {
      addPin(entry, findFreeSpot(point, (spot) => isFree(measure(spot), 2)));
    } else if (rank < 4 && isFree(measure(point), PIN_GAP) && (rank < 3 || !isBehindPlayer(measure(point)))) {
      addPin(entry, point);
    } else {
      waiting.push(entry);
    }
  });

  // 남은 장소는 서로 떨어진 곳을 묶음의 가운데로 삼고, 가까운 묶음에 넣습니다.
  const reach = zoom >= STREET_ZOOM ? CLUSTER_REACH.street : CLUSTER_REACH.far;
  // 숫자도 핀처럼 아래 가운데가 좌표입니다.
  const measureCluster = ({ x, y }, size) => ({ left: x - size / 2, right: x + size / 2, top: y - size, bottom: y });
  const groups = [];
  const leftovers = waiting.filter((entry) => {
    const { point } = entry;
    const box = measureCluster(point, CLUSTER_SIZES[0].size);
    const isApart = groups.every((group) => getGap(group.point, point) >= reach);
    if (!isApart || !isFree(box, 4) || isBehindPlayer(box)) {
      return true;
    }
    groups.push({ point, entries: [entry] });
    return false;
  });
  leftovers.forEach((entry) => {
    const nearestOf = (spots) => spots.reduce((best, spot) =>
      (best && getGap(best.point, entry.point) <= getGap(spot.point, entry.point) ? best : spot), null);
    const group = nearestOf(groups);
    // 가까운 숫자가 있으면 거기에 넣고, 핀에 둘러싸여 숫자가 멀면 바로 옆 핀에 더합니다.
    const pin = group && getGap(group.point, entry.point) < reach ? null : nearestOf(pins);
    if (pin && (!group || getGap(pin.point, entry.point) < getGap(group.point, entry.point))) {
      pin.more += 1;
    } else if (group) {
      group.entries.push(entry);
    } else {
      groups.push({ point: entry.point, entries: [entry] });
    }
  });
  // 하나뿐인 곳의 이름표가 숫자를 덮지 않게 숫자의 자리를 먼저 잡습니다.
  const clusters = groups.filter((group) => group.entries.length > 1).map(({ point, entries }) => {
    usedBoxes.push(measureCluster(point, getClusterSize(entries.length)));
    return { cluster: entries.map(({ place }) => place), point };
  });
  groups.filter((group) => group.entries.length === 1).forEach(({ point, entries }) => addPin(entries[0], point));

  return [...pins, ...clusters].flatMap(({ point, isSelected, ...entry }) => {
    const position = fromWorldPixel(point, zoom);
    const isInside = position.latitude >= bounds.south && position.latitude <= bounds.north
      && position.longitude >= bounds.west && position.longitude <= bounds.east;
    return isInside || isSelected ? [{ ...entry, ...position }] : [];
  });
}
