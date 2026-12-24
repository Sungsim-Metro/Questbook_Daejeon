// @ts-check
// 화면을 처음 열 때 새로 온 사람에게 한두 줄씩 알려 주는 안내입니다. 한 번 본 화면에서는 다시 뜨지 않습니다.
// 기능을 더하면 여기에 한 단계를 적습니다. 한 화면에 세 단계를 넘기지 않습니다.

/** @typedef {{ target: string, title: string, text: string, around?: string, foldsMenu?: boolean }} TourStep */

/**
 * @type {Record<string, TourStep[]>}
 * 화면마다의 안내 단계입니다. target은 밝게 비출 곳이고, 화면에 없으면 그 단계는 건너뜁니다.
 * around는 작은 표시를 담은 상자까지 넓혀 비출 때, foldsMenu는 펼쳐진 메뉴에 가리는 곳을 비출 때 씁니다.
 */
export const VIEW_TOURS = {
  home: [
    {
      target: "#home-recommendation-list",
      title: "여기서 첫 퀘스트를 골라요",
      text: "카드를 옆으로 넘겨 보고, 마음에 드는 곳을 누르면 ‘퀘스트 시작’이 나와요.",
    },
    {
      target: ".companion",
      foldsMenu: true,
      title: "막히면 꿈돌이를 눌러요",
      text: "갈 만한 곳, 날씨, 축제와 앱 쓰는 방법을 알려 줘요.",
    },
    {
      target: "#tabs-handle[aria-expanded='false'], #index-tabs",
      title: "다른 화면은 메뉴에 있어요",
      text: "맨 위 ‘메뉴’를 누르면 퀘스트, 오늘, 게임, 도감이 나와요. 대전 밖에서는 ‘계획 모드’를 골라요.",
    },
  ],
  quests: [
    {
      target: "[data-special-open]",
      title: "색다른 퀘스트도 있어요",
      text: "그곳에서 퀴즈를 풀거나, 여러 곳을 걸으며 도장을 모아요. 눌러서 골라 보세요.",
    },
    {
      target: "[data-award-open]",
      title: "믿을 만한 곳을 골라 봐요",
      text: "대전시와 대전관광공사가 추천한 관광지, 백년가게처럼 인증받은 가게만 모아 볼 수 있어요.",
    },
  ],
  today: [
    {
      target: "#today-date-toggle",
      title: "하루 일정을 만들어요",
      text: "날짜를 고르고 아래 단추로 장소를 담아요. 다녀와서 체크하면 기록으로 남아요.",
    },
  ],
  games: [
    {
      target: ".minigame-shelf",
      title: "이기면 게임 뱃지를 받아요",
      text: "뱃지는 게임과 난이도마다 하나씩 있어요. 3개를 모으면 첫 게임 꿈돌이를 만나요.",
    },
    {
      target: ".minigame-card__badge--camera",
      around: ".minigame-card__view",
      title: "얼굴로 하는 게임도 있어요",
      text: "카메라 표시가 있는 게임은 입과 고개를 움직여서 해요. 얼굴은 이 기기 안에서만 찾아요.",
    },
  ],
  collection: [
    {
      target: "#collection-categories",
      title: "친구마다 만나는 방법이 달라요",
      text: "종류를 고르고 꿈돌이를 누르면, 어떤 퀘스트를 몇 번 하면 만나는지 알려 드려요.",
    },
    {
      target: "#collection-photo-button",
      title: "만난 친구와 사진을 찍어요",
      text: "꿈돌이를 고르고 함께 찍어요. 얼굴 필터와 동영상, 네 컷 사진도 있어요.",
    },
  ],
};

// 비춘 곳과 테두리 사이의 간격(px)입니다.
const PADDING = 8;
// 화면이 늦게 채워지거나 메뉴가 접혀도 테두리가 따라가게 자리를 다시 재는 간격(ms)입니다.
const FOLLOW_MS = 150;

/**
 * 입력: 안내 단계.
 * 출력: 비출 요소. 화면에 자리를 차지한 것이 없으면 null.
 * 역할: 숨은 요소를 비추지 않게 한다.
 * 호출 예시: findShown({ target: "#index-tabs" })
 *
 * @param {TourStep} step
 */
function findShown({ target, around }) {
  const found = [...document.querySelectorAll(target)].find((element) => element.getClientRects().length > 0) || null;
  return around ? found?.closest(around) || null : found;
}

/**
 * 입력: 저장해 둔 글.
 * 출력: 본 화면 id가 true인 객체. off가 true이면 안내를 모두 껐다는 뜻이다.
 * 역할: 저장한 글이 깨져 있어도 처음 온 것으로 보고 이어 간다.
 * 호출 예시: readSeen('{"home":true}').home === true
 */
export function readSeen(text) {
  try {
    const saved = JSON.parse(text || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

/**
 * 입력: {
 *   layer: 안내를 그릴 요소, t: 번역 함수, read·write: 본 화면을 적어 두는 함수,
 *   getActiveView: 지금 화면 id, onClose: 안내가 끝났을 때 할 일, onTurnOff: 안내를 모두 껐을 때 할 일,
 * }.
 * 출력: { start(화면 id), close(), isSeen(화면 id) }.
 * 역할: 화면에 등록된 안내를 한 단계씩 비춘다. 다음, 그만 보기, 뒤로 가기로 언제든 지나갈 수 있다.
 * 호출 예시: createViewTour({ layer, t, read, write, getActiveView, onClose, onTurnOff }).start("home")
 */
export function createViewTour({ layer, t, read, write, getActiveView, onClose, onTurnOff }) {
  /** @type {{ viewId: string, steps: TourStep[], index: number, scrollY: number } | null} */
  let tour = null;
  let timer = 0;

  const isSeen = (viewId) => {
    const seen = readSeen(read());
    return seen.off === true || seen[viewId] === true;
  };

  /** 비춘 곳에 테두리를 맞추고, 글이 그곳을 덮지 않게 반대쪽에 놓습니다. */
  function follow() {
    const target = tour && findShown(tour.steps[tour.index]);
    const highlight = layer.querySelector(".tutorial-highlight");
    if (!target || !highlight) {
      return;
    }
    const rect = target.getBoundingClientRect();
    // 화면 폭을 다 쓰는 대상도 테두리 네 변이 모두 보이게 화면 안쪽에서 멈춥니다.
    const left = Math.max(rect.left - PADDING, 6);
    const right = Math.min(rect.right + PADDING, window.innerWidth - 6);
    const top = Math.max(rect.top - PADDING, 6);
    const next = { top, left, width: right - left, height: rect.bottom + PADDING - top };
    Object.entries(next).forEach(([name, value]) => { highlight.style[name] = `${value}px`; });
    layer.querySelector(".tutorial-callout").dataset.place = rect.top + rect.height / 2 > window.innerHeight / 2 ? "top" : "bottom";
  }

  function createButton(className, text, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    button.addEventListener("click", onClick);
    return button;
  }

  function render() {
    if (!tour) {
      return;
    }
    const { steps, index } = tour;
    const step = steps[index];
    if (step.foldsMenu) {
      document.dispatchEvent(new CustomEvent("questbook:fold-menu"));
    }
    // 목록 아래쪽의 상자는 아래 메뉴에 가리지 않게 가운데로 옮깁니다.
    findShown(step)?.scrollIntoView({ block: step.around ? "center" : "nearest" });

    // 배경을 어둡게 덮는 층입니다. 눌러도 다음과 같습니다.
    const scrim = document.createElement("div");
    scrim.className = "tutorial-scrim";
    scrim.addEventListener("click", next);
    const highlight = document.createElement("div");
    highlight.className = "tutorial-highlight";

    const callout = document.createElement("section");
    callout.className = "tutorial-callout";
    callout.setAttribute("role", "dialog");
    callout.setAttribute("aria-modal", "true");
    callout.setAttribute("aria-labelledby", "view-tutorial-title");
    callout.setAttribute("aria-describedby", "view-tutorial-text");
    const title = document.createElement("h2");
    title.className = "tutorial-callout__title";
    title.id = "view-tutorial-title";
    title.textContent = step.title;
    const text = document.createElement("p");
    text.className = "tutorial-callout__text";
    text.id = "view-tutorial-text";
    text.textContent = step.text;

    const footer = document.createElement("div");
    footer.className = "tutorial-callout__footer";
    const isLast = index === steps.length - 1;
    const confirm = createButton("px-button px-button--primary tutorial-callout__confirm", isLast ? "확인" : "다음", next);
    footer.append(createButton("tutorial-callout__skip", "안내 그만 보기", turnOff));
    if (steps.length > 1) {
      const count = document.createElement("span");
      count.className = "tutorial-callout__count";
      count.textContent = t("{page} / {total}", { page: index + 1, total: steps.length });
      footer.append(count);
    }
    footer.append(confirm);
    callout.append(title, text, footer);

    layer.replaceChildren(scrim, highlight, callout);
    layer.hidden = false;
    follow();
    confirm.focus({ preventScroll: true });
  }

  function next() {
    if (tour && tour.index < tour.steps.length - 1) {
      tour.index += 1;
      render();
      return;
    }
    close();
  }

  function finish(seen) {
    write(JSON.stringify(seen));
    // 아래쪽을 비추느라 내린 화면을 보던 자리로 돌려놓습니다.
    if (tour) {
      window.scrollTo({ top: tour.scrollY });
    }
    tour = null;
    window.clearInterval(timer);
    layer.hidden = true;
    layer.replaceChildren();
  }

  function close() {
    if (tour) {
      finish({ ...readSeen(read()), [tour.viewId]: true });
      onClose();
    }
  }

  function turnOff() {
    finish({ ...readSeen(read()), off: true });
    onTurnOff();
    onClose();
  }

  return {
    isSeen,
    close,
    start(viewId) {
      if (!layer || !VIEW_TOURS[viewId] || isSeen(viewId)) {
        return;
      }
      // 화면 전환이 끝나고 대상 요소가 자리 잡은 뒤 위치를 잽니다.
      window.requestAnimationFrame(() => {
        // 백그라운드 탭에서는 이 콜백이 한참 뒤에 돌 수 있어, 그 사이 화면이 바뀌었거나 이미 떠 있으면 띄우지 않습니다.
        if (tour || getActiveView() !== viewId) {
          return;
        }
        const steps = VIEW_TOURS[viewId].filter(findShown);
        if (steps.length > 0) {
          tour = { viewId, steps, index: 0, scrollY: window.scrollY };
          render();
          timer = window.setInterval(follow, FOLLOW_MS);
        }
      });
    },
  };
}
