// 장소 상세의 짧은 영상 칸과 유튜브 재생 화면을 만듭니다.
// 상태와 통신은 app.js가 맡고, 여기서는 받은 값으로 요소만 만듭니다.
// 네이버 클립은 공식 검색 API가 없어 영상을 옮기지 않고 네이버 동영상 검색으로 연결합니다.

import { element, externalLink } from "./naver-tools.js";
import { createSectionTitle } from "./pictures.js";

/**
 * 입력: 국문 장소명.
 * 출력: 유튜브와 네이버의 영상 검색 주소.
 * 역할: 다른 지역의 같은 이름이 먼저 나오지 않게 대전을 붙인다.
 * 호출 예시: shortsSearchUrls("성심당 본점").youtube
 */
export function shortsSearchUrls(nameKo) {
  const place = nameKo.startsWith("대전") ? nameKo : `대전 ${nameKo}`;
  return {
    youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${place} 쇼츠`)}`,
    naver: `https://search.naver.com/search.naver?where=video&query=${encodeURIComponent(`${place} 클립`)}`,
  };
}

/**
 * 입력: 영상 길이(초).
 * 출력: 분:초 글자.
 * 역할: 재생하기 전에 얼마나 긴지 알린다.
 * 호출 예시: formatSeconds(65) === "1:05"
 */
export function formatSeconds(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * 입력: 장소 ID, 국문 장소명, 쇼츠 응답(아직 없으면 undefined), 칸이 처음 보일 때 할 일, 영상을 골랐을 때 할 일.
 * 출력: 짧은 영상 칸.
 * 역할: 쇼츠가 있으면 넘겨 보는 카드로, 없거나 키가 없으면 유튜브와 네이버 검색 링크만 보여 준다.
 * 호출 예시: body.append(createPlaceShortsPanel({ contentId, nameKo: "성심당 본점", shorts, onVisible, onPlay }))
 */
export function createPlaceShortsPanel({ contentId, nameKo, shorts, onVisible, onPlay }) {
  const panel = element("section", "px-panel place-shorts");
  // 응답이 오면 이 칸만 갈아 끼우는 데 씁니다.
  panel.dataset.placeShorts = contentId;
  panel.append(createSectionTitle("video", "영상"));

  if (shorts?.available) {
    const list = element("ul", "place-shorts__list");
    // 영상 제목은 원문 그대로 둡니다. (applyUiLanguage)
    list.dataset.keepKorean = "true";
    shorts.items.forEach((short, index) => {
      const card = element("button", "place-shorts__card");
      card.type = "button";
      const image = document.createElement("img");
      image.src = short.thumbnailUrl;
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      const frame = element("span", "place-shorts__frame");
      frame.append(image, element("span", "place-shorts__time", formatSeconds(short.seconds)));
      card.append(frame, element("strong", "place-shorts__title", short.title), element("span", "place-shorts__channel", short.channelTitle));
      card.addEventListener("click", () => onPlay(shorts.items, index));
      const row = element("li");
      row.append(card);
      list.append(row);
    });
    const terms = element("p", "place-shorts__terms");
    terms.append(
      externalLink("https://www.youtube.com/t/terms", "", "YouTube 서비스 약관"),
      externalLink("https://policies.google.com/privacy", "", "Google 개인정보처리방침"),
    );
    panel.append(
      list,
      element("p", "data-note", "유튜브 검색 결과예요. 재생하면 YouTube 서비스 약관과 Google 개인정보처리방침이 적용돼요."),
      terms,
    );
  } else if (!shorts) {
    new IntersectionObserver((entries, observer) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        onVisible();
      }
    }).observe(panel);
  }

  const urls = shortsSearchUrls(nameKo);
  const links = element("div", "place-shorts__links");
  links.append(
    externalLink(urls.youtube, "text-link", "유튜브 쇼츠에서 찾기"),
    externalLink(urls.naver, "text-link", "네이버 클립에서 찾기"),
  );
  panel.append(links);
  return panel;
}

/**
 * 입력: 쇼츠 목록, 처음 재생할 순서, 닫은 뒤 할 일.
 * 출력: 없음.
 * 역할: 고른 영상을 유튜브 재생기로 틀고 앞뒤 영상으로 넘기게 한다. 재생기 위에는 아무것도 겹치지 않는다.
 * 호출 예시: openShortsPlayer({ items, index: 0, onClose: startBackgroundMusic })
 */
export function openShortsPlayer({ items, index, onClose }) {
  const dialog = element("dialog", "shorts-player");
  const stage = element("div", "shorts-player__stage");
  const title = element("p", "shorts-player__title");
  title.id = "shorts-player-title";
  title.dataset.keepKorean = "true";
  dialog.setAttribute("aria-labelledby", title.id);
  const controls = element("div", "shorts-player__controls");
  let current = index;

  const show = (next) => {
    current = (next + items.length) % items.length;
    const { videoId, title: videoTitle } = items[current];
    title.textContent = videoTitle;
    // 사용자가 영상을 눌러 연 화면이라 바로 재생합니다. nocookie 주소는 재생 전에 추적 쿠키를 두지 않습니다.
    const frame = document.createElement("iframe");
    frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&playsinline=1&rel=0`;
    frame.title = videoTitle;
    frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    // 유튜브는 어느 사이트에서 트는지 알 수 없으면 재생을 막습니다.
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    stage.replaceChildren(frame);
    watchLink.href = `https://www.youtube.com/shorts/${encodeURIComponent(videoId)}`;
  };
  const button = (label, onClick) => {
    const node = element("button", "px-button px-button--ghost", label);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  };
  const watchLink = externalLink("", "px-button px-button--ghost", "유튜브에서 보기");

  if (items.length > 1) {
    controls.append(button("이전 영상", () => show(current - 1)), button("다음 영상", () => show(current + 1)));
  }
  const closeButton = button("영상 닫기", () => dialog.close());
  controls.append(watchLink, closeButton);
  dialog.append(stage, title, controls);
  // Escape가 아래에 열린 상세 시트까지 닫지 않게 합니다.
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => {
    dialog.remove();
    onClose();
  }, { once: true });
  document.body.append(dialog);
  show(index);
  dialog.showModal();
  closeButton.focus();
}
