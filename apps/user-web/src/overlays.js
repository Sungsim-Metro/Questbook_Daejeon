// 열린 시트의 순서, 휴대폰 뒤로 가기, 초점을 한곳에서 관리합니다.
// 시트마다 따로 처리하면 새 시트를 더할 때마다 가려지거나 뒤로 가기가 듣지 않는 곳이 생깁니다.

// 시트가 겹치는 높이입니다. 결과 창(80)보다 아래에 둡니다.
const BASE_LAYER = 70;
const MAX_SHEETS = 9;
const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

/**
 * 입력: 요소.
 * 출력: data 속성을 이은 글자. 없으면 "".
 * 역할: 켜짐 상태나 글은 누른 뒤 바뀔 수 있어, 같은 단추인지 가릴 고유한 값을 만든다.
 * 호출 예시: getDataKey(button) === "questId=mock-1"
 */
function getDataKey(element) {
  return Object.entries(element.dataset).map(([key, value]) => `${key}=${value}`).join("|");
}

/**
 * 입력: 초점이 있던 요소.
 * 출력: 다시 그린 뒤 같은 요소를 찾을 단서.
 * 역할: 화면을 통째로 다시 그려도 같은 단추로 초점을 돌려줄 수 있게 한다.
 * 호출 예시: const memory = rememberElement(document.activeElement)
 */
export function rememberElement(element) {
  const root = element.parentElement?.closest("[id]") || document.body;
  const name = (element.getAttribute("aria-label") || element.textContent || "").trim();
  const siblings = [...root.querySelectorAll(element.tagName)];
  return { element, id: element.id, rootId: root.id, tag: element.tagName, className: element.classList[0] || "", data: getDataKey(element), name, index: siblings.indexOf(element) };
}

/**
 * 입력: rememberElement()가 준 단서.
 * 출력: 지금 화면에서 같은 구실을 하는 요소. 없으면 null.
 * 역할: 요소가 남아 있으면 그대로, 새로 그렸으면 고유한 값, 이름, 자리 차례로 찾는다.
 * 호출 예시: findRemembered(memory)?.focus()
 */
export function findRemembered(memory) {
  if (!memory) {
    return null;
  }
  if (memory.element.isConnected) {
    return memory.element;
  }
  if (memory.id) {
    return document.getElementById(memory.id);
  }
  const root = memory.rootId ? document.getElementById(memory.rootId) : document.body;
  const siblings = [...(root?.querySelectorAll(memory.tag) || [])];
  const candidates = siblings.filter((node) => (node.classList[0] || "") === memory.className);
  const nearest = (nodes) => nodes.sort((a, b) => Math.abs(siblings.indexOf(a) - memory.index) - Math.abs(siblings.indexOf(b) - memory.index))[0] || null;
  const sameName = candidates.filter((node) => (node.getAttribute("aria-label") || node.textContent || "").trim() === memory.name);
  return nearest(memory.data ? candidates.filter((node) => getDataKey(node) === memory.data) : [])
    || nearest(sameName)
    || (candidates.includes(siblings[memory.index]) ? siblings[memory.index] : null);
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 무엇이 열려 있는지 <html>에 적는다. CSS의 :has()를 모르는 브라우저(크롬 104 이하, 파이어폭스 120 이하)에서도 배치가 맞는다.
 * 호출 예시: syncPageState()
 */
export function syncPageState() {
  const isShown = (selector) => [...document.querySelectorAll(selector)].some((element) => !element.hidden);
  const states = {
    tabsOpen: isShown(".index-tabs"), viewsOpen: isShown("#app-views"), planOpen: isShown("#planned-quest-section"),
    sheetOpen: isShown(".quest-sheet, .taste-survey, #consent-panel"), panelOpen: isShown(".quest-sheet"),
    filterOpen: isShown("#filter-sheet"), tourOpen: isShown("#view-tutorial-layer"),
    dialogOpen: Boolean(document.getElementById("quest-action-dialog")),
  };
  Object.entries(states).forEach(([name, isOn]) => {
    if (isOn !== (document.documentElement.dataset[name] === "true")) {
      document.documentElement.dataset[name] = String(isOn);
    }
  });
}

/**
 * 입력: {
 *   overlays: { 시트 id: 닫는 함수 }, extras: [{ selector, close }](열 때마다 새로 만드는 창),
 *   background: 뒤 화면 요소 목록, onChange: 열린 시트 수가 바뀌었을 때 할 일,
 * }.
 * 출력: { isOpen, closeTop }.
 * 역할: 시트를 연 순서를 기억해 나중에 연 것이 위에 보이고 먼저 닫히게 한다.
 *       시트가 떠 있는 동안 뒤 화면을 막고, 닫히면 열었던 단추로 초점을 돌려준다.
 * 호출 예시: const overlays = createOverlayStack({ overlays: { "taxi-sheet": closeTaxiCard }, extras: [], background, onChange })
 */
export function createOverlayStack({ overlays, extras, background, onChange }) {
  // 열린 시트 [{ element, close, opener }]입니다. 배열 끝이 맨 위입니다.
  let stack = [];
  // 마지막으로 초점이 있던 곳과, 그 바로 앞의 단추입니다.
  let lastFocus = null;
  const roots = Object.entries(overlays).map(([id, close]) => ({ element: document.getElementById(id), close })).filter(({ element }) => element);

  const findOpen = () => [
    ...roots.filter(({ element }) => !element.hidden),
    ...extras.flatMap(({ selector, close }) => [...document.querySelectorAll(selector)].map((element) => ({ element, close: () => close(element) }))),
  ];
  const isLost = () => !document.activeElement || document.activeElement === document.body;

  function focusFallback() {
    const top = stack.at(-1)?.element;
    // 방금 뺀 줄에는 돌아갈 단추가 없으므로 "되돌리기"를 먼저 권합니다.
    const target = document.querySelector(".app-toast:not([hidden]) .app-toast__action")
      || (top || document.querySelector("[data-view-panel]:not([hidden])"))?.querySelector("h2[tabindex], h2");
    if (target) {
      target.tabIndex = target.matches("button") ? 0 : -1;
      target.focus({ preventScroll: true });
    }
  }

  function sync() {
    syncPageState();
    const open = findOpen();
    const kept = stack.filter(({ element }) => open.some((item) => item.element === element));
    const closed = stack.filter((item) => !kept.includes(item));
    const added = open.filter(({ element }) => !stack.some((item) => item.element === element));
    const hasChanged = closed.length > 0 || added.length > 0;
    if (hasChanged) {
      stack = [...kept, ...added.map((item) => ({ ...item, opener: opener() }))];
      const top = stack.at(-1)?.element;
      roots.forEach(({ element }) => {
        const index = stack.findIndex((item) => item.element === element);
        element.inert = index >= 0 && element !== top;
        if (element.matches(".quest-sheet, #photo-sheet")) {
          element.style.zIndex = index >= 0 ? String(BASE_LAYER + Math.min(index, MAX_SHEETS)) : "";
        }
      });
      // 대화창은 뒤의 산책로를 보며 이야기하는 창이라 산책로는 두고, 대화창이 가린 본문과 메뉴만 막습니다.
      const isTalking = stack.some(({ element }) => element.id === "guide-talk");
      document.querySelectorAll(".app-main, .tabs-bar").forEach((element) => { element.inert = isTalking; });
      const isBlocked = stack.some(({ element }) => element.id !== "guide-talk");
      background.forEach((element) => { element.inert = isBlocked; });
      document.body.classList.toggle("has-overlay", stack.length > 0);
    }
    if (isLost()) {
      const target = closed.length > 0 ? findRemembered(closed[0].opener) : findRemembered(lastFocus);
      // 막힌 뒤 화면에는 초점을 줄 수 없습니다.
      if (target && !target.closest("[inert], [hidden]") && !target.disabled) {
        target.focus({ preventScroll: true });
      }
      if (isLost() && (closed.length > 0 || (lastFocus && !lastFocus.element.isConnected))) {
        focusFallback();
      }
    }
    if (hasChanged) {
      onChange(stack.length);
    }
  }

  // 시트를 열 때 누른 단추입니다. 사파리는 누른 단추에 초점을 주지 않아 눌린 것도 함께 기억합니다.
  let pressed = null;
  const opener = () => pressed || lastFocus;
  const remember = (event) => {
    const element = event.target.closest?.(FOCUSABLE);
    if (element) {
      pressed = rememberElement(element);
    }
  };
  document.addEventListener("click", remember, true);
  document.addEventListener("focusin", (event) => { lastFocus = rememberElement(event.target); });

  // 화면을 다시 그리면 초점이 있던 요소가 사라집니다. 바뀐 뒤 한 번만 확인하면 되어 비용이 작습니다.
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });

  syncPageState();

  return {
    isOpen: () => stack.length > 0,
    closeTop() {
      const top = findOpen().length > 0 ? stack.filter(({ element }) => element.isConnected && !element.hidden).at(-1) : null;
      top?.close();
      return Boolean(top);
    },
  };
}

/**
 * 입력: { showView: 기록에 남은 화면을 여는 함수(화면 id, 돌아갈 화면 목록), closeTop: 맨 위 시트를 닫고 닫을 것이 있었는지 돌려주는 함수, isOpen }.
 * 출력: { hasEntry, view, overlay, link }. 화면을 옮겼을 때와 시트가 열리고 닫혔을 때 부른다. link는 보고 있는 장소의 주소를 적는다.
 * 역할: 휴대폰 뒤로 가기가 앱을 끄지 않고 맨 위 시트, 이전 화면 차례로 돌아가게 한다. (명세 §7.4)
 * 호출 예시: const appHistory = createAppHistory({ showView, closeTop, isOpen })
 */
export function createAppHistory({ showView, closeTop, isOpen }) {
  // 지금 기록 항목입니다. isLayer면 시트를 열며 쌓은 자리입니다.
  let entry = { view: "", trail: [], isLayer: false };
  const write = (method, next) => {
    entry = next;
    window.history[method]({ questbook: next }, "", `#view-${next.view}`);
  };

  window.addEventListener("popstate", (event) => {
    const left = entry;
    if (isOpen()) {
      entry = event.state?.questbook || { ...left, isLayer: false };
      // 브라우저가 이동을 마치며 초점을 지우므로, 그 뒤에 닫아야 열었던 단추로 초점이 돌아갑니다.
      window.setTimeout(async () => {
        closeTop();
        await null;
        // 닫기를 되묻는 창이나 아래에 남은 시트가 있으면 다음 뒤로 가기도 시트를 닫게 다시 쌓습니다.
        if (isOpen() && !entry.isLayer) {
          write("pushState", { ...entry, isLayer: true });
        }
      });
      return;
    }
    const next = event.state?.questbook;
    if (!next) {
      // 주소창에서 화면을 바꾼 경우는 hashchange가 맡습니다.
      return;
    }
    entry = next;
    if (left.isLayer && next.view === left.view) {
      // 시트를 단추로 닫아 자리만 남았던 항목입니다. 누른 것이 헛되지 않게 한 번 더 돌아갑니다.
      window.history.back();
      return;
    }
    showView(next.view, next.trail);
  });

  return {
    hasEntry: () => Boolean(entry.view),
    view(view, trail, isReplace) {
      write(isReplace || entry.isLayer || !entry.view || entry.view === view ? "replaceState" : "pushState", { view, trail: [...trail], isLayer: false });
    },
    overlay() {
      if (isOpen() && !entry.isLayer && entry.view) {
        write("pushState", { ...entry, isLayer: true });
      }
    },
    link(hash) {
      const next = hash || `#view-${entry.view}`;
      if (entry.view && window.location.hash !== next) {
        window.history.replaceState(window.history.state, "", next);
      }
    },
  };
}

// 시트 맨 위에서 이만큼 안쪽을 잡아야 끌어서 닫을 수 있습니다.
const GRIP_HEIGHT = 72;
// 이만큼 내리면 닫습니다.
const CLOSE_DISTANCE = 90;

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 한 손으로 쥐고도 시트의 윗부분을 아래로 끌어 닫게 한다. 닫는 일은 시트의 닫기 단추가 맡는다.
 *       옆으로 넘기는 사진이나 이미 내려 읽던 본문에서는 끌리지 않는다.
 * 호출 예시: installSheetDrag()
 */
export function installSheetDrag() {
  let drag = null;

  const move = (event) => {
    const { clientX, clientY } = event.touches[0];
    const down = clientY - drag.y;
    if (!drag.isMoving) {
      if (Math.abs(down) < 8 && Math.abs(clientX - drag.x) < 8) {
        return;
      }
      if (down < Math.abs(clientX - drag.x)) {
        finish();
        return;
      }
      drag.isMoving = true;
    }
    if (event.cancelable) {
      event.preventDefault();
    }
    drag.down = Math.max(0, down);
    drag.panel.style.translate = `0 ${drag.down}px`;
  };
  function finish() {
    const { panel, down } = drag;
    drag = null;
    document.removeEventListener("touchmove", move);
    panel.style.translate = "";
    if (down > CLOSE_DISTANCE) {
      [...panel.querySelectorAll(".quest-sheet__close")].pop()?.click();
    }
  }
  const cancel = () => {
    if (drag) {
      drag.down = 0;
      finish();
    }
  };

  document.addEventListener("touchstart", (event) => {
    cancel();
    const panel = event.target.closest?.(".quest-sheet__panel");
    if (!panel?.querySelector(".quest-sheet__close") || event.touches.length !== 1 || event.target.closest("input, select, textarea")) {
      return;
    }
    const { clientX, clientY } = event.touches[0];
    const isHead = Boolean(event.target.closest(".quest-sheet__head"));
    if (clientY - panel.getBoundingClientRect().top > GRIP_HEIGHT || (!isHead && panel.querySelector(".quest-sheet__body")?.scrollTop > 0)) {
      return;
    }
    drag = { panel, x: clientX, y: clientY, down: 0, isMoving: false };
    document.addEventListener("touchmove", move, { passive: false });
  }, { passive: true });
  document.addEventListener("touchend", () => drag && finish());
  document.addEventListener("touchcancel", cancel);
}
