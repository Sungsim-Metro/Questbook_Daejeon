// @ts-check
// 지도 서비스 연동 화면 조각(카카오맵·블로그 후기, 네이버 지도 링크, 택시 예상)을 만듭니다.
// 상태와 통신은 app.js가 맡고, 여기서는 받은 값으로 요소만 만듭니다.
// 네이버 지도 방문자 리뷰는 공식 API가 없어 화면에 옮기지 않고 네이버 지도로 연결합니다.
import { createSectionTitle, createSign } from "./pictures.js";

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 블로그 글이 마크업으로 해석되지 않게 textContent로만 넣는다.
 * 호출 예시: element("p", "data-note", "안내")
 */
export function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 링크 주소, 클래스, 글자.
 * 출력: 새 창으로 여는 링크 요소.
 * 역할: 외부 페이지가 이 앱 창을 조작하지 못하게 한다.
 * 호출 예시: externalLink("https://map.naver.com", "px-button", "열기")
 */
export function externalLink(url, className, text = "") {
  const link = element("a", className, text);
  // 받아 온 자료에 섞인 javascript: 같은 주소는 열지 않습니다.
  if (/^(https?:|tel:|mailto:|\/)/i.test(String(url))) {
    link.href = url;
  }
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

/**
 * 입력: 국문 장소명.
 * 출력: 네이버 지도 장소 검색 주소.
 * 역할: 다른 지역의 같은 이름이 먼저 나오지 않게 대전을 붙인다.
 * 호출 예시: naverMapSearchUrl("성심당 본점")
 */
export function naverMapSearchUrl(nameKo) {
  const query = nameKo.startsWith("대전") ? nameKo : `대전 ${nameKo}`;
  return `https://map.naver.com/p/search/${encodeURIComponent(query)}`;
}

/**
 * 입력: 국문 이름과 좌표가 있는 장소.
 * 출력: 카카오맵 길찾기 주소. 좌표가 없으면 빈 문자열.
 * 역할: 도착지만 넘긴다. 출발지는 지도 앱에서 정하므로 이 앱이 잰 위치는 보내지 않는다.
 * 호출 예시: directionsUrl({ name: "한빛탑", latitude: 36.3767, longitude: 127.3879 })
 */
export function directionsUrl({ name, latitude, longitude }) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return "";
  }
  // 주소가 "이름,위도,경도" 꼴이라 이름 속 쉼표와 빗금은 빈칸으로 바꿉니다.
  const label = String(name || "").replace(/[,/]/g, " ").trim() || "도착지";
  return `https://map.kakao.com/link/to/${encodeURIComponent(label)},${latitude},${longitude}`;
}

/**
 * 입력: 칸 클래스, 제목 요소, 접어 둘지 여부.
 * 출력: { panel, whenSeen }. whenSeen(할 일)은 칸이 화면에 보이거나 펼쳐질 때 한 번만 부른다.
 * 역할: 외국어 화면에서는 국문 자료가 자리를 차지하지 않게 접어 두고, 자료도 펼친 사람에게만 부르게 한다.
 * 호출 예시: const { panel, whenSeen } = createLazyPanel("place-shorts", createSectionTitle("video", "영상"), false)
 */
export function createLazyPanel(className, title, isFolded) {
  const panel = element(isFolded ? "details" : "section", `px-panel ${className}${isFolded ? " lazy-panel" : ""}`);
  if (!isFolded) {
    panel.append(title);
    return {
      panel,
      whenSeen: (run) => new IntersectionObserver((entries, observer) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          run();
        }
      }).observe(panel),
    };
  }
  const summary = element("summary", "lazy-panel__summary");
  summary.append(title, element("span", "lazy-panel__note", "한국어 자료"));
  panel.append(summary);
  return {
    panel,
    whenSeen: (run) => panel.addEventListener("toggle", () => {
      if (panel.open) {
        run();
      }
    }, { once: true }),
  };
}

/**
 * 입력: 장소 ID, 국문 장소명, 블로그 후기 응답, 카카오맵 페이지 응답(아직 없으면 undefined), 칸이 처음 보일 때 할 일, 카카오맵 후기를 열 때 할 일.
 * 출력: 후기 칸.
 * 역할: 카카오맵 후기는 앱 안에서 열고, 블로그 후기는 카드로 보여 준다. 네이버 검색 결과에는 다른 내용을 끼워 넣지 않는다.
 * 호출 예시: body.append(createReviewPanel({ contentId, nameKo: "성심당 본점", reviews, kakaoPage, onVisible, onOpenKakao }))
 */
export function createReviewPanel({ contentId, nameKo, reviews, kakaoPage, isFolded = false, onVisible, onOpenKakao }) {
  const { panel, whenSeen } = createLazyPanel("naver-reviews", createSectionTitle("review", "후기"), isFolded);
  // 응답이 오면 이 패널만 갈아 끼우는 데 씁니다. 시트를 다시 그리면 읽던 위치가 처음으로 돌아갑니다.
  panel.dataset.placeReviews = contentId;

  if (kakaoPage?.available) {
    const open = element("button", "review-open");
    open.type = "button";
    const next = element("span", "px-icon px-icon--sm", "chevron_right");
    next.setAttribute("aria-hidden", "true");
    open.append(createSign("pin"), element("strong", "", "카카오맵 별점과 후기"), next);
    open.addEventListener("click", onOpenKakao);
    panel.append(open);
  }

  if (reviews?.available) {
    const list = element("ul", "naver-reviews__list");
    // 글 제목과 요약은 원문 그대로 둡니다. (applyUiLanguage)
    list.lang = "ko";
    list.dataset.keepKorean = "true";
    reviews.items.forEach((review) => {
      const link = externalLink(review.url, "naver-reviews__item");
      link.append(
        element("strong", "naver-reviews__title", review.title),
        element("span", "naver-reviews__snippet", review.snippet),
        element("span", "naver-reviews__meta", [review.bloggerName, review.postedOn.replaceAll("-", ".")].filter(Boolean).join(" · ")),
      );
      const row = element("li");
      row.append(link);
      list.append(row);
    });
    panel.append(element("p", "data-note", "네이버 블로그 검색 결과예요. 광고나 협찬 글이 섞일 수 있어요."), list);
  } else if (!reviews) {
    // 볼 때마다 네이버를 부르므로 후기 칸까지 내려온 사람에게만 부릅니다.
    whenSeen(onVisible);
  }

  // 바깥 링크만 있으면 제목과 한 줄로 붙여 자리를 줄입니다.
  panel.classList.toggle("is-links-only", !reviews?.available && !kakaoPage?.available);
  panel.append(externalLink(naverMapSearchUrl(nameKo), "text-link", "네이버 지도에서 사진·리뷰 보기"));
  return panel;
}

/**
 * 입력: 카카오맵 장소 페이지 주소, 화면용 장소명, 닫은 뒤 할 일.
 * 출력: 없음.
 * 역할: 카카오맵 페이지를 앱 안에 띄운다. 카카오는 가리거나 자르지 않은 원본 화면만 허용하므로
 *       페이지 위에 아무것도 겹치지 않고, 기능도 막지 않는다.
 * 호출 예시: openKakaoPage({ url: "https://place.map.kakao.com/1", name: "성심당 본점", onClose })
 */
export function openKakaoPage({ url, name, onClose }) {
  const dialog = element("dialog", "map-page");
  const title = element("strong", "map-page__title", name);
  title.id = "map-page-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const close = element("button", "px-button px-button--ghost map-page__close");
  close.type = "button";
  const mark = element("span", "px-icon px-icon--sm", "close");
  mark.setAttribute("aria-hidden", "true");
  close.append(mark, element("span", "px-sr-only", "닫기"));
  close.addEventListener("click", () => dialog.close());
  const head = element("header", "map-page__head px-dialog__bar");
  head.append(title, close);

  const frame = document.createElement("iframe");
  frame.className = "map-page__frame";
  // 안쪽 화면이 앱 전체를 다른 주소로 옮기지 못하게 막고, 나머지 동작은 그대로 둡니다.
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox");
  frame.src = url;
  frame.title = "카카오맵 별점과 후기";
  dialog.append(head, frame);
  // Escape가 아래에 열린 상세 시트까지 닫지 않게 합니다.
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => {
    dialog.remove();
    onClose();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  close.focus();
}

/**
 * 입력: 택시 예상 응답, 숫자 표기 로케일, 문장 틀 번역 함수.
 * 출력: 예상 시간·요금 요소. 예상 값이 없으면 null.
 * 역할: 타기 전에 걸리는 시간과 요금을 가늠하게 한다.
 * 호출 예시: const note = createTaxiEstimate({ estimate, locale: "ko-KR", t: message })
 */
export function createTaxiEstimate({ estimate, locale, t }) {
  if (!estimate?.available) {
    return null;
  }
  const box = element("div", "taxi-card__estimate");
  const minutes = t("지금 위치에서 택시로 약 {minutes}분", { minutes: estimate.minutes });
  box.append(element("strong", "", estimate.fareWon > 0
    ? `${minutes} · ${t("약 {fare}원", { fare: estimate.fareWon.toLocaleString(locale) })}`
    : minutes));
  box.append(element("p", "data-note", "네이버 지도의 지금 교통으로 계산했어요. 실제 요금과 다를 수 있어요."));
  return box;
}
