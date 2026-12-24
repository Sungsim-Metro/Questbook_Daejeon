// 자리를 많이 차지하는 색인 탭을 평소에 접어 두고, 누르거나 손가락으로 쓸면 나오게 합니다.
// 탭의 내용은 app.js가 그리고 여기서는 여닫기만 합니다.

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

// 메뉴를 한 번이라도 썼는지 적어 두는 키입니다.
const MENU_USED_KEY = "questbook:user-web:menu-used";

/**
 * 입력: 없음.
 * 출력: 메뉴를 써 본 적이 있으면 true. 저장소를 못 쓰면 매번 펼치지 않도록 true.
 * 역할: 처음 온 사람에게만 메뉴를 펼쳐 보여 준다.
 * 호출 예시: if (!hasUsedMenu()) setOpen(true)
 */
function hasUsedMenu() {
  try {
    return window.localStorage.getItem(MENU_USED_KEY) === "true";
  } catch {
    return true;
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 메뉴를 써 봤음을 적어, 다음부터는 접은 채 시작하게 한다.
 * 호출 예시: rememberMenu()
 */
function rememberMenu() {
  try {
    window.localStorage.setItem(MENU_USED_KEY, "true");
  } catch {
    // 적지 못해도 메뉴는 그대로 쓸 수 있습니다.
  }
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
  bar.addEventListener("click", (event) => {
    if (event.target.closest("[data-view-target], [data-menu-mode]")) {
      rememberMenu();
      if (event.detail === 0) {
        handle.focus({ preventScroll: true });
      }
      setOpen(false);
    }
  });
  [bar, stage].forEach((element) => listenSwipe(element, (direction) => setOpen(direction === "down")));
  document.addEventListener("pointerdown", (event) => {
    // 화면 안내나 시트를 누른 것은 메뉴를 닫으려는 것이 아닙니다.
    if (isOpen() && !bar.contains(event.target) && !stage.contains(event.target) && event.target.closest(".app-shell")) {
      rememberMenu();
      setOpen(false);
    }
  });
  // 이야기를 시작하면 말하는 캐릭터가 보이게 접습니다.
  document.addEventListener("questbook:talk", () => setOpen(false));
  // 처음 안내가 메뉴에 가린 곳을 비출 차례입니다. (view-tour.js)
  document.addEventListener("questbook:fold-menu", () => setOpen(false));
  const dock = () => {
    // 글을 적는 동안에는 자판 위로 올라와 칸을 가리지 않게 뺍니다.
    const isTyping = document.activeElement?.matches("input:not([type=checkbox], [type=range]), textarea");
    bar.classList.toggle("is-docked", !tabs.hidden && !isTyping && window.scrollY > stage.offsetHeight);
  };
  window.addEventListener("scroll", () => {
    if (isOpen() && window.scrollY > openedAt + SWIPE_DISTANCE) {
      setOpen(false);
    }
    dock();
  }, { passive: true });
  document.addEventListener("focusin", dock);
  document.addEventListener("focusout", () => requestAnimationFrame(dock));
  // 처음 온 사람에게는 메뉴를 펼친 채 보여 주어, 다른 화면이 있음을 알립니다. 한 번 쓰면 다음부터 접어 둡니다.
  new MutationObserver(() => {
    if (!tabs.hidden && !hasUsedMenu()) {
      setOpen(true);
    }
  }).observe(tabs, { attributes: true, attributeFilter: ["hidden"] });
  // 키보드로 탭 밖으로 나가면 열린 채 화면을 가리지 않게 접습니다.
  bar.addEventListener("focusout", (event) => {
    if (isOpen() && event.relatedTarget && !bar.contains(event.relatedTarget)) {
      setOpen(false);
    }
  });
  bar.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) {
      event.stopPropagation();
      handle.focus({ preventScroll: true });
      setOpen(false);
    }
  });
}

if (typeof document !== "undefined") {
  const pick = (selector) => document.querySelector(selector);
  startTabs(pick("#tabs-bar"), pick("#tabs-handle"), pick("#index-tabs"), pick("#app-stage"));
}
