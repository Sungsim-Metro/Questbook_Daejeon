// 지도에 어떤 장소를 어떤 크기로 그릴지 정하는 순수 함수 모음입니다. DOM과 지도 SDK를 쓰지 않습니다.

// 이 배율보다 멀리서 보면 핀을 가장 작게 그립니다.
const FAR_ZOOM = 13;
// 이 배율부터 모든 핀에 이름표를 답니다. 그 전에는 시장과 고른 장소만 답니다.
const LABEL_ZOOM = 15;
// 이 배율보다 가까우면 추천 장소는 겹쳐도 모두 그립니다.
const RECOMMENDED_ZOOM = 14;
// 핀 크기별 폭과 높이, 좌표에 닿는 끝점(px)입니다. 22x26 도트 그림을 1배, 1.5배, 2배로 그립니다.
export const PIN_SIZES = {
  small: { width: 22, height: 26, anchorX: 11, anchorY: 25 },
  medium: { width: 33, height: 39, anchorX: 16.5, anchorY: 37.5 },
  large: { width: 44, height: 52, anchorX: 22, anchorY: 50 },
};
const SIZE_STEPS = Object.keys(PIN_SIZES);
// 핀을 솎아 낼 때 한 칸의 크기(px)입니다. 이 안에서는 가장 중요한 핀 하나만 남깁니다.
const CELL_SIZE = 40;
// 시장끼리는 늘 달려 있는 이름표까지 겹치지 않도록 더 넓게 띄웁니다.
const MARKET_CELL = { width: 88, height: 58 };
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
 * 입력: 화면용 장소, 지도 배율, 선택 여부, 일정 순번(없으면 null).
 * 출력: 핀 크기 이름, 이름표 여부, 시장 여부, 겹칠 때의 순서.
 * 역할: 멀리서는 작게, 고른 곳과 시장은 한 단계 크게 그리도록 정한다.
 * 호출 예시: getPinLook(place, 14, false, null).size === "medium"
 */
export function getPinLook(place, zoom, isSelected, itineraryOrder) {
  const isMarket = isTraditionalMarket(place);
  const baseStep = zoom < FAR_ZOOM ? 0 : 1;
  const step = isSelected ? 2 : Math.min(baseStep + (isMarket || itineraryOrder ? 1 : 0), 2);
  return {
    size: SIZE_STEPS[step],
    hasLabel: isSelected || isMarket || Boolean(itineraryOrder) || zoom >= LABEL_ZOOM,
    isMarket,
    // 내 위치(1000)보다는 항상 아래입니다.
    zIndex: isSelected ? 95 : itineraryOrder ? 90 : isMarket ? 50 : 10,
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
 * 입력: 추천 장소, 대전 전체 장소, 지도 범위({ south, west, north, east }), 배율, 고른 장소 ID.
 * 출력: 지금 화면에 그릴 장소 목록.
 * 역할: 보이는 범위의 장소를 모으고, 겹치는 자리에서는 고른 곳, 시장, 추천, 나머지 순으로 하나만 남긴다.
 * 호출 예시: pickMapPlaces({ recommendations, mapPlaces, bounds, zoom: 12, selectedId: "" })
 */
export function pickMapPlaces({ recommendations, mapPlaces, bounds, zoom, selectedId }) {
  const recommendedIds = new Set(recommendations.map((place) => place.placeContentId).filter(Boolean));
  const isInside = (place) =>
    place.placeLatitude >= bounds.south && place.placeLatitude <= bounds.north
    && place.placeLongitude >= bounds.west && place.placeLongitude <= bounds.east;
  const isSelected = (place) => place.instanceId === selectedId;
  const ranked = [
    // 추천 장소는 화면 밖이어도 겹침 검사만 거치면 되므로 범위로 거르지 않습니다.
    ...recommendations.map((place) => ({ place, rank: isTraditionalMarket(place) ? 1 : 2, isRecommended: true })),
    ...mapPlaces
      .filter((place) => !recommendedIds.has(place.placeContentId) && (isInside(place) || isSelected(place)))
      .map((place) => ({ place, rank: isTraditionalMarket(place) ? 1 : 3, isRecommended: false })),
  ].map((entry) => (isSelected(entry.place) ? { ...entry, rank: 0 } : entry))
    .sort((left, right) => left.rank - right.rank);

  const usedPixels = [];
  return ranked.filter(({ place, rank, isRecommended }) => {
    const pixel = toWorldPixel(place.placeLatitude, place.placeLongitude, zoom);
    const isMarket = isTraditionalMarket(place);
    const isOverlapped = usedPixels.some((used) => {
      const isMarketPair = isMarket && used.isMarket;
      return Math.abs(used.x - pixel.x) < (isMarketPair ? MARKET_CELL.width : CELL_SIZE)
        && Math.abs(used.y - pixel.y) < (isMarketPair ? MARKET_CELL.height : CELL_SIZE);
    });
    const isKept = rank === 0 || !isOverlapped || (isRecommended && zoom >= RECOMMENDED_ZOOM);
    if (isKept) {
      usedPixels.push({ ...pixel, isMarket });
    }
    return isKept;
  }).map(({ place }) => place);
}
