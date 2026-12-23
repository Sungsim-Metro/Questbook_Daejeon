// 자리를 많이 차지하는 두 곳을 평소에 접어 두고, 손가락으로 쓸면 나오게 합니다.
// 위에는 색인 탭, 아래에는 홈의 코스와 축제 칸이 있습니다. 화면 내용은 app.js가 그리고 여기서는 여닫기만 합니다.

// 이만큼(px) 움직이면 누른 것이 아니라 쓴 것으로 봅니다.
const SWIPE_DISTANCE = 24;

/**
 * 입력: 손가락이 지나간 가로·세로 거리(px).
 * 출력: "down", "up" 또는 쓴 것이 아니면 "".
 * 역할: 옆으로 넘기는 동작과 짧은 떨림을 위아래로 쓴 것과 구분한다.
 * 호출 예시: readVerticalSwipe(3, 40) === "down"
 */
export function readVerticalSwipe(dx, dy) {
  if (Math.abs(dy) < SWIPE_DISTANCE || Math.abs(dy) < Math.abs(dx)) {
    return "";
  }
  return dy > 0 ? "down" : "up";
}

/**
 * 입력: 손가락을 받을 요소, 방향을 받는 함수.
 * 출력: 없음.
 * 역할: 요소 위에서 위아래로 쓸면 방향을 한 번 알린다. 캐릭터를 들어 옮기는 동작은 건드리지 않는다.
 * 호출 예시: listenSwipe(stage, (direction) => setTabsOpen(direction === "down"))
 */
function listenSwipe(element, onSwipe) {
  let start = null;
  element.addEventListener("touchstart", (event) => {
    const touch = event.touches[0];
    start = event.touches.length === 1 && !event.target.closest(".companion") ? { x: touch.clientX, y: touch.clientY } : null;
  }, { passive: true });
  element.addEventListener("touchmove", (event) => {
    if (!start) {
      return;
    }
    const touch = event.touches[0];
    const direction = readVerticalSwipe(touch.clientX - start.x, touch.clientY - start.y);
    if (direction) {
      start = null;
      onSwipe(direction);
    }
  }, { passive: true });
}

/**
 * 입력: 탭 줄, 손잡이, 탭 묶음, 무대 요소.
 * 출력: 없음.
 * 역할: 손잡이를 누르거나 아래로 쓸면 탭을 펼치고, 고르거나 바깥을 누르거나 화면을 내리면 다시 접는다.
 * 호출 예시: startTabs(bar, handle, tabs, stage)
 */
function startTabs(bar, handle, tabs, stage) {
  let openedAt = 0;
  const setOpen = (isOpen) => {
    bar.classList.toggle("is-open", isOpen);
    handle.setAttribute("aria-expanded", String(isOpen));
    openedAt = window.scrollY;
  };
  const isOpen = () => bar.classList.contains("is-open");

  handle.addEventListener("click", (event) => {
    setOpen(!isOpen());
    // 키보드로 열었으면 바로 지금 탭에서 이어 고릅니다.
    if (isOpen() && event.detail === 0) {
      tabs.querySelector("[aria-current]")?.focus({ preventScroll: true });
    }
  });
  tabs.addEventListener("click", (event) => {
    if (event.target.closest("[data-view-target]")) {
      if (event.detail === 0) {
        handle.focus({ preventScroll: true });
      }
      setOpen(false);
    }
  });
  [bar, stage].forEach((element) => listenSwipe(element, (direction) => setOpen(direction === "down")));
  document.addEventListener("pointerdown", (event) => {
    if (isOpen() && !bar.contains(event.target) && !stage.contains(event.target)) {
      setOpen(false);
    }
  });
  window.addEventListener("scroll", () => {
    if (isOpen() && window.scrollY > openedAt + SWIPE_DISTANCE) {
      setOpen(false);
    }
  }, { passive: true });
  bar.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) {
      event.stopPropagation();
      handle.focus({ preventScroll: true });
      setOpen(false);
    }
  });
}

/**
 * 입력: 홈 아래 칸, 손잡이 요소.
 * 출력: 없음.
 * 역할: 아래 칸은 화면 스크롤로 올라오므로, 손잡이를 누르면 끝까지 올리거나 내리고 상태를 알린다.
 * 호출 예시: startDrawer(drawer, handle)
 */
function startDrawer(drawer, handle) {
  const isRaised = () => window.scrollY > SWIPE_DISTANCE;
  const update = () => {
    drawer.classList.toggle("is-open", isRaised());
    handle.setAttribute("aria-expanded", String(isRaised()));
  };
  handle.addEventListener("click", () => {
    const isStill = document.body.dataset.reducedMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: isRaised() ? 0 : document.documentElement.scrollHeight, behavior: isStill ? "auto" : "smooth" });
  });
  window.addEventListener("scroll", update, { passive: true });
  update();
}

if (typeof document !== "undefined") {
  const pick = (selector) => document.querySelector(selector);
  startTabs(pick("#tabs-bar"), pick("#tabs-handle"), pick("#index-tabs"), pick("#app-stage"));
  startDrawer(pick("#home-drawer"), pick("#home-drawer-handle"));
}
