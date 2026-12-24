// 긴 설명을 훑어 읽기 쉽게 주제별로 나누고, 연도·숫자·이름을 강조합니다.
// 관광공사 글은 한 글자도 바꾸지 않고 묶음과 꾸밈만 더합니다.

import { createSign } from "./pictures.js";

// 주제별 이름, 그림, 알아보는 말입니다. 위에서부터 먼저 맞는 주제를 씁니다.
// 확실한 말만 두고, 어느 주제인지 모르는 문장은 앞 문장의 주제를 따릅니다.
const TOPICS = [
  {
    key: "way", label: "찾아가는 길", sign: "bus",
    pattern: /대중교통|시내버스|도시철도|지하철|고속도로|접근할 수|public transport|\bsubway\b|\bmetro line\b|expressway|accessible (?:via|by|from)|公共交通|高速道路|都市鉄道|地下鉄|アクセス|高速公路|地铁|公交/i,
  },
  {
    key: "around", label: "주변 볼거리", sign: "pin",
    pattern: /^(?:또한,?\s*)?(?:주변|인근|근처)에는?\s|^nearby|^surrounding|^in the vicinity|^(?:周辺|近く)には|^(?:附近|周边)/i,
  },
  {
    key: "history", label: "역사 이야기", sign: "note",
    pattern: /조선|고려|백제|세기|임진왜란|창건|건립|설립|개관|개장|유래|복원|문화유산으로|기념물로|\d{4}년(?:에|부터|대)|dynasty|century|founded|established|was built|restored|dates back|朝鮮|世紀|創建|建立|設立|開館|由来|復元|朝鲜|世纪|始建|创建|建于|成立于|修复/i,
  },
  {
    key: "enjoy", label: "즐길 거리", sign: "camera",
    pattern: /체험|전시|공연|관람|감상|산책|산행|등산|조망|볼거리|분수|즐길|exhibit|hands-on|performance|\bstroll|hiking|\benjoy|festival|体験|展示|公演|鑑賞|散策|散歩|登山|楽しめ|体验|展厅|展览|演出|欣赏|散步|享受/i,
  },
];

// 한 묶음 안에서 한 문단에 담는 문장 수입니다.
const SENTENCES_PER_PARAGRAPH = 2;
// 한 문단에서 강조할 수 있는 숫자의 수입니다. 너무 많으면 강조가 사라집니다.
const MAX_FIGURES = 6;
// 이보다 긴 첫 문장은 굵게 쓰면 오히려 읽기 어려워 보통 굵기로 둡니다. 영어는 같은 말도 글자 수가 많습니다.
const LONG_LEAD_LENGTH = { cjk: 90, latin: 180 };
// 가까운 곳 이름으로 볼 수 있는 가장 긴 글자 수입니다.
const MAX_NAME_LENGTH = 40;

const SOURCE_PATTERN = /^[(（]\s*출처\s*[:：].+[)）]$/;
// 따옴표로 묶은 이름입니다. 영어의 아포스트로피와 섞이는 곧은 따옴표는 뺍니다.
const QUOTED = "‘[^’]{1,40}’|“[^”]{1,40}”|「[^」]{1,40}」|『[^』]{1,40}』|《[^》]{1,40}》";
// 길을 찾을 때 필요한 역과 나들목 이름입니다. "지역", "구역" 같은 말과 헷갈리지 않게 노선 번호가 있는 역만 고릅니다.
const STOPS = "\\d호선\\s[가-힣]{1,12}역|[가-힣]{2,8}\\s?IC(?![A-Za-z])|\\b[A-Z][A-Za-z\\-]+ (?:Station|IC)\\b";
const FIGURES = [
  "\\d{4}년\\s?\\d{1,2}월(?:\\s?\\d{1,2}일)?",
  "\\d{4}年\\d{1,2}月(?:\\d{1,2}日)?",
  "\\d{1,2}:\\d{2}(?:\\s?[~∼\\-–]\\s?\\d{1,2}:\\d{2})?",
  "\\d[\\d,.]*\\s?(?:여\\s?|余り?)?(?:년대|년|세기|시간|분|개|곳|종|명|층|만|원|세|km|㎡|m²|m|미터|年代|年|世紀|世纪|人|個|个|种|種|米|元|ウォン|つ)",
  "\\b(?:1\\d|20)\\d{2}\\b",
  "\\d[\\d,.]*\\s?(?:kilometers|meters|hectares|years|people|won)\\b",
].join("|");
const EMPHASIS = new RegExp(`(?<name>${QUOTED}|${STOPS})|(?<figure>${FIGURES})`, "g");
// 숫자 뒤에 영문 단위가 더 이어지면(예: 10mm) 강조하지 않습니다.
const UNIT_TAIL = /^[A-Za-z]/;

// "주변에는 가, 나, 다 등이 있다"처럼 이름을 늘어놓은 자리입니다.
const PLACE_LISTS = [
  /(?:주변|인근|근처)에는?\s+(?<names>.+?)\s*(?:등(?=[이가을를의도과은,\s]|$)|[이가] 있|[이가] 위치)/,
  /^nearby[^.]*?\b(?:include|are|is)\s+(?<names>.+?)\.?$/i,
  /(?:周辺|近く)には(?<names>.+?)(?:など|があ|が位)/,
  /(?:附近|周边)[^，。]*?(?:包括|有)(?<names>.+?)(?:等|。|$)/,
];
const NAME_SEPARATOR = /\s*[,、，]\s*(?:and\s+)?|\s+and\s+|\s+외에\s+|[을를] 비롯해\s+|和/;

/**
 * 입력: 태그 이름, 클래스, 글자.
 * 출력: DOM 요소.
 * 역할: 글자를 textContent로만 넣어 서버 문자열이 마크업으로 해석되지 않게 한다.
 * 호출 예시: element("p", "place-intro__text", "안내")
 */
function element(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * 입력: 설명 글.
 * 출력: 문장 목록.
 * 역할: "1993. 8. 7." 같은 날짜에서는 끊지 않고 문장을 나눈다.
 * 호출 예시: splitSentences("첫째다. 둘째다.").length === 2
 */
export function splitSentences(description) {
  // 뒤돌아보기 정규식은 iOS 16.3 이하에서 앱 전체를 멈추므로, 끊을 자리에 줄바꿈을 넣어 나눕니다.
  return String(description || "")
    .replace(/([^\d\s][.!?])\s+/g, "$1\n")
    .replace(/([。！？])\s*/g, "$1\n")
    .split(/\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/**
 * 입력: 설명 글.
 * 출력: 첫 문장(lead), 주제별 묶음 [{ topic, paragraphs }], 출처 문장(source).
 * 역할: 문장 순서를 바꾸지 않고 이어지는 같은 주제끼리 묶는다. 주제를 모르면 topic은 ""이다.
 * 호출 예시: groupDescription(description).groups[0].topic === "history"
 */
export function groupDescription(description) {
  const sentences = splitSentences(description);
  const source = sentences.filter((sentence) => SOURCE_PATTERN.test(sentence)).join(" ");
  const [lead = "", ...rest] = sentences.filter((sentence) => !SOURCE_PATTERN.test(sentence));
  const groups = [];
  rest.forEach((sentence) => {
    const current = groups.at(-1);
    const topic = TOPICS.find(({ pattern }) => pattern.test(sentence))?.key || current?.topic || "";
    if (current?.topic === topic) {
      current.sentences.push(sentence);
    } else {
      groups.push({ topic, sentences: [sentence] });
    }
  });
  return {
    lead,
    source,
    groups: groups.map(({ topic, sentences: items }) => ({
      topic,
      paragraphs: Array.from({ length: Math.ceil(items.length / SENTENCES_PER_PARAGRAPH) }, (_, index) => (
        items.slice(index * SENTENCES_PER_PARAGRAPH, (index + 1) * SENTENCES_PER_PARAGRAPH).join(" ")
      )),
    })),
  };
}

/**
 * 입력: 문단 글.
 * 출력: [{ text, kind }]. kind는 figure(연도와 숫자) | name(이름) | "". 이어 붙이면 받은 글과 같다.
 * 역할: 훑을 때 눈이 멈출 자리만 고른다.
 * 호출 예시: splitEmphasis("1592년에 지었다")[0].kind === "figure"
 */
export function splitEmphasis(text) {
  const marks = [];
  let figures = 0;
  for (const match of text.matchAll(EMPHASIS)) {
    const end = match.index + match[0].length;
    const kind = match.groups.name ? "name" : "figure";
    if (kind === "figure" && (figures >= MAX_FIGURES || UNIT_TAIL.test(text.slice(end)))) {
      continue;
    }
    figures += kind === "figure" ? 1 : 0;
    marks.push({ start: match.index, end, kind });
  }
  for (const pattern of PLACE_LISTS) {
    const match = splitSentences(text).map((sentence) => ({ sentence, found: sentence.match(pattern) })).find(({ found }) => found);
    if (!match) {
      continue;
    }
    let from = text.indexOf(match.sentence) + match.sentence.indexOf(match.found.groups.names, match.found.index);
    match.found.groups.names.split(NAME_SEPARATOR).filter((name) => name && name.length <= MAX_NAME_LENGTH).forEach((name) => {
      const start = text.indexOf(name, from);
      from = start + name.length;
      marks.push({ start, end: from, kind: "name" });
    });
    break;
  }

  const parts = [];
  let position = 0;
  marks.sort((left, right) => left.start - right.start).forEach(({ start, end, kind }) => {
    if (start < position) {
      return;
    }
    if (start > position) {
      parts.push({ text: text.slice(position, start), kind: "" });
    }
    parts.push({ text: text.slice(start, end), kind });
    position = end;
  });
  if (position < text.length) {
    parts.push({ text: text.slice(position), kind: "" });
  }
  return parts;
}

/**
 * 입력: 태그 이름, 클래스, 글.
 * 출력: 연도·숫자·이름이 강조된 요소.
 * 역할: 색만으로 알리지 않도록 굵기를 함께 바꾼다.
 * 호출 예시: section.append(createRichText("p", "place-intro__text", text))
 */
export function createRichText(tagName, className, text) {
  const node = element(tagName, className);
  node.append(...splitEmphasis(String(text)).map((part) => (
    part.kind ? element("strong", `text-mark text-mark--${part.kind}`, part.text) : document.createTextNode(part.text)
  )));
  return node;
}

/**
 * 입력: 설명의 첫 문장.
 * 출력: 옅은 바탕의 첫 문장 요소.
 * 역할: 어떤 곳인지 한 문장으로 먼저 읽힌다. 긴 문장은 전부 굵게 쓰지 않는다.
 * 호출 예시: section.append(createLead(lead))
 */
export function createLead(lead) {
  const limit = /[가-힣ぁ-ヿ一-鿿]/.test(lead) ? LONG_LEAD_LENGTH.cjk : LONG_LEAD_LENGTH.latin;
  return createRichText("p", `place-intro__lead${lead.length > limit ? " is-long" : ""}`, lead);
}

/**
 * 입력: groupDescription()이 만든 묶음 하나.
 * 출력: 주제 이름표와 문단을 담은 요소. 주제를 모르면 이름표가 없다.
 * 역할: 역사, 즐길 거리, 찾아가는 길, 주변 볼거리 가운데 필요한 것만 골라 읽게 한다.
 * 호출 예시: section.append(...groups.map(createTopicBlock))
 */
export function createTopicBlock({ topic, paragraphs }) {
  const block = element("div", "place-topic");
  const known = TOPICS.find(({ key }) => key === topic);
  if (known) {
    block.dataset.topic = topic;
    const label = element("h4", "place-topic__label");
    label.append(createSign(known.sign), element("span", "", known.label));
    block.append(label);
  }
  block.append(...paragraphs.map((text) => createRichText("p", "place-intro__text", text)));
  return block;
}

/**
 * 입력: 자료의 기준 날짜("2026-10" 또는 "2026-10-31").
 * 출력: 화면 언어로 적은 날짜. 날짜가 아니면 받은 글 그대로.
 * 역할: 책자나 목록이 언제 것인지 읽기 쉬운 날짜로 알린다.
 * 호출 예시: formatAsOf("2026-10") === "2026년 10월"
 */
export function formatAsOf(text) {
  const [year, month, day] = String(text ?? "").split("-").map(Number);
  if (!year || !month) {
    return text;
  }
  return new Intl.DateTimeFormat(document.documentElement?.lang || "ko", {
    timeZone: "UTC", year: "numeric", month: "long", ...(day ? { day: "numeric" } : {}),
  }).format(Date.UTC(year, month - 1, day || 1));
}
