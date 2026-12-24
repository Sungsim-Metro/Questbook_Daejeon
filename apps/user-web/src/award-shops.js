// 대전관광공사와 대전시 책자가 추천하거나 나라와 구청이 인증한 관광지와 가게의 표시, 안내, 필터, 목록 순서를 만듭니다.
// 어느 곳이 받았는지는 서버가 공식 자료로 정합니다. 여기서는 받은 값만 보여 줍니다.
import { formatAsOf } from "./readable-text.js";
import { isShopGone } from "./shop-info.js";
import { straightMeters } from "./travel-estimate.js";

/**
 * 추천·인증 목록입니다. 화면에 나오는 순서이기도 합니다.
 * key는 place.awards의 열쇠, group은 필터에서 함께 묶이는 이름, mark는 태그와 핀에 쓰는 한 글자입니다.
 * isSight는 먹으러 가는 가게가 아니라 구경하러 가는 관광지에 붙는 추천입니다.
 */
export const AWARDS = [
  {
    key: "nightdj", group: "djto", mark: "밤", tag: "대전관광공사 추천", isSight: true,
    about: "대전관광공사가 밤에 가기 좋은 야간명소로 고른 곳이에요.",
    source: "대전관광공사 누리집 「밤이 멋진 대전」을 {date}에 확인했어요.",
  },
  {
    key: "guidebook", group: "city", mark: "관", tag: "대전시 추천 관광지", isSight: true,
    about: "대전시가 공식 관광안내책자에 실은 곳이에요.",
    source: "대전광역시 「대전관광안내책자」 {date} 기준이에요.",
  },
  {
    key: "anytime", group: "city", mark: "여", tag: "대전시 추천 여행지", isSight: true,
    about: "대전시가 주제별 여행 책자에서 소개한 곳이에요.",
    source: "대전광역시 「언제든 대전」 책자 {date} 기준이에요.",
  },
  {
    key: "wondomap", group: "city", mark: "원", tag: "대전시 추천 원도심", isSight: true,
    about: "원도심에서 활동하는 사람들이 고르고 대전시가 지도에 실은 볼거리예요.",
    source: "대전광역시 「대전원도맵」 지도 {date} 기준이에요.",
  },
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
  { key: "djto", label: "대전관광공사 추천" },
  { key: "city", label: "대전시 추천" },
  { key: "century", label: "백년가게" },
  { key: "model", label: "모범음식점" },
  { key: "goodprice", label: "착한가격업소" },
];

// 어떤 주제나 음식으로 추천받았는지 알리는 해시태그입니다. 열쇠는 서버의 concept, concepts 값입니다.
const CONCEPT_TAGS = {
  night: "#야경", must: "#꼭 가볼 곳", science: "#과학", culture: "#문화·역사", nature: "#자연·생태", downtown: "#원도심",
  bread: "#빵", kalguksu: "#칼국수·두부두루치기", noodle: "#면 요리", muk: "#도토리묵", gukbap: "#국밥",
  naengmyeon: "#냉면", jjamppong: "#짬뽕", maeuntang: "#민물매운탕", dolsot: "#돌솥밥", samgyetang: "#삼계탕",
  seolleongtang: "#설렁탕",
};

// 책자처럼 펴낸 달까지만 아는 자료도 있습니다.
const DATE_PATTERN = /^\d{4}-\d{2}(-\d{2})?$/;
// 관광공사 목록에 없어 직접 더한 곳의 식별자 앞부분입니다.
const ADDED_SHOP_PREFIX = "award-";
// 여행자가 걸어서 이어 갈 만한 명소까지의 직선거리(m)입니다.
const NEAR_SPOT_METERS = 700;
// 밥집에서 이어 갈 명소로 권할 분류입니다.
const SPOT_CATEGORIES = ["nature", "science", "heritage", "culture", "spa"];
// 여행자가 일부러 찾아갈 만한 추천·인증 묶음입니다.
const CHOSEN_GROUPS = ["djto", "city", "century"];
// 목록 순서에서 여행자가 찾아갈 이유가 큰 가게를 앞당기는 거리(m)입니다.
const CHOSEN_BONUS_METERS = 800;
const NEAR_SPOT_BONUS_METERS = 500;
// 처음에 보여 줄 줄 수와 펼쳤을 때의 줄 수입니다. 더 먼 곳은 지도와 검색에서 찾습니다.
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
 * 출력: 관광 책자나 대전관광공사가 추천한 관광지인지 여부.
 * 역할: 관광지와 가게를 나눠 보여 주고 안내 문장을 다르게 쓴다.
 * 호출 예시: places.filter(isAwardSight)
 */
export function isAwardSight(place) {
  return getAwards(place).some(({ isSight }) => isSight);
}

/**
 * 입력: 장소.
 * 출력: 맛집으로 추천받거나 인증받은 가게인지 여부.
 * 역할: 가게에만 함께 들를 명소를 붙인다.
 * 호출 예시: isAwardShop(place) === true
 */
function isAwardShop(place) {
  return getAwards(place).some(({ isSight }) => !isSight);
}

/**
 * 입력: 장소.
 * 출력: 관광공사 목록에 없어 직접 더한 곳인지 여부.
 * 역할: 퀘스트와 관광공사 소개가 없는 곳을 구분한다.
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
  const spots = places.filter((place) => SPOT_CATEGORIES.includes(place.category) && !isAwardShop(place));
  return places.map((place) => {
    if (!isAwardShop(place)) {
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
 * 역할: 문을 닫았거나 옮긴 곳을 빼고, 명소에서 먼 동네 밥집 수백 곳이 지도를 덮지 않게 한다. 먹거리를 고르면 모두 보여 준다.
 * 호출 예시: places.filter((place) => isWorthPinning(place, false))
 */
export function isWorthPinning(place, isFoodPicked) {
  if (isShopGone(place)) {
    return false;
  }
  if (!isAddedShop(place) || isFoodPicked || place.nearSpot) {
    return true;
  }
  return getAwards(place).some(({ group }) => CHOSEN_GROUPS.includes(group));
}

/**
 * 입력: 장소 목록, 기준 위치 { latitude, longitude }, 고른 필터 값.
 * 출력: 권할 순서로 놓은 추천·인증 장소.
 * 역할: 가까운 순서를 바탕으로, 대전관광공사와 대전시 추천, 백년가게, 명소 옆 가게를 조금 앞에 놓는다. 문을 닫았거나 옮긴 곳은 뺀다.
 * 호출 예시: rankAwardPlaces(state.mapPlaces, { latitude: 36.33, longitude: 127.43 }, [])
 */
export function rankAwardPlaces(places, origin, groups) {
  const rank = (place) => {
    const isChosen = getAwards(place).some(({ group }) => CHOSEN_GROUPS.includes(group));
    return straightMeters(origin, toPoint(place))
      - (isChosen ? CHOSEN_BONUS_METERS : 0) - (place.nearSpot ? NEAR_SPOT_BONUS_METERS : 0);
  };
  return filterAwards(places.filter((place) => getAwards(place).length > 0 && !isShopGone(place)), groups)
    .map((place) => ({ place, order: rank(place) }))
    .sort((left, right) => left.order - right.order)
    .map(({ place }) => place);
}

/**
 * 입력: 장소, 볼 추천·인증 목록. 비우면 받은 것 전부.
 * 출력: 어떤 주제나 음식으로 추천받았는지 알리는 해시태그 목록.
 * 역할: 책자 두 권에 같은 주제로 실린 곳도 한 번만 적는다. 한 책자가 여러 주제로 소개한 곳은 모두 적는다.
 * 호출 예시: getConceptTags(place)[0] === "#빵"
 */
export function getConceptTags(place, awards = getAwards(place)) {
  const tags = awards.flatMap(({ key }) => {
    const { concept, concepts } = place.awards[key];
    return Array.isArray(concepts) ? concepts : [concept];
  }).map((concept) => CONCEPT_TAGS[concept]).filter(Boolean);
  // "#칼국수"가 있으면 "#면 요리"는 같은 말입니다.
  const isNoodleKnown = tags.some((tag) => tag === CONCEPT_TAGS.kalguksu || tag === CONCEPT_TAGS.naengmyeon);
  return [...new Set(tags)].filter((tag) => !(isNoodleKnown && tag === CONCEPT_TAGS.noodle));
}

// 카드에 적을 해시태그 수입니다. 전부는 상세에 있습니다.
const CARD_CONCEPT_COUNT = 1;
// 외국어 화면에서 쓰는 표식입니다. 별은 공식 추천, 100은 백년가게, 체크는 모범음식점, 원화는 착한가격업소입니다.
const MARKS_ABROAD = { djto: "★", city: "★", century: "100", model: "✓", goodprice: "₩" };

/**
 * 입력: 추천·인증 정보.
 * 출력: 한 글자 표식.
 * 역할: 태그와 핀이 같은 모양을 쓰게 한다. 글자는 태그에도 있으므로 읽어 주지 않는다.
 * 호출 예시: const mark = createMark(AWARDS[0])
 */
function createMark({ group, mark }) {
  // 국문을 읽지 못하는 사람에게는 한 글자 대신 뜻이 통하는 기호를 씁니다.
  const isKorean = (document.documentElement?.lang || "ko") === "ko";
  const node = element("span", `award-mark award-mark--${group}`, isKorean ? mark : MARKS_ABROAD[group]);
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
 * 입력: 추천·인증 정보.
 * 출력: 이름은 읽어 주기만 하고 표식만 보이는 태그.
 * 역할: 여러 곳에서 추천한 가게도 목록에서 한 줄을 지키게 한다. 이름은 상세에 모두 적힌다.
 * 호출 예시: tags.append(createAwardMark(AWARDS[1]))
 */
function createAwardMark(award) {
  const node = element("span", "award-tag--mark");
  node.title = award.tag;
  node.append(createMark(award), element("span", "px-sr-only", award.tag));
  return node;
}

/**
 * 입력: 장소.
 * 출력: 카드에 붙일 태그와 해시태그 묶음. 받은 것이 없으면 null.
 * 역할: 누가 무엇으로 추천한 곳인지 목록에서 바로 알아보게 한다. 첫 추천만 이름을 적고 나머지는 표식으로, 해시태그는 하나만 보인다.
 * 호출 예시: const tags = createAwardTags(place)
 */
export function createAwardTags(place) {
  const awards = getAwards(place);
  if (!awards.length) {
    return null;
  }
  const tags = element("span", "award-tags");
  // 대전시 책자 여러 권에 실린 관광지는 하나로 줄입니다.
  const [first, ...others] = awards.filter((award, index) => !award.isSight
    || awards.findIndex(({ isSight, group }) => isSight && group === award.group) === index);
  tags.append(
    createAwardTag(first),
    ...others.map(createAwardMark),
    ...getConceptTags(place).slice(0, CARD_CONCEPT_COUNT).map((text) => element("span", "award-concept", text)),
  );
  return tags;
}

/**
 * 입력: 장소, 숫자·날짜를 끼운 문장을 화면 언어로 바꾸는 함수, 해시태그를 눌렀을 때 할 일.
 * 출력: 상세 시트의 안내 상자. 받은 것이 없으면 null.
 * 역할: 누가 왜 골랐는지와 자료 기준일을 함께 알린다. 영업시간과 메뉴는 shop-info.js가 따로 보여 준다.
 * 호출 예시: const panel = createAwardPanel(place, message)
 */
export function createAwardPanel(place, t, onConcept) {
  const createChip = (text) => {
    const chip = element("button", "award-concept award-concept--chip", text);
    chip.type = "button";
    chip.addEventListener("click", () => onConcept(text));
    return chip;
  };
  const awards = getAwards(place);
  if (!awards.length) {
    return null;
  }
  const isSight = isAwardSight(place);
  const panel = element("section", "px-panel award-panel");
  panel.append(element("h3", "section-title", isSight ? "이곳을 추천하는 이유" : "이 가게를 추천하는 이유"));
  // 관광지는 책자마다 주제가 달라 추천한 곳 옆에 따로 적습니다.
  const concepts = isSight ? [] : getConceptTags(place);
  if (concepts.length) {
    const row = element("p", "award-tags");
    row.append(...concepts.map(createChip));
    panel.append(row);
  }
  const list = element("ul", "award-panel__list");
  for (const award of awards) {
    const { asOf } = place.awards[award.key];
    const row = element("li", `award-reason award-reason--${award.group}`);
    const mark = createMark(award);
    mark.classList.add("award-mark--large");
    const body = element("div", "award-reason__body");
    body.append(element("strong", "award-reason__name", award.tag));
    if (isSight) {
      const topics = element("p", "award-tags");
      topics.append(...getConceptTags(place, [award]).map(createChip));
      body.append(topics);
    }
    body.append(element("p", "award-reason__about", award.about));
    body.append(element("p", "award-reason__source", t(award.source, { date: formatAsOf(asOf) })));
    row.append(mark, body);
    list.append(row);
  }
  panel.append(list);
  panel.append(element("p", "data-note", isSight
    ? "여는 시간과 쉬는 날이 바뀌었을 수 있으니 가기 전에 확인해 주세요."
    : "그 뒤로 문을 닫았거나 값이 바뀌었을 수 있으니 가기 전에 확인해 주세요."));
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
  return pin ? { ...icon, content: icon.content.replace("</button>", () => `${pin.outerHTML}</button>`) } : icon;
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
 * 입력: 관광지와 가게 목록, 한 줄을 만드는 함수, 더 보기를 눌렀을 때 할 일(목록 이름).
 * 출력: 옆으로 넘기는 한 줄.
 * 역할: 아무것도 고르지 않았을 때는 관광지와 가게를 번갈아 놓은 한 줄로 줄여, 아래의 퀘스트가 밀려나지 않게 한다.
 * 호출 예시: section.append(createAwardStrip(lists, createRow, onOpen))
 */
function createAwardStrip(lists, createRow, onOpen) {
  const strip = element("div", "award-strip");
  for (let index = 0; index < AWARD_ROWS.closed; index += 1) {
    strip.append(...lists.flatMap(({ places }) => places.slice(index, index + 1)).map(createRow));
  }
  if (lists.some(({ places }) => places.length > AWARD_ROWS.closed)) {
    const more = element("button", "px-button px-button--ghost award-strip__more", "모두 보기");
    more.type = "button";
    more.addEventListener("click", () => lists.forEach(({ key }) => onOpen(key)));
    strip.append(more);
  }
  return strip;
}

/**
 * 입력: {
 *   lists: [{ key, title, places: 순서대로 놓은 곳, isOpen: 더 펼쳤는지 }], filters: [{ key, label }], selected: 고른 필터,
 *   onToggle(key), onOpen(listKey): 더 보기, createRow(place): 한 줄, t: 문장 틀 번역 함수,
 * }.
 * 출력: 제목, 추천·인증별 칩, 관광지와 가게 줄, 더 보기 단추를 담은 칸.
 * 역할: 필터 시트를 열지 않아도 추천·인증별로 바로 골라 보게 한다.
 * 호출 예시: list.append(createAwardSection({ lists, filters, selected, ... }))
 */
export function createAwardSection({ lists, filters, selected, onToggle, onOpen, createRow, t }) {
  const section = element("section", "award-section");
  const chips = element("div", "chip-row chip-row--scroll");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "공식 추천");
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
  section.append(element("h3", "quest-cards__title", "공식 추천과 인증을 받은 곳"), chips);
  // 고른 칩이 줄 밖에 있으면 화면에 붙은 뒤 보이는 자리로 넘깁니다.
  requestAnimationFrame(() => {
    const active = chips.querySelector(".is-active");
    if (active) {
      chips.scrollLeft = active.offsetLeft - chips.offsetLeft - (chips.clientWidth - active.offsetWidth) / 2;
    }
  });

  const filled = lists.filter(({ places }) => places.length > 0);
  if (filled.length === 0) {
    section.append(element("p", "data-note", "고른 조건에 맞는 곳이 없어요."));
  }
  if (selected.length === 0 && filled.every(({ isOpen }) => !isOpen)) {
    section.append(createAwardStrip(filled, createRow, onOpen));
    return section;
  }
  filled.forEach(({ key, title, places, isOpen }) => {
    const shown = isOpen ? AWARD_ROWS.open : AWARD_ROWS.closed;
    section.append(element("h4", "award-section__title", title), ...places.slice(0, shown).map(createRow));
    if (!isOpen && places.length > shown) {
      const more = element("button", "px-button px-button--ghost award-section__more", t("{count}곳 더 보기", {
        count: Math.min(places.length, AWARD_ROWS.open) - shown,
      }));
      more.type = "button";
      more.addEventListener("click", () => onOpen(key));
      section.append(more);
    }
  });
  return section;
}
