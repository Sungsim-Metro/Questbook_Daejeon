// "오늘" 탭의 지도 위에서 대표 꿈돌이가 계획한 장소를 순서대로 이동하는 모습을 보여 줍니다.
//
// 네이버 지도를 쓸 수 있으면 그 위에, 없으면 간단 지도 위에 같은 동선을 그립니다.
// 택시 구간은 네이버 Directions 5의 실제 도로를 따라가고, 걷는 구간과 어림한 구간은 직선 점선으로 잇습니다.
import { createGgumdoriSprite } from "./ggumdori-sprite.js";
import { straightMeters } from "./travel-estimate.js";

const SVG_NS = "http://www.w3.org/2000/svg";
// 걷는 꿈돌이의 표시 크기와, 그림 위쪽에서 발까지의 거리입니다.
const WALKER_SIZE = 56;
const WALKER_FEET = 48;
// 한 구간을 지나는 시간입니다. 먼 구간도 지루하지 않게 상한을 둡니다.
const LEG_MIN_MS = 1400;
const LEG_MAX_MS = 3200;
const MS_PER_METER = 0.6;
// 장소에 도착해 머무는 시간입니다.
const STOP_MS = 700;
// 지도 가장자리에서 띄우는 여백입니다. 꿈돌이와 이름표가 잘리지 않게 위쪽을 더 둡니다.
const FIT_MARGIN = { top: 64, right: 44, bottom: 40, left: 44 };
// 전체 동선에 비해 이 비율보다 짧은 구간은 확대해서 보여 줍니다.
const CLOSE_UP_RATIO = 0.35;
// 지도가 이만큼 보여야 자동으로 재생합니다.
const SEEN_RATIO = 0.75;
// 화면에 보이는지 다시 확인하는 간격입니다.
const SEEN_CHECK_MS = 200;
const ROUTE_COLOR = "#a78fd6";
const TRAIL_COLOR = "#e8527f";

// 지도보다 먼저 정해진 대표 꿈돌이도 그릴 수 있게 마지막 그림을 기억합니다.
let companionRef = "/assets/ggumdori/default-1.gif";
document.addEventListener("questbook:companion", (event) => { companionRef = event.detail.ref; });

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 장소 이름이 마크업으로 해석되지 않게 textContent로만 넣는다.
 * 호출 예시: element("span", "route-pin", "1")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 좌표 목록 [{ latitude, longitude }].
 * 출력: 진행률(0~1)을 받아 { point, trail }을 돌려주는 함수.
 * 역할: 굽은 길에서도 같은 속도로 걷게 길이를 기준으로 위치를 찾는다.
 * 호출 예시: const { point } = createPathCursor(path)(0.5)
 */
export function createPathCursor(path) {
  const lengths = [0];
  path.slice(1).forEach((point, index) => lengths.push(lengths[index] + straightMeters(path[index], point)));
  const total = lengths.at(-1);
  return (progress) => {
    if (total === 0 || progress >= 1) {
      return { point: path.at(-1), trail: path };
    }
    const walked = total * Math.max(0, progress);
    const next = lengths.findIndex((length) => length > walked);
    const ratio = (walked - lengths[next - 1]) / (lengths[next] - lengths[next - 1]);
    const from = path[next - 1];
    const to = path[next];
    const point = {
      latitude: from.latitude + (to.latitude - from.latitude) * ratio,
      longitude: from.longitude + (to.longitude - from.longitude) * ratio,
    };
    return { point, trail: [...path.slice(0, next), point] };
  };
}

/**
 * 입력: 방문 순서와 장소 이름.
 * 출력: 번호 핀 요소.
 * 역할: 두 지도가 같은 핀을 쓰게 한다.
 * 호출 예시: const pin = createPin(1, "성심당 본점")
 */
function createPin(order, name) {
  const pin = element("div", "route-pin");
  pin.append(element("span", "route-pin__order", String(order)), element("span", "route-pin__name", name));
  return pin;
}

/**
 * 입력: 지도를 넣을 요소.
 * 출력: { fit, drawLine, addPin, placeWalker, clear, destroy } 네이버 지도판.
 * 역할: 네이버 지도 위에 선·핀·꿈돌이를 올린다. 페이지 스크롤을 막지 않게 지도 끌기는 끈다.
 * 호출 예시: const board = createNaverBoard(canvas)
 */
function createNaverBoard(canvas) {
  const { maps } = window.naver;
  const toLatLng = (point) => new maps.LatLng(point.latitude, point.longitude);
  const map = new maps.Map(canvas, {
    draggable: false, scrollWheel: false, keyboardShortcuts: false, disableDoubleClickZoom: true,
    mapDataControl: false, scaleControl: false, zoomControl: false,
  });
  let overlays = [];
  let walkerMarker = null;

  return {
    fit(points) {
      if (points.length === 1) {
        map.setCenter(toLatLng(points[0]));
        map.setZoom(15);
        return;
      }
      const bounds = new maps.LatLngBounds(toLatLng(points[0]), toLatLng(points[0]));
      points.forEach((point) => bounds.extend(toLatLng(point)));
      map.fitBounds(bounds, FIT_MARGIN);
    },
    drawLine(path, { color, isDashed }) {
      const line = new maps.Polyline({
        map, path: path.map(toLatLng), strokeColor: color, strokeWeight: 5, strokeOpacity: 1,
        strokeLineCap: "round", strokeLineJoin: "round", strokeStyle: isDashed ? "shortdot" : "solid",
      });
      overlays.push(line);
      return (nextPath) => line.setPath(nextPath.map(toLatLng));
    },
    addPin(point, pin) {
      overlays.push(new maps.Marker({
        map, position: toLatLng(point), zIndex: 100, clickable: false,
        icon: { content: pin, anchor: new maps.Point(0, 0) },
      }));
    },
    placeWalker(point, walker) {
      if (!walkerMarker) {
        walkerMarker = new maps.Marker({
          map, position: toLatLng(point), zIndex: 200, clickable: false,
          icon: { content: walker, anchor: new maps.Point(0, 0) },
        });
      }
      walkerMarker.setPosition(toLatLng(point));
    },
    clear() {
      overlays.forEach((overlay) => overlay.setMap(null));
      overlays = [];
    },
    destroy() {
      map.destroy();
      canvas.replaceChildren();
    },
  };
}

/**
 * 입력: 지도를 넣을 요소.
 * 출력: createNaverBoard()와 같은 모양의 간단 지도판.
 * 역할: 네이버 지도를 쓸 수 없어도 장소의 실제 방향과 거리 비율대로 동선을 보여 준다.
 * 호출 예시: const board = createSimpleBoard(canvas)
 */
function createSimpleBoard(canvas) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "route-map__lines");
  canvas.replaceChildren(svg);
  let project = () => ({ x: 0, y: 0 });
  let pins = [];
  // 배율이 바뀌면 선·핀·꿈돌이를 다시 놓는 함수들입니다.
  let redraws = [];
  let redrawWalker = () => {};
  const place = (node, point) => {
    const { x, y } = project(point);
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
  };

  return {
    fit(points) {
      const narrow = Math.cos((points[0].latitude * Math.PI) / 180);
      const xs = points.map((point) => point.longitude * narrow);
      const ys = points.map((point) => -point.latitude);
      const [left, top] = [Math.min(...xs), Math.min(...ys)];
      const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
      const roomX = canvas.clientWidth - FIT_MARGIN.left - FIT_MARGIN.right;
      const roomY = canvas.clientHeight - FIT_MARGIN.top - FIT_MARGIN.bottom;
      // 모두 한 점이면 배율이 무한대가 되므로 가운데에만 둡니다.
      const scale = Math.min(roomX / (width || 1e-9), roomY / (height || 1e-9));
      const safeScale = width || height ? scale : 0;
      project = (point) => ({
        x: FIT_MARGIN.left + (roomX - width * safeScale) / 2 + (point.longitude * narrow - left) * safeScale,
        y: FIT_MARGIN.top + (roomY - height * safeScale) / 2 + (-point.latitude - top) * safeScale,
      });
      redraws.forEach((redraw) => redraw());
      redrawWalker();
    },
    drawLine(path, { color, isDashed }) {
      const line = document.createElementNS(SVG_NS, "polyline");
      let shownPath = path;
      const redraw = () => line.setAttribute("points", shownPath.map((point) => {
        const { x, y } = project(point);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(" "));
      const setPath = (nextPath) => {
        shownPath = nextPath;
        redraw();
      };
      line.setAttribute("stroke", color);
      if (isDashed) {
        line.setAttribute("stroke-dasharray", "1 10");
      }
      redraw();
      redraws.push(redraw);
      svg.append(line);
      return setPath;
    },
    addPin(point, pin) {
      place(pin, point);
      redraws.push(() => place(pin, point));
      canvas.append(pin);
      pins.push(pin);
    },
    placeWalker(point, walker) {
      if (walker.parentElement !== canvas) {
        canvas.append(walker);
      }
      redrawWalker = () => place(walker, point);
      redrawWalker();
    },
    clear() {
      svg.replaceChildren();
      pins.forEach((pin) => pin.remove());
      pins = [];
      redraws = [];
    },
    destroy() {
      canvas.replaceChildren();
    },
  };
}

/**
 * 입력: 지도 패널 요소, 모션을 줄여야 하는지 알려 주는 함수, 네이버 지도를 준비하는 함수(못 쓰면 false).
 * 출력: { update, autoplay } 조작 객체.
 * 역할: 동선을 그리고, 처음 보는 동선이면 화면에 보일 때 한 번 재생한다.
 *       update()의 route는 { key, stops: [{ point, name, isVisited }], legs: [{ path, isRoad, distanceMeters, caption }], idleCaption }이다.
 *       legs[i]는 stops[i]에서 stops[i + 1]로 가는 이동이다.
 * 호출 예시: const map = createRouteMap(select("#today-map"), prefersReducedMotion, prepareNaverMap)
 */
export function createRouteMap(panel, isStill, prepareNaverMap) {
  const canvas = panel.querySelector(".route-map__canvas");
  const caption = panel.querySelector(".route-map__caption");
  const playButton = panel.querySelector(".route-map__play");
  const walker = element("div", "route-walker");
  const spriteCanvas = document.createElement("canvas");
  const image = document.createElement("img");
  image.alt = "";
  walker.append(spriteCanvas, image);
  walker.style.setProperty("--walker-size", `${WALKER_SIZE}px`);
  walker.style.setProperty("--walker-feet", `${WALKER_FEET}px`);
  const sprite = createGgumdoriSprite(spriteCanvas);

  let route = null;
  let board = null;
  let boardPromise = null;
  // 이미 자동으로 보여 준 동선입니다.
  let playedKey = "";
  // 재생을 새로 시작하거나 멈출 때마다 바뀌는 번호입니다. 번호가 다르면 앞 재생은 스스로 끝납니다.
  let run = 0;
  let isPlaying = false;
  let pins = [];

  async function drawCompanion() {
    const isDrawn = await sprite.setFigure(companionRef);
    spriteCanvas.hidden = !isDrawn;
    image.hidden = isDrawn;
    if (!isDrawn) {
      image.src = companionRef;
    }
  }
  document.addEventListener("questbook:companion", () => { void drawCompanion(); });
  void drawCompanion();

  const wait = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms); });
  const canPlay = () => Boolean(route && route.legs.length > 0 && !isStill());

  function setPlaying(value) {
    isPlaying = value;
    playButton.textContent = value ? "멈추기" : "이동 보기";
    playButton.hidden = !canPlay();
    if (!value) {
      sprite.setBase("idle");
    }
  }

  // 지금 이름을 보여 줄 핀 하나를 고릅니다. 가까운 장소의 이름표가 겹쳐 번호를 가리지 않게 합니다.
  function nameOnly(index) {
    pins.forEach((pin, order) => pin.classList.toggle("is-active", order === index));
  }

  function fitAll() {
    board.fit([...route.stops.map((stop) => stop.point), ...route.legs.flatMap((leg) => leg.path)]);
  }

  // 짧은 구간은 확대하고, 긴 구간은 전체 동선 안에서 보여 줍니다.
  function fitLeg(leg, stops) {
    const span = Math.max(...stops.map((from) => Math.max(...stops.map((to) => straightMeters(from.point, to.point)))));
    if (straightMeters(leg.path[0], leg.path.at(-1)) < span * CLOSE_UP_RATIO) {
      board.fit(leg.path);
    } else {
      fitAll();
    }
  }

  function draw() {
    board.clear();
    pins = [];
    fitAll();
    route.legs.forEach((leg) => board.drawLine(leg.path, { color: ROUTE_COLOR, isDashed: !leg.isRoad }));
    route.stops.forEach((stop, index) => {
      const pin = createPin(index + 1, stop.name);
      pin.classList.toggle("is-visited", stop.isVisited);
      board.addPin(stop.point, pin);
      pins.push(pin);
    });
  }

  // 마지막으로 다녀온 곳에 서 있습니다. 아직 출발 전이면 첫 장소입니다.
  function rest() {
    const lastVisited = route.stops.findLastIndex((stop) => stop.isVisited);
    board.placeWalker(route.stops[Math.max(0, lastVisited)].point, walker);
    // 다음에 갈 곳의 이름을 보여 줍니다.
    nameOnly(Math.min(lastVisited + 1, route.stops.length - 1));
    caption.textContent = route.idleCaption;
  }

  function stop() {
    run += 1;
    setPlaying(false);
    if (board && route) {
      draw();
      rest();
    }
  }

  async function getBoard() {
    boardPromise ||= prepareNaverMap().then((isReady) => (isReady ? createNaverBoard(canvas) : createSimpleBoard(canvas)))
      .catch(() => createSimpleBoard(canvas));
    board = await boardPromise;
    return board;
  }

  async function play() {
    run += 1;
    const current = run;
    // 재생 도중 순서를 바꾸면 update()가 멈추므로, 시작할 때의 동선을 끝까지 씁니다.
    const { stops, legs } = route;
    setPlaying(true);
    draw();
    board.placeWalker(stops[0].point, walker);
    nameOnly(0);
    caption.textContent = stops[0].name;
    await wait(STOP_MS);
    for (const [index, leg] of legs.entries()) {
      if (run !== current) {
        return;
      }
      caption.textContent = leg.caption;
      nameOnly(index + 1);
      fitLeg(leg, stops);
      sprite.setBase("walk");
      const cursor = createPathCursor(leg.path);
      const setTrail = board.drawLine([leg.path[0], leg.path[0]], { color: TRAIL_COLOR, isDashed: false });
      const duration = Math.min(LEG_MAX_MS, Math.max(LEG_MIN_MS, leg.distanceMeters * MS_PER_METER));
      const startedAt = performance.now();
      let progress = 0;
      while (progress < 1) {
        const now = await new Promise((resolve) => { window.requestAnimationFrame(resolve); });
        if (run !== current) {
          return;
        }
        progress = Math.min(1, Math.max(0, now - startedAt) / duration);
        const { point, trail } = cursor(progress);
        board.placeWalker(point, walker);
        setTrail(trail.length > 1 ? trail : [trail[0], trail[0]]);
      }
      sprite.setBase("idle");
      caption.textContent = stops[index + 1].name;
      await wait(STOP_MS);
    }
    if (run === current) {
      setPlaying(false);
      fitAll();
      sprite.play("happy");
      caption.textContent = route.idleCaption;
    }
  }

  // 시작 화면이나 안내에 가려진 동안 혼자 끝나지 않게, 지도가 실제로 보이는지 봅니다.
  function isSeen() {
    const box = canvas.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const seenHeight = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
    return seenHeight >= box.height * SEEN_RATIO && canvas.contains(document.elementFromPoint(x, y));
  }

  playButton.addEventListener("click", () => {
    if (isPlaying) {
      stop();
    } else if (board && canPlay()) {
      playedKey = route.key;
      void play();
    }
  });

  let lastWidth = 0;
  new ResizeObserver(() => {
    if (!board || !route || canvas.clientWidth === 0 || canvas.clientWidth === lastWidth) {
      return;
    }
    lastWidth = canvas.clientWidth;
    if (!isPlaying) {
      stop();
    }
  }).observe(canvas);

  return {
    /** 동선을 바꾼다. 장소와 순서가 같으면 재생 중인 것을 끊지 않는다. null이면 지도를 숨긴다. */
    async update(nextRoute) {
      const isSameRoute = route?.key === nextRoute?.key;
      route = nextRoute;
      panel.hidden = !route;
      sprite.setStill(isStill());
      if (!route) {
        run += 1;
        setPlaying(false);
        return;
      }
      // 숨은 화면에서는 지도 크기가 0이라, 화면을 열 때 다시 불리기를 기다립니다.
      if (canvas.clientWidth === 0) {
        return;
      }
      await getBoard();
      if (route && !(isSameRoute && isPlaying)) {
        stop();
      }
    },
    /** 아직 보여 주지 않은 동선이면 지도가 보일 때 한 번 재생한다. */
    async autoplay() {
      const target = route?.key;
      while (route?.key === target && playedKey !== target && !isPlaying && canPlay() && panel.offsetParent !== null) {
        if (board && isSeen()) {
          playedKey = target;
          await play();
          return;
        }
        await wait(SEEN_CHECK_MS);
      }
    },
  };
}
