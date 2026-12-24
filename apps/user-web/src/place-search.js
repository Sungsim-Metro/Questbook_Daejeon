// @ts-check
// 대전 전체 장소를 이름으로 찾습니다. 주소와 동네 가게 검색은 서버가 맡고, 여기는 이미 받아 둔 장소만 봅니다.

// 한 번에 보여 줄 장소 수입니다. 지점이 많은 가게도 모두 보이도록 넉넉하게 둡니다.
const RESULT_LIMIT = 20;
// 비슷한 이름으로 권할 장소 수입니다.
const SUGGESTION_LIMIT = 4;
// 자모 가운데 이만큼까지 달라도 잘못 적은 이름으로 봅니다. "성신당"과 "성심당"은 9개 가운데 1개가 다릅니다.
const MAX_TYPO_RATIO = 0.3;
// 어느 장소에나 붙는 말이라, 이 낱말만 맞아서는 권하지 않습니다.
const COMMON_WORDS = new Set(["대전", "대전시", "daejeon"]);
// 이름이 비슷할 때 뒤로 미룰 장소 종류입니다. 백화점 매장이나 식당 지점보다 볼거리가 앞섭니다.
const LATER_KINDS = new Set(["food", "cafe", "stay", "market"]);

// 한글 한 글자를 나누는 표입니다. 겹받침과 겹모음은 자판에서 누르는 순서대로 한 번 더 나눕니다.
const INITIALS = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
const VOWELS = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅗㅏ", "ㅗㅐ", "ㅗㅣ", "ㅛ", "ㅜ", "ㅜㅓ", "ㅜㅔ", "ㅜㅣ", "ㅠ", "ㅡ", "ㅡㅣ", "ㅣ"];
const FINALS = ["", "ㄱ", "ㄲ", "ㄱㅅ", "ㄴ", "ㄴㅈ", "ㄴㅎ", "ㄷ", "ㄹ", "ㄹㄱ", "ㄹㅁ", "ㄹㅂ", "ㄹㅅ", "ㄹㅌ", "ㄹㅍ", "ㄹㅎ", "ㅁ", "ㅂ", "ㅂㅅ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
// 한/영 전환을 잊고 적은 글자를 되돌리는 두벌식 자판입니다.
const KEYBOARD = Object.fromEntries([..."qwertyuiopasdfghjklzxcvbnm"].map((key, index) => [key, [..."ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔㅁㄴㅇㄹㅎㅗㅓㅏㅣㅋㅌㅊㅍㅠㅜㅡ"][index]]));

/**
 * 입력: 장소 이름이나 검색어.
 * 출력: 띄어쓰기, 기호, 대소문자를 뺀 비교용 글자.
 * 역할: "계족산황톳길"로 적어도 "계족산 황톳길"을 찾게 한다.
 * 호출 예시: toSearchKey("계족산 황톳길") === "계족산황톳길"
 */
export function toSearchKey(text) {
  return String(text || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * 입력: 비교용 글자.
 * 출력: 한글을 자모로 푼 글자. 한글이 아닌 글자는 그대로 둔다.
 * 역할: 받침이나 모음 하나만 틀린 이름을 가깝다고 보게 한다.
 * 호출 예시: toJamo("성심") === "ㅅㅓㅇㅅㅣㅁ"
 */
function toJamo(key) {
  return [...key].map((letter) => {
    const code = letter.charCodeAt(0) - 0xac00;
    return code < 0 || code >= 11172
      ? letter
      : INITIALS[Math.floor(code / 588)] + VOWELS[Math.floor((code % 588) / 28)] + FINALS[code % 28];
  }).join("");
}

/**
 * 입력: 장소 하나, 비교용 검색어, 낱말별 검색어.
 * 출력: 낮을수록 잘 맞는 순위. 맞지 않으면 -1.
 * 역할: 이름이 같은 곳, 검색어로 시작하는 곳, 검색어가 들어간 곳 순서로 놓는다.
 * 호출 예시: rankPlace(place, "성심당", ["성심당"])
 */
function rankPlace(place, key, words) {
  const names = getNameKeys(place);
  if (names.includes(key)) {
    return 0;
  }
  if (names.some((name) => name.startsWith(key))) {
    return 1;
  }
  if (names.some((name) => name.includes(key))) {
    return 2;
  }
  return names.some((name) => words.every((word) => name.includes(word))) ? 3 : -1;
}

/**
 * 입력: 장소.
 * 출력: 지금 화면 언어 이름과 국문 이름의 비교용 글자.
 * 역할: 어느 언어로 적어도 같은 곳을 찾게 한다.
 * 호출 예시: getNameKeys(place).includes("성심당")
 */
function getNameKeys(place) {
  return [...new Set([place.placeName, place.placeNameKo].map(toSearchKey).filter(Boolean))];
}

/**
 * 입력: 장소 목록과 검색어.
 * 출력: 잘 맞는 순서의 장소. 최대 20곳.
 * 역할: 지금 화면 언어 이름과 국문 이름을 모두 보고 찾는다.
 * 호출 예시: searchPlaces(state.mapPlaces, "성심당")
 */
export function searchPlaces(places, query) {
  const key = toSearchKey(query);
  if (!key) {
    return [];
  }
  const words = toWords(query);
  return places
    .map((place) => ({ place, rank: rankPlace(place, key, words) }))
    .filter(({ rank }) => rank >= 0)
    .sort((left, right) => left.rank - right.rank
      || Number(LATER_KINDS.has(left.place.placeKind)) - Number(LATER_KINDS.has(right.place.placeKind))
      || left.place.placeName.length - right.place.placeName.length)
    .slice(0, RESULT_LIMIT)
    .map(({ place }) => place);
}

/**
 * 입력: 검색어.
 * 출력: 띄어쓰기로 나눈 낱말의 비교용 글자.
 * 역할: 낱말 순서가 달라도 찾게 한다.
 * 호출 예시: toWords("황톳길 계족산").length === 2
 */
function toWords(query) {
  return String(query).split(/\s+/).map(toSearchKey).filter(Boolean);
}

/**
 * 입력: 적은 자모와 장소 이름의 자모.
 * 출력: 이름의 어느 한 부분과 맞추는 데 고쳐야 하는 자모 수.
 * 역할: 긴 이름의 일부만 적었어도 나머지를 틀린 글자로 세지 않는다.
 * 호출 예시: countTypos(toJamo("성신당"), toJamo("성심당 본점")) === 1
 */
function countTypos(typed, name) {
  // 이름의 어디에서 시작해도 되므로 첫 줄은 모두 0입니다.
  let previous = new Array(name.length + 1).fill(0);
  for (let row = 1; row <= typed.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= name.length; column += 1) {
      current[column] = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + Number(typed[row - 1] !== name[column - 1]),
      );
    }
    previous = current;
  }
  return Math.min(...previous);
}

/**
 * 입력: 장소 목록과, 맞는 이름이 없던 검색어.
 * 출력: 찾으려던 것으로 짐작되는 장소. 최대 4곳이고 짐작할 수 없으면 빈 목록이다.
 * 역할: 받침이나 모음을 잘못 적은 이름, 한/영 전환을 잊은 이름, 낱말 하나만 맞는 이름을 이어 준다.
 * 호출 예시: suggestPlaces(state.mapPlaces, "성신당")[0].placeName === "성심당"
 */
export function suggestPlaces(places, query) {
  const key = toSearchKey(query);
  if (key.length < 2) {
    return [];
  }
  const typed = [toJamo(key)];
  if (/^[a-z]+$/.test(key)) {
    typed.push([...key].map((letter) => KEYBOARD[letter]).join(""));
  }
  const words = toWords(query).filter((word) => word.length >= 2 && !COMMON_WORDS.has(word));
  return places
    .map((place) => {
      const names = getNameKeys(place);
      const typoRatio = Math.min(...names.flatMap((name) => {
        const nameJamo = toJamo(name);
        return typed.map((letters) => countTypos(letters, nameJamo) / letters.length);
      }));
      // "성심당 시청점"처럼 한 낱말만 맞으면, 맞은 글자가 많을수록 가깝게 봅니다. 잘못 적은 이름보다는 뒤에 둡니다.
      const matched = Math.max(0, ...names.map((name) =>
        words.filter((word) => name.includes(word)).join("").length));
      const score = typoRatio <= MAX_TYPO_RATIO ? typoRatio : matched > 0 ? 1 - matched / key.length / 2 : Infinity;
      return { place, score };
    })
    .filter(({ score }) => Number.isFinite(score))
    .sort((left, right) => left.score - right.score || left.place.placeName.length - right.place.placeName.length)
    .slice(0, SUGGESTION_LIMIT)
    .map(({ place }) => place);
}

// 네이버 지역 검색의 분류를 앱의 분류로 옮기는 표입니다. 위에서부터 처음 맞는 줄을 씁니다.
const SHOP_KINDS = [
  { pattern: /베이커리|제과/, category: "bread", placeKind: "bread" },
  { pattern: /카페|디저트/, category: "noodle", placeKind: "cafe" },
  { pattern: /음식|한식|중식|일식|양식|분식|아시아|뷔페|술집|치킨|먹자/, category: "noodle", placeKind: "food" },
  { pattern: /숙박|호텔/, category: "stay", placeKind: "stay" },
  { pattern: /쇼핑|유통|시장/, category: "market", placeKind: "market" },
];

/**
 * 입력: 네이버 지역 검색의 분류. "음식점>카페,디저트>베이커리"처럼 온다.
 * 출력: { category, placeKind }. 지하철역처럼 앱에 없는 분류는 "all"과 빈 문자열.
 * 역할: 네이버에서 찾은 가게도 알맞은 그림으로 보이게 한다.
 * 호출 예시: readShopKind("한식>국밥").placeKind === "food"
 */
export function readShopKind(text) {
  const { category, placeKind } = SHOP_KINDS.find(({ pattern }) => pattern.test(String(text || ""))) || { category: "all", placeKind: "" };
  return { category, placeKind };
}

// 글자를 멈춘 뒤 서버에서 찾기까지 기다리는 시간(ms)입니다.
const SEARCH_DELAY = 350;
// 이보다 짧은 말은 결과가 너무 많아 서버에서 찾지 않습니다.
const MIN_REMOTE_LENGTH = 2;

/**
 * 입력: 눌렀을 때 할 일.
 * 출력: "다시 찾기" 단추.
 * 역할: 서버에서 더 찾지 못했을 때 검색어를 고쳐 적지 않고 다시 찾게 한다.
 * 호출 예시: results.append(createSearchRetry(() => remote.retry(query)))
 */
export function createSearchRetry(onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "px-button px-button--ghost";
  button.textContent = "다시 찾기";
  button.addEventListener("click", onClick);
  return button;
}

/**
 * 입력: 검색어로 찾는 함수(Promise), 결과가 바뀌었을 때 할 일.
 * 출력: { result, type(query), searchNow(query), retry(query) }. result는 { status, found }이고
 *       status는 "idle" | "loading" | "ready" | "failed"이다.
 * 역할: 적는 동안 서버를 자주 부르지 않고, 늦게 온 옛 결과가 지금 검색어와 섞이지 않게 한다.
 * 호출 예시: const remote = createRemoteSearch(findMore, render); input.oninput = () => remote.type(input.value)
 */
export function createRemoteSearch(find, onChange) {
  let version = 0;
  let timer = 0;
  const remote = { result: { status: "idle", found: null } };
  const isLongEnough = (query) => toSearchKey(query).length >= MIN_REMOTE_LENGTH;

  remote.searchNow = async (query) => {
    clearTimeout(timer);
    if (!isLongEnough(query)) {
      return;
    }
    const current = ++version;
    let result;
    try {
      result = { status: "ready", found: await find(query) };
    } catch {
      result = { status: "failed", found: null };
    }
    if (current === version) {
      remote.result = result;
      onChange();
    }
  };
  // 기다림 없이 다시 찾습니다. 누른 것을 알 수 있게 "찾는 중"부터 보여 줍니다.
  remote.retry = (query) => {
    remote.result = { status: isLongEnough(query) ? "loading" : "idle", found: null };
    onChange();
    return remote.searchNow(query);
  };
  remote.type = (query) => {
    version += 1;
    clearTimeout(timer);
    remote.result = { status: isLongEnough(query) ? "loading" : "idle", found: null };
    if (isLongEnough(query)) {
      timer = setTimeout(() => remote.searchNow(query), SEARCH_DELAY);
    }
  };
  return remote;
}
