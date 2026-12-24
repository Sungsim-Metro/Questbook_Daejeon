// 대전시 책자가 추천하거나 나라와 구청이 인증한 가게의 표시, 안내, 필터, 목록 순서를 만듭니다.
// 어느 가게가 받았는지는 서버가 공식 자료로 정합니다. 여기서는 받은 값만 보여 줍니다.
import { straightMeters } from "./travel-estimate.js";

/**
 * 추천·인증 목록입니다. 화면에 나오는 순서이기도 합니다.
 * key는 place.awards의 열쇠, group은 필터에서 함께 묶이는 이름, mark는 태그와 핀에 쓰는 한 글자입니다.
 */
export const AWARDS = [
  {
    key: "taste", group: "city", mark: "맛", tag: "대전시 추천 맛집",
    about: "대전시민이 추천하고 대전시가 맛집 책자에 실은 가게예요.",
    source: "대전광역시 「대전의 맛」 책자 {date} 기준이에요.",
  },
  {
    key: "breadwalk", group: "city", mark: "빵", tag: "대전시 추천 빵집",
    about: "대전시민이 추천하고 대전시가 빵집 지도에 실은 가게예요.",
    source: "대전광역시 「빵산책 in 대전」 지도 {date} 기준이에요.",
  },
  {
    key: "noodle", group: "city", mark: "면", tag: "대전시 추천 국숫집",
    about: "대전시가 면 요리 책자에 실은 가게예요.",
    source: "대전광역시 「누들이야기」 책자 {date} 기준이에요.",
  },
  {
    key: "century", group: "century", mark: "백", tag: "백년가게",
    about: "오래 사랑받아 온 가게를 중소벤처기업부가 골라 인증해요.",
    source: "소상공인시장진흥공단 백년가게 목록 {date} 기준이에요.",
  },
  {
    key: "model", group: "model", mark: "모", tag: "모범음식점",
    about: "위생과 서비스가 좋은 음식점을 구청이 지정해요. 지금은 동구 자료만 있어요.",
    source: "대전광역시 동구 모범업소 목록 {date} 기준이에요.",
  },
  {
    key: "goodprice", group: "goodprice", mark: "착", tag: "착한가격업소",
    about: "값이 싸고 위생이 좋은 가게를 행정안전부와 대전시가 지정해요.",
    source: "행정안전부 착한가격업소 목록 {date} 기준이에요.",
  },
];

// 필터에서 고르는 이름입니다.
const AWARD_GROUPS = [
  { key: "city", label: "대전시 추천" },
  { key: "century", label: "백년가게" },
  { key: "model", label: "모범음식점" },
  { key: "goodprice", label: "착한가격업소" },
];

// 어떤 음식으로 추천받았는지 알리는 해시태그입니다. 열쇠는 서버의 concept 값입니다.
const CONCEPT_TAGS = {
  bread: "#빵", kalguksu: "#칼국수·두부두루치기", noodle: "#면 요리", muk: "#도토리묵", gukbap: "#국밥",
  naengmyeon: "#냉면", jjamppong: "#짬뽕", maeuntang: "#민물매운탕", dolsot: "#돌솥밥", samgyetang: "#삼계탕",
  seolleongtang: "#설렁탕",
};

// 책자처럼 펴낸 달까지만 아는 자료도 있습니다.
const DATE_PATTERN = /^\d{4}-\d{2}(-\d{2})?$/;
// 관광공사 목록에 없어 직접 더한 가게의 식별자 앞부분입니다.
const ADDED_SHOP_PREFIX = "award-";
// 여행자가 걸어서 이어 갈 만한 명소까지의 직선거리(m)입니다.
const NEAR_SPOT_METERS = 700;
// 밥집에서 이어 갈 명소로 권할 분류입니다.
const SPOT_CATEGORIES = ["nature", "science", "heritage", "culture", "spa"];
// 목록 순서에서 여행자가 찾아갈 이유가 큰 가게를 앞당기는 거리(m)입니다.
const CHOSEN_BONUS_METERS = 800;
const NEAR_SPOT_BONUS_METERS = 500;
// 처음에 보여 줄 줄 수와 펼쳤을 때의 줄 수입니다. 더 먼 가게는 지도와 검색에서 찾습니다.
export const AWARD_ROWS = { closed: 3, open: 30 };

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 글자를 textContent로만 넣는다.
 * 호출 예시: element("p", "data-note", "안내")
 */
function element(tagName, className, text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 좌표가 있는 장소.
 * 출력: { latitude, longitude }.
 * 역할: 거리 계산이 쓰는 모양으로 바꾼다.
 * 호출 예시: straightMeters(toPoint(shop), toPoint(spot))
 */
function toPoint({ placeLatitude, placeLongitude }) {
  return { latitude: placeLatitude, longitude: placeLongitude };
}

/**
 * 입력: 서버가 준 장소 객체.
 * 출력: 아는 추천·인증만 남긴 { taste: { asOf, concept }, ... }.
 * 역할: 기준일을 모르는 값은 보여 주지 않는다.
 * 호출 예시: { ...item, awards: readAwards(place) }
 */
export function readAwards(place) {
  return Object.fromEntries(AWARDS
    .map(({ key }) => [key, place?.awards?.[key]])
    .filter(([, detail]) => DATE_PATTERN.test(String(detail?.asOf || ""))));
}

/**
 * 입력: 장소.
 * 출력: 받은 추천·인증 정보 목록.
 * 역할: 화면마다 같은 순서로 보여 준다.
 * 호출 예시: getAwards(place).length > 0
 */
export function getAwards(place) {
  return AWARDS.filter(({ key }) => place.awards?.[key]);
}

/**
 * 입력: 장소.
 * 출력: 관광공사 목록에 없어 직접 더한 가게인지 여부.
 * 역할: 퀘스트와 관광공사 소개가 없는 가게를 구분한다.
 * 호출 예시: isAddedShop(place) === true
 */
export function isAddedShop(place) {
  return String(place.placeContentId || "").startsWith(ADDED_SHOP_PREFIX);
}

/**
 * 입력: 장소 목록, 함께 고른 필터 값 목록. 비면 전체.
 * 출력: 고른 추천·인증을 하나라도 받은 장소.
 * 역할: 퀘스트 목록과 가게 목록이 같은 조건을 쓰게 한다.
 * 호출 예시: filterAwards(quests, ["century"])
 */
export function filterAwards(places, groups) {
  return groups.length === 0 ? places : places.filter((place) => getAwards(place).some(({ group }) => groups.includes(group)));
}

/**
 * 입력: 장소 목록, 지금 고른 필터 값.
 * 출력: 고를 수 있는 필터 [{ key, label }].
 * 역할: 해당하는 곳이 없는 선택지는 빼고, 고른 것은 끌 수 있도록 남긴다.
 * 호출 예시: getAwardFilters(state.mapPlaces, state.questsAward)
 */
export function getAwardFilters(places, selected) {
  return AWARD_GROUPS.filter(({ key }) => selected.includes(key) || filterAwards(places, [key]).length > 0);
}

/**
 * 입력: 대전 전체 장소.
 * 출력: 받은 목록과 같되, 추천·인증 가게에는 걸어갈 만한 가장 가까운 명소를 nearSpot으로 적은 목록.
 * 역할: 처음 온 여행자가 어느 명소와 함께 들르면 되는지 알게 한다.
 * 호출 예시: state.mapPlaces = withNearSpots(places)
 */
export function withNearSpots(places) {
  const spots = places.filter((place) => SPOT_CATEGORIES.includes(place.category) && getAwards(place).length === 0);
  return places.map((place) => {
    if (getAwards(place).length === 0) {
      return place;
    }
    let nearest = null;
    let nearestMeters = NEAR_SPOT_METERS;
    spots.forEach((spot) => {
      const meters = straightMeters(toPoint(place), toPoint(spot));
      if (meters <= nearestMeters) {
        nearest = spot;
        nearestMeters = meters;
      }
    });
    return nearest ? { ...place, nearSpot: nearest.placeName } : place;
  });
}

/**
 * 입력: 장소, 먹거리 분류를 골랐는지 여부.
 * 출력: 지도에 바로 그릴지 여부.
 * 역할: 명소에서 먼 동네 밥집 수백 곳이 지도를 덮지 않게 한다. 먹거리를 고르면 모두 보여 준다.
 * 호출 예시: places.filter((place) => isWorthPinning(place, false))
 */
export function isWorthPinning(place, isFoodPicked) {
  if (!isAddedShop(place) || isFoodPicked || place.nearSpot) {
    return true;
  }
  return getAwards(place).some(({ group }) => group === "city" || group === "century");
}

/**
 * 입력: 장소 목록, 기준 위치 { latitude, longitude }, 고른 필터 값.
 * 출력: 권할 순서로 놓은 추천·인증 가게.
 * 역할: 가까운 순서를 바탕으로, 대전시 추천과 백년가게, 명소 옆 가게를 조금 앞에 놓는다.
 * 호출 예시: rankAwardShops(state.mapPlaces, { latitude: 36.33, longitude: 127.43 }, [])
 */
export function rankAwardShops(places, origin, groups) {
  const rank = (place) => {
    const isChosen = getAwards(place).some(({ group }) => group === "city" || group === "century");
    return straightMeters(origin, toPoint(place))
      - (isChosen ? CHOSEN_BONUS_METERS : 0) - (place.nearSpot ? NEAR_SPOT_BONUS_METERS : 0);
  };
  return filterAwards(places.filter((place) => getAwards(place).length > 0), groups)
    .map((place) => ({ place, order: rank(place) }))
    .sort((left, right) => left.order - right.order)
    .map(({ place }) => place);
}

/**
 * 입력: 장소.
 * 출력: 어떤 음식으로 추천받았는지 알리는 해시태그 목록.
 * 역할: 책자 두 권에 같은 음식으로 실린 가게도 한 번만 적는다.
 * 호출 예시: getConceptTags(place)[0] === "#빵"
 */
export function getConceptTags(place) {
  const tags = getAwards(place).map(({ key }) => CONCEPT_TAGS[place.awards[key].concept]).filter(Boolean);
  // "#칼국수"가 있으면 "#면 요리"는 같은 말입니다.
  const isNoodleKnown = tags.some((tag) => tag === CONCEPT_TAGS.kalguksu || tag === CONCEPT_TAGS.naengmyeon);
  return [...new Set(tags)].filter((tag) => !(isNoodleKnown && tag === CONCEPT_TAGS.noodle));
}

/**
 * 입력: 추천·인증 정보.
 * 출력: 한 글자 표식.
 * 역할: 태그와 핀이 같은 모양을 쓰게 한다. 글자는 태그에도 있으므로 읽어 주지 않는다.
 * 호출 예시: const mark = createMark(AWARDS[0])
 */
function createMark({ group, mark }) {
  const node = element("span", `award-mark award-mark--${group}`, mark);
  node.setAttribute("aria-hidden", "true");
  return node;
}

/**
 * 입력: 추천·인증 정보.
 * 출력: 표식과 이름이 든 태그.
 * 역할: 색만으로 구분하지 않도록 글자를 함께 쓴다.
 * 호출 예시: const tag = createAwardTag(AWARDS[0])
 */
function createAwardTag(award) {
  const tag = element("span", "px-tag award-tag");
  tag.append(createMark(award), element("span", "", award.tag));
  return tag;
}

/**
 * 입력: 장소.
 * 출력: 카드에 붙일 태그와 해시태그 묶음. 받은 것이 없으면 null.
 * 역할: 누가 어떤 음식으로 추천한 가게인지 목록에서 바로 알아보게 한다.
 * 호출 예시: const tags = createAwardTags(place)
 */
export function createAwardTags(place) {
  const awards = getAwards(place);
  if (!awards.length) {
    return null;
  }
  const tags = element("span", "award-tags");
  tags.append(
    ...awards.map(createAwardTag),
    ...getConceptTags(place).map((text) => element("span", "award-concept", text)),
  );
  return tags;
}

/**
 * 입력: 장소와 숫자·날짜를 끼운 문장을 화면 언어로 바꾸는 함수.
 * 출력: 상세 시트의 안내 상자. 받은 것이 없으면 null.
 * 역할: 누가 왜 골랐는지와 자료 기준일을 함께 알린다. 착한가격업소는 대표 메뉴 값도 적는다.
 * 호출 예시: const panel = createAwardPanel(place, message)
 */
export function createAwardPanel(place, t) {
  const awards = getAwards(place);
  if (!awards.length) {
    return null;
  }
  const panel = element("section", "px-panel award-panel");
  panel.append(element("h3", "section-title", "이 가게를 추천하는 이유"));
  const concepts = getConceptTags(place);
  if (concepts.length) {
    const row = element("p", "award-tags");
    row.append(...concepts.map((text) => element("span", "award-concept award-concept--chip", text)));
    panel.append(row);
  }
  const list = element("ul", "award-panel__list");
  for (const award of awards) {
    const { asOf, menu, price } = place.awards[award.key];
    const row = element("li", `award-reason award-reason--${award.group}`);
    const mark = createMark(award);
    mark.classList.add("award-mark--large");
    const body = element("div", "award-reason__body");
    body.append(element("strong", "award-reason__name", award.tag), element("p", "award-reason__about", award.about));
    if (menu && Number(price) > 0) {
      body.append(element("p", "award-price", t("{menu} {price}원", { menu, price: Number(price).toLocaleString("ko-KR") })));
    }
    body.append(element("p", "award-reason__source", t(award.source, { date: asOf })));
    row.append(mark, body);
    list.append(row);
  }
  panel.append(list);
  panel.append(element("p", "data-note", "그 뒤로 문을 닫았거나 값이 바뀌었을 수 있으니 가기 전에 확인해 주세요."));
  return panel;
}

/**
 * 입력: 지도 마커 아이콘과 장소.
 * 출력: 받은 것이 있으면 표식 하나를 더한 아이콘, 아니면 받은 아이콘.
 * 역할: 핀이 복잡해지지 않게 가장 앞선 표식만 오른쪽 아래에 얹는다.
 * 호출 예시: icon: withAwardPin(buildNaverPlaceMarkerIcon(place, null, look), place)
 */
export function withAwardPin(icon, place) {
  const pin = createAwardPin(place);
  return pin ? { ...icon, content: icon.content.replace("</button>", `${pin.outerHTML}</button>`) } : icon;
}

/**
 * 입력: 장소.
 * 출력: 핀에 얹을 표식. 받은 것이 없으면 null.
 * 역할: 간단 지도와 네이버 지도가 같은 표식을 쓰게 한다.
 * 호출 예시: const pin = createAwardPin(place)
 */
export function createAwardPin(place) {
  const [award] = getAwards(place);
  if (!award) {
    return null;
  }
  const pin = element("span", "award-pin");
  pin.setAttribute("aria-hidden", "true");
  pin.append(createMark(award));
  return pin;
}

/**
 * 입력: {
 *   shops: 순서대로 놓은 가게, filters: [{ key, label }], selected: 고른 필터, isOpen: 더 펼쳤는지,
 *   onToggle(key), onOpen(): 더 보기, createRow(place): 가게 한 줄, t: 문장 틀 번역 함수,
 * }.
 * 출력: 제목, 인증별 칩, 가게 줄, 더 보기 단추를 담은 칸.
 * 역할: 필터 시트를 열지 않아도 인증별로 바로 골라 보게 한다.
 * 호출 예시: list.append(createAwardSection({ shops, filters, selected, ... }))
 */
export function createAwardSection({ shops, filters, selected, isOpen, onToggle, onOpen, createRow, t }) {
  const section = element("section", "award-section");
  const chips = element("div", "chip-row chip-row--scroll");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "추천·인증");
  chips.append(...[{ key: "all", label: "전체" }, ...filters].map(({ key, label }) => {
    const chip = element("button", "chip-button");
    const award = AWARDS.find(({ group }) => group === key);
    // 대전시 추천은 책자마다 글자가 달라 묶음 이름만 적습니다.
    chip.append(...(award && key !== "city" ? [createMark(award)] : []), element("span", "", label));
    chip.type = "button";
    chip.dataset.awardFilter = key;
    const isActive = key === "all" ? selected.length === 0 : selected.includes(key);
    chip.classList.toggle("is-active", isActive);
    chip.setAttribute("aria-pressed", String(isActive));
    chip.addEventListener("click", () => onToggle(key));
    return chip;
  }));
  section.append(element("h3", "quest-cards__title", "대전시와 나라가 고른 가게"), chips);
  // 고른 칩이 줄 밖에 있으면 화면에 붙은 뒤 보이는 자리로 넘깁니다.
  requestAnimationFrame(() => {
    const active = chips.querySelector(".is-active");
    if (active) {
      chips.scrollLeft = active.offsetLeft - chips.offsetLeft - (chips.clientWidth - active.offsetWidth) / 2;
    }
  });

  const shown = isOpen ? AWARD_ROWS.open : AWARD_ROWS.closed;
  section.append(...shops.slice(0, shown).map(createRow));
  if (shops.length === 0) {
    section.append(element("p", "data-note", "고른 조건에 맞는 가게가 없어요."));
  }
  if (!isOpen && shops.length > shown) {
    const more = element("button", "px-button px-button--ghost award-section__more", t("{count}곳 더 보기", {
      count: Math.min(shops.length, AWARD_ROWS.open) - shown,
    }));
    more.type = "button";
    more.addEventListener("click", onOpen);
    section.append(more);
  }
  return section;
}
