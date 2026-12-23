// "오늘" 탭의 노트 위 동선을 그립니다. 장소를 연필로 쓰고, 점선을 긋고, 꿈돌이가 다음 장소로 걸어갑니다.
//
// 계획 저장과 통신은 app.js가 맡습니다. 연출은 보기만 바꾸므로, 멈추거나 건너뛰어도 내용은 모두 남습니다.
import { createGgumdoriSprite } from "./ggumdori-sprite.js";
import { createSign } from "./pictures.js";
import { BUS_FARE_WON } from "./travel-estimate.js";

const SVG_NS = "http://www.w3.org/2000/svg";
// 점선 그림의 크기와 모양입니다. 위 장소 그림의 아래에서 나와 다음 장소 그림의 위로 들어갑니다.
const LEG_WIDTH = 44;
const LEG_HEIGHT = 44;
const LEG_PATH = "M22 0C22 10 32 12 30 22S22 34 22 44";
// 그림 위쪽에서 걷는 꿈돌이의 발까지의 거리입니다. 크기는 pixel-theme.css의 .today-walker가 정합니다.
const WALKER_FEET = 35;
// 일곱 곳을 담아도 5초 안에 끝나게 짧게 둡니다. 계획을 보러 온 사람을 기다리게 하지 않습니다.
const WALK_MS = 400;
// 글자 1px을 쓰는 시간과 한 줄의 최소·최대 시간입니다.
const WRITE_MS_PER_PX = 2;
const WRITE_MIN_MS = 120;
const WRITE_MAX_MS = 300;
// 손글씨 글꼴을 기다리는 최대 시간입니다. 늦으면 기본 글꼴로 시작합니다.
const FONT_WAIT_MS = 800;
// 줄이 화면에 보이는지 다시 확인하는 간격입니다.
const SEEN_CHECK_MS = 200;

// 손글씨 글꼴입니다. 작은 화면에서도 읽히게 획이 굵은 것만 씁니다.
// 셋 다 SIL Open Font License 1.1이고, 화면에 쓰인 글자 조각만 내려받습니다.
const FONT_URL = "https://fonts.googleapis.com/css2?family=Jua&family=Yusei+Magic&family=ZCOOL+KuaiLe&display=swap";

let legCount = 0;

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 장소 이름이 마크업으로 해석되지 않게 textContent로만 넣는다.
 * 호출 예시: element("p", "today-leg__move", "걸어서 5분")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 오늘 탭을 처음 열 때만 손글씨 글꼴을 부른다. 첫 화면을 늦추지 않기 위해서다.
 * 호출 예시: loadHandwritingFont()
 */
function loadHandwritingFont() {
  if (document.querySelector("#today-font")) {
    return;
  }
  const link = document.createElement("link");
  link.id = "today-font";
  link.rel = "stylesheet";
  link.href = FONT_URL;
  document.head.append(link);
}

/**
 * 입력: 없음.
 * 출력: 점선 SVG 요소.
 * 역할: 점선은 그대로 두고 가림막의 선 길이를 늘려, 연필로 긋는 것처럼 드러낼 수 있게 한다.
 * 호출 예시: leg.append(createLegPath())
 */
function createLegPath() {
  legCount += 1;
  const maskId = `today-leg-mask-${legCount}`;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "today-leg__path");
  svg.setAttribute("viewBox", `0 0 ${LEG_WIDTH} ${LEG_HEIGHT}`);
  svg.setAttribute("aria-hidden", "true");
  const mask = document.createElementNS(SVG_NS, "mask");
  mask.id = maskId;
  mask.setAttribute("maskUnits", "userSpaceOnUse");
  const [reveal, line] = ["today-leg__reveal", "today-leg__line"].map((className) => {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("class", className);
    path.setAttribute("d", LEG_PATH);
    return path;
  });
  reveal.setAttribute("pathLength", "1");
  line.setAttribute("mask", `url(#${maskId})`);
  mask.append(reveal);
  svg.append(mask, line);
  return svg;
}

/**
 * 입력: 이동 글을 담을 요소, 이동(모르면 null), 순서, 장소가 없는 식사·휴식인지, 지난 날인지, 거리·숫자 표기, 문장 틀 번역 함수.
 * 출력: 없음.
 * 역할: 네이버 응답이 뒤늦게 와도 줄 전체를 다시 그리지 않고 글만 바꾼다.
 * 호출 예시: fillLegText(box, { leg, index: 1, isPast: false, formatDistance, locale: "ko-KR", t: message })
 */
export function fillLegText(box, { leg, index, isBreak, isPast, formatDistance, locale, t }) {
  if (index > 0 && isBreak) {
    box.replaceChildren(element("span", "today-leg__detail", "근처에서"));
    return;
  }
  if (index === 0) {
    box.replaceChildren(createSign("flag"), element("strong", "today-leg__move", "출발!"));
    return;
  }
  if (!leg) {
    box.replaceChildren(element("span", "today-leg__detail", "위치를 몰라 이동 정보가 없어요"));
    return;
  }
  const distance = formatDistance(leg.distanceMeters);
  // 지난 날은 실제로 무엇을 탔는지 모르므로 거리만 남깁니다.
  if (isPast) {
    box.replaceChildren(element("strong", "today-leg__move", t("약 {distance}", { distance })));
    return;
  }
  // 무엇을 타는지는 그림과 색으로, 자세한 값은 옆에 작게 적습니다. 값의 출처는 합계 아래에서 한 번만 알립니다.
  const isWalk = leg.mode === "walk";
  box.dataset.mode = leg.mode;
  box.replaceChildren(
    createSign(isWalk ? "walk" : "taxi"),
    element("strong", "today-leg__move", t(isWalk ? "걸어서 약 {minutes}분" : "택시로 약 {minutes}분", { minutes: leg.minutes })),
    element("span", "today-leg__detail", isWalk
      ? distance
      : `${distance} · ${t("약 {fare}원", { fare: leg.fareWon.toLocaleString(locale) })}`),
  );
}

/**
 * 입력: fillLegText()와 같은 값.
 * 출력: 장소 바로 위에 놓을 이동 요소.
 * 역할: 점선과 이동 글을 한 줄에 놓는다. 장소 줄 안에 들어가 순서를 끌 때 함께 움직인다.
 * 호출 예시: row.prepend(createLeg({ leg, index, isPast, formatDistance, locale, t }))
 */
export function createLeg(options) {
  const leg = element("div", "today-leg");
  const text = element("div", "today-leg__text");
  fillLegText(text, options);
  leg.append(createLegPath(), text);
  return leg;
}

/**
 * 입력: 합계를 넣을 요소, sumLegs() 결과(없으면 null), 이동 목록, 끝나는 시각(모르면 ""), 거리·숫자 표기, 문장 틀 번역 함수.
 * 출력: 없음.
 * 역할: 하루가 언제 끝나고 얼마나 움직이는지를 그림이 붙은 칸으로 보여 준다. 계산 방법은 접어 둔다.
 * 호출 예시: renderTravelTotals(box, { totals, legs, endTime: "17:10", formatDistance, locale, t: message })
 */
export function renderTravelTotals(box, { totals, legs, endTime, formatDistance, locale, t }) {
  box.hidden = !totals;
  if (!totals) {
    box.replaceChildren();
    return;
  }
  const list = element("dl", "today-travel__list");
  const hours = Math.floor(totals.minutes / 60);
  const minutes = totals.minutes % 60;
  [
    ["clock", "끝나는 시각", endTime],
    ["walk", "이동 시간", t(hours > 0 ? "{hours}시간 {minutes}분" : "{minutes}분", { hours, minutes })],
    ["course", "이동 거리", formatDistance(totals.distanceMeters)],
    ["taxi", "택시비", totals.rideCount > 0 ? t("{fare}원", { fare: totals.fareWon.toLocaleString(locale) }) : "없음"],
  ].filter(([, , value]) => value).forEach(([sign, label, value]) => {
    const cell = element("div", "today-travel__cell");
    cell.append(createSign(sign), element("dd", "", value), element("dt", "", label));
    list.append(cell);
  });

  const rides = legs.filter((leg) => leg?.mode === "taxi");
  const notes = ["끝나는 시각은 머무는 시간과 이동 시간을 더한 어림값이에요."];
  if (rides.length > 0) {
    notes.push(t("버스를 타면 한 번에 {fare}원이에요. (성인 교통카드)", { fare: BUS_FARE_WON.toLocaleString(locale) }));
  }
  if (rides.some((leg) => leg.isNaver)) {
    notes.push("택시는 네이버 지도의 지금 교통 기준이에요.");
  }
  if (legs.some((leg) => leg && !leg.isNaver)) {
    notes.push(rides.some((leg) => !leg.isNaver)
      ? "걷는 길과 어림값은 직선거리로 계산해서 실제와 다를 수 있어요."
      : "걷는 길은 직선거리로 계산해서 실제와 다를 수 있어요.");
  }
  if (totals.unknownCount > 0) {
    notes.push("위치를 모르는 곳은 빼고 더했어요.");
  }
  // 문장마다 요소를 나눠야 화면 번역이 문장 단위로 사전을 찾습니다.
  const note = element("ul", "today-travel__notes");
  notes.forEach((text) => note.append(element("li", "", text)));
  const details = element("details", "today-travel__how");
  // 숫자가 바뀌어 다시 그려도 펼쳐 둔 설명은 그대로 둡니다.
  details.open = Boolean(box.querySelector("details")?.open);
  details.append(element("summary", "", "어떻게 계산했나요?"), note);
  box.replaceChildren(list, details);
}

/**
 * 입력: 동선이 그려지는 노트 요소, 모션을 줄여야 하는지 알려 주는 함수.
 * 출력: { show, replay } 연출 조작 객체.
 * 역할: 처음 보는 장소만 순서대로 써 내려가고, 끝나면 꿈돌이를 다음에 갈 곳 앞에 세운다.
 *       노트를 누르거나 키를 누르면 연출을 건너뛰고 전체를 보여 준다.
 * 호출 예시: const route = createTodayRoute(select("#today-page"), prefersReducedMotion)
 */
export function createTodayRoute(page, isStill) {
  const walker = page.querySelector(".today-walker");
  const pencil = page.querySelector(".today-pencil");
  const canvas = walker.querySelector("canvas");
  const image = walker.querySelector("img");
  const sprite = createGgumdoriSprite(canvas);
  // 이미 써 놓은 줄입니다. 날짜와 앞뒤 장소가 같으면 다시 쓰지 않습니다.
  const written = new Set();
  // 진행 중인 연출입니다. 새로 시작하면 앞 연출은 stopped가 됩니다.
  let run = { stopped: true, animations: new Set() };
  // 꿈돌이가 서 있는 줄의 키입니다.
  let restKey = "";

  walker.style.offsetPath = `path("${LEG_PATH}")`;
  walker.style.offsetAnchor = `50% ${WALKER_FEET}px`;

  document.addEventListener("questbook:companion", async (event) => {
    const { ref } = event.detail;
    const isDrawn = await sprite.setFigure(ref);
    canvas.hidden = !isDrawn;
    image.hidden = isDrawn;
    if (!isDrawn) {
      image.src = ref;
    }
  });
  void sprite.setFigure("/assets/ggumdori/default-1.gif");

  const rowsOf = () => [...page.querySelectorAll(".today-row")];

  function stop() {
    run.stopped = true;
    run.animations.forEach((animation) => animation.cancel());
    run.animations.clear();
    pencil.hidden = true;
    sprite.setBase("idle");
    rowsOf().forEach((row) => row.classList.remove("is-unwritten"));
  }

  // 연출 하나를 끝까지 기다립니다. 중간에 멈추면 바로 돌아옵니다.
  async function animate(target, keyframes, duration, current) {
    const animation = target.animate(keyframes, { duration, easing: "linear", fill: "both" });
    current.animations.add(animation);
    try {
      await animation.finished;
    } catch (error) {
      // cancel()로 멈춘 경우입니다.
    }
  }

  function placeWalker(row, distance) {
    const legBox = row.querySelector(".today-leg").getBoundingClientRect();
    const pageBox = page.getBoundingClientRect();
    // offset-path의 원점은 놓인 상자의 왼쪽 위라, 노트 기준 위치로 옮깁니다.
    walker.style.left = `${legBox.left - pageBox.left - page.clientLeft}px`;
    walker.style.top = `${legBox.top - pageBox.top - page.clientTop}px`;
    walker.style.offsetDistance = distance;
    walker.hidden = false;
  }

  // 다음에 갈 곳 바로 앞에 세웁니다. 모두 다녀왔으면 마지막 장소입니다.
  function getRestRow(rows) {
    return rows.find((row) => !row.classList.contains("is-visited")) || rows.at(-1);
  }

  function rest() {
    const row = getRestRow(rowsOf());
    restKey = row?.dataset.routeKey || "";
    if (row) {
      placeWalker(row, "62%");
    } else {
      walker.hidden = true;
    }
  }

  async function write(node, current) {
    // 줄 상자가 아니라 글자 폭만큼만 연필을 움직입니다.
    const range = document.createRange();
    range.selectNodeContents(node);
    const { width, height, left, top } = range.getBoundingClientRect();
    const pageBox = page.getBoundingClientRect();
    if (width === 0) {
      return;
    }
    pencil.style.left = `${left - pageBox.left - page.clientLeft}px`;
    pencil.style.top = `${top - pageBox.top - page.clientTop + height - 24}px`;
    pencil.hidden = false;
    const duration = Math.min(WRITE_MAX_MS, Math.max(WRITE_MIN_MS, width * WRITE_MS_PER_PX));
    const hiddenRight = node.getBoundingClientRect().right - left;
    await Promise.all([
      animate(node, [
        { clipPath: `inset(-20% ${hiddenRight}px -20% -4px)`, opacity: 1 },
        { clipPath: `inset(-20% ${hiddenRight - width - 4}px -20% -4px)`, opacity: 1 },
      ], duration, current),
      // 연필 끝을 위아래로 흔들어 글씨를 쓰는 손처럼 보이게 합니다.
      animate(pencil, Array.from({ length: 9 }, (_, step) => ({
        transform: `translate(${(width * step) / 8}px, ${step % 2 ? -5 : 2}px)`,
      })), duration, current),
    ]);
    if (!current.stopped) {
      pencil.hidden = true;
    }
  }

  async function walk(row, current, from = "0%") {
    placeWalker(row, "62%");
    sprite.setBase("walk");
    const isFull = from === "0%";
    const duration = isFull ? WALK_MS : WALK_MS * 0.6;
    const moves = [animate(walker, [{ offsetDistance: from }, { offsetDistance: isFull ? "100%" : "62%" }], duration, current)];
    if (isFull) {
      const reveal = row.querySelector(".today-leg__reveal");
      moves.push(animate(reveal, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], duration, current));
    }
    await Promise.all(moves);
    // 멈춘 뒤 새 연출이 걷기 시작했을 수 있어, 내 연출일 때만 세웁니다.
    if (!current.stopped) {
      sprite.setBase("idle");
    }
  }

  // 줄이 실제로 보일 때까지 기다립니다. 시작 화면이나 안내에 가려진 동안 혼자 끝나지 않게 합니다.
  // 이미 스크롤해 지나간 줄이면 false라서, 연출 없이 바로 보여 줍니다.
  async function waitUntilSeen(row, current) {
    const panel = page.closest(".view-panel");
    while (!current.stopped) {
      if (page.offsetParent === null) {
        // 다른 화면으로 갔습니다. 돌아오면 show()가 남은 줄부터 다시 시작합니다.
        stop();
        return false;
      }
      const { top, bottom } = row.getBoundingClientRect();
      if (bottom < 0) {
        return false;
      }
      const front = document.elementFromPoint(window.innerWidth / 2, window.innerHeight * 0.6);
      if (top < window.innerHeight - LEG_HEIGHT && front && (panel.contains(front) || front.contains(panel))) {
        return true;
      }
      await new Promise((resolve) => { window.setTimeout(resolve, SEEN_CHECK_MS); });
    }
    return false;
  }

  async function play(rows, current) {
    const names = rows.map((row) => row.querySelector(".today-row__main strong").textContent).join("");
    await Promise.race([
      document.fonts.load("400 20px Jua", names).catch(() => {}),
      new Promise((resolve) => { window.setTimeout(resolve, FONT_WAIT_MS); }),
    ]);
    for (const row of rows) {
      const isSeen = await waitUntilSeen(row, current);
      if (isSeen) {
        await walk(row, current);
      }
      if (isSeen && !current.stopped) {
        await write(row.querySelector(".today-row__main strong"), current);
      }
      if (current.stopped) {
        return;
      }
      written.add(row.dataset.routeKey);
      row.classList.remove("is-unwritten");
      current.animations.forEach((animation) => animation.cancel());
      current.animations.clear();
    }
    stop();
    rest();
    sprite.play("happy");
  }

  function show() {
    stop();
    const rows = rowsOf();
    // 숨은 화면에서는 위치를 잴 수 없습니다. 화면을 열 때 다시 부릅니다.
    if (rows.length === 0 || page.offsetParent === null) {
      walker.hidden = true;
      return;
    }
    loadHandwritingFont();
    sprite.setStill(isStill());
    const fresh = rows.filter((row) => !written.has(row.dataset.routeKey));
    if (isStill()) {
      rows.forEach((row) => written.add(row.dataset.routeKey));
      rest();
      return;
    }
    run = { stopped: false, animations: new Set() };
    if (fresh.length > 0) {
      fresh.forEach((row) => row.classList.add("is-unwritten"));
      walker.hidden = true;
      void play(fresh, run);
      return;
    }
    // 다녀왔다고 체크해 다음 장소가 바뀌면 그 앞까지 걸어갑니다.
    const next = getRestRow(rows);
    const current = run;
    if (restKey && restKey !== next.dataset.routeKey) {
      restKey = next.dataset.routeKey;
      void walk(next, current, "1%").then(() => {
        if (!current.stopped) {
          stop();
          rest();
        }
      });
      return;
    }
    rest();
  }

  // 급한 사람은 노트를 눌러 바로 다 볼 수 있습니다.
  const skip = ({ target }) => {
    // "동선 다시 보기"도 노트 안에 있어, 다시 보기를 누른 그 클릭으로 멈추지 않게 합니다.
    if (!run.stopped && !target.closest("#today-replay")) {
      rowsOf().forEach((row) => written.add(row.dataset.routeKey));
      stop();
      rest();
    }
  };
  // 스크롤하려고 댄 손가락에는 멈추지 않도록 click을 씁니다.
  page.addEventListener("click", skip);
  page.addEventListener("keydown", skip);
  // 글꼴이 늦게 오거나 화면 폭이 바뀌면 줄 높이가 달라지므로 꿈돌이를 다시 세웁니다.
  new ResizeObserver(() => {
    if (run.stopped && page.offsetParent !== null) {
      rest();
    }
  }).observe(page);

  return {
    show,
    /** 처음부터 다시 써 내려간다. */
    replay() {
      written.clear();
      restKey = "";
      show();
    },
  };
}
