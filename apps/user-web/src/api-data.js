// @ts-check
// 서버 응답을 화면이 쓰는 모양으로 정리합니다. 없는 값은 지어내지 않고 비워 둡니다.
// 화면이나 상태를 만지지 않으므로 따로 검사할 수 있습니다.
import { readTravel } from "./quest-view.js";
import { readPayments } from "./ontong.js";
import { readAwards } from "./award-shops.js";
import { CATALOG_CATEGORY_LABELS, CATEGORY_LABELS, FALLBACK_LOCATION, INTEREST_CATEGORIES, LEGACY_CATEGORY_MAP, PLACE_KINDS, PLAUSIBLE_LOCATION_RADIUS_METERS, QUEST_TYPE_LABELS, SPECIAL_SHELVES } from "./app-config.js";
import { readShopKind } from "./place-search.js";
import { readSpecialQuest } from "./special-quests.js";

/**
 * 입력: ID 접두사 문자열.
 * 출력: 클라이언트에서만 쓰는 임시 ID.
 * 역할: 비보안 컨텍스트에서도 화면 렌더링용 식별자를 안전하게 만든다.
 * 호출 예시: createClientId("note")
 */
export function createClientId(prefix = "generated") {
  if (globalThis.crypto?.randomUUID) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }

  // 임시 ID에 사용할 시간 기반 값입니다.
  const timestamp = Date.now().toString(36);

  // 임시 ID 충돌 가능성을 낮추기 위한 난수 값입니다.
  const randomPart = Math.random().toString(36).slice(2, 10);

  return `${prefix}-${timestamp}-${randomPart}`;
}

/**
 * 입력: 숫자 후보 값, 기본값.
 * 출력: 유효한 숫자.
 * 역할: API 응답의 숫자 필드를 안전하게 보정한다.
 * 호출 예시: toNumber(item.rewardXp, 100)
 */
export function toNumber(value, fallback = 0) {
  // 숫자로 변환한 API 값입니다.
  const numericValue = Number(value);

  return Number.isFinite(numericValue) ? numericValue : fallback;
}

/**
 * 입력: API 원본 응답.
 * 출력: 배열 데이터.
 * 역할: 서로 다른 응답 래핑 형태에서 목록을 꺼낸다.
 * 호출 예시: unwrapList(apiResponse)
 */
export function unwrapList(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (!payload || typeof payload !== "object") {
    return [];
  }

  return (
    payload.items ||
    payload.data ||
    payload.results ||
    payload.recommendations ||
    payload.badges ||
    payload.notes ||
    payload.ggumdori ||
    payload.variants ||
    []
  );
}

/**
 * 입력: 추천 API 전체 응답.
 * 출력: 추천 데이터 원천과 캐시 메타데이터.
 * 역할: TourAPI live/fallback 상태를 화면에 표시할 수 있게 보존한다.
 * 호출 예시: state.recommendationMeta = normalizeRecommendationMeta(payload)
 */
export function normalizeRecommendationMeta(payload) {
  // 추천 API 전체 응답 객체입니다.
  const response = payload || {};

  // 추천 API의 캐시 메타데이터입니다.
  const cache = response.cache || {};

  return {
    sourceStatus: String(cache.sourceStatus || response.sourceStatus || "fallback:unknown"),
    cacheHit: Boolean(cache.hit),
    attribution: String(response.attribution || "관광정보 제공: 한국관광공사(TourAPI)"),
    fetchedAt: String(cache.fetchedAt || ""),
    expiresAt: String(cache.expiresAt || ""),
  };
}

/**
 * 입력: 추천 API 원본 항목.
 * 출력: 화면에서 사용하는 추천 항목.
 * 역할: 서버 응답 필드명이 조금 달라도 동일한 카드 구조로 보정한다.
 * 호출 예시: normalizeRecommendation(rawItem)
 */
export function normalizeRecommendation(rawItem) {
  // 추천 관광지 또는 퀘스트 원본입니다.
  const item = rawItem || {};

  // 추천 항목의 퀘스트 객체입니다.
  const quest = item.quest || {};

  // 추천 항목의 장소 객체입니다.
  const place = item.place || {};

  // 추천 항목의 인스턴스 식별자입니다.
  const instanceId = String(
    item.instanceId || quest.instanceId || item.id || item.questInstanceId || item.userQuestInstanceId || "",
  );

  // 퀘스트에 1:1:1 로 연결된 보상 쌍입니다. (명세 §5.1)
  const rewardPair = item.rewardPair || quest.rewardPair || {};

  return {
    instanceId: instanceId || createClientId("recommendation"),
    questId: String(item.questId || quest.questId || quest.id || ""),
    placeName: item.placeName || item.title || place.name || place.title || quest.placeReference?.placeName || "추천 장소",
    // 주소 복사에 쓰는 도로명주소입니다. 없으면 사용 가능한 주소로 대체합니다. (명세 §10 S06)
    roadAddress: String(
      item.roadAddress || place.roadAddress || item.address || place.address || quest.roadAddress || "",
    ),
    // 좌표를 모르면 NaN입니다. 내 위치로 채우면 핀과 거리, 택시 요금이 모두 틀립니다.
    placeLatitude: toNumber(item.latitude || place.latitude || NaN, NaN),
    placeLongitude: toNumber(item.longitude || place.longitude || NaN, NaN),
    // 기사님께 보여 줄 국문 장소명입니다. 화면 언어를 바꿔도 번역하지 않습니다.
    placeNameKo: String(place.titleKo || place.title || item.placeName || ""),
    // 기준 위치에서 가는 방법과 시간입니다. 서버가 주지 않으면 null 이고 직선거리를 대신 보여 줍니다.
    travel: readTravel(item),
    // 날씨에 따라 순서를 정할 때 쓰는 실내 여부입니다. indoor | outdoor | mixed | "".
    environment: String(place.environment || ""),
    // 온통대전, 온누리상품권 등 쓸 수 있는 결제 수단과 자료 기준일입니다.
    ...readPayments(place),
    // 대전시 책자의 추천과 백년가게, 모범음식점, 착한가격업소 인증입니다.
    awards: readAwards(place),
    // 구청에 신고된 영업 상태(폐업, 이전, 휴업 등)입니다. 모르면 빈 객체입니다.
    shopStatus: place.shopStatus || {},
    // 관광지 상세 모달 조회에 쓰는 TourAPI 식별자입니다.
    placeContentId: String(item.placeContentId || place.contentId || item.contentId || ""),
    placeContentTypeId: String(item.placeContentTypeId || place.contentTypeId || item.contentTypeId || ""),
    // 관광지 대표 사진입니다. 카드와 상세 시트에 쓰며, 없으면 사진 없이 그립니다.
    placeImageUrl: toSafeImageUrl(item.placeImageUrl || place.imageUrl),
    // 카드와 목록의 작은 자리에 씁니다. 상세만 원본을 받습니다.
    placeThumbUrl: toSafeImageUrl(item.placeThumbUrl || place.thumbnailUrl || item.placeImageUrl || place.imageUrl),
    // 음식점과 쇼핑처럼 서버 카테고리 하나에 섞인 장소를 구분하는 세부 종류입니다.
    placeKind: String(place.placeKind || item.placeKind || ""),
    // 대전관광 누리집에서 확인한 운영 시간과 전화번호입니다. 없으면 null 입니다.
    visitInfo: place.visitInfo || null,
    // 행사 안내에서 확인한 운영 시간입니다. 행사 목록에만 있습니다.
    eventHours: place.eventHours || null,
    // 예전에 수락한 숙소 퀘스트는 보상 테마가 역사로 남아 있어, 숙소인지 먼저 봅니다.
    category: place.placeKind === "stay" ? "stay" : normalizeCategory(
      quest.rewardCategory || item.rewardCategory || PLACE_KINDS[place.placeKind]?.category || item.category || item.categoryCode || quest.categoryCode || place.categoryCode || "all",
    ),
    // 난이도는 보상 단계가 아니라 예상 복잡도 메타데이터입니다. (명세 §4.2)
    difficulty: String(item.difficulty || quest.difficulty || "discover"),
    // 인증 5종 중 하나입니다. (명세 §4.3)
    questType: normalizeQuestType(quest.kind || item.questType || quest.questType || item.verificationType || quest.verificationType),
    distanceMeters: toNumber(item.distanceMeters || item.distance || place.distanceMeters, 0),
    estimatedMinutes: toNumber(item.estimatedMinutes || quest.estimatedMinutes, 0),
    questTitle: item.questTitle || quest.title || item.title || "방문 퀘스트",
    questDescription: item.questDescription || item.description || quest.description || "장소를 방문하고 수첩에 기록을 남깁니다.",
    rewardXp: toNumber(item.rewardXp || quest.rewardXp, 100),
    badgeName: rewardPair.badgeName || item.badgeName || item.badge?.name || "탐험 뱃지",
    rewardPair: {
      badgeName: rewardPair.badgeName || item.badgeName || item.badge?.name || "탐험 뱃지",
      badgeImageRef: String(rewardPair.badgeImageRef || ""),
      ggumdoriId: String(rewardPair.ggumdoriId || ""),
      ggumdoriName: String(rewardPair.ggumdoriName || ""),
      ggumdoriStillImageRef: String(rewardPair.ggumdoriStillImageRef || ""),
    },
    verificationType: item.verificationType || quest.verificationType || "위치 인증",
    score: toNumber(item.score || item.recommendationScore, 0),
    status: item.status || quest.status || "recommended",
    startedAt: String(item.startedAt || quest.startedAt || ""),
    // 수행 가능 기간입니다. YYYY-MM-DD 형식이며 없으면 상시 수행으로 봅니다. (명세 §16.1)
    availableFrom: normalizeDateKey(item.availableFrom || quest.availableFrom || place.eventStart),
    availableUntil: normalizeDateKey(item.availableUntil || quest.availableUntil || place.eventEnd),
    // 현장 퀴즈, 시간 맞춰 가기, 도장 걷기의 문제와 도장판입니다. 일반 퀘스트면 kind가 비어 있습니다.
    ...readSpecialQuest(quest),
    // 신뢰 가능한 운영시간입니다. 둘 다 있어야 지금 참여 가능을 판정합니다. (명세 §6.5)
    openTime: String(item.startTime || quest.startTime || ""),
    closeTime: String(item.endTime || quest.endTime || ""),
    // 공통 축제 퀘스트는 목록에서 카드 하나로만 보여 줍니다. (명세 §11.1, §10 S05)
    isCommonFestival: Boolean(item.isCommonFestival || quest.isCommonFestival),
    // 지금 참여할 수 있는 행사 타깃 수입니다. 보조 문구로 씁니다. (명세 §10 S05)
    festivalTargetCount: toNumber(item.festivalTargetCount || quest.festivalTargetCount, 0),
    // 실제 수행할 수 있는 행사 회차 목록입니다. (명세 §11.1, §16.2)
    festivalTargets: unwrapList(item.festivalTargets || quest.festivalTargets).map(normalizeFestivalTarget),
  };
}

/**
 * 입력: 서버가 준 이미지 URL 후보.
 * 출력: https 또는 같은 출처(/로 시작) URL. 아니면 "".
 * 역할: 관광지 사진 주소로 쓸 수 있는 값만 남긴다.
 * 호출 예시: toSafeImageUrl("https://tong.visitkorea.or.kr/a.jpg")
 */
export function toSafeImageUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  return url.startsWith("https://") || (url.startsWith("/") && !url.startsWith("//")) ? url : "";
}

/**
 * 입력: 날짜처럼 쓰일 수 있는 값.
 * 출력: YYYY-MM-DD 문자열 또는 "".
 * 역할: 서버가 준 날짜를 비교 가능한 한 가지 형식으로 맞춘다. (명세 §16.1)
 * 호출 예시: normalizeDateKey("2026-10-03T00:00:00+09:00")
 */
export function normalizeDateKey(rawDate) {
  if (!rawDate) {
    return "";
  }

  // 이미 YYYY-MM-DD 형식이면 그대로 씁니다.
  const text = String(rawDate);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }

  // 그 밖의 표기는 Date로 해석한 뒤 KST 기준 날짜로 바꿉니다.
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? "" : toKstDateKey(parsed);
}

/**
 * 입력: Date 객체.
 * 출력: KST 기준 YYYY-MM-DD 문자열.
 * 역할: 날짜 비교를 항상 한국 시간 기준으로 한다. (명세 §6.4)
 * 호출 예시: toKstDateKey(new Date())
 */
export function toKstDateKey(date) {
  // KST 로 옮긴 시각입니다. UTC+9 를 더한 뒤 UTC 기준 날짜를 읽습니다.
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);

  return kst.toISOString().slice(0, 10);
}

/**
 * 입력: 서버 또는 목업의 카테고리 코드.
 * 출력: v2 카테고리 8종 중 하나 또는 "all".
 * 역할: v1 카테고리 값을 v2 값으로 옮긴다. (명세 §4.1)
 * 호출 예시: normalizeCategory("downtown")
 */
export function normalizeCategory(rawCategory) {
  // 소문자로 맞춘 카테고리 코드입니다.
  const category = String(rawCategory || "").toLowerCase();

  if (CATEGORY_LABELS[category]) {
    return category;
  }

  return LEGACY_CATEGORY_MAP[category] || "all";
}

/**
 * 입력: preference API 원본 응답.
 * 출력: 화면에서 사용하는 관심사 상태.
 * 역할: 기존 6개 서버 카테고리만 보존하고 설정 여부를 함께 정규화합니다.
 * 호출 예시: state.preference = normalizePreference(payload)
 */
export function normalizePreference(payload) {
  const preference = payload?.preference || payload?.data?.preference || payload?.data || payload || {};
  const categories = Array.isArray(preference.categories)
    ? preference.categories.filter((category) => INTEREST_CATEGORIES.includes(category))
    : [];

  return {
    categories,
    pace: String(preference.pace || ""),
    // 관광 스타일, 나이대, 배려할 점, 이동 조건입니다. 자세히 답하지 않은 계정은 빈 객체입니다.
    traveler: preference.traveler || {},
    categoriesSetAt: String(preference.categoriesSetAt || preference.categories_set_at || ""),
    isConfigured: Boolean(preference.isConfigured ?? preference.is_configured ?? categories.length > 0),
  };
}

/**
 * 입력: 서버의 questType 또는 v1 verificationType 문구.
 * 출력: 인증 5종 키.
 * 역할: 인증 방식이 없거나 한국어 문구로만 온 데이터를 v2 키로 맞춘다. (명세 §4.3)
 * 호출 예시: normalizeQuestType("사진 인증")
 */
export function normalizeQuestType(rawType) {
  // 소문자로 맞춘 인증 방식 값입니다.
  const questType = String(rawType || "").toLowerCase();

  if (QUEST_TYPE_LABELS[questType]) {
    return questType;
  }

  // v1 데이터는 인증 방식을 한국어 문구로만 갖고 있습니다.
  const text = String(rawType || "");
  if (text.includes("영수증") || text.includes("OCR") || questType.includes("receipt")) {
    return "spend";
  }
  if (text.includes("사진")) {
    return "activity";
  }
  if (text.includes("이동") || text.includes("타슈")) {
    return "move";
  }
  if (text.includes("체크리스트") || text.includes("테마")) {
    return "theme";
  }

  return "visit";
}

/**
 * 입력: 뱃지 API 원본 항목.
 * 출력: 화면에서 사용하는 뱃지 항목.
 * 역할: 뱃지 진행도 필드를 표시 가능한 구조로 보정한다.
 * 호출 예시: normalizeBadge(rawBadge)
 */
export function normalizeBadge(rawBadge) {
  // 뱃지 원본 응답입니다.
  const badge = rawBadge || {};

  return {
    name: badge.name || badge.badgeName || badge.definition?.name || "탐험 뱃지",
    category: badge.category || badge.categoryCode || badge.definition?.categoryCode || "all",
    tier: toNumber(badge.tier || badge.definition?.tier, 1),
    progressXp: toNumber(badge.progressXp || badge.xp, 0),
    requiredXp: toNumber(badge.requiredXp || badge.definition?.requiredXp, 300),
    earnedAt: badge.earnedAt || null,
    earned: Boolean(badge.earned ?? badge.earnedAt),
    imageRef: String(badge.imageRef || badge.image_ref || ""),
  };
}

/**
 * 입력: 수첩 API 원본 항목.
 * 출력: 화면에서 사용하는 수첩 항목.
 * 역할: 완료 기록과 수첩 기록을 동일한 타임라인 구조로 보정한다.
 * 호출 예시: normalizeNote(rawNote)
 */
export function normalizeNote(rawNote) {
  // 수첩 원본 응답입니다.
  const note = rawNote || {};
  // 사용자가 작성한 일기 또는 리뷰 원본입니다.
  const entry = note.entry && typeof note.entry === "object" ? note.entry : {};
  // 리뷰일 때만 사용할 별점입니다.
  const rating = toNumber(entry.rating, 0);

  return {
    id: String(note.id || note.noteId || createClientId("note")),
    title: note.questTitle || note.title || "퀘스트 완료 기록",
    placeName: note.placeName || note.placeReference?.placeName || "대전 관광지",
    createdAt: note.createdAt || note.completedAt || new Date().toISOString(),
    earnedXp: toNumber(note.earnedXp, 0),
    badges: Array.isArray(note.badges) ? note.badges.map((badge) => badge.name || badge) : [],
    memo: note.memo || note.summary || "완료한 퀘스트를 수첩에 적었어요.",
    photoRef: String(note.photoRef || note.objectKey || ""),
    // 심사용 계정에 미리 채워 둔 기록입니다.
    isSample: note.isSample === true,
    entry: {
      type: entry.type === "review" ? "review" : "diary",
      title: String(entry.title || ""),
      body: String(entry.body || ""),
      rating: entry.type === "review" && Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
      updatedAt: entry.updatedAt || "",
    },
  };
}

/**
 * 입력: 꿈돌이 API 원본 항목.
 * 출력: 화면에서 사용하는 꿈돌이 항목.
 * 역할: 해금 상태와 조건을 도감 카드 구조로 보정한다.
 * 호출 예시: normalizeGgumdori(rawGgumdori)
 */
export function normalizeGgumdori(rawGgumdori) {
  // 꿈돌이 원본 응답입니다.
  const ggumdori = rawGgumdori || {};

  return {
    id: String(ggumdori.id || ggumdori.variantId || createClientId("ggumdori")),
    name: ggumdori.name || ggumdori.variantName || "꿈돌이",
    themeCategory: ggumdori.themeCategory || ggumdori.category || "all",
    unlocked: Boolean(ggumdori.unlocked ?? ggumdori.earnedAt),
    tier: toNumber(ggumdori.tier, 1),
    completedCount: toNumber(ggumdori.completedCount, 0),
    description: String(ggumdori.description || ""),
    questTheme: String(ggumdori.questTheme || ""),
    requiredCount: toNumber(ggumdori.requiredCount, ggumdori.themeCategory === "default" ? 0 : toNumber(ggumdori.tier, 1)),
    unlockedAt: String(ggumdori.unlockedAt || ggumdori.unlocked_at || ""),
    condition: ggumdori.condition || ggumdori.unlockCondition || "뱃지 조건 달성",
    imageRef: ggumdori.imageRef || ggumdori.imageUrl || "",
    detailImageRef: ggumdori.detailImageRef || ggumdori.imageRef || ggumdori.imageUrl || "",
    badgeImageRef: String(ggumdori.badgeImageRef || ""),
  };
}

/**
 * 입력: NAVER Maps 설정 응답.
 * 출력: 정규화된 지도 설정 객체.
 * 역할: 기존 정적 서버와 baseline 앱 API의 서로 다른 필드명을 같은 구조로 맞춘다.
 * 호출 예시: state.naverMapConfig = normalizeNaverMapConfig(payload)
 */
export function normalizeNaverMapConfig(payload) {
  // 설정 응답 원본입니다.
  const config = payload || {};
  // Dynamic Map Key ID입니다.
  const keyId = String(config.keyId || config.clientId || config.naverMapClientId || "");
  // Dynamic Map 사용 가능 여부입니다.
  const dynamicMapConfigured = Boolean(config.dynamicMapConfigured ?? config.configured ?? keyId);
  // REST 프록시 사용 가능 여부입니다.
  const restApiConfigured = Boolean(config.restApiConfigured ?? config.restProxyEnabled ?? config.restProxyConfigured);

  return { keyId, dynamicMapConfigured, restApiConfigured };
}

/**
 * 입력: 비교할 값 두 개.
 * 출력: 작은 값을 앞에 두는 비교값. 둘 다 모르면 0.
 * 역할: 모르는 값을 뒤로 보내고, 같은 값끼리는 다음 기준으로 넘어가게 한다.
 * 호출 예시: compareNumbers(30, undefined) < 0
 */
export function compareNumbers(left, right) {
  const [first, second] = [toNumber(left, Infinity), toNumber(right, Infinity)];
  return first === second ? 0 : first - second;
}

/**
 * 입력: 도감 API 원본 항목.
 * 출력: 화면에서 사용하는 도감 항목.
 * 역할: 서버 CatalogEntry 를 한 가지 모양으로 맞춘다. (명세 §16.3)
 * 호출 예시: normalizeCatalogEntry(rawEntry)
 */
export function normalizeCatalogEntry(rawEntry) {
  // 도감 항목 원본입니다.
  const entry = rawEntry || {};
  // 퀘스트에 1:1:1 로 묶인 보상 쌍입니다. (명세 §5.1)
  const rewardPair = entry.rewardPair || {};
  const category = entry.category || rewardPair.category || "all";

  return {
    questId: String(entry.questId || ""),
    // 도감의 식별자는 꿈돌이 id 입니다. 대표 설정과 홈 표시가 이 값을 씁니다.
    ggumdoriId: String(rewardPair.ggumdoriId || entry.ggumdoriId || ""),
    ggumdoriName: String(rewardPair.ggumdoriName || entry.ggumdoriName || "꿈돌이"),
    ggumdoriImageRef: String(rewardPair.ggumdoriStillImageRef || entry.ggumdoriStillImageRef || ""),
    ggumdoriDetailImageRef: String(entry.ggumdoriDetailImageRef || rewardPair.ggumdoriStillImageRef || entry.ggumdoriStillImageRef || ""),
    completedCount: toNumber(entry.completedCount, 0),
    requiredCount: toNumber(entry.requiredCount, 0),
    badgeName: String(rewardPair.badgeName || entry.badgeName || "탐험 뱃지"),
    badgeImageRef: String(rewardPair.badgeImageRef || entry.badgeImageRef || ""),
    category: CATALOG_CATEGORY_LABELS[category] ? category : normalizeCategory(category),
    // locked | earned | unavailable. 종료된 퀘스트도 슬롯을 유지합니다. (명세 §5.2)
    state: normalizeCatalogState(entry.state),
    unlockedAt: String(entry.unlockedAt || ""),
    equipped: Boolean(entry.equipped),
    questTitle: String(entry.questTitle || ""),
    placeName: String(entry.placeName || ""),
    description: String(entry.description || ""),
    // 이 캐릭터를 만나게 해 주는 퀘스트 카테고리입니다. 옷차림처럼 도감 분류와 다를 때 씁니다.
    questCategory: String(entry.questCategory || ""),
    // 도감에서 놓이는 칸입니다. 옷차림은 옷의 테마 칸에, 특별 꿈돌이는 그림에 어울리는 칸에 둡니다.
    shelf: entry.questCategory || SPECIAL_SHELVES[entry.ggumdoriId]
      || (CATALOG_CATEGORY_LABELS[category] ? category : normalizeCategory(category)),
    unlockDescription: String(entry.unlockDescription || "연결된 퀘스트를 완료하면 얻을 수 있어요."),
    catalogOrder: toNumber(entry.catalogOrder, 0),
    // 이 도감 항목으로 이동할 수 있는 퀘스트 인스턴스입니다. "이 퀘스트 보기"에 씁니다.
    instanceId: String(entry.instanceId || ""),
  };
}

/**
 * 입력: 서버가 준 도감 상태 값.
 * 출력: locked | earned | unavailable 중 하나.
 * 역할: 상태 값을 세 가지로 좁힌다. (명세 §16.3)
 * 호출 예시: normalizeCatalogState("earned")
 */
export function normalizeCatalogState(rawState) {
  // 소문자로 맞춘 상태 값입니다.
  const value = String(rawState || "").toLowerCase();

  if (value === "earned" || value === "unavailable") {
    return value;
  }

  return "locked";
}

/**
 * 입력: 날씨 API 원본 응답.
 * 출력: 화면에서 사용하는 날씨 정보.
 * 역할: 없는 값을 임의로 채우지 않고 비운 채로 넘긴다. (명세 §6.4)
 * 호출 예시: normalizeWeather(payload)
 */
export function normalizeWeather(payload) {
  // 응답이 data 로 감싸여 온 경우의 실제 본문입니다.
  const body = payload?.data || payload || {};

  // 기온과 강수확률은 값이 없으면 null 로 둡니다. 0 으로 대체하지 않습니다.
  const temperature = body.temperatureC ?? body.temperature ?? null;
  const precipitation = body.precipitationProbability ?? body.pop ?? null;

  return {
    temperatureC: temperature === null || temperature === "" ? null : Number(temperature),
    precipitationProbability:
      precipitation === null || precipitation === "" ? null : Number(precipitation),
    condition: String(body.condition || body.summary || ""),
    // 시간대별 예보입니다. S14 상세에서 씁니다.
    hourly: unwrapList(body.hourly || body.forecast).map((slot) => ({
      time: String(slot.time || slot.hour || ""),
      temperatureC: slot.temperatureC ?? slot.temperature ?? null,
      precipitationProbability: slot.precipitationProbability ?? slot.pop ?? null,
    })),
    // 밖에 나갈 때 참고할 말 문구입니다. (명세 §10 S14)
    outdoorNote: String(body.outdoorNote || body.advisory || ""),
    // 실내를 먼저 권할지 정하는 상황 코드입니다. rain | snow | hot | cold | clear | "".
    situation: String(body.situation || ""),
    // 서버가 예보 제공 범위 밖이라고 알린 경우입니다. (명세 §6.4)
    unavailable: Boolean(body.unavailable || body.outOfRange),
  };
}

/**
 * 입력: 없음.
 * 출력: 빈 날씨 상태 객체.
 * 역할: 값이 없는 상태를 한 곳에서 정의한다.
 * 호출 예시: state.weather = createEmptyWeather()
 */
export function createEmptyWeather() {
  return {
    status: "idle",
    temperatureC: null,
    precipitationProbability: null,
    condition: "",
    hourly: [],
    outdoorNote: "",
    situation: "",
    unavailable: false,
    cacheKey: "",
  };
}

/**
 * 입력: 국문 이름, 주소, 위도, 경도(모르면 NaN), 화면에 보일 이름.
 * 출력: 저장하고 일정에 넣을 수 있는 장소.
 * 역할: 관광공사 목록에 없는 가게나 주소도 다른 장소와 같은 모양으로 다룬다.
 * 호출 예시: createFoundPlace({ name: "오류김밥", address: "대전광역시 중구 계룡로 1" })
 */
export function createFoundPlace({ name, address, latitude = NaN, longitude = NaN, category = "market", placeKind = "" }) {
  return {
    // 다시 찾아도 같은 곳이면 같은 식별자가 되어, 저장한 하트가 그대로 보입니다.
    instanceId: `found:${name}@${address}`,
    placeContentId: "",
    placeName: name,
    placeNameKo: name,
    roadAddress: address,
    placeLatitude: latitude,
    placeLongitude: longitude,
    category,
    placeKind,
  };
}

/**
 * 입력: 서버의 네이버 검색 결과 목록, 이름과 주소가 모두 없을 때 쓸 이름.
 * 출력: 위치를 아는 장소 목록.
 * 역할: 이름 검색과 동네 가게 찾기가 같은 방식으로 앱의 장소를 만들게 한다.
 * 호출 예시: toFoundPlaces(payload.shops)
 */
export function toFoundPlaces(items, fallbackName = "") {
  return items.map((item) => {
    const address = String(item.roadAddress || item.jibunAddress || item.address || "");
    return createFoundPlace({
      // 가게 이름이 있으면 주소보다 알아보기 쉬워 먼저 씁니다.
      name: String(item.label || item.name || address || fallbackName),
      address,
      latitude: Number(item.y ?? item.latitude ?? item.lat),
      longitude: Number(item.x ?? item.longitude ?? item.lng),
      ...readShopKind(item.category),
    });
  }).filter((place) => Number.isFinite(place.placeLatitude) && Number.isFinite(place.placeLongitude));
}

/**
 * 입력: 행사 타깃 원본 항목.
 * 출력: 화면에서 사용하는 행사 타깃.
 * 역할: 서버 FestivalTarget 을 한 가지 모양으로 맞춘다. (명세 §16.2)
 * 호출 예시: normalizeFestivalTarget(rawTarget)
 */
export function normalizeFestivalTarget(rawTarget) {
  // 행사 타깃 원본입니다.
  const target = rawTarget || {};

  return {
    eventId: String(target.eventId || ""),
    // 같은 축제의 연도·회차를 구분합니다. (명세 §16.2)
    editionId: String(target.editionId || ""),
    title: String(target.title || "행사"),
    venueName: String(target.venueName || ""),
    roadAddress: String(target.roadAddress || ""),
    latitude: toNumber(target.latitude, 0),
    longitude: toNumber(target.longitude, 0),
    startDate: normalizeDateKey(target.startDate),
    endDate: normalizeDateKey(target.endDate),
    startTime: String(target.startTime || ""),
    endTime: String(target.endTime || ""),
    availabilityLabel: String(target.availabilityLabel || ""),
    sourceContentId: String(target.sourceContentId || ""),
  };
}

/**
 * 입력: 행사 타깃.
 * 출력: 이 타깃을 구분하는 고유 키.
 * 역할: 같은 축제의 다른 회차를 별개로 다룬다. (명세 §11.1)
 * 호출 예시: getFestivalTargetKey(target)
 */
export function getFestivalTargetKey(target) {
  return `${target.eventId}#${target.editionId}`;
}

/**
 * 입력: 위도/경도 두 쌍.
 * 출력: 두 좌표 사이의 대략적인 거리(미터).
 * 역할: GPS 오차 좌표를 걸러내는 판정에만 쓸 근사 거리를 구한다(정밀한 지도 표시용 계산이 아님).
 * 호출 예시: const meters = approximateDistanceMeters(36.35, 127.38, 47.52, 18.96)
 */
export function approximateDistanceMeters(lat1, lng1, lat2, lng2) {
  // 변수 의미: 지구 평균 반지름(미터)입니다.
  const earthRadiusMeters = 6371000;
  const deltaLat = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(deltaLng / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * 입력: 브라우저 Geolocation Position.
 * 출력: 화면 상태에 저장할 위치 객체.
 * 역할: 실측 좌표와 정확도를 추천 기준 위치 형식으로 변환한다. 대전 지역과 너무 먼 좌표는
 *       기기/네트워크 위치추정 오차로 보고 예외를 던져 호출자가 fallback 위치로 처리하게 한다.
 * 호출 예시: state.location = normalizeMeasuredLocation(position)
 */
export function normalizeMeasuredLocation(position) {
  // 브라우저에서 받은 좌표 객체입니다.
  const coordinates = position.coords;

  // 위치 정확도 미터 값입니다.
  const accuracyMeters = toNumber(coordinates.accuracy, 999);

  // 변수 의미: 대전 기준 좌표와의 대략적인 거리입니다.
  const distanceFromDaejeonMeters = approximateDistanceMeters(
    coordinates.latitude,
    coordinates.longitude,
    FALLBACK_LOCATION.lat,
    FALLBACK_LOCATION.lng,
  );
  if (distanceFromDaejeonMeters > PLAUSIBLE_LOCATION_RADIUS_METERS) {
    throw Object.assign(new Error("지금 위치가 대전에서 너무 멀어요. 장소에 도착한 뒤 다시 눌러 주세요."), { code: "far" });
  }

  return {
    lat: coordinates.latitude,
    lng: coordinates.longitude,
    accuracyMeters,
    label: `내 위치 (오차 ${Math.round(accuracyMeters)}m)`,
    measured: true,
  };
}
