// 화면 언어 선택과 문구 번역을 담당합니다. 국문 원문이 사전의 키입니다.
// 사전은 하나가 35KB 남짓이라, 국문으로 쓰는 사람은 받지 않고 고른 언어의 것만 받습니다.
import { toTraditional } from "./traditional.js";

// 고른 화면 언어를 적어 두는 localStorage 키입니다.
export const UI_LANGUAGE_KEY = "questbook:user-web:ui-language";

// 화면 언어별 문서 언어, 날짜 표기, NAVER 지도 언어, 서버 lang 파라미터입니다.
// 번체는 서버에 자료가 따로 없어 간체로 받아 화면에서 바꿉니다.
const LANGUAGE_META = {
  kor: { html: "ko", locale: "ko-KR", map: "ko", api: "kor" },
  eng: { html: "en", locale: "en-US", map: "en", api: "eng" },
  jpn: { html: "ja", locale: "ja-JP", map: "ja", api: "jpn" },
  chs: { html: "zh-Hans", locale: "zh-CN", map: "zh", api: "chs" },
  cht: { html: "zh-Hant", locale: "zh-TW", map: "zh", api: "chs" },
};

// 고를 수 있는 화면 언어입니다.
export const SUPPORTED_UI_LANGUAGES = Object.keys(LANGUAGE_META);

// 언어별 사전을 받는 방법입니다. 번체는 간체 사전의 글자를 바꿔 만듭니다.
const DICTIONARY_LOADERS = {
  eng: async () => (await import("./en.js")).UI_STRINGS_EN,
  jpn: async () => (await import("./ja.js")).UI_STRINGS_JA,
  chs: async () => (await import("./zh.js")).UI_STRINGS_ZH,
  cht: async () => Object.fromEntries(
    Object.entries((await import("./zh.js")).UI_STRINGS_ZH).map(([korean, text]) => [korean, toTraditional(text)])),
};

// 받아 둔 사전입니다.
const DICTIONARIES = {};

// 언어별로 이미 번역된 문구의 모음입니다. 같은 화면을 두 번 옮겨도 뜻이 바뀌지 않게 합니다.
const TRANSLATED_TEXTS = {};

// 번역문에서 국문 원문으로 되돌아가는 표입니다. 여러 원문이 같은 번역이면 뜻이 같은 마지막 원문을 씁니다.
const TO_KOREAN = new Map();

/**
 * 입력: 화면 언어 코드.
 * 출력: 사전을 다 받으면 끝나는 Promise. 받지 못하면 실패한다.
 * 역할: 그 언어로 그리기 전에 사전을 준비한다. 일본어와 중국어에 없는 문구는 영문으로 보여 주므로 영문도 함께 받는다.
 * 호출 예시: await loadDictionary("jpn")
 */
export async function loadDictionary(language) {
  const needed = language === "kor" || !DICTIONARY_LOADERS[language] ? [] : [...new Set(["eng", language])];
  await Promise.all(needed.filter((code) => !DICTIONARIES[code]).map(async (code) => {
    const dictionary = await DICTIONARY_LOADERS[code]();
    DICTIONARIES[code] = dictionary;
    TRANSLATED_TEXTS[code] = new Set(Object.values(dictionary));
    Object.entries(dictionary).forEach(([korean, translated]) => TO_KOREAN.set(translated, korean));
  }));
}

/**
 * 입력: 화면 언어 코드.
 * 출력: { html, locale, map, api } 언어 설정.
 * 역할: 날짜 형식과 지도 언어를 화면 언어 하나로 정한다.
 * 호출 예시: getLanguageMeta("jpn").locale
 */
export function getLanguageMeta(language) {
  return LANGUAGE_META[language] || LANGUAGE_META.kor;
}

/**
 * 입력: 기기가 선호하는 언어 목록(navigator.languages).
 * 출력: 화면 언어 코드.
 * 역할: 처음 온 외국인이 설정을 찾지 않아도 읽을 수 있는 언어로 시작한다. 대만·홍콩은 번체로 시작한다.
 *       한국어·일본어·중국어가 아니면 영어로, 목록이 없으면 국문으로 시작한다.
 * 호출 예시: detectUiLanguage(["ja-JP", "en"]) === "jpn"
 */
export function detectUiLanguage(languages) {
  const preferred = String(languages?.[0] || "ko").toLowerCase();
  if (/^zh-(hant|tw|hk|mo)/.test(preferred)) {
    return "cht";
  }
  const primary = preferred.split("-")[0];
  return { ko: "kor", ja: "jpn", zh: "chs" }[primary] || "eng";
}

/**
 * 입력: 없음.
 * 출력: 저장된 화면 언어. 직접 고른 적이 없으면 기기 언어에서 고른 값.
 * 역할: 새로고침 후에도 사용자가 고른 화면 언어를 유지한다.
 * 호출 예시: const language = readStoredUiLanguage()
 */
export function readStoredUiLanguage() {
  let saved = null;
  try {
    saved = localStorage.getItem(UI_LANGUAGE_KEY);
  } catch (error) {
    // 저장소를 막아 둔 브라우저입니다. 기기 언어로 시작합니다.
  }
  return SUPPORTED_UI_LANGUAGES.includes(saved) ? saved : detectUiLanguage(navigator.languages);
}

/**
 * 입력: 화면에 있는 문구(어느 언어든), 목표 화면 언어.
 * 출력: 목표 언어 문구. 사전에 없으면 영문, 영문도 없으면 원문.
 * 역할: 언어를 여러 번 바꿔도 국문 원문을 거쳐 올바른 번역을 찾는다.
 * 호출 예시: translateText("닫기", "jpn")
 */
export function translateText(text, language) {
  // 이미 이 언어로 옮긴 문구는 다른 언어에서 같은 글자가 다른 뜻이어도 그대로 둡니다. (예: OK)
  if (TRANSLATED_TEXTS[language]?.has(text)) {
    return text;
  }
  const korean = TO_KOREAN.get(text) ?? text;
  if (language === "kor") {
    return korean;
  }
  const translated = DICTIONARIES[language]?.[korean] ?? DICTIONARIES.eng?.[korean];
  if (translated !== undefined) {
    return translated;
  }
  // "과학 꿈돌이 Lv.1"처럼 카테고리와 단계를 이어 만든 이름은 나눠서 옮깁니다.
  const leveled = korean.match(/^(.+) 꿈돌이 Lv\.(\d+)$/);
  if (leveled) {
    return formatMessage("{category} 꿈돌이 Lv.{level}", {
      category: translateText(leveled[1], language), level: leveled[2],
    }, language);
  }
  return text;
}

/**
 * 입력: {이름} 자리가 있는 국문 문장 틀, 자리에 넣을 값, 화면 언어.
 * 출력: 완성한 문장.
 * 역할: 숫자와 이름의 위치가 언어마다 달라도 자연스러운 문장을 만든다.
 * 호출 예시: formatMessage("약 {minutes}분", { minutes: 40 }, "eng")
 */
export function formatMessage(template, values, language) {
  return translateText(template, language).replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}
