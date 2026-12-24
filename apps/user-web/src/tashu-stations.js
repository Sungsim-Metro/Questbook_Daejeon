// 홈 지도 위에 타슈 대여소와 지금 빌릴 수 있는 자전거 수를 보여 줍니다.
// 자료는 서버(/api/tashu/stations)가 주고, 지도와 로그인은 app.js가 맡습니다.
import { createFact, createSign } from "./pictures.js";
import { directionsUrl, element, externalLink } from "./naver-tools.js";

// 처음 켤 때 대여소가 하나씩 보이도록 맞추는 배율입니다.
const STATION_ZOOM = 15;
// 켜 둔 동안 자전거 수를 다시 받는 간격(ms)입니다. 서버도 2분 동안 같은 자료를 씁니다.
const REFRESH_INTERVAL = 120_000;
// 지도를 이만큼(m) 옮기면 그 둘레의 대여소를 다시 받습니다.
const REFRESH_DISTANCE = 400;
// 지도 아래에 놓는 대여소 카드 수입니다.
const CARD_LIMIT = 10;
// 표시 하나가 차지하는 폭과 높이(px)입니다. tashu-stations.css의 값과 같아야 합니다.
const PIN = { width: 52, height: 34 };
// 자료를 준 곳입니다. CityBikes는 이용 조건에 따라 누리집을 연결합니다.
const SOURCES = {
  official: { name: "타슈 Open API(대전교통공사)", url: "https://www.tashu.or.kr/main.do" },
  citybikes: { name: "CityBikes(타슈 누리집 자료)", url: "https://citybik.es/" },
};

// 빌리는 법입니다. 타슈 공식 앱의 소개와 운영사 답변을 2026-12-24에 확인했습니다. 확인하지 못한 외국인 가입 조건은 적지 않습니다.
const GUIDE_URL = "https://bike.tashu.or.kr";
const GUIDE_STEPS = [
  "타슈 앱을 받아 가입하고 자전거의 QR을 찍어요.",
  "기본 1시간은 무료예요. 더 타면 요금이 붙을 수 있어요.",
  "다 타면 가까운 타슈 대여소에 돌려놓아요.",
  "앱은 한국어, 영어, 중국어로 쓸 수 있어요. 가입 조건은 공식 안내에서 확인해 주세요.",
];

/**
 * 입력: 펼쳐 둘지 여부, 펼치거나 접을 때 할 일.
 * 출력: 접었다 펼치는 "빌리는 법" 칸.
 * 역할: 대여소까지 간 뒤에야 앱이 필요하다는 것을 알게 되지 않게 한다.
 * 호출 예시: panel.append(createRentGuide(false, (isOpen) => { ... }))
 */
function createRentGuide(isOpen, onToggle) {
  const guide = element("details", "tashu-guide");
  guide.open = isOpen;
  guide.append(element("summary", "", "빌리는 법"));
  const steps = element("ol", "tashu-guide__steps");
  steps.append(...GUIDE_STEPS.map((text) => element("li", "", text)));
  guide.append(steps, externalLink(GUIDE_URL, "text-link", "타슈 공식 안내 보기"));
  guide.addEventListener("toggle", () => onToggle(guide.open));
  return guide;
}

/**
 * 입력: 서버 응답.
 * 출력: { stations, updatedAt, source }. 쓸 수 없는 응답이면 null.
 * 역할: 좌표가 맞는 대여소만 남기고, 자전거 수를 모르는 곳은 0대가 아니라 null로 둔다.
 * 호출 예시: const data = readStations(await fetchJson("/api/tashu/stations?lat=36.35&lng=127.38"))
 */
export function readStations(payload) {
  if (!payload?.available || !Array.isArray(payload.stations)) {
    return null;
  }
  const stations = payload.stations
    .filter((station) => station?.id && station.name && Number.isFinite(station.latitude) && Number.isFinite(station.longitude))
    .map((station) => ({ ...station, bikes: Number.isInteger(station.bikes) ? station.bikes : null }));
  return { stations, updatedAt: new Date(payload.updatedAt), source: SOURCES[payload.source] ? payload.source : "citybikes" };
}

/**
 * 입력: 두 좌표({ latitude, longitude }).
 * 출력: 직선 거리(m).
 * 역할: 가까운 대여소를 앞에 놓고, 지도를 얼마나 옮겼는지 잰다.
 * 호출 예시: getMeters({ latitude: 36.35, longitude: 127.38 }, station)
 */
export function getMeters(from, to) {
  const east = (to.longitude - from.longitude) * Math.cos((from.latitude * Math.PI) / 180);
  return Math.hypot(to.latitude - from.latitude, east) * 111_320;
}

/**
 * 입력: 대여소 목록, 지도 배율, 고른 대여소 ID.
 * 출력: 지도에 서로 겹치지 않게 그릴 대여소 목록.
 * 역할: 고른 곳, 자전거가 있는 곳 순으로 자리를 준다. 겹쳐서 빠진 곳은 확대하면 나온다.
 * 호출 예시: pickVisibleStations(stations, 15, "ST0003")
 */
export function pickVisibleStations(stations, zoom, selectedId) {
  const metersPerPixel = (156_543 * Math.cos((36.35 * Math.PI) / 180)) / 2 ** zoom;
  const rank = (station) => (station.id === selectedId ? 0 : station.bikes === 0 ? 2 : 1);
  const placed = [];
  [...stations].sort((left, right) => rank(left) - rank(right)).forEach((station) => {
    const isFree = placed.every((other) => {
      const up = (Math.abs(other.latitude - station.latitude) * 111_320) / metersPerPixel;
      const side = getMeters(station, { latitude: station.latitude, longitude: other.longitude }) / metersPerPixel;
      return side >= PIN.width || up >= PIN.height;
    });
    if (isFree) {
      placed.push(station);
    }
  });
  return placed;
}

/**
 * 입력: 자전거 수(모르면 null).
 * 출력: "none", "few", "many", "unknown" 중 하나.
 * 역할: 숫자를 읽기 전에 색으로 빌릴 수 있는지 알린다.
 * 호출 예시: getStockLevel(0) === "none"
 */
export function getStockLevel(bikes) {
  if (bikes === null) {
    return "unknown";
  }
  return bikes === 0 ? "none" : bikes < 3 ? "few" : "many";
}

/**
 * 입력: 화면과 지도에 닿는 함수들. getMap은 NAVER 지도(없으면 null), getOrigin은 여행자의 기준 위치({ latitude, longitude }),
 *       load는 좌표를 받아 서버 응답을 주는 함수, t는 문장 틀 번역 함수, formatDistance는 거리 표기 함수다.
 * 출력: { toggle, show, hide, hideAuto, hidePanel, refresh, isOn }.
 * 역할: 대여소 표시를 켜고 끄며, 지도를 옮기거나 시간이 지나면 자전거 수를 다시 받는다.
 * 호출 예시: const tashuStations = createTashuStations({ getMap, getOrigin, getRoot, load, t, formatDistance, getLocale })
 */
export function createTashuStations({ getMap, getOrigin, getRoot, load, t, formatDistance, getLocale }) {
  let isOn = false;
  // 분류 단추로 켜졌으면 다른 분류를 고를 때 함께 꺼집니다.
  let isAuto = false;
  let isPanelHidden = false;
  // 대여소 카드를 다시 그려도 펼친 안내가 접히지 않게 기억합니다.
  let isGuideOpen = false;
  let data = null;
  let status = "loading";
  let selectedId = "";
  let loadedAt = 0;
  let loadedFrom = null;
  let requestId = 0;
  let timer = 0;
  let markers = new Map();
  let markerMap = null;

  const getCenter = () => {
    const center = getMap()?.getCenter();
    return center ? { latitude: center.lat(), longitude: center.lng() } : getOrigin();
  };

  const describeBikes = (bikes) => (bikes === null ? t("자전거 수를 확인할 수 없어요") : t("자전거 {count}대", { count: bikes }));

  function drawMarkers() {
    const map = getMap();
    if (markerMap !== map) {
      markers.forEach(({ marker }) => marker.setMap(null));
      markers = new Map();
      markerMap = map;
    }
    if (!map) {
      return;
    }
    const maps = window.naver.maps;
    const next = new Map();
    (isOn && data ? pickVisibleStations(data.stations, map.getZoom(), selectedId) : []).forEach((station) => {
      const isSelected = station.id === selectedId;
      const button = element("button", `tashu-pin is-${getStockLevel(station.bikes)}${isSelected ? " is-selected" : ""}`);
      button.type = "button";
      button.setAttribute("aria-label", `${t("타슈 대여소")} ${station.name}, ${describeBikes(station.bikes)}`);
      button.append(createSign("bike"), element("b", "", station.bikes === null ? "?" : String(station.bikes)));
      const content = button.outerHTML;
      const known = markers.get(station.id);
      markers.delete(station.id);
      if (known?.content === content) {
        next.set(station.id, known);
        return;
      }
      const icon = { content, anchor: new maps.Point(PIN.width / 2, PIN.height) };
      const zIndex = isSelected ? 94 : 60;
      const marker = known?.marker || new maps.Marker({ map, position: new maps.LatLng(station.latitude, station.longitude), icon, zIndex });
      if (known) {
        marker.setIcon(icon);
        marker.setZIndex(zIndex);
      } else {
        maps.Event.addListener(marker, "click", () => select(station.id));
      }
      next.set(station.id, { marker, content });
    });
    markers.forEach(({ marker }) => marker.setMap(null));
    markers = next;
  }

  function createCard(station) {
    const card = element("article", `map-card tashu-card is-${getStockLevel(station.bikes)}${station.id === selectedId ? " is-selected" : ""}`);
    card.dataset.tashuStation = station.id;
    const body = element("button", "tashu-card__body");
    body.type = "button";
    body.addEventListener("click", () => {
      select(station.id);
      const map = getMap();
      map?.panTo(new window.naver.maps.LatLng(station.latitude, station.longitude));
    });
    const count = element("span", "tashu-card__count");
    count.setAttribute("aria-label", describeBikes(station.bikes));
    count.append(createSign("bike"), element("b", "", station.bikes === null ? "?" : String(station.bikes)));
    const text = element("span", "tashu-card__text");
    // 대여소 이름은 타슈 앱과 현장 표지판의 이름 그대로 둡니다.
    const name = element("strong", "tashu-card__name", station.name);
    name.lang = "ko";
    text.append(name, createFact("walk", formatDistance(getMeters(getOrigin(), station)), "move"));
    body.append(count, text);
    card.append(body);
    const url = directionsUrl(station);
    if (url) {
      const route = externalLink(url, "map-card__done tashu-card__route");
      route.setAttribute("aria-label", `${station.name} ${t("길찾기")}`);
      route.append(createSign("way"));
      card.append(route);
    }
    return card;
  }

  function drawPanel() {
    const root = getRoot();
    if (!root) {
      return;
    }
    const isPanelShown = isOn && !isPanelHidden;
    root.classList.toggle("is-tashu", isPanelShown);
    const button = root.querySelector("[data-tashu-toggle]");
    button?.setAttribute("aria-pressed", String(isOn));
    const panel = root.querySelector("[data-tashu-panel]");
    if (!panel) {
      return;
    }
    panel.hidden = !isPanelShown;
    if (!isPanelShown) {
      panel.replaceChildren();
      return;
    }
    // 대여소를 받지 못했을 때도 빌리는 법은 알려 줍니다.
    const guide = createRentGuide(isGuideOpen, (isOpen) => { isGuideOpen = isOpen; });
    const isBusy = status === "loading" && !data;
    if (!data || data.stations.length === 0) {
      panel.replaceChildren(guide, element("p", "home-cards__empty", isBusy
        ? t("대여소를 불러오는 중이에요.")
        : t("타슈 자료를 받지 못했어요. 잠시 뒤 다시 보여 드릴게요.")));
      return;
    }
    const scrollLeft = panel.querySelector(".tashu-cards")?.scrollLeft || 0;
    const center = getCenter();
    const nearest = [...data.stations].sort((left, right) => getMeters(center, left) - getMeters(center, right)).slice(0, CARD_LIMIT);
    const selected = data.stations.find((station) => station.id === selectedId);
    const list = element("div", "tashu-cards");
    list.append(...(selected && !nearest.includes(selected) ? [selected, ...nearest] : nearest).map(createCard));
    const source = SOURCES[data.source];
    const note = element("p", "tashu-note");
    if (!Number.isNaN(data.updatedAt.getTime())) {
      note.append(element("span", "", t("{time} 기준", {
        time: data.updatedAt.toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" }),
      })));
    }
    note.append(externalLink(source.url, "", t(source.name)));
    panel.replaceChildren(guide, note, list);
    list.scrollLeft = scrollLeft;
  }

  function draw() {
    drawMarkers();
    drawPanel();
  }

  function select(id) {
    selectedId = id;
    isPanelHidden = false;
    draw();
    getRoot()?.querySelector(".tashu-card.is-selected")?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  async function refresh() {
    if (!isOn || document.hidden) {
      return;
    }
    const center = getCenter();
    const isStale = Date.now() - loadedAt >= REFRESH_INTERVAL;
    if (!isStale && loadedFrom && getMeters(loadedFrom, center) < REFRESH_DISTANCE) {
      draw();
      return;
    }
    const current = ++requestId;
    loadedAt = Date.now();
    loadedFrom = center;
    status = "loading";
    draw();
    let received = null;
    try {
      received = readStations(await load(center));
    } catch {
      // 받지 못하면 보던 대여소를 그대로 두고 다음 차례에 다시 받습니다.
    }
    if (current !== requestId || !isOn) {
      return;
    }
    status = received ? "ready" : "failed";
    data = received || data;
    draw();
  }

  function show({ auto = false } = {}) {
    if (isOn) {
      isAuto = isAuto && auto;
      return;
    }
    isOn = true;
    isAuto = auto;
    isPanelHidden = false;
    loadedAt = 0;
    const map = getMap();
    if (map && map.getZoom() < STATION_ZOOM) {
      map.setZoom(STATION_ZOOM);
    }
    timer = window.setInterval(refresh, REFRESH_INTERVAL);
    refresh();
  }

  function hide() {
    if (!isOn) {
      return;
    }
    isOn = false;
    requestId += 1;
    selectedId = "";
    data = null;
    window.clearInterval(timer);
    draw();
  }

  return {
    show, hide, refresh,
    isOn: () => isOn,
    toggle: () => (isOn ? hide() : show()),
    hideAuto: () => isAuto && hide(),
    // 지도에서 다른 장소를 고르면 그 장소의 카드가 보이게 비켜 줍니다. 대여소 표시는 남깁니다.
    hidePanel: () => {
      if (isOn && !isPanelHidden) {
        isPanelHidden = true;
        selectedId = "";
        draw();
      }
    },
  };
}
