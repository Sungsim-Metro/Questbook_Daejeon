// 장소 상세 안쪽 화면 조각(사진 넘겨 보기, 읽기 쉬운 설명, 할 일, 근처 명소, 이용 정보)을 만듭니다.
// 상태와 통신은 app.js가 맡고, 여기서는 받은 값으로 요소만 만듭니다.

import { createCategoryIcon, createSectionTitle, createSign } from "./pictures.js";
import { createLead, createRichText, createTopicBlock, groupDescription } from "./readable-text.js";

// 사진을 자동으로 넘기는 간격(밀리초)입니다.
const AUTO_ADVANCE_MS = 4000;
// 접힌 설명에서 첫 문장 다음에 보여 줄 주제 수입니다.
const PREVIEW_TOPIC_COUNT = 2;
// 접힌 이용 정보에서 보여 줄 줄 수입니다.
const PREVIEW_AMENITY_COUNT = 3;
// 이용 정보 이름 앞에 놓을 그림입니다. 없는 이름은 수첩 그림을 씁니다.
const AMENITY_SIGNS = {
  "이용 시간": "clock", "영업시간": "clock", "공연 시간": "clock", "휴무일": "calendar", "행사 시작일": "calendar",
  "행사 종료일": "calendar", "이용 요금": "coin", "주차": "car", "유모차 대여": "stroller", "행사 장소": "pin",
  "체크인": "stay", "체크아웃": "stay", "해설사": "speaker", "문의처": "review",
};

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 글자를 textContent로만 넣어 서버 문자열이 마크업으로 해석되지 않게 한다.
 * 호출 예시: element("p", "data-note", "안내")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 클래스, 도트 아이콘 이름(없으면 CSS가 그린다), 화면 낭독기용 이름, 눌렀을 때 할 일.
 * 출력: 기호 버튼 요소.
 * 역할: 기호만 보이는 버튼에도 읽을 수 있는 이름을 붙인다.
 * 호출 예시: iconButton("place-photos__move", "chevron_right", "다음 사진", next)
 */
function iconButton(className, icon, label, onClick) {
  const button = element("button", className);
  button.type = "button";
  const mark = element("span", icon ? "px-icon" : "", icon);
  mark.setAttribute("aria-hidden", "true");
  button.append(mark, element("span", "px-sr-only", label));
  button.addEventListener("click", onClick);
  return button;
}

/**
 * 입력: 대표 사진 주소, 서버가 준 사진 목록.
 * 출력: 대표 사진이 맨 앞인 중복 없는 사진 목록.
 * 역할: 관광공사는 같은 사진을 원본(_image2_)과 축소본(_image3_)으로 함께 주므로 한 장으로 본다.
 * 호출 예시: mergePlacePhotos(place.placeImageUrl, payload.photos)
 */
export function mergePlacePhotos(coverUrl, photos = []) {
  const keyOf = (url) => url.replace(/_image\d_/, "_");
  const merged = new Map();
  if (coverUrl) {
    merged.set(keyOf(coverUrl), { url: coverUrl, credit: "한국관광공사", keepWhole: false });
  }
  photos.forEach((photo) => {
    const key = keyOf(photo.url);
    // 같은 사진이면 자리는 대표 사진 그대로 두고 출처와 이용 조건만 더 자세한 값으로 바꿉니다.
    merged.set(key, { ...photo, url: merged.get(key)?.url || photo.url });
  });
  return [...merged.values()];
}

/**
 * 입력: 장소 ID, 사진 목록, 대체 텍스트, 자동 넘김 허용 여부, 문장 틀 번역 함수, 카테고리, 대신 보일 그림을 만드는 함수, 사진을 눌렀을 때 할 일(없으면 누를 수 없다).
 * 출력: 사진 넘겨 보기 요소. 사진이 없으면 카테고리 색 바탕의 장소 그림.
 * 역할: 손으로 넘길 수 있는 사진을 자동으로도 넘기고, 사용자가 만지면 자동 넘김을 멈춘다.
 * 호출 예시: body.append(createPlacePhotos({ contentId, photos, alt: "성심당 사진", autoAdvance: true, t: message, category: "bread", createArt, onOpen }))
 */
export function createPlacePhotos({ contentId, photos, alt, autoAdvance, t, category, createArt, onOpen = null }) {
  const root = element("div", "place-photos");
  // 사진 목록이 오면 이 요소만 갈아 끼우는 데 씁니다.
  root.dataset.placePhotos = contentId;
  const showArt = () => {
    root.classList.add("is-art");
    root.dataset.category = category;
    root.replaceChildren(createArt());
  };
  if (photos.length === 0) {
    showArt();
    return root;
  }

  const track = element("div", "place-photos__track");
  const counter = element("span", "place-photos__count");
  counter.setAttribute("aria-hidden", "true");
  const controls = element("div", "place-photos__controls");
  let timer = 0;

  const currentIndex = () => Math.round(track.scrollLeft / (track.clientWidth || 1));
  const showCount = () => {
    counter.textContent = `${Math.min(currentIndex() + 1, track.children.length)} / ${track.children.length}`;
  };
  // 끝에서 더 넘기면 반대쪽 끝으로 돌아갑니다.
  const move = (step) => {
    const count = track.children.length;
    track.scrollTo({ left: ((currentIndex() + step + count) % count) * track.clientWidth, behavior: autoAdvance ? "smooth" : "auto" });
  };

  const playButton = iconButton("place-photos__play", "", "", () => (timer ? stop() : start()));
  const showPlaying = () => {
    playButton.setAttribute("aria-pressed", String(Boolean(timer)));
    playButton.lastChild.textContent = timer ? "사진 자동 넘기기 멈추기" : "사진 자동으로 넘기기";
  };
  function stop() {
    clearInterval(timer);
    timer = 0;
    showPlaying();
  }
  // 사진이 화면에 보일 때만 넘깁니다.
  let isInView = true;
  const viewObserver = new IntersectionObserver(([entry]) => { isInView = entry.isIntersecting; });
  viewObserver.observe(root);
  function start() {
    // 한 바퀴 돌면 멈춥니다. 보지 않는 큰 사진을 계속 받지 않게 합니다.
    let left = track.children.length;
    timer = setInterval(() => {
      // 시트를 닫거나 다시 그리면 이 요소가 떨어져 나가므로 타이머도 함께 끝냅니다.
      if (!root.isConnected) {
        stop();
        viewObserver.disconnect();
      } else if (!document.hidden && isInView) {
        move(1);
        left -= 1;
        if (left <= 0) {
          stop();
        }
      }
    }, AUTO_ADVANCE_MS);
    showPlaying();
  }

  // 보는 사진과 바로 옆 사진만 받습니다. 나머지는 넘길 때 받아, 보지 않을 큰 사진에 데이터를 쓰지 않습니다.
  const loadNear = () => {
    const index = currentIndex();
    [index - 1, index, index + 1].forEach((near) => {
      const image = track.children[(near + track.children.length) % track.children.length]?.querySelector("img[data-src]");
      if (image) {
        image.src = image.dataset.src;
        delete image.dataset.src;
      }
    });
  };

  photos.forEach((photo, index) => {
    const slide = element("figure", "place-photos__slide");
    slide.classList.toggle("is-whole", photo.keepWhole);
    const image = document.createElement("img");
    if (index === 0) {
      image.src = photo.url;
    } else {
      image.dataset.src = photo.url;
    }
    image.alt = alt;
    image.decoding = "async";
    // 열리지 않는 사진은 빈칸으로 남기지 않고 뺍니다.
    image.addEventListener("error", () => {
      slide.remove();
      showCount();
      loadNear();
      if (track.children.length <= 1) {
        stop();
        controls.remove();
      }
      if (track.children.length === 0) {
        showArt();
      }
    }, { once: true });
    let picture = image;
    if (onOpen) {
      picture = element("button", "place-photos__open");
      picture.type = "button";
      picture.setAttribute("aria-label", `${t("{name} 크게 보기", { name: alt })}, ${index + 1} / ${photos.length}`);
      picture.append(image);
      picture.addEventListener("click", () => {
        stop();
        onOpen(currentIndex());
      });
    }
    slide.append(picture, element("figcaption", "place-photos__credit", photo.credit === "한국관광공사"
      ? "사진 제공: 한국관광공사"
      : t("사진 제공: {credit}", { credit: photo.credit })));
    track.append(slide);
  });
  root.append(track);

  if (photos.length > 1) {
    // 직접 넘기는 동안 사진이 저절로 움직이지 않게 합니다.
    ["pointerdown", "wheel"].forEach((type) => track.addEventListener(type, stop, { passive: true }));
    track.addEventListener("scroll", () => {
      showCount();
      loadNear();
    }, { passive: true });
    // 첫 사진이 온 뒤에 옆 사진을 받아, 먼저 보는 것을 늦추지 않습니다.
    track.querySelector("img").addEventListener("load", loadNear, { once: true });
    const manualMove = (step) => () => {
      stop();
      move(step);
    };
    controls.append(
      iconButton("place-photos__move is-previous", "chevron_right", "이전 사진", manualMove(-1)),
      counter,
      iconButton("place-photos__move", "chevron_right", "다음 사진", manualMove(1)),
    );
    // 크게 보는 화면은 손으로만 넘깁니다.
    if (onOpen) {
      controls.append(playButton);
    }
    root.append(controls);
    showCount();
    // 키보드나 화면 읽기 프로그램으로 보는 동안에도 사진이 저절로 넘어가지 않게 합니다.
    root.addEventListener("focusin", (event) => event.target !== playButton && stop());
    if (autoAdvance) {
      start();
    } else {
      showPlaying();
    }
  }
  return root;
}

/**
 * 입력: 사진 목록, 처음 보일 순서, 대체 텍스트, 문장 틀 번역 함수, 닫을 때 보던 순서를 받을 함수.
 * 출력: 없음.
 * 역할: 사진을 자르지 않고 화면 가득 띄워 옆으로 넘겨 보게 한다.
 * 호출 예시: openPhotoViewer({ photos, index: 0, alt: "성심당 사진", t: message, onClose })
 */
export function openPhotoViewer({ photos, index, alt, t, onClose }) {
  const dialog = element("dialog", "photo-viewer");
  dialog.setAttribute("aria-label", alt);
  const close = iconButton("px-button px-button--ghost photo-viewer__close", "✕", "닫기", () => dialog.close());
  const viewer = createPlacePhotos({
    contentId: "", photos, alt, autoAdvance: false, t, category: "", createArt: () => element("span"),
  });
  dialog.append(viewer, close);
  const track = viewer.querySelector(".place-photos__track");
  let current = index;
  track.addEventListener("scroll", () => { current = Math.round(track.scrollLeft / (track.clientWidth || 1)); }, { passive: true });
  // 화살표로도 넘기고, Escape가 아래에 열린 상세 시트까지 닫지 않게 합니다.
  dialog.addEventListener("keydown", (event) => {
    event.stopPropagation();
    const step = { ArrowLeft: 0, ArrowRight: 1 }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      viewer.querySelectorAll(".place-photos__move")[step]?.click();
    }
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
    onClose(current);
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  track.scrollLeft = index * track.clientWidth;
  close.focus();
}

/**
 * 입력: 설명 글, 아직 불러오는 중인지 여부, 음성 안내 단추(읽을 글이 없으면 null), 받지 못했을 때 다시 받는 함수(아니면 null).
 * 출력: 장소 소개 칸. 소개가 원래 없는 곳이면 숨긴 칸.
 * 역할: 첫 문장을 먼저 읽히고, 나머지는 역사·즐길 거리·찾아가는 길·주변 볼거리로 나눈다. 길면 접어 두고 그 자리에서 펼친다.
 * 호출 예시: section.append(createPlaceDescription({ description, loading: false, voiceButton }))
 */
export function createPlaceDescription({ description, loading, voiceButton = null, onRetry = null }) {
  const section = element("section", "px-panel place-intro");
  const head = element("div", "place-intro__head");
  head.append(createSectionTitle("map", "어떤 곳인가요?"));
  if (voiceButton) {
    head.append(voiceButton);
  }
  section.append(head);
  const { lead, groups, source } = groupDescription(description);
  if (loading || !lead) {
    if (loading) {
      section.append(element("p", "place-intro__text", "설명을 불러오는 중이에요."));
    } else if (onRetry) {
      const retry = element("button", "px-button px-button--ghost", "다시 시도");
      retry.type = "button";
      retry.addEventListener("click", onRetry);
      section.append(element("p", "place-intro__text", "설명을 받지 못했어요."), retry);
    } else {
      section.hidden = true;
    }
    return section;
  }

  const blocks = groups.map(createTopicBlock);
  section.append(createLead(lead), ...blocks);
  const foldable = blocks.slice(PREVIEW_TOPIC_COUNT);
  if (foldable.length > 0) {
    section.append(createFoldButton(foldable));
  }
  if (source) {
    section.append(element("p", "data-note place-intro__source", source));
  }
  return section;
}

/**
 * 입력: 접었다 펼 요소 목록.
 * 출력: "더 보기"와 "접기"를 오가는 단추. 처음에는 접어 둔다.
 * 역할: 긴 글과 긴 목록이 같은 방식으로 펼쳐지게 한다.
 * 호출 예시: section.append(createFoldButton(paragraphs.slice(1)))
 */
function createFoldButton(foldable) {
  const toggle = element("button", "text-link place-fold");
  toggle.type = "button";
  const setExpanded = (expanded) => {
    foldable.forEach((node) => { node.hidden = !expanded; });
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = expanded ? "접기" : "더 보기";
  };
  toggle.addEventListener("click", () => setExpanded(toggle.getAttribute("aria-expanded") !== "true"));
  setExpanded(false);
  return toggle;
}

/**
 * 입력: 할 일 목록 [{ sign, text }], 알아 두면 좋은 한 줄(없으면 "").
 * 출력: 이곳에서 할 일을 권하는 칸.
 * 역할: 도착해서 무엇을 하면 되는지 그림으로 먼저 보여 준다.
 * 호출 예시: body.append(createPlaceActivities({ activities: getPlaceActivities(place), tip: getPlaceTip(place.placeNameKo) }))
 */
export function createPlaceActivities({ activities, tip }) {
  const section = element("section", "px-panel place-todo");
  section.append(createSectionTitle("look", "이렇게 즐겨요"));
  const list = element("ul", "place-todo__list");
  activities.forEach(({ sign, text }) => {
    const row = element("li", "place-todo__item");
    // 빵과 음료는 안내 그림 대신 지도에서 쓰는 종류 그림이 더 알아보기 쉽습니다.
    const icon = ["bread", "cafe"].includes(sign) ? createCategoryIcon(sign) : createSign(sign);
    row.append(icon, element("span", "", text));
    list.append(row);
  });
  section.append(list);
  if (tip) {
    const note = element("div", "place-todo__tip");
    note.append(element("strong", "place-todo__tip-label", "알아 두면 좋아요"), element("p", "place-todo__tip-text", tip));
    section.append(note);
  }
  return section;
}

/**
 * 입력: 장소 ID, 카드 목록 [{ name, picture, travel, onOpen }].
 * 출력: 근처 명소 칸. 근처에 없으면 빈 자리만 있는 요소.
 * 역할: 다 보고 난 뒤 이어서 갈 곳을 걸리는 시간과 함께 권한다.
 * 호출 예시: body.append(createNearbyPanel({ contentId, cards }))
 */
export function createNearbyPanel({ contentId, cards }) {
  const section = element("section", "px-panel nearby");
  // 장소 목록이 늦게 오면 이 칸만 갈아 끼우는 데 씁니다.
  section.dataset.nearby = contentId;
  section.hidden = cards.length === 0;
  const list = element("ul", "nearby__list");
  cards.forEach(({ name, picture, travel, onOpen }) => {
    const card = element("button", "nearby__card");
    card.type = "button";
    const frame = element("span", "nearby__photo");
    frame.append(picture);
    card.append(frame, element("strong", "nearby__name", name), travel);
    card.addEventListener("click", onOpen);
    const row = element("li");
    row.append(card);
    list.append(row);
  });
  section.append(createSectionTitle("pin", "근처 명소"), list);
  return section;
}

/**
 * 입력: 이름(label)과 값(value)을 담은 편의 정보 목록.
 * 출력: 이용 정보 칸.
 * 역할: 이름과 값을 줄 맞춰 보여 주고, " / "로 이어진 값은 줄을 나눈다.
 * 호출 예시: body.append(createPlaceAmenities([{ label: "주차", value: "가능" }]))
 */
export function createPlaceAmenities(amenities) {
  const section = element("section", "px-panel place-info");
  section.append(createSectionTitle("clock", "이용 정보"));
  if (amenities.length === 0) {
    section.append(element("p", "data-note", "편의 정보가 아직 없어요."));
    return section;
  }
  const list = element("dl", "place-info__list");
  const foldable = [];
  amenities.forEach((amenity, index) => {
    const value = element("dd");
    value.append(...String(amenity.value).split(" / ").map((line) => createRichText("span", "", line)));
    const label = element("dt");
    label.append(createSign(AMENITY_SIGNS[amenity.label] || "note"), element("span", "", amenity.label));
    const row = [label, value];
    list.append(...row);
    if (index >= PREVIEW_AMENITY_COUNT) {
      foldable.push(...row);
    }
  });
  section.append(list);
  if (foldable.length > 0) {
    section.append(createFoldButton(foldable));
  }
  return section;
}
