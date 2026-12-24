// 글 대신 그림과 색으로 알아보게 하는 공용 조각입니다. 카테고리 단추, 이름표, 이동·시간·보상 표시가 함께 씁니다.
//
// 그림은 scripts/build_pixel_markers.py 가 만들고, 색은 pictures.css 의 data-category 가 정합니다.
// 그림은 장식이라 빈 대체 글을 두고, 뜻은 옆의 글자나 aria-label 로 전합니다.

// 카테고리의 그림 이름입니다. 지도 핀, 목록, 도감, 취향 고르기가 같은 그림을 씁니다. 여기에 없으면 별을 씁니다.
export const CATEGORY_ART = {
  all: "all", bread: "bread", noodle: "food", market: "market", nature: "nature", science: "science",
  heritage: "heritage", culture: "culture", festival: "festival", sport: "sport", tashu: "tashu", spa: "spa",
  // 예전 관심사 이름입니다.
  downtown: "heritage", mobility: "tashu", nightview: "nightview",
  // 고르는 단추는 없고 카드와 상세의 이름표에만 씁니다.
  stay: "stay",
};

/**
 * 입력: 이미지 주소, CSS 클래스.
 * 출력: 장식용 img 요소.
 * 역할: 화면 읽기 프로그램이 그림 이름을 읽지 않게 한다.
 * 호출 예시: createImage("/assets/signs/walk.svg", "sign")
 */
function createImage(source, className) {
  const image = document.createElement("img");
  image.className = className;
  // 접힌 시트와 숨은 화면의 그림까지 한꺼번에 받지 않습니다. 주소보다 먼저 정해야 통합니다.
  image.loading = "lazy";
  image.src = source;
  image.alt = "";
  image.draggable = false;
  return image;
}

/**
 * 입력: 카테고리 키.
 * 출력: 테두리가 있는 카테고리 그림.
 * 역할: 같은 카테고리를 어디서나 같은 그림으로 보여 준다.
 * 호출 예시: button.prepend(createCategoryIcon("bread"))
 */
export function createCategoryIcon(category) {
  return createImage(`/assets/markers/icon-${CATEGORY_ART[category] || "default"}.svg`, "category-icon");
}

/**
 * 입력: 그림 이름(walk, bus, taxi, clock, xp, coin, stay, me, sun, cloud, rain, snow, indoor, outdoor, stamp, flag, map, note, camera, receipt, pin, course, send, pencil, heart, heart-empty, calendar, meal, snack, rest, hours-*, days-2, days-3, car, bike, cane, child, stroller, wheelchair, pregnant, knee, speaker, stop, video, review, copy).
 * 출력: 테두리 없는 안내 그림.
 * 역할: 가는 방법, 시간, 할 일을 읽기 전에 알아보게 한다.
 * 호출 예시: button.prepend(createSign("taxi"))
 */
export function createSign(name) {
  return createImage(`/assets/signs/${name}.svg`, "sign");
}

/**
 * 입력: 안내 그림 이름, 제목.
 * 출력: 그림이 앞에 붙은 구역 제목.
 * 역할: 긴 상세 화면을 훑을 때 글을 읽기 전에 어떤 칸인지 알아보게 한다.
 * 호출 예시: section.append(createSectionTitle("video", "짧은 영상"))
 */
export function createSectionTitle(sign, text) {
  const title = document.createElement("h3");
  title.className = "section-title section-title--sign";
  const label = document.createElement("span");
  label.textContent = text;
  title.append(createSign(sign), label);
  return title;
}

/**
 * 입력: 카테고리 키와 화면에 쓸 이름.
 * 출력: 그림과 색이 있는 카테고리 이름표.
 * 역할: 카드와 상세에서 장소 종류를 색으로 먼저 알린다.
 * 호출 예시: kind.append(createCategoryTag("bread", "빵"))
 */
export function createCategoryTag(category, label) {
  const tag = document.createElement("span");
  tag.className = "category-label";
  tag.dataset.category = category;
  const text = document.createElement("span");
  text.textContent = label;
  tag.append(createCategoryIcon(category), text);
  return tag;
}

/**
 * 입력: 카테고리 키와 화면에 쓸 이름.
 * 출력: 그림 아래에 이름이 있는 고르기 단추. 고른 상태는 aria-pressed 로 바꾼다.
 * 역할: 카테고리를 고르는 모든 화면이 같은 단추를 쓰게 한다.
 * 호출 예시: grid.append(createCategoryTile("bread", "빵"))
 */
export function createCategoryTile(category, label) {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "category-tile";
  tile.dataset.category = category;
  tile.setAttribute("aria-pressed", "false");
  const text = document.createElement("span");
  text.className = "category-tile__name";
  text.textContent = label;
  tile.append(createCategoryIcon(category), text);
  return tile;
}

/**
 * 입력: 없음.
 * 출력: 카테고리 줄에 함께 놓는 "저장한 곳" 단추.
 * 역할: 카테고리를 고르듯이 가고 싶은 곳만 골라 보게 한다.
 * 호출 예시: row.prepend(createSavedTile())
 */
export function createSavedTile() {
  const tile = createCategoryTile("saved", "저장한 곳");
  tile.querySelector(".category-icon").replaceWith(createImage("/assets/signs/heart.svg", "category-icon"));
  return tile;
}

/**
 * 입력: 안내 그림 이름, 글, 색 이름(move | time | reward | money | "").
 * 출력: 그림과 짧은 값이 붙은 표시.
 * 역할: 이동, 시간, 보상, 비용을 화면마다 같은 그림과 색으로 보여 준다.
 * 호출 예시: facts.append(createFact("clock", "약 30분", "time"))
 */
export function createFact(sign, text, tone = "") {
  const fact = document.createElement("span");
  fact.className = "fact";
  if (tone) {
    fact.dataset.tone = tone;
  }
  const value = document.createElement("span");
  value.textContent = text;
  fact.append(createSign(sign), value);
  return fact;
}

/**
 * 입력: 안내 그림 이름, 화면에 보일 짧은 값, 화면 읽기 프로그램이 읽을 문장, 색 이름.
 * 출력: 그림과 짧은 값만 보이는 표시.
 * 역할: "걸어서", "도착"처럼 그림으로 알 수 있는 말은 화면에서 빼고, 읽어 줄 때는 문장으로 알린다.
 * 호출 예시: facts.append(createShortFact("walk", "11분", "걸어서 약 11분", "move"))
 */
export function createShortFact(sign, shortText, fullText, tone = "") {
  const fact = createFact(sign, shortText, tone);
  fact.lastElementChild.setAttribute("aria-hidden", "true");
  const spoken = document.createElement("span");
  spoken.className = "px-sr-only";
  spoken.textContent = fullText;
  fact.append(spoken);
  return fact;
}
