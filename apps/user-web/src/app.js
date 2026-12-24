// 사용자 모바일 웹/PWA의 화면 상태, API 호출, 목업 fallback 렌더링을 담당하는 파일입니다.

// GPS 인증 성공 연출(지침서 T2-B)의 DOM 조립 함수입니다.
import { createRewardFx, playRewardFlash } from "./reward-fx.js";
import { detectUiLanguage, formatMessage, getLanguageMeta, SUPPORTED_UI_LANGUAGES, translateText } from "./i18n/index.js";
import { toTraditionalPayload } from "./i18n/traditional.js";
import {
  addPlanItems, applyRoute, createBreakItem, createOwnPlanItem, DAY_PLAN_KEY, findPlanDates, getDayPlan, groupPlanItems, isSamePlace, MEMO_MAX_LENGTH, movePlanItems,
  parseDayPlans, removePlanItem, reorderPlanItems, toPlanItem, updateDayPlan, updatePlanItem,
} from "./day-plan.js";
import {
  createSaveButton, isPlaceSaved, parseSavedPlaces, SAVED_PLACES_KEY, toggleSavedPlace, updateSaveButton,
} from "./saved-places.js";
import {
  createDayPicker, createDayStrip, createIconButton, createSignButton, createStopFacts, listStripDays, shiftDateKey,
} from "./today-plan.js";
import { createAddButton, createPlacePicker, createPlaceRow } from "./place-picker.js";
import {
  createCourseBody, createCrowdPanel, createTaxiCardBody, createWeatherNote, DAY_COURSE_MINUTES, DEFAULT_COURSE_MINUTES,
  getStopTimes, isIndoorFirst,
} from "./tourist-tools.js";
import { createTasteSurvey, getSavedStyles, getStyleCategories } from "./taste-survey.js";
import { createRouteMap } from "./route-map.js";
import { createLeg, createTodayRoute, fillLegText, renderTravelTotals } from "./today-route.js";
import { applyNaverEstimate, buildLegs, getPlanTimes, LEG_STYLES, straightMeters, sumLegs } from "./travel-estimate.js";
import { createRoutePlanner, MAX_ROUTE_PLACES, parseRouteChoice, ROUTE_CHOICE_KEY } from "./route-planner.js";
import { pickNearby, toMinutes, toRouteItems } from "./route-optimizer.js";
import { createReviewPanel, createTaxiEstimate, directionsUrl, externalLink, openKakaoPage } from "./naver-tools.js";
import { createTravelHelpBody, describeVisitInfo, fillAmenities, formatStopHours, TOUR_SITE_SOURCE } from "./travel-help.js";
import {
  createNearbyPanel, createPlaceActivities, createPlaceAmenities, createPlaceDescription, createPlacePhotos, mergePlacePhotos,
  openPhotoViewer,
} from "./place-detail.js";
import { splitSentences } from "./readable-text.js";
import { getExtraTip, getPlaceActivities, pickNearbyPlaces } from "./place-guide.js";
import { createPlaceShortsPanel, openShortsPlayer } from "./place-shorts.js";
import {
  createAwardPanel, createAwardPin, createAwardSection, createAwardTags, filterAwards, getAwardFilters, isAddedShop, isAwardSight,
  isWorthPinning, rankAwardPlaces, readAwards, withAwardPin, withNearSpots,
} from "./award-shops.js";
import { drawSampleReceipt, encodeReceipt, getReceiptProblems, getSampleReceiptLines } from "./receipt-check.js";
import { createShopInfoPanel, createShopSummary, withoutShopAmenities } from "./shop-info.js";
import {
  createOntongPanel, createOntongPin, createOntongTag, filterPayment, getPaymentFilters, readPayments,
  withOntongPin,
} from "./ontong.js";
import {
  createEventBody, describeEvent, findVenuePlace, getEventKey, getVenueName, hasNewEvents, parseSeenEvents, SEEN_EVENTS_KEY, sortEvents, toCityEvent, toEventPlace,
} from "./event-popup.js";
import { createLocationWalker } from "./location-walker.js";
import { createTashuStations } from "./tashu-stations.js";
import { getClusterSize, getClusterZoom, getLandmarkArt, getPinLook, layoutMapPins, PIN_SIZES } from "./map-places.js";
import "./map-companion.js";
import { getPlaceTip } from "./course-themes.js";
import { createGuideTalk } from "./companion-talk.js";
import { FRIENDS_KEY, getWalkingFriends, MAX_FRIENDS, parseFriends, toggleFriend } from "./companion-friends.js";
import {
  filterQuests, groupByBand, isLocalShop, readTravel, stripPlaceName, TRAVEL_BANDS,
} from "./quest-view.js";
import {
  CATEGORY_ART, createCategoryTag, createCategoryTile, createFact, createSavedTile, createSectionTitle, createShortFact,
  createSign,
} from "./pictures.js";
import { createPlaceFinder, dropKnownPlaces } from "./place-finder.js";
import { readShopKind, searchPlaces, suggestPlaces } from "./place-search.js";
import { createPhotoStudio, MAX_PHOTO_CAST } from "./photo-studio/studio.js";
import { buildPlanText, sharePlanText } from "./plan-share.js";
import { syncWins } from "./minigames/rewards.js";

// API 요청이 실패했을 때 화면을 채우는 기본 사용자 정보입니다.
const FALLBACK_USER = {
  nickname: "대전 탐험가",
  // demo | social. demo는 로그인 없이 시작한 사람마다 따로 생기는 체험 계정입니다.
  accountType: "demo",
  // 소셜 사용자만 값이 있습니다. 마이페이지에서만 표시합니다. (명세 §9.4)
  email: "",
  provider: "",
  level: 3,
  xp: 1240,
  nextLevelXp: 1800,
  completedQuestCount: 8,
  badgeCount: 5,
  selectedGgumdoriName: "기본 꿈돌이",
};

// API 요청이 실패했을 때 사용할 기본 위치입니다.
const FALLBACK_LOCATION = {
  lat: 36.3504,
  lng: 127.3845,
  label: "대전광역시청",
  // 실측 GPS 좌표인지 여부입니다. 계획 좌표로는 완료 인증을 할 수 없습니다. (명세 §19)
  measured: false,
};

// 대전 밖에서 앱을 열면 여행이 시작되는 대전역을 기준으로 추천합니다.
const DAEJEON_STATION_LOCATION = {
  lat: 36.3324,
  lng: 127.4342,
  label: "대전역",
  measured: false,
};

// 대전시청에서 이 거리(m)를 넘으면 대전 밖으로 봅니다. 시청에서 가장 먼 시 경계가 약 25km입니다.
const DAEJEON_RADIUS_METERS = 30000;

// 화면 언어 선택을 저장하는 localStorage 키입니다.
const UI_LANGUAGE_KEY = "questbook:user-web:ui-language";

// 퀘스트와 도감이 함께 사용하는 카테고리 이름과 표시 순서입니다.
const CATEGORY_LABELS = {
  all: "전체", default: "기본", family: "꿈씨패밀리", science: "과학", bread: "빵", noodle: "음식",
  nature: "자연", sport: "스포츠", heritage: "역사", culture: "문화",
  market: "시장·쇼핑", tashu: "타슈", spa: "온천", festival: "축제", stay: "숙소", game: "게임",
};

const CATALOG_CATEGORY_LABELS = CATEGORY_LABELS;

// 카테고리 단추의 순서입니다. 여행자가 많이 찾는 먹거리와 시장을 앞에 둡니다. 한 줄에 여섯 개씩 두 줄입니다.
const CATEGORY_ORDER = [
  "all", "bread", "noodle", "market", "nature", "science",
  "heritage", "culture", "festival", "sport", "tashu", "spa",
];

// 좁은 단추에서 두 줄로 넘치는 이름만 짧게 씁니다. 그림이 뜻을 함께 알립니다.
const CATEGORY_TILE_LABELS = { market: "시장", family: "패밀리" };

// 홈 지도와 퀘스트 화면의 카테고리 단추입니다. 카드에도 data-category가 있어 단추만 가리킵니다.
const CATEGORY_TILES = "[data-category-tiles] .category-tile";

// 서버가 알려 주는 세부 장소 종류입니다. 카페는 분류는 그대로 두고 그림만 따로 씁니다.
// 숙소는 볼거리가 아니라서 역사나 문화에 섞지 않습니다. 고르는 단추가 없고 "전체"와 이름 검색에서만 나옵니다.
const PLACE_KINDS = {
  food: { category: "noodle", art: "food", label: "음식" },
  cafe: { category: "noodle", art: "cafe", label: "카페" },
  bread: { category: "bread", art: "bread", label: "빵" },
  market: { category: "market", art: "market", label: "시장·쇼핑" },
  stay: { category: "stay", art: "stay", label: "숙소" },
  sport: { category: "sport", art: "sport", label: "스포츠" },
  festival: { category: "festival", art: "festival", label: "축제" },
  culture: { category: "culture", art: "culture", label: "문화" },
};

const DEFAULT_GGUMDORI_IMAGE = "/assets/ggumdori/default-1.svg";
const DEFAULT_GGUMDORI_ANIMATED_IMAGE = "/assets/ggumdori/default-1.gif";

// 인증 5종의 표시 이름입니다. (명세 §4.3)
const QUEST_TYPE_LABELS = {
  visit: "방문형",
  move: "이동형",
  activity: "활동형",
  spend: "소비형",
  theme: "테마형",
};

// 난이도 3종의 표시 이름입니다. 보상 단계가 아닙니다. (명세 §4.2)
const DIFFICULTY_LABELS = {
  discover: "발견",
  explore: "탐험",
  conquer: "정복",
};

// S05 정렬 기준의 표시 이름입니다. (명세 §10 S05)
const QUEST_SORT_LABELS = {
  recommended: "추천 순",
  distance: "가까운 순",
  duration: "짧은 순",
  reward: "보상 높은 순",
};

// 퀘스트 카드에 쓰는 실내 여부 이름입니다. 섞인 곳은 확실하지 않아 표시하지 않습니다.
const ENVIRONMENT_LABELS = { indoor: "실내", outdoor: "야외" };

// 이동 거리 필터의 그림입니다. 키는 quest-view.js의 TRAVEL_BANDS와 같습니다.
const REACH_SIGNS = { walk: "walk", ride: "bus", far: "taxi" };

// v1 콘텐츠의 카테고리 값을 v2 8종으로 옮기는 표입니다. (명세 §4.1)
const LEGACY_CATEGORY_MAP = {
  downtown: "heritage",
  mobility: "tashu",
  hotspring: "spa",
  food: "noodle",
  nightview: "culture",
};

// 화면 카테고리를 서버의 도감 테마 코드로 옮깁니다. 여기에 없는 기본·꿈씨패밀리는 퀘스트가 없습니다.
const SERVER_THEMES = {
  science: "science", bread: "bread", noodle: "food", nature: "nature", sport: "sport",
  heritage: "downtown", culture: "culture", market: "market", tashu: "mobility", spa: "hotspring", festival: "festival",
};

// 네이버에서 동네 가게를 더 찾을 카테고리입니다. 나머지는 관광공사 자료로 충분합니다.
const SHOP_CATEGORIES = ["noodle", "bread", "market"];

// 현재 서버가 관심사로 저장하는 6개 카테고리입니다.
const INTEREST_CATEGORIES = ["nature", "science", "downtown", "market", "mobility", "nightview"];

// 계획 위치를 빠르게 정할 수 있는 대전 주요 지점입니다.
const PLAN_LOCATION_PRESETS = [
  { label: "대전역", lat: 36.3321, lng: 127.4344 },
  { label: "유성온천역", lat: 36.3538, lng: 127.3412 },
  { label: "국립중앙과학관", lat: 36.3752, lng: 127.3764 },
  { label: "한밭수목원", lat: 36.3664, lng: 127.3881 },
];


// 최상위 화면의 메타데이터입니다. (명세 §7.1)
// icon 값은 Material Symbols 리거처 이름이며 이모지를 쓰지 않습니다. (명세 §3.2)
const VIEW_META = {
  home: {
    title: "홈",
    eyebrow: "QUESTBOOK",
    icon: "home",
    label: "홈",
    description: "현위치·계획 지도와 주변 퀘스트",
    accent: "var(--cat-festival)",
  },
  today: {
    title: "오늘의 계획",
    eyebrow: "TODAY",
    icon: "event",
    label: "오늘의 계획",
    // 폭이 좁은 상단 색인 탭에서만 쓰는 짧은 이름입니다. [국문, 영문]
    tabLabel: ["오늘", "Today"],
    description: "가기로 한 곳과 다녀온 곳",
    accent: "var(--cat-nature)",
  },
  quests: {
    title: "퀘스트",
    eyebrow: "QUEST",
    icon: "explore",
    label: "퀘스트",
    description: "찾기, 진행 중, 완료",
    accent: "var(--cat-science)",
  },
  games: {
    title: "미니 게임",
    eyebrow: "GAME",
    icon: "sports_esports",
    label: "미니 게임",
    tabLabel: ["게임", "Games"],
    description: "대전 이야기가 담긴 미니 게임",
    accent: "var(--cat-bread)",
  },
  collection: {
    title: "도감",
    eyebrow: "COLLECTION",
    icon: "auto_awesome_motion",
    label: "도감",
    tabLabel: ["도감", "Dex"],
    description: "꿈돌이와 연결 뱃지",
    accent: "var(--cat-culture)",
  },
  me: {
    title: "마이페이지",
    eyebrow: "MY PAGE",
    icon: "person",
    label: "마이페이지",
    description: "계정·기록·설정·권한",
    accent: "var(--cat-tashu)",
  },
};

// 상단 색인 탭의 표시 순서입니다. 마이페이지는 무대의 내 정보를 눌러 들어갑니다. (명세 §7.1)
const NAVIGATION_ITEMS = ["home", "quests", "today", "games", "collection"];

// v1 해시를 v2 라우트로 넘겨 주는 표입니다. 설치된 PWA의 북마크를 깨뜨리지 않습니다.
const LEGACY_VIEW_MAP = {
  map: "home",
  adventure: "quests",
  badges: "collection",
  customize: "collection",
  notes: "me",
};

// 화면마다 처음 한 번만 보여 줄 스포트라이트 안내입니다.
// targetSelector가 가리키는 요소만 밝게 남기고 나머지는 어둡게 덮어 게임 튜토리얼처럼 보여 줍니다.
const VIEW_TUTORIAL_TIPS = {
  home: {
    targetSelector: "#home-recommendation-list",
    title: "카드를 옆으로 넘겨 보세요",
    text: "카드를 넘기면 지도가 그곳을 보여 주고, 카드를 누르면 퀘스트를 시작할 수 있어요.",
  },
  today: {
    targetSelector: "#today-date-toggle",
    title: "하루를 수첩에 적기",
    text: "날짜를 고르고 장소를 담으면 일정이 되고, 다녀와서 체크하면 기록이 돼요.",
  },
};

// 도감 상세에서 고를 수 있는 꿈돌이 표정입니다. ggumdori-sprite.js 의 감정 이름과 같습니다.
const EMOTION_OPTIONS = [
  ["happy", "기쁨", "Happy"],
  ["love", "사랑", "Love"],
  ["excited", "신남", "Excited"],
  ["surprised", "놀람", "Surprised"],
  ["sad", "슬픔", "Sad"],
  ["sleepy", "졸림", "Sleepy"],
];

// NAVER Maps JavaScript SDK URL입니다.
const NAVER_MAPS_SDK_URL = "https://oapi.map.naver.com/openapi/v3/maps.js";

// Dynamic Map 기본 줌 레벨입니다.
const NAVER_MAP_DEFAULT_ZOOM = 14;

// 장소 선택 시 사용할 줌 레벨입니다.
const NAVER_MAP_FOCUSED_ZOOM = 16;

// API 실패 시 추천 화면을 채우는 기본 퀘스트 목록입니다.
const FALLBACK_RECOMMENDATIONS = [
  {
    instanceId: "mock-science-001",
    questId: "quest-science-001",
    placeName: "국립중앙과학관",
    roadAddress: "대전광역시 유성구 대덕대로 481",
    category: "science",
    difficulty: "explore",
    questType: "visit",
    distanceMeters: 1800,
    estimatedMinutes: 45,
    questTitle: "과학 키워드 3개 수집",
    questDescription: "전시관을 둘러본 뒤 기억에 남는 과학 키워드 3개를 수첩에 남깁니다.",
    rewardXp: 160,
    badgeName: "과학 탐험가",
    rewardPair: {
      badgeName: "과학 탐험가",
      badgeImageRef: "/assets/badge/badge_science_lv1_64.png",
      ggumdoriId: "science-1",
      ggumdoriName: "연구원 꿈돌이",
      ggumdoriStillImageRef: "/assets/ggumdori/science_lv1_128.png",
    },
    verificationType: "위치 인증",
    score: 94,
    status: "recommended",
  },
  {
    instanceId: "mock-market-001",
    questId: "quest-bread-001",
    placeName: "성심당 본점 거리",
    roadAddress: "대전광역시 중구 대종로480번길 15",
    category: "bread",
    difficulty: "discover",
    questType: "spend",
    distanceMeters: 3200,
    estimatedMinutes: 30,
    questTitle: "원도심 빵지순례",
    questDescription: "중앙로 주변 상권을 걸으며 대표 메뉴나 간판을 사진으로 기록합니다.",
    rewardXp: 140,
    badgeName: "빵지순례자",
    rewardPair: {
      badgeName: "빵지순례자",
      badgeImageRef: "/assets/badge/badge_bread_lv1_64.png",
      ggumdoriId: "market-2",
      ggumdoriName: "빵집 꿈돌이",
      ggumdoriStillImageRef: "/assets/ggumdori/shopping_lv2_128.png",
    },
    verificationType: "영수증 인증",
    score: 88,
    status: "recommended",
  },
  {
    instanceId: "mock-nature-001",
    questId: "quest-nature-001",
    placeName: "한밭수목원",
    roadAddress: "대전광역시 서구 둔산대로 169",
    category: "nature",
    difficulty: "discover",
    questType: "visit",
    distanceMeters: 900,
    estimatedMinutes: 25,
    questTitle: "초록 탐험 루트",
    questDescription: "수목원 산책로에서 오늘 본 식물이나 풍경을 한 줄 메모로 남깁니다.",
    rewardXp: 120,
    badgeName: "초록 탐험가",
    rewardPair: {
      badgeName: "초록 탐험가",
      badgeImageRef: "/assets/badge/badge_nature_lv1_64.png",
      ggumdoriId: "nature-2",
      ggumdoriName: "산책 꿈돌이",
      ggumdoriStillImageRef: "/assets/ggumdori/nature_lv2_128.png",
    },
    verificationType: "위치 인증",
    score: 91,
    status: "accepted",
    startedAt: "2026-09-10T09:20:00+09:00",
  },
  {
    instanceId: "mock-night-001",
    questId: "quest-culture-001",
    placeName: "엑스포다리",
    roadAddress: "대전광역시 유성구 대덕대로 480",
    category: "culture",
    difficulty: "explore",
    questType: "activity",
    distanceMeters: 2400,
    estimatedMinutes: 40,
    questTitle: "대전 야경 수집",
    questDescription: "해가 진 뒤 엑스포다리 주변 야경을 감상하고 방문 기록을 남깁니다.",
    rewardXp: 150,
    badgeName: "전망 수집가",
    rewardPair: {
      badgeName: "전망 수집가",
      badgeImageRef: "/assets/badge/badge_culture_lv1_64.png",
      ggumdoriId: "culture-2",
      ggumdoriName: "문화 꿈돌이",
      ggumdoriStillImageRef: "/assets/ggumdori/culture_lv2_128.png",
    },
    verificationType: "사진 인증",
    score: 83,
    status: "recommended",
  },
  {
    instanceId: "mock-festival-001",
    questId: "quest-festival-common",
    placeName: "대전 축제 현장",
    roadAddress: "대전광역시 유성구 온천북로 33",
    category: "festival",
    difficulty: "conquer",
    questType: "visit",
    distanceMeters: 2100,
    estimatedMinutes: 90,
    questTitle: "대전 축제에 참여하기",
    questDescription: "참여 가능한 행사 중 하나를 골라 현장에서 방문을 인증합니다.",
    rewardXp: 220,
    badgeName: "축제 참여자",
    rewardPair: {
      badgeName: "축제 참여자",
      badgeImageRef: "/assets/badge/badge_festival_lv1_64.png",
      ggumdoriId: "festival-1",
      ggumdoriName: "축제 꿈돌이",
      ggumdoriStillImageRef: "/assets/ggumdori/nature_lv1_128.png",
    },
    verificationType: "위치 인증",
    score: 96,
    status: "recommended",
    // 공통 축제 퀘스트는 목록에서 카드 하나로만 보여 줍니다. (명세 §11.1)
    isCommonFestival: true,
    festivalTargetCount: 3,
    availableFrom: "2026-09-01",
    availableUntil: "2026-10-31",
    // 신뢰 가능한 운영시간입니다. 이 범위 안일 때만 지금 참여 가능이 뜹니다. (명세 §6.5)
    startTime: "10:00",
    endTime: "21:00",
    // 실제 수행할 수 있는 행사 회차입니다. 사용자가 하나를 고릅니다. (명세 §11.1, §16.2)
    festivalTargets: [
      {
        eventId: "event-beer",
        editionId: "2026-01",
        title: "유성 맥주축제 2026",
        venueName: "유성온천공원",
        roadAddress: "대전광역시 유성구 온천북로 33",
        latitude: 36.3546,
        longitude: 127.3421,
        startDate: "2026-09-04",
        endDate: "2026-09-13",
        startTime: "16:00",
        endTime: "22:00",
        availabilityLabel: "오늘 개최 중",
        sourceContentId: "tour-1001",
      },
      {
        eventId: "event-bread",
        editionId: "2026-01",
        title: "대전 빵축제 2026",
        venueName: "옛 충남도청사",
        roadAddress: "대전광역시 중구 중앙로 101",
        latitude: 36.3283,
        longitude: 127.4275,
        startDate: "2026-10-17",
        endDate: "2026-10-19",
        startTime: "10:00",
        endTime: "18:00",
        availabilityLabel: "예정",
        sourceContentId: "tour-1002",
      },
      {
        eventId: "event-science",
        editionId: "2026-01",
        title: "대전 사이언스 페스티벌",
        venueName: "엑스포과학공원",
        roadAddress: "대전광역시 유성구 대덕대로 480",
        latitude: 36.3745,
        longitude: 127.3865,
        startDate: "2026-09-08",
        endDate: "2026-09-20",
        startTime: "10:00",
        endTime: "20:00",
        availabilityLabel: "오늘 개최 중",
        sourceContentId: "tour-1003",
      },
    ],
  },
  {
    instanceId: "mock-festival-002",
    questId: "quest-festival-hotspring",
    placeName: "유성온천 축제 거리",
    roadAddress: "대전광역시 유성구 봉명동 546",
    category: "festival",
    difficulty: "explore",
    questType: "visit",
    distanceMeters: 2600,
    estimatedMinutes: 60,
    questTitle: "유성온천 축제 즐기기",
    questDescription: "축제 기간 중 현장을 방문하고 방문 기록을 남깁니다.",
    rewardXp: 180,
    badgeName: "온천 축제 참가자",
    rewardPair: {
      badgeName: "온천 축제 참가자",
      badgeImageRef: "/assets/badge/badge_festival_lv2_64.png",
      ggumdoriId: "festival-2",
      ggumdoriName: "온천 꿈돌이",
      ggumdoriStillImageRef: "/assets/ggumdori/festival_lv2_128.png",
    },
    verificationType: "위치 인증",
    score: 72,
    status: "recommended",
    // 이미 끝난 회차입니다. 목록에서 행사 종료로 구분됩니다. (명세 §10 S05)
    availableFrom: "2026-05-16",
    availableUntil: "2026-05-24",
  },
];

const FALLBACK_BADGES = [
  { name: "초록 탐험가", category: "nature", tier: 2, progressXp: 420, requiredXp: 500, earnedAt: "2026-06-24" },
  { name: "과학 탐험가", category: "science", tier: 1, progressXp: 260, requiredXp: 300, earnedAt: "2026-06-23" },
  { name: "대전 워커", category: "downtown", tier: 1, progressXp: 180, requiredXp: 300, earnedAt: null },
  { name: "빵지순례자", category: "market", tier: 2, progressXp: 540, requiredXp: 600, earnedAt: "2026-06-22" },
  { name: "타슈 라이더", category: "mobility", tier: 1, progressXp: 90, requiredXp: 250, earnedAt: null },
  { name: "전망 수집가", category: "nightview", tier: 1, progressXp: 210, requiredXp: 300, earnedAt: "2026-06-21" },
];

// API 실패 시 수첩 화면을 채우는 기본 기록 목록입니다.
const FALLBACK_NOTES = [
  {
    id: "mock-note-001",
    title: "한밭수목원 산책 완료",
    placeName: "한밭수목원",
    createdAt: "2026-06-24T10:40:00+09:00",
    earnedXp: 120,
    badges: ["초록 탐험가"],
    memo: "습지원 근처에서 오늘의 산책 기록을 남겼습니다.",
  },
  {
    id: "mock-note-002",
    title: "중앙로 상권 방문",
    placeName: "중앙로",
    createdAt: "2026-06-23T16:20:00+09:00",
    earnedXp: 140,
    badges: ["빵지순례자", "대전 워커"],
    memo: "원도심 골목과 지역 상점을 함께 둘러봤습니다.",
  },
  {
    id: "mock-note-003",
    title: "엑스포다리 야경 감상",
    placeName: "엑스포다리",
    createdAt: "2026-06-21T20:10:00+09:00",
    earnedXp: 150,
    badges: ["전망 수집가"],
    memo: "야간 시간대 퀘스트 완료 기록입니다.",
  },
];

// API 실패 시 꿈돌이 도감 화면을 채우는 기본 항목입니다.
const FALLBACK_GGUMDORI = [
  { id: "nature-1", name: "기본 꿈돌이", themeCategory: "nature", unlocked: true, condition: "기본 지급", imageRef: "/assets/ggumdori/nature_lv1_128.png" },
  { id: "science-1", name: "안경 꿈돌이", themeCategory: "science", unlocked: true, condition: "science Lv.1", imageRef: "/assets/ggumdori/science_lv1_128.png" },
  { id: "science-2", name: "플라스크 꿈돌이", themeCategory: "science", unlocked: false, condition: "science Lv.2", imageRef: "/assets/ggumdori/science_lv2_128.png" },
  { id: "market-2", name: "제빵 꿈돌이", themeCategory: "market", unlocked: true, condition: "market Lv.2", imageRef: "/assets/ggumdori/shopping_lv2_128.png" },
  { id: "nature-2", name: "숲 탐험 꿈돌이", themeCategory: "nature", unlocked: true, condition: "nature Lv.2", imageRef: "/assets/ggumdori/nature_lv2_128.png" },
  { id: "tashu-1", name: "타슈 꿈돌이", themeCategory: "tashu", unlocked: false, condition: "타슈 대여소 방문", imageRef: "/assets/ggumdori/tashu_lv1_128.png" },
  { id: "festival-2", name: "온천 꿈돌이", themeCategory: "festival", unlocked: false, condition: "유성온천 방문", imageRef: "/assets/ggumdori/festival_lv2_128.png" },
];

// 브라우저에 저장할 퀘스트 상태 키입니다.
const QUEST_STATUS_KEY = "questbook:user-web:quest-status";

// 브라우저에 저장할 선택 꿈돌이 키입니다.
const SELECTED_GGUMDORI_KEY = "questbook:user-web:selected-ggumdori";

// 계획 모드에서 사용자가 지도에서 골라 담은 퀘스트 목록을 저장하는 키입니다(1단계: 로컬
// 상태만, 서버 저장 없음). 경로/드래그 정렬은 다음 단계에서 추가한다.
const PLANNED_QUEST_LIST_KEY = "questbook:user-web:planned-quest-list";

/**
 * 입력: 없음.
 * 출력: 날짜별 하루 계획.
 * 역할: 저장된 계획을 읽고, 날짜 없이 담아 두던 예전 계획 목록은 오늘 계획으로 한 번만 옮긴다.
 * 호출 예시: const plans = readDayPlans()
 */
function readDayPlans() {
  const plans = parseDayPlans(readStorageValue(DAY_PLAN_KEY));
  let legacyItems = [];
  try {
    legacyItems = JSON.parse(readStorageValue(PLANNED_QUEST_LIST_KEY) || "[]");
  } catch (error) {
    legacyItems = [];
  }
  if (!Array.isArray(legacyItems) || legacyItems.length === 0) {
    return plans;
  }
  const migrated = addPlanItems(plans, toKstDateKey(new Date()), legacyItems.filter((item) => item?.instanceId).map(toPlanItem));
  writeStorageValue(DAY_PLAN_KEY, JSON.stringify(migrated));
  removeStorageValue(PLANNED_QUEST_LIST_KEY);
  return migrated;
}

// "어제 못 간 곳" 안내를 닫은 날짜를 저장하는 키입니다.
const LATE_DISMISSED_KEY = "questbook:user-web:late-dismissed";

// 마이페이지의 앱 설정 전체를 저장하는 키입니다. (명세 §10 S12)
const APP_SETTINGS_KEY = "questbook:user-web:app-settings";

// 마이페이지의 모션 줄이기 설정을 저장하는 키입니다.
const REDUCED_MOTION_KEY = "questbook:user-web:reduced-motion";

// 첫 안내(스포트라이트 튜토리얼)를 이미 본 화면 id 목록을 저장하는 키입니다.
const VIEW_TUTORIAL_DISMISSED_KEY = "questbook:user-web:view-tutorial-dismissed";

// 브라우저에 저장할 baseline access token 키입니다.
const ACCESS_TOKEN_KEY = "questbook:user-web:access-token";

// 브라우저 세션에 저장할 OAuth callback nonce 키입니다.
const OAUTH_NONCE_KEY = "questbook:user-web:oauth-nonce";

// 새 서비스워커로 넘어가며 이미 새로고침을 걸었는지 표시합니다. (명세 §14.1)
let swReloading = false;

// 꿈돌이와 사진 찍기 화면입니다. 촬영·편집 상태와 카메라는 이 안에서만 다룹니다. (명세 §10 S11)
const photoStudio = createPhotoStudio({
  root: select("#photo-sheet"),
  getCharacter: getPhotoCharacter,
  setImageSource: setGgumdoriImageSource,
  openPicker: () => openGgumdoriPickerSheet("add"),
  message,
  isMotionReduced: () => state.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches,
});

// 공통 축제에서 고른 행사 타깃을 기억하는 키입니다. (명세 §11.1)
const FESTIVAL_SELECTION_KEY = "questbook:user-web:festival-selection";

// 실제 방문한 행사 회차 기록 키입니다. 중복 기록을 막는 데 씁니다. (명세 §11.1)
const FESTIVAL_VISIT_KEY = "questbook:user-web:festival-visits";

// 마지막 계획 위치와 날짜를 복원하는 키입니다. (명세 §6.3)
const PLAN_CONTEXT_KEY = "questbook:user-web:plan-context";

// 서버가 발급한 게스트 ID 키입니다. 이 값으로 같은 기기가 자기 체험 계정으로 돌아옵니다. (명세 §9.3)
// 값을 아는 사람은 그 계정에 들어갈 수 있으므로 화면이나 로그에 남기지 않습니다.
const GUEST_ID_KEY = "questbook:user-web:guest-id";

// 서버가 새 체험 계정에 붙여 두는 닉네임입니다. 아직 이름을 정하지 않았다는 뜻입니다.
const DEFAULT_GUEST_NICKNAME = "꼬마 탐험가";

// 소셜 연결 중 보관하는 게스트 토큰 키입니다. 연결이 성공해야만 버립니다. (명세 §9.3)
const GUEST_TOKEN_KEY = "questbook:user-web:guest-token";

// 이번 OAuth 왕복이 신규 로그인인지 게스트 승계인지 기억하는 세션 키입니다. (명세 §9.3)
const OAUTH_INTENT_KEY = "questbook:user-web:oauth-intent";

// 닉네임 자동 추천에 쓰는 조각입니다. 중복을 허용하므로 확인 API를 부르지 않습니다. (명세 §9.4)
const NICKNAME_PREFIXES = ["씩씩한", "느긋한", "호기심 많은", "부지런한", "용감한", "다정한", "엉뚱한", "꼼꼼한"];
const NICKNAME_NOUNS = ["꿈돌이", "탐험가", "기록가", "산책러", "미식가", "수집가", "여행자", "모험가"];
// NICKNAME_PREFIXES/NICKNAME_NOUNS와 같은 순서로 대응하는 영문 닉네임 조각입니다.
// 조합이 랜덤이라 applyUiLanguage()의 문자열 정확 일치로는 못 잡아, suggestNickname()이
// 뽑을 때 인덱스를 맞춰 직접 영문/국문 중 하나를 고른다.
const NICKNAME_PREFIXES_EN = ["Brave", "Easygoing", "Curious", "Diligent", "Bold", "Kind", "Quirky", "Meticulous"];
const NICKNAME_NOUNS_EN = ["Dreamdol", "Explorer", "Recorder", "Stroller", "Foodie", "Collector", "Traveler", "Adventurer"];

// 사진 증빙 기본 업로드 제한 바이트 값입니다.
const DEFAULT_EVIDENCE_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// 백엔드 없이 배포한 디자인 초안을 바로 확인할 때 사용하는 명시적 미리보기 모드입니다.
const IS_DESIGN_PREVIEW = new URLSearchParams(window.location.search).has("prototype");

// 심사하는 사람에게만 알린 주소(?review=코드)로 들어왔을 때의 코드입니다.
const REVIEW_CODE = new URLSearchParams(window.location.search).get("review") || "";

// 정적 Sites 배포에서는 별도 앱 API 없이 로컬 체험 세션을 사용한다.
const IS_HOSTED_STATIC_PREVIEW = window.location.hostname.endsWith(".chatgpt.site");
// 수첩 기록 제목의 최대 글자 수입니다.
const NOTE_ENTRY_TITLE_MAX_LENGTH = 100;

// 수첩 기록 본문의 최대 글자 수입니다.
const NOTE_ENTRY_BODY_MAX_LENGTH = 2000;

// 화면 전체의 현재 상태입니다.
const state = {
  apiHealthy: false,
  activeView: readInitialView(),
  // 뒤로가기 버튼이 돌아갈 이전 화면 스택입니다. 최근 방문이 배열 끝입니다.
  viewHistory: [],
  // 시작 화면 로딩이 끝나 TAP TO START로 바뀌었는지 여부입니다.
  startScreenReady: false,
  dataSource: "fallback",
  recommendationMeta: {
    sourceStatus: "fallback:not_loaded",
    cacheHit: false,
    attribution: "관광정보 제공: 한국관광공사(TourAPI)",
    fetchedAt: "",
    expiresAt: "",
  },
  // 지도와 퀘스트 목록에서 함께 고른 카테고리입니다. 비어 있으면 전체입니다.
  selectedCategories: [],
  currentCategories: [],
  plannedCategories: [],
  location: { ...FALLBACK_LOCATION },
  user: { ...FALLBACK_USER },
  userLoadState: "idle",
  plannedLocation: {
    ...FALLBACK_LOCATION,
    label: translateText("계획 위치를 설정해주세요", readStoredUiLanguage()),
  },
  recommendations: [...FALLBACK_RECOMMENDATIONS],
  preference: { categories: [], categoriesSetAt: "", isConfigured: false },
  interestDraft: [],
  interestMessage: "",
  attractions: [],
  // 관심 관광지를 한 번에 보여줄 개수입니다.
  attractionLimit: 5,
  attractionMessage: "",
  authProviders: { naver: false, google: false },
  sessionVersion: 0,
  // 하단 안내 문구를 감추는 타이머입니다.
  statusTimer: 0,
  // 닉네임 중복 저장을 막는 현재 세션의 처리 상태입니다.
  nicknamePending: false,
  requestVersions: {
    recommendation: 0, user: 0, preference: 0, attraction: 0, badges: 0, notes: 0, ggumdori: 0,
    mapPlaces: 0, nearbyShops: 0, mapQuest: 0, events: 0,
  },

  badges: [...FALLBACK_BADGES],
  notes: [...FALLBACK_NOTES],
  notesSource: "fallback",
  notePhotos: {},
  noteDrafts: {},
  ggumdori: [...FALLBACK_GGUMDORI],
  questStatuses: readStoredQuestStatuses(),
  pendingQuestActions: {},
  evidenceUploads: {},
  // 서버에 켜져 있는 인증 기능입니다. 영수증 확인이 꺼져 있으면 소비 퀘스트도 위치만 봅니다.
  receiptCheckReady: false,
  photoUploadReady: false,
  actionDialog: null,
  selectedGgumdoriId: readSelectedGgumdoriId(),
  // 드로어를 열기 직전에 포커스가 있던 요소입니다. 닫을 때 되돌립니다.
  drawerReturnFocus: null,
  // history.back() 을 이미 요청했는지 표시합니다. 중복 되감기를 막습니다.
  drawerClosing: false,
  // 마이페이지의 모션 줄이기 설정입니다. (명세 §12)
  reducedMotion: readAppSettings().reducedMotion,
  // 모험 중 화면의 정렬 기준입니다. (명세 §10 S04)
  adventureSort: "distance",
  // 사용자가 정렬을 직접 고른 적이 있는지 여부입니다. 고르기 전에는 위치 권한에 따라 기본값이 정해집니다. (명세 §10 S04)
  adventureSortPinned: false,
  // 공용 퀘스트 상세 시트가 보여 주는 퀘스트입니다. "" 이면 닫힘입니다. (명세 §10 S06)
  questSheetId: "",
  // 시트 안에서 알릴 안내 문구입니다.
  questSheetMessage: "",
  // Clipboard API 실패 시 사용자가 직접 선택해 복사할 텍스트입니다.
  questSheetFallbackText: "",
  // 시트를 열기 직전에 포커스가 있던 요소입니다.
  questSheetReturnFocus: null,
  // 관광지 상세 모달 상태입니다. null이면 닫힘입니다.
  placeDetailSheet: null,
  // 장소와 언어마다 받아 둔 소개와 이용 정보입니다. 받는 동안은 "loading"입니다.
  placeDetails: {},
  // 음성 안내(Web Speech API)로 읽고 있는 장소 ID입니다. ""이면 읽지 않습니다.
  voicePlaceId: "",
  // 지금 읽는 안내의 번호입니다. 앞서 멈춘 안내의 끝 알림이 새 안내를 끄지 않게 합니다.
  voiceRun: 0,
  // 관광지 상세 모달을 열기 직전에 포커스가 있던 요소입니다.
  placeDetailReturnFocus: null,
  // 화면 전체 표시 언어입니다. 국문·영문·일문·중문 간체를 지원합니다. 드로어 상단 드롭다운에서 바꿉니다.
  uiLanguage: readStoredUiLanguage(),
  // S12 앱 설정입니다. 소리·진동·알림·모션. (명세 §10 S12)
  appSettings: readAppSettings(),
  // 설정 영역에 알릴 문구입니다.
  settingsMessage: "",
  // 위치·카메라·알림 권한 상태입니다. 표시만 하고 여기서 요청하지 않습니다. (명세 §10 S12)
  permissionStates: { location: "unknown", camera: "unknown", notification: "unknown" },
  // S13 모험 기록 화면 상태입니다. 마이페이지에서만 엽니다. (명세 §10 S13)
  recordSheetOpen: false,
  recordDetailId: "",
  recordMessage: "",
  recordReturnFocus: null,
  // S11 꿈돌이 2D 촬영 상태입니다. (명세 §10 S11)
  // 공통 축제에서 고른 행사 타깃입니다. instanceId -> targetKey. (명세 §11.1)
  selectedFestivalTargets: readFestivalSelections(),
  // 실제 방문한 행사 회차 기록입니다. (명세 §11.1, §11.2)
  festivalVisits: readFestivalVisits(),
  // 날씨 상태입니다. 값이 없으면 임의로 채우지 않습니다. (명세 §6.4)
  weather: {
    status: "idle",
    temperatureC: null,
    precipitationProbability: null,
    condition: "",
    hourly: [],
    outdoorNote: "",
    situation: "",
    unavailable: false,
    cacheKey: "",
  },
  // S14 날씨 상세 시트가 열려 있는지 여부입니다. (명세 §10 S14)
  weatherSheetOpen: false,
  // S15 계획 위치·날짜 시트가 열려 있는지 여부입니다. (명세 §10 S15)
  planSheetOpen: false,
  // 장소 검색 창의 쓰임입니다. base 추천받을 기준 장소 | wish 가고 싶은 곳.
  placeFinderMode: "wish",
  // 열려 있는 장소 검색 창의 결과를 다시 그리는 함수입니다. 닫혀 있으면 null입니다.
  refreshPlaceFinder: null,
  // S02 계정 설정 단계입니다. consent | nickname. (명세 §10 S02)
  accountStep: "consent",
  // 닉네임 입력 칸의 현재 값입니다. (명세 §9.4)
  nicknameDraft: "",
  // 지금 nicknameDraft가 suggestNickname()이 뽑아 둔 제안값 그대로인지 추적하는 인덱스입니다.
  // 사용자가 직접 입력칸을 고치면 null로 지워, 언어 토글이 사용자가 입력한 커스텀 닉네임을
  // 건드리지 않게 합니다. 제안값 그대로일 때만 언어 토글 시 같은 조합을 다른 언어로 다시 조립합니다.
  nicknameSuggestionIndices: null,
  // 소셜 연결(승계) 진행 상태입니다. idle | pending | failed. (명세 §9.3)
  accountLinkState: "idle",
  // 마이페이지 계정 영역에 알릴 문구입니다.
  accountMessage: "",
  // S09 도감 페이지입니다. 전체 수는 서버값을 그대로 씁니다. (명세 §5.2, §16.3)
  catalog: { earnedCount: 0, totalCount: 0, entries: [], nextCursor: "" },
  // S09 도감 검색어입니다. 꿈돌이와 퀘스트를 함께 찾습니다. (명세 §10 S09)
  catalogSearch: "",
  // S09 획득 상태 필터입니다. all | earned | locked. (명세 §10 S09)
  catalogStatusFilter: "all",
  // S09 카테고리 필터입니다. (명세 §10 S09)
  catalogCategory: "all",
  // S10 도감 상세 시트가 보여 주는 꿈돌이입니다. "" 이면 닫힘입니다. (명세 §10 S10)
  catalogSheetId: "",
  // 도감 상세에서 알릴 안내 문구입니다.
  catalogMessage: "",
  // 도감 시트를 열기 직전에 포커스가 있던 요소입니다.
  catalogSheetReturnFocus: null,
  // 도감 상단 "사진 찍기"로 연 꿈돌이 선택 시트가 열려 있는지 여부입니다.
  ggumdoriPickerOpen: false,
  // 꿈돌이 선택 시트를 열기 직전에 포커스가 있던 요소입니다.
  ggumdoriPickerReturnFocus: null,
  // 선택 시트가 새로 찍기("new")인지, 찍고 있는 화면에 더하기("add")인지입니다.
  ggumdoriPickerMode: "new",
  // 선택 시트에서 지금까지 고른 꿈돌이 식별자입니다. 고른 순서대로 무대에 섭니다.
  ggumdoriPickerSelection: [],
  // 홈의 "캐릭터 바꾸기" 시트가 열려 있는지와 닫은 뒤 포커스를 되돌릴 요소입니다.
  isCharacterSheetOpen: false,
  // 캐릭터 시트에서 고르는 대상입니다. leader(대표) | friends(함께 걷는 친구)
  characterSheetMode: "leader",
  friendIds: parseFriends(readStorageValue(FRIENDS_KEY)),
  characterSheetReturnFocus: null,
  // 대표 캐릭터 저장이 끝나기 전에 다시 누르지 못하게 막습니다.
  isSavingCharacter: false,
  // 지도에서 내 캐릭터가 걸어간 자리입니다. 화면 표시에만 쓰고 저장하지 않습니다.
  walkPosition: null,
  // 퀘스트 화면의 묶음입니다. find 찾기 | active 진행 중 | done 완료. 옛 "모험 중" 주소는 진행 중을 엽니다.
  questSegment: window.location.hash === "#view-adventure" ? "active" : "find",
  // S05 필터입니다. 묶음마다 여러 개를 고를 수 있고, 비어 있으면 전체입니다.
  // 이동 구간 필터입니다. 값은 quest-view.js의 구간 key입니다.
  questsReach: [],
  // 실내·야외 필터입니다. indoor | outdoor.
  questsEnvironment: [],
  // 동네 가게와 시장만 볼지 여부입니다.
  isLocalOnly: false,
  // S05 필터 시트가 열려 있는지 여부입니다.
  isFilterSheetOpen: false,
  // S05 난이도 필터입니다. 비어 있으면 전체입니다. (명세 §4.2, §10 S05)
  questsDifficulty: [],
  // 쓸 수 있는 결제 수단 필터입니다. 비어 있으면 전체이고 값은 ontong.js가 정합니다.
  questsPayment: [],
  // 고른 추천·인증(대전시 추천, 백년가게 등)과 그 가게 목록을 펼쳤는지입니다.
  questsAward: [],
  openAwardLists: [],
  // S05 정렬 기준입니다. (명세 §10 S05)
  questsSort: "recommended",
  // 네트워크 연결 상태입니다. 오프라인이면 목록 위에 알립니다. (명세 §10 S05, §13.2)
  isOnline: typeof navigator === "undefined" || navigator.onLine !== false,
  // 탐색 컨텍스트입니다. 현위치와 계획 모드를 명시적으로 구분합니다. (명세 §6.1)
  explorationMode: "current",
  plannedDate: "",
  // 직접 그린 날짜 필드(buildDateField)의 펼침 상태입니다. ""면 닫혀 있고, "plan"/"home"처럼
  // 필드 식별자가 들어가면 그 필드의 달력 팝오버가 열려 있는 것입니다.
  activeDatePickerField: "",
  // 열린 달력 팝오버가 보여주는 달입니다("YYYY-MM"). 월 이동 버튼을 누르면 바뀝니다.
  datePickerViewMonth: "",
  // 날짜별 계획과 기록입니다. "오늘" 탭과 계획 모드의 일정이 같은 목록을 씁니다.
  dayPlans: readDayPlans(),
  // "오늘" 탭에서 펼쳐 둔 날짜입니다. 비어 있으면 오늘입니다.
  todayViewDate: "",
  // "오늘" 탭에서 보는 것입니다. 일정("list"), 지도("map"), 저장한 곳("saved").
  todayMode: "list",
  // 하트로 저장한 가고 싶은 곳입니다. 최근에 저장한 곳이 앞에 옵니다.
  savedPlaces: parseSavedPlaces(readStorageValue(SAVED_PLACES_KEY)),
  // 저장한 곳 목록에서 함께 고른 카테고리입니다. 비어 있으면 전체입니다.
  savedCategories: [],
  // 홈 지도에서 저장한 곳만 보는 중인지 여부입니다.
  isSavedOnly: false,
  // 열려 있는 장소 넣기 시트의 목록을 다시 그리는 함수입니다. 닫혀 있으면 null입니다.
  refreshPlacePicker: null,
  // 장소 넣기, 날짜 고르기 시트를 연 단추입니다. 닫으면 이리로 초점을 돌려줍니다.
  planSheetsReturnFocus: null,
  // 순서를 바꾸고 빼는 중인지 여부입니다.
  isTodayEditing: false,
  // "오늘" 탭의 날짜 줄을 펼쳤는지입니다.
  isTodayDateOpen: false,
  // 펼친 줄입니다. ""이면 아무것도 펼치지 않습니다.
  todayOpenId: "",
  // 반나절 코스 시트입니다. null이면 닫힘입니다.
  courseSheet: null,
  // 취향 조사 화면의 상태입니다. 닫혀 있으면 null입니다.
  tasteSurvey: null,
  // 코스에서 연 퀘스트 상세를 닫으면 코스로 돌아갈지 여부입니다.
  returnToCourse: false,
  // 기사님께 보여 줄 카드의 장소입니다. null이면 닫힘입니다.
  taxiCard: null,
  isTravelHelpOpen: false,
  // 열려 있는 코스 고르기 시트 { dateKey, source, refresh }입니다. 닫혀 있으면 null입니다.
  routePlanner: null,
  // 장소별 혼잡 예보입니다. contentId -> 응답 또는 "loading".
  crowdForecasts: {},
  // 장소별 네이버 블로그 후기입니다. contentId -> 응답 또는 "loading".
  naverReviews: {},
  // 장소마다의 카카오맵 페이지 응답입니다.
  kakaoPages: {},
  // 장소 contentId별 사진 목록입니다. 대표 사진은 추천 항목에 들어 있습니다.
  placePhotos: {},
  // 장소 contentId별 유튜브 쇼츠 응답입니다.
  placeShorts: {},
  // 계획한 장소 사이의 택시 예상입니다. 이동 key -> { requestedAt, response }.
  travelEstimates: {},
  // 지도에 "검색 결과"를 보여줄지 "내 일정"만 보여줄지입니다. "내 일정"으로 전환하기
  // 전의 지도 중심/줌을 mapViewModeSavedView에 잠깐 저장해 뒀다가, 되돌아갈 때 복원한다.
  mapViewMode: "search",
  mapViewModeSavedView: null,
  selectedMapInstanceId: FALLBACK_RECOMMENDATIONS[0]?.instanceId || "",
  accessToken: readStorageValue(ACCESS_TOKEN_KEY) || (IS_DESIGN_PREVIEW ? "design-preview" : ""),
  naverMapConfigured: false,
  naverMapConfig: {
    keyId: "",
    dynamicMapConfigured: false,
    restApiConfigured: false,
  },
  naverMapLoadState: "idle",
  naverMapSdkPromise: null,
  naverMapInstance: null,
  naverMapMarkers: [],
  // 추천 반경 밖에도 그릴 대전 전체 장소입니다. key는 받아 온 세션과 언어, retryAt은 실패 후 다시 받을 시각입니다.
  mapPlaces: [],
  // 지금 열리거나 곧 시작하는 대전 축제·행사입니다.
  events: [],
  isEventSheetOpen: false,
  // 추천 위치의 동네에서 네이버로 찾은 가게입니다. 약관에 따라 저장하지 않고 화면에 있는 동안만 둡니다.
  nearbyShops: [],
  mapPlacesKey: "",
  mapPlacesRetryAt: 0,
  naverPositionMarker: null,
  naverPositionMarkerKey: "",
  naverPlanningMarker: null,
  // 지도를 마지막으로 센터링한 기준 좌표입니다. 모달 열고 닫기 등 위치 변경과 무관한
  // 재렌더링에서는 이 값이 그대로라 사용자가 손으로 옮겨 둔 지도 위치를 건드리지 않습니다.
  naverMapCenteredLocation: null,
};

/**
 * 입력: CSS 선택자 문자열.
 * 출력: 일치하는 HTMLElement 또는 null.
 * 역할: DOM 요소 조회를 한 곳에서 처리한다.
 * 호출 예시: select("#profile-panel")
 */
function select(selector) {
  return document.querySelector(selector);
}

/**
 * 입력: HTML 태그명, 클래스명, 텍스트.
 * 출력: 생성된 HTMLElement.
 * 역할: API 문자열을 textContent로 넣어 안전하게 DOM을 만든다.
 * 호출 예시: createElement("p", "empty-message", "표시할 내용이 없습니다.")
 */
function createElement(tagName, className = "", text = "") {
  // 화면에 추가할 새 DOM 요소입니다.
  const element = document.createElement(tagName);

  if (className) {
    element.className = className;
  }

  if (text) {
    element.textContent = text;
  }

  return element;
}

/**
 * 입력: HTML 문자열처럼 쓰일 수 있는 값.
 * 출력: 이스케이프된 안전한 문자열.
 * 역할: NAVER Maps HTML 마커에 API 문자열을 넣기 전에 안전하게 변환한다.
 * 호출 예시: const safeName = escapeHtml(place.placeName)
 */
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * 입력: ID 접두사 문자열.
 * 출력: 클라이언트에서만 쓰는 임시 ID.
 * 역할: 비보안 컨텍스트에서도 화면 렌더링용 식별자를 안전하게 만든다.
 * 호출 예시: createClientId("note")
 */
function createClientId(prefix = "generated") {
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
 * 입력: localStorage 키.
 * 출력: 저장된 문자열 또는 null.
 * 역할: 저장소 접근이 막힌 브라우저에서도 앱 초기화를 유지한다.
 * 호출 예시: readStorageValue(QUEST_STATUS_KEY)
 */
function readStorageValue(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    return null;
  }
}

/**
 * 입력: 없음.
 * 출력: 저장된 화면 언어. 직접 고른 적이 없으면 기기 언어에서 고른 값.
 * 역할: 새로고침 후에도 사용자가 고른 화면 언어를 유지한다.
 * 호출 예시: const language = readStoredUiLanguage()
 */
function readStoredUiLanguage() {
  const storedLanguage = readStorageValue(UI_LANGUAGE_KEY);
  return SUPPORTED_UI_LANGUAGES.includes(storedLanguage) ? storedLanguage : detectUiLanguage(navigator.languages);
}

/**
 * 입력: 국문 문구, 영문 문구.
 * 출력: 현재 화면 언어에 맞는 문구.
 * 역할: 정확도 "87m"처럼 동적 숫자가 끼워져 있어 UI_STRINGS_EN의 텍스트 노드 정확 일치
 *       방식(applyUiLanguage)으로는 못 잡는 조합 문구를, 만들어지는 순간 언어에 맞게 고른다.
 *       이 앱은 매 렌더마다 새로 만들기 때문에 언어를 토글하면 다음 렌더에서 바로 반영된다.
 * 호출 예시: localize("날짜 선택", "Select date")
 */
function localize(korean, english) {
  if (state.uiLanguage === "kor") {
    return korean;
  }
  // 영문이 아닌 언어는 사전에서 찾고, 사전에 없으면 영문으로 보여 줍니다.
  const translated = state.uiLanguage === "eng" ? english : translateText(korean, state.uiLanguage);
  return translated === korean ? english : translated;
}

/**
 * 입력: {이름} 자리가 있는 국문 문장 틀, 자리에 넣을 값.
 * 출력: 현재 화면 언어로 완성한 문장.
 * 역할: 숫자나 이름이 끼워지는 문장을 언어별 어순에 맞게 만든다. 틀은 i18n 사전의 키다.
 * 호출 예시: message("약 {minutes}분", { minutes: 40 })
 */
function message(template, values = {}) {
  return formatMessage(template, values, state.uiLanguage);
}

/**
 * 입력: 번역을 적용할 루트 노드. 기본값은 document.body.
 * 출력: 없음.
 * 역할: 텍스트 노드와 일부 속성을 사전에 있는 값으로 치환한다. 이 앱은 매 렌더마다
 *       DOM을 국문 리터럴로 새로 만들기 때문에, 되돌리는 로직 없이 다시 렌더하면
 *       자연스럽게 국문으로 복원된다.
 * 호출 예시: applyUiLanguage(document.body)
 */
function applyUiLanguage(root = document.body) {
  // 국문 리터럴을 새로 만드는 render*() 함수들과 달리, 정적 index.html 텍스트나 별도
  // 스크립트(minigames 등)가 건드리는 속성은 국문으로 돌아갈 때 아무도 되돌려주지 않으므로,
  // 국문 방향에서도 명시적으로 되돌려야 한다.
  // 일본어에서 중국어로 바꾸는 경우처럼 이미 번역된 글도 국문을 거쳐 다시 찾습니다.
  const translate = (text) => translateText(text, state.uiLanguage);
  if (!root) {
    return;
  }

  // 텍스트 노드를 순회하며 정확히 일치하는 항목만 치환합니다.
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  // 변수 의미: 순회 중 즉시 수정하면 TreeWalker가 불안정해질 수 있어 먼저 모아둡니다.
  const textNodes = [];
  let currentNode = walker.nextNode();
  while (currentNode) {
    textNodes.push(currentNode);
    currentNode = walker.nextNode();
  }
  textNodes.forEach((node) => {
    // 기사님께 보여 줄 국문은 화면 언어와 상관없이 그대로 둡니다.
    if (node.parentElement?.closest("[data-keep-korean]")) {
      return;
    }
    // 변수 의미: 앞뒤 공백을 포함한 원본 텍스트입니다.
    const original = node.nodeValue;
    const trimmed = original.trim();
    if (!trimmed) {
      return;
    }
    // 변수 의미: 사전에서 찾은 문구입니다. 없거나 이미 그 언어면 원문과 같습니다.
    const translated = translate(trimmed);
    if (translated !== trimmed) {
      node.nodeValue = original.replace(trimmed, () => translated);
      return;
    }
    // 변수 의미: "대전광역시청 기준 · 36.3504, 127.3845 · 지도 준비 중"처럼
    // " · "로 이어붙인 상태 문구는 조각 단위로 사전을 찾아본다.
    if (trimmed.includes(" · ")) {
      const segments = trimmed.split(" · ");
      const translatedSegments = segments.map(translate);
      if (translatedSegments.some((segment, index) => segment !== segments[index])) {
        node.nodeValue = original.replace(trimmed, () => translatedSegments.join(" · "));
      }
    }
  });

  // 스크린리더 전용 라벨과 툴팁도 함께 치환합니다.
  const attributeSelector = "[aria-label], [title], [placeholder]";
  root.querySelectorAll(attributeSelector).forEach((element) => {
    ["aria-label", "title", "placeholder"].forEach((attributeName) => {
      const value = element.getAttribute(attributeName);
      if (value && translate(value) !== value) {
        element.setAttribute(attributeName, translate(value));
      }
    });
  });
  const rootLabel = root.getAttribute?.("aria-label");
  if (rootLabel && translate(rootLabel) !== rootLabel) {
    root.setAttribute("aria-label", translate(rootLabel));
  }
}

// 언어 번역 재적용이 겹치지 않도록 다음 애니메이션 프레임까지 미루는 예약 플래그입니다.
let uiLanguageApplyScheduled = false;

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: document.body에 MutationObserver를 한 번 걸어, 화면이 다시 그려질 때마다
 *       국문이 아니면 자동으로 번역을 재적용한다. 기존 렌더 함수들을 일일이 고치지 않기 위한 장치다.
 * 호출 예시: setupUiLanguageObserver()
 */
function setupUiLanguageObserver() {
  const observer = new MutationObserver(() => {
    // 변수 의미: 탭이 백그라운드에 있으면 requestAnimationFrame 콜백이 아예 실행되지
    // 않아 예약 플래그가 영영 풀리지 않을 수 있다. setTimeout은 백그라운드 탭에서도
    // (지연될 뿐) 반드시 실행되므로 이걸 대신 쓴다.
    if (state.uiLanguage === "kor" || uiLanguageApplyScheduled) {
      return;
    }
    uiLanguageApplyScheduled = true;
    window.setTimeout(() => {
      uiLanguageApplyScheduled = false;
      applyUiLanguage(document.body);
    }, 0);
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["aria-label", "title", "placeholder"],
  });
}

/**
 * 입력: 사용자가 드로어에서 고른 다음 화면 언어.
 * 출력: 없음.
 * 역할: 화면 언어를 바꾸고, 정적 UI·동적 추천 텍스트·열려 있는 상세 모달을 모두 새 언어로 갱신한다.
 * 호출 예시: handleUiLanguageChange("eng")
 */
function handleUiLanguageChange(nextLanguage) {
  const normalizedLanguage = SUPPORTED_UI_LANGUAGES.includes(nextLanguage) ? nextLanguage : "kor";
  if (normalizedLanguage === state.uiLanguage) {
    return;
  }
  state.uiLanguage = normalizedLanguage;
  writeStorageValue(UI_LANGUAGE_KEY, normalizedLanguage);

  // 닉네임 입력칸이 아직 사용자가 손대지 않은 제안값 그대로면(nicknameSuggestionIndices가
  // 남아 있으면), 같은 조합을 새 언어 단어로 다시 조립한다. <input>의 value는 텍스트 노드가
  // 아니라 applyUiLanguage()의 DOM 스윕으로는 못 잡기 때문에 여기서 직접 갱신해야 한다.
  // 사용자가 직접 입력칸을 고친 경우에는 이미 null이라 건드리지 않는다.
  if (state.nicknameSuggestionIndices) {
    state.nicknameDraft = formatNicknameSuggestion(
      state.nicknameSuggestionIndices.prefixIndex,
      state.nicknameSuggestionIndices.nounIndex,
    );
  }

  renderAll();
  // renderAll()에는 온보딩 닉네임 단계가 없다(진입 액션에서만 그려짐). <input>의 value는
  // applyUiLanguage()의 DOM 스윕으로도 못 잡으니, 지금 그 단계가 보이는 중이면 직접 다시 그린다.
  renderAccountStep();
  applyUiLanguage(document.body);
  // 네이티브 <input type="date"> 달력 팝업/플레이스홀더 언어를 문서 lang 속성으로 맞춘다.
  document.documentElement.lang = getLanguageMeta(normalizedLanguage).html;

  // 온보딩 화면과 드로어 메뉴, 두 드롭다운이 같은 값을 보여주도록 맞춥니다.
  // 둘 다 정적 HTML 요소라 renderAll()이 값을 다시 맞춰주지 않습니다.
  ["#onboarding-language-select", "#ui-language-select"].forEach((selector) => {
    const languageSelect = select(selector);
    if (languageSelect) {
      languageSelect.value = normalizedLanguage;
    }
  });

  // 열어 둔 코스는 이전 언어의 장소명을 담고 있으므로 닫습니다.
  state.courseSheet = null;
  renderCourseSheet();

  // 장소명/퀘스트 제목·설명(Papago 번역)을 새 언어로 다시 받아옵니다.
  // TourAPI 캐시까지 강제로 무시하면(refresh=1) 매번 느린 실시간 조회가 걸리니,
  // 캐시는 그대로 쓰고 번역만 새로 받도록 강제 새로고침 없이 호출한다.
  // ensureSessionReady()는 미로그인 시 동의 화면으로 강제 전환하는 부작용이 있어
  // 언어 전환 같은 무관한 동작에서는 쓰지 않고 토큰 존재 여부만 직접 확인한다.
  if (state.accessToken) {
    loadRecommendations(false);
    loadEvents();
  }

  // 열려 있는 관광지 상세 모달도 새 언어로 다시 불러옵니다.
  const openPlace = state.placeDetailSheet?.place || getQuestSheetTarget();
  stopVoiceGuide();
  if (openPlace) {
    loadPlaceDetail(openPlace);
  }
}

/**
 * 입력: 없음.
 * 출력: URL 해시에서 읽은 초기 화면 ID.
 * 역할: 새로고침해도 사용자가 보던 하단 탭을 최대한 유지한다.
 * 호출 예시: const view = readInitialView()
 */
function readInitialView() {
  // URL 해시에서 #view- 접두사를 제거한 화면 ID입니다.
  const viewFromHash = window.location.hash.replace(/^#view-/, "");

  return resolveViewId(viewFromHash);
}

/**
 * 입력: 라우트 후보 문자열.
 * 출력: 다섯 최상위 화면 중 하나의 ID.
 * 역할: v1 해시(#view-map 등)를 통합된 v2 라우트로 옮긴다.
 * 호출 예시: resolveViewId("map")
 */
function resolveViewId(candidate) {
  if (VIEW_META[candidate]) {
    return candidate;
  }

  return LEGACY_VIEW_MAP[candidate] || "home";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 로그아웃 상태에서 내부 화면 해시를 제거하고 앱 화면 상태를 홈으로 되돌린다.
 * 호출 예시: resetLoggedOutNavigation()
 */
function resetLoggedOutNavigation() {
  // 로그인 화면에서 노출하지 않을 내부 화면 해시를 제거한 URL입니다.
  const cleanUrl = `${window.location.pathname}${window.location.search}`;

  state.activeView = "home";
  if (window.location.hash) {
    window.history.replaceState(null, "", cleanUrl);
  }
  setActiveView("home", false);
}

/**
 * 입력: localStorage 키와 저장할 문자열.
 * 출력: 없음.
 * 역할: 저장소 오류가 있어도 화면 흐름을 중단하지 않는다.
 * 호출 예시: writeStorageValue(QUEST_STATUS_KEY, "{}")
 */
function writeStorageValue(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    // 저장소 사용이 불가능한 환경에서는 현재 메모리 상태만 유지합니다.
  }
}

/**
 * 입력: localStorage 키.
 * 출력: 없음.
 * 역할: 저장된 세션 값이 만료됐을 때 브라우저 저장소에서 제거한다.
 * 호출 예시: removeStorageValue(ACCESS_TOKEN_KEY)
 */
function removeStorageValue(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    // 저장소 사용이 불가능한 환경에서는 현재 메모리 상태만 정리합니다.
  }
}

/**
 * 입력: sessionStorage 키와 저장할 문자열.
 * 출력: 저장 성공 여부.
 * 역할: OAuth callback을 같은 브라우저 세션에 바인딩할 nonce를 보관한다.
 * 호출 예시: writeSessionValue(OAUTH_NONCE_KEY, nonce)
 */
function writeSessionValue(key, value) {
  try {
    sessionStorage.setItem(key, value);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * 입력: sessionStorage 키.
 * 출력: 저장된 문자열 또는 null.
 * 역할: OAuth callback 이후 token 교환에 사용할 nonce를 읽는다.
 * 호출 예시: const nonce = readSessionValue(OAUTH_NONCE_KEY)
 */
function readSessionValue(key) {
  try {
    return sessionStorage.getItem(key);
  } catch (error) {
    return null;
  }
}

/**
 * 입력: sessionStorage 키.
 * 출력: 없음.
 * 역할: OAuth nonce를 더 이상 쓰지 않을 때 제거한다.
 * 호출 예시: removeSessionValue(OAUTH_NONCE_KEY)
 */
function removeSessionValue(key) {
  try {
    sessionStorage.removeItem(key);
  } catch (error) {
    // 세션 저장소 사용이 불가능한 환경에서는 제거할 값도 없습니다.
  }
}

/**
 * 입력: URL fragment에서 잘라낸 인코딩 문자열.
 * 출력: 디코딩한 문자열 또는 빈 문자열.
 * 역할: 잘못 인코딩된 fragment가 앱 초기화를 중단하지 않게 한다.
 * 호출 예시: const token = decodeFragmentValue(rawToken)
 */
function decodeFragmentValue(value) {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    return "";
  }
}

/**
 * 입력: 없음.
 * 출력: URL 안전 OAuth nonce 문자열.
 * 역할: 로그인 시작 브라우저와 callback 브라우저를 묶을 난수를 만든다.
 * 호출 예시: const nonce = createOAuthNonce()
 */
function createOAuthNonce() {
  if (globalThis.crypto?.randomUUID) {
    return `${globalThis.crypto.randomUUID()}-${globalThis.crypto.randomUUID()}`;
  }

  if (globalThis.crypto?.getRandomValues) {
    // nonce 생성에 사용할 난수 바이트입니다.
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  return "";
}

/**
 * 입력: 숫자 후보 값, 기본값.
 * 출력: 유효한 숫자.
 * 역할: API 응답의 숫자 필드를 안전하게 보정한다.
 * 호출 예시: toNumber(item.rewardXp, 100)
 */
function toNumber(value, fallback = 0) {
  // 숫자로 변환한 API 값입니다.
  const numericValue = Number(value);

  return Number.isFinite(numericValue) ? numericValue : fallback;
}

/**
 * 입력: 진행 값과 최대 값.
 * 출력: 0부터 100 사이의 퍼센트.
 * 역할: 레벨과 뱃지 진행률을 화면용 비율로 계산한다.
 * 호출 예시: getProgressPercent(120, 300)
 */
function getProgressPercent(value, maxValue) {
  // 진행률 계산에 사용할 안전한 최대 값입니다.
  const safeMaxValue = Math.max(toNumber(maxValue, 1), 1);

  return Math.min(Math.max((toNumber(value) / safeMaxValue) * 100, 0), 100);
}

/**
 * 입력: 거리 미터 값.
 * 출력: 사람이 읽기 쉬운 거리 문자열.
 * 역할: 추천 카드의 거리 표시를 만든다.
 * 호출 예시: formatDistance(1500)
 */
function formatDistance(distanceMeters) {
  // 화면에 표시할 거리 숫자입니다.
  const safeDistance = toNumber(distanceMeters);

  if (safeDistance >= 1000) {
    return `${(safeDistance / 1000).toFixed(1)}km`;
  }

  return `${Math.round(safeDistance)}m`;
}

/**
 * 입력: ISO 날짜 문자열.
 * 출력: 한국어 날짜 문자열.
 * 역할: 수첩 기록 시간을 모바일 화면에 맞게 표시한다.
 * 호출 예시: formatDate("2026-06-24T10:40:00+09:00")
 */
function formatDate(value) {
  // 날짜 포맷에 사용할 Date 객체입니다.
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return localize("날짜 미정", "Date unset");
  }

  return new Intl.DateTimeFormat(getLanguageMeta(state.uiLanguage).locale, {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * 입력: 없음.
 * 출력: 저장된 퀘스트 상태 객체.
 * 역할: 오프라인 또는 API 실패 시에도 사용자의 버튼 상태를 유지한다.
 * 호출 예시: readStoredQuestStatuses()
 */
function readStoredQuestStatuses() {
  try {
    // localStorage에서 읽은 원본 문자열입니다.
    const storedValue = readStorageValue(QUEST_STATUS_KEY);

    return storedValue ? JSON.parse(storedValue) : {};
  } catch (error) {
    return {};
  }
}

/**
 * 입력: 없음.
 * 출력: 저장된 표시 꿈돌이 식별자.
 * 역할: 사용자가 선택한 꿈돌이를 앱 재방문 시 복원한다.
 * 호출 예시: readSelectedGgumdoriId()
 */
function readSelectedGgumdoriId() {
  return readStorageValue(SELECTED_GGUMDORI_KEY) || "default-1";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 현재 퀘스트 상태를 브라우저에 저장한다.
 * 호출 예시: persistQuestStatuses()
 */
function persistQuestStatuses() {
  writeStorageValue(QUEST_STATUS_KEY, JSON.stringify(state.questStatuses));
}

/**
 * 입력: 실패한 fetch Response.
 * 출력: HTTP 상태와 응답 본문을 포함한 Error Promise.
 * 역할: 401 같은 실패 상태를 호출부에서 구분할 수 있게 만든다.
 * 호출 예시: const error = await createApiError(response)
 */
async function createApiError(response) {
  // 호출부에 전달할 API 오류 객체입니다.
  const error = new Error(`API 요청 실패: ${response.status}`);
  error.name = "ApiError";
  error.status = response.status;

  try {
    // 서버가 내려준 오류 JSON 본문입니다.
    error.payload = await response.clone().json();
  } catch (parseError) {
    error.payload = null;
  }

  return error;
}

/**
 * 입력: Authorization에 쓰는 access token 문자열.
 * 출력: 만료(또는 해석 불가) 여부.
 * 역할: 서버에 물어보지 않고 토큰 payload의 exp만 디코딩해 로컬에서 판단한다. 만료된 토큰이
 *       로컬에 남아있으면 ensureSessionReady()가 "로그인된 것"으로 착각해 로그인 화면을
 *       다시 못 띄우는 문제를 막는다.
 * 호출 예시: if (isAccessTokenExpired(state.accessToken)) resetExpiredSession()
 */
function isAccessTokenExpired(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) {
    return true;
  }

  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return !payload.exp || Date.now() >= Number(payload.exp) * 1000;
  } catch (error) {
    return true;
  }
}

/**
 * 입력: 오류 객체.
 * 출력: 인증 만료 오류 여부.
 * 역할: API 호출 실패 중 401만 세션 만료 처리 대상으로 구분한다.
 * 호출 예시: if (isUnauthorizedError(error)) resetExpiredSession()
 */
function isUnauthorizedError(error) {
  return Number(error?.status) === 401;
}

/**
 * 입력: 사용자에게 보여줄 세션 만료 문구.
 * 출력: 없음.
 * 역할: 만료된 access token을 폐기하고 동의·로그인 화면으로 되돌린다.
 * 호출 예시: resetExpiredSession("세션이 만료되었습니다.")
 */
function resetExpiredSession(message = "로그인이 풀렸어요. 동의하고 다시 시작해 주세요.") {
  state.accessToken = "";
  state.sessionVersion += 1;
  tashuStations.hide();
  state.notes = [];
  state.notesSource = "api";
  state.notePhotos = {};
  state.noteDrafts = {};
  state.badges = [];
  state.ggumdori = [];
  state.catalog = { earnedCount: 0, totalCount: 0, entries: [], nextCursor: "" };
  state.preference = { categories: [], categoriesSetAt: "", isConfigured: false };
  state.interestDraft = [];
  state.attractions = [];
  state.accountStep = "consent";
  clearAccountActions();
  removeStorageValue(ACCESS_TOKEN_KEY);
  removeSessionValue(OAUTH_NONCE_KEY);
  resetLoggedOutNavigation();
  renderNotes();
  setConsentPanelVisible(true);
  setConsentMessage(message);
  updateSystemStatus(false, "다시 로그인 필요");
}

/**
 * 입력: API 경로와 fetch 옵션.
 * 출력: JSON 응답 Promise.
 * 역할: 같은 origin API를 호출하고 실패 응답을 예외로 처리한다.
 * 호출 예시: fetchJson("/api/me")
 */
async function fetchJson(path, options = {}) {
  // 요청을 시작한 로그인 세션의 버전입니다.
  const requestSessionVersion = state.sessionVersion;
  // 이 요청의 인증 토큰입니다.
  const requestAccessToken = state.accessToken;
  // API 요청에 보낼 헤더입니다.
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  if (requestAccessToken) {
    headers.Authorization = `Bearer ${requestAccessToken}`;
  }

  // fetch에 전달할 기본 옵션입니다.
  const requestOptions = {
    ...options,
    headers,
  };

  // 번체 화면에서는 중국어로 받은 응답만 번체로 바꿉니다.
  const isTraditional = state.uiLanguage === "cht" && /[?&]lang=chs\b/.test(path);

  // 같은 origin API에서 받은 응답입니다.
  const response = await fetch(path, requestOptions);

  if (!response.ok) {
    // 호출부에서 상태별로 처리할 수 있는 API 오류입니다.
    const error = await createApiError(response);
    if (isUnauthorizedError(error) && requestAccessToken && requestAccessToken === state.accessToken && requestSessionVersion === state.sessionVersion) {
      resetExpiredSession();
    }
    throw error;
  }

  const payload = await response.json();
  return isTraditional ? toTraditionalPayload(payload) : payload;
}

/**
 * 입력: 없음.
 * 출력: 요청을 시작한 로그인 세션이 현재도 유효한지 검사하는 함수.
 * 역할: 비동기 작업이 계정 전환 뒤 상태를 변경하거나 후속 요청을 보내는 것을 막습니다.
 * 호출 예시: const isCurrentSession = captureSession();
 */
function captureSession() {
  // 작업을 시작한 계정의 토큰과 세션 버전입니다.
  const accessToken = state.accessToken;
  const sessionVersion = state.sessionVersion;
  return () => Boolean(accessToken) && accessToken === state.accessToken && sessionVersion === state.sessionVersion;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 로그아웃과 만료 시 계정에 속한 처리 상태와 열린 기록을 정리합니다.
 * 호출 예시: clearAccountActions();
 */
function clearAccountActions() {
  state.userLoadState = "idle";
  state.pendingQuestActions = {};
  state.evidenceUploads = {};
  state.questStatuses = {};
  state.recommendations = [];
  state.nearbyShops = [];
  state.nicknamePending = false;
  state.selectedGgumdoriId = "";
  state.interestDraft = [];
  state.interestMessage = "";
  state.attractionMessage = "";
  state.recordMessage = "";
  state.actionDialog = null;
  state.recordSheetOpen = false;
  state.recordDetailId = "";
  state.catalogSheetId = "";
  state.ggumdoriPickerOpen = false;
  state.ggumdoriPickerReturnFocus = null;
  state.isCharacterSheetOpen = false;
  state.characterSheetReturnFocus = null;
  closeTasteSurvey();
  state.questSheetId = "";
  state.planSheetOpen = false;
  closePlacePicker();
  closeDayPicker();
  state.weatherSheetOpen = false;
  photoStudio.close();
  renderRecordSheet();
}

/**
 * 입력: 표시 여부.
 * 출력: 없음.
 * 역할: 필수 동의 패널 표시 상태를 바꾼다.
 * 호출 예시: setConsentPanelVisible(true)
 */
function setConsentPanelVisible(isVisible) {
  // 필수 동의 패널 요소입니다.
  const panel = select("#consent-panel");
  // 로그인 이후 화면 묶음입니다.
  const appViews = select("#app-views");
  // 색인 탭과 무대의 내 정보입니다. 동의 전에는 이동할 화면도 보여 줄 정보도 없어 감춥니다.
  const indexTabs = select("#index-tabs");
  const stageHud = select("#stage-hud");
  // 완료 뒤 사용자 정보를 다시 읽을 때도 불리므로, 화면이 실제로 새로 열리는지 구분합니다.
  const isOpening = !isVisible && !state.areViewsOpen;
  state.areViewsOpen = !isVisible;

  if (panel) {
    panel.hidden = !isVisible;
  }
  if (appViews) {
    appViews.hidden = isVisible;
  }
  if (indexTabs) {
    indexTabs.hidden = isVisible;
  }
  if (stageHud) {
    stageHud.hidden = isVisible;
  }
  if (isOpening) {
    // 동의 화면을 내려 둔 채 시작하면 홈이 중간부터 보이므로 맨 위로 되돌립니다.
    window.scrollTo({ top: 0 });
  }
  if (isVisible) {
    // 닉네임 단계가 남아 있으면 로그아웃·만료 뒤 다시 시작할 버튼이 보이지 않습니다.
    renderAccountStep();
    closeDrawer();
  } else if (isOpening) {
    // 동의 화면이 사라지고 실제 화면이 처음 보이는 순간입니다. setActiveView()의
    // isSameView 판정(초기 activeView와 첫 setActiveView 호출 값이 같아 걸러짐)에
    // 걸리지 않는 유일한 지점이라, 첫 화면 소개는 여기서 직접 띄웁니다.
    maybeShowViewTutorial(state.activeView);
    maybeShowEventPopup();
  }
}

/**
 * 입력: 사용자에게 보여줄 메시지.
 * 출력: 없음.
 * 역할: 동의 및 로그인 처리 결과를 화면에 표시한다.
 * 호출 예시: setConsentMessage("동의가 필요합니다.")
 */
function setConsentMessage(message) {
  // 동의 처리 메시지 요소입니다.
  const messageElement = select("#consent-message");

  if (messageElement) {
    messageElement.textContent = message;
  }
}

/**
 * 입력: 진행 중인 provider 이름과 진행 여부.
 * 출력: 없음.
 * 역할: OAuth 시작 중 버튼 중복 클릭을 막고 진행 상태를 표시한다.
 * 호출 예시: setOAuthLoginPending("naver", true)
 */
function setOAuthLoginPending(provider, isPending) {
  ["naver", "google"].forEach((item) => {
    // OAuth 로그인 버튼입니다.
    const button = select(`#${item}-login-button`);
    if (!button) {
      return;
    }
    button.disabled = isPending;
    button.setAttribute("aria-busy", isPending && item === provider ? "true" : "false");
  });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 정적 디자인 초안에서 백엔드 호출 없이 로컬 체험 세션을 시작한다.
 * 호출 예시: startLocalDemoSession()
 */
function startLocalDemoSession() {
  state.accessToken = "design-preview";
  writeStorageValue(ACCESS_TOKEN_KEY, state.accessToken);
  setConsentPanelVisible(false);
  state.sessionVersion += 1;
  setConsentMessage("");
  updateSystemStatus(true);
  renderAll();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 정적 배포에서 서버가 필요한 OAuth 버튼의 현재 상태를 명확히 표시한다.
 * 호출 예시: configureHostedPreviewLogin()
 */
function configureHostedPreviewLogin() {
  if (!IS_HOSTED_STATIC_PREVIEW) {
    return;
  }

  [
    ["#naver-login-button", "네이버 로그인 · 연동 준비 중"],
    ["#google-login-button", "구글 로그인 · 연동 준비 중"],
  ].forEach(([selector, label]) => {
    const button = select(selector);
    if (!button) {
      return;
    }
    button.textContent = label;
    button.disabled = true;
    button.title = "지금은 이 로그인을 쓸 수 없어요.";
  });
}

/**
 * 입력: 없음.
 * 출력: demo-social 로그인 처리 Promise.
 * 역할: 필수 동의를 서버에 기록하고 이 기기만의 체험 계정으로 시작하거나 쓰던 계정으로 돌아간다.
 * 호출 예시: await handleDemoLogin()
 */
async function handleDemoLogin() {
  // 만 14세 이상 확인 체크박스입니다.
  const ageInput = select("#age-confirmed");

  // 개인정보 동의 체크박스입니다.
  const privacyInput = select("#privacy-consent");

  // 위치정보 동의 체크박스입니다.
  const locationInput = select("#location-consent");

  // 서비스 이용약관 동의 체크박스입니다. (명세 §9.5)
  const termsInput = select("#terms-consent");

  if (!ageInput?.checked || !termsInput?.checked || !privacyInput?.checked || !locationInput?.checked) {
    setConsentMessage("네 항목을 모두 확인해야 시작할 수 있습니다.");
    return;
  }

  if (IS_DESIGN_PREVIEW || IS_HOSTED_STATIC_PREVIEW) {
    startLocalDemoSession();
    // 체험 모드에서도 공통 닉네임 단계를 거칩니다. (명세 §9.1)
    setConsentPanelVisible(true);
    enterNicknameStep();
    return;
  }

  try {
    // demo-social 로그인 API 응답입니다.
    const payload = await fetchJson("/api/auth/demo-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guestId: readStorageValue(GUEST_ID_KEY) || undefined,
        displayName: DEFAULT_GUEST_NICKNAME,
        ageConfirmed: true,
        privacyConsent: true,
        locationConsent: true,
      }),
    });
    state.sessionVersion += 1;
    state.accessToken = payload.accessToken;
    writeStorageValue(ACCESS_TOKEN_KEY, payload.accessToken);
    if (payload.guestId) {
      writeStorageValue(GUEST_ID_KEY, payload.guestId);
    }
    setConsentMessage("");
    await loadInitialData();
    // 심사용 주소로 들어왔으면 이름을 묻지 않고 심사용 계정으로 바꿉니다. 코드가 틀리면 평소처럼 진행합니다.
    const isReview = await enterReviewAccount();
    // 쓰던 체험 계정으로 돌아온 사람에게는 이름을 다시 묻지 않습니다.
    if (isReview || (payload.user?.nickname && payload.user.nickname !== DEFAULT_GUEST_NICKNAME)) {
      setConsentPanelVisible(false);
      renderAll();
      continueFirstVisit();
      return;
    }
    // 계정 방식을 고른 뒤 모든 사용자가 닉네임을 설정합니다. (명세 §9.4)
    enterNicknameStep();
  } catch (error) {
    setConsentMessage("로그인 처리에 실패했습니다. 잠시 뒤 다시 시도하세요.");
  }
}

/**
 * 입력: 없음.
 * 출력: OAuth provider 설정 조회 Promise.
 * 역할: 서버에 설정된 로그인 방식만 활성화하고 준비되지 않은 버튼은 정확히 표시합니다.
 * 호출 예시: await loadAuthProviders()
 */
async function loadAuthProviders() {
  try {
    const payload = await fetchJson("/api/auth/providers");
    const providers = Array.isArray(payload?.providers) ? payload.providers : [];
    state.authProviders = {
      naver: Boolean(providers.find((item) => item.id === "naver")?.configured),
      google: Boolean(providers.find((item) => item.id === "google")?.configured),
    };
  } catch (error) {
    state.authProviders = { naver: false, google: false };
  }

  [
    ["naver", "#naver-login-button", "네이버"],
    ["google", "#google-login-button", "구글"],
  ].forEach(([provider, selector, label]) => {
    const button = select(selector);
    if (!button || IS_HOSTED_STATIC_PREVIEW) {
      return;
    }
    const configured = state.authProviders[provider];
    button.disabled = !configured;
    // 아직 쓸 수 없는 로그인 방법은 고를 수 없으므로 첫 화면에서 보여 주지 않습니다.
    button.hidden = !configured;
    button.textContent = configured ? message("{provider}로 시작", { provider: message(label) }) : message("{provider} 로그인 · 준비 중", { provider: message(label) });
    button.title = configured ? "" : "아직 준비 중인 로그인이에요.";
  });
}

/**
 * 입력: provider 이름("naver" 또는 "google").
 * 출력: OAuth 로그인 시작 Promise.
 * 역할: 동의 3항목 검증 후 인가 URL을 받아 provider 로그인 페이지로 이동한다.
 * 호출 예시: await handleOAuthLogin("naver")
 */
async function handleOAuthLogin(provider) {
  // 만 14세 이상 확인 체크박스입니다.
  const ageInput = select("#age-confirmed");

  // 개인정보 동의 체크박스입니다.
  const privacyInput = select("#privacy-consent");

  // 위치정보 동의 체크박스입니다.
  const locationInput = select("#location-consent");

  // 서비스 이용약관 동의 체크박스입니다. (명세 §9.5)
  const termsInput = select("#terms-consent");

  if (!ageInput?.checked || !termsInput?.checked || !privacyInput?.checked || !locationInput?.checked) {
    setConsentMessage("네 항목을 모두 확인해야 로그인할 수 있습니다.");
    return;
  }

  // OAuth callback 검증에 사용할 브라우저 세션 nonce입니다.
  const oauthNonce = createOAuthNonce();
  if (!oauthNonce || !writeSessionValue(OAUTH_NONCE_KEY, oauthNonce)) {
    setConsentMessage("현재 브라우저에서는 보안 로그인 상태를 저장할 수 없습니다.");
    return;
  }

  setOAuthLoginPending(provider, true);
  setConsentMessage("로그인 페이지로 이동합니다.");

  try {
    // provider 로그인 시작 API 응답입니다.
    const payload = await fetchJson(`/api/auth/${provider}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ageConfirmed: true,
        privacyConsent: true,
        locationConsent: true,
        oauthNonce,
      }),
    });

    if (payload.authorizeUrl) {
      window.location.href = payload.authorizeUrl;
      return;
    }

    removeSessionValue(OAUTH_NONCE_KEY);
    setOAuthLoginPending(provider, false);
    setConsentMessage("로그인을 시작하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  } catch (error) {
    removeSessionValue(OAUTH_NONCE_KEY);
    setOAuthLoginPending(provider, false);
    setConsentMessage("로그인 시작에 실패했습니다. 잠시 뒤 다시 시도하세요.");
  }
}

/**
 * 입력: callback fragment에서 받은 단회 OAuth code.
 * 출력: token 교환 Promise.
 * 역할: sessionStorage nonce와 단회 code를 서버에 보내 access token을 받는다.
 * 호출 예시: await redeemOAuthCode("code")
 */
async function redeemOAuthCode(oauthCode) {
  // 브라우저 세션에 저장된 OAuth nonce입니다.
  const oauthNonce = readSessionValue(OAUTH_NONCE_KEY) || "";
  if (!oauthCode || !oauthNonce) {
    removeSessionValue(OAUTH_NONCE_KEY);
    setConsentPanelVisible(true);
    setConsentMessage("로그인 시간이 지났어요. 다시 시도해 주세요.");
    return;
  }

  try {
    // OAuth code 교환 API 응답입니다.
    const payload = await fetchJson("/api/auth/oauth-code/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oauthCode, oauthNonce }),
    });
    state.accessToken = payload.accessToken || "";
    if (!state.accessToken) {
      throw new Error("missing access token");
    }
    writeStorageValue(ACCESS_TOKEN_KEY, state.accessToken);
    state.sessionVersion += 1;
    removeSessionValue(OAUTH_NONCE_KEY);

    state.accountLinkState = "idle";
    state.accountMessage = "소셜 계정으로 로그인했습니다.";

    setConsentPanelVisible(false);
    setConsentMessage("");
    await loadInitialData();
  } catch (error) {
    removeSessionValue(OAUTH_NONCE_KEY);
    state.accessToken = "";
    removeStorageValue(ACCESS_TOKEN_KEY);
    setConsentPanelVisible(true);
    setConsentMessage("로그인하지 못했어요. 다시 시도해 주세요.");
  }
}

/**
 * 입력: 없음.
 * 출력: 게스트 세션을 되살렸는지 여부.
 * 역할: 소셜 연결이 실패해도 게스트 토큰과 데이터를 유지한다. (명세 §9.3)
 * 호출 예시: if (restoreGuestSession()) { ... }
 */
function restoreGuestSession() {
  // 연결 시도 전에 보관해 둔 게스트 토큰입니다.
  const guestToken = readStorageValue(GUEST_TOKEN_KEY) || "";

  if (!guestToken) {
    return false;
  }

  state.accessToken = guestToken;
  writeStorageValue(ACCESS_TOKEN_KEY, guestToken);
  removeStorageValue(GUEST_TOKEN_KEY);
  removeSessionValue(OAUTH_INTENT_KEY);
  return true;
}

/**
 * 입력: 없음.
 * 출력: 비동기 token 교환을 시작했는지 여부.
 * 역할: 콜백이 심은 URL fragment에서 단회 code 또는 오류를 읽어 처리하고 주소창을 정리한다.
 * 호출 예시: const pending = consumeOAuthRedirect()
 */
function consumeOAuthRedirect() {
  // 현재 주소의 fragment 문자열입니다.
  const hash = window.location.hash || "";

  if (hash.startsWith("#oauth_code=")) {
    // fragment에서 꺼낸 단회 OAuth code입니다.
    const oauthCode = decodeFragmentValue(hash.slice("#oauth_code=".length));
    history.replaceState(null, "", window.location.pathname + window.location.search);
    setConsentPanelVisible(true);
    setConsentMessage("로그인을 검증하는 중입니다.");
    redeemOAuthCode(oauthCode);
    return true;
  }

  if (hash.startsWith("#oauth_error=")) {
    // fragment에서 꺼낸 오류 코드입니다.
    const reason = decodeFragmentValue(hash.slice("#oauth_error=".length)) || "login_failed";
    removeSessionValue(OAUTH_NONCE_KEY);
    history.replaceState(null, "", window.location.pathname + window.location.search);

    // 승계 시도였다면 게스트 세션을 그대로 되살립니다. (명세 §9.3)
    if (restoreGuestSession()) {
      state.accountLinkState = "failed";
      state.accountMessage = message("계정 연결에 실패했어요 ({reason}). 기록은 그대로 있으니 다시 시도해주세요.", { reason });
      setConsentPanelVisible(false);
      return false;
    }

    state.accessToken = "";
    removeStorageValue(ACCESS_TOKEN_KEY);
    setConsentPanelVisible(true);
    setConsentMessage(message("로그인에 실패했습니다 ({reason}). 다시 시도하세요.", { reason }));
  }
  return false;
}

/**
 * 입력: 없음.
 * 출력: 인증 준비 여부.
 * 역할: 저장된 access token이 없으면 동의 패널을 표시한다. 토큰이 있어도 이미 만료됐으면
 *       (실제 JWT가 아닌 디자인 프리뷰용 "design-preview" 토큰은 제외) 서버에 물어보지 않고
 *       바로 로그인 화면으로 되돌려서, 죽은 토큰 때문에 로그인 화면을 다시 못 띄우는 문제를 막는다.
 * 호출 예시: if (ensureSessionReady()) await loadInitialData()
 */
function ensureSessionReady() {
  if (state.accessToken && state.accessToken !== "design-preview" && isAccessTokenExpired(state.accessToken)) {
    resetExpiredSession();
    return false;
  }

  if (state.accessToken) {
    setConsentPanelVisible(false);
    return true;
  }

  resetLoggedOutNavigation();
  setConsentPanelVisible(true);
  updateSystemStatus(true);
  return false;
}

/**
 * 입력: API 원본 응답.
 * 출력: 배열 데이터.
 * 역할: 서로 다른 응답 래핑 형태에서 목록을 꺼낸다.
 * 호출 예시: unwrapList(apiResponse)
 */
function unwrapList(payload) {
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
function normalizeRecommendationMeta(payload) {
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
 * 입력: 없음.
 * 출력: 홈 지표에 표시할 추천 데이터 원천 이름.
 * 역할: 앱 API 연결 여부와 TourAPI live 여부를 짧은 라벨로 구분한다.
 * 호출 예시: const label = getRecommendationDataLabel()
 */
function getRecommendationDataLabel() {
  if (state.dataSource !== "api") {
    return "예시 정보";
  }
  return state.recommendationMeta.sourceStatus === "live" ? "실시간 정보" : "기본 정보";
}

/**
 * 입력: 없음.
 * 출력: 사용자에게 표시할 TourAPI 상태 문구.
 * 역할: 실시간 정보인지, 대표 장소인지, 예시인지 여행자가 알 말로 안내한다.
 * 호출 예시: homeDataNote.textContent = getTourApiStatusText()
 */
function getTourApiStatusText() {
  if (state.dataSource !== "api") {
    return "지금 연결할 수 없어 예시 장소를 보여드려요.";
  }
  if (state.recommendationMeta.sourceStatus === "live") {
    return state.recommendationMeta.attribution;
  }
  // 원인(키 없음, 한도, 장애)은 운영자용 정보라 화면에는 결과만 알립니다. 자세한 상태는 응답의 cache.sourceStatus에 있습니다.
  return "실시간 관광정보를 받지 못해 대표 장소를 보여드려요.";
}

/**
 * 입력: 추천 API 원본 항목.
 * 출력: 화면에서 사용하는 추천 항목.
 * 역할: 서버 응답 필드명이 조금 달라도 동일한 카드 구조로 보정한다.
 * 호출 예시: normalizeRecommendation(rawItem)
 */
function normalizeRecommendation(rawItem) {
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
    placeLatitude: toNumber(item.latitude || place.latitude, getRecommendationLocation().lat),
    placeLongitude: toNumber(item.longitude || place.longitude, getRecommendationLocation().lng),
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
    questType: normalizeQuestType(item.questType || quest.questType || item.verificationType || quest.verificationType),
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
function toSafeImageUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  return url.startsWith("https://") || (url.startsWith("/") && !url.startsWith("//")) ? url : "";
}

/**
 * 입력: 사진 URL, CSS 클래스, 대체 텍스트.
 * 출력: 관광지 사진 요소.
 * 역할: 사진을 늦게 불러오고, 주소가 깨졌으면 빈 자리를 남기지 않고 요소를 지운다.
 * 호출 예시: createPlacePhoto(url, "card-photo", "")
 */
function createPlacePhoto(url, className, altText) {
  const frame = createElement("div", className);
  const image = document.createElement("img");
  image.src = url;
  image.alt = altText;
  image.loading = "lazy";
  image.decoding = "async";
  image.addEventListener("error", () => frame.remove(), { once: true });
  frame.append(image);
  return frame;
}

/**
 * 입력: 날짜처럼 쓰일 수 있는 값.
 * 출력: YYYY-MM-DD 문자열 또는 "".
 * 역할: 서버가 준 날짜를 비교 가능한 한 가지 형식으로 맞춘다. (명세 §16.1)
 * 호출 예시: normalizeDateKey("2026-10-03T00:00:00+09:00")
 */
function normalizeDateKey(rawDate) {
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
function toKstDateKey(date) {
  // KST 로 옮긴 시각입니다. UTC+9 를 더한 뒤 UTC 기준 날짜를 읽습니다.
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);

  return kst.toISOString().slice(0, 10);
}

/**
 * 입력: 없음.
 * 출력: 퀘스트 수행 가능 여부를 판단할 기준 날짜.
 * 역할: 계획 모드면 선택일을, 현위치 모드면 오늘을 기준으로 쓴다. (명세 §6.2, §6.3)
 * 호출 예시: const refDate = getQuestReferenceDate()
 */
function getQuestReferenceDate() {
  if (state.explorationMode === "planned" && state.plannedDate) {
    return state.plannedDate;
  }

  return toKstDateKey(new Date());
}

/**
 * 입력: 정규화된 추천 항목.
 * 출력: { code, label } 형태의 수행 가능 상태.
 * 역할: 추천 가능·진행 중·완료·이날은 쉬어요·행사 종료를 한 곳에서 판정한다. (명세 §10 S05)
 * 호출 예시: const availability = getQuestAvailability(quest)
 */
function getQuestAvailability(quest) {
  // 로컬 저장소까지 반영한 진행 상태입니다. 사용자의 진행이 기간 판정보다 앞섭니다.
  const questStatus = getQuestStatus(quest.instanceId, quest.status);

  if (questStatus === "completed" || questStatus === "done") {
    return { code: "completed", label: "완료" };
  }
  if (questStatus === "accepted" || questStatus === "in_progress") {
    return { code: "in_progress", label: "진행 중" };
  }

  // 오늘 날짜입니다. 행사가 아주 끝났는지 판단합니다.
  const todayKey = toKstDateKey(new Date());

  if (quest.availableUntil && quest.availableUntil < todayKey) {
    return { code: "event_ended", label: "행사 종료" };
  }

  // 계획 모드면 선택일, 아니면 오늘을 기준으로 봅니다.
  const referenceDate = getQuestReferenceDate();

  if (
    (quest.availableFrom && referenceDate < quest.availableFrom) ||
    (quest.availableUntil && referenceDate > quest.availableUntil)
  ) {
    return { code: "unavailable_on_date", label: "이날은 쉬어요" };
  }

  return { code: "recommended", label: "추천 가능" };
}

/**
 * 입력: 서버 또는 목업의 카테고리 코드.
 * 출력: v2 카테고리 8종 중 하나 또는 "all".
 * 역할: v1 카테고리 값을 v2 값으로 옮긴다. (명세 §4.1)
 * 호출 예시: normalizeCategory("downtown")
 */
function normalizeCategory(rawCategory) {
  // 소문자로 맞춘 카테고리 코드입니다.
  const category = String(rawCategory || "").toLowerCase();

  if (CATEGORY_LABELS[category]) {
    return category;
  }

  return LEGACY_CATEGORY_MAP[category] || "all";
}

/**
 * 입력: 없음.
 * 출력: 현재 탐색 모드의 추천 기준 위치.
 * 역할: 현위치와 계획 위치를 서로 덮어쓰지 않고 분리합니다.
 * 호출 예시: const location = getRecommendationLocation()
 */
function getRecommendationLocation() {
  // 변수 의미: 현재 탐색 모드가 가리키는 원본 위치 객체입니다.
  const location = state.explorationMode === "planned" ? state.plannedLocation : state.location;
  if (!location.measured) {
    return location;
  }
  // 실측 GPS 위치의 라벨은 정확도(m)가 끼워진 동적 문구라 UI_STRINGS_EN 사전(정확 일치)으로
  // 못 잡는다. normalizeMeasuredLocation()이 만들 때 고정해 둔 국문 라벨 대신, 조회 시점의
  // 화면 언어로 매번 새로 만들어 돌려준다.
  return {
    ...location,
    label: message("내 위치 (오차 {meters}m)", {
      meters: Math.round(toNumber(location.accuracyMeters, 0)),
    }),
  };
}

/**
 * 입력: 없음.
 * 출력: recommendation API가 받는 모드 값.
 * 역할: 화면의 planned/current 값을 서버의 planning/nearby 계약으로 변환합니다.
 * 호출 예시: query.set("mode", getApiRecommendationMode())
 */
function getApiRecommendationMode() {
  return state.explorationMode === "planned" ? "planning" : "nearby";
}

/**
 * 입력: preference API 원본 응답.
 * 출력: 화면에서 사용하는 관심사 상태.
 * 역할: 기존 6개 서버 카테고리만 보존하고 설정 여부를 함께 정규화합니다.
 * 호출 예시: state.preference = normalizePreference(payload)
 */
function normalizePreference(payload) {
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
 * 입력: 요청 종류, 요청 번호, 시작 세션과 선택적 모드.
 * 출력: 응답이 아직 최신인지 여부.
 * 역할: 계정이나 탐색 모드가 바뀐 뒤 도착한 이전 응답을 무시합니다.
 * 호출 예시: if (!isCurrentRequest("user", id, session)) return
 */
function isCurrentRequest(kind, requestId, sessionVersion, mode = null) {
  if (state.requestVersions[kind] !== requestId || state.sessionVersion !== sessionVersion) {
    return false;
  }
  return mode === null || state.explorationMode === mode;
}

/**
 * 입력: 서버의 questType 또는 v1 verificationType 문구.
 * 출력: 인증 5종 키.
 * 역할: 인증 방식이 없거나 한국어 문구로만 온 데이터를 v2 키로 맞춘다. (명세 §4.3)
 * 호출 예시: normalizeQuestType("사진 인증")
 */
function normalizeQuestType(rawType) {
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
function normalizeBadge(rawBadge) {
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
function normalizeNote(rawNote) {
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
    memo: note.memo || note.summary || "완료한 퀘스트가 수첩에 기록되었습니다.",
    photoRef: String(note.photoRef || note.objectKey || ""),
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
function normalizeGgumdori(rawGgumdori) {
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
    requiredCount: toNumber(ggumdori.requiredCount, ggumdori.themeCategory === "default" ? 0 : toNumber(ggumdori.tier, 1)),
    unlockedAt: String(ggumdori.unlockedAt || ggumdori.unlocked_at || ""),
    condition: ggumdori.condition || ggumdori.unlockCondition || "뱃지 조건 달성",
    imageRef: ggumdori.imageRef || ggumdori.imageUrl || "",
    detailImageRef: ggumdori.detailImageRef || ggumdori.imageRef || ggumdori.imageUrl || "",
    badgeImageRef: String(ggumdori.badgeImageRef || ""),
  };
}

/**
 * 입력: 퀘스트 인스턴스 식별자와 기본 상태.
 * 출력: 현재 표시할 퀘스트 상태.
 * 역할: 서버 응답 상태보다 사용자의 로컬 상호작용을 우선 반영한다.
 * 호출 예시: getQuestStatus("mock-nature-001", "recommended")
 */
function getQuestStatus(instanceId, fallbackStatus) {
  return state.questStatuses[instanceId] || fallbackStatus || "recommended";
}

/**
 * 입력: 퀘스트 상태 문자열.
 * 출력: 한국어 상태 라벨.
 * 역할: 서버 상태 코드를 사용자가 읽을 수 있는 문구로 바꾼다.
 * 호출 예시: getQuestStatusLabel("accepted")
 */
function getQuestStatusLabel(status) {
  // 퀘스트 상태별 한국어 라벨입니다.
  const labels = {
    recommended: "추천 가능",
    accepted: "진행 중",
    in_progress: "진행 중",
    completed: "완료",
    done: "완료",
  };

  return labels[status] || "추천 가능";
}

/**
 * 입력: 퀘스트 상태 문자열.
 * 출력: 상태 태그 CSS 클래스.
 * 역할: 상태별 색상 표현을 통일한다.
 * 호출 예시: getQuestStatusClass("completed")
 */
function getQuestStatusClass(status) {
  if (status === "completed" || status === "done") {
    return "status-badge status-badge--done";
  }

  if (status === "accepted" || status === "in_progress") {
    return "status-badge status-badge--active";
  }

  if (status === "review" || status === "in_review") {
    return "status-badge status-badge--locked";
  }

  return "status-badge status-badge--available";
}

/**
 * 입력: 없음.
 * 출력: NAVER Maps SDK 사용 가능 여부.
 * 역할: 동적으로 로드한 SDK가 지도 네임스페이스를 제공하는지 확인한다.
 * 호출 예시: if (hasNaverMaps()) syncNaverMapMarkers()
 */
function hasNaverMaps() {
  return Boolean(window.naver && window.naver.maps);
}

/**
 * 입력: NAVER Maps 설정 응답.
 * 출력: 정규화된 지도 설정 객체.
 * 역할: 기존 정적 서버와 baseline 앱 API의 서로 다른 필드명을 같은 구조로 맞춘다.
 * 호출 예시: state.naverMapConfig = normalizeNaverMapConfig(payload)
 */
function normalizeNaverMapConfig(payload) {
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
 * 입력: NAVER Maps API Key ID.
 * 출력: SDK 로딩 Promise.
 * 역할: 브라우저에서 NAVER Dynamic Map SDK를 한 번만 동적으로 불러온다.
 * 호출 예시: await loadNaverMapsSdk(keyId)
 */
function loadNaverMapsSdk(keyId) {
  if (hasNaverMaps()) {
    state.naverMapLoadState = "ready";
    return Promise.resolve();
  }

  if (state.naverMapSdkPromise) {
    return state.naverMapSdkPromise;
  }

  state.naverMapLoadState = "loading";
  state.naverMapSdkPromise = new Promise((resolve, reject) => {
    // 이미 삽입된 NAVER SDK 스크립트입니다.
    const existingScript = document.querySelector("script[data-naver-maps-sdk]");
    if (existingScript) {
      existingScript.addEventListener("load", () => {
        if (hasNaverMaps()) {
          resolve();
        } else {
          reject(new Error("NAVER Maps SDK namespace is missing."));
        }
      });
      existingScript.addEventListener("error", () => reject(new Error("NAVER Maps SDK loading failed.")));
      return;
    }

    // 새로 삽입할 NAVER SDK 스크립트입니다.
    const script = document.createElement("script");
    // 변수 의미: 지도 도로명/POI 라벨 언어입니다. SDK 로딩 시점에 고정되므로 이후 언어를
    // 바꾸면 다음 새로고침부터 반영됩니다.
    const mapLanguage = getLanguageMeta(state.uiLanguage).map;
    script.src = `${NAVER_MAPS_SDK_URL}?ncpKeyId=${encodeURIComponent(keyId)}&language=${mapLanguage}`;
    script.async = true;
    script.dataset.naverMapsSdk = "true";
    script.onload = () => {
      if (hasNaverMaps()) {
        state.naverMapLoadState = "ready";
        resolve();
        return;
      }
      state.naverMapLoadState = "failed";
      reject(new Error("NAVER Maps SDK namespace is missing."));
    };
    script.onerror = () => {
      state.naverMapLoadState = "failed";
      state.naverMapSdkPromise = null;
      reject(new Error("NAVER Maps SDK loading failed."));
    };
    document.head.append(script);
  });

  return state.naverMapSdkPromise;
}

/**
 * 입력: 숫자 하나로 묶은 장소 목록.
 * 출력: NAVER Maps HTML 마커 아이콘.
 * 역할: 여러 장소가 모인 자리에 핀 대신 장소 수를 보여 준다.
 * 호출 예시: const icon = buildNaverClusterIcon(places)
 */
function buildNaverClusterIcon(places) {
  const size = getClusterSize(places.length);
  const label = escapeHtml(message("장소 {count}곳이 모여 있어요. 누르면 확대돼요.", { count: places.length }));
  return {
    content: `<button class="map-cluster" type="button" style="--cluster-size: ${size}px" aria-label="${label}">${places.length}</button>`,
    // 핀처럼 아래 가운데가 좌표에 놓이게 한다.
    anchor: new window.naver.maps.Point(size / 2, size),
  };
}

/**
 * 입력: 숫자 하나로 묶은 장소 목록.
 * 출력: 없음.
 * 역할: 묶인 장소가 갈라져 보일 만큼 그 자리로 확대한다.
 * 호출 예시: openMapCluster(places)
 */
function openMapCluster(places) {
  const average = (key) => places.reduce((sum, place) => sum + place[key], 0) / places.length;
  const map = state.naverMapInstance;
  map.morph(
    new window.naver.maps.LatLng(average("placeLatitude"), average("placeLongitude")),
    getClusterZoom(places, map.getZoom()),
  );
}

/**
 * 입력: 추천 항목, 일정 순번(없으면 null), getPinLook()이 정한 모양, 선택 여부, 이 핀에 가려진 장소 수.
 * 출력: NAVER Maps HTML 마커 아이콘.
 * 역할: 기존 간단 지도와 같은 배지형 마커를 실제 NAVER 지도 위에 올린다.
 * 호출 예시: const icon = buildNaverPlaceMarkerIcon(place, null, getPinLook(place, 14, true, null), true)
 */
function buildNaverPlaceMarkerIcon(place, itineraryOrder, look, isSelected, more = 0) {
  // 선택 상태 클래스입니다.
  const selectedClass = isSelected ? " is-selected" : "";
  // 변수 의미: 계획한 퀘스트 목록에 담긴 순번(1부터)입니다. 없으면 null입니다.
  const itineraryClass = itineraryOrder ? " is-itinerary" : "";
  // HTML 마커에 넣을 안전한 장소명입니다.
  const safePlaceName = escapeHtml(place.placeName);
  // 일정에 담긴 장소는 핀 위에 방문 순번을 얹어, 순서와 장소 종류를 함께 보여 줍니다.
  const orderMarkup = itineraryOrder ? `<span class="map-pin-order">${itineraryOrder}</span>`
    : more > 0 ? `<span class="map-pin-more">+${more}</span>` : "";
  // 화면 낭독기가 읽을 장소 종류입니다.
  const kindLabel = getPlaceKindLabel(place);
  const accessibleName = kindLabel ? `${safePlaceName}, ${escapeHtml(kindLabel)}` : safePlaceName;
  // NAVER Maps가 렌더링할 HTML 마커입니다.
  const content = `
    <button class="naver-marker is-${look.size}${look.isMarket ? " is-market" : ""}${look.isLandmark ? " is-landmark" : ""}${selectedClass}${itineraryClass}" type="button" aria-label="${accessibleName}">
      <img class="map-pin" src="/assets/markers/marker-${getPlaceArtName(place)}.svg" alt="" draggable="false" />
      ${orderMarkup}
      ${look.hasLabel ? `<span class="naver-marker-label">${safePlaceName}</span>` : ""}
    </button>
  `;

  return {
    content,
    // 핀의 뾰족한 끝이 좌표에 놓이게 한다. 이름표 길이와 상관없이 버튼 폭은 핀 폭이다.
    anchor: new window.naver.maps.Point(PIN_SIZES[look.size].anchorX, PIN_SIZES[look.size].anchorY),
  };
}

/**
 * 입력: 없음.
 * 출력: NAVER Maps 현재 위치 마커 아이콘.
 * 역할: 지도 위에 사용자 기준 위치를 별도 점으로 표시한다.
 * 호출 예시: marker.setIcon(buildNaverPositionMarkerIcon())
 */
function buildNaverPositionMarkerIcon() {
  return {
    content: createPlayerLocationMarker(),
    size: new window.naver.maps.Size(88, 104),
    // 캐릭터의 발이 놓인 바닥 원의 중심을 실제 좌표에 고정한다.
    anchor: new window.naver.maps.Point(44, 76),
  };
}

function createPlayerLocationMarker() {
  const item = getSelectedGgumdori();
  const label = state.location.measured ? "내 위치" : "보는 위치";
  const marker = createElement("div", "player-location-marker");
  marker.setAttribute("role", "img");
  marker.setAttribute("aria-label", `${message(label)} · ${message(item?.name || "기본 꿈돌이")}`);
  marker.append(createElement("span", "player-location-marker__ring"));
  marker.append(createElement("span", "player-location-marker__shadow"));
  // 산책로의 캐릭터와 같은 도트 엔진으로 숨 쉬고, 깜빡이고, 걷습니다. (map-companion.js)
  const character = createElement("map-companion", "player-location-marker__character");
  character.dataset.ref = getGgumdoriImageRef(item);
  marker.append(character, createElement("span", "player-location-marker__label", label));
  return marker;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 서비스워커를 등록해 PWA 캐시를 활성화한다.
 * 호출 예시: registerServiceWorker()
 */
function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  navigator.serviceWorker
    .register("./service-worker.js?v=20260910-2", { updateViaCache: "none" })
    .then((registration) => {
      // 이미 대기 중인 새 버전이 있으면 바로 알립니다.
      if (registration.waiting) {
        showUpdateNotice(registration.waiting);
      }

      // 새 버전을 발견하면 설치가 끝난 뒤 알립니다. (명세 §14.1)
      registration.addEventListener("updatefound", () => {
        // 지금 설치되고 있는 서비스워커입니다.
        const installing = registration.installing;
        if (!installing) {
          return;
        }
        installing.addEventListener("statechange", () => {
          // 기존 워커가 있는 상태에서 설치가 끝나면 새 버전이 대기 중입니다.
          if (installing.state === "installed" && navigator.serviceWorker.controller) {
            showUpdateNotice(installing);
          }
        });
      });

      registration.update();
    })
    .catch(() => {
      // 오프라인 저장만 못 쓰는 상태라 화면 이용에는 지장이 없습니다. 사용자에게는 알리지 않습니다.
      console.warn("Service worker registration failed.");
    });

  // 새 워커가 제어를 넘겨받으면 화면을 한 번 새로 불러옵니다.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (swReloading) {
      return;
    }
    swReloading = true;
    window.location.reload();
  });
}

/**
 * 입력: 대기 중인 서비스워커.
 * 출력: 없음.
 * 역할: 새 버전이 준비됐음을 알리고 사용자가 수락하면 적용한다. (명세 §14.1)
 * 호출 예시: showUpdateNotice(registration.waiting)
 */
function showUpdateNotice(waitingWorker) {
  // 안내 막대입니다. 이미 떠 있으면 다시 만들지 않습니다.
  if (select("#update-notice")) {
    return;
  }

  const bar = createElement("div", "update-notice");
  bar.id = "update-notice";
  bar.setAttribute("role", "status");
  bar.setAttribute("aria-live", "polite");
  bar.append(createElement("span", "", "새 버전이 준비됐어요."));

  const applyButton = createElement("button", "px-button px-button--primary", "새로고침");
  applyButton.type = "button";
  applyButton.addEventListener("click", () => {
    // 대기 중인 워커에게 즉시 활성화를 요청합니다. controllerchange 가 새로고침을 맡습니다.
    waitingWorker.postMessage("SKIP_WAITING");
  });

  const laterButton = createElement("button", "px-button px-button--ghost", "나중에");
  laterButton.type = "button";
  laterButton.addEventListener("click", () => bar.remove());

  bar.append(applyButton, laterButton);
  document.body.append(bar);
}

/**
 * 입력: 정상 연결 여부, 알릴 문구, 알림에 붙일 단추 { label, onClick }(없으면 null).
 * 출력: 없음.
 * 역할: 처리 결과나 연결 문제를 화면 아래쪽에 잠깐 알린다. 알릴 것이 없으면 감춘다.
 * 호출 예시: updateSystemStatus(true, "일정에서 뺐어요.", { label: "되돌리기", onClick: restore })
 */
function updateSystemStatus(isHealthy, message = "", action = null) {
  const statusElement = select("#system-status");
  if (!statusElement) {
    return;
  }

  window.clearTimeout(state.statusTimer);
  statusElement.textContent = message;
  statusElement.hidden = !message;
  statusElement.classList.toggle("is-error", !isHealthy);
  if (action) {
    const button = createElement("button", "app-toast__action", action.label);
    button.type = "button";
    button.addEventListener("click", () => {
      statusElement.hidden = true;
      action.onClick();
    });
    statusElement.append(button);
  }
  if (message) {
    // 누를 단추가 있으면 읽고 고를 시간을 더 줍니다.
    state.statusTimer = window.setTimeout(() => { statusElement.hidden = true; }, action ? 7000 : 4200);
  }
}

/**
 * 입력: 없음.
 * 출력: 현재 선택된 꿈돌이 항목 또는 첫 해금 항목.
 * 역할: 홈 상단에서 대표 꿈돌이를 안정적으로 표시한다.
 * 호출 예시: const selected = getSelectedGgumdori()
 */
function getSelectedGgumdori() {
  // 저장된 선택 ID와 일치하는 꿈돌이입니다.
  const selected = state.ggumdori.find((item) => item.id === state.selectedGgumdoriId);

  if (selected?.unlocked) {
    return selected;
  }

  return state.ggumdori.find((item) => item.unlocked) || null;
}

/**
 * 입력: 이벤트 이름과 함께 보낼 값.
 * 출력: 없음.
 * 역할: 배경 산책로의 대표 꿈돌이(companion.js)에게 상태 변화를 알린다.
 * 호출 예시: notifyCompanion("emote", { emotion: "love", text: "고마워요!" })
 */
function notifyCompanion(type, detail) {
  if (typeof CustomEvent === "function") {
    document.dispatchEvent(new CustomEvent(`questbook:${type}`, { detail }));
  }
}

/**
 * 입력: 없음.
 * 출력: 지금 대표와 함께 걷는 캐릭터 배열.
 * 역할: 저장된 친구 가운데 산책로에 설 수 있는 캐릭터를 고른다.
 * 호출 예시: getFriends().length
 */
function getFriends() {
  return getWalkingFriends(state.friendIds, state.ggumdori, getSelectedGgumdori()?.id);
}

/**
 * 입력: 방금 데려온 친구 ID(없으면 빈 문자열).
 * 출력: 없음.
 * 역할: 산책로에 함께 걷는 친구를 알린다. 방금 데려온 친구는 인사를 한다.
 * 호출 예시: syncFriends("family_nebeu")
 */
function syncFriends(joinedId = "") {
  notifyCompanion("friends", {
    friends: getFriends().map((item) => ({ id: item.id, ref: getGgumdoriImageRef(item), name: item.name })),
    joinedId,
  });
}

/**
 * 입력: 꿈돌이 이미지 경로와 감정 이름.
 * 출력: 감정을 이어서 보여 주는 HTMLElement.
 * 역할: 도트로 표정을 그리는 ggumdori-emote 요소를 만든다.
 * 호출 예시: createGgumdoriEmote(getGgumdoriImageRef(item), "happy")
 */
function createGgumdoriEmote(ref, emotion) {
  const element = createElement("ggumdori-emote", "ggumdori-emote");
  element.dataset.ref = ref;
  element.dataset.emotion = emotion;
  element.setAttribute("aria-hidden", "true");
  return element;
}

/**
 * 입력: 정적(.png) 꿈돌이 이미지 경로.
 * 출력: 같은 이름의 움직이는(.gif) 이미지 경로(없으면 원본 그대로).
 * 역할: 캐릭터가 노출되는 모든 화면(홈 프로필 카드, 도감, 지도 마커, 드로어·마이페이지)에서
 *       움직이는 꿈돌이를 일관되게 보여달라는 요청에 따라, DB의 image_ref(.png)를 화면
 *       표시 시점에만 .gif로 바꿔치기한다. 기본 꿈돌이(.svg)처럼 움직이는 버전이 없는
 *       이미지는 그대로 둔다.
 * 호출 예시: image.src = toAnimatedGgumdoriRef(item.imageRef)
 */
function toAnimatedGgumdoriRef(ref) {
  if (ref === DEFAULT_GGUMDORI_IMAGE) {
    return DEFAULT_GGUMDORI_ANIMATED_IMAGE;
  }
  // "nature-1.png"처럼 번호만 붙은 예전 그림은 움직이는 짝이 없어 그대로 씁니다.
  if (/\/[a-z]+-\d\.png(\?.*)?$/i.test(ref)) {
    return ref;
  }
  return String(ref || "").replace(/\.png(\?.*)?$/i, ".gif$1");
}

function getGgumdoriImageRef(item, detail = false, animated = false) {
  const id = item?.id || item?.ggumdoriId || "";
  if (!item || id === "ggumdori_default_1" || item.name === "기본 꿈돌이" || item.ggumdoriName === "기본 꿈돌이") {
    return animated ? DEFAULT_GGUMDORI_ANIMATED_IMAGE : DEFAULT_GGUMDORI_IMAGE;
  }
  const ref = (detail && (item.detailImageRef || item.ggumdoriDetailImageRef))
    || item.imageRef || item.ggumdoriImageRef || DEFAULT_GGUMDORI_IMAGE;
  return animated ? toAnimatedGgumdoriRef(ref) : ref;
}

// 새 기본 이미지까지 실패하면 기존 기본 SVG로 대체하며 무한 재요청을 막는다.
// 움직이는 GIF가 없는 꿈돌이(culture-1 등 옛 그림)는 기본 꿈돌이로 넘어가기 전에 같은 이름의
// 정지 PNG를 먼저 시도해 다른 캐릭터로 보이지 않게 한다.
function setGgumdoriImageSource(image, primaryRef) {
  const primary = primaryRef || DEFAULT_GGUMDORI_IMAGE;
  const stillFallback = primary.replace(/\.gif(\?.*)?$/i, ".png$1");
  const sources = [...new Set([primary, stillFallback, DEFAULT_GGUMDORI_IMAGE])];
  let index = 0;
  const onError = () => {
    if (index + 1 < sources.length) image.src = sources[++index];
    else image.removeEventListener("error", onError);
  };
  image.addEventListener("error", onError);
  image.src = sources[0];
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 현재 화면을 문서에 적어 두고, 색인 탭에 없는 마이페이지에서만 뒤로가기 버튼을 보인다.
 * 호출 예시: renderAppHeader()
 */
function renderAppHeader() {
  const backButton = select("#app-back-button");
  if (backButton) {
    backButton.hidden = NAVIGATION_ITEMS.includes(state.activeView);
  }
  document.body.dataset.activeView = state.activeView;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 상단 색인 탭을 그리고 현재 화면, 진행 중인 퀘스트 수, 새 꿈돌이를 표시한다.
 * 호출 예시: renderIndexTabs()
 */
function renderIndexTabs() {
  const navigation = select("#index-tabs");
  if (!navigation) {
    return;
  }

  // 다시 그리면 눌린 탭이 사라지므로, 포커스가 탭에 있었는지 기억해 둡니다.
  const focusedView = navigation.contains(document.activeElement)
    ? document.activeElement.dataset.viewTarget
    : "";
  const activeCount = getActiveQuests().length;

  navigation.replaceChildren(...NAVIGATION_ITEMS.map((viewId) => {
    const meta = VIEW_META[viewId];
    const isActive = state.activeView === viewId;
    const button = createElement("button", `index-tab${isActive ? " is-active" : ""}`);
    button.type = "button";
    button.dataset.viewTarget = viewId;
    button.style.setProperty("--cat-color", meta.accent);
    // 현재 메뉴는 aria-current 와 시각 표시를 함께 제공합니다. (명세 §7.2)
    if (isActive) {
      button.setAttribute("aria-current", "page");
    }

    // 아이콘은 보조 표시이므로 보조기기에서는 이름만 읽습니다.
    const icon = createElement("span", "px-icon", meta.icon);
    icon.setAttribute("aria-hidden", "true");
    button.append(icon, createElement("span", "index-tab__label", meta.tabLabel ? localize(...meta.tabLabel) : meta.label));
    if (viewId === "quests" && activeCount > 0) {
      const badge = createElement("span", "index-tab__count", String(activeCount));
      badge.setAttribute("aria-label", message("진행 중 {count}개", { count: activeCount }));
      button.append(badge);
    }
    if (viewId === "collection" && state.hasNewGgumdori) {
      button.append(createElement("span", "index-tab__new", localize("새 꿈돌이", "New")));
    }
    return button;
  }));

  navigation.querySelector(`[data-view-target="${focusedView}"]`)?.focus({ preventScroll: true });

  // 탭을 접어 두어도 지금 화면 이름과 진행 중인 퀘스트 수는 손잡이에 보입니다.
  const handleName = select("#tabs-handle-name");
  const handleCount = select("#tabs-handle-count");
  if (handleName && handleCount) {
    const meta = VIEW_META[state.activeView];
    handleName.textContent = meta.tabLabel ? localize(...meta.tabLabel) : meta.label;
    handleCount.hidden = activeCount === 0;
    handleCount.textContent = message("진행 중 {count}개", { count: activeCount });
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 드로어 상단의 사용자 요약을 채운다.
 * 호출 예시: renderDrawerProfile()
 */
function renderDrawerProfile() {
  // 드로어와 마이페이지가 같은 형태의 계정 요약을 공유합니다.
  const targets = [select("#drawer-profile"), select("#me-account-panel")].filter(Boolean);

  if (targets.length === 0) {
    return;
  }

  // 홈 대표로 지정한 꿈돌이입니다.
  const selected = getSelectedGgumdori();

  targets.forEach((target) => {
    target.replaceChildren();

    // 대표 꿈돌이 썸네일입니다.
    const art = createElement("div", "drawer-profile__art");
    const image = document.createElement("img");
    // 드로어와 마이페이지 둘 다(이 함수가 공유) 다른 곳과 동일하게 움직이는 GIF로 보여준다.
    setGgumdoriImageSource(image, getGgumdoriImageRef(selected, false, true));
    image.alt = `${selected?.name || "기본 꿈돌이"} 대표 캐릭터`;
    art.append(image);

    // 닉네임과 레벨을 담는 영역입니다.
    const meta = createElement("div", "drawer-profile__meta");
    const nameRow = createElement("div", "context-row");
    nameRow.append(
      createElement("span", "nav-link__label", displayNickname(state.user.nickname) || localize("모험가", "Adventurer")),
      createElement("span", "level-pill px-counter", `Lv.${toNumber(state.user.level, 1)}`),
    );
    meta.append(nameRow, createElement("span", "nav-link__desc", state.user.title || "대전 탐험가"));

    target.append(art, meta);
  });
}

/**
 * 입력: 없음.
 * 출력: 드로어가 열려 있는지 여부.
 * 역할: 뒤로가기·Esc 처리에서 드로어 상태를 한 곳에서 판단한다.
 * 호출 예시: if (isDrawerOpen()) closeDrawer()
 */
function isDrawerOpen() {
  return Boolean(select("#app-drawer")?.classList.contains("is-open"));
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 우측 책갈피 드로어를 열고 포커스를 드로어 안에 가둔다. (명세 §7.2)
 * 호출 예시: openDrawer()
 */
function openDrawer() {
  // 드로어 패널입니다.
  const drawer = select("#app-drawer");
  // 배경을 덮는 딤 레이어입니다.
  const scrim = select("#drawer-scrim");
  // 드로어를 연 책갈피 손잡이입니다.
  const handle = select("#bookmark-handle");

  if (!drawer || drawer.classList.contains("is-open")) {
    return;
  }

  // 닫을 때 포커스를 되돌릴 요소를 기억합니다.
  state.drawerReturnFocus = document.activeElement;
  state.drawerClosing = false;

  drawer.hidden = false;
  if (scrim) {
    scrim.hidden = false;
  }
  handle?.setAttribute("aria-expanded", "true");
  // hidden 을 푼 직후 레이아웃을 한 번 읽어야 슬라이드가 시작 위치부터 보입니다.
  // requestAnimationFrame 은 탭이 백그라운드일 때 멈추므로 쓰지 않습니다.
  void drawer.offsetWidth;
  drawer.classList.add("is-open");

  document.body.dataset.drawerOpen = "true";
  select("#drawer-close")?.focus({ preventScroll: true });

  // 브라우저 뒤로가기로도 닫히도록 히스토리 항목을 하나 쌓습니다. (명세 §7.2)
  window.history.pushState({ drawerOpen: true }, "", `#view-${state.activeView}`);
}

/**
 * 입력: 히스토리 이동으로 닫히는지 여부.
 * 출력: 없음.
 * 역할: 드로어를 닫고 포커스를 열기 전 요소로 되돌린다.
 * 호출 예시: closeDrawer()
 */
function closeDrawer(fromHistory = false) {
  // 드로어 패널입니다.
  const drawer = select("#app-drawer");
  // 배경을 덮는 딤 레이어입니다.
  const scrim = select("#drawer-scrim");
  // 책갈피 손잡이입니다.
  const handle = select("#bookmark-handle");

  // 이미 닫혀 있으면 아무것도 하지 않습니다.
  // 이 검사를 history.back() 보다 먼저 해야 중복 호출이 앱 밖으로 나가지 않습니다.
  if (!drawer || !drawer.classList.contains("is-open")) {
    return;
  }

  // 뒤로가기가 아닌 경로로 닫을 때는 쌓아 둔 히스토리 항목을 먼저 되감습니다.
  // popstate 가 다시 이 함수를 fromHistory 로 호출해 실제 닫기를 수행합니다.
  if (!fromHistory && window.history.state?.drawerOpen) {
    // history.back() 은 비동기라 popstate 전에 다시 불릴 수 있습니다.
    // 표시를 남겨 두 번 되감아 앱 밖으로 나가는 일을 막습니다.
    if (state.drawerClosing) {
      return;
    }
    state.drawerClosing = true;
    window.history.back();
    return;
  }

  state.drawerClosing = false;

  drawer.classList.remove("is-open");
  if (scrim) {
    scrim.hidden = true;
  }
  handle?.setAttribute("aria-expanded", "false");
  delete document.body.dataset.drawerOpen;

  // 슬라이드가 끝난 뒤에 hidden 을 돌려놓아 보조기기에서 감춥니다.
  window.setTimeout(() => {
    if (!drawer.classList.contains("is-open")) {
      drawer.hidden = true;
    }
  }, 200);

  // 포커스는 드로어를 열었던 요소로 되돌립니다.
  const target =
    state.drawerReturnFocus instanceof HTMLElement && state.drawerReturnFocus.isConnected
      ? state.drawerReturnFocus
      : handle;
  target?.focus({ preventScroll: true });
  state.drawerReturnFocus = null;
}

/**
 * 입력: Tab 키 이벤트.
 * 출력: 없음.
 * 역할: 드로어가 열린 동안 포커스가 드로어 밖으로 나가지 않게 한다. (명세 §7.2)
 * 호출 예시: trapDrawerFocus(event)
 */
function trapDrawerFocus(event) {
  // 드로어 패널입니다.
  const drawer = select("#app-drawer");

  if (!drawer || !drawer.classList.contains("is-open")) {
    return;
  }

  // 드로어 안에서 포커스를 받을 수 있는 요소들입니다.
  const focusable = Array.from(
    drawer.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"),
  ).filter((element) => !element.hasAttribute("disabled") && element.offsetParent !== null);

  if (focusable.length === 0) {
    return;
  }

  // 순환의 양 끝 요소입니다.
  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return;
  }

  if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  }
}

/**
 * 입력: 없음.
 * 출력: 모션을 줄여야 하면 true.
 * 역할: OS 설정과 앱 설정 중 하나라도 켜지면 전환 연출을 생략한다. (명세 §7.3)
 * 호출 예시: if (prefersReducedMotion()) { ... }
 */
function prefersReducedMotion() {
  return (
    state.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * 입력: 전환할 화면 ID, URL 해시 갱신 여부, 뒤로가기 버튼이 호출한 것인지 여부.
 * 출력: 없음.
 * 역할: 단일 PWA 안에서 최상위 화면을 책장 넘김으로 전환한다. (명세 §7.3)
 *       뒤로가기가 아닌 일반 이동일 때만 이전 화면을 뒤로가기 스택에 쌓는다.
 * 호출 예시: setActiveView("quests")
 */
function setActiveView(viewId, shouldUpdateHash = true, isBackNavigation = false) {
  if (!VIEW_META[viewId]) {
    return;
  }

  // 같은 화면을 다시 고른 경우인지 여부입니다. 연출을 반복하지 않습니다.
  const isSameView = state.activeView === viewId;
  // 되돌리기 같은 단추가 있는 알림은 그 일을 한 화면에서만 뜻이 통합니다.
  if (!isSameView && select("#system-status .app-toast__action")) {
    updateSystemStatus(true);
  }

  // 대화에서 다른 화면으로 넘어가면 대화를 닫습니다.
  guideTalk.close();

  // 초기 로드·로그아웃 복원(shouldUpdateHash=false)과 뒤로가기 자체는 스택에 쌓지 않습니다.
  // 그 외의 명시적 화면 이동만 "돌아갈 곳"으로 기록합니다.
  if (!isSameView && shouldUpdateHash && !isBackNavigation && VIEW_META[state.activeView]) {
    state.viewHistory.push(state.activeView);
  }

  state.activeView = viewId;
  if (viewId === "collection") {
    state.hasNewGgumdori = false;
  }

  if (viewId === "home" && (!isSameView || shouldUpdateHash) && state.accessToken && !IS_DESIGN_PREVIEW && !IS_HOSTED_STATIC_PREVIEW) {
    void loadUser();
  }

  // 모든 화면 패널입니다.
  const panels = document.querySelectorAll("[data-view-panel]");
  panels.forEach((panel) => {
    // 현재 패널이 활성 화면인지 여부입니다.
    const isActive = panel.dataset.viewPanel === viewId;
    panel.hidden = !isActive;
    panel.classList.toggle("is-active", isActive);
    panel.classList.remove("is-turning");
  });

  // 활성 패널입니다. 책장 넘김과 포커스 이동의 대상입니다.
  const activePanel = select(`[data-view-panel="${viewId}"]`);

  // 메뉴 이동에만 짧은 종이 전환을 씁니다. 모션 줄이기에서는 즉시 전환합니다.
  if (activePanel && !isSameView && !prefersReducedMotion()) {
    activePanel.classList.add("is-turning");
    activePanel.addEventListener(
      "animationend",
      () => activePanel.classList.remove("is-turning"),
      { once: true },
    );
  }

  renderAppHeader();
  renderIndexTabs();
  syncLocationWalker();

  if (viewId === "home" && !state.naverMapInstance) {
    // 다른 화면에서 새로 고쳤으면 지도를 아직 만들지 않았습니다.
    renderMapView();
  }
  if (viewId === "today") {
    // 숨은 화면에서는 동선을 그릴 자리를 잴 수 없어, 화면이 보인 뒤 시작합니다.
    renderToday();
  }

  if (!isSameView) {
    // 이전 화면의 소개가 떠 있으면 닫고, 새 화면 소개를 띄웁니다.
    closeViewTutorial();
    maybeShowViewTutorial(viewId);
    maybeShowEventPopup();
  }

  if (shouldUpdateHash) {
    window.history.replaceState(null, "", `#view-${viewId}`);
  }

  // 모바일 화면 전환 시 스크롤을 상단으로 돌린다.
  const main = select("#main-content");
  if (main) {
    main.scrollTop = 0;
  }
  window.scrollTo({ top: 0 });

  // 새 화면 도착 후 화면 제목으로 포커스를 옮깁니다. (명세 §7.3)
  if (!isSameView) {
    // 화면 제목 요소입니다. 시각적으로 감춘 제목도 포커스 대상이 됩니다.
    const heading = activePanel?.querySelector("h2");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 뒤로가기 스택에서 바로 이전 화면을 꺼내 그 화면으로 돌아간다.
 * 호출 예시: goToPreviousView()
 */
function goToPreviousView() {
  // 스택에서 꺼낸 이전 화면입니다. 없으면 아무 것도 하지 않습니다.
  const previousView = state.viewHistory.pop();
  if (!previousView) {
    return;
  }
  setActiveView(previousView, true, true);
}

// 현재 열려 있는 화면 스포트라이트 튜토리얼입니다({ viewId, target } 또는 null).
let activeViewTutorial = null;

/**
 * 입력: 없음.
 * 출력: 이미 안내를 본 화면 id를 key로 하는 객체.
 * 역할: 저장된 스포트라이트 튜토리얼 해제 상태를 읽는다.
 * 호출 예시: const dismissed = readDismissedViewTutorials()
 */
function readDismissedViewTutorials() {
  try {
    const saved = JSON.parse(readStorageValue(VIEW_TUTORIAL_DISMISSED_KEY) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch (error) {
    return {};
  }
}

/**
 * 입력: 화면 id.
 * 출력: 없음.
 * 역할: 해당 화면의 스포트라이트 튜토리얼을 앞으로 다시 보여 주지 않도록 저장한다.
 * 호출 예시: dismissViewTutorial("home")
 */
function dismissViewTutorial(viewId) {
  const dismissed = readDismissedViewTutorials();
  dismissed[viewId] = true;
  writeStorageValue(VIEW_TUTORIAL_DISMISSED_KEY, JSON.stringify(dismissed));
}

/**
 * 입력: 화면 id.
 * 출력: 없음.
 * 역할: 이 화면에 등록된 스포트라이트 안내가 있고 아직 본 적이 없다면 보여 준다.
 * 로그인 전(온보딩 화면)이나 정적 미리보기 모드에서는 계정별 설정이 의미가 없어 건너뛴다.
 * 호출 예시: maybeShowViewTutorial("home")
 */
function maybeShowViewTutorial(viewId) {
  const tip = VIEW_TUTORIAL_TIPS[viewId];
  if (!tip || !state.accessToken || IS_DESIGN_PREVIEW || IS_HOSTED_STATIC_PREVIEW) {
    return;
  }
  if (readDismissedViewTutorials()[viewId]) {
    return;
  }
  // 취향 조사를 먼저 묻습니다. 조사가 필요한지 아직 모르는 동안에도 기다립니다.
  if (state.tasteSurvey || needsTasteSurvey() || ["idle", "loading"].includes(state.userLoadState)) {
    return;
  }

  // 화면 전환(책장 넘김) 애니메이션이 끝나고 대상 요소가 자리 잡은 뒤 위치를 잽니다.
  window.requestAnimationFrame(() => {
    // 백그라운드 탭에서는 이 콜백이 한참 뒤에 돌 수 있어, 그 사이 화면이 바뀌었으면 띄우지 않습니다.
    if (state.activeView !== viewId) {
      return;
    }
    const target = document.querySelector(`[data-view-panel="${viewId}"] ${tip.targetSelector}`);
    if (!target) {
      return;
    }
    activeViewTutorial = { viewId, target };
    renderViewTutorial();
  });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: activeViewTutorial 상태에 맞춰 스포트라이트 오버레이를 그리거나 지운다.
 * 호출 예시: renderViewTutorial()
 */
function renderViewTutorial() {
  const layer = select("#view-tutorial-layer");
  if (!layer) {
    return;
  }

  if (!activeViewTutorial) {
    layer.hidden = true;
    layer.replaceChildren();
    window.removeEventListener("resize", repositionViewTutorialHighlight);
    return;
  }

  const tip = VIEW_TUTORIAL_TIPS[activeViewTutorial.viewId];
  layer.hidden = false;
  layer.replaceChildren();

  // 배경을 어둡게 덮는 층입니다. 눌러도 확인과 같은 효과입니다.
  const scrim = createElement("div", "tutorial-scrim");
  scrim.addEventListener("click", () => closeViewTutorial());

  // 소개 대상 버튼 주위의 밝은 테두리입니다. 위치는 repositionViewTutorialHighlight가 잡습니다.
  const highlight = createElement("div", "tutorial-highlight");
  highlight.id = "view-tutorial-highlight";

  const callout = createElement("section", "tutorial-callout");
  callout.setAttribute("role", "dialog");
  callout.setAttribute("aria-modal", "true");

  const title = createElement("h2", "tutorial-callout__title", tip.title);
  title.id = "view-tutorial-title";
  callout.setAttribute("aria-labelledby", "view-tutorial-title");

  const text = createElement("p", "tutorial-callout__text", tip.text);

  const confirmButton = createElement("button", "px-button px-button--primary tutorial-callout__confirm", "확인");
  confirmButton.type = "button";
  confirmButton.addEventListener("click", () => closeViewTutorial());

  callout.append(title, text, confirmButton);

  layer.append(scrim, highlight, callout);

  repositionViewTutorialHighlight();
  window.addEventListener("resize", repositionViewTutorialHighlight);
  confirmButton.focus({ preventScroll: true });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 대상 요소의 최신 위치에 맞춰 스포트라이트 테두리를 다시 그린다(화면 회전·리사이즈 대응).
 * 호출 예시: repositionViewTutorialHighlight()
 */
function repositionViewTutorialHighlight() {
  if (!activeViewTutorial) {
    return;
  }
  const highlight = select("#view-tutorial-highlight");
  if (!highlight) {
    return;
  }
  // 하이라이트 테두리와 대상 버튼 사이의 여유 간격입니다.
  const padding = 8;
  const rect = activeViewTutorial.target.getBoundingClientRect();
  // 화면 폭을 다 쓰는 대상도 테두리 네 변이 모두 보이게 화면 안쪽에서 멈춥니다.
  const left = Math.max(rect.left - padding, 6);
  const right = Math.min(rect.right + padding, window.innerWidth - 6);
  highlight.style.top = `${rect.top - padding}px`;
  highlight.style.left = `${left}px`;
  highlight.style.width = `${right - left}px`;
  highlight.style.height = `${rect.height + padding * 2}px`;
  // 안내 글이 가리키는 대상을 덮지 않게 반대쪽에 놓습니다.
  const isLow = rect.top + rect.height / 2 > window.innerHeight / 2;
  select("#view-tutorial-layer .tutorial-callout").dataset.place = isLow ? "top" : "bottom";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 스포트라이트 튜토리얼을 닫는다. 한 번 본 안내는 이 기기에서 다시 뜨지 않는다.
 * 호출 예시: closeViewTutorial()
 */
function closeViewTutorial() {
  if (!activeViewTutorial) {
    return;
  }
  dismissViewTutorial(activeViewTutorial.viewId);
  activeViewTutorial = null;
  renderViewTutorial();
  maybeShowEventPopup();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 상단 무대에 마이페이지 단추를 그린다. 캐릭터를 가리지 않게 사람 그림과 작은 레벨만 둔다.
 * 호출 예시: renderProfile()
 */
function renderProfile() {
  const panel = select("#profile-panel");
  if (!panel) {
    return;
  }

  if (!IS_DESIGN_PREVIEW && !IS_HOSTED_STATIC_PREVIEW && state.userLoadState !== "ready") {
    const isLoading = state.userLoadState !== "error";
    panel.setAttribute("aria-busy", String(isLoading));
    // 다시 불러오는 동안에는 보던 정보를 그대로 둡니다.
    if (!isLoading || !panel.querySelector(".profile-panel__level")) {
      panel.replaceChildren(createSign("me"));
      panel.setAttribute("aria-label", [message("마이페이지 열기"),
        message(isLoading ? "불러오는 중" : "내 정보를 불러오지 못했어요.")].join(", "));
    }
    return;
  }
  panel.setAttribute("aria-busy", "false");

  const currentXp = toNumber(state.user.xp, 0);
  const nextLevelXp = toNumber(state.user.nextLevelXp, 0);
  const progressPercent = getProgressPercent(currentXp, nextLevelXp);

  // 산책로에 서 있는 대표 캐릭터에게 바뀐 그림을 알려 줍니다.
  const selectedGgumdori = getSelectedGgumdori();
  notifyCompanion("companion", {
    ref: getGgumdoriImageRef(selectedGgumdori),
    name: selectedGgumdori?.name || "기본 꿈돌이",
  });
  syncFriends();

  const progressTrack = createElement("span", "progress-bar");
  progressTrack.setAttribute("aria-hidden", "true");
  const progressFill = createElement("span", "progress-fill");
  progressFill.style.width = `${progressPercent}%`;
  // 직전에 보여 준 자리에서부터 차오르게 합니다. XP가 그대로면 움직이지 않습니다.
  progressFill.style.setProperty("--from", `${state.shownProgressPercent ?? progressPercent}%`);
  state.shownProgressPercent = progressPercent;
  progressTrack.append(progressFill);

  // 닉네임과 XP 숫자는 마이페이지에 있으므로 여기서는 사람 그림과 레벨만 작게 둡니다.
  const level = `Lv.${toNumber(state.user.level, 1)}`;
  const levelMark = createElement("span", "profile-panel__level", level);
  levelMark.append(progressTrack);
  panel.replaceChildren(createSign("me"), levelMark);
  panel.setAttribute("aria-label", [
    message("마이페이지 열기"), displayNickname(state.user.nickname) || displayNickname(FALLBACK_USER.nickname), level,
    message("다음 레벨까지 {percent}%", { percent: Math.round(progressPercent) }),
  ].join(", "));
}


/**
 * 입력: 추천 항목(category, placeKind).
 * 출력: 픽셀 그림 이름.
 * 역할: 대표 명소는 전용 그림을 쓰고, 나머지는 세부 장소 종류, 카테고리 순으로 지도 핀과 목록 아이콘의 그림을 정한다.
 * 호출 예시: getPlaceArtName({ category: "noodle", placeKind: "cafe" }) === "cafe"
 */
function getPlaceArtName(place) {
  const landmarkArt = getLandmarkArt(place);
  if (landmarkArt) {
    return `spot-${landmarkArt}`;
  }
  // 분류를 모르는 곳은 "전체" 단추 그림이 아니라 기본 별입니다.
  return PLACE_KINDS[place?.placeKind]?.art || (place?.category !== "all" && CATEGORY_ART[place?.category]) || "default";
}

/**
 * 입력: 추천 항목.
 * 출력: 화면 언어로 옮긴 장소 종류 이름. 모르면 빈 문자열.
 * 역할: 핀 그림만으로 종류를 알리지 않도록 접근성 이름에 덧붙인다. (명세 §3.2)
 * 호출 예시: getPlaceKindLabel({ category: "noodle" }) === "음식"
 */
function getPlaceKindLabel(place) {
  const label = PLACE_KINDS[place?.placeKind]?.label
    || (place?.category !== "all" && CATEGORY_LABELS[place?.category]) || "";
  return label ? message(label) : "";
}

/**
 * 입력: 뱃지 그림 경로와 CSS 클래스.
 * 출력: 뱃지 img 요소.
 * 역할: 서버가 준 뱃지 그림을 보여 준다. 경로가 없으면 기본 별 그림으로 대신한다.
 * 호출 예시: card.append(createBadgeArt(badge.imageRef, "recent-badge-card__art"))
 */
function createBadgeArt(imageRef, className) {
  const image = document.createElement("img");
  image.className = className;
  image.src = imageRef || "/assets/markers/icon-default.svg";
  image.alt = "";
  image.dataset.pixelArt = "true";
  image.loading = "lazy";
  return image;
}

/**
 * 입력: 추천 항목과 그림 종류("marker" 지도 핀 | "icon" 목록 아이콘).
 * 출력: 픽셀 그림 img 요소.
 * 역할: 지도와 목록에서 같은 장소를 같은 그림으로 보여 준다.
 * 호출 예시: marker.append(createPlaceArt(place, "marker"))
 */
function createPlaceArt(place, shape) {
  const image = document.createElement("img");
  image.className = shape === "marker" ? "map-pin" : "place-icon";
  image.src = `/assets/markers/${shape}-${getPlaceArtName(place)}.svg`;
  image.alt = "";
  image.draggable = false;
  return image;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 지도 위에 옆으로 넘기는 추천 카드를 그린다. 서버가 거리별로 섞은 순서를 그대로 쓴다.
 * 호출 예시: renderHomeRecommendations()
 */
function renderHomeRecommendations() {
  const list = select("#home-recommendation-list");
  if (!list) {
    return;
  }

  // 지도에서 고른 장소는 추천 카드에 없어도 맨 앞에 카드로 보여 줍니다.
  const recommended = state.isSavedOnly
    ? getHomePlaces()
    : [...state.recommendations].sort(compareByWeather).slice(0, HOME_CARD_LIMIT);
  const here = getRecommendationLocation();
  const farPlace = [...state.mapPlaces, ...state.nearbyShops].find((item) => item.instanceId === state.selectedMapInstanceId);
  // 대전 전체 장소는 거리 없이 오므로 "0m"로 보이지 않게 카드에 올릴 때 구합니다.
  const picked = farPlace ? {
    ...farPlace,
    distanceMeters: straightMeters(
      { latitude: here.lat, longitude: here.lng },
      { latitude: farPlace.placeLatitude, longitude: farPlace.placeLongitude },
    ),
  } : state.recommendations.find((item) => item.instanceId === state.selectedMapInstanceId);
  const selected = state.isSavedOnly ? undefined : picked;
  const places = !selected || recommended.includes(selected) ? recommended : [selected, ...recommended];
  const { scrollLeft } = list;
  const previousLeft = findMapCard(state.selectedMapInstanceId)?.offsetLeft;

  // 오늘 갈 곳이 있으면 다른 추천보다 먼저 다음 갈 곳을 보여 줍니다.
  const next = state.isSavedOnly || state.explorationMode === "planned" ? null : getNextStop();
  const cards = places.filter((place) => !next || !isSamePlace(place, next.item)).map(createMapCard);
  if (next) {
    cards.unshift(createNextStopCard(next));
  }
  if (cards.length === 0) {
    const savedNote = state.savedPlaces.length > 0
      ? "저장한 곳 가운데 고른 종류가 없어요."
      : "아직 저장한 곳이 없어요. 마음에 드는 곳의 하트를 눌러 보세요.";
    cards.push(createElement("p", "home-cards__empty", state.isSavedOnly ? savedNote : "이 위치에는 추천 퀘스트가 없습니다."));
  } else {
    const moreButton = createElement("button", "map-card map-card--more", state.isSavedOnly ? "저장한 곳 목록 보기" : "퀘스트 더 보기");
    moreButton.type = "button";
    moreButton.addEventListener("click", () => (state.isSavedOnly ? openSavedPlaces() : openQuestSegment("find")));
    cards.push(moreButton);
  }
  list.replaceChildren(...cards);
  // 다시 그려도 보던 카드가 그 자리에 있게 합니다. 앞에 카드가 늘거나 줄면 그만큼 옮깁니다.
  const nextLeft = findMapCard(state.selectedMapInstanceId)?.offsetLeft;
  // 다음 갈 곳이 새로 생기거나 바뀌었으면 그 카드부터 보여 줍니다.
  const isNextChanged = Boolean(next) && list.dataset.nextStop !== next.item.instanceId;
  list.dataset.nextStop = next?.item.instanceId || "";
  list.scrollLeft = isNextChanged ? 0 : scrollLeft + (nextLeft - previousLeft || 0);
}

/**
 * 입력: 장소의 ID.
 * 출력: 홈 지도 위의 카드 요소. 없으면 undefined.
 * 역할: 지도에서 고른 곳과 카드를 잇는다.
 * 호출 예시: findMapCard(state.selectedMapInstanceId)
 */
function findMapCard(instanceId) {
  return [...document.querySelectorAll("#home-recommendation-list [data-map-card]")]
    .find((card) => card.dataset.mapCard === instanceId);
}

// 홈 지도 위에 놓는 추천 카드 수입니다. 더 많은 퀘스트는 퀘스트 화면에서 봅니다.
const HOME_CARD_LIMIT = 12;

/**
 * 입력: 없음.
 * 출력: { item, place, order, total, leg, arrival } 오늘 다음에 갈 곳. 갈 곳이 없으면 null.
 * 역할: 홈과 오늘 탭의 지도가 같은 다음 장소를 가리키게 한다. 장소가 없는 식사와 휴식은 건너뛴다.
 * 호출 예시: const next = getNextStop()
 */
function getNextStop() {
  const todayKey = toKstDateKey(new Date());
  const { items } = getDayPlan(state.dayPlans, todayKey);
  const stops = items.filter((item) => !isBreakItem(item));
  const item = stops.find((stop) => !stop.visited);
  if (!item) {
    return null;
  }
  const { legs, nextLeg, arrivals } = getTodaySchedule(items, todayKey);
  const index = items.indexOf(item);
  return {
    item, place: getLivePlace(item), order: stops.indexOf(item) + 1, total: stops.length,
    // 바로 앞이 쉬는 시간이면 그 앞 장소에서 오는 이동을 씁니다.
    leg: items.find((stop) => !stop.visited) === item ? nextLeg : legs[index] || null,
    arrival: arrivals[index],
  };
}

/**
 * 입력: getNextStop() 결과.
 * 출력: 홈 지도 위 맨 앞에 놓는 카드.
 * 역할: 앱을 열자마자 오늘 어디로, 어떻게, 몇 시까지 가는지 알게 한다. 누르면 그 장소를, 오른쪽 단추는 오늘 일정을 연다.
 * 호출 예시: cards.unshift(createNextStopCard(next))
 */
function createNextStopCard({ item, place, order, total, leg, arrival }) {
  const isSelected = place.instanceId === state.selectedMapInstanceId;
  const card = createElement("article", `map-card map-card--next${isSelected ? " is-selected" : ""}`);
  card.dataset.mapCard = place.instanceId;
  const openToday = () => openDayPlan(toKstDateKey(new Date()));
  const hasPoint = Number.isFinite(place.placeLatitude);

  const body = createElement("button", "map-card__body");
  body.type = "button";
  body.addEventListener("click", () => {
    if (!hasPoint || !place.placeContentId) {
      openToday();
      return;
    }
    focusMapPlace(place.instanceId);
    openMapPlace(place);
  });
  const facts = createElement("span", "map-card__facts");
  if (leg) {
    facts.append(createShortFact(LEG_STYLES[leg.mode].sign, message("{minutes}분", { minutes: leg.minutes }),
      message(LEG_STYLES[leg.mode].text, { minutes: leg.minutes }), "move"));
  }
  if (arrival) {
    facts.append(createShortFact("clock", arrival, message("{time} 도착", { time: arrival })));
  }
  const text = createElement("span", "map-card__text");
  text.append(
    createElement("span", "map-card__next", message("다음 갈 곳 {order}/{total}", { order, total })),
    createElement("strong", "map-card__place", place.placeName),
    facts,
  );
  body.append(createQuestThumb(place, "map-card__photo"), text);
  const done = createIconButton("stamp", "다녀왔어요", () => {
    const todayKey = toKstDateKey(new Date());
    const previous = state.dayPlans;
    toggleTodayVisit(item, todayKey, todayKey);
    updateSystemStatus(true, message("{place} 다녀왔어요", { place: place.placeName }), { label: "되돌리기", onClick: () => saveDayPlans(previous) });
  }, "map-card__done");
  const actions = createElement("div", "map-card__actions");
  const route = createDirectionsLink(place, "map-card__done map-card__route", true);
  actions.append(...(route ? [route] : []), done);
  card.append(body, actions);
  return card;
}

/**
 * 입력: 장소 또는 일정 항목, CSS 클래스, 그림만 보일지 여부.
 * 출력: 길찾기 링크. 좌표가 없으면 null.
 * 역할: 다음 갈 곳까지 가는 길을 카카오맵에서 바로 열게 한다. 행사는 행사장 이름으로 연다.
 * 호출 예시: const link = createDirectionsLink(place, "px-button px-button--ghost")
 */
function createDirectionsLink(place, className, isIconOnly = false) {
  const url = directionsUrl({
    name: getVenueName(place.venue) || place.placeNameKo || place.placeName,
    latitude: place.placeLatitude,
    longitude: place.placeLongitude,
  });
  if (!url) {
    return null;
  }
  const link = externalLink(url, className);
  link.append(createSign("map"));
  if (isIconOnly) {
    link.setAttribute("aria-label", "길찾기");
    link.title = "길찾기";
  } else {
    link.append(createElement("span", "", "길찾기"));
  }
  return link;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 접힌 메뉴를 펼치지 않고도 오늘 일정으로 가게 하고, 남은 곳 수를 알린다.
 * 호출 예시: renderHomePlanButton()
 */
function renderHomePlanButton() {
  const { items } = getDayPlan(state.dayPlans, toKstDateKey(new Date()));
  const left = items.filter((item) => !isBreakItem(item) && !item.visited).length;
  const button = select("#home-plan-button");
  button?.replaceChildren(createSign("calendar"), ...(left > 0 ? [createElement("b", "", String(left))] : []));
  button?.setAttribute("aria-label", [
    message(items.length > 0 ? "오늘 일정" : "일정 짜기"), left > 0 ? message("{count}곳", { count: left }) : "",
  ].filter(Boolean).join(", "));
}

/**
 * 입력: 추천 항목 또는 지도에서 고른 장소.
 * 출력: 지도 위 카드 요소.
 * 역할: 장소, 할 일, 가는 방법을 한눈에 보여 주고 바로 저장하게 한다. 일정에 있는 곳은 사진 위에 표시한다.
 * 호출 예시: list.append(createMapCard(quest))
 */
function createMapCard(place) {
  const isSelected = place.instanceId === state.selectedMapInstanceId;
  const hasQuest = state.recommendations.includes(place);
  const card = createElement("article", `map-card${isSelected ? " is-selected" : ""}`);
  card.dataset.category = place.category;
  card.dataset.mapCard = place.instanceId;

  const body = createElement("button", "map-card__body");
  body.type = "button";
  body.addEventListener("click", () => {
    focusMapPlace(place.instanceId);
    openMapPlace(place);
  });
  const text = createElement("span", "map-card__text");
  text.append(
    createElement("strong", "map-card__place", place.placeName),
    // 퀘스트가 아직 없는 곳은 할 일 대신 어떤 곳인지 적습니다.
    createElement("span", "map-card__quest", hasQuest
      ? stripPlaceName(place.questTitle, place.placeName)
      : state.nearbyShops.some((shop) => shop.instanceId === place.instanceId) ? "네이버에서 찾은 곳" : CATEGORY_LABELS[place.category] || "추천"),
    createTravelLine(place),
  );
  body.append(createQuestThumb(place, "map-card__photo"), text);
  card.append(body, createPlaceSaveButton(place), ...createPlannedMark(place));
  return card;
}

/**
 * 입력: 장소.
 * 출력: 오늘이나 앞으로의 일정에 있으면 "일정" 표시 하나, 없으면 빈 목록.
 * 역할: 이미 가기로 한 곳을 다시 고르지 않게 카드에서 바로 알린다.
 * 호출 예시: card.append(...createPlannedMark(quest))
 */
function createPlannedMark(place) {
  const dateKey = findPlanDates(state.dayPlans, place).find((key) => key >= toKstDateKey(new Date()));
  if (!dateKey) {
    return [];
  }
  const mark = createElement("span", "planned-mark");
  mark.append(createSign("calendar"), createElement("span", "", formatDayName(dateKey)));
  return [mark];
}

/**
 * 입력: 추천 항목과 클래스 이름.
 * 출력: 관광지 사진. 사진이 없으면 장소 종류 그림.
 * 역할: 사진이 없는 가게도 같은 크기의 자리를 채워 카드 모양을 맞춘다.
 * 호출 예시: body.append(createQuestThumb(quest, "quest-card__photo"))
 */
function createQuestThumb(quest, className) {
  if (quest.placeImageUrl) {
    return createPlacePhoto(quest.placeImageUrl, className, "");
  }
  const thumb = createElement("span", `${className} is-icon`);
  thumb.append(createPlaceArt(quest, "icon"));
  return thumb;
}

/**
 * 입력: 추천 항목.
 * 출력: 신발 그림과 "8분"처럼, 타는 것은 그림으로 알리는 이동 표시.
 * 역할: 거리 숫자 대신 무엇을 타고 얼마나 걸리는지 먼저 알린다. 모르면 직선거리를 쓴다.
 * 호출 예시: text.append(createTravelLine(quest))
 */
function createTravelLine(quest) {
  if (!quest.travel) {
    // 지도에서 고른 곳이나 저장한 곳은 서버가 준 이동 정보가 없어, 보는 위치에서 어림합니다.
    const { lat, lng } = getRecommendationLocation();
    return createLegFact({ placeLatitude: lat, placeLongitude: lng }, quest);
  }
  const isWalk = quest.travel.band === "walk";
  return createShortFact(
    isWalk ? "walk" : "bus",
    message("{minutes}분", { minutes: quest.travel.minutes }),
    message(isWalk ? "걸어서 {minutes}분" : "버스·택시로 {minutes}분", { minutes: quest.travel.minutes }),
    "move",
  );
}

/**
 * 입력: 출발하는 곳과 도착하는 곳.
 * 출력: "걸어서 약 8분" 같은 이동 안내. 좌표를 모르면 직선거리.
 * 역할: 서버가 이동 시간을 주지 않는 두 곳 사이를 좌표로 어림한다.
 * 호출 예시: createLegFact(quest, nearbyPlace)
 */
function createLegFact(from, to) {
  const [, trip] = buildLegs([from, to]);
  return trip
    ? createShortFact(LEG_STYLES[trip.mode].sign, message("{minutes}분", { minutes: trip.minutes }),
      message(LEG_STYLES[trip.mode].text, { minutes: trip.minutes }), "move")
    : createFact("pin", formatDistance(to.distanceMeters), "move");
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 관광정보의 출처를 표시한다.
 * 호출 예시: renderRecommendationMeta()
 */
function renderRecommendationMeta() {
  const homeDataNote = select("#home-data-note");
  if (homeDataNote) {
    homeDataNote.textContent = getTourApiStatusText();
  }
}

/**
 * 입력: 추천 항목.
 * 출력: 영수증을 내야 완료되는 퀘스트인지 여부.
 * 역할: 서버의 완료 조건과 화면 안내를 맞춘다.
 * 호출 예시: if (needsReceipt(quest)) { ... }
 */
function needsReceipt(recommendation) {
  return state.receiptCheckReady && recommendation?.questType === "spend";
}

/**
 * 입력: 증빙 업로드 상태, 영수증인지 여부.
 * 출력: 카드에 표시할 상태 문구.
 * 역할: 사진 업로드와 영수증 확인의 진행과 결과를 한 줄로 정리한다.
 * 호출 예시: const text = getEvidenceStatusText(evidence, true)
 */
function getEvidenceStatusText(evidence, isReceipt) {
  if (!evidence) {
    return isReceipt ? "가게 이름, 결제 시간, 합계가 보이게 찍어 주세요." : "사진을 제출하면 완료 요청에 함께 첨부됩니다.";
  }
  if (evidence.status === "uploading") {
    return isReceipt ? "영수증을 확인하고 있어요." : "사진 업로드 중";
  }
  if (evidence.status === "failed") {
    return evidence.message || "사진 업로드 실패";
  }
  return isReceipt ? "영수증을 확인했어요. 이제 완료 인증을 눌러 주세요." : `${evidence.fileName || "사진"} 업로드 완료`;
}

/**
 * 입력: 추천 항목, 액션 진행 여부.
 * 출력: 증빙 업로드 패널 HTMLElement.
 * 역할: 소비 퀘스트에서는 영수증을, 나머지 퀘스트에서는 인증 사진을 고르게 한다.
 * 호출 예시: panel = createEvidencePanel(recommendation, false)
 */
function createEvidencePanel(recommendation, isActionPending) {
  const isReceipt = needsReceipt(recommendation);
  const submit = isReceipt ? handleReceipt : handleQuestEvidenceUpload;
  // 현재 추천 항목의 증빙 업로드 상태입니다.
  const evidence = state.evidenceUploads[recommendation.instanceId];
  const isBusy = isActionPending || evidence?.status === "uploading";
  // 증빙 패널 요소입니다.
  const panel = createElement("div", "evidence-panel");
  // 파일 선택 라벨 요소입니다.
  const label = createElement("label", "evidence-upload-button");
  // 파일 선택 input 요소입니다.
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.disabled = isBusy;
  input.addEventListener("change", () => {
    // 변수 의미: 사용자가 선택한 첫 번째 이미지 파일입니다.
    const file = input.files?.[0];
    if (file) {
      submit(recommendation, file);
    }
    input.value = "";
  });

  label.append(createElement("span", "", isReceipt ? "영수증 사진" : "인증 사진"), input);
  const status = createElement("p", "evidence-status", getEvidenceStatusText(evidence, isReceipt));
  status.setAttribute("role", "status");
  panel.append(label, status);
  if (isReceipt && state.user.isReviewAccount) {
    // 대전에 오지 않은 심사하는 사람은 이 장소의 영수증을 구할 수 없으므로 예시 영수증을 만들어 줍니다.
    const sample = createElement("button", "px-button px-button--ghost", "심사용 예시 영수증으로 시험하기");
    sample.type = "button";
    sample.disabled = isBusy;
    sample.addEventListener("click", () => submit(recommendation, drawSampleReceipt(getSampleReceiptLines({
      name: recommendation.placeNameKo || recommendation.placeName,
      address: recommendation.roadAddress,
    }, new Date()))));
    panel.append(sample);
  }
  return panel;
}

/**
 * 입력: 추천 항목과 표시 옵션.
 * 출력: 퀘스트 카드 HTMLElement.
 * 역할: 사진, 장소, 할 일, 가는 방법을 한 줄에 담는다. 진행 중 카드는 시작시각과 행동 버튼을 더 붙인다. (명세 §10 S04·S05)
 * 호출 예시: createRecommendationCard(recommendation, { variant: "adventure" })
 */
function createRecommendationCard(recommendation, options = {}) {
  const isAdventure = options.variant === "adventure";
  const availability = getQuestAvailability(recommendation);

  const card = createElement("article", "quest-card");
  card.dataset.category = recommendation.category;

  // 카드 본문입니다. 눌러서 상세 시트를 엽니다. (명세 §10 S04·S05)
  const body = createElement("button", "quest-card__body");
  body.type = "button";
  body.dataset.questTarget = recommendation.instanceId;

  const text = createElement("span", "quest-card__text");
  const kind = createElement("span", "quest-card__kind");
  kind.append(createCategoryTag(recommendation.category, CATEGORY_LABELS[recommendation.category] || "추천"));
  if (ENVIRONMENT_LABELS[recommendation.environment]) {
    kind.append(createFact(recommendation.environment, ENVIRONMENT_LABELS[recommendation.environment]));
  }
  // 바로 시작할 수 있는 상태는 당연하므로 적지 않고, 다른 상태만 알립니다. (명세 §10 S05)
  if (!isAdventure && availability.code !== "recommended") {
    kind.append(createElement("span", getAvailabilityClass(availability.code), availability.label));
  }

  // 보상은 오른쪽 끝에 모아 카드끼리 견주기 쉽게 합니다.
  kind.append(createFact("xp", `+${recommendation.rewardXp}`, "reward"));

  const meta = createElement("span", "quest-card__meta");
  meta.append(
    createTravelLine(recommendation),
    createFact("clock", formatDuration(recommendation.estimatedMinutes)),
  );
  text.append(
    kind,
    createElement("strong", "quest-card__place", recommendation.placeName),
    createElement("span", "quest-card__quest", stripPlaceName(recommendation.questTitle, recommendation.placeName)),
    meta,
  );
  body.append(createQuestThumb(recommendation, "quest-card__photo"), text);
  card.append(body, createPlaceSaveButton(recommendation), ...createPlannedMark(recommendation));

  // 쓸 수 있는 상품권과 행사 안내는 번역하면 길어지므로 한 줄을 따로 씁니다.
  const notes = [
    createShopSummary(recommendation, new Date(), message),
    createAwardTags(recommendation),
    createOntongTag(recommendation),
    ...[
      getEventStatusLabel(recommendation),
      recommendation.isCommonFestival ? formatFestivalTargetNote(recommendation) : "",
      isAdventure && recommendation.startedAt ? formatStartTime(recommendation.startedAt) : "",
    ].filter(Boolean).map((note) => createElement("span", "quest-card__note", note)),
  ].filter(Boolean);
  if (notes.length > 0) {
    const row = createElement("div", "quest-card__notes");
    row.append(...notes);
    card.append(row);
  }

  if (isAdventure) {
    card.append(createAdventureCardActions(recommendation, getQuestStatus(recommendation.instanceId, recommendation.status)));
  }
  return card;
}

/**
 * 입력: 추천 항목과 진행 상태.
 * 출력: 모험 중 카드의 행동 버튼 영역.
 * 역할: 상세로 들어가지 않아도 주소 복사와 완료 인증을 할 수 있게 한다. (명세 §10 S04)
 * 호출 예시: createAdventureCardActions(recommendation, "accepted")
 */
function createAdventureCardActions(recommendation, questStatus) {
  // 처리 중인 액션입니다. 있으면 버튼을 잠급니다.
  const pendingAction = state.pendingQuestActions[recommendation.instanceId] || "";

  // 행동 버튼을 담는 영역입니다.
  const actions = createElement("div", "card-actions");

  // 주소 복사 버튼입니다. 주소가 없으면 비활성화합니다. (명세 §10 S06 주소 복사)
  const copyButton = createElement("button", "px-button px-button--ghost");
  copyButton.type = "button";
  const copyIcon = createElement("span", "px-icon px-icon--sm", "content_copy");
  copyIcon.setAttribute("aria-hidden", "true");
  copyButton.append(copyIcon, createElement("span", "", "주소 복사"));
  copyButton.disabled = !recommendation.roadAddress;
  copyButton.addEventListener("click", () => copyQuestAddress(recommendation));

  // 완료 인증 버튼입니다. 상태별 CTA 표를 상세와 공유합니다. (명세 §10 S06)
  const cta = getQuestCta(questStatus, getQuestAvailability(recommendation), recommendation);
  const completeButton = createElement("button", "px-button px-button--primary");
  completeButton.type = "button";
  completeButton.textContent = pendingAction ? "처리 중" : cta.label;
  completeButton.disabled = Boolean(pendingAction) || !cta.action;
  completeButton.setAttribute("aria-busy", pendingAction ? "true" : "false");

  if (cta.action) {
    completeButton.addEventListener("click", () => handleQuestAction(recommendation.instanceId, cta.action));
  }

  actions.append(copyButton, completeButton);
  return actions;
}

/**
 * 입력: ISO 8601 시작 시각 문자열.
 * 출력: 화면 표시용 시작시각 문구.
 * 역할: 모험 중 카드에 언제 시작한 퀘스트인지 보여 준다. (명세 §10 S04)
 * 호출 예시: formatStartTime("2026-09-10T09:20:00+09:00")
 */
function formatStartTime(startedAt) {
  if (!startedAt) {
    return localize("시작시각 기록 없음", "No start time recorded");
  }

  // 시작 시각입니다. 파싱에 실패하면 원문 대신 안내 문구를 씁니다.
  const started = new Date(startedAt);

  if (Number.isNaN(started.getTime())) {
    return localize("시작시각 기록 없음", "No start time recorded");
  }

  const formatted = started.toLocaleString(getLanguageMeta(state.uiLanguage).locale, {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return message("{time} 시작", { time: formatted });
}

/**
 * 입력: 퀘스트 인스턴스 식별자.
 * 출력: 없음.
 * 역할: 홈·모험 중·퀘스트가 공유하는 상세 시트를 연다. (명세 §10 S06)
 * 호출 예시: openQuestSheet("mock-nature-001")
 */
function openQuestSheet(instanceId) {
  if (!instanceId) {
    return;
  }

  // 시트를 열기 전 포커스가 있던 요소입니다. 닫을 때 되돌립니다.
  state.questSheetReturnFocus = document.activeElement;
  state.questSheetId = instanceId;
  state.questSheetMessage = "";
  stopVoiceGuide();
  renderQuestSheet();
  loadPlaceExtras(getQuestSheetTarget());
}

/**
 * 입력: 상세를 연 장소.
 * 출력: 없음.
 * 역할: 퀘스트 상세와 장소 상세가 같은 자료를 같은 때에 받게 한다. 영상과 블로그 후기는 칸이 보일 때 따로 받는다.
 * 호출 예시: loadPlaceExtras(getQuestSheetTarget())
 */
function loadPlaceExtras(place) {
  if (!place) {
    return;
  }
  // 네이버 약관이 검색 결과 보관을 막으므로 상세를 열 때마다 비우고 새로 받습니다.
  state.naverReviews = {};
  loadPlaceDetail(place);
  loadPlacePhotos(place);
  loadCrowdForecast(place);
  loadKakaoPage(place);
  // 근처 명소를 고를 대전 전체 장소입니다.
  loadMapPlaces();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 공용 퀘스트 상세 시트를 닫고 포커스를 되돌린다.
 * 호출 예시: closeQuestSheet()
 */
function closeQuestSheet() {
  if (!state.questSheetId) {
    return;
  }

  stopVoiceGuide();
  state.naverReviews = {};
  state.questSheetId = "";
  state.questSheetMessage = "";
  renderQuestSheet();

  // 코스에서 골라 본 퀘스트였으면 코스로 돌아갑니다.
  if (state.returnToCourse) {
    state.returnToCourse = false;
    renderCourseSheet();
    return;
  }

  // 포커스는 시트를 열었던 카드로 되돌립니다.
  const target = state.questSheetReturnFocus;
  if (target instanceof HTMLElement && target.isConnected) {
    target.focus({ preventScroll: true });
  }
  state.questSheetReturnFocus = null;
}

/**
 * 입력: 없음.
 * 출력: 현재 시트가 보여 주는 추천 항목 또는 null.
 * 역할: 시트와 CTA 처리가 같은 항목을 보게 한다.
 * 호출 예시: const quest = getQuestSheetTarget()
 */
function getQuestSheetTarget() {
  return state.recommendations.find((item) => item.instanceId === state.questSheetId) || null;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 상단 제목 고정, 가운데 스크롤, 하단 CTA 고정 구조로 퀘스트 상세를 그린다. (명세 §10 S06)
 * 호출 예시: renderQuestSheet()
 */
function renderQuestSheet() {
  // 시트 컨테이너입니다.
  const sheet = select("#quest-sheet");

  if (!sheet) {
    return;
  }

  // 현재 시트가 보여 줄 퀘스트입니다.
  const quest = getQuestSheetTarget();

  if (!quest) {
    sheet.hidden = true;
    sheet.replaceChildren();
    delete document.body.dataset.questSheetOpen;
    return;
  }

  // 이 퀘스트의 현재 진행 상태입니다.
  const questStatus = getQuestStatus(quest.instanceId, quest.status);
  // 처리 중인 액션입니다. 있으면 CTA를 잠급니다.
  const pendingAction = state.pendingQuestActions[quest.instanceId] || "";

  // 완료 인증이나 사진 올리기로 다시 그려도 읽던 위치를 지킵니다. 다른 퀘스트를 열면 처음부터 보여 줍니다.
  const oldBody = sheet.querySelector(".quest-sheet__body");
  const scrollTop = oldBody?.dataset.questId === quest.instanceId ? oldBody.scrollTop : 0;

  sheet.hidden = false;
  document.body.dataset.questSheetOpen = "true";
  sheet.replaceChildren();

  // 배경을 덮는 딤 레이어입니다. 눌러서 닫습니다.
  const scrim = createElement("div", "quest-sheet__scrim");
  scrim.addEventListener("click", closeQuestSheet);

  // 시트 본체입니다.
  const panel = createElement("section", "quest-sheet__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "quest-sheet-title");

  panel.append(
    createQuestSheetHead(quest, questStatus),
    createQuestSheetBody(quest, questStatus),
    createQuestSheetCta(quest, questStatus, pendingAction),
  );

  sheet.append(scrim, panel);
  const body = panel.querySelector(".quest-sheet__body");
  body.dataset.questId = quest.instanceId;
  body.scrollTop = scrollTop;
  hideTitleWhileNameVisible(panel);

  // 열자마자 제목으로 포커스를 옮겨 스크린리더가 시트를 읽게 합니다.
  // 열린 시트 안에 포커스를 가둡니다. (명세 §13.3-5)
  trapFocus(panel);
  panel.querySelector("#quest-sheet-title")?.focus({ preventScroll: true });
}

/**
 * 입력: 지도나 행사 목록에서 고른 장소.
 * 출력: 없음.
 * 역할: 퀘스트가 없는 장소의 상세를 연다.
 * 호출 예시: openPlaceDetailSheet(selectedPlace)
 */
function openPlaceDetailSheet(place) {
  if (!place) {
    return;
  }
  stopVoiceGuide();
  // 상세 안에서 다른 장소로 넘어왔으면 처음 연 곳으로 돌아갑니다.
  if (!state.placeDetailSheet) {
    state.placeDetailReturnFocus = document.activeElement;
  }
  state.placeDetailSheet = { place };
  renderPlaceDetailSheet();
  loadPlaceExtras(place);
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 관광지 상세 모달을 닫고 포커스를 되돌린다.
 * 호출 예시: closePlaceDetailSheet()
 */
function closePlaceDetailSheet() {
  if (!state.placeDetailSheet) {
    return;
  }
  stopVoiceGuide();
  state.placeDetailSheet = null;
  state.naverReviews = {};
  renderPlaceDetailSheet();

  const target = state.placeDetailReturnFocus;
  if (target instanceof HTMLElement && target.isConnected) {
    target.focus({ preventScroll: true });
  }
  state.placeDetailReturnFocus = null;
}

/**
 * 입력: 장소.
 * 출력: 받아 둔 상세 { status, description, amenities, ... }. status는 loading | ready | error | unavailable.
 * 역할: 아직 받지 않았거나 받을 수 없는 장소도 화면이 같은 모양으로 다루게 한다.
 * 호출 예시: getPlaceDetail(quest).status === "ready"
 */
function getPlaceDetail(place) {
  const detail = state.placeDetails[getPlaceDetailKey(place)];
  if (detail && detail !== "loading") {
    return detail;
  }
  return { status: place.placeContentId && !isAddedShop(place) ? detail || "error" : "unavailable", description: "", amenities: [] };
}

/**
 * 입력: 장소.
 * 출력: 장소와 화면 언어로 만든 열쇠.
 * 역할: 언어를 바꾸면 그 언어의 설명을 새로 받게 한다.
 * 호출 예시: state.placeDetails[getPlaceDetailKey(place)]
 */
function getPlaceDetailKey(place) {
  return `${place.placeContentId}:${state.uiLanguage}`;
}

/**
 * 입력: 장소 상세.
 * 출력: 소개 아래에 보여줄 상태 문구. 알릴 것이 없으면 "".
 * 역할: 번역과 기본 설명 여부를 한 줄로 안내한다.
 * 호출 예시: getPlaceDetailStatusText(getPlaceDetail(place))
 */
function getPlaceDetailStatusText({ status, source, language, translationAvailable, machineTranslated }) {
  if (status === "error") {
    return "상세 정보를 불러오지 못했습니다.";
  }
  if (status !== "ready") {
    return "";
  }
  if (language !== "kor" && !translationAvailable) {
    return machineTranslated ? "자동 번역으로 보여드려요." : "아직 번역된 설명이 없어 한국어로 보여드려요.";
  }
  return source === "live" ? "" : "기본 설명을 보여드려요.";
}

/**
 * 입력: 장소.
 * 출력: 상세 로드 Promise.
 * 역할: 소개와 이용 정보를 장소와 언어마다 한 번만 받고, 열려 있는 칸만 갈아 끼운다.
 * 호출 예시: loadPlaceDetail(place)
 */
async function loadPlaceDetail(place) {
  const key = getPlaceDetailKey(place);
  // 직접 더한 추천·인증 가게는 관광공사 소개가 없습니다.
  if (!place.placeContentId || isAddedShop(place) || state.placeDetails[key]) {
    return;
  }
  state.placeDetails[key] = "loading";
  refreshPlaceSlots(place);
  const query = new URLSearchParams({
    contentTypeId: place.placeContentTypeId || "",
    lang: getLanguageMeta(state.uiLanguage).api,
    lat: String(place.placeLatitude),
    lng: String(place.placeLongitude),
  });
  try {
    const payload = await fetchJson(`/api/places/${encodeURIComponent(place.placeContentId)}/detail?${query}`);
    state.placeDetails[key] = {
      status: "ready",
      description: payload.description || "",
      amenities: Array.isArray(payload.amenities) ? payload.amenities : [],
      source: payload.source || "",
      language: payload.language || "kor",
      translationAvailable: payload.translationAvailable !== false,
      machineTranslated: Boolean(payload.machineTranslated),
      audioGuide: payload.audioGuide || null,
    };
  } catch (error) {
    // 지우면 다음에 상세를 열 때 다시 받습니다.
    delete state.placeDetails[key];
  }
  refreshPlaceSlots(place);
}

/**
 * 입력: 장소.
 * 출력: 없음.
 * 역할: 늦게 온 자료를 해당 칸에만 넣는다. 시트를 다시 그리면 보던 사진과 읽던 위치가 처음으로 돌아간다.
 * 호출 예시: refreshPlaceSlots(place)
 */
function refreshPlaceSlots(place) {
  [["shopInfo", createShopPanel], ["placeIntro", createIntroPanel], ["placeInfo", createInfoPanel], ["nearby", createNearbySlot]].forEach(([name, create]) => {
    document.querySelectorAll(`[data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}]`).forEach((slot) => {
      if (slot.dataset[name] === place.placeContentId) {
        slot.replaceWith(create(place));
      }
    });
  });
}

/**
 * 입력: 장소.
 * 출력: 읽어 줄 글과 출처 { script, locale, label }. 읽을 글이 없으면 null.
 * 역할: 관광공사 오디오 가이드가 있으면 그 해설을, 없으면 화면의 소개 글을 읽는다.
 * 호출 예시: getVoiceScript(quest)?.script
 */
function getVoiceScript(place) {
  const { status, description, audioGuide, language, translationAvailable, machineTranslated } = getPlaceDetail(place);
  if (status !== "ready" || !window.speechSynthesis) {
    return null;
  }
  const { locale } = getLanguageMeta(state.uiLanguage);
  if (audioGuide?.script) {
    return { script: audioGuide.script, locale, label: "한국관광공사 오디오 가이드 해설을 읽어 드려요." };
  }
  // 번역하지 못한 국문 설명은 국문 목소리로 읽습니다.
  const isKorean = language !== "kor" && !translationAvailable && !machineTranslated;
  return description ? { script: description, locale: isKorean ? "ko-KR" : locale, label: "" } : null;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 음성 안내를 멈추고 낮췄던 배경음악을 되돌린다.
 * 호출 예시: stopVoiceGuide()
 */
function stopVoiceGuide() {
  if (!state.voicePlaceId) {
    return;
  }
  state.voicePlaceId = "";
  state.voiceRun += 1;
  window.speechSynthesis.cancel();
  startBackgroundMusic();
  document.querySelectorAll(".voice-button").forEach(updateVoiceButton);
}

/**
 * 입력: 장소.
 * 출력: 없음.
 * 역할: 읽고 있으면 멈추고, 아니면 설명을 소리로 읽는다. 긴 글은 도중에 끊기는 브라우저가 있어 문장마다 나눠 넘긴다.
 * 호출 예시: toggleVoiceGuide(quest)
 */
function toggleVoiceGuide(place) {
  const wasPlaying = state.voicePlaceId === place.placeContentId;
  stopVoiceGuide();
  const voice = getVoiceScript(place);
  if (wasPlaying || !voice) {
    return;
  }
  // 안내와 겹치지 않게 배경음악을 잠시 멈춥니다.
  pauseBackgroundMusic();
  state.voicePlaceId = place.placeContentId;
  const run = state.voiceRun;
  const sentences = splitSentences(voice.script);
  sentences.forEach((sentence, index) => {
    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.lang = voice.locale;
    const finish = () => {
      if (run === state.voiceRun) {
        stopVoiceGuide();
      }
    };
    utterance.onerror = finish;
    if (index === sentences.length - 1) {
      utterance.onend = finish;
    }
    window.speechSynthesis.speak(utterance);
  });
  document.querySelectorAll(".voice-button").forEach(updateVoiceButton);
}

/**
 * 입력: 장소.
 * 출력: 음성 안내 단추. 읽을 글이 없으면 null.
 * 역할: 걸으면서 설명을 들을 수 있게 한다.
 * 호출 예시: const voiceButton = createVoiceButton(place)
 */
function createVoiceButton(place) {
  if (!getVoiceScript(place)) {
    return null;
  }
  const button = createElement("button", "voice-button");
  button.type = "button";
  button.dataset.voice = place.placeContentId;
  button.addEventListener("click", () => toggleVoiceGuide(place));
  updateVoiceButton(button);
  return button;
}

/**
 * 입력: createVoiceButton()이 만든 단추.
 * 출력: 없음.
 * 역할: 읽는 중인지에 따라 그림과 이름을 바꾼다.
 * 호출 예시: document.querySelectorAll(".voice-button").forEach(updateVoiceButton)
 */
function updateVoiceButton(button) {
  const isPlaying = state.voicePlaceId === button.dataset.voice;
  button.classList.toggle("is-playing", isPlaying);
  button.replaceChildren(createSign(isPlaying ? "stop" : "speaker"), createElement("span", "", isPlaying ? "멈추기" : "듣기"));
  button.setAttribute("aria-label", isPlaying ? "음성 안내 멈추기" : "음성 안내 듣기");
}

/**
 * 입력: 장소.
 * 출력: 장소 소개 칸. 음성 안내 단추를 함께 둔다.
 * 역할: 퀘스트 상세와 장소 상세가 같은 소개를 보여 준다.
 * 호출 예시: body.append(createIntroPanel(quest))
 */
function createIntroPanel(place) {
  const detail = getPlaceDetail(place);
  const panel = createPlaceDescription({
    // 퀘스트가 없는 행사는 행사 소개가 questDescription에 들어 있습니다.
    description: detail.description || (place.questId || isAddedShop(place) ? "" : place.questDescription),
    loading: detail.status === "loading",
    voiceButton: createVoiceButton(place),
  });
  panel.dataset.placeIntro = place.placeContentId;
  // 추천 이유가 바로 위에 있으므로 빈 소개 칸은 숨깁니다.
  panel.hidden = isAddedShop(place);
  const notes = [getVoiceScript(place)?.label, getPlaceDetailStatusText(detail)].filter(Boolean);
  panel.append(...notes.map((note) => createElement("p", "place-detail__status", note)));
  return panel;
}

/**
 * 입력: 장소.
 * 출력: 영업 상태, 영업시간, 대표 메뉴와 값을 담은 칸.
 * 역할: 헛걸음하지 않게 지금 열었는지와 얼마인지 먼저 알린다.
 * 호출 예시: body.append(createShopPanel(quest))
 */
function createShopPanel(place) {
  return createShopInfoPanel({
    place,
    amenities: getPlaceDetail(place).amenities,
    now: new Date(),
    locale: getLanguageMeta(state.uiLanguage).locale,
    t: message,
  });
}

/**
 * 입력: 장소.
 * 출력: 이용 시간, 휴무일, 주차 같은 이용 정보 칸.
 * 역할: 관광공사 값의 빈칸을 대전관광 누리집 값으로 채워 보여 준다.
 * 호출 예시: body.append(createInfoPanel(quest))
 */
function createInfoPanel(place) {
  const visit = describeVisitInfo(place.visitInfo, message, getLanguageMeta(state.uiLanguage).locale);
  // 가게의 영업시간과 메뉴는 위쪽 메뉴 칸에 있습니다.
  const filled = withoutShopAmenities(place, fillAmenities(getPlaceDetail(place).amenities, visit));
  const panel = createPlaceAmenities(filled);
  // 알려진 정보가 없으면 빈 칸을 남기지 않습니다.
  panel.hidden = filled.length === 0;
  panel.dataset.placeInfo = place.placeContentId;
  if (filled.some(({ isFromTourSite }) => isFromTourSite)) {
    panel.append(createElement("p", "data-note", TOUR_SITE_SOURCE));
  }
  return panel;
}

/**
 * 입력: 장소.
 * 출력: 근처 명소 칸.
 * 역할: 가까운 곳을 고르고 거기까지 걸리는 시간을 붙인다. 누르면 그곳의 상세를 연다.
 * 호출 예시: body.append(createNearbySlot(quest))
 */
function createNearbySlot(place) {
  const places = state.mapPlaces.length > 0 ? state.mapPlaces : state.recommendations;
  return createNearbyPanel({
    contentId: place.placeContentId,
    cards: pickNearbyPlaces(place, places).map((item) => {
      let picture = createPlaceArt(item, "icon");
      if (item.placeImageUrl) {
        picture = createElement("img");
        picture.src = item.placeImageUrl;
        picture.alt = "";
        picture.loading = "lazy";
        picture.addEventListener("error", () => picture.replaceWith(createPlaceArt(item, "icon")), { once: true });
      }
      return { name: item.placeName, picture, travel: createLegFact(place, item), onOpen: () => openNearbyPlace(item) };
    }),
  });
}

/**
 * 입력: 근처 명소에서 고른 장소.
 * 출력: 상세를 여는 Promise.
 * 역할: 보던 장소 상세를 닫고 고른 곳의 상세를 연다.
 * 호출 예시: openNearbyPlace(place)
 */
async function openNearbyPlace(place) {
  await openMapPlace(place);
  // 퀘스트 상세가 새로 열렸으면 위에 겹쳐 있던 장소 상세를 닫아야 보입니다.
  if (getQuestSheetTarget()?.placeContentId === place.placeContentId) {
    closePlaceDetailSheet();
    select("#quest-sheet-title")?.focus({ preventScroll: true });
  }
}

/**
 * 입력: 상세 시트의 본체.
 * 출력: 없음.
 * 역할: 본문에 장소 이름이 크게 보이는 동안에는 머리말의 같은 이름을 숨긴다. 내려 읽을 때만 남긴다.
 * 호출 예시: hideTitleWhileNameVisible(panel)
 */
function hideTitleWhileNameVisible(panel) {
  const name = panel.querySelector(".quest-place__name");
  if (!name) {
    return;
  }
  const head = panel.querySelector(".quest-sheet__head");
  new IntersectionObserver(([entry]) => {
    head.classList.toggle("is-name-visible", entry.isIntersecting);
  }, { root: panel.querySelector(".quest-sheet__body") }).observe(name);
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 퀘스트가 없는 장소의 상세를 그린다. 열려 있지 않으면 컨테이너를 비운다.
 * 호출 예시: renderPlaceDetailSheet()
 */
function renderPlaceDetailSheet() {
  const sheet = select("#place-detail-sheet");
  if (!sheet) {
    return;
  }

  if (!state.placeDetailSheet) {
    sheet.hidden = true;
    sheet.replaceChildren();
    delete document.body.dataset.placeDetailSheetOpen;
    return;
  }

  const { place } = state.placeDetailSheet;
  document.body.dataset.placeDetailSheetOpen = "true";
  const body = createElement("div", "quest-sheet__body");
  body.append(
    createPlacePhotoSlot(place),
    createPlaceHead(place, { hasPlan: true }),
    createShopPanel(place),
    ...[createAwardPanel(place, message)].filter(Boolean),
    createIntroPanel(place),
    createPlaceActivities({ activities: getPlaceActivities(place), tip: getExtraTip(place, getPlaceTip(place.placeNameKo)) }),
    createShortsPanel(place),
    createPlaceReviewPanel(place),
    createNearbySlot(place),
    createInfoPanel(place),
    createQuestCrowdPanel(place),
  );
  openSheetPanel(sheet, place.placeName, "place-detail-sheet-title", body, closePlaceDetailSheet);
  hideTitleWhileNameVisible(sheet.querySelector(".quest-sheet__panel"));
}

/**
 * 입력: 추천 항목과 진행 상태.
 * 출력: 시트 상단 고정 영역 요소.
 * 역할: 스크롤해도 퀘스트명이 고정되도록 머리말을 만든다. (명세 §10 S06)
 * 호출 예시: createQuestSheetHead(quest, "accepted")
 */
function createQuestSheetHead(quest, questStatus) {
  // 대화창 형태의 고정 머리말입니다.
  const head = createElement("header", "quest-sheet__head px-dialog__bar");

  // 본문을 내려도 어느 장소인지 남습니다. 할 일은 본문 첫머리에 온전히 적습니다.
  const titleGroup = createElement("div", "quest-sheet__title-group");
  const title = createElement("h2", "px-label", quest.placeName);
  title.id = "quest-sheet-title";
  title.tabIndex = -1;
  titleGroup.append(title);

  // 닫기 버튼입니다.
  const closeButton = createElement("button", "px-button px-button--ghost quest-sheet__close");
  closeButton.type = "button";
  closeButton.append(createElement("span", "px-sr-only", "상세 닫기"));
  const closeIcon = createElement("span", "px-icon px-icon--sm", "close");
  closeIcon.setAttribute("aria-hidden", "true");
  closeButton.append(closeIcon);
  closeButton.addEventListener("click", closeQuestSheet);

  head.append(titleGroup, closeButton);
  return head;
}

/**
 * 입력: 추천 항목과 진행 상태.
 * 출력: 시트 가운데 스크롤 영역 요소.
 * 역할: 어떤 곳인지, 무엇을 하는지, 다녀온 사람은 어땠는지, 다음에 어디 갈지 순서로 쌓는다. (명세 §10 S06)
 * 호출 예시: createQuestSheetBody(quest, "recommended")
 */
function createQuestSheetBody(quest, questStatus) {
  // 스크롤되는 본문 영역입니다.
  const body = createElement("div", "quest-sheet__body");
  // 인증할 차례에는 아래 고정 칸에 일정 단추가 없으므로 위의 그림 단추에 넣습니다.
  const hasPlan = getQuestCta(questStatus, getQuestAvailability(quest), quest).action === "complete";

  // 한국관광공사 사진은 출처 표시가 이용 조건이라 캡션을 함께 둡니다.
  body.append(
    createPlacePhotoSlot(quest),
    createPlaceHead(quest, { hasPlan }),
    createShopPanel(quest),
    ...[createAwardPanel(quest, message)].filter(Boolean),
    createIntroPanel(quest),
    createPlaceActivities({ activities: getPlaceActivities(quest), tip: getExtraTip(quest, getPlaceTip(quest.placeNameKo)) }),
    createQuestTaskPanel(quest, questStatus),
  );

  // 행사형이면 개최일·운영시간·타깃 선택 (명세 §10 S06 본문 7항)
  if (quest.isCommonFestival) {
    body.append(createFestivalTargetPanel(quest));
  }

  body.append(
    createShortsPanel(quest),
    createPlaceReviewPanel(quest),
    createNearbySlot(quest),
    createInfoPanel(quest),
    createQuestCrowdPanel(quest),
  );

  // 쓸 수 있는 결제 수단이 있으면 설명과 자료 기준일을 알립니다.
  const ontongPanel = createOntongPanel(quest, message);
  if (ontongPanel) {
    body.append(ontongPanel);
  }

  // 시트 안에서 알릴 메시지입니다. 주소 복사 결과 등을 여기서 보여 줍니다.
  const notice = createElement("p", "data-note quest-sheet__message", state.questSheetMessage);
  notice.setAttribute("aria-live", "polite");
  body.append(notice);

  return body;
}

/**
 * 입력: 장소, 일정 단추를 여기에 둘지 여부.
 * 출력: 장소 이름, 그림 단추, 가는 방법, 주소를 담은 요소.
 * 역할: 갈지 말지를 정하는 정보를 사진 바로 아래에 모은다. (명세 §10 S06)
 * 호출 예시: createPlaceHead(quest, { hasPlan: false })
 */
function createPlaceHead(place, { hasPlan }) {
  const panel = createElement("section", "px-panel quest-place");
  const availability = getQuestAvailability(place);

  const kind = createElement("p", "quest-card__kind");
  kind.append(createCategoryTag(place.category, CATEGORY_LABELS[place.category] || "추천"));
  if (ENVIRONMENT_LABELS[place.environment]) {
    kind.append(createFact(place.environment, ENVIRONMENT_LABELS[place.environment]));
  }
  if (availability.code !== "recommended") {
    kind.append(createElement("span", getAvailabilityClass(availability.code), availability.label));
  }

  const top = createElement("div", "quest-place__top");
  top.append(kind, createPlaceTools(place, hasPlan));

  const facts = createElement("div", "quest-place__facts");
  facts.append(createTravelLine(place));
  if (place.estimatedMinutes > 0) {
    facts.append(createFact("clock", formatDuration(place.estimatedMinutes), "time"));
  }
  const visit = describeVisitInfo(place.visitInfo, message, getLanguageMeta(state.uiLanguage).locale);
  const hours = formatStopHours(visit, message);
  panel.append(top, createElement("h3", "quest-place__name", place.placeName), ...createKoreanName(place), facts);
  if (hours) {
    panel.append(createElement("p", "quest-place__hours", hours));
  }

  // 주소를 누르면 복사합니다.
  if (place.roadAddress) {
    const copyButton = createElement("button", "quest-place__address");
    copyButton.type = "button";
    copyButton.append(createElement("span", "", place.roadAddress), createSign("copy"), createElement("span", "px-sr-only", "주소 복사"));
    copyButton.addEventListener("click", () => copyQuestAddress(place));
    panel.append(copyButton);
  }

  // Clipboard API가 막힌 환경에서는 선택 가능한 텍스트를 대신 보여 줍니다.
  if (state.questSheetFallbackText && state.questSheetId === place.instanceId) {
    const fallback = createElement("pre", "quest-sheet__fallback", state.questSheetFallbackText);
    fallback.tabIndex = 0;
    panel.append(fallback);
  }

  // 길찾기는 다음 갈 곳에서만 엽니다. (명세 §1.4, §19)
  return panel;
}

/**
 * 입력: 추천 항목.
 * 출력: 국문 이름 줄 하나 또는 빈 목록.
 * 역할: 외국어로 보는 사람이 간판과 지도에서 같은 이름을 찾을 수 있게 국문 이름을 함께 둔다.
 * 호출 예시: panel.append(...createKoreanName(quest))
 */
function createKoreanName(quest) {
  if (!quest.placeNameKo || quest.placeNameKo === quest.placeName) {
    return [];
  }
  const name = createElement("p", "quest-place__korean", quest.placeNameKo);
  name.lang = "ko";
  // 화면 번역이 간판과 맞춰 볼 국문 이름을 바꾸지 않게 합니다. (applyUiLanguage)
  name.dataset.keepKorean = "true";
  return [name];
}

/**
 * 입력: 추천 항목과 진행 상태.
 * 출력: 할 일, 수행 순서, 수행 칸을 담은 패널.
 * 역할: 지금 어느 단계인지 그림으로 보여 주고, 그 단계에서 할 일을 바로 아래에서 하게 한다. (명세 §10 S06·S07)
 * 호출 예시: body.append(createQuestTaskPanel(quest, "accepted"))
 */
function createQuestTaskPanel(quest, questStatus) {
  const panel = createElement("section", "px-panel quest-task");
  const head = createElement("div", "quest-task__head");
  head.append(createSectionTitle("stamp", "퀘스트"), createFact("xp", `+${quest.rewardXp} XP`, "reward"));
  panel.append(
    head,
    createElement("strong", "quest-task__title", quest.questTitle),
    createElement("p", "px-body", quest.questDescription),
  );

  const isDone = ["completed", "done"].includes(questStatus);
  const isActive = isActiveQuest(quest);
  // 시작 전이면 첫 칸, 진행 중이면 가서 인증할 차례입니다.
  const currentStep = isDone ? 3 : isActive ? 1 : 0;
  const steps = createElement("ol", "task-steps");
  [
    ["flag", "모험 시작"],
    ["pin", "도착하기"],
    [{ move: "walk", activity: "camera" }[quest.questType] || "stamp", "완료 인증"],
  ].forEach(([sign, label], index) => {
    const step = createElement("li", "task-steps__step");
    step.classList.toggle("is-done", index < currentStep);
    if (index === currentStep) {
      step.classList.add("is-current");
      step.setAttribute("aria-current", "step");
    }
    step.append(createSign(index < currentStep ? "stamp" : sign), createElement("span", "", label));
    steps.append(step);
  });
  panel.append(steps);

  const work = createElement("div", "quest-task__work");
  work.append(createElement("p", "quest-task__how", getVerificationGuide(quest)));
  // 이동형은 경로를 저장하지 않는다는 사실을, 소비형은 영수증 개인정보 고지를 명시합니다. (명세 §10 S07)
  const notes = [
    quest.questType === "move" ? "이동 중 위치를 계속 추적하지 않아요." : "",
    needsReceipt(quest) ? "영수증 사진과 읽은 글자는 확인한 뒤 저장하지 않아요." : "",
    state.user.isReviewAccount ? "심사용 위치: 심사용 계정이라 이 장소에 도착한 것으로 확인해요." : "",
    // 계획 좌표로는 완료할 수 없습니다. (명세 §19)
    state.explorationMode === "planned" && !state.user.isReviewAccount ? "계획 모드입니다. 완료 인증은 현장의 실제 위치에서만 할 수 있어요." : "",
  ].filter(Boolean);
  work.append(...notes.map((note) => createElement("p", "data-note", note)));

  if (!isDone && (needsReceipt(quest) ? isActive : state.photoUploadReady)) {
    const evidence = createEvidencePanel(quest, Boolean(state.pendingQuestActions[quest.instanceId]));
    // 영수증과 활동형 사진만 바로 보여 주고, 나머지는 접어 둡니다.
    if (needsReceipt(quest) || quest.questType === "activity" || state.evidenceUploads[quest.instanceId]) {
      work.append(evidence);
    } else {
      const optional = createElement("details", "quest-task__optional");
      const summary = createElement("summary");
      summary.append(createSign("camera"), createElement("span", "", "사진도 남기기"));
      optional.append(summary, evidence);
      work.append(optional);
    }
  }
  panel.append(work, createRewardPairPanel(quest, questStatus));
  return panel;
}

/**
 * 입력: 장소, 일정 단추를 넣을지 여부.
 * 출력: 저장, 일정, 택시 카드를 여는 그림 단추 묶음.
 * 역할: 가끔 쓰는 일을 작은 그림으로 모아 설명에 자리를 내준다. 이름은 화면 낭독기와 길게 누르기로 알린다.
 * 호출 예시: top.append(createPlaceTools(quest, true))
 */
function createPlaceTools(place, hasPlan) {
  const tools = createElement("div", "place-tools");
  const taxi = createSignButton("taxi", "기사님께 보여주기", () => openTaxiCard(place), "place-tools__taxi");
  taxi.title = "기사님께 보여주기";
  tools.append(createPlaceSaveButton(place));
  if (hasPlan) {
    tools.append(createPlanButton(place));
  }
  tools.append(taxi);
  return tools;
}

/**
 * 입력: 장소.
 * 출력: 날짜를 골라 일정에 넣는 단추.
 * 역할: 장소 상세, 화면 아래 고정 칸, 행사 목록이 같은 단추를 쓴다.
 * 호출 예시: actions.append(createPlanButton(place))
 */
function createPlanButton(place) {
  const button = createSignButton("calendar", "", () => openDayPicker(place), "px-button px-button--ghost plan-button");
  button.placeRef = place;
  updatePlanButton(button);
  return button;
}

/**
 * 입력: createPlanButton()이 만든 일정 단추.
 * 출력: 없음.
 * 역할: 이미 일정에 있으면 어느 날인지 보여 준다. 상세를 다시 그리지 않아 보던 자리를 지킨다.
 * 호출 예시: document.querySelectorAll(".plan-button").forEach(updatePlanButton)
 */
function updatePlanButton(button) {
  const dates = findPlanDates(state.dayPlans, button.placeRef);
  const dateKey = dates.find((key) => key >= toKstDateKey(new Date())) || dates.at(-1);
  button.classList.toggle("is-planned", Boolean(dateKey));
  button.replaceChildren(createSign(dateKey ? "stamp" : "calendar"), createElement("span", "", dateKey
    ? message("{day} 일정에 있어요", { day: formatDayName(dateKey) }) : "일정에 넣기"));
}

/**
 * 입력: 추천 항목.
 * 출력: 없음.
 * 역할: 관광지명과 도로명주소를 클립보드에 복사하고 결과를 알린다. (명세 §10 S06)
 * 호출 예시: copyQuestAddress(quest)
 */
async function copyQuestAddress(quest) {
  if (!quest.roadAddress) {
    return;
  }

  // 복사할 내용은 관광지명 + 줄바꿈 + 도로명주소입니다.
  const text = `${quest.placeName}\n${quest.roadAddress}`;

  // 복사에 성공했는지 여부입니다.
  let isCopied = false;

  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error("clipboard-unavailable");
    }
    await navigator.clipboard.writeText(text);
    isCopied = true;
    state.questSheetFallbackText = "";
    state.questSheetMessage = "주소를 복사했어요";
  } catch (error) {
    // Clipboard API가 없거나 막힌 환경에서는 선택 가능한 텍스트로 대체합니다.
    state.questSheetFallbackText = text;
    state.questSheetMessage = "주소를 복사하지 못했어요. 다시 시도해주세요.";
  }

  // 모험 중 카드에서 부른 경우입니다. 시트가 닫혀 있으면 결과를 알릴 곳이 없습니다.
  if (state.questSheetId !== quest.instanceId) {
    updateSystemStatus(isCopied, state.questSheetMessage);

    // 복사에 실패했으면 선택 가능한 폴백을 보여 주려고 상세 시트를 엽니다. (명세 §10 S06 주소 복사)
    // 퀘스트가 없는 장소는 열 시트가 없으므로 알림만 띄웁니다.
    if (!isCopied && state.recommendations.some((item) => item.instanceId === quest.instanceId)) {
      openQuestSheet(quest.instanceId);
      state.questSheetMessage = "주소를 복사하지 못했어요. 다시 시도해주세요.";
      renderQuestSheet();
    }
    return;
  }

  renderQuestSheet();
}

/**
 * 입력: 라벨과 값 문자열.
 * 출력: 수치 셀 요소.
 * 역할: 날씨와 기록 요약의 숫자를 같은 규격의 칸으로 보여 준다.
 * 호출 예시: createStatCell("기온", "18℃")
 */
function createStatCell(label, value) {
  // 수치 한 칸입니다.
  const cell = createElement("div", "stat-cell");
  cell.append(
    createElement("span", "stat-cell__label", label),
    createElement("span", "stat-cell__value", value),
  );
  return cell;
}

/**
 * 입력: 추천 항목과 진행 상태.
 * 출력: 보상 쌍 패널 요소.
 * 역할: 카테고리별 누적 성공 해금 기준과 보유 보상을 보여 줍니다.
 * 호출 예시: createRewardPairPanel(quest, "recommended")
 */
function createRewardPairPanel(quest, _questStatus) {
  const category = normalizeCategory(quest.category);
  const badge = state.badges
    .filter((item) => normalizeCategory(item.category) === category && (item.earned || item.earnedAt))
    .sort((left, right) => right.tier - left.tier)[0];
  const ggumdori = state.ggumdori
    .filter((item) => normalizeCategory(item.themeCategory) === category && item.unlocked)
    .sort((left, right) => right.tier - left.tier)[0];
  // 이 카테고리에서 다음으로 해금할 수 있는(가장 낮은 단계의 잠긴) 꿈돌이입니다.
  const nextGgumdori = state.ggumdori
    .filter((item) => normalizeCategory(item.themeCategory) === category && !item.unlocked)
    .sort((left, right) => left.tier - right.tier)[0];

  const panel = createElement("details", "quest-task__reward");
  const summary = createElement("summary");
  summary.append(createSign("heart"), createElement("span", "", "만날 수 있는 꿈돌이"));
  panel.append(
    summary,
    createElement("p", "data-note", "이 카테고리의 서로 다른 퀘스트를 1개, 2개, 3개 완료할 때마다 새 꿈돌이를 만나요."),
  );

  if (badge || ggumdori || nextGgumdori) {
    const pair = createElement("div", "reward-pair");
    if (badge) {
      pair.append(createRewardSlot("보유 뱃지", badge.name, badge.imageRef || "", true, category));
    }
    if (ggumdori) {
      pair.append(createRewardSlot("보유 꿈돌이", ggumdori.name, getGgumdoriImageRef(ggumdori, false, true), true, category));
    }
    // 아직 잠긴 다음 꿈돌이는 회색 GIF와 자물쇠로 미리 보여 줍니다.
    if (nextGgumdori) {
      pair.append(createRewardSlot("다음 꿈돌이", nextGgumdori.name, getGgumdoriImageRef(nextGgumdori, false, true), false, category));
    }
    panel.append(pair);
  }
  return panel;
}

/**
 * 입력: 슬롯 이름, 보상 이름, 이미지 경로, 획득 여부, 카테고리.
 * 출력: 보상 슬롯 요소.
 * 역할: 미획득 보상을 무채색과 잠금 텍스트로 함께 표시한다. (명세 §5.3)
 * 호출 예시: createRewardSlot("꿈돌이", "산책 꿈돌이", ref, false, "nature")
 */
function createRewardSlot(slotLabel, rewardName, imageRef, isEarned, category) {
  // 보상 한 칸입니다.
  const slot = createElement("div", `reward-slot${isEarned ? "" : " is-locked"}`);
  slot.dataset.category = category;

  // 보상 이미지 자리입니다.
  const art = createElement("div", "reward-slot__art");
  if (imageRef) {
    const image = document.createElement("img");
    // 꿈돌이 GIF가 없으면 같은 이름의 정지 PNG로 대체합니다.
    if (/\.gif(\?.*)?$/i.test(imageRef)) {
      setGgumdoriImageSource(image, imageRef);
    } else {
      image.src = imageRef;
    }
    image.alt = "";
    image.dataset.pixelArt = "true";
    image.loading = "lazy";
    art.append(image);
  }
  if (!isEarned) {
    // 색만으로 잠금을 구분하지 않도록 자물쇠 아이콘을 함께 얹습니다.
    const lock = createElement("span", "reward-slot__lock");
    const lockIcon = createElement("span", "px-icon px-icon--sm", "lock");
    lockIcon.setAttribute("aria-hidden", "true");
    lock.append(lockIcon);
    art.append(lock);
  }
  slot.append(art);

  // 보상 이름과 상태 문구입니다.
  const meta = createElement("div", "reward-slot__meta");
  meta.append(
    createElement("span", "stat-cell__label", slotLabel),
    createElement("span", "px-label", rewardName),
    createElement("span", "px-body", isEarned ? "획득함" : "미획득"),
  );
  slot.append(meta);

  return slot;
}

/**
 * 입력: 퀘스트.
 * 출력: 인증 방법 안내 문구.
 * 역할: 서버가 실제로 확인하는 조건만 안내한다.
 * 호출 예시: getVerificationGuide(quest)
 */
function getVerificationGuide(quest) {
  // 인증 5종별 안내 문구입니다.
  const guides = {
    visit: "장소에 도착해서 완료 인증을 누르면 현재 위치로 확인해요.",
    move: "출발한 곳과 도착한 곳에서 위치를 한 번씩 확인해요.",
    activity: "그곳에서 찍은 사진을 올리면 확인해요.",
    spend: needsReceipt(quest)
      ? "가게에서 결제한 영수증을 올리고 완료 인증을 눌러 주세요. 가게 이름, 결제 시간, 금액과 현재 위치를 확인해요."
      : "가게에 도착해서 완료 인증을 누르면 현재 위치로 확인해요. 사진은 내지 않아도 돼요.",
    theme: "이어진 퀘스트를 모두 마치면 완료돼요.",
  };

  // 사진을 받을 수 없는 서버에서는 활동형도 위치로만 확인합니다.
  if (quest.questType === "activity" && !state.photoUploadReady) {
    return guides.visit;
  }
  return guides[quest.questType] || guides.visit;
}

/**
 * 입력: 추천 항목, 진행 상태, 처리 중인 액션.
 * 출력: 하단 고정 CTA 영역 요소.
 * 역할: 상태별 CTA 한 개만 고정 노출한다. (명세 §10 S06 상태별 CTA)
 * 호출 예시: createQuestSheetCta(quest, "accepted", "")
 */
function createQuestSheetCta(quest, questStatus, pendingAction) {
  // 하단 고정 버튼 영역입니다.
  const footer = createElement("div", "quest-sheet__cta");

  // 상태와 수행 가능 여부에 맞는 CTA 정의입니다.
  const cta = getQuestCta(questStatus, getQuestAvailability(quest), quest);

  // 주 행동 버튼입니다.
  const button = createElement("button", "px-button px-button--primary");
  button.type = "button";
  button.textContent = pendingAction ? "처리 중" : cta.label;
  button.disabled = Boolean(pendingAction) || !cta.action;
  button.setAttribute("aria-busy", pendingAction ? "true" : "false");

  if (cta.action) {
    button.addEventListener("click", () => handleQuestAction(quest.instanceId, cta.action));
  }

  // 여행을 짜는 사람이 가장 많이 누르는 단추라, 스크롤하지 않아도 늘 보이게 둡니다.
  if (cta.action !== "complete") {
    footer.classList.add("has-plan");
    footer.append(createPlanButton(quest));
  }
  footer.append(button);
  return footer;
}

/**
 * 입력: 퀘스트 진행 상태와 수행 가능 상태.
 * 출력: CTA 라벨과 액션 이름.
 * 역할: 상태별 CTA 표를 한 곳에서 관리한다. (명세 §10 S06)
 * 호출 예시: getQuestCta("accepted", getQuestAvailability(quest))
 */
function getQuestCta(questStatus, availability = null, quest = null) {
  // 공통 축제 보상을 이미 받았다면 다른 행사는 추가 방문으로 기록합니다. (명세 §10 S06, §11.2)
  if (quest?.isCommonFestival && isAdditionalFestivalVisit(quest)) {
    // 아직 기록하지 않은 유효 타깃이 있어야 추가 방문을 제안합니다.
    const remaining = getValidFestivalTargets(quest).filter((target) => !hasVisitedFestivalTarget(quest, target));
    if (remaining.length > 0) {
      return { label: "한 번 더 방문했어요", action: "complete" };
    }
    return { label: "완료됨", action: "" };
  }

  if (questStatus === "accepted" || questStatus === "in_progress") {
    return { label: "완료 인증", action: "complete" };
  }

  // 아직 시작하지 않았는데 기간을 벗어난 퀘스트는 시작할 수 없습니다. (명세 §10 S05)
  if (availability?.code === "event_ended") {
    return { label: "행사가 끝났어요", action: "" };
  }
  if (availability?.code === "unavailable_on_date") {
    return { label: "이날은 할 수 없어요", action: "" };
  }
  if (questStatus === "review" || questStatus === "in_review") {
    return { label: "인증 검토 중", action: "" };
  }
  if (questStatus === "completed" || questStatus === "done") {
    return { label: "완료됨", action: "" };
  }

  return { label: "모험 시작", action: "accept" };
}

/**
 * 입력: 추천 항목.
 * 출력: 미니 뱃지 요소.
 * 역할: 퀘스트에 연결된 고유 미니 뱃지를 목록과 상세에서 같은 모양으로 보여 준다. (명세 §5.1)
 * 호출 예시: createMiniBadge(recommendation, { compact: true })
 */
function createMiniBadge(recommendation, options = {}) {
  // 뱃지 이미지와 이름을 담는 요소입니다. 목록형은 이름 없이 그림만 씁니다.
  const wrapper = createElement("span", options.compact ? "mini-badge mini-badge--compact" : "mini-badge");
  wrapper.dataset.category = recommendation.category;

  // 서버가 준 명시적 뱃지 이미지 경로입니다. 클라이언트가 경로를 계산하지 않습니다. (명세 §5.1)
  const imageRef = recommendation.rewardPair?.badgeImageRef || "";

  if (imageRef) {
    const image = document.createElement("img");
    image.src = imageRef;
    image.alt = "";
    image.dataset.pixelArt = "true";
    image.loading = "lazy";
    wrapper.append(image);
  } else {
    // 아직 정해진 뱃지가 없으면 지도 핀과 같은 분류 그림으로 퀘스트를 구분합니다.
    wrapper.append(createPlaceArt(recommendation, "icon"));
  }

  if (options.compact) {
    // 목록형은 자리가 좁아 이름을 접근성 텍스트로만 남깁니다.
    wrapper.append(createElement("span", "px-sr-only", recommendation.badgeName));
    return wrapper;
  }

  wrapper.append(createElement("span", "mini-badge__name", recommendation.badgeName));
  return wrapper;
}

/**
 * 입력: 예상 소요 분.
 * 출력: 화면 표시용 소요시간 문자열.
 * 역할: 분 단위를 사람이 읽기 쉬운 표기로 바꾼다.
 * 호출 예시: formatDuration(95)
 */
function formatDuration(minutes) {
  // 0 이하이거나 값이 없으면 표시하지 않습니다.
  const total = Math.round(toNumber(minutes, 0));

  if (total <= 0) {
    return "소요시간 미정";
  }
  if (total < 60) {
    return message("약 {minutes}분", { minutes: total });
  }

  // 시간과 남은 분입니다.
  const hours = Math.floor(total / 60);
  const rest = total % 60;

  return rest === 0
    ? message("약 {hours}시간", { hours })
    : message("약 {hours}시간 {minutes}분", { hours, minutes: rest });
}

/**
 * 입력: 없음.
 * 출력: 수락했거나 수행 중인 퀘스트 목록.
 * 역할: 색인 탭의 숫자와 진행 중 목록이 같은 기준을 쓰게 한다. (명세 §10 S04)
 * 호출 예시: const count = getActiveQuests().length
 */
function getActiveQuests() {
  return state.recommendations.filter(isActiveQuest);
}

/**
 * 입력: 추천 항목.
 * 출력: 시작했고 아직 끝내지 않은 퀘스트이면 true.
 * 역할: 색인 탭의 개수, 진행 중 목록, 카테고리 필터가 같은 기준을 쓰게 한다.
 * 호출 예시: state.recommendations.filter(isActiveQuest)
 */
function isActiveQuest(quest) {
  const status = getQuestStatus(quest.instanceId, quest.status);
  return status === "accepted" || status === "in_progress";
}

/**
 * 입력: 묶음 이름 find | active | done.
 * 출력: 없음.
 * 역할: 퀘스트 화면을 열고 고른 묶음을 보여 준다.
 * 호출 예시: openQuestSegment("active")
 */
function openQuestSegment(segment) {
  state.questSegment = segment;
  setActiveView("quests");
  renderQuestSegments();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 퀘스트 화면의 찾기·진행 중·완료 전환 버튼과 보이는 묶음을 맞춘다.
 * 호출 예시: renderQuestSegments()
 */
function renderQuestSegments() {
  const row = select("#quest-segments");
  if (!row) {
    return;
  }

  const activeCount = getActiveQuests().length;
  const segments = [
    ["find", "찾기"],
    ["active", activeCount > 0 ? message("진행 중 {count}", { count: activeCount }) : "진행 중"],
    ["done", state.notes.length > 0 ? message("완료 {count}", { count: state.notes.length }) : "완료"],
  ];
  row.replaceChildren(...segments.map(([key, label]) => {
    const isActive = state.questSegment === key;
    const button = createElement("button", `segment${isActive ? " is-active" : ""}`, label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(isActive));
    button.addEventListener("click", () => {
      state.questSegment = key;
      renderQuestSegments();
      row.querySelector(".segment.is-active")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
    return button;
  }));

  segments.forEach(([key]) => {
    const section = select(`#quests-${key}`);
    if (section) {
      section.hidden = state.questSegment !== key;
    }
  });
  if (state.questSegment === "done") {
    select("#quests-done")?.replaceChildren(createRecordList());
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 수락한 퀘스트만 모아 진행 중 묶음에 정렬해 표시한다. (명세 §10 S04)
 * 호출 예시: renderAdventure()
 */
function renderAdventure() {
  renderQuestSegments();
  const list = select("#adventure-list");
  if (!list) {
    return;
  }

  // 실제로 적용할 정렬 기준입니다. 위치 권한이 없으면 시작 순이 기본값입니다. (명세 §10 S04)
  const activeSort = getAdventureSort();
  const sortedQuests = getActiveQuests().sort((left, right) => {
    if (activeSort === "started") {
      // 최근에 시작한 퀘스트를 위에 둡니다.
      return String(right.startedAt || "").localeCompare(String(left.startedAt || ""));
    }
    return toNumber(left.distanceMeters, Infinity) - toNumber(right.distanceMeters, Infinity);
  });

  // 한 곳뿐이면 정렬할 것이 없어 버튼을 감춥니다.
  const sortRow = select("#adventure-sort-row");
  if (sortRow) {
    sortRow.hidden = sortedQuests.length < 2;
  }
  document.querySelectorAll("[data-adventure-sort]").forEach((button) => {
    // 이 버튼이 나타내는 정렬 기준입니다.
    const buttonSort = button.dataset.adventureSort === "started" ? "started" : "distance";
    button.classList.toggle("is-active", buttonSort === activeSort);
    button.setAttribute("aria-pressed", buttonSort === activeSort ? "true" : "false");
    // 위치 권한이 없으면 가까운 순을 고를 수 없습니다. (명세 §10 S04)
    button.disabled = buttonSort === "distance" && !state.location.measured;
  });

  list.replaceChildren(...(sortedQuests.length > 0
    ? sortedQuests.map((quest) => createRecommendationCard(quest, { variant: "adventure" }))
    : [createAdventureEmptyState()]));
}

/**
 * 입력: 없음.
 * 출력: 실제로 적용할 모험 중 정렬 기준.
 * 역할: 위치 권한이 없으면 시작 순을 기본값으로 쓴다. 사용자가 직접 고른 뒤에는 그 선택을 지킨다. (명세 §10 S04)
 * 호출 예시: const activeSort = getAdventureSort()
 */
function getAdventureSort() {
  // 가까운 순은 실제 현위치를 기준으로 하므로 실측 좌표가 있어야 합니다.
  if (!state.location.measured) {
    return "started";
  }

  return state.adventureSortPinned ? state.adventureSort : "distance";
}

/**
 * 입력: 없음.
 * 출력: 모험 중 빈 상태 요소.
 * 역할: 진행 중 퀘스트가 없을 때 퀘스트 찾아보기로 넘어갈 길을 준다. (명세 §10 S04)
 * 호출 예시: list.append(createAdventureEmptyState())
 */
function createAdventureEmptyState() {
  // 빈 상태를 담는 영역입니다.
  const empty = createElement("div", "empty-state");
  empty.append(createElement("p", "empty-message", "진행 중인 퀘스트가 없습니다."));

  const browseButton = createElement("button", "px-button px-button--primary", "퀘스트 찾아보기");
  browseButton.type = "button";
  browseButton.addEventListener("click", () => openQuestSegment("find"));
  empty.append(browseButton);

  return empty;
}

/**
 * 입력: 없음.
 * 출력: 현재 필터와 정렬을 적용한 퀘스트 목록.
 * 역할: 목록과 필터 시트가 완전히 같은 데이터를 쓰게 한다. (명세 §10 S05)
 * 호출 예시: const quests = getVisibleQuests()
 */
function getVisibleQuests() {
  // 공통 축제 퀘스트는 타깃이 여러 개여도 목록에서는 하나로만 보여 줍니다. (명세 §11.1)
  const seenFestivalIds = new Set();
  const deduped = state.recommendations.filter((item) => {
    if (!item.isCommonFestival) {
      return true;
    }
    const isFirst = !seenFestivalIds.has(item.questId);
    seenFestivalIds.add(item.questId);
    return isFirst;
  });

  const filtered = filterQuests(deduped, {
    categories: state.selectedCategories,
    difficulty: state.questsDifficulty,
    reach: state.questsReach,
    environment: state.questsEnvironment,
  });
  const payable = filterAwards(filterPayment(filtered, state.questsPayment), state.questsAward);
  return (state.isLocalOnly ? payable.filter(isLocalShop) : [...payable]).sort(compareQuestsForSort);
}

/**
 * 입력: 비교할 퀘스트 두 개.
 * 출력: 정렬 비교값.
 * 역할: 선택한 정렬 기준대로 퀘스트 순서를 정한다. (명세 §10 S05)
 * 호출 예시: quests.sort(compareQuestsForSort)
 */
function compareQuestsForSort(left, right) {
  if (state.questsSort === "duration") {
    // 소요시간 미정은 뒤로 보냅니다.
    return toNumber(left.estimatedMinutes, Infinity) - toNumber(right.estimatedMinutes, Infinity);
  }
  if (state.questsSort === "reward") {
    return toNumber(right.rewardXp, 0) - toNumber(left.rewardXp, 0);
  }
  if (state.questsSort === "recommended") {
    // 날씨가 상관없으면 서버가 장소의 매력과 거리로 정한 순서를 그대로 둡니다.
    return compareByWeather(left, right);
  }
  return toNumber(left.distanceMeters, Infinity) - toNumber(right.distanceMeters, Infinity);
}

/**
 * 입력: 비교할 퀘스트 두 개.
 * 출력: 정렬 비교값. 날씨가 순서에 영향을 주지 않으면 0.
 * 역할: 비·눈·폭염·한파 예보면 실내, 섞인 곳, 실외 순으로 놓는다.
 * 호출 예시: quests.sort((left, right) => compareByWeather(left, right) || 0)
 */
function compareByWeather(left, right) {
  if (!isIndoorFirst(getWeatherSituation())) {
    return 0;
  }
  // 값이 작을수록 먼저 보여 줍니다. 실내 여부를 모르는 곳은 섞인 곳과 같게 둡니다.
  const rank = { indoor: 0, mixed: 1, outdoor: 2 };
  return (rank[left.environment] ?? 1) - (rank[right.environment] ?? 1);
}

/**
 * 입력: 없음.
 * 출력: 서버가 판단한 날씨 상황 코드. 예보가 없으면 "".
 * 역할: 목록 순서, 안내 문구가 같은 예보를 보게 한다.
 * 호출 예시: const situation = getWeatherSituation()
 */
function getWeatherSituation() {
  return state.weather.status === "ready" ? state.weather.situation : "";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 탐색 기준, 필터 버튼, 퀘스트 카드 목록을 함께 갱신한다. (명세 §10 S05)
 * 호출 예시: renderRecommendations()
 */
function renderRecommendations() {
  const list = select("#recommendation-list");
  if (!list) {
    return;
  }

  renderQuestsContext();
  renderQuestsControls();
  const quests = getVisibleQuests();
  list.replaceChildren();

  // 오프라인이면 목록 위에 먼저 알립니다. 캐시된 목록은 그대로 보여 줍니다. (명세 §13.2)
  if (!state.isOnline) {
    list.append(
      createElement("p", "data-note quest-offline-note", "오프라인입니다. 마지막으로 받은 퀘스트를 보여 줍니다."),
    );
  }

  if (quests.length === 0) {
    const empty = createElement("div", "empty-state");
    empty.append(createElement("p", "empty-message", getQuestEmptyMessage()));
    if (countQuestFilters() > 0 || state.isLocalOnly) {
      const resetButton = createElement("button", "px-button px-button--primary", "필터 지우기");
      resetButton.type = "button";
      resetButton.addEventListener("click", resetQuestFilters);
      empty.append(resetButton);
    }
    list.append(...createAwardPlaces(), empty, ...createNearbyShops());
    return;
  }

  list.append(...createAwardPlaces());

  // 추천 순에서는 거리별로 묶어, 가까운 곳에 밀려 먼 곳이 안 보이는 일을 막습니다.
  if (state.questsSort === "recommended") {
    // 날씨 때문에 순서가 바뀌었으면 목록 위에서 이유를 알립니다.
    const weatherNote = createWeatherNote(getWeatherSituation());
    if (weatherNote) {
      list.append(weatherNote);
    }
    groupByBand(quests).forEach((group) => {
      if (group.title) {
        list.append(createElement("h3", "quest-cards__title", group.title));
      }
      list.append(...group.quests.map((quest) => createRecommendationCard(quest)));
    });
  } else {
    list.append(...quests.map((quest) => createRecommendationCard(quest)));
  }
  list.append(...createNearbyShops());
}

/**
 * 입력: 없음.
 * 출력: 추천이나 인증을 받은 관광지와 가게. 퀘스트에만 있는 조건(거리, 난이도 등)을 쓰는 동안에는 빈 목록.
 * 역할: 고른 종류와 상품권, 인증에 맞는 곳을 권할 순서로 놓는다.
 * 호출 예시: const places = getAwardPlaces()
 */
function getAwardPlaces() {
  if (state.isLocalOnly || countQuestFilters() > state.questsAward.length + state.questsPayment.length) {
    return [];
  }
  const { lat, lng } = getRecommendationLocation();
  const places = state.mapPlaces.filter((place) => isInCategories(place, state.selectedCategories));
  return rankAwardPlaces(filterPayment(places, state.questsPayment), { latitude: lat, longitude: lng }, state.questsAward);
}

/**
 * 입력: 없음.
 * 출력: 지금 조건에서 퀘스트 탭에 나오는 곳의 수.
 * 역할: 인증을 고르면 퀘스트가 아닌 곳도 함께 세어, 필터 시트의 "{count}곳 보기"가 0으로 보이지 않게 한다.
 * 호출 예시: const count = countVisiblePlaces()
 */
function countVisiblePlaces() {
  const places = state.questsAward.length > 0 ? [...getVisibleQuests(), ...getAwardPlaces()] : getVisibleQuests();
  return new Set(places.map((place) => place.placeContentId || place.instanceId)).size;
}

/**
 * 입력: 없음.
 * 출력: "공식 추천과 인증을 받은 곳" 칸 하나. 보여 줄 것이 없으면 빈 목록.
 * 역할: 책자와 인증 자료의 관광지와 가게를 퀘스트보다 먼저 보여 준다. 퀘스트에만 있는 조건(거리, 난이도 등)을 쓰는 동안에는 뺀다.
 * 호출 예시: list.append(...createAwardPlaces())
 */
function createAwardPlaces() {
  const places = state.mapPlaces.filter((place) => isInCategories(place, state.selectedCategories));
  const filters = getAwardFilters(places, state.questsAward);
  if (filters.length === 0 || state.isLocalOnly || countQuestFilters() > state.questsAward.length + state.questsPayment.length) {
    return [];
  }
  const { lat, lng } = getRecommendationLocation();
  const origin = { latitude: lat, longitude: lng };
  const chosen = getAwardPlaces();
  return [createAwardSection({
    lists: [
      { key: "sight", title: "관광지", places: chosen.filter(isAwardSight), isOpen: state.openAwardLists.includes("sight") },
      { key: "shop", title: "가게", places: chosen.filter((place) => !isAwardSight(place)), isOpen: state.openAwardLists.includes("shop") },
    ],
    filters,
    selected: state.questsAward,
    t: message,
    onToggle: (key) => {
      state.questsAward = key === "all" ? [] : toggleItem(state.questsAward, key);
      renderRecommendations();
      // 목록을 다시 그려도 누르던 칩에 초점을 남깁니다.
      select(`[data-award-filter="${key}"]`)?.focus({ preventScroll: true });
    },
    onOpen: (listKey) => {
      state.openAwardLists = [...state.openAwardLists, listKey];
      renderRecommendations();
    },
    createRow: (place) => {
      const row = createElement("div", "award-row");
      row.append(createPlaceRow({
        name: place.placeName,
        thumb: createQuestThumb(place, "place-row__thumb"),
        detail: [
          describeTrip(place, origin), place.nearSpot ? message("{place} 근처", { place: place.nearSpot }) : "",
        ].filter(Boolean).join(" · "),
        onOpen: () => openMapPlace(place),
        buttons: [createPlaceSaveButton(place)],
      }), ...[createShopSummary(place, new Date(), message)].filter(Boolean), createAwardTags(place));
      return row;
    },
  })];
}

/**
 * 입력: 없음.
 * 출력: "네이버에서 찾은 근처 가게" 제목과 가게 줄. 보여 줄 것이 없으면 빈 목록.
 * 역할: 관광공사 목록에 없는 동네 가게를 추천 뒤에 보탠다. 네이버 약관에 따라 추천과 섞지 않고 따로 묶는다.
 *       퀘스트가 아니라서 난이도나 동네 가게 필터를 쓰는 동안에는 뺀다.
 * 호출 예시: list.append(...createNearbyShops())
 */
function createNearbyShops() {
  if (state.nearbyShops.length === 0 || countQuestFilters() > 0 || state.isLocalOnly) {
    return [];
  }
  const { lat, lng } = getRecommendationLocation();
  return [
    createElement("h3", "quest-cards__title", "네이버에서 찾은 근처 가게"),
    ...state.nearbyShops.map((place) => createPlaceRow({
      name: place.placeName,
      thumb: createQuestThumb(place, "place-row__thumb"),
      detail: describeFoundPlace(place, { latitude: lat, longitude: lng }),
      onOpen: () => openMapPlace(place),
      buttons: [createFoundSaveButton(place)],
    })),
  ];
}

/**
 * 입력: 없음.
 * 출력: 동네 가게 로드 Promise.
 * 역할: 추천 위치의 동네에서 고른 종류의 가게를 네이버로 찾는다. 실패하면 관광공사 추천만 그대로 둔다.
 * 호출 예시: loadNearbyShops()
 */
async function loadNearbyShops() {
  const requestId = ++state.requestVersions.nearbyShops;
  const { sessionVersion, selectedCategories } = state;
  const { lat, lng } = getRecommendationLocation();
  const themes = selectedCategories.filter((category) => SHOP_CATEGORIES.includes(category)).map((category) => SERVER_THEMES[category]);
  const hadShops = state.nearbyShops.length > 0;
  // 앞 위치나 앞 종류의 가게가 새 추천과 함께 보이지 않게 먼저 비웁니다.
  state.nearbyShops = [];
  if (state.accessToken && (selectedCategories.length === 0 || themes.length > 0)) {
    try {
      const query = new URLSearchParams({ lat: String(lat), lng: String(lng), theme: themes.join(",") });
      const payload = await fetchJson(`/api/places/nearby-shops?${query}`);
      if (!isCurrentRequest("nearbyShops", requestId, sessionVersion)) {
        return;
      }
      state.nearbyShops = dropKnownPlaces([...state.recommendations, ...state.mapPlaces], toFoundPlaces(unwrapList(payload?.shops)));
    } catch {
      // 가게를 못 찾아도 추천은 그대로 쓸 수 있어 알리지 않습니다.
    }
  }
  if (hadShops || state.nearbyShops.length > 0) {
    renderRecommendations();
    renderMapView();
  }
}

/**
 * 입력: 없음.
 * 출력: 현재 필터에 맞는 빈 결과 문구.
 * 역할: 왜 결과가 없는지 필터별로 다르게 알린다. (명세 §10 S05)
 * 호출 예시: const message = getQuestEmptyMessage()
 */
function getQuestEmptyMessage() {
  if (state.questsAward.length > 0) {
    return "고른 추천·인증을 받은 퀘스트는 없어요. 위의 목록을 봐 주세요.";
  }
  if (state.questsPayment.length > 0) {
    return "조건에 맞는 상품권 사용처가 없습니다. 필터를 넓혀 보세요.";
  }
  if (countQuestFilters() > 0 || state.isLocalOnly) {
    return "고른 조건에 맞는 퀘스트가 없습니다. 필터를 넓혀 보세요.";
  }
  if (state.selectedCategories.length > 0) {
    return "이 카테고리의 퀘스트가 아직 없습니다.";
  }

  return "표시할 퀘스트가 없습니다.";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 퀘스트 목록 상단에 현위치 또는 계획 위치와 날짜를 짧게 표시한다. (명세 §10 S05, §6)
 * 호출 예시: renderQuestsContext()
 */
function renderQuestsContext() {
  const contextText = select("#quests-context-text");
  if (!contextText) {
    return;
  }

  const isPlanned = state.explorationMode === "planned";
  contextText.textContent = message("{place} · {date}", {
    place: getShortPlaceLabel(),
    date: isPlanned ? formatContextDate(getQuestReferenceDate()) : message("오늘"),
  });
}

/**
 * 입력: 없음.
 * 출력: 화면 언어로 옮긴 추천 기준 위치의 짧은 이름.
 * 역할: 홈과 퀘스트 화면이 같은 기준 위치를 같은 말로 부르게 한다.
 * 호출 예시: placeText.textContent = getShortPlaceLabel()
 */
function getShortPlaceLabel() {
  return state.explorationMode !== "planned" && state.location.measured
    ? message("내 위치")
    : message(getRecommendationLocation().label || "대전광역시청");
}

/**
 * 입력: YYYY-MM-DD 날짜 문자열.
 * 출력: 화면 표시용 날짜 문구.
 * 역할: 계획 날짜를 짧은 한국어 표기로 보여 준다.
 * 호출 예시: formatContextDate("2026-10-03")
 */
function formatContextDate(dateKey) {
  if (!dateKey) {
    return localize("오늘", "Today");
  }

  // 표시할 날짜입니다. 파싱에 실패하면 원문을 그대로 씁니다.
  const parsed = new Date(`${dateKey}T00:00:00+09:00`);

  if (Number.isNaN(parsed.getTime())) {
    return dateKey;
  }

  // 영어 달 이름은 길어 좁은 카드에서 줄이 나뉘므로 짧게 씁니다. 다른 언어는 "12월"처럼 이미 짧습니다.
  const month = state.uiLanguage === "eng" ? "short" : "long";
  return parsed.toLocaleDateString(getLanguageMeta(state.uiLanguage).locale, { month, day: "numeric", timeZone: "Asia/Seoul" });
}

/**
 * 입력: "YYYY-MM-DD" 문자열 또는 빈 문자열.
 * 출력: 날짜 필드 토글 버튼에 보여줄 짧은 문구.
 * 호출 예시: formatDateFieldDisplay("2026-09-21")
 */
function formatDateFieldDisplay(dateKey) {
  if (!dateKey) {
    return localize("날짜 선택", "Select date");
  }
  const parsed = new Date(`${dateKey}T00:00:00+09:00`);
  if (Number.isNaN(parsed.getTime())) {
    return dateKey;
  }
  return parsed.toLocaleDateString(getLanguageMeta(state.uiLanguage).locale, { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Seoul" });
}

/**
 * 입력: 달력을 펼칠 필드 식별자, 현재 선택된 "YYYY-MM-DD" 값, 값이 바뀔 때 호출할 콜백,
 *       팝오버 상태가 바뀐 뒤 다시 그릴 때 호출할 콜백.
 * 출력: 날짜 필드 컨테이너 DOM 엘리먼트.
 * 역할: 네이티브 <input type="date">를 대체하는, 직접 그린 달력 위젯이다. 네이티브
 *       위젯은 달력 팝업/placeholder 언어가 방문자 브라우저·OS 로케일(navigator.language)을
 *       그대로 따라가 버려서, 페이지 lang 속성이나 앱의 화면 언어(state.uiLanguage)로는
 *       바꿀 수 없다(의도된 브라우저 동작) — 그래서 직접 그려서 화면 언어를 그대로 따르게 한다.
 * 호출 예시: buildDateField("plan", state.plannedDate, (next) => {...}, renderPlanSheet)
 */
function buildDateField(fieldId, value, onChange, rerender) {
  const wrapper = createElement("div", "date-field");
  const isOpen = state.activeDatePickerField === fieldId;

  const toggleButton = createElement(
    "button",
    "px-button px-button--ghost date-field__toggle",
    formatDateFieldDisplay(value),
  );
  toggleButton.type = "button";
  toggleButton.setAttribute("aria-haspopup", "dialog");
  toggleButton.setAttribute("aria-expanded", String(isOpen));
  toggleButton.addEventListener("click", (event) => {
    event.stopPropagation();
    if (state.activeDatePickerField === fieldId) {
      state.activeDatePickerField = "";
    } else {
      state.activeDatePickerField = fieldId;
      // 변수 의미: 처음 열 때 보여줄 달입니다 — 선택된 값이 있으면 그 달, 없으면 이번 달.
      const base = value ? new Date(`${value}T00:00:00+09:00`) : new Date();
      state.datePickerViewMonth = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}`;
    }
    rerender();
  });
  wrapper.append(toggleButton);

  if (isOpen) {
    wrapper.append(buildDateFieldPopover(value, onChange, rerender));
  }
  return wrapper;
}

/**
 * 입력: 현재 선택된 "YYYY-MM-DD" 값, 값이 바뀔 때 호출할 콜백, 다시 그릴 때 호출할 콜백.
 * 출력: 달력 팝오버 DOM 엘리먼트.
 * 역할: buildDateField()의 펼침 상태일 때 붙는 월 이동 헤더 + 요일 + 날짜 그리드다.
 * 호출 예시: buildDateFieldPopover(state.plannedDate, onChange, renderPlanSheet)
 */
function buildDateFieldPopover(value, onChange, rerender) {
  const popover = createElement("div", "date-field__popover");
  popover.setAttribute("role", "dialog");
  popover.setAttribute("aria-label", localize("날짜 선택", "Select date"));
  popover.addEventListener("click", (event) => event.stopPropagation());

  const todayKey = toKstDateKey(new Date());
  const [viewYear, viewMonth] = (state.datePickerViewMonth || todayKey.slice(0, 7)).split("-").map(Number);

  const header = createElement("div", "date-field__header");
  const prevButton = createElement("button", "date-field__nav", "‹");
  prevButton.type = "button";
  prevButton.setAttribute("aria-label", localize("이전 달", "Previous month"));
  prevButton.addEventListener("click", () => {
    const prevDate = new Date(viewYear, viewMonth - 2, 1);
    state.datePickerViewMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;
    rerender();
  });

  const { locale } = getLanguageMeta(state.uiLanguage);
  const heading = createElement(
    "span",
    "date-field__month-label",
    new Date(viewYear, viewMonth - 1, 1).toLocaleDateString(locale, { year: "numeric", month: "long" }),
  );

  const nextButton = createElement("button", "date-field__nav", "›");
  nextButton.type = "button";
  nextButton.setAttribute("aria-label", localize("다음 달", "Next month"));
  nextButton.addEventListener("click", () => {
    const nextDate = new Date(viewYear, viewMonth, 1);
    state.datePickerViewMonth = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`;
    rerender();
  });

  header.append(prevButton, heading, nextButton);
  popover.append(header);

  const weekdayRow = createElement("div", "date-field__weekdays");
  // 2023년 1월 1일은 일요일이라, 1일부터 7일까지가 일요일부터 토요일입니다.
  for (let day = 1; day <= 7; day += 1) {
    const label = new Date(2023, 0, day).toLocaleDateString(locale, { weekday: "short" });
    weekdayRow.append(createElement("span", "", label));
  }
  popover.append(weekdayRow);

  const grid = createElement("div", "date-field__grid");
  const firstOfMonth = new Date(viewYear, viewMonth - 1, 1);
  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();

  const selectDate = (dateKey) => {
    onChange(dateKey);
    state.activeDatePickerField = "";
    rerender();
  };

  for (let i = 0; i < firstOfMonth.getDay(); i += 1) {
    grid.append(createElement("span", "date-field__cell date-field__cell--empty"));
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${viewYear}-${String(viewMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dayButton = createElement("button", "date-field__cell date-field__day", String(day));
    dayButton.type = "button";
    if (dateKey === value) {
      dayButton.classList.add("is-selected");
    }
    if (dateKey === todayKey) {
      dayButton.classList.add("is-today");
    }
    dayButton.addEventListener("click", () => selectDate(dateKey));
    grid.append(dayButton);
  }
  popover.append(grid);

  const todayButton = createElement("button", "px-button px-button--ghost date-field__today", localize("오늘", "Today"));
  todayButton.type = "button";
  todayButton.addEventListener("click", () => selectDate(todayKey));
  popover.append(todayButton);

  return popover;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 카테고리와 동네 가게 칩, 필터 버튼의 개수, 정렬 선택을 화면에 반영한다. (명세 §10 S05)
 * 호출 예시: renderQuestsControls()
 */
function renderQuestsControls() {
  const setPressed = (button, isPressed) => {
    button.classList.toggle("is-active", isPressed);
    button.setAttribute("aria-pressed", String(isPressed));
  };
  document.querySelectorAll(CATEGORY_TILES).forEach((button) => {
    const { category } = button.dataset;
    // 카테고리, 동네 가게, 저장한 곳 가운데 하나라도 골랐으면 "전체"는 꺼진 것으로 보여 줍니다.
    const isHome = Boolean(button.closest("#view-home"));
    const isEverything = state.selectedCategories.length === 0 && !state.isLocalOnly && !(isHome && state.isSavedOnly);
    setPressed(button, category === "saved"
      ? state.isSavedOnly
      : category === "all" ? isEverything : state.selectedCategories.includes(category));
  });
  const localButton = select("[data-local-shops]");
  if (localButton) {
    setPressed(localButton, state.isLocalOnly);
  }

  const filterLabel = select("#quests-filter-label");
  if (filterLabel) {
    const count = countQuestFilters();
    // 그림으로 필터임을 알 수 있어, 고른 조건 수만 보여 줍니다.
    filterLabel.textContent = count > 0 ? String(count) : "";
    select("#quests-filter-button").setAttribute("aria-label", count > 0 ? message("필터 {count}", { count }) : message("필터"));
    select("#quests-filter-button").classList.toggle("is-active", count > 0);
  }

  const sortSelect = select("#quests-sort");
  if (sortSelect instanceof HTMLSelectElement && sortSelect.value !== state.questsSort) {
    sortSelect.value = state.questsSort;
  }
}

/* ── 필터 시트 (명세 §10 S05) ── */

/**
 * 입력: 없음.
 * 출력: 필터 시트의 조건 묶음 [{ title, stateKey, options: [{ key, label, signs }] }]. signs는 이름 앞에 놓을 그림이고, key가 "all"이면 그 묶음을 비운다.
 * 역할: 시트의 칩, 초기화, 버튼의 개수가 같은 목록을 쓰게 한다.
 * 호출 예시: getQuestFilterGroups().flatMap(({ stateKey }) => state[stateKey])
 */
function getQuestFilterGroups() {
  const all = { key: "all", label: "전체" };
  return [
    { title: "이동 거리", stateKey: "questsReach", options: [all, ...TRAVEL_BANDS.map((band) => ({ ...band, signs: [REACH_SIGNS[band.key]] }))] },
    {
      title: "추천·인증", stateKey: "questsAward",
      options: [all, ...getAwardFilters([...state.recommendations, ...state.mapPlaces], state.questsAward)],
    },
    {
      title: "쓸 수 있는 상품권", stateKey: "questsPayment",
      options: [all, ...getPaymentFilters(state.recommendations, state.questsPayment)],
    },
    {
      title: "장소", stateKey: "questsEnvironment",
      options: [all, ...Object.entries(ENVIRONMENT_LABELS).map(([key, label]) => ({ key, label, signs: [key] }))],
    },
    {
      // 난이도는 보상 단계가 아니라 예상 복잡도입니다. (명세 §4.2)
      title: "난이도", stateKey: "questsDifficulty",
      options: [all, ...Object.entries(DIFFICULTY_LABELS).map(([key, label], index) => ({ key, label, signs: Array(index + 1).fill("xp") }))],
    },
    // 고를 것이 "전체" 하나뿐이면 묶음을 보여 주지 않습니다.
  ].filter(({ options }) => options.length > 1);
}

/**
 * 입력: 없음.
 * 출력: 켜 둔 조건 수. 한 묶음에서 둘을 골랐으면 2이다.
 * 역할: 시트를 열지 않아도 조건이 걸려 있음을 알린다.
 * 호출 예시: countQuestFilters() === 2
 */
function countQuestFilters() {
  return getQuestFilterGroups().reduce((count, { stateKey }) => count + state[stateKey].length, 0);
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 필터를 모두 지우고 목록을 다시 그린다. 카테고리는 화면에 보이므로 그대로 둔다.
 * 호출 예시: resetQuestFilters()
 */
function resetQuestFilters() {
  getQuestFilterGroups().forEach(({ stateKey }) => { state[stateKey] = []; });
  state.isLocalOnly = false;
  renderRecommendations();
  syncFilterSheet();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 필터 시트를 연다. 묶음마다 여러 개를 고를 수 있고, 고르는 즉시 목록에 반영한다.
 * 호출 예시: openFilterSheet()
 */
function openFilterSheet() {
  state.isFilterSheetOpen = true;
  const body = createElement("div", "quest-sheet__body filter-sheet");
  getQuestFilterGroups().forEach(({ title, stateKey, options }) => {
    const section = createElement("section", "filter-sheet__group");
    const row = createElement("div", "chip-row");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", title);
    row.append(...options.map(({ key, label, signs = [] }) => {
      const chip = createElement("button", "chip-button");
      if (signs.length > 0) {
        const pictures = createElement("span", "chip-button__signs");
        pictures.append(...signs.map(createSign));
        chip.append(pictures);
      }
      chip.append(createElement("span", "", label));
      chip.type = "button";
      chip.dataset.filterState = stateKey;
      chip.dataset.filterValue = key;
      chip.addEventListener("click", () => {
        state[stateKey] = key === "all" ? [] : toggleItem(state[stateKey], key);
        renderRecommendations();
        syncFilterSheet();
      });
      return chip;
    }));
    section.append(createElement("h3", "section-title", title), row);
    body.append(section);
  });

  const actions = createElement("div", "filter-sheet__actions");
  const resetButton = createElement("button", "px-button px-button--ghost", "초기화");
  resetButton.type = "button";
  resetButton.addEventListener("click", resetQuestFilters);
  const doneButton = createElement("button", "px-button px-button--primary");
  doneButton.type = "button";
  doneButton.id = "filter-sheet-done";
  doneButton.addEventListener("click", closeFilterSheet);
  actions.append(resetButton, doneButton);
  body.append(actions);

  openSheetPanel(select("#filter-sheet"), "필터", "filter-sheet-title", body, closeFilterSheet);
  syncFilterSheet();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 열린 필터 시트의 선택 표시와 결과 수만 바꿔, 누르던 자리와 초점을 지킨다.
 * 호출 예시: syncFilterSheet()
 */
function syncFilterSheet() {
  if (!state.isFilterSheetOpen) {
    return;
  }
  document.querySelectorAll("[data-filter-state]").forEach((chip) => {
    const { filterState, filterValue } = chip.dataset;
    const isActive = filterValue === "all" ? state[filterState].length === 0 : state[filterState].includes(filterValue);
    chip.classList.toggle("is-active", isActive);
    chip.setAttribute("aria-pressed", String(isActive));
  });
  select("#filter-sheet-done").textContent = message("{count}곳 보기", { count: countVisiblePlaces() });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 필터 시트를 닫고 필터 버튼으로 초점을 돌려준다.
 * 호출 예시: closeFilterSheet()
 */
function closeFilterSheet() {
  state.isFilterSheetOpen = false;
  const sheet = select("#filter-sheet");
  sheet.hidden = true;
  sheet.replaceChildren();
  select("#quests-filter-button")?.focus({ preventScroll: true });
}

/**
 * 입력: 공통 축제 퀘스트 항목.
 * 출력: 참여 가능한 행사 수 보조 문구.
 * 역할: 타깃이 여러 개인 공통 퀘스트를 한 장으로 보여 주면서 규모를 알린다. (명세 §10 S05, §11.1)
 * 호출 예시: formatFestivalTargetNote(quest)
 */
function formatFestivalTargetNote(quest) {
  // 참여할 수 있는 행사 타깃 수입니다.
  const count = toNumber(quest.festivalTargetCount, 0);

  return count > 0 ? message("참여 가능한 행사 {count}곳", { count }) : "참여 가능한 행사를 확인하세요";
}

/**
 * 입력: 수행 가능 상태 코드.
 * 출력: 상태 표시에 쓸 클래스 이름.
 * 역할: 색만으로 구분하지 않도록 상태별 태그 모양을 정한다. (명세 §3.2, §10 S05)
 * 호출 예시: getAvailabilityClass("event_ended")
 */
function getAvailabilityClass(availabilityCode) {
  if (availabilityCode === "completed") {
    return "status-badge status-badge--done";
  }
  if (availabilityCode === "in_progress") {
    return "status-badge status-badge--active";
  }
  if (availabilityCode === "event_ended" || availabilityCode === "unavailable_on_date") {
    return "status-badge status-badge--locked";
  }

  return "status-badge status-badge--available";
}

/**
 * 입력: 지도 캔버스 요소.
 * 출력: 없음.
 * 역할: 실제 지도 SDK가 없어도 이전 간단 지도와 비슷한 배경 요소를 만든다.
 * 호출 예시: renderMapBackground(canvas)
 */
function renderMapBackground(canvas) {
  // 지도 도로 배경 요소들입니다.
  const roadA = createElement("span", "map-road");
  const roadB = createElement("span", "map-road");
  const river = createElement("span", "map-river");
  const park = createElement("span", "map-park");
  const labelA = createElement("span", "map-label", "갑천");
  const labelB = createElement("span", "map-label", "대전 탐험권");

  roadA.style.cssText = "width:76%;height:18px;left:10%;top:45%;transform:rotate(-18deg);";
  roadB.style.cssText = "width:62%;height:14px;left:24%;top:64%;transform:rotate(26deg);";
  river.style.cssText = "left:7%;top:22%;transform:rotate(-10deg);";
  park.style.cssText = "width:132px;height:86px;right:12%;top:16%;";
  labelA.style.cssText = "left:13%;top:19%;";
  labelB.style.cssText = "right:12%;top:40%;";
  canvas.append(roadA, roadB, river, park, labelA, labelB);
}

/**
 * 입력: 지도 캔버스와 추천 장소 목록.
 * 출력: 없음.
 * 역할: 실제 지도 SDK를 사용할 수 없을 때 기존 수첩형 간단 지도를 표시한다.
 * 호출 예시: renderMockMapView(canvas, places)
 */
function renderMockMapView(canvas, places) {
  // 위도 목록입니다.
  const latitudes = places.map((item) => item.placeLatitude).concat(getRecommendationLocation().lat, state.location.lat);
  // 경도 목록입니다.
  const longitudes = places.map((item) => item.placeLongitude).concat(getRecommendationLocation().lng, state.location.lng);
  // 지도 좌표 범위입니다.
  const minLatitude = Math.min(...latitudes);
  const maxLatitude = Math.max(...latitudes);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);

  state.naverMapInstance = null;
  state.naverMapMarkers = [];
  state.naverPositionMarker = null;
  state.naverPositionMarkerKey = "";
  state.naverPlanningMarker = null;
  canvas.classList.remove("is-naver");
  canvas.classList.add("is-mock");
  canvas.replaceChildren();
  renderMapBackground(canvas);

  if (state.explorationMode === "planned") {
    const planMarker = createElement("span", "current-location-marker");
    planMarker.title = "계획 위치";
    planMarker.style.left = `${toMapPercent(getRecommendationLocation().lng, minLongitude, maxLongitude)}%`;
    planMarker.style.top = `${toMapPercent(getRecommendationLocation().lat, minLatitude, maxLatitude, true)}%`;
    canvas.append(planMarker);
  }
  if (state.explorationMode !== "planned" || state.location.measured) {
    const currentLocationMarker = createPlayerLocationMarker();
    currentLocationMarker.classList.add("player-location-marker--mock");
    currentLocationMarker.style.left = `${toMapPercent(state.location.lng, minLongitude, maxLongitude)}%`;
    currentLocationMarker.style.top = `${toMapPercent(state.location.lat, minLatitude, maxLatitude, true)}%`;
    canvas.append(currentLocationMarker);
  }

  places.forEach((place) => {
    // 현재 추천 장소가 선택 상태인지 여부입니다.
    const isSelected = place.instanceId === state.selectedMapInstanceId;
    // 간단 지도는 배율이 없어 기본 배율의 크기를 씁니다.
    const look = getPinLook(place, NAVER_MAP_DEFAULT_ZOOM, isSelected, null);
    // 지도 마커 버튼입니다.
    const marker = createElement(
      "button", `map-marker is-${look.size}${look.isMarket ? " is-market" : ""}${look.isLandmark ? " is-landmark" : ""}${isSelected ? " is-selected" : ""}`,
    );
    marker.style.zIndex = String(look.zIndex);
    marker.setAttribute("aria-label", place.placeName);
    marker.type = "button";
    marker.style.left = `${toMapPercent(place.placeLongitude, minLongitude, maxLongitude)}%`;
    marker.style.top = `${toMapPercent(place.placeLatitude, minLatitude, maxLatitude, true)}%`;
    marker.addEventListener("click", () => selectMapPlace(place.instanceId));
    marker.append(createPlaceArt(place, "marker"));
    if (look.hasLabel) {
      marker.append(createElement("span", "map-marker-label", place.placeName));
    }
    const ontongPin = createOntongPin(place);
    marker.append(...[ontongPin, createAwardPin(place)].filter(Boolean));
    canvas.append(marker);
  });
}

/**
 * 입력: 지도 캔버스와 추천 장소 목록.
 * 출력: 없음.
 * 역할: NAVER Dynamic Map 위에 현재 위치와 추천 퀘스트 마커를 표시한다.
 * 호출 예시: await renderNaverMapView(canvas, places)
 */
async function renderNaverMapView(canvas, places) {
  if (!state.naverMapConfig.dynamicMapConfigured || !state.naverMapConfig.keyId) {
    throw new Error("NAVER Dynamic Map Key ID is missing.");
  }

  await loadNaverMapsSdk(state.naverMapConfig.keyId);
  if (places !== state.recommendations) {
    return;
  }
  // 숨은 화면에서는 지도의 크기를 알 수 없어 위치와 핀이 어긋납니다. 홈을 열 때 만듭니다.
  if (!state.naverMapInstance && canvas.clientWidth === 0) {
    return;
  }

  // 지도 중심 좌표입니다.
  const center = new window.naver.maps.LatLng(getRecommendationLocation().lat, getRecommendationLocation().lng);
  canvas.classList.remove("is-mock");
  canvas.classList.add("is-naver");

  if (!state.naverMapInstance) {
    canvas.replaceChildren();
    state.naverMapInstance = new window.naver.maps.Map(canvas, {
      center,
      zoom: NAVER_MAP_DEFAULT_ZOOM,
      minZoom: 7,
      // 확대·축소는 손가락으로 하고, 위아래는 기준 위치와 카드가 덮으므로 로고만 왼쪽 가운데에 둡니다.
      scaleControl: false,
      mapDataControl: false,
      zoomControl: false,
      logoControlOptions: {
        position: window.naver.maps.Position.LEFT_CENTER,
      },
    });
    state.naverMapCenteredLocation = { lat: getRecommendationLocation().lat, lng: getRecommendationLocation().lng };
    window.naver.maps.Event.addListener(state.naverMapInstance, "click", (event) => {
      if (state.explorationMode !== "planned") {
        return;
      }
      setPlanningLocation(event.coord.lat(), event.coord.lng(), localize("지도에서 선택한 위치", "Location selected on the map"));
    });
    // 지도를 옮기거나 확대하면 새로 보이는 자리의 장소를 그리고, 배율에 맞춰 핀 크기를 바꾼다.
    window.naver.maps.Event.addListener(state.naverMapInstance, "idle", () => {
      syncNaverPlaceMarkers(state.recommendations);
      loadMapPlaces();
      tashuStations.refresh();
    });
  } else {
    // 추천 기준 위치가 실제로 바뀐 경우(GPS 갱신, 계획 위치 변경, 현위치/계획 모드 전환)에만
    // 센터를 옮긴다. 모달을 열고 닫는 것처럼 위치와 무관한 재렌더링마다 센터를 리셋하면
    // 사용자가 손으로 확대/이동해 둔 지도 위치가 자꾸 원점으로 튕겨 나가 불편해진다.
    const referenceLocation = getRecommendationLocation();
    const lastCenteredLocation = state.naverMapCenteredLocation;
    const locationChanged =
      !lastCenteredLocation ||
      lastCenteredLocation.lat !== referenceLocation.lat ||
      lastCenteredLocation.lng !== referenceLocation.lng;
    if (locationChanged) {
      state.naverMapInstance.setCenter(center);
      state.naverMapCenteredLocation = { lat: referenceLocation.lat, lng: referenceLocation.lng };
    }
  }

  syncNaverPositionMarker();
  syncLocationWalker();
  syncNaverPlaceMarkers(places);
  loadMapPlaces();
  tashuStations.refresh();
  renderRecommendationMeta();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: NAVER 지도 위의 현재 위치 마커를 만들거나 갱신한다.
 * 호출 예시: syncNaverPositionMarker()
 */
function syncNaverPositionMarker() {
  if (!state.naverMapInstance || !hasNaverMaps()) {
    return;
  }

  const planned = state.explorationMode === "planned";
  // 걷고 있었다면 걸어간 자리를, 아니면 기준 위치를 씁니다.
  const here = state.walkPosition || state.location;
  const position = new window.naver.maps.LatLng(here.lat, here.lng);
  const selected = getSelectedGgumdori();
  const iconKey = JSON.stringify([selected?.id, selected?.name, getGgumdoriImageRef(selected), state.location.measured]);
  const playerMap = !planned || state.location.measured ? state.naverMapInstance : null;
  if (!state.naverPositionMarker) {
    state.naverPositionMarker = new window.naver.maps.Marker({
      map: playerMap, position, icon: buildNaverPositionMarkerIcon(),
      zIndex: 1000, clickable: false,
    });
  } else {
    state.naverPositionMarker.setMap(playerMap);
    state.naverPositionMarker.setPosition(position);
    // 위치 갱신만으로 애니메이션이 재시작되지 않게 외형이 바뀔 때만 교체한다.
    if (state.naverPositionMarkerKey !== iconKey) {
      state.naverPositionMarker.setIcon(buildNaverPositionMarkerIcon());
    }
  }
  state.naverPositionMarkerKey = iconKey;

  // 여행 계획 지점과 실제 GPS 위치를 구분한다.
  if (planned) {
    const location = getRecommendationLocation();
    const planPosition = new window.naver.maps.LatLng(location.lat, location.lng);
    if (!state.naverPlanningMarker) {
      state.naverPlanningMarker = new window.naver.maps.Marker({
        map: state.naverMapInstance, position: planPosition, title: "계획 위치",
        icon: {
          content: '<div class="naver-position-marker" aria-label="계획 위치"><span></span></div>',
          anchor: new window.naver.maps.Point(6, 34),
        },
        zIndex: 100, clickable: false,
      });
    } else {
      state.naverPlanningMarker.setMap(state.naverMapInstance);
      state.naverPlanningMarker.setPosition(planPosition);
    }
  } else {
    state.naverPlanningMarker?.setMap(null);
  }
}

// 홈 지도의 타슈 대여소와 자전거 수입니다. 지도 가운데 좌표로 둘레의 대여소를 받습니다.
const tashuStations = createTashuStations({
  getMap: () => (hasNaverMaps() ? state.naverMapInstance : null),
  getRoot: () => select("#view-home .home-map"),
  getOrigin: () => {
    const { lat, lng } = state.walkPosition || getRecommendationLocation();
    return { latitude: lat, longitude: lng };
  },
  load: ({ latitude, longitude }) => fetchJson(`/api/tashu/stations?lat=${latitude.toFixed(4)}&lng=${longitude.toFixed(4)}`),
  t: message,
  formatDistance,
  getLocale: () => getLanguageMeta(state.uiLanguage).locale,
});

// 지도 위 캐릭터가 실제 위치를 따라 걷게 합니다. 좌표는 서버로 보내지 않습니다.
const locationWalker = createLocationWalker({
  getPosition: () => state.walkPosition || state.location,
  isStill: () => prefersReducedMotion(),
  onMove: ({ lat, lng, isWalking, facing }) => {
    state.walkPosition = { lat, lng };
    const marker = state.naverPositionMarker;
    if (!marker || !hasNaverMaps()) {
      return;
    }
    marker.setPosition(new window.naver.maps.LatLng(lat, lng));
    const character = select("#quest-map map-companion");
    if (character) {
      character.dataset.walking = String(isWalking);
      character.dataset.facing = String(facing);
    }
  },
});

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 실측 위치로 홈 지도를 보고 있을 때만 위치 변화를 받고, 그 밖에는 멈춘다.
 * 호출 예시: syncLocationWalker()
 */
function syncLocationWalker() {
  locationWalker.setActive(
    !document.hidden && Boolean(state.accessToken) && state.activeView === "home"
      && state.explorationMode !== "planned" && Boolean(state.location.measured) && hasNaverMaps(),
  );
}

/**
 * 입력: 되돌아갈 기준 위치.
 * 출력: 없음.
 * 역할: "현재 위치" 버튼처럼 사용자가 명시적으로 위치로 돌아가길 요청했을 때만 지도를
 *       그 위치로 되돌린다. 좌표 값이 이전과 같아도(같은 GPS 캐시 결과 등) 항상 되돌아간다는
 *       걸 보장한다 — renderNaverMapView()의 좌표-변경 감지는 모달 열고 닫기 같은 무관한
 *       재렌더링에서 지도를 건드리지 않기 위한 것이라 이 경우엔 못 쓴다.
 * 호출 예시: recenterNaverMapOnLocation(state.location)
 */
function recenterNaverMapOnLocation(location) {
  if (!state.naverMapInstance || !hasNaverMaps()) {
    return;
  }
  state.naverMapInstance.setCenter(new window.naver.maps.LatLng(location.lat, location.lng));
  state.naverMapInstance.setZoom(NAVER_MAP_DEFAULT_ZOOM);
  state.naverMapCenteredLocation = { lat: location.lat, lng: location.lng };
}

/**
 * 입력: 추천 장소 목록.
 * 출력: 없음.
 * 역할: NAVER 지도 위 퀘스트 마커를 추천 데이터와 선택 상태에 맞게 갱신한다.
 * 호출 예시: syncNaverPlaceMarkers(places)
 */
function syncNaverPlaceMarkers(places) {
  if (!state.naverMapInstance || !hasNaverMaps()) {
    return;
  }

  const zoom = state.naverMapInstance.getZoom();
  // 변수 의미: "내 일정" 보기 모드면 검색 결과 대신 계획한 퀘스트 목록만 마커로 그린다.
  // 계획 항목은 이미 placeName/category/좌표를 갖고 있어 그대로 쓸 수 있다.
  const isItinerary = state.mapViewMode === "itinerary";
  // 계획한 곳과 저장한 곳은 사람이 고른 목록이라 겹치더라도 빠뜨리지 않고 모두 그린다.
  const chosenPlaces = isItinerary ? getPlannedQuests() : state.isSavedOnly ? getHomePlaces().filter((place) => Number.isFinite(place.placeLatitude)) : null;
  const pins = chosenPlaces ? chosenPlaces.map((place, index) => ({
    place, latitude: place.placeLatitude, longitude: place.placeLongitude, look: getPinLook(place, zoom, place.instanceId === state.selectedMapInstanceId, isItinerary ? index + 1 : null),
  })) : layoutMapPins({
    recommendations: places,
    // 동네 가게는 고른 종류로 찾아 온 것이라 다시 가리지 않습니다.
    mapPlaces: [...getVisibleMapPlaces(), ...state.nearbyShops],
    bounds: readNaverMapBounds(),
    zoom,
    selectedId: state.selectedMapInstanceId,
    // 여행 계획 중에는 실제 위치를 모르면 캐릭터를 그리지 않는다. syncNaverPositionMarker()와 같은 조건이다.
    player: state.explorationMode !== "planned" || state.location.measured ? state.walkPosition || state.location : null,
  });

  // 변수 의미: 아직 화면에 남아 있는 마커다. 지도를 옮길 때마다 전부 다시 만들면 깜빡이므로 재사용한다.
  const previousEntries = new Map(state.naverMapMarkers.map((entry) => [entry.id, entry]));
  state.naverMapMarkers = pins.map(({ place, look, more, cluster, latitude, longitude }, index) => {
    const id = cluster ? `cluster:${cluster[0].instanceId}` : place.instanceId;
    // 변수 의미: 계획한 퀘스트 목록에서의 순번입니다(1부터). "내 일정" 보기일 때만 번호
    // 뱃지를 쓴다 — 검색 결과 화면에서는 일정에 담긴 것만 번호가 섞여 나오면 오히려
    // 더 지저분해 보인다는 피드백을 받아, 검색 결과에서는 항상 일반 카테고리 아이콘을 쓴다.
    const itineraryOrder = isItinerary ? index + 1 : null;
    const icon = cluster ? buildNaverClusterIcon(cluster) : withAwardPin(withOntongPin(
      buildNaverPlaceMarkerIcon(place, itineraryOrder, look, id === state.selectedMapInstanceId, more), place,
    ), place);
    // 고른 곳, 일정에 담긴 곳, 명소와 시장, 숫자 순으로 위에 올려 겹쳐도 식별과 클릭이 쉽게 한다.
    const zIndex = cluster ? 20 : look.zIndex;
    const position = new window.naver.maps.LatLng(latitude, longitude);
    const entry = { id, cluster, latitude, longitude, content: icon.content };
    const previous = previousEntries.get(id);
    if (previous) {
      previousEntries.delete(id);
      if (previous.content !== icon.content) {
        previous.marker.setIcon(icon);
        previous.marker.setZIndex(zIndex);
      }
      if (previous.latitude !== latitude || previous.longitude !== longitude) {
        previous.marker.setPosition(position);
      }
      return { ...entry, marker: previous.marker };
    }
    // 장소 하나 또는 여러 장소를 묶은 숫자의 마커입니다.
    const marker = new window.naver.maps.Marker({ map: state.naverMapInstance, position, icon, zIndex });

    window.naver.maps.Event.addListener(marker, "click", () => {
      // 마커를 다시 쓰는 사이 묶인 장소가 바뀔 수 있어, 누른 때의 목록을 찾는다.
      const current = state.naverMapMarkers.find((item) => item.id === id);
      if (current?.cluster) {
        openMapCluster(current.cluster);
        return;
      }
      // 마커를 눌러 모달을 열 때도 지도를 확대/이동시키지 않는다(사용자가 옮겨 둔 상태 보존).
      selectMapPlace(id);
    });

    return { ...entry, marker };
  });
  previousEntries.forEach((entry) => entry.marker.setMap(null));
}

/**
 * 입력: 없음.
 * 출력: 지금 보이는 NAVER 지도의 남서·북동 좌표.
 * 역할: 지도 SDK의 범위 객체를 map-places.js가 쓰는 모양으로 바꾼다.
 * 호출 예시: const { south, west, north, east } = readNaverMapBounds()
 */
function readNaverMapBounds() {
  const bounds = state.naverMapInstance.getBounds();
  const southWest = bounds.getSW();
  const northEast = bounds.getNE();
  return { south: southWest.lat(), west: southWest.lng(), north: northEast.lat(), east: northEast.lng() };
}

/**
 * 입력: 없음.
 * 출력: 지금 고른 분류에 맞는 대전 전체 장소.
 * 역할: 추천 목록과 같은 분류 필터를 쓴다. 명소에서 먼 동네 밥집은 먹거리를 골랐을 때만 그린다.
 * 호출 예시: layoutMapPins({ mapPlaces: getVisibleMapPlaces(), ... })
 */
function getVisibleMapPlaces() {
  const isFoodPicked = state.selectedCategories.some((category) => SHOP_CATEGORIES.includes(category));
  return state.mapPlaces.filter((place) => isInCategories(place, state.selectedCategories)
    && (isWorthPinning(place, isFoodPicked) || place.instanceId === state.selectedMapInstanceId));
}

/**
 * 입력: 없음.
 * 출력: 대전 전체 장소 로드 Promise.
 * 역할: 지도를 멀리 옮겨도 마커가 보이도록 전체 장소를 세션과 언어마다 한 번만 받는다.
 *       실패하면 추천 장소만 그대로 보여 주고, 1분 뒤 지도를 움직일 때 다시 받는다.
 * 호출 예시: loadMapPlaces()
 */
async function loadMapPlaces() {
  const sessionVersion = state.sessionVersion;
  const key = `${sessionVersion}:${state.uiLanguage}`;
  if (!state.accessToken || state.mapPlacesKey === key || Date.now() < state.mapPlacesRetryAt) {
    return;
  }
  const requestId = ++state.requestVersions.mapPlaces;
  state.mapPlacesKey = key;

  try {
    const payload = await fetchJson(`/api/places/map?lang=${getLanguageMeta(state.uiLanguage).api}`);
    if (!isCurrentRequest("mapPlaces", requestId, sessionVersion)) {
      return;
    }
    state.mapPlaces = withNearSpots(unwrapList(payload).map((item) =>
      normalizeRecommendation({ ...item, instanceId: `place:${item.place?.contentId}` })));
    // 동네 가게가 먼저 와 있었으면 관광공사 목록과 겹친 곳을 뺍니다.
    state.nearbyShops = dropKnownPlaces(state.mapPlaces, state.nearbyShops);
    syncNaverPlaceMarkers(state.recommendations);
    renderRecommendations();
    state.refreshPlaceFinder?.();
    state.refreshPlacePicker?.();
    refreshRoutePlanner();
    const openPlace = state.placeDetailSheet?.place || getQuestSheetTarget();
    if (openPlace) {
      refreshPlaceSlots(openPlace);
    }
  } catch {
    if (isCurrentRequest("mapPlaces", requestId, sessionVersion)) {
      state.mapPlacesKey = "";
      state.mapPlacesRetryAt = Date.now() + 60_000;
    }
  }
}

/**
 * 입력: 없음.
 * 출력: 행사 로드 Promise.
 * 역할: 대전 축제·행사를 받고, 아직 알리지 않은 소식이 있으면 팝업으로 알린다. 실패하면 조용히 넘어간다.
 * 호출 예시: loadEvents()
 */
async function loadEvents() {
  const sessionVersion = state.sessionVersion;
  const requestId = ++state.requestVersions.events;
  try {
    const payload = await fetchJson(`/api/events?lang=${getLanguageMeta(state.uiLanguage).api}`);
    if (!isCurrentRequest("events", requestId, sessionVersion)) {
      return;
    }
    const places = unwrapList(payload)
      .map((item) => normalizeRecommendation({ ...item, instanceId: `place:${item.place?.contentId}` }))
      .filter((event) => event.availableFrom && event.availableUntil);
    state.events = sortEvents([...places, ...(payload.cityEvents || []).map(toCityEvent)], toKstDateKey(new Date()));
    refreshRoutePlanner();
  } catch {
    return;
  }
  maybeShowEventPopup();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 새 행사 소식이 있고 홈을 가리는 다른 안내가 없을 때만 팝업을 띄운다.
 *       시작 화면, 취향 조사, 화면 안내가 먼저이고, 그것들이 닫힐 때 다시 불린다.
 * 호출 예시: maybeShowEventPopup()
 */
function maybeShowEventPopup() {
  if (!state.areViewsOpen || !state.accessToken || state.activeView !== "home"
    || ["idle", "loading"].includes(state.userLoadState) || needsTasteSurvey() || state.tasteSurvey
    || !readDismissedViewTutorials().home || select("#start-screen")?.hidden === false
    || state.actionDialog || photoStudio.isOpen() || document.body.dataset.minigameOpen || isDrawerOpen()
    || document.querySelector(".quest-sheet:not([hidden])")) {
    return;
  }
  if (hasNewEvents(state.events, parseSeenEvents(readStorageValue(SEEN_EVENTS_KEY)), toKstDateKey(new Date()))) {
    openEventSheet();
  }
}

/**
 * 입력: 짚어 줄 행사의 번호. 없으면 "".
 * 출력: 없음.
 * 역할: 대전 축제·행사 시트를 열고, 보여 준 소식은 다시 자동으로 뜨지 않게 기억한다.
 * 호출 예시: openEventSheet(); openEventSheet("djt-71")
 */
function openEventSheet(eventId = "") {
  const todayKey = toKstDateKey(new Date());
  // 앱을 켜 둔 채 날이 바뀌면 끝난 행사가 남을 수 있어 열 때 한 번 더 거릅니다.
  const events = sortEvents(state.events, todayKey);
  state.eventSheetReturnFocus = document.activeElement;
  state.isEventSheetOpen = true;
  writeStorageValue(SEEN_EVENTS_KEY, JSON.stringify(events.map((event) => getEventKey(event, todayKey))));
  openSheetPanel(select("#event-sheet"), "대전 축제·행사", "event-sheet-title", createEventBody({
    events, todayKey, formatDay: formatContextDate, t: message,
    createThumb: (event) => createQuestThumb(event, "place-row__thumb"),
    // 누리집 행사는 열리는 곳을 찾아 장소처럼 저장합니다.
    createActions: (event) => {
      const place = event.url ? toEventPlace(event, findVenuePlace(event.venue, state.mapPlaces)) : event;
      return [createPlaceSaveButton(place), createPlanButton(place)];
    },
    onOpen: openPlaceDetailSheet,
    onClose: closeEventSheet,
  }), closeEventSheet);
  const pointed = eventId && select(`#event-sheet [data-event-id="${CSS.escape(eventId)}"]`);
  if (pointed) {
    pointed.classList.add("is-pointed");
    pointed.scrollIntoView({ block: "center" });
  }
}

/**
 * 입력: 행사 장소(toEventPlace 결과).
 * 출력: 위치를 찾는 Promise.
 * 역할: 우리 장소 자료에 없는 행사장은 네이버에서 한 번 찾아, 저장한 곳과 일정에 좌표를 채운다. 못 찾으면 이름과 장소만 남긴다.
 * 호출 예시: locateEventPlace(place)
 */
async function locateEventPlace(place) {
  if (!place.instanceId.startsWith("event:") || Number.isFinite(place.placeLatitude)) {
    return;
  }
  try {
    const query = encodeURIComponent(`대전 ${getVenueName(place.venue)}`);
    const payload = await fetchJson(`/api/naver-map/geocode?query=${query}&language=kor`);
    const found = (Array.isArray(payload?.addresses) ? payload.addresses : unwrapList(payload))
      .map((item) => ({ lat: Number(item.y ?? item.lat), lng: Number(item.x ?? item.lng), address: item.roadAddress || item.jibunAddress || "" }))
      .find(({ lat, lng }) => lat > 36.1 && lat < 36.6 && lng > 127.2 && lng < 127.6);
    if (!found) {
      return;
    }
    const fill = (item) => (item.instanceId === place.instanceId
      ? { ...item, placeLatitude: found.lat, placeLongitude: found.lng, roadAddress: found.address || item.roadAddress } : item);
    // 시트에 남은 단추로 다른 날에 또 넣어도 좌표가 들어가게 합니다.
    Object.assign(place, fill(place));
    setSavedPlaces(state.savedPlaces.map(fill));
    saveDayPlans(Object.fromEntries(Object.entries(state.dayPlans).map(([key, day]) => [key, { ...day, items: day.items.map(fill) }])));
  } catch {
    // 위치를 몰라도 이름과 장소는 저장돼 있습니다.
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 축제·행사 시트를 닫고 초점을 되돌린다.
 * 호출 예시: closeEventSheet()
 */
function closeEventSheet() {
  if (!state.isEventSheetOpen) {
    return;
  }
  state.isEventSheetOpen = false;
  const sheet = select("#event-sheet");
  sheet.hidden = true;
  sheet.replaceChildren();
  if (state.eventSheetReturnFocus?.isConnected) {
    state.eventSheetReturnFocus.focus({ preventScroll: true });
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 지도에 "검색 결과"를 보여줄지 "내 일정"만 보여줄지 전환한다. 마커가 많을 때
 *       흐리게 처리하는 대신, 아예 화면을 바꿔서 필요한 것만 보게 한다. 내 일정으로
 *       넘어가기 전의 지도 위치를 저장해 뒀다가 돌아갈 때 그대로 복원한다.
 * 호출 예시: toggleMapViewMode()
 */
function toggleMapViewMode() {
  if (!state.naverMapInstance || !hasNaverMaps()) {
    return;
  }

  if (state.mapViewMode === "search") {
    // 변수 의미: "내 일정"으로 넘어가기 전, 마지막으로 보고 있던 검색 화면의 지도 위치입니다.
    const center = state.naverMapInstance.getCenter();
    state.mapViewModeSavedView = {
      lat: center.lat(),
      lng: center.lng(),
      zoom: state.naverMapInstance.getZoom(),
    };
    state.mapViewMode = "itinerary";

    if (getPlannedQuests().length > 0) {
      // 변수 의미: 담은 장소를 전부 화면 안에 담는 범위입니다.
      const bounds = new window.naver.maps.LatLngBounds();
      getPlannedQuests().forEach((item) => {
        bounds.extend(new window.naver.maps.LatLng(item.placeLatitude, item.placeLongitude));
      });
      // 위쪽 약 100px과 아래쪽 약 140px에는 지도 위에 겹쳐 놓는 요소가 있어 그만큼 비운다.
      state.naverMapInstance.fitBounds(bounds, { top: 110, right: 40, bottom: 150, left: 40 });
    }
  } else {
    state.mapViewMode = "search";
    if (state.mapViewModeSavedView) {
      // 변수 의미: 되돌아갈 마지막 검색 화면의 지도 위치입니다.
      const savedView = state.mapViewModeSavedView;
      state.naverMapInstance.setCenter(new window.naver.maps.LatLng(savedView.lat, savedView.lng));
      state.naverMapInstance.setZoom(savedView.zoom);
      // renderNaverMapView()가 "위치가 안 바뀌었으면 센터를 안 건드리는" 로직을 쓰므로,
      // 방금 복원한 위치를 기준점으로 맞춰 둬야 다음 렌더에서 다시 리셋되지 않는다.
      state.naverMapCenteredLocation = { lat: savedView.lat, lng: savedView.lng };
    }
    state.mapViewModeSavedView = null;
  }

  renderMapView();
  renderPlannedQuestList();
}

/**
 * 입력: 숫자 값, 최솟값, 최댓값, 반전 여부.
 * 출력: 지도 위 백분율 좌표.
 * 역할: 대전 주변 좌표를 작은 간단 지도 안에 안정적으로 배치한다.
 * 호출 예시: const left = toMapPercent(place.lng, minLng, maxLng)
 */
function toMapPercent(value, minValue, maxValue, isReversed = false) {
  // 좌표 범위입니다.
  const range = Math.max(maxValue - minValue, 0.0001);
  // 8~92% 사이에 배치할 정규화 값입니다.
  const normalized = 8 + ((toNumber(value) - minValue) / range) * 84;
  // 지도 경계 안으로 보정한 값입니다.
  const clamped = Math.min(Math.max(normalized, 8), 92);

  return isReversed ? 100 - clamped : clamped;
}

/**
 * 입력: 지도에서 누른 장소의 ID.
 * 출력: 없음.
 * 역할: 핀을 누르면 상세를 바로 덮지 않고, 아래 카드로 어디인지 먼저 보여 준다.
 * 호출 예시: selectMapPlace("mock-science-001")
 */
function selectMapPlace(instanceId) {
  tashuStations.hidePanel();
  state.selectedMapInstanceId = instanceId;
  renderMapView();

  const list = select("#home-recommendation-list");
  const card = findMapCard(instanceId);
  if (card) {
    list.scrollTo({ left: card.offsetLeft - (list.clientWidth - card.offsetWidth) / 2, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }
}

/**
 * 입력: 지도에서 짚을 장소의 ID.
 * 출력: 없음.
 * 역할: 카드를 넘기면 카드 테두리와 핀을 함께 바꾸고, 핀이 화면 밖이면 지도를 옮긴다.
 * 호출 예시: focusMapPlace(quest.instanceId)
 */
function focusMapPlace(instanceId) {
  if (state.selectedMapInstanceId === instanceId) {
    return;
  }
  state.selectedMapInstanceId = instanceId;
  document.querySelectorAll("[data-map-card]").forEach((card) => {
    card.classList.toggle("is-selected", card.dataset.mapCard === instanceId);
  });

  if (!state.naverMapInstance || !hasNaverMaps()) {
    renderMockMapView(select("#quest-map"), getHomePlaces());
    return;
  }
  syncNaverPlaceMarkers(state.recommendations);
  const place = [...getHomePlaces(), ...state.recommendations, ...state.mapPlaces, ...state.nearbyShops].find((item) => item.instanceId === instanceId);
  if (place) {
    // 지도 위아래에는 버튼과 카드가 겹쳐 있어, 가운데 부분에 들어와 있을 때만 그대로 둡니다.
    const bounds = readNaverMapBounds();
    const height = bounds.north - bounds.south;
    const isInView = place.placeLongitude > bounds.west && place.placeLongitude < bounds.east
      && place.placeLatitude > bounds.south + height * 0.3 && place.placeLatitude < bounds.north - height * 0.2;
    if (!isInView) {
      state.naverMapInstance.panTo(new window.naver.maps.LatLng(place.placeLatitude, place.placeLongitude));
    }
  }
}

/**
 * 입력: 추천 항목, 지도에서 고른 장소 또는 검색한 장소.
 * 출력: 상세를 여는 Promise.
 * 역할: 추천 목록에 없던 곳도 퀘스트를 받아 와 바로 시작할 수 있게 한다. 받지 못하면 장소 소개를 연다.
 * 호출 예시: await openMapPlace(place)
 */
async function openMapPlace(place) {
  // 누리집 행사는 장소 상세가 없어 행사 목록에서 짚어 줍니다.
  if (place.instanceId.startsWith("event:")) {
    openEventSheet(place.instanceId.slice("event:".length));
    return;
  }
  // 검색으로 찾은 가게와 직접 더한 지점에는 퀘스트가 없어 바로 소개를 엽니다.
  if (!place.placeContentId || place.placeContentId.startsWith("branch-") || isAddedShop(place)) {
    openPlaceDetailSheet(place);
    return;
  }
  const requestId = ++state.requestVersions.mapQuest;
  const sessionVersion = state.sessionVersion;
  const findQuest = () => state.recommendations.find((item) =>
    item.instanceId === place.instanceId || (place.placeContentId && item.placeContentId === place.placeContentId));

  if (!findQuest()) {
    updateSystemStatus(true, "퀘스트를 불러오는 중이에요.");
    try {
      const location = getRecommendationLocation();
      const query = new URLSearchParams({
        lat: String(location.lat), lng: String(location.lng), category: "all", placeId: place.placeContentId,
        mode: getApiRecommendationMode(), lang: getLanguageMeta(state.uiLanguage).api, reach: "city",
      });
      const quests = unwrapList(await fetchJson(`/api/recommendations?${query}`)).map(normalizeRecommendation);
      if (!isCurrentRequest("mapQuest", requestId, sessionVersion)) {
        return;
      }
      // 기다리는 사이 추천이 새로 왔을 수 있으므로 한 번 더 확인하고 담습니다.
      if (!findQuest()) {
        state.recommendations.push(...quests.filter((quest) => quest.placeContentId === place.placeContentId));
        renderRecommendations();
      }
    } catch {
      if (!isCurrentRequest("mapQuest", requestId, sessionVersion)) {
        return;
      }
    }
    updateSystemStatus(true);
  }

  const quest = findQuest();
  if (quest) {
    openQuestSheet(quest.instanceId);
  } else {
    openPlaceDetailSheet(place);
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 넘기던 카드가 멈추면 가운데 카드를 지도에서 짚는다.
 * 호출 예시: bindMapCards()
 */
function bindMapCards() {
  const list = select("#home-recommendation-list");
  let settleTimer = 0;
  list?.addEventListener("scroll", () => {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      const middle = list.scrollLeft + list.clientWidth / 2;
      const card = [...list.querySelectorAll("[data-map-card]")]
        .find((item) => item.offsetLeft <= middle && item.offsetLeft + item.offsetWidth >= middle);
      if (card) {
        focusMapPlace(card.dataset.mapCard);
      }
    }, 140);
  }, { passive: true });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 홈의 지도와 그 위의 추천 카드를 그린다.
 * 호출 예시: renderMapView()
 */
function renderMapView() {
  const canvas = select("#quest-map");
  if (!canvas) {
    return;
  }

  // 지도에 표시할 추천 항목입니다.
  const places = state.recommendations;
  if (![...getHomePlaces(), ...places, ...state.mapPlaces, ...state.nearbyShops].some((item) => item.instanceId === state.selectedMapInstanceId)) {
    state.selectedMapInstanceId = places[0]?.instanceId || "";
  }
  renderHomeRecommendations();
  renderHomePlanButton();

  if (state.naverMapConfig.dynamicMapConfigured && state.naverMapConfig.keyId && state.naverMapLoadState !== "failed") {
    renderNaverMapView(canvas, places).catch(() => {
      if (places !== state.recommendations) {
        return;
      }
      state.naverMapLoadState = "failed";
      state.naverMapConfigured = false;
      renderMockMapView(canvas, places);
      renderRecommendationMeta();
    });
    return;
  }

  renderMockMapView(canvas, getHomePlaces().filter((place) => Number.isFinite(place.placeLatitude)));
}

/**
 * 입력: 뺄 퀘스트의 instanceId.
 * 출력: 없음.
 * 역할: 계획 목록에서 항목 하나를 뺀다.
 * 호출 예시: removeFromPlannedQuestList("uqi_x")
 */
function removeFromPlannedQuestList(instanceId) {
  saveDayPlans(removePlanItem(state.dayPlans, getQuestReferenceDate(), instanceId));
  // 변수 의미: "내 일정" 보기 중에 마지막 항목까지 뺐으면, 더 보여줄 마커가 없으니
  // 자동으로 검색 결과 화면으로 되돌린다.
  if (getPlannedQuests().length === 0 && state.mapViewMode === "itinerary") {
    toggleMapViewMode();
  }
}

/**
 * 입력: 새 날짜별 계획.
 * 출력: 없음.
 * 역할: 계획을 저장하고 같은 목록을 쓰는 지도, 계획 모드 일정, "오늘" 탭을 함께 갱신한다.
 * 호출 예시: saveDayPlans(removePlanItem(state.dayPlans, dateKey, id))
 */
function saveDayPlans(nextPlans) {
  state.dayPlans = nextPlans;
  writeStorageValue(DAY_PLAN_KEY, JSON.stringify(nextPlans));
  renderMapView();
  renderPlannedQuestList();
  renderToday();
  document.querySelectorAll(".plan-button").forEach(updatePlanButton);
}

/**
 * 입력: 없음.
 * 출력: 기준 날짜의 계획 중 지도에 표시할 수 있는 항목.
 * 역할: 직접 적은 일정처럼 좌표가 없는 항목을 지도와 계획 모드 목록에서 뺀다.
 * 호출 예시: const items = getPlannedQuests()
 */
function getPlannedQuests() {
  return getDayPlan(state.dayPlans, getQuestReferenceDate()).items.filter((item) => Number.isFinite(item.placeLatitude));
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 계획 모드에서 담은 퀘스트 목록을 지도 아래에 그린다. 계획 모드가 아니면 숨긴다.
 * 호출 예시: renderPlannedQuestList()
 */
function renderPlannedQuestList() {
  const section = select("#planned-quest-section");
  const container = select("#planned-quest-list");
  if (!section || !container) {
    return;
  }

  section.hidden = state.explorationMode !== "planned";
  container.replaceChildren();

  if (state.explorationMode !== "planned") {
    return;
  }

  if (getPlannedQuests().length === 0) {
    container.append(
      createElement("p", "empty-message", localize("지도에서 장소를 골라 일정에 담아보세요.", "Pick places on the map to add them to your itinerary.")),
    );
    return;
  }

  // 변수 의미: 지도에서 "내 일정"만 보기/"검색 결과"로 돌아가기를 전환하는 버튼입니다.
  // 마커가 많을 때 흐리게 처리하는 대신, 화면 자체를 전환해서 필요한 것만 보게 한다.
  const isItineraryView = state.mapViewMode === "itinerary";
  const viewToggleButton = createElement(
    "button",
    "px-button px-button--ghost planned-quest-view-toggle",
    isItineraryView
      ? localize("검색 결과로 돌아가기", "Back to search results")
      : localize("내 일정 지도에서 보기", "View my itinerary on map"),
  );
  viewToggleButton.type = "button";
  viewToggleButton.addEventListener("click", toggleMapViewMode);
  container.append(viewToggleButton);

  getPlannedQuests().forEach((item, index) => {
    // 변수 의미: 담을 당시 스냅샷이 언어 전환 도중의 비동기 번역 경합으로 옛 언어로
    // 고정될 수 있어(예: 담자마자 영문으로 전환), 지금도 추천 목록에 같은 항목이 있으면
    // 항상 그 최신 번역 텍스트를 우선한다. 지도에 안 뜨는 오래된 항목만 스냅샷을 쓴다.
    const liveItem = state.recommendations.find((candidate) => candidate.instanceId === item.instanceId);
    const displayPlaceName = liveItem ? liveItem.placeName : item.placeName;
    const displayQuestTitle = liveItem ? liveItem.questTitle : item.questTitle;

    const row = createElement("div", "planned-quest-row");
    row.dataset.instanceId = item.instanceId;

    // 변수 의미: 드래그로 순서를 바꾸는 손잡이입니다(계획 모드 3단계).
    const handle = createElement("button", "planned-quest-row__handle");
    handle.type = "button";
    handle.setAttribute("aria-label", localize("순서 바꾸기", "Reorder"));
    const handleIcon = createElement("span", "px-icon", "drag_indicator");
    handleIcon.setAttribute("aria-hidden", "true");
    handle.append(handleIcon);
    attachPlannedQuestDragHandle(handle, row, container, (orderedIds) => {
      // 좌표가 없는 항목은 이 목록에 보이지 않으므로 원래 순서대로 뒤에 둡니다.
      const hiddenIds = getDayPlan(state.dayPlans, getQuestReferenceDate()).items
        .map((item) => item.instanceId)
        .filter((id) => !orderedIds.includes(id));
      saveDayPlans(reorderPlanItems(state.dayPlans, getQuestReferenceDate(), [...orderedIds, ...hiddenIds]));
    });

    const text = createElement("div", "planned-quest-row__text");
    text.append(createElement("strong", "", displayQuestTitle), createElement("p", "", displayPlaceName));
    row.append(
      handle,
      createElement("span", "planned-quest-row__index", String(index + 1)),
      text,
      createElement("span", "category-tag", `${item.rewardXp} XP`),
    );
    const removeButton = createElement("button", "px-button px-button--ghost", localize("빼기", "Remove"));
    removeButton.type = "button";
    removeButton.addEventListener("click", () => removeFromPlannedQuestList(item.instanceId));
    row.append(removeButton);
    container.append(row);
  });
}

/**
 * 입력: 손잡이 요소, 그 손잡이가 속한 행, 행들을 담은 목록 컨테이너, 놓았을 때 새 id 순서를 받을 콜백.
 * 출력: 없음.
 * 역할: 손잡이를 눌러 끌면 행을 위아래로 옮기고, 놓으면 순서를 확정해 계획 목록과
 *       지도 경로(점선)에 반영한다(계획 모드 3단계). 포인터 이벤트 기반이라 마우스와
 *       터치 둘 다 같은 방식으로 동작한다.
 * 호출 예시: attachPlannedQuestDragHandle(handle, row, container)
 */
function attachPlannedQuestDragHandle(handle, row, container, onReorder) {
  handle.addEventListener("pointerdown", (pointerDownEvent) => {
    // 마우스 왼쪽 버튼이 아니거나 이미 다른 드래그가 진행 중이면 무시합니다.
    if (pointerDownEvent.button !== undefined && pointerDownEvent.button !== 0) {
      return;
    }
    pointerDownEvent.preventDefault();
    handle.setPointerCapture(pointerDownEvent.pointerId);
    row.classList.add("is-dragging");

    // 변수 의미: 드래그 시작 시점의 포인터 Y와 행의 화면상 위치입니다.
    let startY = pointerDownEvent.clientY;
    let rowTop = row.getBoundingClientRect().top;

    const onPointerMove = (moveEvent) => {
      // 변수 의미: 드래그 시작 이후 포인터가 움직인 거리입니다.
      const deltaY = moveEvent.clientY - startY;
      row.style.transform = `translateY(${deltaY}px)`;

      // 변수 의미: 드래그 중인 행의 현재 화면상 중심 Y입니다.
      const draggedCenterY = rowTop + row.offsetHeight / 2 + deltaY;
      // 변수 의미: 드래그 중인 행을 제외한 나머지 행들입니다(DOM 순서대로).
      const siblings = Array.from(container.children).filter((el) => el !== row);

      for (const sibling of siblings) {
        const siblingRect = sibling.getBoundingClientRect();
        const siblingCenterY = siblingRect.top + siblingRect.height / 2;
        const draggedIsAfterSibling = row.compareDocumentPosition(sibling) === Node.DOCUMENT_POSITION_PRECEDING;

        if (!draggedIsAfterSibling && draggedCenterY > siblingCenterY) {
          // 드래그 중인 행이 뒤에 있는 sibling의 중심을 넘어섰으면, sibling 뒤로 옮긴다.
          container.insertBefore(row, sibling.nextSibling);
        } else if (draggedIsAfterSibling && draggedCenterY < siblingCenterY) {
          // 드래그 중인 행이 앞에 있는 sibling의 중심보다 위로 올라갔으면, sibling 앞으로 옮긴다.
          container.insertBefore(row, sibling);
        } else {
          continue;
        }
        // 변수 의미: DOM 위치를 옮긴 뒤 기준점을 다시 잡아, transform이 그 자리에서부터
        // 이어지게 한다(자리 이동 때 시각적으로 튀지 않게 하기 위함).
        row.style.transform = "translateY(0px)";
        startY = moveEvent.clientY;
        rowTop = row.getBoundingClientRect().top;
        break;
      }
    };

    const onPointerUp = () => {
      handle.releasePointerCapture(pointerDownEvent.pointerId);
      handle.removeEventListener("pointermove", onPointerMove);
      handle.removeEventListener("pointerup", onPointerUp);
      handle.removeEventListener("pointercancel", onPointerUp);
      row.classList.remove("is-dragging");
      row.style.transform = "";

      // 변수 의미: 드래그로 재배치된 최종 DOM 순서입니다. instanceId 순서로 넘긴다.
      const orderedIds = Array.from(container.children)
        .map((el) => el.dataset.instanceId)
        .filter(Boolean);
      onReorder(orderedIds);
    };

    handle.addEventListener("pointermove", onPointerMove);
    handle.addEventListener("pointerup", onPointerUp);
    handle.addEventListener("pointercancel", onPointerUp);
  });
}

/**
 * 입력: 수첩 기록.
 * 출력: 화면 입력 상태 객체.
 * 역할: 서버 기록을 일기·리뷰 편집 폼의 초기 상태로 변환한다.
 * 호출 예시: const draft = createNoteDraft(note)
 */
function createNoteDraft(note) {
  // 편집 폼의 기준이 되는 서버 기록입니다.
  const entry = note.entry || {};

  return {
    type: entry.type === "review" ? "review" : "diary",
    title: String(entry.title || ""),
    body: String(entry.body || ""),
    rating: entry.type === "review" ? toNumber(entry.rating, 0) || "" : "",
    dirty: false,
    pending: false,
    isOpen: false,
    message: "",
    tone: "",
  };
}

/**
 * 입력: 수첩 기록.
 * 출력: 해당 기록의 현재 편집 상태.
 * 역할: 전체 화면 재렌더링 뒤에도 작성 중인 값을 잃지 않게 편집 상태를 보존한다.
 * 호출 예시: const draft = getNoteDraft(note)
 */
function getNoteDraft(note) {
  if (!state.noteDrafts[note.id]) {
    state.noteDrafts[note.id] = createNoteDraft(note);
  }

  return state.noteDrafts[note.id];
}

/**
 * 입력: 사진이 연결된 수첩 기록과 즉시 렌더링 여부.
 * 출력: 다운로드 URL 발급 완료 Promise.
 * 역할: 현재 사용자 사진의 짧은 presigned GET URL을 발급받아 카드 상태에 저장한다.
 * 호출 예시: await requestNotePhoto(note, true)
 */
async function requestNotePhoto(note, shouldRender = false) {
  if (!note.photoRef) {
    delete state.notePhotos[note.id];
    return;
  }

  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;
  // 동시에 진행된 요청 중 최신 응답만 반영하기 위한 요청 식별자입니다.
  const requestId = createClientId("note-photo");
  state.notePhotos[note.id] = {
    status: "loading",
    url: "",
    objectKey: note.photoRef,
    requestId,
    error: "",
  };

  if (shouldRender) {
    renderNotes();
  }

  try {
    // Object Storage 다운로드 URL 발급 응답입니다.
    const payload = await fetchJson("/api/object-storage/download-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ objectKey: note.photoRef }),
    });
    // 응답을 반영할 현재 사진 요청 상태입니다.
    const currentPhoto = state.notePhotos[note.id];

    if (
      currentPhoto?.requestId !== requestId ||
      sessionVersion !== state.sessionVersion ||
      accessToken !== state.accessToken
    ) {
      return;
    }
    if (!payload.url) {
      throw new Error("missing download url");
    }

    state.notePhotos[note.id] = {
      status: "ready",
      url: String(payload.url),
      objectKey: String(payload.objectKey || note.photoRef),
      expiresInSeconds: toNumber(payload.expiresInSeconds, 0),
      requestId,
      error: "",
    };
  } catch (error) {
    // 실패 응답을 반영할 현재 사진 요청 상태입니다.
    const currentPhoto = state.notePhotos[note.id];
    if (
      isUnauthorizedError(error) ||
      currentPhoto?.requestId !== requestId ||
      sessionVersion !== state.sessionVersion ||
      accessToken !== state.accessToken
    ) {
      return;
    }

    state.notePhotos[note.id] = {
      status: "failed",
      url: "",
      objectKey: note.photoRef,
      requestId,
      error: "사진을 불러오지 못했습니다.",
    };
  } finally {
    if (shouldRender && accessToken && accessToken === state.accessToken && sessionVersion === state.sessionVersion) {
      renderNotes();
    }
  }
}

/**
 * 입력: 이미지 표시가 실패한 수첩 기록.
 * 출력: 없음.
 * 역할: 만료되거나 읽을 수 없는 사진 URL을 재발급 가능한 실패 상태로 바꾼다.
 * 호출 예시: markNotePhotoFailed(note)
 */
function markNotePhotoFailed(note) {
  // 브라우저가 표시하지 못한 현재 사진 상태입니다.
  const currentPhoto = state.notePhotos[note.id];
  if (!currentPhoto || currentPhoto.status !== "ready") {
    return;
  }

  state.notePhotos[note.id] = {
    ...currentPhoto,
    status: "failed",
    error: "사진 주소가 만료되었거나 이미지를 표시할 수 없습니다.",
  };
  renderNotes();
}

/**
 * 입력: 수첩 기록.
 * 출력: 사진 표시 HTMLElement.
 * 역할: 사진 로딩, 원본 열기, 실패 재시도 상태를 접근 가능한 한 영역으로 만든다.
 * 호출 예시: const photo = createNotePhoto(note)
 */
function createNotePhoto(note) {
  // 수첩 기록의 사진 조회 상태입니다.
  const photoState = state.notePhotos[note.id] || { status: "loading" };
  // 사진과 상태 문구를 감싸는 영역입니다.
  const panel = createElement("section", "note-photo-panel");
  panel.setAttribute("aria-label", "퀘스트 인증 사진");

  if (photoState.status === "ready" && photoState.url) {
    // 인증 사진과 설명을 묶는 요소입니다.
    const figure = createElement("figure", "note-photo-figure");
    // Object Storage에서 불러온 인증 사진입니다.
    const image = document.createElement("img");
    image.className = "note-photo-image";
    image.src = photoState.url;
    image.alt = message("{place} 인증 사진", { place: note.placeName });
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => markNotePhotoFailed(note), { once: true });

    // 사진의 용도를 알려주는 설명입니다.
    const caption = createElement("figcaption", "note-photo-caption", "퀘스트 완료 시 첨부한 인증 사진");
    figure.append(image, caption);

    // 별도 탭에서 원본 사진을 확인하는 링크입니다.
    const originalLink = createElement("a", "card-action card-action--secondary note-photo-link", "원본 사진 열기");
    originalLink.href = photoState.url;
    originalLink.target = "_blank";
    originalLink.rel = "noopener noreferrer";
    originalLink.referrerPolicy = "no-referrer";
    originalLink.setAttribute("aria-label", message("{place} 인증 사진 크게 보기", { place: note.placeName }));
    panel.append(figure, originalLink);
    return panel;
  }

  if (photoState.status === "failed") {
    // 사진 조회 실패 안내 문구입니다.
    const errorMessage = createElement("p", "note-photo-status note-photo-status--error", photoState.error || "사진을 불러오지 못했습니다.");
    // 새 presigned URL을 요청하는 재시도 버튼입니다.
    const retryButton = createElement("button", "card-action card-action--secondary", "사진 다시 불러오기");
    retryButton.type = "button";
    retryButton.addEventListener("click", () => requestNotePhoto(note, true));
    panel.append(errorMessage, retryButton);
    if (photoState.url) {
      // 브라우저 미지원 이미지도 별도 탭에서 확인할 수 있는 원본 링크입니다.
      const originalLink = createElement("a", "card-action card-action--secondary note-photo-link", "원본 사진 열기");
      originalLink.href = photoState.url;
      originalLink.target = "_blank";
      originalLink.rel = "noopener noreferrer";
      originalLink.referrerPolicy = "no-referrer";
      originalLink.setAttribute("aria-label", message("{place} 인증 사진 크게 보기", { place: note.placeName }));
      panel.append(originalLink);
    }
    return panel;
  }

  panel.setAttribute("aria-busy", "true");
  panel.append(createElement("p", "note-photo-status", "인증 사진을 불러오는 중입니다…"));
  return panel;
}

/**
 * 입력: 수첩 기록.
 * 출력: 사용자 일기·리뷰 표시 HTMLElement.
 * 역할: 시스템 완료 요약과 사용자가 작성한 기록을 구분해 읽기 화면에 표시한다.
 * 호출 예시: const entry = createNoteEntryDisplay(note)
 */
function createNoteEntryDisplay(note) {
  // 화면에 표시할 사용자 작성 기록입니다.
  const entry = note.entry || {};
  // 작성된 제목 또는 본문이 있는지 여부입니다.
  const hasEntry = Boolean(String(entry.title || "").trim() || String(entry.body || "").trim());

  if (!hasEntry) {
    return createElement("p", "note-entry-empty", "아직 작성한 일기나 리뷰가 없습니다.");
  }

  // 사용자 기록 전체 영역입니다.
  const section = createElement("section", "note-entry-display");
  section.setAttribute("aria-label", entry.type === "review" ? "나의 리뷰" : "나의 일기");
  // 기록 유형과 리뷰 별점을 표시하는 머리글입니다.
  const header = createElement("div", "note-entry-header");
  header.append(createElement("span", "type-chip", entry.type === "review" ? "리뷰" : "일기"));

  if (entry.type === "review" && entry.rating) {
    // 숫자 평점을 별 문자로 표현한 읽기 전용 요소입니다.
    const rating = createElement("span", "note-entry-rating", `${"★".repeat(entry.rating)}${"☆".repeat(5 - entry.rating)}`);
    rating.setAttribute("aria-label", message("별점 5점 만점에 {rating}점", { rating: entry.rating }));
    header.append(rating);
  }

  section.append(header);
  if (entry.title) {
    section.append(createElement("h4", "note-entry-title", entry.title));
  }
  section.append(createElement("p", "note-entry-body", entry.body));
  if (entry.updatedAt) {
    section.append(createElement("p", "note-entry-updated", message("마지막 수정 {date}", { date: formatDate(entry.updatedAt) })));
  }
  return section;
}

/**
 * 입력: 저장할 수첩 기록 ID.
 * 출력: 기록 저장 완료 Promise.
 * 역할: 편집 상태를 검증해 현재 사용자의 수첩 기록을 PATCH로 갱신한다.
 * 호출 예시: await saveNoteEntry("note_x")
 */
async function saveNoteEntry(noteId) {
  // 계정 전환 후에는 저장 결과를 화면에 반영하지 않습니다.
  const isCurrentSession = captureSession();
  // 저장 대상 수첩 기록입니다.
  const note = state.notes.find((item) => item.id === noteId);
  // 저장 대상의 현재 편집 상태입니다.
  const draft = note ? getNoteDraft(note) : null;
  if (!note || !draft || draft.pending) {
    return;
  }

  // 앞뒤 공백을 제거한 기록 제목입니다.
  const title = String(draft.title || "").trim();
  // 앞뒤 공백을 제거한 기록 본문입니다.
  const body = String(draft.body || "").trim();
  // 서버에 저장할 기록 유형입니다.
  const entryType = draft.type === "review" ? "review" : "diary";
  // 리뷰에만 저장할 숫자 평점입니다.
  const rating = entryType === "review" ? Number(draft.rating) : null;

  draft.isOpen = true;
  draft.tone = "error";
  if (title.length > NOTE_ENTRY_TITLE_MAX_LENGTH) {
    draft.message = message("제목은 {count}자까지 쓸 수 있어요.", { count: NOTE_ENTRY_TITLE_MAX_LENGTH });
    renderNotes();
    return;
  }
  if (!body) {
    draft.message = "일기 또는 리뷰 본문을 작성하세요.";
    renderNotes();
    return;
  }
  if (body.length > NOTE_ENTRY_BODY_MAX_LENGTH) {
    draft.message = message("본문은 {count}자까지 쓸 수 있어요.", { count: NOTE_ENTRY_BODY_MAX_LENGTH });
    renderNotes();
    return;
  }
  if (entryType === "review" && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
    draft.message = "리뷰 별점을 1점부터 5점 사이에서 선택하세요.";
    renderNotes();
    return;
  }
  if (!ensureSessionReady()) {
    return;
  }

  draft.pending = true;
  draft.message = "기록을 저장하는 중입니다…";
  draft.tone = "pending";
  renderNotes();

  try {
    // 수첩 기록 갱신 API 응답입니다.
    const payload = await fetchJson(`/api/notes/${encodeURIComponent(noteId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryType, title, body, rating }),
    });
    if (!isCurrentSession()) {
      return;
    }
    // 서버가 반환한 최신 수첩 기록입니다.
    const updatedRawNote = payload.note || payload.data;
    if (!updatedRawNote || typeof updatedRawNote !== "object") {
      throw new Error("missing updated note");
    }
    // 화면 구조로 정규화한 최신 수첩 기록입니다.
    const updatedNote = normalizeNote(updatedRawNote);
    state.requestVersions.notes += 1;
    state.notes = state.notes.map((item) => (item.id === noteId ? updatedNote : item));
    state.noteDrafts[noteId] = {
      ...createNoteDraft(updatedNote),
      isOpen: true,
      message: "일기·리뷰 기록을 저장했습니다.",
      tone: "success",
    };
  } catch (error) {
    if (!isCurrentSession() || isUnauthorizedError(error)) {
      return;
    }

    draft.pending = false;
    draft.message = Number(error?.status) === 404
      ? "이 수첩 기록을 찾을 수 없습니다. 목록을 새로고침하세요."
      : "기록을 저장하지 못했습니다. 잠시 뒤 다시 시도하세요.";
    draft.tone = "error";
  } finally {
    if (isCurrentSession()) {
      renderNotes();
    }
  }
}

/**
 * 입력: 수첩 기록과 목록 순번.
 * 출력: 일기·리뷰 편집 details HTMLElement.
 * 역할: 기록 종류, 제목, 본문, 리뷰 별점을 모바일 입력 폼으로 제공한다.
 * 호출 예시: const editor = createNoteEditor(note, 0)
 */
function createNoteEditor(note, noteIndex) {
  // 재렌더링 사이에 보존되는 현재 편집 상태입니다.
  const draft = getNoteDraft(note);
  // 입력 요소 ID 중복을 피하기 위한 접두사입니다.
  const fieldPrefix = `note-entry-${noteIndex}`;
  // 접고 펼칠 수 있는 편집 영역입니다.
  const details = createElement("details", "note-editor");
  details.open = Boolean(draft.isOpen);
  details.append(createElement("summary", "note-editor-summary", "일기·리뷰 작성 또는 수정"));

  // 기록 입력을 묶는 폼입니다.
  const form = createElement("form", "note-entry-form");
  form.setAttribute("aria-busy", draft.pending ? "true" : "false");

  // 기록 종류 선택 필드입니다.
  const typeField = createElement("label", "note-field");
  const typeLabel = createElement("span", "note-field-label", "기록 종류");
  const typeSelect = document.createElement("select");
  typeSelect.id = `${fieldPrefix}-type`;
  typeSelect.name = "entryType";
  [
    ["diary", "일기"],
    ["review", "리뷰"],
  ].forEach(([value, label]) => {
    // 기록 종류 선택지입니다.
    const option = createElement("option", "", label);
    option.value = value;
    option.selected = draft.type === value;
    typeSelect.append(option);
  });
  typeSelect.disabled = draft.pending;
  typeField.append(typeLabel, typeSelect);

  // 제목 입력 필드입니다.
  const titleField = createElement("label", "note-field");
  const titleLabel = createElement("span", "note-field-label", "제목 (선택)");
  const titleInput = document.createElement("input");
  titleInput.id = `${fieldPrefix}-title`;
  titleInput.name = "title";
  titleInput.type = "text";
  titleInput.maxLength = NOTE_ENTRY_TITLE_MAX_LENGTH;
  titleInput.value = draft.title;
  titleInput.placeholder = "탐험에서 기억하고 싶은 제목";
  titleInput.disabled = draft.pending;
  // 제목 글자 수 표시입니다.
  const titleCount = createElement("span", "note-character-count", `${draft.title.length}/${NOTE_ENTRY_TITLE_MAX_LENGTH}`);
  titleCount.id = `${fieldPrefix}-title-count`;
  titleInput.setAttribute("aria-describedby", titleCount.id);
  titleField.append(titleLabel, titleInput, titleCount);

  // 본문 입력 필드입니다.
  const bodyField = createElement("label", "note-field");
  const bodyLabel = createElement("span", "note-field-label", "본문 (필수)");
  const bodyInput = document.createElement("textarea");
  bodyInput.id = `${fieldPrefix}-body`;
  bodyInput.name = "body";
  bodyInput.rows = 6;
  bodyInput.required = true;
  bodyInput.maxLength = NOTE_ENTRY_BODY_MAX_LENGTH;
  bodyInput.value = draft.body;
  bodyInput.placeholder = "오늘의 탐험, 느낀 점, 다시 찾고 싶은 이유를 남겨보세요.";
  bodyInput.disabled = draft.pending;
  // 본문 글자 수 표시입니다.
  const bodyCount = createElement("span", "note-character-count", `${draft.body.length}/${NOTE_ENTRY_BODY_MAX_LENGTH}`);
  bodyCount.id = `${fieldPrefix}-body-count`;
  bodyInput.setAttribute("aria-describedby", bodyCount.id);
  bodyField.append(bodyLabel, bodyInput, bodyCount);

  // 리뷰일 때만 표시하는 별점 필드입니다.
  const ratingField = createElement("label", "note-field note-rating-field");
  const ratingLabel = createElement("span", "note-field-label", "별점 (필수)");
  const ratingSelect = document.createElement("select");
  ratingSelect.id = `${fieldPrefix}-rating`;
  ratingSelect.name = "rating";
  // 아직 별점을 선택하지 않은 상태를 위한 안내 선택지입니다.
  const emptyRatingOption = createElement("option", "", "별점을 선택하세요");
  emptyRatingOption.value = "";
  ratingSelect.append(emptyRatingOption);
  [1, 2, 3, 4, 5].forEach((value) => {
    // 1점부터 5점까지의 별점 선택지입니다.
    const option = createElement("option", "", `${value}점 ${"★".repeat(value)}`);
    option.value = String(value);
    option.selected = Number(draft.rating) === value;
    ratingSelect.append(option);
  });
  ratingField.append(ratingLabel, ratingSelect);

  // 저장 처리 결과를 스크린리더에도 알리는 상태 문구입니다.
  const status = createElement("p", `note-editor-status${draft.tone ? ` note-editor-status--${draft.tone}` : ""}`, draft.message);
  status.setAttribute("role", "status");
  // 수첩 기록 저장 버튼입니다.
  const saveButton = createElement("button", "card-action card-action--primary note-save-button", draft.pending ? "저장 중…" : "기록 저장");
  saveButton.type = "submit";
  saveButton.disabled = draft.pending;
  saveButton.setAttribute("aria-busy", draft.pending ? "true" : "false");

  /**
   * 입력: 없음.
   * 출력: 없음.
   * 역할: 기록 종류에 맞춰 별점 입력의 노출과 필수 상태를 갱신한다.
   * 호출 예시: updateRatingField()
   */
  function updateRatingField() {
    // 현재 선택된 기록이 리뷰인지 여부입니다.
    const isReview = typeSelect.value === "review";
    ratingField.hidden = !isReview;
    ratingSelect.disabled = !isReview || draft.pending;
    ratingSelect.required = isReview;
  }

  updateRatingField();
  typeSelect.addEventListener("change", () => {
    draft.type = typeSelect.value === "review" ? "review" : "diary";
    draft.dirty = true;
    draft.message = "";
    draft.tone = "";
    updateRatingField();
  });
  titleInput.addEventListener("input", () => {
    draft.title = titleInput.value;
    draft.dirty = true;
    draft.message = "";
    draft.tone = "";
    titleCount.textContent = `${titleInput.value.length}/${NOTE_ENTRY_TITLE_MAX_LENGTH}`;
  });
  bodyInput.addEventListener("input", () => {
    draft.body = bodyInput.value;
    draft.dirty = true;
    draft.message = "";
    draft.tone = "";
    bodyCount.textContent = `${bodyInput.value.length}/${NOTE_ENTRY_BODY_MAX_LENGTH}`;
  });
  ratingSelect.addEventListener("change", () => {
    draft.rating = ratingSelect.value;
    draft.dirty = true;
    draft.message = "";
    draft.tone = "";
  });
  details.addEventListener("toggle", () => {
    draft.isOpen = details.open;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveNoteEntry(note.id);
  });

  form.append(typeField, titleField, bodyField, ratingField, status, saveButton);
  details.append(form);
  return details;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 모험가의 수첩 기록을 최신순 카드로 렌더링한다.
 * 호출 예시: renderNotes()
 */
function renderNotes() {
  // 수첩 목록 컨테이너입니다.
  const list = select("#note-list");

  if (!list) {
    return;
  }

  list.replaceChildren();
  if (state.notes.length === 0) {
    // API가 정상 반환한 빈 수첩 상태입니다.
    const emptyState = createElement("section", "note-empty-state");
    emptyState.append(
      createElement("h3", "", "아직 탐험 기록이 없습니다"),
      createElement("p", "empty-message", "퀘스트를 완료하면 인증 사진과 일기·리뷰를 이곳에 차곡차곡 남길 수 있습니다."),
    );
    list.append(emptyState);
    return;
  }

  state.notes.forEach((note, noteIndex) => {
    // 수첩 기록 카드 요소입니다.
    const card = createElement("article", "note-card");
    // 수첩 아이콘 요소입니다.
    const icon = createElement("span", "note-icon", "▤");
    icon.setAttribute("aria-hidden", "true");
    // 수첩 텍스트 묶음입니다.
    const copy = createElement("div", "note-copy");
    // 날짜와 획득 경험치를 묶는 상단 행입니다.
    const topline = createElement("div", "note-topline");
    topline.append(createElement("span", "note-date", formatDate(note.createdAt)), createElement("span", "category-tag", `${note.earnedXp} XP`));

    // 완료한 퀘스트 제목입니다.
    const title = createElement("h3", "", note.title);
    // 완료 장소 이름입니다.
    const place = createElement("p", "card-place", note.placeName);
    // 시스템이 만든 퀘스트 완료 요약입니다.
    const memo = createElement("p", "card-description", note.memo);
    // 완료로 획득한 뱃지 목록입니다.
    const badges = createElement("div", "note-badges");

    note.badges.forEach((badge) => {
      badges.append(createElement("span", "", String(badge)));
    });

    copy.append(topline, title, place, memo);
    if (note.badges.length > 0) {
      copy.append(badges);
    }
    if (note.photoRef) {
      copy.append(createNotePhoto(note));
    }
    if (state.notesSource === "api") {
      copy.append(createNoteEntryDisplay(note), createNoteEditor(note, noteIndex));
    } else {
      copy.append(createElement("p", "note-entry-empty", "지금은 연결이 끊겨 일기와 리뷰를 남길 수 없어요."));
    }
    card.append(icon, copy);
    list.append(card);
  });
}

/**
 * 입력: 꿈돌이 img 요소와 화면별 클래스 이름.
 * 출력: 없음.
 * 역할: 이미지의 실제 크기를 읽어 세로형과 일반형 표시 규칙을 자동 적용한다.
 * 호출 예시: configureGgumdoriArtwork(image, "ggumdori-card-art")
 */
function configureGgumdoriArtwork(image, contextClass) {
  image.classList.add("ggumdori-art", contextClass);

  const applyAspectClass = () => {
    if (!image.naturalWidth || !image.naturalHeight) {
      return;
    }

    const isPortrait = image.naturalHeight / image.naturalWidth >= 1.25;
    image.classList.toggle("ggumdori-art--portrait", isPortrait);
    image.classList.toggle("ggumdori-art--standard", !isPortrait);
    image.classList.add("is-aspect-ready");
  };

  image.addEventListener("load", applyAspectClass, { once: true });
  if (image.complete) {
    applyAspectClass();
  }
}

/* ──────────────────────────────────────────────
   S09 꿈돌이 도감 · S10 도감 상세 (명세 §5.2, §5.3, §5.4, §10 S09·S10)
   ────────────────────────────────────────────── */

/**
 * 입력: 도감 API 원본 항목.
 * 출력: 화면에서 사용하는 도감 항목.
 * 역할: 서버 CatalogEntry 를 한 가지 모양으로 맞춘다. (명세 §16.3)
 * 호출 예시: normalizeCatalogEntry(rawEntry)
 */
function normalizeCatalogEntry(rawEntry) {
  // 도감 항목 원본입니다.
  const entry = rawEntry || {};
  // 퀘스트에 1:1:1 로 묶인 보상 쌍입니다. (명세 §5.1)
  const rewardPair = entry.rewardPair || {};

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
    category: CATALOG_CATEGORY_LABELS[entry.category || rewardPair.category]
      ? (entry.category || rewardPair.category)
      : normalizeCategory(entry.category || rewardPair.category || "all"),
    // locked | earned | unavailable. 종료된 퀘스트도 슬롯을 유지합니다. (명세 §5.2)
    state: normalizeCatalogState(entry.state),
    unlockedAt: String(entry.unlockedAt || ""),
    equipped: Boolean(entry.equipped),
    questTitle: String(entry.questTitle || ""),
    placeName: String(entry.placeName || ""),
    description: String(entry.description || ""),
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
function normalizeCatalogState(rawState) {
  // 소문자로 맞춘 상태 값입니다.
  const value = String(rawState || "").toLowerCase();

  if (value === "earned" || value === "unavailable") {
    return value;
  }

  return "locked";
}

/**
 * 입력: 도감 API 응답 본문.
 * 출력: 화면에서 사용하는 CatalogPage.
 * 역할: 전체 수를 클라이언트가 세지 않고 서버값을 그대로 쓴다. (명세 §5.2)
 * 호출 예시: normalizeCatalogPage(payload)
 */
function normalizeCatalogPage(payload) {
  // 응답이 data 로 감싸여 온 경우의 실제 본문입니다.
  const body = payload?.data || payload || {};
  // 정규화한 도감 항목 목록입니다.
  const entries = unwrapList(body.entries || body).map(normalizeCatalogEntry);

  return {
    earnedCount: toNumber(body.earnedCount, entries.filter((item) => item.state === "earned").length),
    totalCount: toNumber(body.totalCount, entries.length),
    entries,
    nextCursor: String(body.nextCursor || ""),
  };
}

/**
 * 입력: 없음.
 * 출력: 서버의 꿈돌이와 뱃지 상태로 만든 도감 페이지.
 * 역할: 서버 보유 variant id와 해금 상태를 정본으로 사용합니다.
 * 호출 예시: state.catalog = buildServerCatalog()
 */
function isNightviewGgumdori(item) {
  return /nightview/.test(`${item.id || item.ggumdoriId || ""} ${item.imageRef || item.ggumdoriImageRef || ""}`)
    || (item.name || item.ggumdoriName) === "야경 꿈돌이";
}

function buildServerCatalog() {
  const entries = state.ggumdori.filter((item) => !isNightviewGgumdori(item)).map((item, index) => {
    const category = normalizeCategory(item.themeCategory);
    const badge = state.badges.find(
      (candidate) => normalizeCategory(candidate.category) === category && candidate.tier === item.tier,
    );

    return normalizeCatalogEntry({
      questId: "",
      ggumdoriId: item.id,
      ggumdoriName: item.name,
      ggumdoriStillImageRef: item.imageRef,
      ggumdoriDetailImageRef: item.detailImageRef,
      badgeName: badge?.name || CATEGORY_LABELS[category] || "탐험 뱃지",
      // 얻기 전에는 같은 뱃지의 잠긴 그림을 보여 줍니다.
      badgeImageRef: item.unlocked
        ? item.badgeImageRef
        : String(item.badgeImageRef || "").replace(/_lv\d_64\.png$/, "_locked_64.png"),
      category,
      state: item.unlocked ? "earned" : "locked",
      unlockedAt: item.unlockedAt || "",
      equipped: item.id === state.selectedGgumdoriId,
      unlockDescription: item.condition,
      description: item.description,
      completedCount: item.completedCount,
      requiredCount: item.requiredCount,
      catalogOrder: index,
    });
  });

  // 처음부터 고를 수 있는 꿈씨패밀리는 모은 수에 넣지 않습니다.
  const collectible = entries.filter((item) => item.category !== "family");

  return {
    earnedCount: collectible.filter((item) => item.state === "earned").length,
    totalCount: collectible.length,
    entries,
    nextCursor: "",
  };
}

/**
 * 입력: 없음.
 * 출력: 목업 도감 페이지.
 * 역할: 서버가 없을 때 퀘스트의 rewardPair 로 도감을 만든다. 도감은 퀘스트에서 파생된다. (명세 §5.1, §5.2)
 * 호출 예시: state.catalog = buildFallbackCatalog()
 */
function buildFallbackCatalog() {
  // 도감 항목 목록입니다. 등록 순서를 안정적으로 유지합니다. (명세 §10 S09)
  const entries = [];
  // 이미 담은 꿈돌이 id 모음입니다. 같은 꿈돌이를 두 번 넣지 않습니다.
  const seen = new Set();

  // 1. 퀘스트에 묶인 보상 쌍을 먼저 등록합니다. 1:1:1 이 도감의 정본입니다.
  state.recommendations.forEach((quest) => {
    // 이 퀘스트의 보상 쌍입니다.
    const rewardPair = quest.rewardPair || {};
    if (!rewardPair.ggumdoriId || seen.has(rewardPair.ggumdoriId)) {
      return;
    }
    seen.add(rewardPair.ggumdoriId);

    // 이 퀘스트의 현재 진행 상태입니다.
    const questStatus = getQuestStatus(quest.instanceId, quest.status);
    // 완료한 퀘스트의 보상만 획득 상태입니다.
    const isEarned = questStatus === "completed" || questStatus === "done";

    entries.push(
      normalizeCatalogEntry({
        questId: quest.questId,
        instanceId: quest.instanceId,
        rewardPair,
        category: quest.category,
        state: isEarned ? "earned" : "locked",
        questTitle: quest.questTitle,
        placeName: quest.placeName,
        unlockDescription: message("{place}에서 퀘스트를 완료하면 얻어요.", { place: quest.placeName }),
        catalogOrder: entries.length,
      }),
    );
  });

  // 2. 퀘스트에 아직 연결되지 않은 기존 꿈돌이 에셋도 슬롯을 유지합니다. (명세 §5.2)
  FALLBACK_GGUMDORI.forEach((item) => {
    if (seen.has(item.id)) {
      return;
    }
    seen.add(item.id);

    entries.push(
      normalizeCatalogEntry({
        questId: `legacy-${item.id}`,
        rewardPair: {
          ggumdoriId: item.id,
          ggumdoriName: item.name,
          ggumdoriStillImageRef: item.imageRef,
          badgeName: item.name,
        },
        category: item.themeCategory,
        state: item.unlocked ? "earned" : "locked",
        questTitle: "",
        placeName: "",
        unlockDescription: item.condition,
        catalogOrder: entries.length,
      }),
    );
  });

  return {
    earnedCount: entries.filter((item) => item.state === "earned").length,
    totalCount: entries.length,
    entries,
    nextCursor: "",
  };
}

/**
 * 입력: 이어 받을 커서. 비우면 첫 페이지입니다.
 * 출력: 도감 로드 Promise.
 * 역할: 서버에 등록된 테마·레벨별 보상과 실제 누적 완료 상태로 도감을 구성한다.
 * 호출 예시: await loadCatalog()
 */
async function loadCatalog(_cursor = "") {
  state.catalog = buildServerCatalog();
  state.catalogMessage = "";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 홈 대표 꿈돌이 표시가 도감과 같은 목록을 보게 맞춘다. (명세 §5.4)
 * 호출 예시: syncGgumdoriFromCatalog()
 */
function syncGgumdoriFromCatalog() {
  if (state.catalog.entries.length === 0) {
    return;
  }

  state.ggumdori = state.catalog.entries.map((entry) => ({
    id: entry.ggumdoriId,
    name: entry.ggumdoriName,
    themeCategory: entry.category,
    unlocked: entry.state === "earned",
    condition: entry.unlockDescription,
    imageRef: entry.ggumdoriImageRef,
  }));
}

/**
 * 입력: 없음.
 * 출력: 검색·상태·카테고리 필터를 통과한 도감 항목.
 * 역할: 정렬은 서버의 등록 순서를 기본값으로 유지한다. (명세 §10 S09)
 * 호출 예시: const entries = getVisibleCatalogEntries()
 */
function getVisibleCatalogEntries() {
  // 소문자로 맞춘 검색어입니다.
  const keyword = state.catalogSearch.trim().toLowerCase();

  return state.catalog.entries.filter((entry) => {
    if (state.catalogStatusFilter === "earned" && entry.state !== "earned") {
      return false;
    }
    if (state.catalogStatusFilter === "locked" && entry.state === "earned") {
      return false;
    }
    if (state.catalogCategory !== "all" && entry.category !== state.catalogCategory) {
      return false;
    }
    if (!keyword) {
      return true;
    }

    // 꿈돌이 이름과 퀘스트 이름을 함께 검색합니다. (명세 §10 S09)
    return (
      entry.ggumdoriName.toLowerCase().includes(keyword) ||
      entry.questTitle.toLowerCase().includes(keyword) ||
      entry.placeName.toLowerCase().includes(keyword)
    );
  });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 획득 수·전체 수, 필터, 3열 그리드를 그린다. (명세 §10 S09)
 * 호출 예시: renderCollection()
 */
function renderCollection() {
  // 꿈돌이 그리드 컨테이너입니다.
  const grid = select("#ggumdori-grid");

  if (!grid) {
    return;
  }

  // 획득 수와 전체 수 표시입니다. 전체 수는 서버값을 그대로 씁니다. (명세 §5.2)
  const countElement = select("#collection-count");
  if (countElement) {
    countElement.textContent = `${state.catalog.earnedCount} / ${state.catalog.totalCount}`;
  }

  const progressFill = select("#collection-progress-fill");
  if (progressFill) {
    progressFill.style.width = `${getProgressPercent(state.catalog.earnedCount, state.catalog.totalCount)}%`;
  }

  // 필터 버튼의 현재 선택을 반영합니다.
  document.querySelectorAll("[data-collection-filter]").forEach((button) => {
    // 이 버튼이 나타내는 상태 필터입니다.
    const buttonFilter = button.dataset.collectionFilter || "all";
    button.classList.toggle("is-active", buttonFilter === state.catalogStatusFilter);
    button.setAttribute("aria-pressed", buttonFilter === state.catalogStatusFilter ? "true" : "false");
  });

  document.querySelectorAll("[data-collection-category]").forEach((button) => {
    // 이 버튼이 나타내는 카테고리입니다.
    const buttonCategory = button.dataset.collectionCategory || "all";
    button.classList.toggle("is-active", buttonCategory === state.catalogCategory);
    button.setAttribute("aria-pressed", buttonCategory === state.catalogCategory ? "true" : "false");
    const count = state.catalog.entries.filter((entry) => buttonCategory === "all" || entry.category === buttonCategory).length;
    button.setAttribute("aria-label", message("{category} {count}종", { category: message(CATALOG_CATEGORY_LABELS[buttonCategory]), count }));
  });

  // 현재 필터를 통과한 도감 항목입니다.
  const entries = getVisibleCatalogEntries();

  grid.replaceChildren();

  if (entries.length === 0) {
    grid.append(createElement("p", "empty-message", "조건에 맞는 꿈돌이가 없습니다."));
    return;
  }

  entries.forEach((entry) => grid.append(createCatalogCard(entry)));

  // 서버가 다음 커서를 주면 이어서 받을 수 있게 합니다. (명세 §10 S09)
  if (state.catalog.nextCursor) {
    const moreButton = createElement("button", "px-button px-button--ghost catalog-more", "더 보기");
    moreButton.type = "button";
    moreButton.addEventListener("click", async () => {
      moreButton.disabled = true;
      moreButton.textContent = "불러오는 중";
      await loadCatalog(state.catalog.nextCursor);
      renderCollection();
    });
    grid.append(moreButton);
  }
}

/**
 * 입력: 도감 항목.
 * 출력: 도감 카드 요소.
 * 역할: 꿈돌이, 짧은 이름, 남은 횟수를 한 칸에 담는다. 뱃지는 상세에서 보여 준다. (명세 §10 S09)
 * 호출 예시: createCatalogCard(entry)
 */
function createCatalogCard(entry) {
  // 획득한 항목인지 여부입니다.
  const isEarned = entry.state === "earned";
  // 현재 홈 대표로 설정된 항목인지 여부입니다. (명세 §5.4)
  const isFeatured = isEarned && state.selectedGgumdoriId === entry.ggumdoriId;

  // 카드 전체가 상세를 여는 버튼입니다. (명세 §5.3)
  const card = createElement("button", `catalog-card${isEarned ? "" : " is-locked"}`);
  card.type = "button";
  card.dataset.category = entry.category;
  card.dataset.catalogTarget = entry.ggumdoriId;

  // 꿈돌이 그림 자리입니다.
  const art = createElement("div", "catalog-card__art");
  if (entry.ggumdoriImageRef) {
    const image = document.createElement("img");
    setGgumdoriImageSource(image, getGgumdoriImageRef(entry, false, true));
    image.alt = "";
    image.loading = "lazy";
    art.append(image);
  } else {
    art.append(createElement("span", "catalog-card__placeholder", isEarned ? entry.ggumdoriName.slice(0, 1) : "?"));
  }

  // 잠금 표시는 무채색·딤·자물쇠·물음표·미획득을 함께 씁니다. (명세 §5.3)
  if (!isEarned) {
    const lock = createElement("div", "catalog-card__lock");
    const lockIcon = createElement("span", "px-icon px-icon--sm", "lock");
    lockIcon.setAttribute("aria-hidden", "true");
    lock.append(lockIcon, createElement("span", "catalog-card__question", "?"));
    art.append(lock);
  }

  // 대표 꿈돌이는 별표와 대표 텍스트를 함께 표시합니다. (명세 §10 S09)
  if (isFeatured) {
    const featured = createElement("span", "catalog-card__featured");
    const star = createElement("span", "px-icon px-icon--sm", "star");
    star.setAttribute("aria-hidden", "true");
    featured.append(star, createElement("span", "", "대표"));
    art.append(featured);
  }

  card.append(art);

  // 짧은 이름입니다.
  const meta = createElement("div", "catalog-card__meta");
  meta.append(createElement("span", "catalog-card__name", entry.ggumdoriName));
  card.append(meta);

  // 획득한 카드는 그림이 또렷해서 상태를 소리로만 읽어 주고, 못 만난 카드는 몇 번 남았는지 적습니다. (명세 §3.2, §5.3)
  const showsCount = !isEarned && entry.requiredCount > 0;
  card.append(createElement("span", isEarned || showsCount ? "px-sr-only" : "catalog-card__state", getCatalogStateLabel(entry.state)));
  if (showsCount) {
    card.append(createElement("span", "catalog-card__state", message(entry.category === "game" ? "게임 뱃지 {done} / {total}개" : "성공 {done} / {total}회", { done: Math.min(entry.completedCount, entry.requiredCount), total: entry.requiredCount })));
  }

  return card;
}

/**
 * 입력: 도감 상태 값.
 * 출력: 화면에 표시할 상태 문구.
 * 역할: 획득·미획득·획득 불가를 한국어로 알린다. (명세 §5.2, §5.3)
 * 호출 예시: getCatalogStateLabel("unavailable")
 */
function getCatalogStateLabel(catalogState) {
  if (catalogState === "earned") {
    return "획득";
  }
  if (catalogState === "unavailable") {
    return "현재 획득 불가";
  }

  return "미획득";
}

/**
 * 입력: 감정을 바꿀 ggumdori-emote 요소와 처음 고른 감정.
 * 출력: 감정 선택 버튼 묶음.
 * 역할: 도감 상세에서 꿈돌이의 표정을 골라 볼 수 있게 한다.
 * 호출 예시: figure.append(createEmotionPicker(emote, "happy"))
 */
function createEmotionPicker(emote, selected) {
  const picker = createElement("div", "emotion-picker");
  picker.setAttribute("role", "group");
  picker.setAttribute("aria-label", localize("표정 고르기", "Choose an expression"));
  EMOTION_OPTIONS.forEach(([emotion, korean, english]) => {
    const button = createElement("button", "chip-button", localize(korean, english));
    button.type = "button";
    button.setAttribute("aria-pressed", String(emotion === selected));
    button.classList.toggle("is-active", emotion === selected);
    button.addEventListener("click", () => {
      state.catalogEmotion = emotion;
      emote.dataset.emotion = emotion;
      picker.querySelectorAll("button").forEach((item) => {
        item.classList.toggle("is-active", item === button);
        item.setAttribute("aria-pressed", String(item === button));
      });
    });
    picker.append(button);
  });
  return picker;
}

/**
 * 입력: 꿈돌이 식별자.
 * 출력: 없음.
 * 역할: 도감 상세 시트를 연다. (명세 §10 S10)
 * 호출 예시: openCatalogSheet("science-1")
 */
function openCatalogSheet(ggumdoriId) {
  state.catalogEmotion = "happy";
  if (!ggumdoriId) {
    return;
  }

  // 시트를 열기 전 포커스가 있던 요소입니다. 닫을 때 되돌립니다.
  state.catalogSheetReturnFocus = document.activeElement;
  state.catalogSheetId = ggumdoriId;
  state.catalogMessage = "";
  renderCatalogSheet();
  renderSettings();
  renderRecordSheet();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 도감 상세 시트를 닫고 포커스를 되돌린다.
 * 호출 예시: closeCatalogSheet()
 */
function closeCatalogSheet() {
  if (!state.catalogSheetId) {
    return;
  }

  state.catalogSheetId = "";
  state.catalogMessage = "";
  renderCatalogSheet();

  // 포커스는 시트를 열었던 카드로 되돌립니다.
  const target = state.catalogSheetReturnFocus;
  if (target instanceof HTMLElement && target.isConnected) {
    target.focus({ preventScroll: true });
  }
  state.catalogSheetReturnFocus = null;
}

/**
 * 입력: 없음.
 * 출력: 현재 시트가 보여 주는 도감 항목 또는 null.
 * 역할: 시트와 버튼 처리가 같은 항목을 보게 한다.
 * 호출 예시: const entry = getCatalogSheetTarget()
 */
function getCatalogSheetTarget() {
  return state.catalog.entries.find((item) => item.ggumdoriId === state.catalogSheetId) || null;
}

/**
 * 입력: "new"(도감에서 새로 찍기) 또는 "add"(찍고 있는 화면에 더하기).
 * 출력: 없음.
 * 역할: 꿈돌이 선택 시트를 연다. 여러 명을 골라 한 사진에 함께 세울 수 있다. (명세 §10 S09, §10 S11)
 * 호출 예시: openGgumdoriPickerSheet("new")
 */
function openGgumdoriPickerSheet(mode = "new") {
  state.ggumdoriPickerReturnFocus = document.activeElement;
  state.ggumdoriPickerOpen = true;
  state.ggumdoriPickerMode = mode === "add" ? "add" : "new";
  state.ggumdoriPickerSelection = [];
  renderGgumdoriPickerSheet();
}

/**
 * 입력: 없음.
 * 출력: 이번 선택에서 더 고를 수 있는 꿈돌이 수.
 * 역할: 더하기 모드면 이미 무대에 있는 수를 빼고 최대 수까지만 고르게 한다.
 * 호출 예시: getGgumdoriPickerRoom()
 */
function getGgumdoriPickerRoom() {
  return state.ggumdoriPickerMode === "add" ? photoStudio.getRoom() : MAX_PHOTO_CAST;
}

/**
 * 입력: 꿈돌이 식별자.
 * 출력: 없음.
 * 역할: 선택 시트에서 꿈돌이를 고르거나 푼다. 고를 수 있는 수를 넘으면 무시한다.
 * 호출 예시: toggleGgumdoriPickerSelection("science-1")
 */
function toggleGgumdoriPickerSelection(ggumdoriId) {
  const selection = state.ggumdoriPickerSelection;
  if (selection.includes(ggumdoriId)) {
    state.ggumdoriPickerSelection = selection.filter((id) => id !== ggumdoriId);
  } else if (selection.length < getGgumdoriPickerRoom()) {
    state.ggumdoriPickerSelection = [...selection, ggumdoriId];
  } else {
    return;
  }
  // 다시 그려도 보던 위치와 누른 카드의 포커스를 유지합니다.
  const scrollTop = select("#ggumdori-picker-sheet .quest-sheet__body")?.scrollTop || 0;
  renderGgumdoriPickerSheet();
  const body = select("#ggumdori-picker-sheet .quest-sheet__body");
  if (body) {
    body.scrollTop = scrollTop;
  }
  select(`[data-picker-target="${ggumdoriId}"]`)?.focus({ preventScroll: true });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 고른 꿈돌이들로 촬영을 시작하거나(새로 찍기), 찍고 있는 화면에 더한다(더하기).
 * 호출 예시: confirmGgumdoriPickerSelection()
 */
function confirmGgumdoriPickerSelection() {
  const selection = [...state.ggumdoriPickerSelection];
  const mode = state.ggumdoriPickerMode;
  if (selection.length === 0) {
    return;
  }
  closeGgumdoriPickerSheet();
  if (mode === "add" && photoStudio.isOpen()) {
    void photoStudio.addCharacters(selection);
  } else {
    photoStudio.open(selection);
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 꿈돌이 선택 시트를 닫고 포커스를 되돌린다.
 * 호출 예시: closeGgumdoriPickerSheet()
 */
function closeGgumdoriPickerSheet() {
  if (!state.ggumdoriPickerOpen) {
    return;
  }

  state.ggumdoriPickerOpen = false;
  renderGgumdoriPickerSheet();

  // 포커스는 시트를 열었던 "사진 찍기" 버튼으로 되돌립니다.
  const target = state.ggumdoriPickerReturnFocus;
  if (target instanceof HTMLElement && target.isConnected) {
    target.focus({ preventScroll: true });
  }
  state.ggumdoriPickerReturnFocus = null;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 획득한 꿈돌이만 썸네일로 보여 주고, 고르면 바로 촬영 시트를 연다.
 * 호출 예시: renderGgumdoriPickerSheet()
 */
function renderGgumdoriPickerSheet() {
  const sheet = select("#ggumdori-picker-sheet");
  if (!sheet) {
    return;
  }

  if (!state.ggumdoriPickerOpen) {
    sheet.hidden = true;
    sheet.replaceChildren();
    return;
  }

  sheet.hidden = false;
  sheet.replaceChildren();

  const scrim = createElement("div", "quest-sheet__scrim");
  scrim.addEventListener("click", closeGgumdoriPickerSheet);

  const panel = createElement("section", "quest-sheet__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "ggumdori-picker-title");

  const head = createElement("header", "quest-sheet__head px-dialog__bar");
  const titleGroup = createElement("div", "quest-sheet__title-group");
  const isAddMode = state.ggumdoriPickerMode === "add";
  const room = getGgumdoriPickerRoom();
  const selection = state.ggumdoriPickerSelection;
  const title = createElement(
    "h2",
    "px-label",
    isAddMode
      ? localize("함께 찍을 꿈돌이 추가", "Add Ggumdori to the photo")
      : localize("사진 찍을 꿈돌이 선택", "Choose Ggumdori to photograph"),
  );
  title.id = "ggumdori-picker-title";
  title.tabIndex = -1;
  titleGroup.append(title);

  const closeButton = createElement("button", "px-button px-button--ghost quest-sheet__close");
  closeButton.type = "button";
  closeButton.append(createElement("span", "px-sr-only", "선택 닫기"));
  const closeIcon = createElement("span", "px-icon px-icon--sm", "close");
  closeIcon.setAttribute("aria-hidden", "true");
  closeButton.append(closeIcon);
  closeButton.addEventListener("click", closeGgumdoriPickerSheet);

  head.append(titleGroup, closeButton);

  const body = createElement("div", "quest-sheet__body");

  // 획득한 꿈돌이만 카메라에 데려갈 수 있습니다. (명세 §10 S11)
  const earnedEntries = state.catalog.entries.filter((entry) => entry.state === "earned");

  if (earnedEntries.length === 0) {
    body.append(
      createElement("p", "empty-message", "아직 획득한 꿈돌이가 없어요. 퀘스트를 완료해 꿈돌이를 모아보세요."),
    );
  } else {
    body.append(createElement(
      "p",
      "data-note",
      message("여러 명을 골라 한 사진에 함께 세울 수 있어요. (최대 {count}명)", { count: room }),
    ));
    const grid = createElement("div", "ggumdori-grid");
    earnedEntries.forEach((entry) => {
      // 선택 카드입니다. 누를 때마다 고르고 풀며, 고른 순서를 번호로 보여 줍니다.
      const order = selection.indexOf(entry.ggumdoriId) + 1;
      const card = createElement("button", `catalog-card${order ? " is-selected" : ""}`);
      card.type = "button";
      card.dataset.category = entry.category;
      card.dataset.pickerTarget = entry.ggumdoriId;
      card.setAttribute("aria-pressed", String(order > 0));
      card.disabled = !order && selection.length >= room;

      const art = createElement("div", "catalog-card__art");
      const image = document.createElement("img");
      setGgumdoriImageSource(image, getGgumdoriImageRef(entry, false, true));
      image.alt = "";
      image.loading = "lazy";
      art.append(image);
      if (order) {
        art.append(createElement("span", "catalog-card__pick-order", String(order)));
      }
      card.append(art);

      const meta = createElement("div", "catalog-card__meta");
      meta.append(createElement("span", "catalog-card__name", entry.ggumdoriName));
      card.append(meta);

      card.addEventListener("click", () => toggleGgumdoriPickerSelection(entry.ggumdoriId));

      grid.append(card);
    });
    body.append(grid);
  }

  // 하단 고정 버튼입니다. 한 명 이상 골라야 누를 수 있습니다.
  const footer = createElement("div", "quest-sheet__cta");
  const confirmButton = createElement(
    "button",
    "px-button px-button--primary",
    selection.length === 0
      ? "꿈돌이를 골라주세요"
      : message(isAddMode ? "{count}명 추가하기" : "{count}명과 사진 찍기", { count: selection.length }),
  );
  confirmButton.type = "button";
  confirmButton.disabled = selection.length === 0;
  confirmButton.addEventListener("click", confirmGgumdoriPickerSelection);
  footer.append(confirmButton);

  panel.append(head, body, footer);
  sheet.append(scrim, panel);
  // 열린 시트 안에 포커스를 가둡니다. (명세 §13.3-5)
  trapFocus(panel);
  panel.querySelector("#ggumdori-picker-title")?.focus({ preventScroll: true });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 홈에서 바로 대표 캐릭터를 고르는 시트를 연다. (명세 §5.4)
 * 호출 예시: openCharacterSheet()
 */
function openCharacterSheet() {
  state.characterSheetReturnFocus = document.activeElement;
  state.isCharacterSheetOpen = true;
  state.characterSheetMode = "leader";
  state.catalogMessage = "";
  renderCharacterSheet();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 캐릭터 고르기 시트를 닫고 포커스를 되돌린다.
 * 호출 예시: closeCharacterSheet()
 */
function closeCharacterSheet() {
  if (!state.isCharacterSheetOpen) {
    return;
  }
  state.isCharacterSheetOpen = false;
  renderCharacterSheet();
  // 저장하면 홈 머리글을 다시 그리므로 같은 자리의 새 버튼으로 돌아갑니다.
  const target = state.characterSheetReturnFocus?.isConnected
    ? state.characterSheetReturnFocus
    : select("#character-button");
  target?.focus?.({ preventScroll: true });
  state.characterSheetReturnFocus = null;
}

/**
 * 입력: 도감 항목.
 * 출력: 저장 Promise.
 * 역할: 누른 캐릭터를 대표로 저장하고, 성공하면 시트를 닫아 바뀐 모습을 보여 준다.
 * 호출 예시: await chooseCharacter(entry)
 */
async function chooseCharacter(entry) {
  if (state.isSavingCharacter) {
    return;
  }
  if (entry.ggumdoriId === getSelectedGgumdori()?.id) {
    closeCharacterSheet();
    return;
  }
  state.isSavingCharacter = true;
  try {
    await setFeaturedGgumdori(entry);
  } finally {
    state.isSavingCharacter = false;
  }
  if (state.selectedGgumdoriId === entry.ggumdoriId) {
    closeCharacterSheet();
    notifyCompanion("emote", { emotion: "excited", text: message("같이 여행해요!") });
  } else if (state.isCharacterSheetOpen) {
    renderCharacterSheet();
  }
}

/**
 * 입력: 도감 항목.
 * 출력: 없음.
 * 역할: 함께 걷는 친구로 데려오거나 보내고 이 기기에 기억한다. 여럿을 고르도록 시트는 열어 둔다.
 * 호출 예시: chooseFriend(entry)
 */
function chooseFriend(entry) {
  const ids = toggleFriend(getFriends().map((item) => item.id), entry.ggumdoriId);
  if (ids) {
    state.friendIds = ids;
    writeStorageValue(FRIENDS_KEY, JSON.stringify(ids));
    syncFriends(ids.includes(entry.ggumdoriId) ? entry.ggumdoriId : "");
  }
  markCharacterCards(ids ? "" : message("친구는 {max}명까지 함께 걸을 수 있어요. 한 명을 먼저 빼 주세요.", { max: MAX_FRIENDS }));
}

/**
 * 입력: 시트 아래에 보여 줄 안내.
 * 출력: 없음.
 * 역할: 보던 자리를 지키도록 카드를 새로 만들지 않고 고른 표시와 인원수만 바꾼다.
 * 호출 예시: markCharacterCards("")
 */
function markCharacterCards(notice) {
  const sheet = select("#character-sheet");
  const isFriendMode = state.characterSheetMode === "friends";
  const leaderId = getSelectedGgumdori()?.id;
  const friendIds = getFriends().map((item) => item.id);
  sheet.querySelectorAll("[data-character]").forEach((card) => {
    const id = card.dataset.character;
    const isSelected = isFriendMode ? friendIds.includes(id) : id === leaderId;
    card.classList.toggle("is-selected", isSelected);
    card.setAttribute("aria-pressed", String(isSelected));
    // 대표는 이미 산책로에 있으므로 친구로 다시 고르지 않습니다.
    card.disabled = isFriendMode && id === leaderId;
  });
  sheet.querySelectorAll("[data-character-mode]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.characterMode === state.characterSheetMode));
  });
  sheet.querySelector("[data-friend-count]").textContent = message("함께 걷는 친구 {count}/{max}", { count: friendIds.length, max: MAX_FRIENDS });
  sheet.querySelector(".quest-sheet__message").textContent = notice;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 꿈씨패밀리와 지금까지 모은 꿈돌이를 나눠 보여 준다. 대표는 한 번 누르면 바로 바뀌고,
 *       함께 걷는 친구는 여럿을 이어서 고른다.
 * 호출 예시: renderCharacterSheet()
 */
function renderCharacterSheet() {
  const sheet = select("#character-sheet");
  if (!sheet) {
    return;
  }
  sheet.hidden = !state.isCharacterSheetOpen;
  sheet.replaceChildren();
  if (!state.isCharacterSheetOpen) {
    return;
  }

  const scrim = createElement("div", "quest-sheet__scrim");
  scrim.addEventListener("click", closeCharacterSheet);

  const panel = createElement("section", "quest-sheet__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "character-sheet-title");

  const head = createElement("header", "quest-sheet__head px-dialog__bar");
  const titleGroup = createElement("div", "quest-sheet__title-group");
  const title = createElement("h2", "px-label", "누구와 여행할까요?");
  title.id = "character-sheet-title";
  title.tabIndex = -1;
  titleGroup.append(title);
  const closeButton = createElement("button", "px-button px-button--ghost quest-sheet__close");
  closeButton.type = "button";
  closeButton.append(createElement("span", "px-sr-only", "선택 닫기"));
  const closeIcon = createElement("span", "px-icon px-icon--sm", "close");
  closeIcon.setAttribute("aria-hidden", "true");
  closeButton.append(closeIcon);
  closeButton.addEventListener("click", closeCharacterSheet);
  head.append(titleGroup, closeButton);

  const body = createElement("div", "quest-sheet__body");
  const modes = createElement("div", "mode-toggle character-modes");
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", translateText("고를 캐릭터", state.uiLanguage));
  modes.append(...["leader", "friends"].map((mode) => {
    const button = createElement("button", "mode-toggle__button", mode === "leader" ? "대표 캐릭터" : "");
    button.type = "button";
    button.dataset.characterMode = mode;
    button.toggleAttribute("data-friend-count", mode === "friends");
    button.addEventListener("click", () => {
      state.characterSheetMode = mode;
      markCharacterCards("");
    });
    return button;
  }));
  const danceButton = createElement("button", "px-button px-button--secondary", "다 같이 춤추기");
  danceButton.type = "button";
  danceButton.addEventListener("click", () => {
    closeCharacterSheet();
    notifyCompanion("dance");
  });
  const earned = state.catalog.entries.filter((entry) => entry.state === "earned");
  const isFamily = (entry) => entry.category === "family" || entry.category === "default";
  [
    ["꿈씨패밀리", earned.filter(isFamily)],
    ["모은 꿈돌이", earned.filter((entry) => !isFamily(entry))],
  ].forEach(([label, entries]) => {
    if (entries.length === 0) {
      return;
    }
    body.append(createElement("h3", "section-title", label));
    const grid = createElement("div", "ggumdori-grid");
    entries.forEach((entry) => {
      const card = createElement("button", "catalog-card");
      card.type = "button";
      card.dataset.category = entry.category;
      card.dataset.character = entry.ggumdoriId;
      const art = createElement("div", "catalog-card__art");
      const image = document.createElement("img");
      setGgumdoriImageSource(image, getGgumdoriImageRef(entry, false, true));
      image.alt = "";
      image.loading = "lazy";
      art.append(image);
      const meta = createElement("div", "catalog-card__meta");
      meta.append(createElement("span", "catalog-card__name", entry.ggumdoriName));
      card.append(art, meta);
      card.addEventListener("click", () => {
        if (state.characterSheetMode === "friends") chooseFriend(entry);
        else void chooseCharacter(entry);
      });
      grid.append(card);
    });
    body.append(grid);
  });

  if (!earned.some((entry) => !isFamily(entry))) {
    body.append(createElement("p", "data-note", "퀘스트를 완료하면 새로운 옷을 입은 꿈돌이도 여기에 모여요."));
  }
  // 카드 목록을 내려도 고르는 대상과 안내가 보이게 위아래에 붙여 둡니다.
  const top = createElement("div", "character-sheet__top");
  top.append(modes);
  const foot = createElement("div", "character-sheet__foot");
  const notice = createElement("p", "data-note quest-sheet__message");
  notice.setAttribute("aria-live", "polite");
  foot.append(notice, danceButton);

  panel.append(head, top, body, foot);
  sheet.append(scrim, panel);
  markCharacterCards(state.catalogMessage);
  // 열린 시트 안에 포커스를 가둡니다. (명세 §13.3-5)
  trapFocus(panel);
  panel.querySelector("#character-sheet-title")?.focus({ preventScroll: true });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 미획득과 획득을 다르게 보여 주는 도감 상세를 그린다. (명세 §10 S10)
 * 호출 예시: renderCatalogSheet()
 */
function renderCatalogSheet() {
  // 시트 컨테이너입니다.
  const sheet = select("#catalog-sheet");

  if (!sheet) {
    return;
  }

  // 현재 시트가 보여 줄 도감 항목입니다.
  const entry = getCatalogSheetTarget();

  if (!entry) {
    sheet.hidden = true;
    sheet.replaceChildren();
    delete document.body.dataset.catalogSheetOpen;
    return;
  }

  // 획득한 항목인지 여부입니다.
  const isEarned = entry.state === "earned";

  sheet.hidden = false;
  document.body.dataset.catalogSheetOpen = "true";
  sheet.replaceChildren();

  // 배경을 덮는 딤 레이어입니다. 눌러서 닫습니다.
  const scrim = createElement("div", "quest-sheet__scrim");
  scrim.addEventListener("click", closeCatalogSheet);

  // 시트 본체입니다. 퀘스트 상세와 같은 구조를 씁니다.
  const panel = createElement("section", "quest-sheet__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "catalog-sheet-title");

  // 상단 고정 머리말입니다.
  const head = createElement("header", "quest-sheet__head px-dialog__bar");
  const titleGroup = createElement("div", "quest-sheet__title-group");
  const title = createElement("h2", "px-label", entry.ggumdoriName);
  title.id = "catalog-sheet-title";
  title.tabIndex = -1;
  titleGroup.append(title);

  const tags = createElement("div", "quest-sheet__tags");
  const categoryTag = createElement("span", "px-tag", CATALOG_CATEGORY_LABELS[entry.category] || "테마");
  categoryTag.dataset.category = entry.category;
  tags.append(
    categoryTag,
    createElement(
      "span",
      isEarned ? "status-badge status-badge--done" : "status-badge status-badge--locked",
      getCatalogStateLabel(entry.state),
    ),
  );

  const closeButton = createElement("button", "px-button px-button--ghost quest-sheet__close");
  closeButton.type = "button";
  closeButton.append(createElement("span", "px-sr-only", "도감 상세 닫기"));
  const closeIcon = createElement("span", "px-icon px-icon--sm", "close");
  closeIcon.setAttribute("aria-hidden", "true");
  closeButton.append(closeIcon);
  closeButton.addEventListener("click", closeCatalogSheet);

  head.append(titleGroup, tags, closeButton);

  // 가운데 스크롤 영역입니다.
  const body = createElement("div", "quest-sheet__body");

  // 큰 꿈돌이 그림입니다. 미획득은 무채색으로 보여 줍니다. (명세 §5.3, §10 S10)
  const figure = createElement("div", `catalog-detail__art${isEarned ? "" : " is-locked"}`);
  if (entry.ggumdoriImageRef && isEarned) {
    const emotion = state.catalogEmotion || "happy";
    const emote = createGgumdoriEmote(getGgumdoriImageRef(entry), emotion);
    emote.removeAttribute("aria-hidden");
    emote.setAttribute("role", "img");
    emote.setAttribute("aria-label", entry.ggumdoriName);
    figure.append(emote, createEmotionPicker(emote, emotion));
  } else if (entry.ggumdoriImageRef) {
    const image = document.createElement("img");
    setGgumdoriImageSource(image, getGgumdoriImageRef(entry, true, true));
    image.alt = message("{name} 미획득", { name: message(entry.ggumdoriName) });
    figure.append(image);
  }
  if (!isEarned) {
    const lock = createElement("span", "catalog-detail__lock");
    const lockIcon = createElement("span", "px-icon", "lock");
    lockIcon.setAttribute("aria-hidden", "true");
    lock.append(lockIcon);
    figure.append(lock);
  }
  body.append(figure);

  // 미니 뱃지와 획득일입니다.
  const badgeRow = createElement("section", "px-panel px-panel--inset catalog-detail__badge-row");
  if (entry.badgeImageRef) {
    const badge = document.createElement("img");
    badge.className = "catalog-detail__badge";
    badge.src = entry.badgeImageRef;
    badge.alt = "";
    badgeRow.append(badge);
  }
  const badgeMeta = createElement("div", "catalog-detail__badge-meta");
  badgeMeta.append(createElement("span", "px-label", entry.badgeName));
  badgeMeta.append(
    createElement(
      "span",
      "px-body",
      isEarned ? (entry.unlockedAt ? `${formatDate(entry.unlockedAt)} 획득` : "획득함") : "미획득",
    ),
  );
  badgeRow.append(badgeMeta);
  body.append(badgeRow);

  // 연결 퀘스트와 관광지입니다.
  if (entry.questTitle || entry.placeName) {
    const questPanel = createElement("section", "px-panel");
    questPanel.append(createElement("h3", "section-title", "연결 퀘스트"));
    if (entry.questTitle) {
      questPanel.append(createElement("p", "px-label", entry.questTitle));
    }
    if (entry.placeName) {
      questPanel.append(createElement("p", "px-body", entry.placeName));
    }
    body.append(questPanel);
  }

  // 미획득은 해금 조건을, 보유 보상은 서버에 기록된 획득일을 보여 줍니다.
  const conditionPanel = createElement("section", "px-panel");
  conditionPanel.append(createElement("h3", "section-title", entry.category === "family" ? "소개" : isEarned ? "획득 기록" : "해금 조건"));
  conditionPanel.append(
    createElement(
      "p",
      "px-body",
      isEarned
        ? entry.unlockedAt
          ? message("{date}에 이 꿈돌이를 만났어요.", { date: formatDate(entry.unlockedAt) })
          : (entry.category === "family" && entry.description) || "보유한 꿈돌이입니다."
        : entry.unlockDescription,
    ),
  );
  body.append(conditionPanel);
  if (entry.requiredCount > 0) {
    conditionPanel.append(createElement("p", "px-body", message(entry.category === "game" ? "게임 뱃지 {done}개 · {total}개면 만나요" : "이 카테고리 퀘스트 {done}회 성공 · {total}회면 만나요", { done: entry.completedCount, total: entry.requiredCount })));
  }

  // 대표 설정 결과 등을 알리는 문구입니다.
  const notice = createElement("p", "data-note quest-sheet__message", state.catalogMessage);
  notice.setAttribute("aria-live", "polite");
  body.append(notice);

  // 하단 고정 버튼 영역입니다.
  const footer = createElement("div", "quest-sheet__cta catalog-detail__cta");

  if (isEarned) {
    // 현재 대표인지 여부입니다. 현재 대표에서는 버튼을 상태 표시로 바꿉니다. (명세 §10 S10)
    const isFeatured = state.selectedGgumdoriId === entry.ggumdoriId;
    const featureButton = createElement(
      "button",
      "px-button px-button--primary",
      isFeatured ? "현재 홈 대표" : "홈 대표로 설정",
    );
    featureButton.type = "button";
    featureButton.disabled = isFeatured;
    featureButton.addEventListener("click", () => setFeaturedGgumdori(entry));

    // 획득한 꿈돌이만 2D 촬영을 할 수 있습니다. (명세 §10 S10·S11)
    const photoButton = createElement("button", "px-button px-button--ghost", "사진 찍기");
    photoButton.type = "button";
    photoButton.addEventListener("click", () => {
      // 도감 상세를 닫고 촬영 화면으로 넘어갑니다.
      const targetId = entry.ggumdoriId;
      closeCatalogSheet();
      photoStudio.open([targetId]);
    });

    footer.append(featureButton, photoButton);
  } else if (entry.instanceId) {
    // 미획득은 연결 퀘스트로 보냅니다. (명세 §5.3, §10 S10)
    const questButton = createElement("button", "px-button px-button--primary", "이 퀘스트 보기");
    questButton.type = "button";
    questButton.addEventListener("click", () => {
      // 도감 상세를 닫고 퀘스트 상세를 엽니다.
      const targetInstanceId = entry.instanceId;
      closeCatalogSheet();
      setActiveView("quests");
      openQuestSheet(targetInstanceId);
    });
    footer.append(questButton);
  } else if (entry.category === "game") {
    const gameButton = createElement("button", "px-button px-button--primary", "게임하러 가기");
    gameButton.type = "button";
    gameButton.addEventListener("click", () => {
      closeCatalogSheet();
      setActiveView("games");
    });
    footer.append(gameButton);
  } else {
    footer.append(createElement("p", "data-note", "아직 연결된 퀘스트가 없어요."));
  }

  panel.append(head, body, footer);
  sheet.append(scrim, panel);

  // 열자마자 제목으로 포커스를 옮겨 스크린리더가 시트를 읽게 합니다.
  // 열린 시트 안에 포커스를 가둡니다. (명세 §13.3-5)
  trapFocus(panel);
  panel.querySelector("#catalog-sheet-title")?.focus({ preventScroll: true });
}

/**
 * 입력: 도감 항목.
 * 출력: 없음.
 * 역할: 홈 대표 꿈돌이를 바꾸고 즉시 반영한다. (명세 §5.4, §10 S10)
 * 호출 예시: setFeaturedGgumdori(entry)
 */
async function setFeaturedGgumdori(entry) {
  // 저장 중 계정이 바뀌면 결과 안내도 새 화면에 남기지 않습니다.
  const isCurrentSession = captureSession();
  if (entry.state !== "earned") {
    return;
  }

  state.catalogMessage = "대표 캐릭터를 저장하는 중이에요.";
  renderCatalogSheet();
  const saved = await saveFeaturedGgumdori(entry.ggumdoriId);
  if (!isCurrentSession()) {
    return;
  }
  if (!saved) {
    state.catalogMessage = "대표 캐릭터를 저장하지 못했어요.";
    renderCatalogSheet();
    return;
  }

  state.selectedGgumdoriId = entry.ggumdoriId;
  writeStorageValue(SELECTED_GGUMDORI_KEY, entry.ggumdoriId);
  state.catalog.entries.forEach((item) => {
    item.equipped = item.ggumdoriId === entry.ggumdoriId;
  });
  state.catalogMessage = "홈 대표 캐릭터를 바꿨어요.";
  state.catalogEmotion = "love";
  syncNaverPositionMarker();
  renderAll();
}

/**
 * 입력: 꿈돌이 식별자.
 * 출력: 저장 Promise.
 * 역할: 대표 꿈돌이를 서버에 저장한다. (명세 §5.4)
 * 호출 예시: saveFeaturedGgumdori("science-1")
 */
async function saveFeaturedGgumdori(ggumdoriId) {
  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;
  try {
    await fetchJson("/api/me/ggumdori", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selectedGgumdoriId: ggumdoriId }),
    });
    return sessionVersion === state.sessionVersion && accessToken === state.accessToken;
  } catch (error) {
    if (sessionVersion === state.sessionVersion && accessToken === state.accessToken) {
      updateSystemStatus(state.apiHealthy, "대표 캐릭터를 저장하지 못했어요.");
    }
    return false;
  }
}

/* ──────────────────────────────────────────────
   게스트 계정과 소셜 승계 (명세 §9.3, §9.4, §10 S02·S12)
   ────────────────────────────────────────────── */

/**
 * 입력: 없음.
 * 출력: 추천 닉네임 문자열.
 * 역할: 중복을 허용하므로 확인 API 없이 즉석에서 이름을 제안한다. (명세 §9.4)
 * 호출 예시: const nickname = suggestNickname()
 */
function suggestNickname() {
  // 앞뒤 조각을 하나씩 골라 붙입니다. 국문/영문 배열은 같은 순서로 대응하므로 인덱스를
  // 공유해서 현재 화면 언어에 맞는 쪽을 고릅니다.
  const prefixIndex = Math.floor(Math.random() * NICKNAME_PREFIXES.length);
  const nounIndex = Math.floor(Math.random() * NICKNAME_NOUNS.length);
  // 뽑은 인덱스를 기억해 둡니다. 언어를 토글했을 때 새로 랜덤 추첨하지 않고, 같은 조합을
  // 다른 언어 단어로만 다시 조립할 수 있게 하기 위해서입니다(formatNicknameSuggestion 참고).
  state.nicknameSuggestionIndices = { prefixIndex, nounIndex };
  return formatNicknameSuggestion(prefixIndex, nounIndex);
}

/**
 * 입력: 형용사/명사 인덱스.
 * 출력: 현재 화면 언어에 맞는 닉네임 제안 문자열.
 * 역할: suggestNickname()과 언어 토글 재조립이 같은 조립 로직을 쓰게 한다.
 * 호출 예시: formatNicknameSuggestion(0, 5)
 */
function formatNicknameSuggestion(prefixIndex, nounIndex) {
  const prefix = localize(NICKNAME_PREFIXES[prefixIndex], NICKNAME_PREFIXES_EN[prefixIndex]);
  const noun = localize(NICKNAME_NOUNS[nounIndex], NICKNAME_NOUNS_EN[nounIndex]);
  return `${prefix} ${noun}`;
}

/**
 * 입력: 저장된 닉네임(국문 또는 영문 제안값 형태일 수 있음).
 * 출력: 현재 화면 언어에 맞는 닉네임. 제안 조합이 아니면 원본 그대로.
 * 역할: 확정해 저장한 닉네임이 "형용사 명사" 자동 제안 조합(64가지)과 정확히 일치하면
 *       같은 조합을 현재 언어 단어로 다시 조립해 보여준다. 사용자가 직접 입력한 커스텀
 *       닉네임은 어느 목록과도 안 맞으니 그대로 남는다(번역할 사전이 없어서 자연스러운 동작).
 * 호출 예시: displayNickname(state.user.nickname)
 */
function displayNickname(nickname) {
  const text = String(nickname || "").trim();
  if (!text) {
    return text;
  }
  // 변수 의미: (명사 목록, 그 명사 목록과 짝지어진 형용사 목록) 쌍입니다. 저장된 닉네임이
  // 국문으로 됐던 영문으로 됐던 둘 다 검사해야 하므로 두 언어를 모두 확인합니다.
  const nounLists = [
    { nouns: NICKNAME_NOUNS, prefixes: NICKNAME_PREFIXES },
    { nouns: NICKNAME_NOUNS_EN, prefixes: NICKNAME_PREFIXES_EN },
  ];
  for (const { nouns, prefixes } of nounLists) {
    for (let nounIndex = 0; nounIndex < nouns.length; nounIndex += 1) {
      const noun = nouns[nounIndex];
      if (!text.endsWith(` ${noun}`)) {
        continue;
      }
      // 변수 의미: 명사를 뗀 나머지, 형용사여야 합니다.
      const prefixText = text.slice(0, text.length - noun.length - 1).trim();
      const prefixIndex = prefixes.indexOf(prefixText);
      if (prefixIndex !== -1) {
        return formatNicknameSuggestion(prefixIndex, nounIndex);
      }
    }
  }
  return text;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 동의를 마친 뒤 공통 닉네임 설정 단계로 넘어간다. (명세 §10 S02 3단계)
 * 호출 예시: enterNicknameStep()
 */
function enterNicknameStep() {
  state.accountStep = "nickname";
  state.nicknameDraft = state.nicknameDraft || suggestNickname();
  renderAccountStep();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 동의 단계와 닉네임 단계 중 하나만 보여 준다. (명세 §10 S02)
 * 호출 예시: renderAccountStep()
 */
function renderAccountStep() {
  // 동의 항목과 계정 선택을 담은 영역입니다.
  const consentStep = select("#consent-step");
  // 닉네임 설정 영역입니다.
  const nicknameStep = select("#nickname-step");

  if (!consentStep || !nicknameStep) {
    return;
  }

  // 닉네임 단계인지 여부입니다.
  const isNicknameStep = state.accountStep === "nickname";

  consentStep.hidden = isNicknameStep;
  nicknameStep.hidden = !isNicknameStep;

  // 닉네임 입력 칸입니다.
  const input = select("#nickname-input");
  if (input instanceof HTMLInputElement && input.value !== state.nicknameDraft) {
    input.value = state.nicknameDraft;
  }
}

/**
 * 입력: 없음.
 * 출력: 닉네임 저장 Promise.
 * 역할: 닉네임을 확정하고 홈으로 들어간다. 중복은 허용한다. (명세 §9.4)
 * 호출 예시: await confirmNickname()
 */
async function confirmNickname() {
  // 사용자가 확정한 닉네임입니다.
  const nickname = (state.nicknameDraft || "").trim();

  if (!nickname) {
    setConsentMessage("닉네임을 입력하거나 추천을 받아주세요.");
    return;
  }

  if (!await saveNickname(nickname)) {
    return;
  }
  state.accountStep = "consent";
  setConsentPanelVisible(false);
  setConsentMessage("");
  renderAll();
  continueFirstVisit();
}

/**
 * 입력: 서버가 준 다른 계정의 토큰과 사용자.
 * 출력: 새 계정의 자료를 다시 불러오는 Promise.
 * 역할: 테스트 계정이나 심사용 계정으로 세션을 바꾼다.
 * 호출 예시: await switchAccount(payload)
 */
async function switchAccount(payload) {
  state.sessionVersion += 1;
  state.accessToken = payload.accessToken;
  writeStorageValue(ACCESS_TOKEN_KEY, payload.accessToken);
  state.user = { ...state.user, nickname: payload.user.nickname };
  state.accountMessage = payload.user.isReviewAccount ? "심사용 계정으로 전환했어요." : "테스트 계정으로 전환했어요.";
  await loadInitialData(true);
}

/**
 * 입력: 없음. 로그인한 뒤에 부른다.
 * 출력: 심사용 계정인지 여부 Promise.
 * 역할: 심사용 주소로 들어온 사람을 빈 도감의 심사용 계정으로 바꾼다. 코드가 틀리면 지금 계정을 그대로 쓴다.
 * 호출 예시: if (await enterReviewAccount()) { ... }
 */
async function enterReviewAccount() {
  if (!REVIEW_CODE || state.user.isReviewAccount) {
    return state.user.isReviewAccount === true;
  }
  const isCurrentSession = captureSession();
  try {
    const payload = await fetchJson("/api/auth/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: REVIEW_CODE }),
    });
    if (!isCurrentSession()) {
      return false;
    }
    await switchAccount(payload);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * 입력: 닉네임 문자열.
 * 출력: 현재 세션의 저장 성공 여부 Promise.
 * 역할: 서버가 저장을 확인한 뒤 닉네임과 성공 안내를 갱신합니다.
 * 호출 예시: await saveNickname("씩씩한 꿈돌이")
 */
async function saveNickname(nickname) {
  // 닉네임 저장을 시작한 계정의 유효성을 확인합니다.
  const isCurrentSession = captureSession();
  if (!isCurrentSession() || state.nicknamePending) {
    return false;
  }
  state.nicknamePending = true;
  state.accountMessage = "닉네임을 저장하는 중입니다.";
  try {
    // 명시적 디자인 미리보기 이외에는 실제 서버의 저장 응답이 필요합니다.
    const payload = IS_DESIGN_PREVIEW || IS_HOSTED_STATIC_PREVIEW
      ? { user: { nickname } }
      : await fetchJson("/api/me/nickname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname }),
      });
    if (!isCurrentSession()) {
      return false;
    }
    if (!payload.user?.nickname) {
      throw new Error("missing saved nickname");
    }
    // 서버가 새 토큰을 주면 테스트 계정으로 전환된 것입니다. 로그인할 때처럼 세션을 바꾸고
    // 그 계정의 도감·뱃지를 다시 불러옵니다.
    if (payload.accessToken) {
      state.nicknamePending = false;
      await switchAccount(payload);
      return true;
    }
    state.requestVersions.user += 1;
    state.user = { ...state.user, nickname: payload.user.nickname };
    state.accountMessage = "닉네임을 바꿨어요.";
    return true;
  } catch (error) {
    if (isCurrentSession()) {
      state.accountMessage = "닉네임을 저장하지 못했어요. 20자 이내로 입력하고 다시 시도해주세요.";
      setConsentMessage(state.accountMessage);
      renderAccountPanel();
    }
    return false;
  } finally {
    if (isCurrentSession()) {
      state.nicknamePending = false;
    }
  }
}

/**
 * 입력: provider 이름("naver" 또는 "google").
 * 출력: 연결 시작 Promise.
 * 역할: 게스트 토큰을 보관한 채 소셜 계정 연결을 시작한다. (명세 §9.3)
 * 호출 예시: await startAccountLink("naver")
 */
async function startAccountLink(provider) {
  if (state.user.accountType === "social" || !state.authProviders[provider]) {
    state.accountMessage = state.authProviders[provider]
      ? ""
      : "아직 준비 중인 로그인이에요.";
    renderAccountPanel();
    return;
  }

  state.accountLinkState = "pending";
  state.accountMessage = "소셜 계정으로 로그인해요. 체험 계정 기록은 옮겨지지 않아요.";
  renderAccountPanel();
  await handleOAuthLogin(provider);
}

/**
 * 입력: 없음.
 * 출력: 관심사 저장과 대전 전체 관광지 조회 패널.
 * 역할: 기존 6개 관심사를 마이페이지의 기존 시각 스타일로 제공합니다.
 * 호출 예시: panel.append(renderInterestSettings())
 */
function renderInterestSettings() {
  const section = createElement("div", "account-field");
  section.append(createElement("span", "account-field__label", "관심사"));
  section.append(
    createElement("p", "data-note", "관심사는 주변 추천과 대전 전체 관광지 탐색에 사용합니다."),
  );

  const labels = {
    nature: "자연·산책",
    science: "과학·우주",
    downtown: "원도심·역사",
    market: "시장·상권",
    mobility: "이동·타슈",
    nightview: "문화·야경",
  };
  const chips = createElement("div", "chip-row");
  INTEREST_CATEGORIES.forEach((category) => {
    const active = state.interestDraft.includes(category);
    const button = createElement("button", `chip-button${active ? " is-active" : ""}`, labels[category]);
    button.type = "button";
    button.setAttribute("aria-pressed", String(active));
    button.addEventListener("click", () => {
      state.interestDraft = active
        ? state.interestDraft.filter((item) => item !== category)
        : [...state.interestDraft, category];
      renderAccountPanel();
    });
    chips.append(button);
  });
  section.append(chips);

  const actions = createElement("div", "account-field__controls");
  const saveButton = createElement("button", "px-button px-button--primary", "관심사 저장");
  saveButton.type = "button";
  saveButton.addEventListener("click", savePreferences);
  const attractionsButton = createElement("button", "px-button px-button--ghost", "대전 전체 관광지");
  attractionsButton.type = "button";
  attractionsButton.addEventListener("click", loadAttractions);
  const surveyButton = createElement("button", "px-button px-button--ghost", "그림으로 다시 고르기");
  surveyButton.type = "button";
  surveyButton.addEventListener("click", openTasteSurvey);
  actions.append(saveButton, surveyButton, attractionsButton);
  section.append(actions);

  if (state.interestMessage) {
    section.append(createElement("p", "data-note", state.interestMessage));
  }
  if (state.attractionMessage) {
    section.append(createElement("p", "data-note", state.attractionMessage));
  }
  state.attractions.slice(0, state.attractionLimit).forEach((item) => {
    const button = createElement("button", "quest-line");
    button.type = "button";
    button.append(createElement("span", "quest-line__title", item.placeName));
    button.disabled = !Number.isFinite(item.lat) || !Number.isFinite(item.lng);
    button.addEventListener("click", () => {
      state.plannedCategories = [normalizeCategory(item.category)];
      setActiveView("home");
      setPlanningLocation(item.lat, item.lng, item.placeName);
    });
    section.append(button);
  });
  if (state.attractions.length > state.attractionLimit) {
    // 뒤쪽 추천도 기존 버튼 스타일로 계속 조회할 수 있습니다.
    const moreButton = createElement("button", "px-button px-button--ghost", "관광지 더 보기");
    moreButton.type = "button";
    moreButton.addEventListener("click", () => {
      state.attractionLimit += 5;
      renderAccountPanel();
    });
    section.append(moreButton);
  }
  return section;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 마이페이지 계정 영역을 현재 계정 종류에 맞게 그린다. (명세 §10 S12 계정)
 * 호출 예시: renderAccountPanel()
 */
function renderAccountPanel() {
  // 계정 영역 컨테이너입니다.
  const panel = select("#me-account-details");

  if (!panel) {
    return;
  }

  // 게스트 계정인지 여부입니다.
  const isDemo = state.user.accountType !== "social";

  panel.replaceChildren();

  // 닉네임 변경 줄입니다. 중복을 허용한다는 점을 함께 알립니다. (명세 §9.4)
  const nicknameRow = createElement("div", "account-field");
  nicknameRow.append(createElement("span", "account-field__label", "닉네임"));

  const nicknameControls = createElement("div", "account-field__controls");
  const nicknameInput = document.createElement("input");
  nicknameInput.type = "text";
  nicknameInput.id = "me-nickname-input";
  nicknameInput.value = displayNickname(state.user.nickname);
  nicknameInput.maxLength = 20;
  nicknameInput.setAttribute("aria-label", "닉네임");

  const nicknameSave = createElement("button", "px-button px-button--ghost", "변경");
  nicknameSave.type = "button";
  nicknameSave.addEventListener("click", async () => {
    // 사용자가 입력한 새 닉네임입니다.
    const next = nicknameInput.value.trim();
    if (!next) {
      state.accountMessage = "닉네임을 입력해주세요.";
      renderAccountPanel();
      return;
    }
    if (await saveNickname(next)) {
      renderAll();
    }
  });

  nicknameControls.append(nicknameInput, nicknameSave);
  nicknameRow.append(nicknameControls);
  nicknameRow.append(createElement("p", "data-note", "같은 닉네임을 여러 명이 써도 괜찮아요."));
  panel.append(nicknameRow);

  // 계정 연결 상태입니다. 소셜과 게스트를 다르게 보여 줍니다. (명세 §9.4, §10 S12)
  const accountRow = createElement("div", "account-field");
  accountRow.append(createElement("span", "account-field__label", "계정"));

  if (isDemo) {
    accountRow.append(createElement("p", "px-body", "나만의 체험 계정"));

    // 기록이 어디에 남는지 알립니다. (명세 §9.3)
    accountRow.append(
      createElement(
        "p",
        "data-note",
        "로그아웃해도 이 기기에서 다시 시작하면 기록이 이어져요.",
      ),
    );
    accountRow.append(
      createElement(
        "p",
        "data-note account-warning",
        "브라우저 기록을 지우면 다시 찾을 수 없고, 소셜 계정으로 옮길 수도 없어요.",
      ),
    );

    // 연결 버튼입니다. 처리 중에는 잠급니다.
    const linkRow = createElement("div", "account-field__controls");
    ["naver", "google"].forEach((provider) => {
      const button = createElement(
        "button",
        "px-button px-button--primary",
        provider === "naver" ? "네이버 계정으로 로그인" : "구글 계정으로 로그인",
      );
      button.type = "button";
      button.disabled = state.accountLinkState === "pending" || !state.authProviders[provider];
      button.addEventListener("click", () => startAccountLink(provider));
      linkRow.append(button);
    });
    accountRow.append(linkRow);
  } else {
    accountRow.append(createElement("p", "px-body", state.user.email || "이메일 없음"));
    accountRow.append(
      createElement("p", "data-note", message("{provider} 계정으로 로그인했어요.", { provider: message(getProviderLabel(state.user.provider)) })),
    );
  }

  panel.append(accountRow);
  panel.append(renderInterestSettings());

  // 연결 결과 등을 알리는 문구입니다.
  const notice = createElement("p", "data-note account-message", state.accountMessage);
  notice.setAttribute("aria-live", "polite");
  panel.append(notice);

  // 로그아웃과 회원 탈퇴입니다. (명세 §10 S12)
  const dangerRow = createElement("div", "account-field__controls");
  const logoutButton = createElement("button", "px-button px-button--ghost", "로그아웃");
  logoutButton.type = "button";
  logoutButton.addEventListener("click", handleLogout);

  const withdrawButton = createElement("button", "px-button px-button--danger", "회원 탈퇴 · 준비 중");
  withdrawButton.type = "button";
  withdrawButton.disabled = true;
  withdrawButton.title = "계정 삭제 기능은 현재 제공하지 않습니다.";

  dangerRow.append(logoutButton, withdrawButton);
  panel.append(dangerRow);
}

/**
 * 입력: 제공자 코드.
 * 출력: 화면에 표시할 제공자 이름.
 * 역할: 로그인 제공자를 한국어로 보여 준다. (명세 §9.4)
 * 호출 예시: getProviderLabel("naver")
 */
function getProviderLabel(provider) {
  // 제공자별 표시 이름입니다.
  const labels = { naver: "네이버", google: "구글" };

  return labels[String(provider).toLowerCase()] || "소셜 계정";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 세션을 지우고 동의 화면으로 되돌린다. (명세 §10 S12)
 * 호출 예시: handleLogout()
 */
function handleLogout() {
  state.accessToken = "";
  state.user = { ...FALLBACK_USER };
  state.badges = [];
  state.ggumdori = [];
  state.catalog = { earnedCount: 0, totalCount: 0, entries: [], nextCursor: "" };
  state.notes = [];
  state.notePhotos = {};
  state.noteDrafts = {};
  state.preference = { categories: [], categoriesSetAt: "", isConfigured: false };
  state.attractions = [];
  state.sessionVersion += 1;
  clearAccountActions();
  removeStorageValue(ACCESS_TOKEN_KEY);
  // 로그아웃은 연결 대기 중인 게스트 토큰까지 정리합니다. 게스트 ID는 남겨 다시 이어 쓰게 합니다.
  removeStorageValue(GUEST_TOKEN_KEY);
  removeSessionValue(OAUTH_INTENT_KEY);
  state.accountStep = "consent";
  state.accountLinkState = "idle";
  state.accountMessage = "";
  ensureSessionReady();
  renderAll();
}

/**
 * 입력: 없음.
 * 출력: 탈퇴 처리 Promise.
 * 역할: 되돌릴 수 없는 탈퇴를 한 번 더 확인한 뒤 처리한다. (명세 §10 S12)
 * 호출 예시: await handleWithdraw()
 */
async function handleWithdraw() {
  state.accountMessage = "계정 삭제 기능은 현재 제공하지 않습니다.";
  renderAccountPanel();
}

/* ──────────────────────────────────────────────
   날씨 (명세 §6.4, §10 S14)
   데이터가 없을 때 0℃ 또는 맑음으로 대체하지 않는다.
   ────────────────────────────────────────────── */

/**
 * 입력: 없음.
 * 출력: 위치·선택일·조회시각을 담은 캐시 키.
 * 역할: 같은 위치·같은 날짜의 조회를 KST 시간 단위로 재사용한다. (명세 §6.4)
 * 호출 예시: const key = buildWeatherCacheKey()
 */
function buildWeatherCacheKey() {
  // 소수 셋째 자리까지 자른 기준 좌표입니다. 미세한 GPS 흔들림으로 키가 바뀌지 않게 합니다.
  const lat = toNumber(getRecommendationLocation().lat, 0).toFixed(3);
  const lng = toNumber(getRecommendationLocation().lng, 0).toFixed(3);
  // 조회 기준 날짜입니다. 계획 모드면 선택일입니다.
  const date = getQuestReferenceDate();
  // KST 기준 조회 시각입니다. 시간이 바뀌면 다시 받습니다.
  const hour = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 13);

  return `${lat},${lng}|${date}|${hour}`;
}

/**
 * 입력: 날씨 API 원본 응답.
 * 출력: 화면에서 사용하는 날씨 정보.
 * 역할: 없는 값을 임의로 채우지 않고 비운 채로 넘긴다. (명세 §6.4)
 * 호출 예시: normalizeWeather(payload)
 */
function normalizeWeather(payload) {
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
    // 야외활동 참고 문구입니다. (명세 §10 S14)
    outdoorNote: String(body.outdoorNote || body.advisory || ""),
    // 실내를 먼저 권할지 정하는 상황 코드입니다. rain | snow | hot | cold | clear | "".
    situation: String(body.situation || ""),
    // 서버가 예보 제공 범위 밖이라고 알린 경우입니다. (명세 §6.4)
    unavailable: Boolean(body.unavailable || body.outOfRange),
  };
}

/**
 * 입력: 없음.
 * 출력: 날씨 로드 Promise.
 * 역할: 현위치·오늘 또는 계획 위치·선택일의 날씨를 받는다. 실패해도 지도와 추천은 건드리지 않는다. (명세 §6.4)
 * 호출 예시: await loadWeather()
 */
async function loadWeather(_forceRefresh = false) {
  // 변수 의미: 이 요청을 시작한 시점의 캐시 키입니다. 응답이 오는 동안 위치·날짜·시간대가
  // 바뀌면(예: 계획일 변경) 낡은 응답을 반영하지 않으려고 저장해 둡니다.
  const requestCacheKey = buildWeatherCacheKey();

  state.weather = {
    ...state.weather,
    status: "loading",
    cacheKey: requestCacheKey,
  };
  renderWeather();

  // 날씨를 조회할 기준 위치입니다. 계획 모드면 계획 위치, 아니면 현재 위치입니다.
  const location = getRecommendationLocation();
  // 서버에 보낼 쿼리 파라미터입니다. date는 계획 모드면 선택일, 아니면 오늘(KST)입니다.
  const params = new URLSearchParams({
    lat: String(location.lat),
    lng: String(location.lng),
    date: getQuestReferenceDate(),
  });

  try {
    const payload = await fetchJson(`/api/weather?${params.toString()}`);
    if (requestCacheKey !== buildWeatherCacheKey()) {
      // 응답이 오는 동안 위치나 날짜가 바뀌어서 이미 낡은 응답입니다. 화면을 덮어쓰지 않습니다.
      return;
    }
    // 변수 의미: 서버 응답을 화면 형태로 정리한 값입니다.
    const normalized = normalizeWeather(payload);
    state.weather = {
      ...normalized,
      status: normalized.unavailable ? "unavailable" : "ready",
      cacheKey: requestCacheKey,
    };
  } catch (error) {
    if (requestCacheKey !== buildWeatherCacheKey()) {
      return;
    }
    state.weather = {
      ...createEmptyWeather(),
      status: "failed",
      cacheKey: requestCacheKey,
    };
  }
  renderWeather();
  // 예보가 추천보다 늦게 오면 목록 순서를 다시 맞춥니다.
  renderHomeRecommendations();
  renderRecommendations();
}

/**
 * 입력: 없음.
 * 출력: 빈 날씨 상태 객체.
 * 역할: 값이 없는 상태를 한 곳에서 정의한다.
 * 호출 예시: state.weather = createEmptyWeather()
 */
function createEmptyWeather() {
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
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 상단 무대의 날씨 버튼에 아이콘과 기온을 표시한다. 예보가 없으면 버튼을 감춘다. (명세 §6.4)
 * 호출 예시: renderWeather()
 */
function renderWeather() {
  const pill = select("#home-weather-pill");
  const text = select("#home-weather-text");
  if (!pill || !text) {
    return;
  }

  const weatherIcon = getWeatherIcon();
  // 배경 장면에도 같은 날씨를 그립니다. 예보를 못 받으면 맑은 배경 그대로 둡니다.
  document.body.dataset.weather = { rainy: "rain", weather_snowy: "snow", cloud: "cloud" }[weatherIcon] || "";

  const { status, temperatureC, precipitationProbability } = state.weather;
  // 새 예보를 받는 동안에는 보던 값을 그대로 둡니다.
  if (status === "loading") {
    return;
  }
  // 기온을 모르면 강수확률이라도 보여 줍니다. 둘 다 없으면 보여 줄 것이 없습니다. (명세 §6.4)
  const value = temperatureC !== null
    ? `${Math.round(temperatureC)}℃`
    : precipitationProbability !== null ? `${Math.round(precipitationProbability)}%` : "";
  pill.hidden = status !== "ready" || !value;
  pill.querySelector(".sign").src = `/assets/signs/${{ rainy: "rain", weather_snowy: "snow", cloud: "cloud" }[weatherIcon] || "sun"}.svg`;
  text.textContent = value;
}

/**
 * 입력: 없음.
 * 출력: Material Symbols 리거처 이름.
 * 역할: 날씨 상태를 아이콘으로 보여 준다. 값이 없으면 물음표 아이콘을 쓴다.
 * 호출 예시: getWeatherIcon()
 */
function getWeatherIcon() {
  if (state.weather.status !== "ready") {
    return "help";
  }

  // 서버가 준 상태 문구입니다.
  const condition = state.weather.condition.toLowerCase();

  if (condition.includes("rain") || condition.includes("비")) return "rainy";
  if (condition.includes("snow") || condition.includes("눈")) return "weather_snowy";
  if (condition.includes("cloud") || condition.includes("흐")) return "cloud";

  return "wb_sunny";
}

/**
 * 입력: 서버가 준 예보 시각("09시").
 * 출력: 화면 언어에 맞는 시각.
 * 역할: 국문 "시"를 다른 언어의 표기로 바꾼다. 형식이 다르면 받은 그대로 보여 준다.
 * 호출 예시: formatForecastHour("09시")
 */
function formatForecastHour(time) {
  const hour = String(time || "").match(/^(\d{1,2})시$/)?.[1];
  return hour ? message("{hour}시", { hour }) : time || "-";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 시간대별 예보와 야외활동 참고를 작은 시트로 보여 준다. (명세 §6.4, §10 S14)
 * 호출 예시: renderWeatherSheet()
 */
function renderWeatherSheet() {
  // 날씨 상세 시트 컨테이너입니다.
  const sheet = select("#weather-sheet");

  if (!sheet) {
    return;
  }

  if (!state.weatherSheetOpen) {
    sheet.hidden = true;
    sheet.replaceChildren();
    return;
  }

  sheet.hidden = false;
  sheet.replaceChildren();

  // 배경 딤입니다. 눌러서 닫습니다.
  const scrim = createElement("div", "quest-sheet__scrim");
  scrim.addEventListener("click", closeWeatherSheet);

  const panel = createElement("section", "quest-sheet__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "weather-sheet-title");

  // 상단 고정 머리말입니다.
  const head = createElement("header", "quest-sheet__head px-dialog__bar");
  const titleGroup = createElement("div", "quest-sheet__title-group");
  const title = createElement("h2", "px-label", "날씨");
  title.id = "weather-sheet-title";
  title.tabIndex = -1;
  titleGroup.append(title);

  const closeButton = createElement("button", "px-button px-button--ghost quest-sheet__close");
  closeButton.type = "button";
  closeButton.append(createElement("span", "px-sr-only", "날씨 상세 닫기"));
  const closeIcon = createElement("span", "px-icon px-icon--sm", "close");
  closeIcon.setAttribute("aria-hidden", "true");
  closeButton.append(closeIcon);
  closeButton.addEventListener("click", closeWeatherSheet);

  head.append(titleGroup, closeButton);

  // 본문입니다.
  const body = createElement("div", "quest-sheet__body");

  // 어느 위치·어느 날짜의 예보인지 먼저 밝힙니다. (명세 §10 S14)
  const contextPanel = createElement("section", "px-panel px-panel--inset");
  contextPanel.append(
    createElement("span", "px-label quest-sheet__eyebrow", state.explorationMode === "planned" ? "계획 위치" : "현위치"),
    createElement("p", "px-body", `${getRecommendationLocation().label || "대전광역시청"} · ${formatContextDate(getQuestReferenceDate())}`),
  );
  body.append(contextPanel);

  if (state.weather.status === "unavailable") {
    body.append(createElement("p", "empty-message", "아직 예보가 제공되지 않아요"));
  } else if (state.weather.status === "failed") {
    // 실패는 날씨 영역만 재시도합니다. (명세 §6.4)
    const failPanel = createElement("section", "px-panel");
    failPanel.append(createElement("p", "px-body", "날씨를 불러오지 못했어요."));
    const retryButton = createElement("button", "px-button px-button--primary", "다시 시도");
    retryButton.type = "button";
    retryButton.addEventListener("click", () => loadWeather(true).then(renderWeatherSheet));
    failPanel.append(retryButton);
    body.append(failPanel);
  } else if (state.weather.status === "loading") {
    body.append(createElement("p", "empty-message", "날씨를 불러오는 중이에요."));
  } else {
    // 대표 값입니다.
    const stats = createElement("div", "stat-row");
    stats.append(
      createStatCell("기온", state.weather.temperatureC === null ? "정보 없음" : `${Math.round(state.weather.temperatureC)}℃`),
      createStatCell(
        "강수확률",
        state.weather.precipitationProbability === null
          ? "정보 없음"
          : `${Math.round(state.weather.precipitationProbability)}%`,
      ),
      createStatCell("상태", state.weather.condition || "정보 없음"),
    );
    body.append(stats);

    // 시간대별 예보입니다. (명세 §10 S14)
    const hourlyPanel = createElement("section", "px-panel");
    hourlyPanel.append(createElement("h3", "section-title", "시간대별"));
    if (state.weather.hourly.length === 0) {
      hourlyPanel.append(createElement("p", "data-note", "시간대별 예보가 없어요."));
    } else {
      const list = createElement("div", "weather-hourly");
      state.weather.hourly.forEach((slot) => {
        const cell = createElement("div", "weather-hourly__cell");
        cell.append(
          createElement("span", "weather-hourly__time", formatForecastHour(slot.time)),
          createElement(
            "span",
            "weather-hourly__temp",
            slot.temperatureC === null || slot.temperatureC === undefined
              ? "-"
              : `${Math.round(slot.temperatureC)}℃`,
          ),
          createElement(
            "span",
            "weather-hourly__pop",
            slot.precipitationProbability === null || slot.precipitationProbability === undefined
              ? "-"
              : `${Math.round(slot.precipitationProbability)}%`,
          ),
        );
        list.append(cell);
      });
      hourlyPanel.append(list);
    }
    body.append(hourlyPanel);

    // 야외활동 참고입니다. (명세 §10 S14)
    if (state.weather.outdoorNote) {
      const notePanel = createElement("section", "px-panel");
      notePanel.append(
        createElement("h3", "section-title", "야외활동 참고"),
        createElement(
          "p",
          "px-body",
          // 서버는 안내 문장을 이어 붙여 보내므로 한 문장씩 옮깁니다.
          state.weather.outdoorNote.split(/(?<=[.!?])\s+/).map((sentence) => message(sentence)).join(" "),
        ),
      );
      body.append(notePanel);
    }
  }

  panel.append(head, body);
  sheet.append(scrim, panel);
  // 열린 시트 안에 포커스를 가둡니다. (명세 §13.3-5)
  trapFocus(panel);
  panel.querySelector("#weather-sheet-title")?.focus({ preventScroll: true });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 날씨 상세 시트를 연다. (명세 §6.4)
 * 호출 예시: openWeatherSheet()
 */
function openWeatherSheet() {
  state.weatherSheetOpen = true;
  renderWeatherSheet();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 날씨 상세 시트를 닫는다.
 * 호출 예시: closeWeatherSheet()
 */
function closeWeatherSheet() {
  state.weatherSheetOpen = false;
  renderWeatherSheet();
  select("#home-weather-pill")?.focus({ preventScroll: true });
}

/* ──────────────────────────────────────────────
   관광객 도구: 기사님 주소 카드, 한산한 날, 반나절 코스
   ────────────────────────────────────────────── */

/**
 * 입력: 시트 컨테이너, 제목, 제목 요소 id, 본문, 닫기 동작.
 * 출력: 없음.
 * 역할: 새 시트가 기존 상세 시트와 같은 머리말·닫기·포커스 규칙을 쓰게 한다.
 * 호출 예시: openSheetPanel(select("#taxi-sheet"), "기사님께 보여주기", "taxi-sheet-title", body, closeTaxiCard)
 */
function openSheetPanel(sheet, titleText, titleId, body, onClose) {
  sheet.hidden = false;
  sheet.replaceChildren();
  const scrim = createElement("div", "quest-sheet__scrim");
  scrim.addEventListener("click", onClose);

  const panel = createElement("section", "quest-sheet__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", titleId);

  const head = createElement("header", "quest-sheet__head px-dialog__bar");
  const titleGroup = createElement("div", "quest-sheet__title-group");
  const title = createElement("h2", "px-label", titleText);
  title.id = titleId;
  title.tabIndex = -1;
  titleGroup.append(title);

  const closeButton = createElement("button", "px-button px-button--ghost quest-sheet__close");
  closeButton.type = "button";
  const closeIcon = createElement("span", "px-icon px-icon--sm", "close");
  closeIcon.setAttribute("aria-hidden", "true");
  closeButton.append(createElement("span", "px-sr-only", "닫기"), closeIcon);
  closeButton.addEventListener("click", onClose);
  head.append(titleGroup, closeButton);

  panel.append(head, body);
  sheet.append(scrim, panel);
  trapFocus(panel);
  title.focus({ preventScroll: true });
}

/**
 * 입력: 추천 항목 또는 하루 계획 항목.
 * 출력: 없음.
 * 역할: 국문 장소명과 주소를 크게 띄운다. 열려 있던 시트 위에 겹쳐 보인다.
 * 호출 예시: openTaxiCard(quest)
 */
function openTaxiCard(place) {
  state.taxiCard = place;
  openSheetPanel(
    select("#taxi-sheet"),
    "기사님께 보여주기",
    "taxi-sheet-title",
    createTaxiCardBody({
      // 기사님은 행사 이름보다 열리는 곳을 압니다.
      nameKo: getVenueName(place.venue) || place.placeNameKo || place.placeName,
      address: place.roadAddress,
      localName: place.placeName,
      onCopy: async (event) => {
        // 복사는 카드 안에서 바로 결과를 알려 줍니다.
        const copyButton = event.currentTarget;
        try {
          await navigator.clipboard.writeText(`${place.placeNameKo || place.placeName}\n${place.roadAddress}`);
          copyButton.textContent = "주소를 복사했어요";
        } catch (error) {
          copyButton.textContent = "주소를 복사하지 못했어요. 다시 시도해주세요.";
        }
      },
    }),
    closeTaxiCard,
  );
  loadTaxiEstimate(place);
}

/**
 * 입력: 추천 항목 또는 하루 계획 항목.
 * 출력: 택시 예상 로드 Promise.
 * 역할: GPS로 잰 위치가 있을 때만 예상 시간·요금을 카드 아래에 붙인다. 실패하면 카드만 그대로 쓴다.
 * 호출 예시: loadTaxiEstimate(quest)
 */
async function loadTaxiEstimate(place) {
  if (!state.location.measured || !state.accessToken || !place.placeLatitude || !place.placeLongitude) {
    return;
  }
  const query = new URLSearchParams({
    startLat: String(state.location.lat), startLng: String(state.location.lng),
    goalLat: String(place.placeLatitude), goalLng: String(place.placeLongitude),
  });
  let estimate;
  try {
    estimate = await fetchJson(`/api/naver-map/taxi-estimate?${query}`);
  } catch (error) {
    return;
  }
  const note = createTaxiEstimate({ estimate, locale: getLanguageMeta(state.uiLanguage).locale, t: message });
  // 기다리는 동안 카드를 닫았거나 다른 장소를 열었으면 붙이지 않습니다.
  if (note && state.taxiCard === place) {
    select("#taxi-sheet .taxi-card__board")?.after(note);
  }
}

/**
 * 입력: 추천 항목.
 * 출력: 블로그 후기 로드 Promise.
 * 역할: 후기 칸이 보일 때 받아 그 칸만 갈아 끼운다. 결과는 상세가 열려 있는 동안만 들고 있어
 *       같은 화면에서 다시 부르지 않고, 닫으면 버린다.
 * 호출 예시: loadNaverReviews(quest)
 */
async function loadNaverReviews(place) {
  const contentId = place?.placeContentId;
  if (!contentId || !place.placeNameKo || !state.accessToken || state.naverReviews[contentId]) {
    return;
  }
  // 기다리는 동안 상세를 닫았거나 다른 곳을 열었으면 state.naverReviews가 새 객체라 결과를 버립니다.
  const opened = state.naverReviews;
  opened[contentId] = "loading";
  const query = new URLSearchParams({ name: place.placeNameKo });
  try {
    opened[contentId] = await fetchJson(`/api/places/${encodeURIComponent(contentId)}/reviews?${query}`);
  } catch (error) {
    // 지우면 다음에 상세를 열 때 다시 받습니다.
    delete opened[contentId];
    return;
  }
  if (state.naverReviews === opened) {
    refreshReviewPanels(place);
  }
}

/**
 * 입력: 추천 항목.
 * 출력: 카카오맵 페이지 주소 로드 Promise.
 * 역할: 앱 안에 띄울 카카오맵 장소 페이지를 한 번만 찾는다. 키가 없거나 못 찾으면 단추를 보이지 않는다.
 * 호출 예시: loadKakaoPage(quest)
 */
async function loadKakaoPage(place) {
  const contentId = place?.placeContentId;
  if (!contentId || !place.placeNameKo || !state.accessToken || state.kakaoPages[contentId]) {
    return;
  }
  state.kakaoPages[contentId] = "loading";
  const query = new URLSearchParams({
    name: place.placeNameKo, lat: String(place.placeLatitude), lng: String(place.placeLongitude),
  });
  try {
    state.kakaoPages[contentId] = await fetchJson(`/api/places/${encodeURIComponent(contentId)}/kakao?${query}`);
  } catch (error) {
    // 지우면 다음에 상세를 열 때 다시 받습니다.
    delete state.kakaoPages[contentId];
    return;
  }
  refreshReviewPanels(place);
}

/**
 * 입력: 추천 항목.
 * 출력: 없음.
 * 역할: 후기 자료가 오면 열려 있는 그 장소의 후기 칸만 갈아 끼운다.
 * 호출 예시: refreshReviewPanels(quest)
 */
function refreshReviewPanels(place) {
  document.querySelectorAll("[data-place-reviews]").forEach((panel) => {
    if (panel.dataset.placeReviews === place.placeContentId) {
      panel.replaceWith(createPlaceReviewPanel(place));
    }
  });
}

/**
 * 입력: 추천 항목.
 * 출력: 장소 사진 로드 Promise.
 * 역할: 상세를 연 장소의 사진 목록만 한 번 받고, 열려 있는 사진 칸만 갈아 끼운다.
 * 호출 예시: loadPlacePhotos(quest)
 */
async function loadPlacePhotos(place) {
  const contentId = place?.placeContentId;
  if (!contentId || !place.placeNameKo || !state.accessToken || state.placePhotos[contentId]) {
    return;
  }
  state.placePhotos[contentId] = [];
  const query = new URLSearchParams({ name: place.placeNameKo, type: place.placeContentTypeId || "" });
  try {
    const payload = await fetchJson(`/api/places/${encodeURIComponent(contentId)}/photos?${query}`);
    state.placePhotos[contentId] = payload.photos.filter((photo) => toSafeImageUrl(photo.url));
  } catch (error) {
    // 지우면 다음에 상세를 열 때 다시 받습니다. 그동안은 대표 사진만 보입니다.
    delete state.placePhotos[contentId];
    return;
  }
  if (state.placePhotos[contentId].length === 0) {
    return;
  }
  document.querySelectorAll("[data-place-photos]").forEach((slot) => {
    if (slot.dataset.placePhotos === contentId) {
      slot.replaceWith(createPlacePhotoSlot(place));
    }
  });
}

/**
 * 입력: 추천 항목.
 * 출력: 사진 넘겨 보기 칸.
 * 역할: 대표 사진을 바로 보여 주고, 사진 목록을 받아 두었으면 이어서 넘겨 볼 수 있게 한다.
 * 호출 예시: body.append(createPlacePhotoSlot(quest))
 */
function createPlacePhotoSlot(place) {
  const photos = mergePlacePhotos(place.placeImageUrl, state.placePhotos[place.placeContentId]);
  const alt = message("{name} 사진", { name: place.placeName });
  const slot = createPlacePhotos({
    contentId: place.placeContentId || "",
    photos,
    alt,
    autoAdvance: !state.reducedMotion && !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    t: message,
    category: place.category,
    createArt: () => createPlaceArt(place, "icon"),
    onOpen: (index) => openPhotoViewer({
      photos,
      index,
      alt,
      t: message,
      onClose: (lastIndex) => {
        // 크게 보던 사진을 상세에서도 이어서 보여 줍니다.
        const track = slot.querySelector(".place-photos__track");
        track?.scrollTo({ left: lastIndex * track.clientWidth });
      },
    }),
  });
  return slot;
}

/**
 * 입력: 추천 항목.
 * 출력: 카카오맵과 블로그 후기 칸.
 * 역할: 퀘스트 상세와 지도 장소 상세가 같은 후기 패널을 쓰게 한다.
 * 호출 예시: body.append(createPlaceReviewPanel(quest))
 */
function createPlaceReviewPanel(place) {
  const kakaoPage = state.kakaoPages[place.placeContentId];
  return createReviewPanel({
    contentId: place.placeContentId || "",
    nameKo: place.placeNameKo || place.placeName,
    reviews: state.naverReviews[place.placeContentId],
    kakaoPage,
    onVisible: () => loadNaverReviews(place),
    onOpenKakao: () => {
      stopVoiceGuide();
      pauseBackgroundMusic();
      openKakaoPage({ url: kakaoPage.url, name: place.placeName, onClose: startBackgroundMusic });
    },
  });
}

/**
 * 입력: 추천 항목.
 * 출력: 장소 쇼츠 로드 Promise.
 * 역할: 하루 검색 한도를 아끼려고 영상 칸이 화면에 보일 때만 받고, 열려 있는 영상 칸만 갈아 끼운다.
 * 호출 예시: loadPlaceShorts(quest)
 */
async function loadPlaceShorts(place) {
  const contentId = place?.placeContentId;
  if (!contentId || !state.accessToken || state.placeShorts[contentId]) {
    return;
  }
  state.placeShorts[contentId] = "loading";
  try {
    state.placeShorts[contentId] = await fetchJson(`/api/places/${encodeURIComponent(contentId)}/shorts`);
  } catch (error) {
    // 지우면 다음에 상세를 열 때 다시 받습니다.
    delete state.placeShorts[contentId];
    return;
  }
  if (!state.placeShorts[contentId].available) {
    return;
  }
  document.querySelectorAll("[data-place-shorts]").forEach((panel) => {
    if (panel.dataset.placeShorts === contentId) {
      panel.replaceWith(createShortsPanel(place));
    }
  });
}

/**
 * 입력: 추천 항목.
 * 출력: 짧은 영상 칸.
 * 역할: 퀘스트 상세와 지도 장소 상세가 같은 영상 칸을 쓰고, 재생하는 동안 앱 소리를 멈춘다.
 * 호출 예시: body.append(createShortsPanel(quest))
 */
function createShortsPanel(place) {
  return createPlaceShortsPanel({
    contentId: place.placeContentId || "",
    nameKo: place.placeNameKo || place.placeName,
    shorts: state.placeShorts[place.placeContentId],
    onVisible: () => loadPlaceShorts(place),
    onPlay: (items, index) => {
      stopVoiceGuide();
      pauseBackgroundMusic();
      openShortsPlayer({ items, index, onClose: startBackgroundMusic });
    },
  });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 기사님 카드를 닫고 아래 있던 화면으로 돌아간다.
 * 호출 예시: closeTaxiCard()
 */
function closeTaxiCard() {
  state.taxiCard = null;
  const sheet = select("#taxi-sheet");
  sheet.hidden = true;
  sheet.replaceChildren();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 관광안내소, 투어, 걷기 길을 모은 여행 도우미를 연다.
 * 호출 예시: openTravelHelp()
 */
function openTravelHelp() {
  state.isTravelHelpOpen = true;
  openSheetPanel(
    select("#travel-help-sheet"), "여행 도우미", "travel-help-title",
    createTravelHelpBody({ t: message, formatDuration }), closeTravelHelp,
  );
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 여행 도우미를 닫고 열었던 단추로 돌아간다.
 * 호출 예시: closeTravelHelp()
 */
function closeTravelHelp() {
  state.isTravelHelpOpen = false;
  const sheet = select("#travel-help-sheet");
  sheet.hidden = true;
  sheet.replaceChildren();
  select("#me-travel-help-open")?.focus({ preventScroll: true });
}

/**
 * 입력: 추천 항목.
 * 출력: 혼잡 예보 로드 Promise.
 * 역할: 상세를 연 장소의 예보만 한 번 받는다. 실패해도 상세 화면은 그대로 쓴다.
 * 호출 예시: loadCrowdForecast(quest)
 */
async function loadCrowdForecast(quest) {
  const contentId = quest?.placeContentId;
  if (!isCrowdSupported(quest) || state.crowdForecasts[contentId]) {
    return;
  }
  state.crowdForecasts[contentId] = "loading";
  const query = new URLSearchParams({ name: quest.placeNameKo, address: quest.roadAddress });
  try {
    state.crowdForecasts[contentId] = await fetchJson(`/api/places/${encodeURIComponent(contentId)}/crowd?${query}`);
  } catch (error) {
    // 지우면 다음에 상세를 열 때 다시 받습니다.
    delete state.crowdForecasts[contentId];
  }
  // 열려 있는 혼잡도 칸만 갈아 끼웁니다. 실패했으면 자료가 없다고 알립니다.
  document.querySelectorAll("[data-crowd]").forEach((panel) => {
    if (panel.dataset.crowd === contentId) {
      panel.replaceWith(createQuestCrowdPanel(quest, state.crowdForecasts[contentId] || { available: false }));
    }
  });
}

/**
 * 입력: 추천 항목.
 * 출력: 혼잡 예보를 물어볼 수 있는 장소인지 여부.
 * 역할: 예보 자료는 장소명과 구 이름으로 찾으므로 주소가 있어야 한다.
 * 호출 예시: isCrowdSupported(quest)
 */
function isCrowdSupported(quest) {
  return Boolean(quest?.placeContentId && quest.roadAddress);
}

/**
 * 입력: 추천 항목, 혼잡 예보(생략하면 받아 둔 값. 없으면 불러오는 중으로 본다).
 * 출력: 혼잡 예보 칸.
 * 역할: 퀘스트 상세와 지도 장소 상세가 같은 혼잡도 칸을 쓰게 한다.
 * 호출 예시: body.append(createQuestCrowdPanel(quest))
 */
function createQuestCrowdPanel(
  quest,
  forecast = isCrowdSupported(quest) ? state.crowdForecasts[quest.placeContentId] : { available: false },
) {
  return createCrowdPanel({
    contentId: quest.placeContentId || "",
    forecast,
    locale: getLanguageMeta(state.uiLanguage).locale,
    todayKey: toKstDateKey(new Date()),
    t: message,
  });
}

/**
 * 입력: 하루 안의 남은 시간(분), 가는 날, 다른 날 이미 넣은 정류장, 여행 테마 코드(없으면 "").
 * 출력: 하루 코스 { dateKey, course, stops, times } Promise.
 * 역할: 현재 기준 위치에서 시간 안에 돌 수 있는 하루 코스를 받는다. 다른 날 간 곳은 다시 넣지 않는다.
 * 호출 예시: const day = await fetchCourseDay(480, "2026-09-22", [], "night")
 */
async function fetchCourseDay(minutes, dateKey, visitedStops, theme) {
  const location = getRecommendationLocation();
  const query = new URLSearchParams({
    lat: String(location.lat), lng: String(location.lng), minutes: String(minutes),
    mode: getApiRecommendationMode(), lang: getLanguageMeta(state.uiLanguage).api, date: dateKey,
  });
  if (theme) {
    query.set("theme", theme);
  }
  if (visitedStops.length > 0) {
    query.set("exclude", visitedStops.map(({ quest }) => quest.placeContentId).join(","));
  }
  const course = await fetchJson(`/api/courses?${query}`);
  const today = toKstDateKey(new Date());
  const startDate = course.startsTomorrow ? shiftDateKey(today, 1) : dateKey;
  const stops = unwrapList(course.stops).map((stop) => ({ leg: stop, quest: normalizeRecommendation(stop) }));
  // 코스에서 상세를 열 수 있게, 현재 목록에 없는 퀘스트는 함께 담아 둡니다.
  const knownIds = new Set(state.recommendations.map((item) => item.instanceId));
  const added = stops.map((stop) => stop.quest).filter((quest) => !knownIds.has(quest.instanceId));
  if (added.length > 0) {
    state.recommendations.push(...added);
    // 목록을 다시 그려 필터 시트의 "{count}곳 보기"와 실제 카드 수를 맞춥니다.
    renderRecommendations();
  }
  return {
    dateKey: startDate, course, stops,
    times: getStopTimes(stops, startDate === today ? getKstTime() : `${course.startHour}:00`),
  };
}

/**
 * 입력: 머무는 시간(분), 코스를 담을 날짜, 여행 테마 코드(비우면 취향대로).
 * 출력: 코스 로드 Promise.
 * 역할: 시간 안에 돌 수 있는 코스를 받아 시트에 보여 준다. 하루를 넘으면 날마다 하나씩 받는다.
 * 호출 예시: openCourseSheet(180, "2026-09-22")
 */
async function openCourseSheet(minutes = DEFAULT_COURSE_MINUTES, dateKey = getQuestReferenceDate(), theme = "") {
  if (!ensureSessionReady()) {
    return;
  }
  // 이 요청의 화면입니다. 응답이 오기 전에 시간을 바꾸거나 닫으면 다른 객체가 됩니다.
  // requestedDate는 고른 날이고, dateKey는 늦은 시간이라 내일로 넘어가면 달라지는 실제 출발일입니다.
  // days에는 날마다의 코스가 있고, course·stops·times·dateKey는 지금 보고 있는 날의 값입니다.
  const view = {
    minutes, theme, requestedDate: dateKey, dateKey, status: "loading", course: null, stops: [], times: [], days: [], day: 0,
  };
  state.courseSheet = view;
  renderCourseSheet();

  try {
    const days = [];
    for (let index = 0; index < Math.ceil(minutes / DAY_COURSE_MINUTES); index += 1) {
      // 앞날의 출발일이 내일로 밀렸으면 다음 날도 함께 밀립니다.
      const date = index === 0 ? dateKey : shiftDateKey(days[0].dateKey, index);
      // 앞날에 넣은 곳을 빼고 다음 날을 만들어야 해서 차례로 부릅니다.
      days.push(await fetchCourseDay(Math.min(minutes, DAY_COURSE_MINUTES), date, days.flatMap((day) => day.stops), theme));
      if (state.courseSheet !== view) {
        return;
      }
    }
    Object.assign(view, days[0], { days, status: "ready" });
  } catch (error) {
    view.status = "failed";
  }
  if (state.courseSheet === view) {
    renderCourseSheet();
  }
}

/**
 * 입력: 코스 시트 상태.
 * 출력: 계획에 담는 버튼의 글자.
 * 역할: 어느 날 계획에 들어가는지, 며칠을 한 번에 담는지 알린다.
 * 호출 예시: getCourseSaveLabel(state.courseSheet)
 */
function getCourseSaveLabel({ days, dateKey }) {
  return days.length > 1
    ? message("{count}일 일정에 모두 넣기", { count: days.length })
    : message("{day} 일정에 넣기", { day: formatDayName(dateKey) });
}

/**
 * 입력: 하루 코스 { dateKey, stops }, 저장된 날짜별 계획.
 * 출력: 그날 계획에 더할 항목 배열.
 * 역할: 머무는 시간, 끼니와 간식 표시를 함께 담고, 쉬어 가는 시간은 그다음 장소 앞에 넣는다. 이미 담은 곳은 쉬는 시간까지 뺀다.
 * 호출 예시: createCoursePlanItems(state.courseSheet.days[0], state.dayPlans)
 */
function createCoursePlanItems({ dateKey, stops }, plans) {
  const { items } = getDayPlan(plans, dateKey);
  return stops.filter(({ quest }) => !items.some((item) => isSamePlace(item, quest))).flatMap(({ quest, leg }) => [
    ...(leg.restBeforeMinutes > 0 ? [createBreakItem("rest", leg.restBeforeMinutes, `rest:${quest.instanceId}`)] : []),
    toPlanItem({ ...quest, estimatedMinutes: leg.stayMinutes || quest.estimatedMinutes, slot: leg.slot || "" }),
  ]);
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 반나절 코스 시트를 현재 상태대로 그린다. 상세를 보러 간 동안에는 숨긴다.
 * 호출 예시: renderCourseSheet()
 */
function renderCourseSheet() {
  const sheet = select("#course-sheet");
  if (!sheet) {
    return;
  }
  if (!state.courseSheet || state.returnToCourse) {
    sheet.hidden = true;
    sheet.replaceChildren();
    return;
  }
  openSheetPanel(sheet, "추천 코스", "course-sheet-title", createCourseBody({
    view: state.courseSheet,
    t: message,
    locale: getLanguageMeta(state.uiLanguage).locale,
    formatDuration,
    saveLabel: getCourseSaveLabel(state.courseSheet),
    onMinutes: (minutes) => openCourseSheet(minutes, state.courseSheet.requestedDate, state.courseSheet.theme),
    onTheme: (theme) => openCourseSheet(state.courseSheet.minutes, state.courseSheet.requestedDate, theme),
    onDay: (day) => {
      Object.assign(state.courseSheet, state.courseSheet.days[day], { day });
      renderCourseSheet();
    },
    onShare: () => sharePlan(state.courseSheet.dateKey, state.courseSheet.stops.map(({ quest }, index) => ({
      ...quest, time: state.courseSheet.times[index],
    }))),
    onOpenQuest: (instanceId) => {
      state.returnToCourse = true;
      renderCourseSheet();
      openQuestSheet(instanceId);
    },
    onSave: () => {
      const { days } = state.courseSheet;
      const [{ dateKey }] = days;
      saveDayPlans(days.reduce((plans, day) => addPlanItems(plans, day.dateKey, createCoursePlanItems(day, plans)), state.dayPlans));
      closeCourseSheet();
      selectTodayDate(dateKey);
      state.todayMode = "list";
      renderToday();
      setActiveView("today");
    },
  }), closeCourseSheet);
  // 옆으로 넘겨 고른 테마가 다시 그린 뒤에도 보이게 합니다.
  const pickedTheme = sheet.querySelector(".course-theme[aria-pressed='true']");
  if (pickedTheme) {
    pickedTheme.parentElement.scrollLeft = pickedTheme.offsetLeft - pickedTheme.parentElement.offsetLeft - pickedTheme.offsetWidth;
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 반나절 코스 시트를 닫는다.
 * 호출 예시: closeCourseSheet()
 */
function closeCourseSheet() {
  state.courseSheet = null;
  state.returnToCourse = false;
  renderCourseSheet();
  // 취향 조사 뒤 바로 코스가 열려 미뤄 둔 화면 안내를 이어서 보여 줍니다.
  maybeShowViewTutorial(state.activeView);
}

/* ──────────────────────────────────────────────
   취향 조사: 처음 시작할 때 한 번 묻고, 답으로 추천 코스를 엽니다
   ────────────────────────────────────────────── */

/**
 * 입력: 없음.
 * 출력: 취향을 아직 묻지 않은 계정인지 여부.
 * 역할: 서버에 저장된 설정 여부로 판단해 다른 기기에서 로그인해도 다시 묻지 않는다.
 * 호출 예시: if (needsTasteSurvey()) openTasteSurvey()
 */
function needsTasteSurvey() {
  return state.userLoadState === "ready" && !state.preference.isConfigured;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 로그인이나 닉네임 설정이 끝나 화면이 열리면 취향 조사를, 이미 답했으면 화면 안내를 띄운다.
 * 호출 예시: continueFirstVisit()
 */
function continueFirstVisit() {
  if (!state.areViewsOpen || !state.accessToken || state.tasteSurvey) {
    return;
  }
  if (needsTasteSurvey()) {
    openTasteSurvey();
    return;
  }
  maybeShowViewTutorial(state.activeView);
  maybeShowEventPopup();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 저장된 답을 미리 골라 둔 채 첫 질문을 연다. 마이페이지에서 다시 고를 때도 쓴다.
 * 호출 예시: openTasteSurvey()
 */
function openTasteSurvey() {
  const { traveler = {} } = state.preference;
  state.tasteSurvey = {
    step: 0,
    isFirst: !state.preference.isConfigured,
    styles: getSavedStyles(state.preference),
    transport: traveler.transport || "",
    maxTravelMinutes: traveler.maxTravelMinutes || 0,
    ageGroup: traveler.ageGroup || "",
    needs: [...(traveler.needs || [])],
    // 처음에는 서버 기본값을 고른 것처럼 보이지 않게 비워 둡니다.
    pace: state.preference.isConfigured ? state.preference.pace : "",
    isSaving: false,
    error: "",
  };
  renderTasteSurvey();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 취향 조사 화면을 현재 질문대로 그린다.
 * 호출 예시: renderTasteSurvey()
 */
function renderTasteSurvey() {
  const layer = select("#taste-survey");
  const survey = state.tasteSurvey;
  if (!layer) {
    return;
  }
  layer.hidden = !survey;
  if (!survey) {
    layer.replaceChildren();
    return;
  }
  const panel = createTasteSurvey({
    survey,
    t: message,
    onToggle: (field, code) => {
      const isPicked = !survey[field].includes(code);
      survey[field] = isPicked ? [...survey[field], code] : survey[field].filter((picked) => picked !== code);
      return isPicked;
    },
    onPick: (field, value) => {
      survey[field] = value;
      // 이동 방법은 이동 시간과 함께 묻고, 나머지는 누르면 바로 다음으로 넘어갑니다.
      if (field === "ageGroup" || field === "pace") {
        moveTasteSurvey(survey.step + 1);
      }
    },
    onMinutes: (minutes) => saveTasteSurvey(getTasteAnswers(survey), minutes),
    onStep: moveTasteSurvey,
    onSkip: skipTasteSurvey,
  });
  layer.replaceChildren(panel);
  layer.scrollTop = 0;
  trapFocus(panel);
  // 시작 화면이 위에 떠 있으면 그 화면의 초점을 빼앗지 않습니다.
  if (select("#start-screen")?.hidden !== false) {
    panel.querySelector("#taste-survey-title").focus({ preventScroll: true });
  }
}

/**
 * 입력: 옮겨 갈 질문 번호(0부터).
 * 출력: 없음.
 * 역할: 고른 답을 둔 채 앞뒤 질문으로 옮긴다.
 * 호출 예시: moveTasteSurvey(1)
 */
function moveTasteSurvey(step) {
  state.tasteSurvey.step = step;
  state.tasteSurvey.error = "";
  renderTasteSurvey();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 저장하지 않고 취향 조사 화면을 닫는다.
 * 호출 예시: closeTasteSurvey()
 */
function closeTasteSurvey() {
  state.tasteSurvey = null;
  renderTasteSurvey();
}

/**
 * 입력: 없음.
 * 출력: 저장 Promise.
 * 역할: 처음이면 답하지 않기로 한 것도 저장해 다시 묻지 않고, 다시 고르던 중이면 기존 답을 그대로 둔다.
 * 호출 예시: skipTasteSurvey()
 */
async function skipTasteSurvey() {
  if (!state.tasteSurvey.isFirst) {
    closeTasteSurvey();
    return;
  }
  const isCurrentSession = captureSession();
  closeTasteSurvey();
  state.preference.isConfigured = true;
  maybeShowViewTutorial(state.activeView);
  try {
    const payload = await fetchJson("/api/me/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categories: [] }),
    });
    if (isCurrentSession()) {
      state.preference = normalizePreference(payload);
    }
  } catch (error) {
    // 저장하지 못하면 다음에 앱을 열 때 한 번 더 묻습니다.
  }
}

/**
 * 입력: 조사 화면 상태.
 * 출력: 서버에 저장할 { categories, pace, traveler }.
 * 역할: 화면 상태와 저장 형식을 잇는다. 속도를 고르지 않았으면 빼서 저장된 값을 그대로 둔다.
 * 호출 예시: saveTasteSurvey(getTasteAnswers(state.tasteSurvey), 240)
 */
function getTasteAnswers({ styles, transport, maxTravelMinutes, ageGroup, needs, pace }) {
  return {
    categories: getStyleCategories(styles),
    ...(pace ? { pace } : {}),
    traveler: { styles, transport, maxTravelMinutes, ageGroup, needs },
  };
}

/**
 * 입력: 저장할 답과 머무는 시간(분).
 * 출력: 저장과 코스 열기 Promise.
 * 역할: 답을 계정에 저장한 뒤 그 취향으로 만든 코스를 열고, 홈 추천도 새 취향으로 다시 받는다.
 * 호출 예시: await saveTasteSurvey({ categories: ["nature"], pace: "보통" }, 240)
 */
async function saveTasteSurvey(answers, minutes) {
  const survey = state.tasteSurvey;
  const isCurrentSession = captureSession();
  survey.isSaving = true;
  survey.error = "";
  renderTasteSurvey();
  try {
    const payload = await fetchJson("/api/me/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(answers),
    });
    if (!isCurrentSession() || state.tasteSurvey !== survey) {
      return;
    }
    state.requestVersions.preference += 1;
    state.preference = normalizePreference(payload);
    state.interestDraft = [...state.preference.categories];
  } catch (error) {
    if (isCurrentSession() && state.tasteSurvey === survey) {
      survey.isSaving = false;
      survey.error = "답을 저장하지 못했어요. 다시 눌러 주세요.";
      renderTasteSurvey();
    }
    return;
  }
  closeTasteSurvey();
  renderAccountPanel();
  openCourseSheet(minutes);
  await loadRecommendations();
  if (isCurrentSession()) {
    renderAll();
  }
}

/**
 * 입력: 날짜 키와 갈 곳 목록(추천 항목이나 계획 항목. time과 memo가 있으면 함께 보낸다).
 * 출력: 공유 Promise.
 * 역할: 계획을 일행에게 보낸다. 공유 기능이 없으면 복사하고 결과를 알린다.
 * 호출 예시: await sharePlan("2026-12-27", items)
 */
async function sharePlan(dateKey, items) {
  const title = message("대전 여행 {date} 계획", { date: formatContextDate(dateKey) });
  const text = buildPlanText({
    title,
    stops: items.map((item) => ({
      time: item.time, name: item.placeName, koreanName: item.placeNameKo, address: item.roadAddress, note: item.memo,
    })),
    url: window.location.origin,
  });
  const result = await sharePlanText(title, text);
  if (result === "copied") {
    updateSystemStatus(true, "계획을 복사했어요. 메신저에 붙여 넣어 보내세요.");
  } else if (result === "failed") {
    updateSystemStatus(false, "계획을 보내지 못했어요. 다시 시도해주세요.");
  }
}

/* ──────────────────────────────────────────────
   가고 싶은 곳: 하트로 저장, 일정에 넣기
   ────────────────────────────────────────────── */

/**
 * 입력: "YYYY-MM-DD" 날짜.
 * 출력: "오늘", "내일" 또는 "12월 27일" 같은 이름.
 * 역할: 가까운 날은 날짜를 세지 않고 알아듣게 한다.
 * 호출 예시: formatDayName("2026-12-24") === "내일"
 */
function formatDayName(dateKey) {
  const todayKey = toKstDateKey(new Date());
  if (dateKey === todayKey) {
    return message("오늘");
  }
  return dateKey === shiftDateKey(todayKey, 1) ? message("내일") : formatContextDate(dateKey);
}

/**
 * 입력: 저장한 곳이나 계획 항목.
 * 출력: 지금 화면 언어로 받은 같은 장소. 없으면 입력 그대로.
 * 역할: 저장할 때의 이름 대신 지금 언어의 이름과 퀘스트 정보를 쓴다.
 * 호출 예시: const place = getLivePlace(savedPlace)
 */
function getLivePlace(place) {
  return [...state.recommendations, ...state.mapPlaces].find((item) => isSamePlace(item, place)) || place;
}

/**
 * 입력: 장소, 고른 카테고리 목록.
 * 출력: 고른 것 가운데 하나이면 true. 고른 것이 없으면 늘 true.
 * 역할: 지도, 저장한 곳, 장소 넣기에서 카테고리를 여러 개 골라도 같은 규칙으로 가린다.
 * 호출 예시: places.filter((place) => isInCategories(place, ["bread", "market"]))
 */
function isInCategories(place, categories) {
  return categories.length === 0 || categories.includes(place.category);
}

/**
 * 입력: 고른 값 목록, 누른 값.
 * 출력: 새 목록. 없던 값이면 더하고, 있던 값이면 뺀다.
 * 역할: 여러 개를 고르는 단추가 같은 방식으로 켜지고 꺼지게 한다.
 * 호출 예시: toggleItem(["walk"], "ride") // ["walk", "ride"]
 */
function toggleItem(items, item) {
  return items.includes(item) ? items.filter((known) => known !== item) : [...items, item];
}

/**
 * 입력: 없음.
 * 출력: 홈 지도와 카드에 놓을 장소. 저장한 곳만 보는 중이면 저장한 곳 가운데 고른 카테고리다.
 * 역할: 지도와 카드가 같은 목록을 쓰게 한다.
 * 호출 예시: renderMockMapView(canvas, getHomePlaces())
 */
function getHomePlaces() {
  return state.isSavedOnly
    ? state.savedPlaces.map(getLivePlace).filter((place) => isInCategories(place, state.selectedCategories))
    : state.recommendations;
}

/**
 * 입력: 장소.
 * 출력: 하트 저장 단추.
 * 역할: 어느 화면에서 눌러도 같은 목록에 저장되게 한다.
 * 호출 예시: card.append(createPlaceSaveButton(quest))
 */
function createPlaceSaveButton(place) {
  return createSaveButton({ place, isSaved: isPlaceSaved(state.savedPlaces, place), t: message, onToggle: togglePlaceSaved });
}

/**
 * 입력: 새 저장 목록.
 * 출력: 없음.
 * 역할: 저장한 곳을 기기에 남기고, 화면에 나와 있는 하트를 모두 맞춘다.
 * 호출 예시: setSavedPlaces(toggleSavedPlace(state.savedPlaces, place))
 */
function setSavedPlaces(nextPlaces) {
  state.savedPlaces = nextPlaces;
  writeStorageValue(SAVED_PLACES_KEY, JSON.stringify(nextPlaces));
  document.querySelectorAll(".save-button").forEach((button) => {
    updateSaveButton(button, isPlaceSaved(nextPlaces, button.placeRef), message);
  });
  if (state.isSavedOnly) {
    renderMapView();
  }
  renderToday();
}

/**
 * 입력: 장소.
 * 출력: 없음.
 * 역할: 저장하면 바로 일정에 넣을 수 있게, 저장을 취소하면 되돌릴 수 있게 알림에 단추를 둔다.
 * 호출 예시: togglePlaceSaved(quest)
 */
function togglePlaceSaved(place) {
  const previous = state.savedPlaces;
  setSavedPlaces(toggleSavedPlace(previous, place));
  void locateEventPlace(place);
  if (state.savedPlaces.length < previous.length) {
    updateSystemStatus(true, "저장을 취소했어요.", { label: "되돌리기", onClick: () => setSavedPlaces(previous) });
    return;
  }
  const isPlanned = findPlanDates(state.dayPlans, place).some((key) => key >= toKstDateKey(new Date()));
  updateSystemStatus(true, "가고 싶은 곳에 저장했어요.", isPlanned
    ? { label: "저장한 곳 보기", onClick: openSavedPlaces }
    : { label: "일정에 넣기", onClick: () => openDayPicker(place) });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: "오늘" 탭의 저장한 곳 목록을 연다.
 * 호출 예시: openSavedPlaces()
 */
function openSavedPlaces() {
  closeQuestSheet();
  closePlaceDetailSheet();
  closeEventSheet();
  state.todayMode = "saved";
  setActiveView("today");
  renderToday();
}

/**
 * 입력: 저장한 곳만 볼지 여부.
 * 출력: 없음.
 * 역할: 홈 지도와 카드를 저장한 곳만 남기고, 모두 보이게 지도를 맞춘다.
 * 호출 예시: showSavedOnMap(true)
 */
function showSavedOnMap(isSavedOnly) {
  state.isSavedOnly = isSavedOnly;
  setActiveView("home");
  renderQuestsControls();
  renderMapView();
  select("#home-recommendation-list").scrollLeft = 0;
  const located = getHomePlaces().filter((place) => Number.isFinite(place.placeLatitude));
  if (isSavedOnly && located.length > 0 && state.naverMapInstance && hasNaverMaps()) {
    const points = located.map((place) => new window.naver.maps.LatLng(place.placeLatitude, place.placeLongitude));
    // 한 곳뿐이면 범위에 맞추는 대신 지금 배율로 가운데에 둡니다. 끝까지 확대되는 것을 막습니다.
    if (points.length === 1) {
      state.naverMapInstance.setCenter(points[0]);
      return;
    }
    const bounds = new window.naver.maps.LatLngBounds(points[0], points[0]);
    points.forEach((point) => bounds.extend(point));
    // 지도 위아래에 겹쳐 놓은 단추와 카드만큼 비웁니다.
    state.naverMapInstance.fitBounds(bounds, { top: 160, right: 60, bottom: 150, left: 40 });
  }
}

/**
 * 입력: 새 날짜별 계획, 알림 문장.
 * 출력: 없음.
 * 역할: 빼거나 옮긴 뒤 실수였으면 바로 되돌리게 한다.
 * 호출 예시: savePlansWithUndo(removePlanItem(state.dayPlans, dateKey, id), "일정에서 뺐어요.")
 */
function savePlansWithUndo(nextPlans, text) {
  const previous = state.dayPlans;
  saveDayPlans(nextPlans);
  updateSystemStatus(true, text, { label: "되돌리기", onClick: () => saveDayPlans(previous) });
}

/**
 * 입력: 날짜 키.
 * 출력: 그날 담긴 곳의 수.
 * 역할: 날짜 단추가 몇 곳이 있는지 점으로 보여 주게 한다.
 * 호출 예시: countPlanItems("2026-12-24")
 */
function countPlanItems(dateKey) {
  return getDayPlan(state.dayPlans, dateKey).items.filter((item) => !isBreakItem(item)).length;
}

/**
 * 입력: 날짜 키.
 * 출력: 없음.
 * 역할: "오늘" 탭에서 그날 일정을 연다.
 * 호출 예시: openDayPlan("2026-12-24")
 */
function openDayPlan(dateKey) {
  closeQuestSheet();
  closePlaceDetailSheet();
  closeEventSheet();
  selectTodayDate(dateKey);
  state.todayMode = "list";
  setActiveView("today");
  renderToday();
}

/**
 * 입력: 장소나 계획 항목, 옮기는 중이면 지금 들어 있는 날짜.
 * 출력: 없음.
 * 역할: 날짜를 골라 장소를 넣는다. 옮기는 중이면 원래 날에서 뺀다. 이미 있는 날을 누르면 그날에서 뺀다.
 * 호출 예시: openDayPicker(quest); openDayPicker(item, "2026-12-23")
 */
function openDayPicker(place, movingFrom = "") {
  state.planSheetsReturnFocus = document.activeElement;
  updateSystemStatus(true);
  const pickedDays = movingFrom ? [movingFrom] : findPlanDates(state.dayPlans, place);
  const onPick = (dateKey) => {
    closeDayPicker();
    const day = formatDayName(dateKey);
    if (movingFrom) {
      if (dateKey !== movingFrom) {
        savePlansWithUndo(
          movePlanItems(state.dayPlans, movingFrom, [place.instanceId], dateKey), message("{day} 일정으로 옮겼어요.", { day }));
      }
      return;
    }
    const planned = getDayPlan(state.dayPlans, dateKey).items.find((item) => isSamePlace(item, place));
    if (planned) {
      savePlansWithUndo(removePlanItem(state.dayPlans, dateKey, planned.instanceId), message("{day} 일정에서 뺐어요.", { day }));
      return;
    }
    saveDayPlans(addPlanItems(state.dayPlans, dateKey, [toPlanItem(place)]));
    void locateEventPlace(place);
    updateSystemStatus(true, message("{day} 일정에 넣었어요.", { day }), { label: "일정 보기", onClick: () => openDayPlan(dateKey) });
  };
  openSheetPanel(select("#day-picker-sheet"), movingFrom ? "언제로 옮길까요?" : "언제 갈까요?", "day-picker-title", createDayPicker({
    note: movingFrom || pickedDays.length === 0
      ? getLivePlace(place).placeName
      : message("{place} · 고른 날을 다시 누르면 빠져요.", { place: getLivePlace(place).placeName }),
    todayKey: toKstDateKey(new Date()), pickedDays, countOf: countPlanItems,
    from: place.availableUntil ? place.availableFrom : "", until: place.availableFrom ? place.availableUntil : "",
    locale: getLanguageMeta(state.uiLanguage).locale, t: message, onPick,
  }), closeDayPicker);
}

/**
 * 입력: 시트 선택자.
 * 출력: 없음.
 * 역할: 장소 넣기와 날짜 고르기 시트를 비우고, 시트를 연 단추로 초점을 돌려준다.
 * 호출 예시: closePlanningSheet("#day-picker-sheet")
 */
function closePlanningSheet(selector) {
  const sheet = select(selector);
  if (!sheet || sheet.hidden) {
    return;
  }
  sheet.hidden = true;
  sheet.replaceChildren();
  if (state.planSheetsReturnFocus?.isConnected) {
    state.planSheetsReturnFocus.focus({ preventScroll: true });
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 날짜 고르기 시트를 닫는다.
 * 호출 예시: closeDayPicker()
 */
function closeDayPicker() {
  closePlanningSheet("#day-picker-sheet");
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 장소 넣기 시트를 닫는다.
 * 호출 예시: closePlacePicker()
 */
function closePlacePicker() {
  state.refreshPlacePicker = null;
  closePlanningSheet("#place-picker-sheet");
}

/**
 * 입력: 날짜 키.
 * 출력: { point, name }. 그날 마지막 장소이고, 없으면 지금 보는 위치(name은 "").
 * 역할: 다음에 넣을 곳을 어디에서 가까운 순서로 보여 줄지 정한다.
 * 호출 예시: const { point } = getPickerAnchor(dateKey)
 */
function getPickerAnchor(dateKey) {
  const last = getDayPlan(state.dayPlans, dateKey).items.filter((item) => Number.isFinite(item.placeLatitude)).at(-1);
  const { lat, lng } = getRecommendationLocation();
  return last
    ? { point: { latitude: last.placeLatitude, longitude: last.placeLongitude }, name: getLivePlace(last).placeName }
    : { point: { latitude: lat, longitude: lng }, name: "" };
}

/**
 * 입력: 장소, 출발하는 곳의 좌표.
 * 출력: "음식 · 걸어서 약 5분" 같은 한 줄.
 * 역할: 이름만으로 모르는 곳도 무엇을 하는 곳이고 얼마나 먼지 알게 한다.
 * 호출 예시: describePlace(place, anchor.point)
 */
function describePlace(place, point) {
  return [
    // 행사는 종류보다 언제 여는지가 먼저 필요합니다.
    place.venue ? [...new Set([place.availableFrom, place.availableUntil])].map(formatContextDate).join(" ~ ") : getPlaceKindLabel(place),
    describeTrip(place, point),
  ].filter(Boolean).join(" · ");
}

/**
 * 입력: 장소, 출발하는 곳의 좌표.
 * 출력: "걸어서 약 5분" 같은 글. 장소의 좌표를 모르면 "".
 * 역할: 장소를 고르는 화면마다 거리를 같은 말로 알린다.
 * 호출 예시: describeTrip(place, { latitude: 36.33, longitude: 127.43 })
 */
function describeTrip(place, point) {
  if (!Number.isFinite(place.placeLatitude)) {
    return "";
  }
  const [, trip] = buildLegs([{ placeLatitude: point.latitude, placeLongitude: point.longitude }, place]);
  return trip
    ? message(LEG_STYLES[trip.mode].text, { minutes: trip.minutes })
    : "";
}

// 장소 넣기 시트에서 한 종류에 보여 줄 장소 수입니다.
const PICKER_LIMIT = 20;

/**
 * 입력: 날짜 키.
 * 출력: 없음.
 * 역할: 저장한 곳, 종류별 장소, 이름 검색, 직접 적기로 그날 일정을 채우는 시트를 연다.
 * 호출 예시: openPlacePicker("2026-12-24")
 */
function openPlacePicker(dateKey) {
  state.planSheetsReturnFocus = document.activeElement;
  updateSystemStatus(true);
  loadMapPlaces();
  const isPast = dateKey < toKstDateKey(new Date());
  const anchor = getPickerAnchor(dateKey);
  const allPlaces = () => (state.mapPlaces.length > 0 ? state.mapPlaces : state.recommendations);
  const distanceOf = (place) => straightMeters(anchor.point, { latitude: place.placeLatitude, longitude: place.placeLongitude });
  // 지난 날에 넣는 곳은 이미 다녀온 곳입니다.
  const add = (item) => saveDayPlans(addPlanItems(state.dayPlans, dateKey, [{ ...item, visited: isPast }]));
  const findPlanned = (place) => getDayPlan(state.dayPlans, dateKey).items.find((item) => isSamePlace(item, place));

  const listPlaces = ({ groups, query }) => {
    if (query) {
      const places = searchPlaces(allPlaces(), query).map(getLivePlace);
      if (places.length > 0) {
        return { places, note: "" };
      }
      const suggestions = suggestPlaces(allPlaces(), query).map(getLivePlace);
      return {
        places: suggestions,
        note: suggestions.length > 0 ? "혹시 이 장소를 찾으시나요?" : "관광지 목록에 없는 이름이에요. 그대로 적어 둘 수 있어요.",
      };
    }
    const categories = groups.filter((group) => group !== "saved");
    if (groups.includes("saved")) {
      // 아직 넣지 않은 곳을 앞에 둡니다.
      const saved = state.savedPlaces.map(getLivePlace).filter((place) => isInCategories(place, categories));
      return {
        places: [...saved.filter((place) => !findPlanned(place)), ...saved.filter(findPlanned)],
        note: saved.length > 0 ? "" : state.savedPlaces.length > 0
          ? "저장한 곳 가운데 고른 종류가 없어요."
          : "아직 저장한 곳이 없어요. 마음에 드는 곳의 하트를 눌러 보세요.",
      };
    }
    const places = allPlaces().filter((place) => (categories.length > 0 ? isInCategories(place, categories) : place.placeKind !== "stay"))
      .sort((left, right) => distanceOf(left) - distanceOf(right)).slice(0, PICKER_LIMIT).map(getLivePlace);
    return {
      places,
      note: places.length === 0
        ? "이 종류의 장소를 찾지 못했어요."
        : anchor.name ? message("{place}에서 가까운 순서예요.", { place: anchor.name }) : "가까운 순서예요.",
    };
  };

  const picker = createPlacePicker({
    categories: CATEGORY_ORDER.map((key) => ({ key, label: CATEGORY_TILE_LABELS[key] || CATEGORY_LABELS[key] })),
    hasSaved: state.savedPlaces.length > 0,
    listPlaces,
    findMore: searchAddress,
    countAdded: () => countPlanItems(dateKey),
    isAdded: (place) => Boolean(findPlanned(place)),
    onToggle: (place) => {
      const planned = findPlanned(place);
      if (planned) {
        saveDayPlans(removePlanItem(state.dayPlans, dateKey, planned.instanceId));
      } else {
        add(toPlanItem(place));
      }
    },
    onWrite: (text) => {
      add(createOwnPlanItem(text, createClientId("own")));
      updateSystemStatus(true, message("{day} 일정에 넣었어요.", { day: formatDayName(dateKey) }));
    },
    onDone: closePlacePicker,
    createThumb: (place) => createQuestThumb(place, "place-row__thumb"),
    describe: (place) => describePlace(place, anchor.point),
    t: message,
  });
  state.refreshPlacePicker = picker.refresh;
  openSheetPanel(
    select("#place-picker-sheet"),
    message(isPast ? "{day}에 다녀온 곳" : "{day} 일정에 넣기", { day: formatDayName(dateKey) }),
    "place-picker-title", picker.body, closePlacePicker,
  );
}

/**
 * 입력: 날짜 키.
 * 출력: 코스에 넣을 수 있는 [{ place, name }]. 그날 계획한 곳이 앞에, 저장만 한 곳이 뒤에 온다.
 * 역할: 계획과 저장한 곳을 합치고, 늦게 받은 이용 정보와 행사 운영 시간을 붙인다. 딸린 일정의 시간은 머무는 시간에 더한다.
 * 호출 예시: const candidates = getRouteCandidates("2026-12-24")
 */
function getRouteCandidates(dateKey) {
  const { groups } = groupPlanItems(getDayPlan(state.dayPlans, dateKey).items);
  const planned = groups.map((group) => ({ ...group[0], estimatedMinutes: group.reduce((total, item) => total + (item.estimatedMinutes || 0), 0) }));
  const { items } = getDayPlan(state.dayPlans, dateKey);
  const saved = state.savedPlaces.filter((place) => !items.some((item) => isSamePlace(item, place)));
  return [...planned, ...saved.map((place) => toPlanItem(getLivePlace(place)))].map((item) => {
    const live = getLivePlace(item);
    const event = state.events.find(({ placeContentId }) => placeContentId === (item.placeContentId || item.instanceId.replace(/^event:/, "")));
    return {
      place: { ...item, visitInfo: live.visitInfo || null, eventHours: event?.eventHours || item.eventHours || null },
      name: live.placeName,
    };
  });
}

// 저장한 곳이 많을 때 처음에 골라 두는 장소 수입니다. 하루에 무리 없이 도는 수입니다.
const ROUTE_START_COUNT = 6;

/**
 * 입력: 날짜 키, 어디서 열었는지("saved"는 저장한 곳, "plan"은 오늘 일정), 날짜를 바꾸기 전에 고른 장소 식별자(처음 열면 null).
 * 출력: 없음.
 * 역할: 저장한 곳이나 그날 일정을 도는 코스를 견주는 시트를 연다. 저장한 곳에서 열면 그날 돌 만큼만 미리 골라 둔다.
 * 호출 예시: openRoutePlanner("2026-12-24", "saved")
 */
function openRoutePlanner(dateKey, source, pickedBefore = null) {
  if (!state.routePlanner) {
    state.planSheetsReturnFocus = document.activeElement;
  }
  updateSystemStatus(true);
  loadMapPlaces();
  const { items } = getDayPlan(state.dayPlans, dateKey);
  const { done, head, groups } = groupPlanItems(items);
  const candidates = getRouteCandidates(dateKey);
  const lastDone = done.filter((item) => Number.isFinite(item.placeLatitude)).at(-1);
  const here = getHerePoint(candidates.map(({ place }) => place), dateKey);
  const start = here || (lastDone ? { latitude: lastDone.placeLatitude, longitude: lastDone.placeLongitude } : null);
  const planned = candidates.slice(0, groups.length).map(({ place }) => place);
  const saved = candidates.slice(groups.length).map(({ place }) => place).filter((place) => Number.isFinite(place.placeLatitude)
    && (!place.availableUntil || dateKey >= place.availableFrom && dateKey <= place.availableUntil));
  const anchor = start || (planned[0] ? { latitude: planned[0].placeLatitude, longitude: planned[0].placeLongitude } : null);
  // 날짜만 바꾸면 고른 곳은 그대로 두고, 그날 이미 계획한 곳을 더합니다.
  const extra = pickedBefore ? saved.filter(({ instanceId }) => pickedBefore.includes(instanceId))
    : source === "saved" ? pickNearby(saved, Math.max(0, ROUTE_START_COUNT - planned.length), anchor) : [];
  const picked = [...planned, ...extra].slice(0, MAX_ROUTE_PLACES);
  const todayKey = toKstDateKey(new Date());
  const planner = createRoutePlanner({
    dateKey, start, candidates, pickedIds: picked.map(({ instanceId }) => instanceId),
    startTime: toMinutes(getPlanStartTime(dateKey)) + head.reduce((total, item) => total + (item.estimatedMinutes || 0), 0),
    choice: parseRouteChoice(readStorageValue(ROUTE_CHOICE_KEY), state.preference?.traveler),
    traveler: state.preference?.traveler, comparesOrder: source === "plan",
    dayStrip: createDayStrip({
      days: listStripDays(dateKey, todayKey).filter((day) => day >= todayKey), selectedKey: dateKey, todayKey, countOf: countPlanItems,
      locale: getLanguageMeta(state.uiLanguage).locale, t: message, onPick: (day) => openRoutePlanner(day, source, planner.getPicked()),
    }),
    saveLabel: message("{day} 일정에 넣기", { day: formatDayName(dateKey) }),
    onChoice: (choice) => writeStorageValue(ROUTE_CHOICE_KEY, JSON.stringify(choice)),
    onSave: (course) => {
      const routed = toRouteItems(course, here ? "" : lastDone?.instanceId || "");
      closeRoutePlanner();
      selectTodayDate(dateKey);
      state.todayMode = "list";
      savePlansWithUndo(
        updateDayPlan(state.dayPlans, dateKey, { items: applyRoute(getDayPlan(state.dayPlans, dateKey).items, routed) }),
        message("{day} 일정을 코스 순서로 놓았어요.", { day: formatDayName(dateKey) }),
      );
    },
    formatDistance, locale: getLanguageMeta(state.uiLanguage).locale, t: message,
  });
  state.routePlanner = { dateKey, refresh: planner.refresh };
  openSheetPanel(select("#route-planner-sheet"), "코스 고르기", "route-planner-title", planner.body, closeRoutePlanner);
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 장소 이용 정보나 행사 운영 시간이 늦게 오면 열려 있는 코스를 다시 계산한다.
 * 호출 예시: refreshRoutePlanner()
 */
function refreshRoutePlanner() {
  state.routePlanner?.refresh(getRouteCandidates(state.routePlanner.dateKey));
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 코스 고르기를 닫고 열었던 단추로 돌아간다.
 * 호출 예시: closeRoutePlanner()
 */
function closeRoutePlanner() {
  state.routePlanner = null;
  closePlanningSheet("#route-planner-sheet");
}

/**
 * 입력: 보고 있는 날짜.
 * 출력: 없음.
 * 역할: 저장한 곳만 모아 보여 주고, 보고 있는 날 일정에 바로 넣게 한다. 지난 날을 보고 있으면 오늘에 넣는다.
 * 호출 예시: renderSavedPane("2026-12-24")
 */
function renderSavedPane(viewDate) {
  const pane = select("#today-saved-pane");
  const todayKey = toKstDateKey(new Date());
  const dateKey = viewDate < todayKey ? todayKey : viewDate;
  const saved = state.savedPlaces.map(getLivePlace);
  if (saved.length === 0) {
    const empty = createElement("div", "saved-pane__empty");
    empty.append(
      createSign("heart-empty"),
      createElement("strong", "", "가고 싶은 곳을 모아 보세요"),
      createElement("p", "", "마음에 드는 곳의 하트를 누르면 여기에 모여요."),
      createSignButton("map", "지도에서 고르기", () => showSavedOnMap(false), "px-button px-button--primary"),
      createSignButton("flag", "퀘스트에서 고르기", () => openQuestSegment("find")),
    );
    pane.replaceChildren(empty);
    return;
  }

  const categories = CATEGORY_ORDER.filter((key) => saved.some((place) => place.category === key));
  // 마지막 한 곳을 지워 없어진 종류가 골라진 채로 남지 않게 합니다.
  state.savedCategories = state.savedCategories.filter((category) => categories.includes(category));
  const head = createElement("div", "saved-pane__head");
  head.append(
    createElement("p", "", message("넣기를 누르면 {day} 일정에 들어가요.", { day: formatDayName(dateKey) })),
    createSignButton("map", "지도에서 보기", () => showSavedOnMap(true)),
  );
  const parts = [head];
  if (saved.length > 1) {
    parts.unshift(createSignButton("course", "저장한 곳으로 코스 짜기", () => openRoutePlanner(dateKey, "saved"), "px-button px-button--primary saved-pane__route"));
  }
  // 종류가 하나뿐이면 고를 것이 없습니다.
  if (categories.length > 1) {
    const tiles = createElement("div", "category-tiles category-tiles--row");
    tiles.setAttribute("role", "group");
    tiles.setAttribute("aria-label", "관광 카테고리 선택");
    tiles.append(...["all", ...categories].map((key) => {
      const tile = createCategoryTile(key, CATEGORY_TILE_LABELS[key] || CATEGORY_LABELS[key]);
      tile.setAttribute("aria-pressed", String(key === "all" ? state.savedCategories.length === 0 : state.savedCategories.includes(key)));
      tile.addEventListener("click", () => {
        state.savedCategories = key === "all" ? [] : toggleItem(state.savedCategories, key);
        renderSavedPane(viewDate);
      });
      return tile;
    }));
    parts.push(tiles);
  }

  const { lat, lng } = getRecommendationLocation();
  const list = createElement("div", "saved-pane__list");
  list.append(...saved.filter((place) => isInCategories(place, state.savedCategories)).map((place) => {
    const planned = getDayPlan(state.dayPlans, dateKey).items.find((item) => isSamePlace(item, place));
    return createPlaceRow({
      name: place.placeName,
      thumb: createQuestThumb(place, "place-row__thumb"),
      detail: describePlace(place, { latitude: lat, longitude: lng }),
      onOpen: () => openMapPlace(place),
      buttons: [
        createAddButton({
          name: place.placeName, isAdded: Boolean(planned), t: message,
          onClick: () => (planned
            ? savePlansWithUndo(removePlanItem(state.dayPlans, dateKey, planned.instanceId), message("{day} 일정에서 뺐어요.", { day: formatDayName(dateKey) }))
            : saveDayPlans(addPlanItems(state.dayPlans, dateKey, [toPlanItem(place)]))),
        }),
        createPlaceSaveButton(place),
      ],
    });
  }));
  pane.replaceChildren(...parts, list);
}

/* ──────────────────────────────────────────────
   오늘의 계획: 미리 담으면 계획, 다녀와서 체크하면 기록
   ────────────────────────────────────────────── */

/**
 * 입력: 없음.
 * 출력: "오늘" 탭에서 보고 있는 날짜 키.
 * 역할: 날짜를 고르지 않았으면 항상 한국의 오늘을 보게 한다.
 * 호출 예시: const dateKey = getTodayViewDate()
 */
function getTodayViewDate() {
  return state.todayViewDate || toKstDateKey(new Date());
}

/**
 * 입력: 없음.
 * 출력: 한국 시각 "HH:MM".
 * 역할: 다녀왔다고 체크한 시각을 적는다.
 * 호출 예시: getKstTime() === "14:20"
 */
function getKstTime() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(11, 16);
}

/**
 * 입력: 완료한 추천 항목.
 * 출력: 없음.
 * 역할: 퀘스트를 완료하면 계획에 있었든 없었든 오늘 다녀온 곳으로 남긴다.
 * 호출 예시: recordTodayVisit(quest)
 */
function recordTodayVisit(quest) {
  const todayKey = toKstDateKey(new Date());
  const plans = addPlanItems(state.dayPlans, todayKey, [toPlanItem(quest)]);
  const { instanceId } = getDayPlan(plans, todayKey).items.find((item) => isSamePlace(item, quest));
  saveDayPlans(updatePlanItem(plans, todayKey, instanceId, { visited: true, visitedAt: getKstTime() }));
}

/**
 * 입력: 날짜 키.
 * 출력: 없음.
 * 역할: "오늘" 탭에서 볼 날짜를 바꾸고, 앞 날짜에서 펼치거나 고치던 상태를 지운다.
 * 호출 예시: selectTodayDate("2026-12-24")
 */
function selectTodayDate(dateKey) {
  state.todayViewDate = dateKey;
  state.isTodayEditing = false;
  state.todayOpenId = "";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: "오늘" 탭의 보기 전환, 장소 추가, 순서 정리, 하루 메모 동작을 한 번만 연결한다.
 * 호출 예시: bindTodayEvents()
 */
function bindTodayEvents() {
  document.querySelectorAll("[data-today-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      state.todayMode = button.dataset.todayMode;
      renderToday();
    });
  });
  select("#today-date-toggle")?.addEventListener("click", () => {
    state.isTodayDateOpen = !state.isTodayDateOpen;
    renderToday();
  });
  select("#today-edit")?.addEventListener("click", () => {
    state.isTodayEditing = !state.isTodayEditing;
    renderToday();
  });

  ["#today-pick", "#today-append"].forEach((selector) => {
    select(selector)?.addEventListener("click", () => openPlacePicker(getTodayViewDate()));
  });
  select("#today-sort")?.addEventListener("click", () => {
    openRoutePlanner(getTodayViewDate(), "plan");
  });

  select("#today-note")?.addEventListener("change", (event) => {
    saveDayPlans(updateDayPlan(state.dayPlans, getTodayViewDate(), { note: event.target.value.trim() }));
  });

  todayRoute = createTodayRoute(select("#today-page"), prefersReducedMotion);
  todayMap = createRouteMap(select("#today-map"), prefersReducedMotion, async () => {
    if (!state.naverMapConfig.dynamicMapConfigured || !state.naverMapConfig.keyId || state.naverMapLoadState === "failed") {
      return false;
    }
    await loadNaverMapsSdk(state.naverMapConfig.keyId);
    return true;
  });
  select("#today-replay")?.addEventListener("click", () => todayRoute.replay());
  select("#today-share")?.addEventListener("click", () => {
    const dateKey = getTodayViewDate();
    const { items } = getDayPlan(state.dayPlans, dateKey);
    const { arrivals } = getTodaySchedule(items, dateKey);
    sharePlan(dateKey, items.map((item, index) => ({
      ...item, time: arrivals[index] || item.visitedAt,
      ...(isBreakItem(item) ? { placeName: message(getSlotLabel(item, arrivals[index])) } : {}),
    })));
  });
}

// 오늘 탭의 동선 연출입니다. bindTodayEvents()가 한 번 만듭니다.
let todayRoute = null;
// 오늘 탭의 지도입니다. bindTodayEvents()가 한 번 만듭니다.
let todayMap = null;

// 교통 상황이 바뀌므로 이 시간이 지난 택시 예상은 다시 받습니다. 서버 캐시와 같은 5분입니다.
const TRAVEL_ESTIMATE_TTL_MS = 5 * 60 * 1000;

/**
 * 입력: 하루 계획 항목.
 * 출력: 장소마다 앞 장소에서 오는 이동. 받아 둔 네이버 값이 있으면 그 값을 쓴다.
 * 역할: 동선의 줄과 합계가 같은 숫자를 쓰게 한다.
 * 호출 예시: const legs = getTodayLegs(items)
 */
function getTodayLegs(items) {
  return buildLegs(items).map((leg) => applyNaverEstimate(leg, state.travelEstimates[leg?.key]?.response));
}

/**
 * 입력: 날짜 키.
 * 출력: 계획을 시작하는 시각 "HH:MM".
 * 역할: 직접 고른 시각이 있으면 그때, 없으면 오늘은 지금부터, 앞으로 올 날은 아침 10시부터 움직인다고 본다.
 *       오늘 고른 시각이 이미 지났으면 지금부터로 본다.
 * 호출 예시: getPlanStartTime("2026-12-27") === "10:00"
 */
function getPlanStartTime(dateKey) {
  const { start } = getDayPlan(state.dayPlans, dateKey);
  if (dateKey !== toKstDateKey(new Date())) {
    return start || "10:00";
  }
  const now = getKstTime();
  return start > now ? start : now;
}

// 지금 위치가 일정에서 이보다 멀면(m) 아직 여행지에 오지 않은 것으로 보고 이동에 넣지 않습니다.
const HERE_LIMIT_METERS = 30000;

/**
 * 입력: 하루 계획 항목, 날짜.
 * 출력: 지금 위치 { latitude, longitude }. 위치를 모르거나, 오늘이 아니거나, 다음에 갈 곳에서 너무 멀면 null.
 * 역할: 다음에 갈 곳까지의 이동을 지금 서 있는 자리에서 잰다.
 * 호출 예시: const here = getHerePoint(items, dateKey)
 */
function getHerePoint(items, dateKey) {
  const next = items.find((item) => !item.visited && Number.isFinite(item.placeLatitude));
  if (dateKey !== toKstDateKey(new Date()) || !state.location.measured || !next) {
    return null;
  }
  const here = { latitude: state.location.lat, longitude: state.location.lng };
  return straightMeters(here, { latitude: next.placeLatitude, longitude: next.placeLongitude }) <= HERE_LIMIT_METERS ? here : null;
}

/**
 * 입력: 하루 계획 항목, 날짜.
 * 출력: { legs, nextLeg, arrivals, endTime }. nextLeg는 다음에 갈 곳까지의 이동이고 모르면 null.
 * 역할: 일정 줄, 합계, 홈 카드, 보내는 글이 같은 시각을 쓰게 한다.
 * 호출 예시: const { legs, arrivals } = getTodaySchedule(items, dateKey)
 */
function getTodaySchedule(items, dateKey) {
  const legs = getTodayLegs(items);
  const nextIndex = items.findIndex((item) => !item.visited);
  const here = getHerePoint(items, dateKey);
  const [, hereLeg] = here && nextIndex >= 0
    ? buildLegs([{ placeLatitude: here.latitude, placeLongitude: here.longitude }, items[nextIndex]]) : [];
  const nextLeg = hereLeg || legs[nextIndex] || null;
  const timedLegs = legs.map((leg, index) => (index === nextIndex ? nextLeg : leg));
  return { legs, nextLeg, ...getPlanTimes(items, timedLegs, getPlanStartTime(dateKey)) };
}

/**
 * 입력: 하루 계획 항목, 날짜.
 * 출력: 없음.
 * 역할: 끝나는 시각과 하루 이동 합계를 그린다. 지난 날은 실제로 무엇을 탔는지 모르므로 보여 주지 않는다.
 * 호출 예시: renderTodayTravel(items, "2026-12-23")
 */
function renderTodayTravel(items, dateKey) {
  const { legs, endTime } = getTodaySchedule(items, dateKey);
  renderTravelTotals(select("#today-travel"), {
    totals: dateKey < toKstDateKey(new Date()) ? null : sumLegs(legs),
    endTime,
    legs, formatDistance, locale: getLanguageMeta(state.uiLanguage).locale, t: message,
  });
}

/**
 * 입력: 하루 계획 항목, 날짜.
 * 출력: 지도 갱신 Promise.
 * 역할: 위치를 아는 장소만 방문 순서대로 지도에 넘긴다. 직접 적은 곳은 건너뛰고 앞뒤를 잇는다.
 * 호출 예시: await updateTodayMap(items, "2026-12-22")
 */
async function updateTodayMap(items, dateKey) {
  const located = items.filter((item) => Number.isFinite(item.placeLatitude) && Number.isFinite(item.placeLongitude));
  // 숨은 지도는 크기를 잴 수 없습니다. 지도로 보기를 고르면 다시 부릅니다.
  if (!todayMap || state.activeView !== "today" || state.todayMode !== "map") {
    return;
  }
  const isPast = dateKey < toKstDateKey(new Date());
  const names = located.map((item) => getLivePlace(item).placeName);
  const legs = getTodayLegs(located).slice(1);
  const nextIndex = isPast ? -1 : located.findIndex((item) => !item.visited);
  const { nextLeg, arrivals } = getTodaySchedule(items, dateKey);
  renderRouteStops(located, { names, nextIndex, times: located.map((item) => (isPast ? item.visitedAt : arrivals[items.indexOf(item)])) });
  const isRoadKnown = legs.some((leg) => leg.path.length > 2);
  select("#today-map-note").textContent = located.length < 2 ? "" : isRoadKnown
    ? "실선은 자동차 도로, 점선은 직선으로 이은 구간이에요."
    : "장소를 직선으로 이었어요. 실제 길과 달라요.";
  const nextTrip = located[nextIndex] === items.find((item) => !item.visited) ? nextLeg : legs[nextIndex - 1];
  await todayMap.update(located.length === 0 ? null : {
    key: [dateKey, ...located.map((item) => item.instanceId)].join("|"),
    stops: located.map((item, index) => ({
      point: { latitude: item.placeLatitude, longitude: item.placeLongitude }, name: names[index], isVisited: item.visited,
    })),
    legs: legs.map((leg, index) => ({
      path: leg.path,
      isRoad: leg.path.length > 2,
      distanceMeters: leg.distanceMeters,
      caption: `${names[index + 1]} · ${isPast
        ? message("약 {distance}", { distance: formatDistance(leg.distanceMeters) })
        : message(LEG_STYLES[leg.mode].text, { minutes: leg.minutes })}`,
    })),
    // 가만히 있을 때는 지금 가야 할 곳을 알립니다.
    idleCaption: nextIndex < 0 ? message("{count}곳", { count: located.length }) : [
      message("다음: {place}", { place: names[nextIndex] }),
      nextTrip && message(LEG_STYLES[nextTrip.mode].text, { minutes: nextTrip.minutes }),
    ].filter(Boolean).join(" · "),
  });
}

/**
 * 입력: 위치를 아는 계획 항목, { 화면 언어 이름, 다음에 갈 순서(없으면 -1), 도착하거나 다녀온 시각 }.
 * 출력: 없음.
 * 역할: 지도의 번호가 어디인지 아래 목록에서 바로 읽게 한다. 누르면 지도에서 그 번호의 이름을 보여 준다.
 * 호출 예시: renderRouteStops(located, { names, nextIndex: 1, times })
 */
function renderRouteStops(located, { names, nextIndex, times }) {
  select("#today-map-stops").replaceChildren(...located.map((item, index) => {
    const button = createElement("button", ["route-stops__stop", item.visited && "is-visited", index === nextIndex && "is-next"].filter(Boolean).join(" "));
    button.type = "button";
    button.append(
      createElement("i", "", String(index + 1)),
      createElement("strong", "", names[index]),
      createElement("span", "", item.visited ? message("다녀왔어요") : times[index] ? message("{time} 도착", { time: times[index] }) : ""),
    );
    button.addEventListener("click", () => {
      todayMap.point(index);
      select("#today-map").scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    });
    const row = createElement("li");
    row.append(button);
    return row;
  }));
}

/**
 * 입력: 하루 계획 항목.
 * 출력: 택시 예상 로드 Promise.
 * 역할: 차로 갈 구간만 네이버 값을 받아, 쓰던 글이나 연출을 끊지 않게 숫자만 바꾼다.
 *       실패하면 어림값을 그대로 둔다.
 * 호출 예시: loadTravelEstimates(items)
 */
async function loadTravelEstimates(items) {
  const isStale = (leg) => !(Date.now() - state.travelEstimates[leg.key]?.requestedAt < TRAVEL_ESTIMATE_TTL_MS);
  const legs = buildLegs(items).filter((leg) => leg?.mode === "taxi" && isStale(leg));
  if (!state.accessToken || legs.length === 0) {
    return;
  }
  await Promise.all(legs.map(async (leg) => {
    // 기다리는 동안 다시 그려도 같은 구간을 또 부르지 않게 먼저 적어 둡니다. 앞서 받은 값은 남겨 둡니다.
    const entry = { requestedAt: Date.now(), response: state.travelEstimates[leg.key]?.response };
    state.travelEstimates[leg.key] = entry;
    const query = new URLSearchParams({
      startLat: String(leg.from.latitude), startLng: String(leg.from.longitude),
      goalLat: String(leg.to.latitude), goalLng: String(leg.to.longitude),
    });
    try {
      entry.response = await fetchJson(`/api/naver-map/taxi-estimate?${query}`);
    } catch (error) {
      // 어림값을 계속 보여 줍니다.
    }
  }));

  // 기다리는 동안 날짜나 순서가 바뀌었을 수 있어 지금 보이는 계획으로 다시 맞춥니다.
  const dateKey = getTodayViewDate();
  if (dateKey < toKstDateKey(new Date())) {
    return;
  }
  const { items: shownItems } = getDayPlan(state.dayPlans, dateKey);
  const { legs: shownLegs, nextLeg, arrivals } = getTodaySchedule(shownItems, dateKey);
  const shownNext = shownItems.findIndex((item) => !item.visited);
  [...document.querySelectorAll("#today-list .today-row")].forEach((row) => {
    const index = shownItems.findIndex((item) => item.instanceId === row.dataset.instanceId);
    // 연출이 이 글을 쓰는 중일 수 있어, 값이 네이버로 바뀐 줄만 고칩니다.
    const leg = index === shownNext ? nextLeg : shownLegs[index];
    if (leg?.isNaver) {
      fillLegText(row.querySelector(".today-leg__text"), getLegOptions(shownItems[index], leg, index, false));
    }
    // 앞 구간의 시간이 바뀌면 뒤에 갈 곳의 도착 시각도 모두 달라집니다.
    if (shownItems[index]) {
      row.querySelector(".today-row__detail").replaceChildren(...getTodayDetail(shownItems[index], arrivals[index]));
    }
  });
  renderTodayTravel(shownItems, dateKey);
  await updateTodayMap(shownItems, dateKey);
}

/**
 * 입력: 계획 항목, 이동, 순서, 지난 날인지 여부.
 * 출력: 이동 글을 그리는 데 필요한 값.
 * 역할: 처음 그릴 때와 숫자만 바꿀 때 같은 표기를 쓴다.
 * 호출 예시: createLeg(getLegOptions(item, leg, 1, false))
 */
function getLegOptions(item, leg, index, isPast) {
  return { isBreak: isBreakItem(item), leg, index, isPast, formatDistance, locale: getLanguageMeta(state.uiLanguage).locale, t: message };
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 고른 날짜의 계획과 기록을 그린다. 글을 쓰는 중에는 다시 그려서 입력을 끊지 않는다.
 * 호출 예시: renderToday()
 */
function renderToday() {
  const list = select("#today-list");
  if (!list || list.contains(document.activeElement) && document.activeElement.matches("input")) {
    return;
  }
  const dateKey = getTodayViewDate();
  const todayKey = toKstDateKey(new Date());
  const isPast = dateKey < todayKey;
  const { items, note } = getDayPlan(state.dayPlans, dateKey);
  // 쉬는 시간은 장소 수에 넣지 않습니다.
  const places = items.filter((item) => !isBreakItem(item));
  const visitedCount = places.filter((item) => item.visited).length;
  const isEmpty = items.length === 0;
  const mode = state.todayMode === "map" && isEmpty ? "list" : state.todayMode;

  select("#today-title").textContent = dateKey === todayKey
    ? "오늘의 계획"
    : message(dateKey > todayKey ? "{date} 계획" : "{date} 기록", { date: formatContextDate(dateKey) });
  const pickDate = (nextKey) => {
    selectTodayDate(nextKey);
    renderToday();
  };
  // 평소에는 고른 날짜만 보이고, 누르면 날짜 줄과 달력을 펼칩니다.
  const dateToggle = select("#today-date-toggle");
  dateToggle.setAttribute("aria-expanded", String(state.isTodayDateOpen));
  dateToggle.setAttribute("aria-label", message("{date}, 날짜 고르기", { date: formatDayName(dateKey) }));
  const weekday = new Date(`${dateKey}T00:00:00+09:00`)
    .toLocaleDateString(getLanguageMeta(state.uiLanguage).locale, { weekday: "short", timeZone: "Asia/Seoul" });
  const shortDate = `${Number(dateKey.slice(5, 7))}/${Number(dateKey.slice(8))}`;
  select("#today-date-text").textContent = dateKey === todayKey ? `${message("오늘")} ${shortDate}` : `${shortDate} (${weekday})`;
  select("#today-date").hidden = !state.isTodayDateOpen;
  select("#today-days").replaceChildren(...createDayStrip({
    days: listStripDays(dateKey, todayKey), selectedKey: dateKey, todayKey, countOf: countPlanItems,
    locale: getLanguageMeta(state.uiLanguage).locale, t: message, onPick: pickDate,
  }));
  // 줄에 없는 먼 날은 달력에서 고릅니다.
  const dateField = buildDateField("today", dateKey, selectTodayDate, renderToday);
  const calendarButton = dateField.querySelector(".date-field__toggle");
  calendarButton.replaceChildren(createSign("calendar"));
  calendarButton.setAttribute("aria-label", "달력에서 날짜 고르기");
  select("#today-date-slot").replaceChildren(dateField);

  document.querySelectorAll("[data-today-mode]").forEach((button) => {
    const isActive = button.dataset.todayMode === mode;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
    // 갈 곳이 없으면 지도에 그릴 것도 없습니다.
    button.hidden = button.dataset.todayMode === "map" && isEmpty;
  });
  select("#today-saved-count").textContent = String(state.savedPlaces.length);
  select("#today-saved-count").hidden = state.savedPlaces.length === 0;
  select("#today-saved-pane").hidden = mode !== "saved";
  select("#today-map-pane").hidden = mode !== "map";
  select("#today-plan").hidden = mode !== "list";
  if (mode === "saved") {
    renderSavedPane(dateKey);
  }

  renderTodayLate(dateKey, todayKey);
  // 화면에는 "1/5"와 막대만 보이고, 문장은 화면 읽기 프로그램이 읽습니다.
  select("#today-summary").textContent = !isEmpty && visitedCount === places.length
    ? "모두 다녀왔어요. 하루가 수첩에 남았어요!"
    : dateKey > todayKey
      ? message("{count}곳을 담았어요", { count: places.length })
      : message("{visited}/{total}곳 다녀왔어요", { visited: visitedCount, total: places.length });
  select("#today-progress-text").textContent = `${visitedCount}/${places.length}`;
  select("#today-progress-fill").style.inlineSize = `${places.length > 0 ? (visitedCount / places.length) * 100 : 0}%`;

  select("#today-page").hidden = isEmpty && !isPast;
  select("#today-tools").hidden = isEmpty;
  select("#today-replay").hidden = state.isTodayEditing || prefersReducedMotion();
  select("#today-sort").hidden = isPast || items.filter((item) => !item.visited && Number.isFinite(item.placeLatitude)).length < 2;
  select("#today-edit").setAttribute("aria-pressed", String(state.isTodayEditing));
  select("#today-edit").setAttribute("aria-label", message(state.isTodayEditing ? "다 고쳤어요" : "순서 바꾸기·빼기"));
  select("#today-append-label").textContent = isPast ? "다녀온 곳 적기" : "장소 추가";
  select("#today-append").hidden = state.isTodayEditing;

  // 지난 날은 기록만 남기므로 코스를 새로 만들지 않습니다.
  select("#today-fill").classList.toggle("is-compact", !isEmpty);
  select("#today-course-button").hidden = isPast;
  select("#today-pick").hidden = !isEmpty || isPast;
  select("#today-share").hidden = isEmpty;

  const noteInput = select("#today-note");
  if (document.activeElement !== noteInput) {
    noteInput.value = note;
  }
  noteInput.maxLength = MEMO_MAX_LENGTH;

  renderTodayTravel(items, dateKey);

  // 실제 도로를 받은 뒤 재생해야 꿈돌이가 길을 따라갑니다. 받지 못하면 직선으로 재생합니다.
  void updateTodayMap(items, dateKey)
    .then(() => (state.activeView === "today" && !isPast ? loadTravelEstimates(items) : undefined));

  list.replaceChildren();
  if (isEmpty) {
    todayRoute?.show();
    list.append(createElement("p", "empty-message", "이날 적은 것이 없어요. 다녀온 곳을 아래에 적어 보세요."));
    return;
  }
  const { legs, nextLeg, arrivals } = getTodaySchedule(items, dateKey);
  const nextId = isPast ? "" : items.find((item) => !item.visited)?.instanceId || "";
  items.forEach((item, index) => {
    const row = createTodayRow(item, {
      list, dateKey, todayKey, order: places.indexOf(item) + 1, arrival: isPast ? "" : arrivals[index], isNext: item.instanceId === nextId,
    });
    // 앞 장소까지 같아야 이미 써 놓은 줄로 봅니다. 순서를 바꾸면 달라진 구간만 다시 씁니다.
    row.dataset.routeKey = [dateKey, items[index - 1]?.instanceId || "", item.instanceId].join("|");
    // 다음에 갈 곳은 앞 장소가 아니라 지금 있는 곳에서 가는 길을 보여 줍니다.
    const leg = createLeg(getLegOptions(item, item.instanceId === nextId ? nextLeg : legs[index], index, isPast));
    if (index === 0) {
      leg.classList.add("today-leg--start");
      leg.hidden = isPast || item.visited;
      leg.append(...(leg.hidden ? [] : [createStartTimeField(dateKey)]));
    }
    row.prepend(leg);
    list.append(row);
  });
  todayRoute?.show();
}

/**
 * 입력: 계획 항목.
 * 출력: 장소가 정해지지 않은 식사·간식·휴식이면 true.
 * 역할: 이동과 기사님 카드가 없는 줄을 가려낸다.
 * 호출 예시: isBreakItem(item)
 */
function isBreakItem(item) {
  return Boolean(item.slot) && !Number.isFinite(item.placeLatitude);
}

/**
 * 입력: 계획 항목, 도착 시각(모르면 "").
 * 출력: "점심", "간식", "휴식" 같은 이름. 관광이면 "".
 * 역할: 끼니 이름을 도착하는 시각에 맞춘다.
 * 호출 예시: getSlotLabel({ slot: "meal" }, "12:30") === "점심"
 */
function getSlotLabel(item, arrival) {
  if (item.slot !== "meal") {
    return { snack: "간식", rest: "휴식" }[item.slot] || "";
  }
  const time = arrival || item.visitedAt;
  if (!time) {
    return "식사";
  }
  return time < "10:00" ? "아침" : time < "15:00" ? "점심" : "저녁";
}

/**
 * 입력: 계획 항목.
 * 출력: 장소 그림. 장소가 없는 식사·휴식은 그 그림.
 * 역할: 하루 요약과 줄이 같은 그림을 쓰게 한다.
 * 호출 예시: mark.append(createPlanArt(item))
 */
function createPlanArt(item) {
  if (!isBreakItem(item)) {
    return createPlaceArt(item, "icon");
  }
  const sign = createSign(item.slot);
  sign.className = "place-icon";
  return sign;
}

/**
 * 입력: 보고 있는 날짜, 오늘 날짜.
 * 출력: 없음.
 * 역할: 어제 못 간 곳이 있으면 오늘로 옮길지 묻는다. 닫으면 그날 것은 다시 묻지 않는다.
 * 호출 예시: renderTodayLate(dateKey, todayKey)
 */
function renderTodayLate(dateKey, todayKey) {
  const box = select("#today-late");
  const yesterday = shiftDateKey(todayKey, -1);
  const left = getDayPlan(state.dayPlans, yesterday).items.filter((item) => !item.visited && !isBreakItem(item));
  box.hidden = dateKey !== todayKey || left.length === 0 || readStorageValue(LATE_DISMISSED_KEY) === yesterday;
  if (box.hidden) {
    box.replaceChildren();
    return;
  }
  const text = createElement("p", "", message("어제 못 간 곳이 {count}곳 있어요: {places}", {
    count: left.length, places: left.map((item) => getLivePlace(item).placeName).join(", "),
  }));
  const dismissButton = createElement("button", "px-button px-button--ghost", "그냥 두기");
  dismissButton.type = "button";
  dismissButton.addEventListener("click", () => {
    writeStorageValue(LATE_DISMISSED_KEY, yesterday);
    renderToday();
  });
  box.replaceChildren(text, createSignButton("calendar", "오늘로 옮기기", () => savePlansWithUndo(
    movePlanItems(state.dayPlans, yesterday, left.map((item) => item.instanceId), todayKey),
    message("{day} 일정으로 옮겼어요.", { day: message("오늘") }),
  ), "px-button px-button--primary"), dismissButton);
}

/**
 * 입력: 날짜 키.
 * 출력: 출발 시각을 고르는 목록.
 * 역할: 늦게 나서는 날에도 도착 시각이 맞게 한다. 오늘은 지금 이후만 고를 수 있다.
 * 호출 예시: leg.append(createStartTimeField(dateKey))
 */
function createStartTimeField(dateKey) {
  const isToday = dateKey === toKstDateKey(new Date());
  const current = getPlanStartTime(dateKey);
  // 오전 6시부터 밤 10시까지 30분마다 고릅니다.
  const times = Array.from({ length: 33 }, (_, index) =>
    `${String(6 + Math.floor(index / 2)).padStart(2, "0")}:${index % 2 === 0 ? "00" : "30"}`).filter((time) => !isToday || time > getKstTime());
  const selected = isToday && current === getKstTime() ? "" : current;

  const field = createElement("label", "today-start");
  const picker = createElement("select");
  if (isToday) {
    picker.append(new Option(message("지금 출발"), ""));
  }
  picker.append(...times.map((time) => new Option(message("{time} 출발", { time }), time)));
  picker.value = selected;
  picker.addEventListener("change", () => {
    saveDayPlans(updateDayPlan(state.dayPlans, dateKey, { start: picker.value }));
    select(".today-start select")?.focus({ preventScroll: true });
  });
  field.append(createElement("span", "px-sr-only", "출발 시각"), picker);
  return field;
}

/**
 * 입력: 계획 항목, 도착 시각(모르면 "").
 * 출력: 이름 아래에 놓는 표시 목록.
 * 역할: 갈 곳은 언제 도착해 얼마나 머무는지, 다녀온 곳은 언제 다녀왔는지 알린다.
 * 호출 예시: detail.replaceChildren(...getTodayDetail(item, "13:50"))
 */
function getTodayDetail(item, arrival) {
  return createStopFacts({
    time: item.visited ? item.visitedAt : arrival,
    isVisited: Boolean(item.visited),
    stay: item.estimatedMinutes > 0 ? message("{minutes}분", { minutes: item.estimatedMinutes }) : "",
    slot: isBreakItem(item) ? "" : getSlotLabel(item, arrival),
    t: message,
  });
}

/**
 * 입력: 계획 항목과 { 목록 컨테이너, 보고 있는 날짜, 오늘 날짜, 방문 순서(1부터, 쉬는 시간은 0), 도착 시각, 다음에 갈 곳인지 }.
 * 출력: 계획 한 줄 요소.
 * 역할: 평소에는 그림, 이름, 시각, 체크만 보여 주고, 누르면 할 수 있는 일을 펼친다.
 *       순서를 바꾸는 중에는 체크 자리에 끌기와 빼기를 둔다.
 * 호출 예시: list.append(createTodayRow(item, { list, dateKey, todayKey, order, arrival, isNext }))
 */
function createTodayRow(item, { list, dateKey, todayKey, order, arrival, isNext }) {
  // 같은 장소를 지금 화면 언어로 받은 것이 있으면 그 이름을 씁니다.
  const place = getLivePlace(item);
  const slotLabel = getSlotLabel(item, arrival);
  const placeName = isBreakItem(item) ? message(slotLabel) : place.placeName;
  const isOpen = !state.isTodayEditing && state.todayOpenId === item.instanceId;

  const row = createElement("article", ["today-row", item.visited && "is-visited", isNext && "is-next", isOpen && "is-open"]
    .filter(Boolean).join(" "));
  row.dataset.instanceId = item.instanceId;
  row.dataset.category = item.category;

  const picture = createElement("span", "today-row__picture");
  picture.append(createPlanArt(isBreakItem(item) ? item : place));
  if (order > 0) {
    picture.append(createElement("span", "today-row__order", String(order)));
  }

  const main = createElement("button", "today-row__main");
  main.type = "button";
  main.disabled = state.isTodayEditing;
  main.setAttribute("aria-expanded", String(isOpen));
  main.addEventListener("click", () => {
    state.todayOpenId = isOpen ? "" : item.instanceId;
    renderToday();
    list.querySelector(`[data-instance-id="${CSS.escape(item.instanceId)}"] .today-row__main`)?.focus({ preventScroll: true });
  });
  const detail = createElement("span", "today-row__detail");
  detail.append(...getTodayDetail(item, arrival));
  main.append(createElement("strong", "", placeName), detail);
  const isNextToday = isNext && dateKey === todayKey;
  if (isNextToday) {
    main.prepend(createElement("span", "px-sr-only", "다음 갈 곳"));
  }
  if (item.memo && !isOpen) {
    main.append(createElement("span", "today-row__written", item.memo));
  }

  const line = createElement("div", "today-row__line");
  line.append(picture, main, ...(state.isTodayEditing
    ? createTodayEditButtons(item, { row, list, dateKey, placeName })
    : [
      // 다음에 갈 곳은 줄을 펼치지 않고 바로 길을 찾습니다.
      isNextToday && createDirectionsLink(item, "today-row__go", true),
      createTodayCheck(item, { dateKey, todayKey, placeName }),
    ].filter(Boolean)));
  row.append(line);
  if (isOpen) {
    row.append(createTodayActions(item, { place, dateKey, todayKey, placeName }));
  }
  return row;
}

/**
 * 입력: 계획 항목과 { 보고 있는 날짜, 오늘 날짜, 화면 언어로 된 장소 이름 }.
 * 출력: 다녀왔다고 찍는 도장 단추.
 * 역할: 빈 칸을 누르면 초록 도장이 찍힌다. 앞으로 올 날짜에는 찍을 수 없다.
 * 호출 예시: line.append(createTodayCheck(item, { dateKey, todayKey, placeName }))
 */
function createTodayCheck(item, { dateKey, todayKey, placeName }) {
  const check = createElement("button", "today-row__check");
  check.type = "button";
  check.setAttribute("role", "checkbox");
  check.setAttribute("aria-checked", String(Boolean(item.visited)));
  check.setAttribute("aria-label", message("{place} 다녀왔어요", { place: placeName }));
  check.disabled = dateKey > todayKey;
  check.addEventListener("click", () => toggleTodayVisit(item, dateKey, todayKey));
  if (item.visited) {
    check.append(createSign("stamp"));
  }
  return check;
}

/**
 * 입력: 계획 항목, 보고 있는 날짜, 오늘 날짜.
 * 출력: 없음.
 * 역할: 다녀온 표시를 바꾸고, 다음에 갈 곳 표시를 다음 줄로 옮긴다.
 * 호출 예시: toggleTodayVisit(item, dateKey, todayKey)
 */
function toggleTodayVisit(item, dateKey, todayKey) {
  state.todayOpenId = "";
  const { items } = getDayPlan(state.dayPlans, dateKey);
  // 다음 장소에 다녀왔으면 그 앞의 쉬는 시간도 지나간 것입니다.
  const passedBreaks = item.visited ? [] : items.slice(0, items.findIndex(({ instanceId }) => instanceId === item.instanceId))
    .filter((before) => isBreakItem(before) && !before.visited);
  const plans = passedBreaks.reduce(
    (saved, { instanceId }) => updatePlanItem(saved, dateKey, instanceId, { visited: true }), state.dayPlans,
  );
  saveDayPlans(updatePlanItem(plans, dateKey, item.instanceId, {
    visited: !item.visited,
    visitedAt: !item.visited && dateKey === todayKey ? getKstTime() : "",
  }));
}

/**
 * 입력: 계획 항목과 { 지금 언어로 받은 장소, 보고 있는 날짜, 오늘 날짜, 장소 이름 }.
 * 출력: 펼친 줄에서 할 수 있는 일 묶음.
 * 역할: 갈 곳에는 퀘스트, 길찾기, 기사님 카드, 날짜 옮기기를, 다녀온 곳에는 메모를 둔다.
 * 호출 예시: row.append(createTodayActions(item, { place, dateKey, todayKey, placeName }))
 */
function createTodayActions(item, { place, dateKey, todayKey, placeName }) {
  const actions = createElement("div", "today-row__actions");
  if (item.visited) {
    const memo = createElement("input", "today-row__memo");
    memo.type = "text";
    memo.maxLength = MEMO_MAX_LENGTH;
    memo.value = item.memo;
    memo.placeholder = "어땠나요? 한 줄 메모";
    memo.setAttribute("aria-label", message("{place} 메모", { place: placeName }));
    memo.addEventListener("change", () => {
      saveDayPlans(updatePlanItem(state.dayPlans, dateKey, item.instanceId, { memo: memo.value.trim() }));
    });
    actions.append(memo);
  }
  // 다녀왔다는 표시는 줄 오른쪽 동그라미로 하므로 여기에 다시 두지 않습니다.
  const buttonClass = "today-row__action";
  if (item.placeContentId || state.recommendations.includes(place)) {
    actions.append(createSignButton("flag", "퀘스트", () => openMapPlace(place), buttonClass));
  }
  if (!item.visited && Number.isFinite(item.placeLatitude)) {
    actions.append(
      createDirectionsLink(item, buttonClass),
      createSignButton("taxi", "택시", () => openTaxiCard({ ...item, placeName }), buttonClass),
    );
    actions.lastElementChild.setAttribute("aria-label", "기사님께 보여주기");
  }
  if (!item.visited) {
    actions.append(createSignButton("calendar", "날짜", () => openDayPicker(item, dateKey), buttonClass));
    actions.lastElementChild.setAttribute("aria-label", "다른 날로 옮기기");
  }
  return actions;
}

/**
 * 입력: 계획 항목과 { 줄 요소, 목록 컨테이너, 보고 있는 날짜, 장소 이름 }.
 * 출력: 끌기 손잡이와 빼기 단추.
 * 역할: 순서를 바꾸거나 빼는 일은 고치기를 눌렀을 때만 보이게 해 평소 화면을 비운다.
 * 호출 예시: line.append(...createTodayEditButtons(item, { row, list, dateKey, placeName }))
 */
function createTodayEditButtons(item, { row, list, dateKey, placeName }) {
  const createIconButton = (className, iconName, label) => {
    const button = createElement("button", className);
    button.type = "button";
    button.setAttribute("aria-label", label);
    const icon = createElement("span", "px-icon", iconName);
    icon.setAttribute("aria-hidden", "true");
    button.append(icon);
    return button;
  };

  const handle = createIconButton("planned-quest-row__handle", "drag_indicator", message("{place} 순서 바꾸기", { place: placeName }));
  attachPlannedQuestDragHandle(handle, row, list, (orderedIds) => {
    saveDayPlans(reorderPlanItems(state.dayPlans, dateKey, orderedIds));
  });
  // 끌기가 어려운 사용자는 위·아래 방향키로 순서를 바꿉니다.
  handle.addEventListener("keydown", (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const ids = getDayPlan(state.dayPlans, dateKey).items.map((entry) => entry.instanceId);
    const from = ids.indexOf(item.instanceId);
    if (!step || !ids[from + step]) {
      return;
    }
    event.preventDefault();
    [ids[from], ids[from + step]] = [ids[from + step], ids[from]];
    saveDayPlans(reorderPlanItems(state.dayPlans, dateKey, ids));
    [...list.children].find((entry) => entry.dataset.instanceId === item.instanceId)
      ?.querySelector(".planned-quest-row__handle").focus();
  });

  const removeButton = createIconButton("today-row__remove", "close", message("{place} 빼기", { place: placeName }));
  removeButton.addEventListener("click", () => savePlansWithUndo(
    removePlanItem(state.dayPlans, dateKey, item.instanceId), message("{day} 일정에서 뺐어요.", { day: formatDayName(dateKey) })));
  return [removeButton, handle];
}

/* ──────────────────────────────────────────────
   행사 상태 문구 (명세 §6.5) · 계획 위치·날짜 (명세 §6.3, §10 S15)
   ────────────────────────────────────────────── */

/**
 * 입력: 정규화된 퀘스트 항목.
 * 출력: 행사 상태 문구 또는 "".
 * 역할: 운영시간을 신뢰할 수 있을 때만 지금 참여 가능을 쓴다. (명세 §6.5)
 * 호출 예시: getEventStatusLabel(quest)
 */
function getEventStatusLabel(quest) {
  if (!quest.availableFrom && !quest.availableUntil) {
    return "";
  }

  // 오늘 날짜입니다. 종료일은 포함해 판정합니다. (명세 §6.5)
  const todayKey = toKstDateKey(new Date());
  // 기간 안인지 여부입니다.
  const isTodayInRange =
    (!quest.availableFrom || quest.availableFrom <= todayKey) &&
    (!quest.availableUntil || quest.availableUntil >= todayKey);

  // 계획 모드에서는 선택일 기준으로 알립니다. (명세 §6.5)
  if (state.explorationMode === "planned") {
    // 계획 기준 날짜입니다.
    const referenceDate = getQuestReferenceDate();
    const isPlannedInRange =
      (!quest.availableFrom || quest.availableFrom <= referenceDate) &&
      (!quest.availableUntil || quest.availableUntil >= referenceDate);

    return isPlannedInRange ? "이날 열려요" : "";
  }

  if (!isTodayInRange) {
    return "";
  }

  // 오프라인의 오래된 캐시로는 지금 참여 가능을 쓰지 않습니다. (명세 §6.5)
  if (!state.isOnline) {
    return "오늘 개최 중";
  }

  // 운영시간이 신뢰 가능하고 지금이 그 안일 때만 지금 참여 가능입니다. (명세 §6.5)
  if (quest.openTime && quest.closeTime && isNowWithinOperatingHours(quest)) {
    return "지금 참여 가능";
  }

  return "오늘 개최 중";
}

/**
 * 입력: 운영시간을 가진 퀘스트 항목.
 * 출력: 현재가 운영시간 안인지 여부.
 * 역할: KST 기준 현재 시각과 운영시간을 비교한다. (명세 §6.5)
 * 호출 예시: isNowWithinOperatingHours(quest)
 */
function isNowWithinOperatingHours(quest) {
  // KST 기준 현재 시각을 HH:MM 으로 만든 값입니다.
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(11, 16);

  return quest.openTime <= nowKst && nowKst <= quest.closeTime;
}

/**
 * 입력: 검색의 쓰임. "base"는 추천받을 기준 장소, "wish"는 가고 싶은 곳.
 * 출력: 없음.
 * 역할: 장소 검색 창을 연다. (명세 §10 S15)
 * 호출 예시: openPlanSheet("base")
 */
function openPlanSheet(mode) {
  state.planSheetReturnFocus = document.activeElement;
  // 앞서 띄운 알림이 새로 연 화면을 가리지 않게 치웁니다.
  updateSystemStatus(true);
  loadMapPlaces();
  state.planSheetOpen = true;
  state.placeFinderMode = mode;
  renderPlanSheet();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 장소 검색 창을 닫는다.
 * 호출 예시: closePlanSheet()
 */
function closePlanSheet() {
  state.planSheetOpen = false;
  renderPlanSheet();
  if (state.planSheetReturnFocus?.isConnected) {
    state.planSheetReturnFocus.focus({ preventScroll: true });
  }
}

/**
 * 입력: 국문 이름, 주소, 위도, 경도(모르면 NaN), 화면에 보일 이름.
 * 출력: 저장하고 일정에 넣을 수 있는 장소.
 * 역할: 관광공사 목록에 없는 가게나 주소도 다른 장소와 같은 모양으로 다룬다.
 * 호출 예시: createFoundPlace({ name: "오류김밥", address: "대전광역시 중구 계룡로 1" })
 */
function createFoundPlace({ name, address, latitude = NaN, longitude = NaN, category = "market", placeKind = "" }) {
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
 * 입력: 주소 또는 장소 이름.
 * 출력: 위치를 아는 장소 목록의 Promise.
 * 역할: 네이버 장소 검색과 주소 검색 결과를 앱의 장소 모양으로 바꾼다. (명세 §6.3)
 * 호출 예시: const [place] = await searchAddress("대전광역시 중구 대종로480번길 15")
 */
async function searchAddress(query) {
  // 이 값이 빠지면 서버가 늘 국문으로만 찾아, 다른 언어에서 맞는 결과가 줄어듭니다.
  const language = state.uiLanguage === "kor" ? "kor" : "eng";
  const payload = await fetchJson(`/api/naver-map/geocode?query=${encodeURIComponent(query)}&language=${language}`);
  const addresses = Array.isArray(payload?.addresses) ? payload.addresses : unwrapList(payload);
  return toFoundPlaces(addresses, query);
}

/**
 * 입력: 서버의 네이버 검색 결과 목록, 이름과 주소가 모두 없을 때 쓸 이름.
 * 출력: 위치를 아는 장소 목록.
 * 역할: 이름 검색과 동네 가게 찾기가 같은 방식으로 앱의 장소를 만들게 한다.
 * 호출 예시: toFoundPlaces(payload.shops)
 */
function toFoundPlaces(items, fallbackName = "") {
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
 * 입력: 검색어.
 * 출력: 받아 둔 관광지 말고 더 찾은 { stores: 온누리 가맹점, shops: 네이버 장소와 주소 }의 Promise.
 * 역할: 한쪽이 실패해도 다른 쪽 결과는 보여 준다. 둘 다 실패하면 오류를 알린다.
 * 호출 예시: const { stores, shops } = await findMorePlaces("칼국수")
 */
async function findMorePlaces(query) {
  const [located, stores] = await Promise.allSettled([
    searchAddress(query),
    fetchJson(`/api/places/stores?query=${encodeURIComponent(query)}`),
  ]);
  if (located.status === "rejected" && stores.status === "rejected") {
    throw located.reason;
  }
  return {
    stores: unwrapList(stores.value?.stores).map((store) => createFoundPlace({ name: store.name, address: store.roadAddress })),
    shops: located.value || [],
  };
}

/**
 * 입력: 장소.
 * 출력: 좌표가 있는 장소의 Promise. 위치를 찾지 못하면 null.
 * 역할: 주소만 아는 가게는 고른 때에만 좌표를 찾아, 적을 때마다 지도 서버를 부르지 않는다.
 * 호출 예시: const place = await locatePlace(foundPlace)
 */
async function locatePlace(place) {
  if (Number.isFinite(place.placeLatitude)) {
    return place;
  }
  try {
    const [spot] = await searchAddress(place.roadAddress);
    if (spot) {
      return { ...place, placeLatitude: spot.placeLatitude, placeLongitude: spot.placeLongitude };
    }
  } catch {
    // 아래에서 못 찾았을 때와 같이 알립니다.
  }
  updateSystemStatus(false, "이 가게의 위치를 찾지 못했어요. 잠시 뒤 다시 눌러 주세요.");
  return null;
}

/**
 * 입력: 장소, 출발 좌표.
 * 출력: "택시로 약 5분 · 서구 계룡로 598" 같은 한 줄.
 * 역할: 검색 창과 동네 가게 목록이 이동 시간과 주소를 같은 모양으로 알린다.
 * 호출 예시: describeFoundPlace(place, { latitude: 36.35, longitude: 127.38 })
 */
function describeFoundPlace(place, origin) {
  return [describeTrip(place, origin), place.roadAddress.replace(/^대전광역시 /, "")].filter(Boolean).join(" · ");
}

/**
 * 입력: 선택한 위치 후보.
 * 출력: 없음.
 * 역할: 계획 좌표를 확정한다. 완료 인증에는 절대 쓰지 않는다. (명세 §6.3, §19)
 * 호출 예시: applyPlanLocation(candidate)
 */
function applyPlanLocation(candidate) {
  const lat = Number(candidate?.lat);
  const lng = Number(candidate?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    updateSystemStatus(false, "이 위치는 쓸 수 없어요. 다른 곳을 골라 주세요.");
    return;
  }

  state.plannedLocation = {
    lat,
    lng,
    label: String(candidate?.label || localize("선택한 계획 위치", "Selected plan location")),
    measured: false,
  };
  state.explorationMode = "planned";
  state.plannedDate ||= toKstDateKey(new Date());
  state.selectedCategories = state.plannedCategories;
  state.requestVersions.recommendation += 1;
  persistPlanContext();
  closePlanSheet();
  renderAll();
  loadRecommendations(true);
}

/**
 * 입력: 선택한 위도, 경도와 표시 이름.
 * 출력: 없음.
 * 역할: 지도에서 누른 곳을 검색과 같은 계획 위치 설정 흐름으로 연결합니다.
 * 호출 예시: setPlanningLocation(36.3321, 127.4344, "대전역")
 */
function setPlanningLocation(lat, lng, label = localize("선택한 계획 위치", "Selected plan location")) {
  applyPlanLocation({ lat, lng, label });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 마지막 계획 위치와 날짜를 저장한다. (명세 §6.3)
 * 호출 예시: persistPlanContext()
 */
function persistPlanContext() {
  writeStorageValue(
    PLAN_CONTEXT_KEY,
    JSON.stringify({
      lat: state.plannedLocation.lat,
      lng: state.plannedLocation.lng,
      label: state.plannedLocation.label,
      date: state.plannedDate,
    }),
  );
}

/**
 * 입력: 없음.
 * 출력: 저장된 계획 컨텍스트 또는 null.
 * 역할: 마지막 계획 위치와 날짜를 복원한다. (명세 §6.3)
 * 호출 예시: const saved = readPlanContext()
 */
function readPlanContext() {
  try {
    return JSON.parse(readStorageValue(PLAN_CONTEXT_KEY) || "null");
  } catch (error) {
    return null;
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 장소 검색 창을 그린다. 고른 곳은 추천받을 기준 장소가 되거나, 가고 싶은 곳으로 저장된다. (명세 §10 S15)
 * 호출 예시: renderPlanSheet()
 */
function renderPlanSheet() {
  const sheet = select("#plan-sheet");
  if (!sheet) {
    return;
  }
  if (!state.planSheetOpen) {
    state.refreshPlaceFinder = null;
    sheet.hidden = true;
    sheet.replaceChildren();
    return;
  }

  const allPlaces = () => (state.mapPlaces.length > 0 ? state.mapPlaces : state.recommendations);
  const { lat, lng } = getRecommendationLocation();
  const finder = createPlaceFinder({
    mode: state.placeFinderMode,
    onMode: (mode) => { state.placeFinderMode = mode; },
    allPlaces,
    findPlaces: (query) => searchPlaces(allPlaces(), query),
    findMore: findMorePlaces,
    createIdle: (mode) => (mode === "base" ? createBasePlacePanel() : createWishPanel()),
    onPick: pickFoundPlace,
    createSaveButton: createFoundSaveButton,
    createThumb: (place) => createQuestThumb(place, "place-row__thumb"),
    // 같은 이름의 지점을 가려 고를 수 있게 주소를 함께 적습니다. 종류는 그림이 알려 줍니다.
    describe: (place) => describeFoundPlace(place, { latitude: lat, longitude: lng }),
    t: message,
  });
  state.refreshPlaceFinder = finder.refresh;
  openSheetPanel(sheet, "어디로 갈까요?", "plan-sheet-title", finder.body, closePlanSheet);
}

/**
 * 입력: 검색에서 고른 장소, 검색의 쓰임.
 * 출력: 처리 Promise.
 * 역할: 기준 장소를 고르는 중이면 그 주변을 추천하고, 가고 싶은 곳을 찾는 중이면 상세를 연다.
 * 호출 예시: await pickFoundPlace(place, "base")
 */
async function pickFoundPlace(place, mode) {
  const located = await locatePlace(place);
  // 위치를 찾는 사이 창을 닫았으면 고른 것을 거둔 것으로 봅니다.
  if (!located || !state.planSheetOpen) {
    return;
  }
  if (mode === "base") {
    setPlanningLocation(located.placeLatitude, located.placeLongitude, located.placeName);
    return;
  }
  closePlanSheet();
  await openMapPlace(located);
}

/**
 * 입력: 검색에서 찾은 장소.
 * 출력: 처리 Promise.
 * 역할: 저장할 때 좌표를 채워, 지도와 일정에서도 쓸 수 있게 한다. 취소할 때는 찾지 않는다.
 * 호출 예시: await toggleFoundPlace(place)
 */
async function toggleFoundPlace(place) {
  const located = isPlaceSaved(state.savedPlaces, place) ? place : await locatePlace(place);
  if (located) {
    togglePlaceSaved(located);
  }
}

/**
 * 입력: 검색에서 찾은 장소.
 * 출력: 하트 저장 단추.
 * 역할: 주소만 아는 가게도 다른 장소와 같은 하트로 저장하게 한다.
 * 호출 예시: buttons: [createFoundSaveButton(place)]
 */
function createFoundSaveButton(place) {
  return createSaveButton({ place, isSaved: isPlaceSaved(state.savedPlaces, place), t: message, onToggle: toggleFoundPlace });
}

/**
 * 입력: 없음.
 * 출력: 지금 기준 장소, 내 위치, 자주 고르는 곳, 계획 날짜를 담은 요소.
 * 역할: 이름을 적지 않고도 기준 장소를 고르게 한다. 위치를 못 쓰는 사람도 여기서 출발점을 정한다.
 * 호출 예시: createIdle: () => createBasePlacePanel()
 */
function createBasePlacePanel() {
  const panel = createElement("div", "place-finder__idle");
  const now = createElement("p", "place-finder__now");
  now.append(createSign("flag"), createElement("strong", "", getShortPlaceLabel()));

  const presets = createElement("div", "chip-row chip-row--wrap");
  const currentButton = createElement("button", "chip-button");
  currentButton.type = "button";
  const currentIcon = createElement("span", "px-icon px-icon--sm", "my_location");
  currentIcon.setAttribute("aria-hidden", "true");
  currentButton.append(currentIcon, createElement("span", "", "내 위치"));
  currentButton.addEventListener("click", () => {
    closePlanSheet();
    state.explorationMode = "current";
    state.selectedCategories = state.currentCategories;
    renderAll();
    requestLocation();
  });
  presets.append(currentButton, ...PLAN_LOCATION_PRESETS.map((preset) => {
    const button = createElement("button", "chip-button", preset.label);
    button.type = "button";
    button.addEventListener("click", () => applyPlanLocation(preset));
    return button;
  }));
  panel.append(now, createElement("p", "data-note", "고른 곳에서 가까운 퀘스트를 추천해요."), presets);

  // 현위치로 볼 때는 언제나 오늘이라 날짜를 고르지 않습니다. 기간·시간대는 제공하지 않습니다. (명세 §6.3)
  if (state.explorationMode === "planned") {
    const dateRow = createElement("div", "place-finder__date");
    dateRow.append(createSign("calendar"), buildDateField(
      "plan",
      state.plannedDate || toKstDateKey(new Date()),
      (next) => {
        state.plannedDate = next;
        persistPlanContext();
        renderHomeContext();
        renderRecommendations();
        loadRecommendations();
        loadWeather(true);
      },
      () => state.refreshPlaceFinder?.(),
    ));
    panel.append(dateRow);
  }
  return panel;
}

/**
 * 입력: 없음.
 * 출력: 저장해 둔 곳 목록 또는 저장하는 방법.
 * 역할: 가고 싶은 곳을 찾기 전에 이미 저장한 곳을 확인하게 한다.
 * 호출 예시: createIdle: () => createWishPanel()
 */
function createWishPanel() {
  const panel = createElement("div", "place-finder__idle");
  if (state.savedPlaces.length === 0) {
    panel.append(createElement("p", "data-note", "가고 싶은 곳을 찾아 하트를 눌러 보세요."));
    return panel;
  }
  panel.append(...state.savedPlaces.map(getLivePlace).map((place) => createPlaceRow({
    name: place.placeName,
    thumb: createQuestThumb(place, "place-row__thumb"),
    detail: getPlaceKindLabel(place),
    onOpen: () => pickFoundPlace(place, "wish"),
    buttons: [createFoundSaveButton(place)],
  })));
  return panel;
}

/* ──────────────────────────────────────────────
   공통 축제 퀘스트와 추가 방문 (명세 §11, §10 S06·S07·S08)
   ────────────────────────────────────────────── */

/**
 * 입력: 행사 타깃 원본 항목.
 * 출력: 화면에서 사용하는 행사 타깃.
 * 역할: 서버 FestivalTarget 을 한 가지 모양으로 맞춘다. (명세 §16.2)
 * 호출 예시: normalizeFestivalTarget(rawTarget)
 */
function normalizeFestivalTarget(rawTarget) {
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
function getFestivalTargetKey(target) {
  return `${target.eventId}#${target.editionId}`;
}

/**
 * 입력: 공통 축제 퀘스트.
 * 출력: 기준 날짜에 유효한 타깃 목록.
 * 역할: 취소·종료된 행사를 빼고 지금 또는 선택일에 참여 가능한 타깃만 남긴다. (명세 §6.5, §11.1)
 * 호출 예시: getValidFestivalTargets(quest)
 */
function getValidFestivalTargets(quest) {
  // 계획 모드면 선택일, 아니면 오늘입니다.
  const referenceDate = getQuestReferenceDate();

  return (quest.festivalTargets || []).filter((target) => {
    // 종료일은 포함해 판정합니다. (명세 §6.5)
    if (target.startDate && referenceDate < target.startDate) {
      return false;
    }
    if (target.endDate && referenceDate > target.endDate) {
      return false;
    }
    return true;
  });
}

/**
 * 입력: 퀘스트 인스턴스 식별자.
 * 출력: 선택된 행사 타깃 또는 null.
 * 역할: 사용자가 실제 수행할 행사 하나를 기억한다. (명세 §11.1)
 * 호출 예시: getSelectedFestivalTarget(quest)
 */
function getSelectedFestivalTarget(quest) {
  // 이 퀘스트에서 사용자가 고른 타깃 키입니다.
  const selectedKey = state.selectedFestivalTargets[quest.instanceId] || "";

  return (quest.festivalTargets || []).find((target) => getFestivalTargetKey(target) === selectedKey) || null;
}

/**
 * 입력: 공통 축제 퀘스트와 행사 타깃.
 * 출력: 이 회차를 이미 방문 기록했는지 여부.
 * 역할: 동일 사용자·동일 행사 회차의 중복 기록을 막는다. (명세 §11.1)
 * 호출 예시: hasVisitedFestivalTarget(quest, target)
 */
function hasVisitedFestivalTarget(quest, target) {
  // 이 퀘스트에 기록된 방문 목록입니다.
  return state.festivalVisits.some(
    (visit) => visit.questId === quest.questId && visit.targetKey === getFestivalTargetKey(target),
  );
}

/**
 * 입력: 공통 축제 퀘스트.
 * 출력: 공통 보상을 이미 받았는지 여부.
 * 역할: 첫 완료와 추가 방문을 가른다. (명세 §11.2)
 * 호출 예시: hasEarnedCommonFestivalReward(quest)
 */
function hasEarnedCommonFestivalReward(quest) {
  // 로컬 저장소까지 반영한 진행 상태입니다.
  const questStatus = getQuestStatus(quest.instanceId, quest.status);

  return questStatus === "completed" || questStatus === "done";
}

/**
 * 입력: 공통 축제 퀘스트와 진행 상태.
 * 출력: 행사 타깃 선택 패널 요소.
 * 역할: 개최일·신뢰 가능한 운영시간·타깃 선택을 상세에 보여 준다. (명세 §10 S06 본문 7항)
 * 호출 예시: createFestivalTargetPanel(quest)
 */
function createFestivalTargetPanel(quest) {
  // 타깃 선택 패널입니다.
  const panel = createElement("section", "px-panel");
  panel.append(createElement("h3", "section-title", "참여할 행사 고르기"));

  // 이미 공통 보상을 받았다면 시작 전에 알립니다. (명세 §11.2)
  if (hasEarnedCommonFestivalReward(quest)) {
    panel.append(
      createElement(
        "p",
        "data-note account-warning",
        "공통 보상은 이미 받았어요. 다른 행사는 추가 방문으로 기록되고 새 뱃지·꿈돌이·XP는 지급되지 않아요.",
      ),
    );
  }

  // 기준 날짜에 참여할 수 있는 타깃 목록입니다.
  const targets = getValidFestivalTargets(quest);

  if (targets.length === 0) {
    panel.append(createElement("p", "empty-message", "선택한 날짜에 참여할 수 있는 행사가 없어요."));
    return panel;
  }

  // 현재 선택된 타깃 키입니다.
  const selectedKey = state.selectedFestivalTargets[quest.instanceId] || "";

  // 라디오 목록입니다. 하나만 고를 수 있습니다. (명세 §11.1)
  const list = createElement("div", "festival-target-list");
  list.setAttribute("role", "radiogroup");
  list.setAttribute("aria-label", "참여할 행사 선택");

  targets.forEach((target) => {
    // 이 타깃의 고유 키입니다.
    const key = getFestivalTargetKey(target);
    // 이미 방문 기록이 있는 회차인지 여부입니다. (명세 §11.1)
    const isVisited = hasVisitedFestivalTarget(quest, target);

    const option = createElement("button", `festival-target${key === selectedKey ? " is-selected" : ""}`);
    option.type = "button";
    option.setAttribute("role", "radio");
    option.setAttribute("aria-checked", key === selectedKey ? "true" : "false");
    // 이미 기록한 회차는 다시 고를 수 없습니다.
    option.disabled = isVisited;

    const main = createElement("div", "festival-target__main");
    main.append(createElement("span", "festival-target__title", target.title));
    if (target.venueName) {
      main.append(createElement("span", "festival-target__venue", target.venueName));
    }

    // 개최일과 신뢰 가능한 운영시간입니다. (명세 §10 S06 본문 7항)
    main.append(createElement("span", "festival-target__when", formatFestivalPeriod(target)));

    option.append(main);
    option.append(
      createElement(
        "span",
        isVisited ? "status-badge status-badge--done" : "status-badge status-badge--available",
        isVisited ? "방문함" : target.availabilityLabel || "참여 가능",
      ),
    );

    option.addEventListener("click", () => {
      state.selectedFestivalTargets[quest.instanceId] = key;
      persistFestivalSelections();
      renderQuestSheet();
    });

    list.append(option);
  });

  panel.append(list);

  // 선택한 행사의 좌표를 실제 GPS 와 확인한다는 점을 알립니다. (명세 §10 S07 행사형)
  panel.append(
    createElement("p", "data-note", "선택한 행사의 개최 기간·운영시간·위치를 현장의 실제 GPS와 확인해요."),
  );

  return panel;
}

/**
 * 입력: 행사 타깃.
 * 출력: 개최 기간과 운영시간 문구.
 * 역할: 언제 열리는 행사인지 한 줄로 보여 준다. (명세 §10 S06)
 * 호출 예시: formatFestivalPeriod(target)
 */
function formatFestivalPeriod(target) {
  // 개최 기간 문구입니다.
  const period =
    target.startDate && target.endDate
      ? `${formatContextDate(target.startDate)} ~ ${formatContextDate(target.endDate)}`
      : target.startDate
        ? message("{date}부터", { date: formatContextDate(target.startDate) })
        : "개최일 미정";

  // 운영시간은 둘 다 있을 때만 신뢰합니다. (명세 §6.5)
  const hours = target.startTime && target.endTime ? ` · ${target.startTime}~${target.endTime}` : "";

  return period + hours;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 고른 행사 타깃을 브라우저에 저장한다.
 * 호출 예시: persistFestivalSelections()
 */
function persistFestivalSelections() {
  writeStorageValue(FESTIVAL_SELECTION_KEY, JSON.stringify(state.selectedFestivalTargets));
}

/**
 * 입력: 없음.
 * 출력: 저장된 행사 선택 객체.
 * 역할: 새로고침해도 고른 행사를 유지한다.
 * 호출 예시: state.selectedFestivalTargets = readFestivalSelections()
 */
function readFestivalSelections() {
  try {
    return JSON.parse(readStorageValue(FESTIVAL_SELECTION_KEY) || "{}") || {};
  } catch (error) {
    return {};
  }
}

/**
 * 입력: 없음.
 * 출력: 저장된 행사 방문 기록 배열.
 * 역할: 어떤 회차를 이미 방문했는지 기억한다. (명세 §11.1, §11.2)
 * 호출 예시: state.festivalVisits = readFestivalVisits()
 */
function readFestivalVisits() {
  try {
    // 저장된 방문 기록입니다.
    const parsed = JSON.parse(readStorageValue(FESTIVAL_VISIT_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

/**
 * 입력: 공통 축제 퀘스트와 방문한 행사 타깃.
 * 출력: 없음.
 * 역할: 실제 방문한 행사만 기록한다. 중복 회차는 담지 않는다. (명세 §11.1, §11.2)
 * 호출 예시: recordFestivalVisit(quest, target)
 */
function recordFestivalVisit(quest, target) {
  if (!target || hasVisitedFestivalTarget(quest, target)) {
    return;
  }

  state.festivalVisits = [
    ...state.festivalVisits,
    {
      // 완료에는 canonicalQuestId 와 실제 행사 정보를 함께 남깁니다. (명세 §11.1)
      canonicalQuestId: quest.questId,
      questId: quest.questId,
      targetKey: getFestivalTargetKey(target),
      eventId: target.eventId,
      editionId: target.editionId,
      title: target.title,
      venueName: target.venueName,
      visitedAt: new Date().toISOString(),
    },
  ];

  writeStorageValue(FESTIVAL_VISIT_KEY, JSON.stringify(state.festivalVisits));
}

/**
 * 입력: 공통 축제 퀘스트.
 * 출력: 이번 완료가 추가 방문인지 여부.
 * 역할: 공통 보상을 이미 받은 뒤의 완료는 추가 방문으로 다룬다. (명세 §11.2)
 * 호출 예시: if (isAdditionalFestivalVisit(quest)) { ... }
 */
function isAdditionalFestivalVisit(quest) {
  if (!quest?.isCommonFestival) {
    return false;
  }

  return hasEarnedCommonFestivalReward(quest);
}

/**
 * 입력: 꿈돌이 식별자.
 * 출력: 촬영 화면이 쓰는 { name, ref }. 아직 얻지 못했으면 null.
 * 역할: 획득한 꿈돌이만 사진에 세우고, 도감 카드와 같은 그림을 쓰게 한다. (명세 §10 S11)
 * 호출 예시: getPhotoCharacter("ggumdori_science_1")
 */
function getPhotoCharacter(ggumdoriId) {
  const entry = state.catalog.entries.find((item) => item.ggumdoriId === ggumdoriId && item.state === "earned");
  return entry ? { name: entry.ggumdoriName, ref: getGgumdoriImageRef(entry, false, true) } : null;
}

/* ──────────────────────────────────────────────
   TAP-TO-START 시작 화면과 배경음악(BGM)
   ────────────────────────────────────────────── */

// 시작 화면 로딩 바가 추적하는 항목입니다. 전부 끝나야 TAP TO START로 바뀝니다.
const START_SCREEN_TASKS = ["splashImage", "iconFont", "bgmReady", "authProviders", "geolocation"];
// 느린 네트워크 등으로 항목 하나가 안 끝나도 화면이 멈추지 않도록 두는 최대 대기 시간입니다.
const START_SCREEN_TASK_TIMEOUT_MS = 8000;
// 로컬 서버 등에서는 실제 로딩이 순식간에 끝나 로딩 바가 스쳐 지나가듯 사라지므로,
// 실제 로딩이 이보다 빨리 끝나도 최소 이 시간만큼은 로딩 연출을 보여준다.
const START_SCREEN_MIN_DURATION_MS = 1500;
// 진행률 갱신 주기입니다. 부드럽게 차오르도록 짧게 잡습니다.
const START_SCREEN_TICK_MS = 80;

// 시작 화면 로딩 항목별 완료 여부입니다.
const startScreenTaskDone = Object.fromEntries(START_SCREEN_TASKS.map((task) => [task, false]));
// 로딩을 시작한 시각(performance.now() 기준)입니다.
let startScreenLoadStartedAt = 0;
// 진행률 갱신 타이머 id입니다.
let startScreenTickerId = null;

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 경과 시간과 실제 로딩 완료 여부를 함께 반영해 로딩 바를 갱신한다.
 *       실제 로딩이 먼저 끝나도 최소 시간 전에는 99%에서 멈추고, 최소 시간이 지나도
 *       실제 로딩이 안 끝났으면 100%를 보여주지 않는다. 둘 다 끝나야 TAP TO START로 바뀐다.
 * 호출 예시: updateStartScreenDisplay()
 */
function updateStartScreenDisplay() {
  // 변수 의미: 로딩 시작 이후 지난 시간(ms)입니다.
  const elapsedMs = performance.now() - startScreenLoadStartedAt;
  // 변수 의미: 항목 네 개가 모두 끝났는지 여부입니다.
  const allTasksDone = Object.values(startScreenTaskDone).every(Boolean);
  // 변수 의미: 시간 기준 진행률입니다. 실제 로딩이 안 끝났으면 99%를 넘지 않습니다.
  const timePercent = Math.round((elapsedMs / START_SCREEN_MIN_DURATION_MS) * 100);
  const percent = Math.max(0, Math.min(allTasksDone ? 100 : 99, timePercent));

  const fill = select("#start-screen-progress-fill");
  const bar = select("#start-screen-progress-bar");
  const text = select("#start-screen-loading-text");
  if (fill) {
    fill.style.width = `${percent}%`;
  }
  if (bar) {
    bar.setAttribute("aria-valuenow", String(percent));
    bar.setAttribute("aria-label", message("로딩 중 {percent}%", { percent }));
  }
  if (text) {
    text.textContent = `Loading... ${percent}%`;
  }

  if (percent >= 100 && allTasksDone) {
    if (startScreenTickerId !== null) {
      window.clearInterval(startScreenTickerId);
      startScreenTickerId = null;
    }
    state.startScreenReady = true;
    select("#start-screen-loading")?.setAttribute("hidden", "");
    select("#start-screen-hint")?.removeAttribute("hidden");
  }
}

/**
 * 입력: 완료된 로딩 항목 이름.
 * 출력: 없음.
 * 역할: 로딩 항목 하나를 끝난 것으로 표시하고 화면을 갱신한다. 실제로 100%가 되는 시점은
 *       updateStartScreenDisplay()가 최소 시간과 함께 판단한다.
 * 호출 예시: markStartScreenTaskDone("splashImage")
 */
function markStartScreenTaskDone(taskName) {
  if (!(taskName in startScreenTaskDone) || startScreenTaskDone[taskName]) {
    return;
  }
  startScreenTaskDone[taskName] = true;
  updateStartScreenDisplay();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 스플래시 이미지·폰트·배경음악·인증 서버 연결 네 가지 준비 상태를 각각 추적해 로딩 바에 반영한다.
 *       하나가 너무 오래 걸려도(느린 네트워크 등) 정해진 시간 뒤 강제로 완료 처리해 화면이 멈추지 않게 한다.
 * 호출 예시: setupStartScreenLoading()
 */
function setupStartScreenLoading() {
  startScreenLoadStartedAt = performance.now();

  // 스플래시 이미지입니다. 이미 캐시로 로드가 끝나 있을 수도 있습니다.
  const splashImage = select(".start-screen__image");
  if (splashImage?.complete) {
    markStartScreenTaskDone("splashImage");
  } else {
    splashImage?.addEventListener("load", () => markStartScreenTaskDone("splashImage"), { once: true });
    splashImage?.addEventListener("error", () => markStartScreenTaskDone("splashImage"), { once: true });
  }

  // 아이콘·본문 폰트입니다.
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => markStartScreenTaskDone("iconFont"));
  } else {
    markStartScreenTaskDone("iconFont");
  }

  // 배경음악입니다. 끊김 없이 재생할 수 있을 만큼 받아졌을 때 완료로 봅니다.
  const bgmAudio = getBgmAudioElement();
  if (bgmAudio && bgmAudio.readyState >= 3) {
    markStartScreenTaskDone("bgmReady");
  } else {
    bgmAudio?.addEventListener("canplaythrough", () => markStartScreenTaskDone("bgmReady"), { once: true });
    bgmAudio?.addEventListener("error", () => markStartScreenTaskDone("bgmReady"), { once: true });
  }

  // 느린 네트워크 등으로 항목 하나가 끝내 안 끝나도 화면이 멈추지 않도록 강제로 전부 완료 처리합니다.
  window.setTimeout(() => {
    START_SCREEN_TASKS.forEach((task) => markStartScreenTaskDone(task));
  }, START_SCREEN_TASK_TIMEOUT_MS);

  // 최소 노출 시간 동안 진행률이 부드럽게 차오르도록 주기적으로 갱신합니다.
  // 실제 로딩이 다 끝나면 updateStartScreenDisplay()가 알아서 타이머를 멈춥니다.
  updateStartScreenDisplay();
  startScreenTickerId = window.setInterval(updateStartScreenDisplay, START_SCREEN_TICK_MS);
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 시작 화면을 닫는다. 이때의 클릭/키 입력을 배경음악 자동재생 허용 계기로 그대로 쓴다.
 *       로딩이 끝나기 전(state.startScreenReady가 false)에는 닫지 않는다.
 * 호출 예시: dismissStartScreen()
 */
function dismissStartScreen() {
  const startScreen = select("#start-screen");
  if (!startScreen || startScreen.hidden || !state.startScreenReady) {
    return;
  }
  startScreen.classList.add("is-dismissing");
  window.setTimeout(() => {
    startScreen.hidden = true;
    startScreen.classList.remove("is-dismissing");
    maybeShowEventPopup();
  }, 350);

  if (state.appSettings.musicEnabled) {
    startBackgroundMusic();
  }
}

/**
 * 입력: 없음.
 * 출력: 배경음악 audio 엘리먼트 또는 null.
 * 역할: 정적 HTML에 있는 배경음악 엘리먼트를 찾는다.
 * 호출 예시: getBgmAudioElement()?.pause()
 */
function getBgmAudioElement() {
  return select("#bgm-audio");
}

/**
 * 입력: 없음.
 * 출력: 0~1 사이 실제 재생 음량.
 * 역할: 전체 음량과 배경음 음량 두 슬라이더를 곱해 최종 음량을 만든다.
 * 호출 예시: audio.volume = computeBgmVolume()
 */
function computeBgmVolume() {
  const masterVolume = toNumber(state.appSettings.masterVolume, 60) / 100;
  const musicVolume = toNumber(state.appSettings.musicVolume, 40) / 100;
  return Math.min(1, Math.max(0, masterVolume * musicVolume));
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 배경음 켜짐 여부와 음량 설정을 지금 바로 반영한다. (명세 §10 S12)
 * 호출 예시: applyBgmSettings()
 */
function applyBgmSettings() {
  const audio = getBgmAudioElement();
  if (!audio) {
    return;
  }
  audio.volume = computeBgmVolume();
  if (state.appSettings.musicEnabled) {
    startBackgroundMusic();
  } else {
    pauseBackgroundMusic();
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 배경음이 꺼져 있지 않으면 재생한다. 브라우저 자동재생 정책으로 실패해도 조용히 넘어간다.
 * 호출 예시: startBackgroundMusic()
 */
function startBackgroundMusic() {
  const audio = getBgmAudioElement();
  if (!audio || !state.appSettings.musicEnabled) {
    return;
  }
  audio.volume = computeBgmVolume();
  audio.play().catch(() => {
    // 사용자 상호작용 전이라 자동재생이 막힌 경우입니다. 설정에서 다시 켤 수 있습니다.
  });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 배경음악을 멈춘다. 오디오 가이드 재생 중 겹치지 않게 할 때도 쓴다.
 * 호출 예시: pauseBackgroundMusic()
 */
function pauseBackgroundMusic() {
  getBgmAudioElement()?.pause();
}

/* ──────────────────────────────────────────────
   마이페이지 설정·권한·정보 (명세 §10 S12)
   앱 음량만 조절하며 시스템 음량을 바꾸는 것처럼 표현하지 않는다.
   ────────────────────────────────────────────── */

// 설정 항목 정의입니다. 순서와 문구가 명세 §10 S12 와 같습니다.
const APP_SETTING_GROUPS = [
  {
    title: "소리와 진동",
    // 앱 안에서만 적용된다는 점을 분명히 합니다. (명세 §10 S12)
    note: "앱에서 나는 소리만 조절해요. 기기 전체 음량은 바뀌지 않습니다.",
    items: [
      { key: "masterVolume", label: "전체 음량", type: "range" },
      { key: "musicVolume", label: "배경음", type: "range", muteKey: "musicEnabled" },
      { key: "effectVolume", label: "효과음", type: "range", muteKey: "effectEnabled" },
      { key: "vibration", label: "진동", type: "toggle" },
    ],
  },
  {
    title: "알림",
    // 알림 권한은 켜는 순간에만 요청합니다. (명세 §10 S12, §9.5)
    note: "알림을 켜는 순간에만 브라우저 권한을 요청해요.",
    items: [
      { key: "questNotification", label: "퀘스트 알림", type: "toggle", needsPermission: true },
      { key: "festivalNotification", label: "행사·축제 알림", type: "toggle", needsPermission: true },
      { key: "rewardNotification", label: "보상 알림", type: "toggle", needsPermission: true },
    ],
  },
  {
    title: "화면",
    note: "",
    items: [{ key: "reducedMotion", label: "모션 줄이기", type: "toggle" }],
  },
];

/**
 * 입력: 없음.
 * 출력: 저장된 앱 설정 객체.
 * 역할: 브라우저에 남긴 설정을 복원한다. 없으면 기본값을 쓴다. (명세 §10 S12)
 * 호출 예시: state.appSettings = readAppSettings()
 */
function readAppSettings() {
  // 기본값입니다. 소리는 중간, 알림은 꺼진 상태에서 시작합니다.
  const defaults = {
    masterVolume: 60,
    musicEnabled: true,
    musicVolume: 40,
    effectEnabled: true,
    effectVolume: 70,
    vibration: true,
    questNotification: false,
    festivalNotification: false,
    rewardNotification: false,
    reducedMotion: readStorageValue(REDUCED_MOTION_KEY) === "true",
  };

  try {
    // 저장된 설정입니다.
    const saved = JSON.parse(readStorageValue(APP_SETTINGS_KEY) || "{}");
    return { ...defaults, ...(saved && typeof saved === "object" ? saved : {}) };
  } catch (error) {
    return defaults;
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 앱 설정을 브라우저에 저장한다.
 * 호출 예시: persistAppSettings()
 */
function persistAppSettings() {
  writeStorageValue(APP_SETTINGS_KEY, JSON.stringify(state.appSettings));
  // 모션 줄이기는 기존 키와도 맞춰 둡니다. 다른 코드가 이 키를 봅니다.
  writeStorageValue(REDUCED_MOTION_KEY, String(state.appSettings.reducedMotion));
}

/**
 * 입력: 설정 키와 새 값.
 * 출력: 설정 반영 Promise.
 * 역할: 설정 하나를 바꾸고 필요한 권한을 그때 요청한다. (명세 §10 S12)
 * 호출 예시: await changeAppSetting("questNotification", true)
 */
async function changeAppSetting(key, value) {
  // 알림을 켜는 경우에만 브라우저 권한을 요청합니다. (명세 §9.5)
  if (value === true && APP_SETTING_GROUPS[1].items.some((item) => item.key === key)) {
    // 권한 요청 결과입니다.
    const granted = await requestNotificationPermission();
    if (!granted) {
      state.settingsMessage = "알림 권한이 없어 켤 수 없어요. 브라우저 설정에서 알림을 허용해주세요.";
      renderSettings();
      return;
    }
  }

  state.appSettings = { ...state.appSettings, [key]: value };
  state.settingsMessage = "";
  persistAppSettings();

  if (key === "reducedMotion") {
    state.reducedMotion = value;
    applyReducedMotion();
  }

  if (key === "musicEnabled" || key === "musicVolume" || key === "masterVolume") {
    applyBgmSettings();
  }

  renderSettings();
}

/**
 * 입력: 없음.
 * 출력: 권한을 받았는지 여부 Promise.
 * 역할: 알림 권한을 사용자가 알림을 켜는 순간에만 요청한다. (명세 §9.5, §10 S12)
 * 호출 예시: const granted = await requestNotificationPermission()
 */
async function requestNotificationPermission() {
  if (typeof Notification === "undefined") {
    return false;
  }
  if (Notification.permission === "granted") {
    return true;
  }
  if (Notification.permission === "denied") {
    return false;
  }

  try {
    return (await Notification.requestPermission()) === "granted";
  } catch (error) {
    return false;
  }
}

/**
 * 입력: 없음.
 * 출력: 권한 상태 갱신 Promise.
 * 역할: 위치·카메라·알림의 현재 권한 상태를 읽는다. 요청하지는 않는다. (명세 §10 S12)
 * 호출 예시: await refreshPermissionStates()
 */
async function refreshPermissionStates() {
  // 브라우저에 물어본 권한 상태입니다.
  const next = { location: "unknown", camera: "unknown", notification: "unknown" };

  if (typeof Notification !== "undefined") {
    next.notification = Notification.permission;
  }

  if (navigator.permissions?.query) {
    for (const [key, name] of [
      ["location", "geolocation"],
      ["camera", "camera"],
    ]) {
      try {
        next[key] = (await navigator.permissions.query({ name })).state;
      } catch (error) {
        // 이 브라우저가 해당 권한 조회를 지원하지 않는 경우입니다.
        next[key] = "unknown";
      }
    }
  }

  state.permissionStates = next;
  renderSettings();
}

/**
 * 입력: 권한 상태 값.
 * 출력: 한국어 상태 문구.
 * 역할: 권한 상태를 사용자가 읽을 수 있는 말로 바꾼다. (명세 §10 S12)
 * 호출 예시: getPermissionLabel("granted")
 */
function getPermissionLabel(permissionState) {
  // 상태별 표시 문구입니다.
  const labels = {
    granted: "허용됨",
    denied: "거부됨",
    prompt: "요청 전",
    default: "요청 전",
    unknown: "확인 불가",
  };

  return labels[permissionState] || "확인 불가";
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 설정·권한·정보 영역을 그린다. (명세 §10 S12)
 * 호출 예시: renderSettings()
 */
function renderSettings() {
  // 설정 영역 컨테이너입니다.
  const panel = select("#me-settings");

  if (!panel) {
    return;
  }

  panel.replaceChildren();

  APP_SETTING_GROUPS.forEach((group) => {
    // 설정 묶음 하나입니다.
    const section = createElement("section", "setting-group");
    section.append(createElement("h4", "setting-group__title", group.title));

    group.items.forEach((item) => {
      // 설정 한 줄입니다.
      const row = createElement("div", "setting-row");
      const label = createElement("label", "setting-row__label", item.label);
      label.htmlFor = `setting-${item.key}`;
      row.append(label);

      if (item.type === "range") {
        // 음소거 여부입니다. muteKey가 없는 슬라이더(전체 음량)는 항상 켜진 것으로 봅니다.
        const isMuted = item.muteKey ? !state.appSettings[item.muteKey] : false;

        // 게이지 바 왼쪽의 음소거 버튼입니다. muteKey가 있는 항목(배경음·효과음)에만 붙입니다.
        if (item.muteKey) {
          const muteButton = createElement("button", "setting-row__mute");
          muteButton.type = "button";
          muteButton.id = `setting-${item.muteKey}`;
          muteButton.setAttribute("aria-pressed", String(!isMuted));
          // 변수 의미: 영문 모드에서 라벨 자체도 영문으로 바꿔서 조합해야 aria-label 전체가
          // 영문이 된다("배경음 Turn on"처럼 절반만 바뀌는 걸 방지).
          const muteItemLabel = message(item.label);
          muteButton.setAttribute(
            "aria-label",
            isMuted ? message("{name} 켜기", { name: muteItemLabel }) : message("{name} 끄기", { name: muteItemLabel }),
          );
          muteButton.append(
            createElement("span", "px-icon px-icon--sm", isMuted ? "volume_off" : "volume_up"),
          );
          muteButton.addEventListener("click", () => {
            changeAppSetting(item.muteKey, !state.appSettings[item.muteKey]);
          });
          row.append(muteButton);
        }

        // 음량 슬라이더입니다.
        const input = document.createElement("input");
        input.type = "range";
        input.id = `setting-${item.key}`;
        input.min = "0";
        input.max = "100";
        input.value = String(state.appSettings[item.key]);
        input.disabled = isMuted;
        input.addEventListener("change", (event) => changeAppSetting(item.key, Number(event.target.value)));
        // 값 표시입니다. 슬라이더를 끌 때 즉시 갱신합니다.
        const value = createElement("span", "setting-row__value", `${state.appSettings[item.key]}`);
        input.addEventListener("input", (event) => {
          value.textContent = event.target.value;
        });
        row.append(input, value);
      } else {
        // 켜고 끄는 설정입니다.
        const input = document.createElement("input");
        input.type = "checkbox";
        input.id = `setting-${item.key}`;
        input.checked = Boolean(state.appSettings[item.key]);
        input.addEventListener("change", (event) => changeAppSetting(item.key, event.target.checked));
        row.append(input);
      }

      section.append(row);
    });

    if (group.note) {
      section.append(createElement("p", "data-note", group.note));
    }

    panel.append(section);
  });

  if (state.settingsMessage) {
    const notice = createElement("p", "data-note account-warning", state.settingsMessage);
    notice.setAttribute("aria-live", "polite");
    panel.append(notice);
  }

  renderPermissionStates();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 위치·카메라·알림 권한 상태를 표시한다. (명세 §10 S12)
 * 호출 예시: renderPermissionStates()
 */
function renderPermissionStates() {
  // 권한 상태 영역입니다.
  const panel = select("#me-permissions");

  if (!panel) {
    return;
  }

  panel.replaceChildren();

  [
    ["위치", state.permissionStates.location, "퀘스트 추천과 완료 인증에 씁니다."],
    ["카메라", state.permissionStates.camera, "사진 인증과 꿈돌이 촬영에 씁니다."],
    ["알림", state.permissionStates.notification, "퀘스트·행사·보상 알림에 씁니다."],
  ].forEach(([name, permissionState, purpose]) => {
    // 권한 한 줄입니다.
    const row = createElement("div", "permission-row");
    const main = createElement("div", "permission-row__main");
    main.append(
      createElement("span", "permission-row__name", name),
      createElement("span", "permission-row__purpose", purpose),
    );
    row.append(main);
    row.append(
      createElement(
        "span",
        permissionState === "granted"
          ? "status-badge status-badge--done"
          : permissionState === "denied"
            ? "status-badge status-badge--locked"
            : "status-badge status-badge--available",
        getPermissionLabel(permissionState),
      ),
    );
    panel.append(row);
  });

  panel.append(
    createElement("p", "data-note", "권한은 해당 기능을 실제로 쓸 때 요청해요. 브라우저 설정에서 언제든 바꿀 수 있습니다."),
  );
}

/* ──────────────────────────────────────────────
   나의 모험 기록 (명세 §10 S13)
   마이페이지에서만 진입한다. 인증 원본 사진은 공유 카드에 넣지 않는다. (§15.2)
   ────────────────────────────────────────────── */

/**
 * 입력: 바로 펼칠 기록 ID. 없으면 목록부터 보여 준다.
 * 출력: 없음.
 * 역할: 모험 기록 화면을 연다. 마이페이지와 퀘스트의 완료 목록에서 부른다. (명세 §10 S13)
 * 호출 예시: openRecordSheet(note.id)
 */
function openRecordSheet(noteId = "") {
  state.recordSheetOpen = true;
  state.recordDetailId = noteId;
  state.recordReturnFocus = document.activeElement;
  renderRecordSheet();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 모험 기록 화면을 닫고 포커스를 되돌린다.
 * 호출 예시: closeRecordSheet()
 */
function closeRecordSheet() {
  if (!state.recordSheetOpen) {
    return;
  }

  // 상세를 보고 있었다면 목록으로만 돌아갑니다.
  if (state.recordDetailId) {
    state.recordDetailId = "";
    renderRecordSheet();
    return;
  }

  state.recordSheetOpen = false;
  renderRecordSheet();

  const target = state.recordReturnFocus;
  if (target instanceof HTMLElement && target.isConnected) {
    target.focus({ preventScroll: true });
  }
  state.recordReturnFocus = null;
}

/**
 * 입력: 없음.
 * 출력: 월 → 기록 배열 형태의 묶음.
 * 역할: 완료 기록을 월별로 묶고 각 월 안에서 최신순으로 둔다. (명세 §10 S13)
 * 호출 예시: const groups = groupNotesByMonth()
 */
function groupNotesByMonth() {
  // 월 키 → 기록 목록입니다.
  const groups = new Map();

  [...state.notes]
    .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
    .forEach((note) => {
      // 이 기록이 속한 월입니다. KST 기준으로 묶습니다.
      const dateKey = normalizeDateKey(note.createdAt);
      const monthKey = dateKey ? dateKey.slice(0, 7) : "날짜 미상";
      if (!groups.has(monthKey)) {
        groups.set(monthKey, []);
      }
      groups.get(monthKey).push(note);
    });

  return groups;
}

/**
 * 입력: YYYY-MM 문자열.
 * 출력: 화면에 표시할 월 제목.
 * 역할: 월 구분선을 한국어로 보여 준다.
 * 호출 예시: formatMonthLabel("2026-06")
 */
function formatMonthLabel(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    return monthKey;
  }

  return new Date(`${monthKey}-01T00:00:00+09:00`)
    .toLocaleDateString(getLanguageMeta(state.uiLanguage).locale, { year: "numeric", month: "long", timeZone: "Asia/Seoul" });
}

/**
 * 입력: 기록 식별자.
 * 출력: 이 기록에 연결된 축제 방문 또는 null.
 * 역할: 행사형 완료는 실제 방문한 행사명과 회차를 보존한다. (명세 §10 S13, §11.1)
 * 호출 예시: findFestivalVisitForNote(note)
 */
function findFestivalVisitForNote(note) {
  // 같은 날 같은 장소에서 기록된 축제 방문입니다.
  const noteDate = normalizeDateKey(note.createdAt);

  return (
    state.festivalVisits.find(
      (visit) => normalizeDateKey(visit.visitedAt) === noteDate && visit.title && note.title.includes("축제"),
    ) || null
  );
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 월별 목록과 기록 상세를 한 시트에서 그린다. (명세 §10 S13)
 * 호출 예시: renderRecordSheet()
 */
function renderRecordSheet() {
  // 모험 기록 시트 컨테이너입니다.
  const sheet = select("#record-sheet");

  if (!sheet) {
    return;
  }

  if (!state.recordSheetOpen) {
    sheet.hidden = true;
    sheet.replaceChildren();
    delete document.body.dataset.recordSheetOpen;
    return;
  }

  sheet.hidden = false;
  document.body.dataset.recordSheetOpen = "true";
  sheet.replaceChildren();

  const scrim = createElement("div", "quest-sheet__scrim");
  scrim.addEventListener("click", closeRecordSheet);

  const panel = createElement("section", "quest-sheet__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "record-sheet-title");

  // 현재 상세로 보고 있는 기록입니다.
  const detail = state.recordDetailId
    ? state.notes.find((note) => note.id === state.recordDetailId) || null
    : null;

  // 상단 고정 머리말입니다.
  const head = createElement("header", "quest-sheet__head px-dialog__bar");
  const titleGroup = createElement("div", "quest-sheet__title-group");
  const title = createElement("h2", "px-label", detail ? detail.title : "나의 모험 기록");
  title.id = "record-sheet-title";
  title.tabIndex = -1;
  titleGroup.append(title);

  const closeButton = createElement("button", "px-button px-button--ghost quest-sheet__close");
  closeButton.type = "button";
  closeButton.append(createElement("span", "px-sr-only", detail ? "목록으로" : "기록 닫기"));
  const closeIcon = createElement("span", "px-icon px-icon--sm", detail ? "arrow_back" : "close");
  closeIcon.setAttribute("aria-hidden", "true");
  closeButton.append(closeIcon);
  closeButton.addEventListener("click", closeRecordSheet);

  head.append(titleGroup, closeButton);
  panel.append(head);
  panel.append(detail ? createRecordDetail(detail) : createRecordList());
  sheet.append(scrim, panel);
  // 열린 시트 안에 포커스를 가둡니다. (명세 §13.3-5)
  trapFocus(panel);
  panel.querySelector("#record-sheet-title")?.focus({ preventScroll: true });
}

/**
 * 입력: 없음.
 * 출력: 월별 기록 목록 요소.
 * 역할: 완료 기록을 월·날짜 순으로 훑어볼 수 있게 한다. (명세 §10 S13)
 * 호출 예시: createRecordList()
 */
function createRecordList() {
  // 스크롤되는 본문입니다.
  const body = createElement("div", "quest-sheet__body");

  // 월별로 묶은 기록입니다.
  const groups = groupNotesByMonth();

  if (groups.size === 0) {
    const empty = createElement("div", "empty-state");
    empty.append(createElement("p", "empty-message", "아직 완료한 퀘스트가 없어요."));
    const browseButton = createElement("button", "px-button px-button--primary", "퀘스트 찾아보기");
    browseButton.type = "button";
    browseButton.addEventListener("click", () => {
      closeRecordSheet();
      openQuestSegment("find");
    });
    empty.append(browseButton);
    body.append(empty);
    return body;
  }

  // 전체 완료 수와 획득 XP 요약입니다.
  const stats = createElement("div", "stat-row");
  stats.append(
    createStatCell("완료", message("{count}개", { count: state.notes.length })),
    createStatCell("획득 XP", `${state.notes.reduce((sum, note) => sum + toNumber(note.earnedXp, 0), 0)}`),
    createStatCell("기간", message("{count}개월", { count: groups.size })),
  );
  body.append(stats);

  groups.forEach((notes, monthKey) => {
    // 월 구분 묶음입니다.
    const section = createElement("section", "record-month");
    section.append(createElement("h3", "section-title", formatMonthLabel(monthKey)));

    notes.forEach((note) => {
      // 기록 한 줄입니다. 누르면 상세로 갑니다.
      const row = createElement("button", "quest-line");
      row.type = "button";

      const main = createElement("div", "quest-line__main");
      main.append(createElement("span", "quest-line__title", note.title));
      main.append(createElement("span", "quest-line__place", note.placeName));

      // 행사형은 실제 방문한 행사명과 회차를 함께 남깁니다. (명세 §10 S13)
      const visit = findFestivalVisitForNote(note);
      if (visit) {
        main.append(
          createElement("span", "quest-line__note event-note", message("{title} · {edition} 방문", { title: visit.title, edition: visit.editionId })),
        );
      }

      const meta = createElement("span", "quest-line__meta");
      meta.append(
        createElement("span", "px-counter", formatDate(note.createdAt)),
        createElement("span", "px-counter", `+${toNumber(note.earnedXp, 0)} XP`),
      );
      main.append(meta);

      row.append(main);
      row.addEventListener("click", () => openRecordSheet(note.id));
      section.append(row);
    });

    body.append(section);
  });

  return body;
}

/**
 * 입력: 기록 항목.
 * 출력: 기록 상세 요소.
 * 역할: 완료 기록의 세부 내용과 편집, 공유 카드를 제공한다. (명세 §10 S13)
 * 호출 예시: createRecordDetail(note)
 */
function createRecordDetail(note) {
  const body = createElement("div", "quest-sheet__body");

  // 언제 어디서 완료했는지입니다.
  const summary = createElement("section", "px-panel px-panel--inset");
  summary.append(createElement("span", "px-label quest-sheet__eyebrow", "완료 기록"));
  summary.append(createElement("p", "px-body", `${note.placeName} · ${formatDate(note.createdAt)}`));
  summary.append(createElement("p", "data-note", `획득 ${toNumber(note.earnedXp, 0)} XP`));
  body.append(summary);

  // 행사형이면 실제 방문한 행사명과 회차를 보존해 보여 줍니다. (명세 §10 S13, §11.1)
  const visit = findFestivalVisitForNote(note);
  if (visit) {
    const eventPanel = createElement("section", "px-panel");
    eventPanel.append(createElement("h3", "section-title", "방문한 행사"));
    eventPanel.append(createElement("p", "px-label", visit.title));
    eventPanel.append(createElement("p", "px-body", `${visit.editionId} · ${visit.venueName || message("장소 미상")}`));
    body.append(eventPanel);
  }

  // 획득한 뱃지입니다.
  if ((note.badges || []).length > 0) {
    const badgePanel = createElement("section", "px-panel");
    badgePanel.append(createElement("h3", "section-title", "획득 보상"));
    const row = createElement("div", "card-summary");
    (note.badges || []).forEach((badge) => row.append(createElement("span", "px-tag", badge)));
    badgePanel.append(row);
    body.append(badgePanel);
  }

  // 인증 사진입니다. 본인에게만 보이고 공유 카드에는 넣지 않습니다. (명세 §10 S13, §15.2)
  if (note.photoRef) {
    const photoPanel = createElement("section", "px-panel");
    photoPanel.append(createElement("h3", "section-title", "인증 사진"));
    photoPanel.append(
      createElement("p", "data-note", "본인만 볼 수 있어요. 공유 카드에는 들어가지 않습니다."),
    );
    body.append(photoPanel);
  }

  // 일기·리뷰 편집입니다. (명세 §10 S13 기록 상세·편집)
  // 서버가 entry 를 주지 않은 기록도 있어 안전하게 읽습니다.
  const entry = note.entry || { type: "diary", body: "" };
  const entryPanel = createElement("section", "px-panel");
  entryPanel.append(createElement("h3", "section-title", entry.type === "review" ? "리뷰" : "일기"));

  const entryInput = document.createElement("textarea");
  entryInput.id = "record-entry-input";
  entryInput.rows = 4;
  entryInput.value = getNoteDraft(note).body;
  entryInput.setAttribute("aria-label", "기록 내용");
  entryPanel.append(entryInput);

  const saveRow = createElement("div", "account-field__controls");
  const saveButton = createElement("button", "px-button px-button--primary", "기록 저장");
  saveButton.type = "button";
  saveButton.disabled = Boolean(getNoteDraft(note).pending);
  saveButton.addEventListener("click", () => saveRecordEntry(note, entryInput.value));
  saveRow.append(saveButton);
  entryPanel.append(saveRow);
  body.append(entryPanel);

  // 시스템 공유 카드입니다. 닉네임·장소·뱃지·꿈돌이로만 구성합니다. (명세 §10 S13)
  body.append(createShareCard(note));

  if (state.recordMessage) {
    const notice = createElement("p", "data-note", state.recordMessage);
    notice.setAttribute("aria-live", "polite");
    body.append(notice);
  }

  return body;
}

/**
 * 입력: 기록 항목.
 * 출력: 공유 카드 요소.
 * 역할: 닉네임·장소·뱃지·꿈돌이만 담은 공유 카드를 보여 준다. 인증 사진은 넣지 않는다. (명세 §10 S13, §15.2)
 * 호출 예시: createShareCard(note)
 */
function createShareCard(note) {
  const panel = createElement("section", "px-panel");
  panel.append(createElement("h3", "section-title", "공유 카드"));

  // 카드 본문입니다.
  const card = createElement("div", "share-card");

  // 대표 꿈돌이 그림입니다.
  const featured = getSelectedGgumdori();
  if (featured?.imageRef) {
    const image = document.createElement("img");
    image.className = "share-card__art";
    image.src = toAnimatedGgumdoriRef(featured.imageRef);
    image.alt = "";
    card.append(image);
  }

  const meta = createElement("div", "share-card__meta");
  meta.append(createElement("span", "share-card__name", displayNickname(state.user.nickname) || localize("모험가", "Adventurer")));
  meta.append(createElement("span", "share-card__place", note.placeName));
  if ((note.badges || []).length > 0) {
    meta.append(createElement("span", "share-card__badge", note.badges[0]));
  }
  card.append(meta);
  panel.append(card);

  panel.append(
    createElement("p", "data-note", "닉네임·장소·뱃지·꿈돌이만 담습니다. 인증 사진은 공유되지 않아요."),
  );

  return panel;
}

/**
 * 입력: 기록 항목과 새 본문.
 * 출력: 저장 Promise.
 * 역할: 일기·리뷰 내용을 고쳐 저장한다. (명세 §10 S13)
 * 호출 예시: await saveRecordEntry(note, "오늘의 기록")
 */
async function saveRecordEntry(note, body) {
  // 저장 결과가 속한 계정과 기록 편집 초안입니다.
  const isCurrentSession = captureSession();
  const draft = getNoteDraft(note);
  if (!isCurrentSession() || draft.pending) {
    return;
  }
  draft.body = String(body || "").trim();
  await saveNoteEntry(note.id);
  if (!isCurrentSession()) {
    return;
  }
  state.recordMessage = state.noteDrafts[note.id]?.message || "";
  renderRecordSheet();
}

/**
 * 입력: 시트 패널 요소.
 * 출력: 없음.
 * 역할: 열린 시트 안에서만 Tab 이 돌도록 포커스를 가둔다. (명세 §13.3-5)
 *       시트가 사라지면 리스너도 함께 사라지므로 따로 해제하지 않는다.
 * 호출 예시: trapFocus(panel)
 */
function trapFocus(panel) {
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") {
      return;
    }

    // 시트 안에서 초점을 받을 수 있는 요소들입니다.
    const focusable = [
      ...panel.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => el.offsetParent !== null || el === document.activeElement);

    if (focusable.length === 0) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    // 끝에서 앞으로, 처음에서 뒤로 넘어가게 감쌉니다.
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

/**
 * 입력: 없음.
 * 출력: 오버레이를 하나 닫았는지 여부.
 * 역할: 뒤로가기가 화면을 넘기기 전에 열려 있는 시트를 위에서부터 하나만 닫는다. (명세 §7.4)
 * 호출 예시: if (closeTopOverlay()) return;
 */
function closeTopOverlay() {
  // 나중에 연 것이 위에 있으므로 이 순서로 검사합니다. 꿈돌이 선택 시트는 촬영 화면 위에도 뜹니다.
  if (document.body.dataset.minigameOpen) {
    notifyCompanion("close-game");
    return true;
  }
  if (state.taxiCard) {
    closeTaxiCard();
    return true;
  }
  if (state.isTravelHelpOpen) {
    closeTravelHelp();
    return true;
  }
  if (state.routePlanner) {
    closeRoutePlanner();
    return true;
  }
  if (state.isCharacterSheetOpen) {
    closeCharacterSheet();
    return true;
  }
  if (state.ggumdoriPickerOpen) {
    closeGgumdoriPickerSheet();
    return true;
  }
  if (photoStudio.isOpen()) {
    photoStudio.requestClose();
    return true;
  }
  if (state.recordSheetOpen) {
    closeRecordSheet();
    return true;
  }
  if (state.planSheetOpen) {
    closePlanSheet();
    return true;
  }
  if (state.tasteSurvey) {
    if (state.tasteSurvey.step > 0 && !state.tasteSurvey.isSaving) {
      moveTasteSurvey(state.tasteSurvey.step - 1);
    } else if (!state.tasteSurvey.isSaving) {
      closeTasteSurvey();
    }
    return true;
  }
  if (state.weatherSheetOpen) {
    closeWeatherSheet();
    return true;
  }
  if (state.catalogSheetId) {
    closeCatalogSheet();
    return true;
  }
  if (state.questSheetId) {
    closeQuestSheet();
    return true;
  }
  if (state.courseSheet) {
    closeCourseSheet();
    return true;
  }
  if (state.isEventSheetOpen) {
    // 행사에서 연 상세가 위에 있으면 상세만 닫습니다.
    if (state.placeDetailSheet) {
      closePlaceDetailSheet();
    } else {
      closeEventSheet();
    }
    return true;
  }
  if (state.isFilterSheetOpen) {
    closeFilterSheet();
    return true;
  }
  if (guideTalk.isOpen()) {
    guideTalk.close();
    return true;
  }

  return false;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 전체 화면을 현재 상태 기준으로 다시 그린다.
 * 호출 예시: renderAll()
 */
function renderAll() {
  renderAppHeader();
  renderIndexTabs();
  renderDrawerProfile();
  renderHomeContext();
  renderProfile();
  renderHomeRecommendations();
  renderRecommendationMeta();
  renderRecommendations();
  renderAdventure();
  renderMapView();
  renderPlannedQuestList();
  renderToday();
  renderCourseSheet();
  renderNotes();
  renderWeather();
  renderWeatherSheet();
  renderPlanSheet();
  renderAccountPanel();
  renderCollection();
  renderCatalogSheet();
  renderGgumdoriPickerSheet();
  renderQuestSheet();
  renderActionDialog();
}

/**
 * 입력: 함께 고를 카테고리 코드 목록. 비우면 전체다.
 * 출력: 없음.
 * 역할: 카테고리 필터 버튼 상태와 추천 목록을 갱신한다.
 * 호출 예시: setCategories(["science", "bread"])
 */
function setCategories(categories) {
  if (!ensureSessionReady()) {
    return;
  }

  state.selectedCategories = categories.filter((category) => category !== "all" && CATEGORY_LABELS[category]);
  // 타슈를 고르면 퀘스트가 없는 날에도 대여소를 볼 수 있게 합니다.
  if (state.selectedCategories.includes("tashu")) {
    tashuStations.show({ auto: true });
  } else {
    tashuStations.hideAuto();
  }
  state.explorationMode === "planned"
    ? (state.plannedCategories = state.selectedCategories)
    : (state.currentCategories = state.selectedCategories);

  renderHomeContext();

  loadRecommendations().catch(() => {
    renderRecommendations();
  });
}

/**
 * 입력: Geolocation API 옵션.
 * 출력: 현재 위치 Position Promise.
 * 역할: 위치 권한 요청을 Promise 흐름으로 감싸 완료 인증과 추천 기준 위치에서 함께 사용한다.
 * 호출 예시: const position = await readCurrentPosition({ enableHighAccuracy: true })
 */
function readCurrentPosition(options = {}) {
  if (!navigator.geolocation) {
    return Promise.reject(new Error("이 브라우저에서는 위치 기능을 사용할 수 없습니다."));
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * 입력: Geolocation API 옵션, 남은 재시도 횟수.
 * 출력: 현재 위치 Position Promise.
 * 역할: 실내/재부팅 직후처럼 Wi-Fi 기반 위치추정이 느려 첫 시도가 타임아웃나는 경우를 대비해,
 *       실패 시 지정된 횟수만큼 곧바로 재시도한 뒤에도 안 되면 그제서야 예외를 던진다.
 * 호출 예시: const position = await readCurrentPositionWithRetry({ enableHighAccuracy: true, timeout: 15000 }, 1)
 */
async function readCurrentPositionWithRetry(options = {}, retries = 1) {
  try {
    return await readCurrentPosition(options);
  } catch (error) {
    if (retries <= 0) {
      throw error;
    }
    return readCurrentPositionWithRetry(options, retries - 1);
  }
}

/**
 * 입력: 위도/경도 두 쌍.
 * 출력: 두 좌표 사이의 대략적인 거리(미터).
 * 역할: GPS 오차 좌표를 걸러내는 판정에만 쓸 근사 거리를 구한다(정밀한 지도 표시용 계산이 아님).
 * 호출 예시: const meters = approximateDistanceMeters(36.35, 127.38, 47.52, 18.96)
 */
function approximateDistanceMeters(lat1, lng1, lat2, lng2) {
  // 변수 의미: 지구 평균 반지름(미터)입니다.
  const earthRadiusMeters = 6371000;
  const deltaLat = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(deltaLng / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// 변수 의미: 대전 기준 좌표에서 이 거리(미터)를 넘어서면 GPS 오차로 보고 실측 위치를 거부한다.
// 대한민국 전역을 넉넉히 덮는 반경이라, 국내 사용자의 정상적인 위치는 절대 이 값을 넘지 않는다.
const PLAUSIBLE_LOCATION_RADIUS_METERS = 300000;

/**
 * 입력: 브라우저 Geolocation Position.
 * 출력: 화면 상태에 저장할 위치 객체.
 * 역할: 실측 좌표와 정확도를 추천 기준 위치 형식으로 변환한다. 대전 지역과 너무 먼 좌표는
 *       기기/네트워크 위치추정 오차로 보고 예외를 던져 호출자가 fallback 위치로 처리하게 한다.
 * 호출 예시: state.location = normalizeMeasuredLocation(position)
 */
function normalizeMeasuredLocation(position) {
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
    throw new Error("위치 정보가 대전 지역과 너무 멀어 확인할 수 없습니다. 위치 서비스를 다시 확인해주세요.");
  }

  return {
    lat: coordinates.latitude,
    lng: coordinates.longitude,
    accuracyMeters,
    label: `내 위치 (오차 ${Math.round(accuracyMeters)}m)`,
    measured: true,
  };
}

/**
 * 입력: 바이트 수.
 * 출력: 화면 표시용 용량 문자열.
 * 역할: 업로드 제한 초과 메시지를 사람이 읽기 쉽게 만든다.
 * 호출 예시: const text = formatBytes(10485760)
 */
function formatBytes(bytes) {
  // 변수 의미: 숫자로 변환한 바이트 값입니다.
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) {
    return "0MB";
  }
  return `${Math.round((size / 1024 / 1024) * 10) / 10}MB`;
}

/**
 * 입력: 업로드 오류 객체.
 * 출력: 사용자에게 보여줄 업로드 실패 문구.
 * 역할: Object Storage 설정 누락, 인증 만료, 네트워크 오류를 구분한다.
 * 호출 예시: const message = getEvidenceUploadFailureMessage(error)
 */
function getEvidenceUploadFailureMessage(error) {
  if (isUnauthorizedError(error)) {
    return "로그인이 풀려 사진을 올리지 못했어요.";
  }
  if (Number(error?.status) === 503) {
    return "지금은 사진을 확인할 수 없어요. 잠시 뒤 다시 올려 주세요.";
  }
  return error?.payload?.message || error?.message || "사진 업로드에 실패했습니다.";
}

/**
 * 입력: presigned 업로드 정보와 이미지 파일.
 * 출력: 업로드 완료 Promise.
 * 역할: 앱 서버를 경유하지 않고 Object Storage로 사진 파일을 전송한다.
 * 호출 예시: await uploadEvidenceFile(upload, file)
 */
async function uploadEvidenceFile(upload, file) {
  // 변수 의미: Object Storage 업로드 응답입니다.
  const response = await fetch(upload.url, {
    method: upload.method || "PUT",
    headers: upload.headers || { "Content-Type": file.type },
    body: file,
  });

  if (!response.ok) {
    throw new Error(`Object Storage 업로드 실패: ${response.status}`);
  }
}

/**
 * 입력: 추천 항목, 영수증 사진 파일 또는 심사용 예시 영수증.
 * 출력: 확인 처리 Promise.
 * 역할: 영수증을 저장소에 올리지 않고 서버로 보내 대조하고, 맞으면 완료 요청에 붙일 확인 서명을 보관한다.
 * 호출 예시: await handleReceipt(recommendation, file)
 */
async function handleReceipt(recommendation, source) {
  if (!ensureSessionReady()) {
    return;
  }
  // 이전 계정의 확인 결과를 새 세션에 반영하지 않습니다.
  const isCurrentSession = captureSession();
  const instanceId = recommendation.instanceId;
  const show = (evidence) => {
    if (isCurrentSession()) {
      state.evidenceUploads[instanceId] = evidence;
      renderAll();
    }
  };
  show({ status: "uploading" });
  let imageData;
  try {
    imageData = await encodeReceipt(source);
  } catch (error) {
    show({ status: "failed", message: "이 사진은 열 수 없어요. JPG나 PNG 사진으로 다시 올려 주세요." });
    return;
  }
  if (!isCurrentSession()) {
    return;
  }
  try {
    const { requirementCheck, receiptProof } = await fetchJson("/api/ocr/receipt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questInstanceId: instanceId, imageData }),
    });
    show(receiptProof
      ? { status: "uploaded", receiptProof }
      : { status: "failed", message: getReceiptProblems(requirementCheck).map((text) => message(text)).join(" ") });
  } catch (error) {
    show({ status: "failed", message: getEvidenceUploadFailureMessage(error) });
  }
}

/**
 * 입력: 추천 항목과 사용자가 선택한 이미지 파일.
 * 출력: 업로드 처리 Promise.
 * 역할: presigned URL 발급, Object Storage 직접 업로드, 업로드 완료 표시를 순서대로 수행한다.
 * 호출 예시: await handleQuestEvidenceUpload(recommendation, file)
 */
async function handleQuestEvidenceUpload(recommendation, file) {
  if (!ensureSessionReady()) {
    return;
  }

  // URL 발급과 업로드 각 단계 사이에 같은 계정인지 확인합니다.
  const isCurrentSession = captureSession();

  // 변수 의미: 업로드 대상 퀘스트 인스턴스 ID입니다.
  const instanceId = recommendation.instanceId;
  // 변수 의미: 업로드 목적입니다.
  const purpose = "quest_photo";
  // 변수 의미: 브라우저가 제공한 이미지 Content-Type입니다.
  const contentType = file.type || "image/jpeg";

  if (file.size > DEFAULT_EVIDENCE_MAX_UPLOAD_BYTES) {
    state.evidenceUploads[instanceId] = {
      status: "failed",
      fileName: file.name,
      message: message("{size} 이하 사진만 올릴 수 있어요.", { size: formatBytes(DEFAULT_EVIDENCE_MAX_UPLOAD_BYTES) }),
    };
    renderAll();
    return;
  }

  state.evidenceUploads[instanceId] = {
    status: "uploading",
    fileName: file.name,
    contentType,
    purpose,
  };
  renderAll();

  try {
    // Object Storage 업로드 URL 발급 응답입니다.
    const upload = await fetchJson("/api/object-storage/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purpose,
        contentType,
        questInstanceId: instanceId,
      }),
    });

    if (!isCurrentSession()) {
      return;
    }

    if (file.size > toNumber(upload.maxUploadBytes, DEFAULT_EVIDENCE_MAX_UPLOAD_BYTES)) {
      throw new Error(message("{size} 이하 사진만 올릴 수 있어요.", { size: formatBytes(upload.maxUploadBytes) }));
    }

    await uploadEvidenceFile(upload, file);

    if (!isCurrentSession()) {
      return;
    }

    // 변수 의미: 업로드 완료 후 완료 요청에 첨부할 증빙 상태입니다.
    const evidence = {
      status: "uploaded",
      fileName: file.name,
      contentType: upload.contentType || contentType,
      purpose,
      objectKey: upload.objectKey,
      uploadedAt: new Date().toISOString(),
    };
    state.evidenceUploads[instanceId] = evidence;
    updateSystemStatus(true, "인증 사진 업로드 완료");
    renderAll();
  } catch (error) {
    if (!isCurrentSession()) {
      return;
    }
    state.evidenceUploads[instanceId] = {
      status: "failed",
      fileName: file.name,
      contentType,
      purpose,
      message: getEvidenceUploadFailureMessage(error),
    };
    updateSystemStatus(state.apiHealthy, getEvidenceUploadFailureMessage(error));
    renderAll();
  }
}

/**
 * 입력: 추천 항목.
 * 출력: 완료 인증 요청 본문 Promise.
 * 역할: 장소 좌표가 아니라 사용자의 실측 GPS 좌표로 완료 요청을 만든다.
 * 호출 예시: const body = await buildCompletionBody(recommendation)
 */
async function buildCompletionBody(recommendation) {
  // GPS 대기 중 계정이 바뀌면 위치와 인증 증빙을 새 세션에서 읽지 않습니다.
  const isCurrentSession = captureSession();
  if (state.user.isReviewAccount) {
    // 서버가 고른 장소에 도착한 것으로 처리하므로 실제 위치를 묻지 않습니다.
    return { receiptProof: state.evidenceUploads[recommendation?.instanceId || ""]?.receiptProof || "" };
  }
  updateSystemStatus(state.apiHealthy, "현재 위치 확인 중");

  // 완료 버튼을 누른 순간의 실측 위치입니다.
  const position = await readCurrentPosition({
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 0,
  });

  if (!isCurrentSession()) {
    throw new Error("completion session changed");
  }

  // 화면과 지도에 반영할 실측 위치입니다.
  const measuredLocation = normalizeMeasuredLocation(position);
  state.location = measuredLocation;
  state.walkPosition = null;
  syncNaverPositionMarker();

  // 변수 의미: 현재 퀘스트에 업로드된 사진 증빙 상태입니다.
  const evidence = state.evidenceUploads[recommendation?.instanceId || ""];
  // 변수 의미: 완료 요청에 첨부할 Object Storage 객체 키입니다.
  const objectKey = evidence?.objectKey || "";

  // 공통 축제라면 사용자가 고른 실제 행사 회차입니다. (명세 §11.1)
  const festivalTarget = recommendation?.isCommonFestival ? getSelectedFestivalTarget(recommendation) : null;

  return {
    latitude: measuredLocation.lat,
    longitude: measuredLocation.lng,
    accuracyMeters: Math.round(measuredLocation.accuracyMeters),
    // 완료에는 canonicalQuestId 와 실제 행사 정보를 함께 저장합니다. (명세 §11.1)
    canonicalQuestId: recommendation?.questId || "",
    eventId: festivalTarget?.eventId || "",
    editionId: festivalTarget?.editionId || "",
    eventTitle: festivalTarget?.title || "",
    eventVenueName: festivalTarget?.venueName || "",
    visitedAt: new Date().toISOString(),
    photoAttached: Boolean(objectKey),
    photoRef: objectKey,
    objectKey,
    contentType: evidence?.contentType || "",
    receiptProof: evidence?.receiptProof || "",
    checklistComplete: true,
    targetPlaceName: recommendation?.placeName || "",
  };
}

/**
 * 입력: 퀘스트 액션 이름과 API 실패 응답.
 * 출력: 사용자에게 보여줄 실패 문구.
 * 역할: 서버의 인증 거부 사유를 간결한 화면 상태 문구로 바꾼다.
 * 호출 예시: const message = getActionFailureMessage("complete", result)
 */
function getActionFailureMessage(action, actionResult) {
  // 서버가 반환한 업무 실패 사유입니다.
  const reason = actionResult?.reason || actionResult?.verification?.reason || "";

  // 완료 실패 사유별 안내 문구입니다.
  const completionMessages = {
    invalid_location: "현재 위치를 확인하지 못해 완료하지 못했어요.",
    low_gps_accuracy: "위치가 정확하지 않아 인증하지 못했어요. 하늘이 보이는 곳에서 다시 눌러 주세요.",
    place_cache_missing: "장소 위치를 확인하지 못했어요. 잠시 뒤 다시 눌러 주세요.",
    outside_radius: "아직 장소에서 50m 넘게 떨어져 있어요. 조금 더 가까이 가서 눌러 주세요.",
    receipt_required: "영수증을 먼저 확인해야 해요. 퀘스트를 열어 영수증 사진을 올려 주세요.",
    already_completed: "이미 완료된 퀘스트입니다.",
    quest_not_found: "퀘스트를 찾을 수 없습니다.",
  };

  if (action === "complete") {
    return completionMessages[reason] || "위치 인증 조건이 맞지 않아 완료하지 못했어요.";
  }

  return "퀘스트 요청을 처리하지 못했습니다.";
}

/**
 * 입력: 오류 객체와 퀘스트 액션 이름.
 * 출력: 사용자에게 보여줄 요청 실패 문구.
 * 역할: 네트워크·위치 권한·인증 오류별로 로컬 상태를 바꾸지 않았음을 알린다.
 * 호출 예시: const message = getRequestFailureMessage(error, "complete")
 */
function getRequestFailureMessage(error, action) {
  if (isUnauthorizedError(error)) {
    return "로그인이 풀렸어요. 다시 시작해 주세요.";
  }

  if (
    error?.name === "GeolocationPositionError" ||
    Number.isInteger(error?.code) ||
    String(error?.message || "").includes("위치")
  ) {
    return "현재 위치 권한이 필요합니다. 위치 권한을 허용한 뒤 다시 시도하세요.";
  }

  if (action === "complete") {
    return "위치 인증에 실패했어요. 다시 시도해 주세요.";
  }

  return "처리하지 못했어요. 다시 시도해 주세요.";
}

/**
 * 입력: 퀘스트 액션, 추천 항목, API 결과, 선택 메시지.
 * 출력: 없음.
 * 역할: 수락과 완료 버튼 처리 결과를 팝업으로 보여줄 상태를 만든다.
 * 호출 예시: showQuestActionDialog("complete", recommendation, result)
 */
function showQuestActionDialog(action, recommendation, actionResult = {}, messageText = "", additionalVisit = false) {
  // 변수 의미: 완료 버튼인지 여부입니다.
  const isComplete = action === "complete";
  // 변수 의미: 액션이 성공으로 처리됐는지 여부입니다.
  const succeeded = isComplete ? actionResult?.ok !== false : !actionResult?.error;
  // 변수 의미: 현재 퀘스트에 연결된 증빙 업로드 상태입니다.
  const evidence = state.evidenceUploads[recommendation?.instanceId || ""];
  // 변수 의미: 팝업에 표시할 세부 정보 목록입니다.
  const questTitle = recommendation?.questTitle || "퀘스트";
  const placeName = recommendation?.placeName || "장소 정보 없음";
  // 퀘스트 이름에 장소 이름이 들어 있으면 같은 말을 두 번 적지 않습니다.
  const details = questTitle.includes(placeName) ? [questTitle] : [questTitle, placeName];

  if (isComplete && actionResult?.verification) {
    // 심사용 계정은 실제 위치를 확인하지 않았다는 사실을 그대로 보여 줍니다.
    if (succeeded) {
      details.push(message(
        actionResult.verification.decisionBasis === "review_location" ? "심사용 위치로 확인" : "위치 확인 완료",
      ));
    }
    if (actionResult.verification.receiptPassed) {
      details.push(message("영수증 확인 완료"));
    }
    if (actionResult.verification.distanceMeters !== undefined) {
      details.push(message("장소까지 {meters}m", { meters: actionResult.verification.distanceMeters }));
    }
  }

  if (evidence?.objectKey) {
    details.push(message("{name} 첨부 완료", { name: message("인증 사진") }));
  }

  // 추가 방문은 이미 공통 보상을 받았다는 점을 완료 후에도 알립니다. (명세 §11.2)
  if (additionalVisit && succeeded) {
    // 이번에 방문한 행사입니다. 실제 방문한 행사만 적습니다. (명세 §10 S07 행사형)
    const visitedTarget = getSelectedFestivalTarget(recommendation);
    if (visitedTarget) {
      details.push(message("방문한 행사: {title}", { title: visitedTarget.title }));
    }
    details.push("공통 보상은 이미 받았어요. 새 뱃지·꿈돌이·XP는 지급되지 않습니다.");
  }

  state.actionDialog = {
    title: succeeded
      ? additionalVisit
        ? "추가 방문 기록됨"
        : "퀘스트 완료 확인"
      : "퀘스트 처리 실패",
    message: messageText || (succeeded ? "처리되었어요." : "처리하지 못했어요."),
    details: details.filter(Boolean),
    tone: succeeded ? "success" : "warning",
    // GPS 완료가 성공한 경우에만 보상 연출을 얹습니다.
    // 공통 축제의 추가 방문에는 보상 연출을 재생하지 않습니다. (명세 §10 S08, §11.2)
    reward: isComplete && succeeded && !additionalVisit ? resolveCompletionReward(actionResult) : null,
  };
  if (state.actionDialog.reward?.ggumdoriId) {
    // 도감을 열어 볼 때까지 도감 탭에 새 소식 표시를 남깁니다.
    state.hasNewGgumdori = true;
    renderIndexTabs();
  }
  renderActionDialog();
}

/**
 * 입력: 액션 대상 추천 항목.
 * 출력: 보상 연출에 쓸 표시 정보.
 * 역할: 퀘스트에 1:1:1 로 묶인 rewardPair 를 연출에 그대로 넘긴다. (명세 §5.1, §10 S08)
 * 호출 예시: resolveRewardBadge(recommendation)
 */
function resolveCompletionReward(actionResult) {
  const completion = actionResult?.completion || {};
  const badges = Array.isArray(completion.badges?.earnedBadges)
    ? completion.badges.earnedBadges
    : [];
  const unlocked = Array.isArray(completion.unlockedGgumdori)
    ? completion.unlockedGgumdori
    : [];
  if (badges.length === 0 && unlocked.length === 0) {
    return null;
  }

  const badge = badges[0] || {};
  const ggumdori = unlocked[0] || {};
  return {
    name: badge.name || badge.badgeName || ggumdori.name || "새 보상",
    category: normalizeCategory(ggumdori.themeCategory || ggumdori.theme_category || badge.categoryCode || badge.category || "default"),
    tier: toNumber(ggumdori.tier || badge.tier, 1),
    badgeImageRef: badge.imageRef || badge.image_ref || "",
    ggumdoriId: ggumdori.id || ggumdori.variantId || "",
    ggumdoriName: ggumdori.name || ggumdori.variantName || "",
    ggumdoriImageRef: ggumdori.imageRef || ggumdori.image_ref || "",
    rewardXp: toNumber(completion.earnedXp, 0),
    level: toNumber(state.user.level, 0),
    levelProgressPercent: getProgressPercent(state.user.xp, state.user.nextLevelXp),
  };
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 액션 결과 팝업을 닫는다.
 * 호출 예시: closeActionDialog()
 */
function closeActionDialog() {
  state.actionDialog = null;
  renderActionDialog();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 수락과 완료 결과 팝업 DOM을 현재 상태와 동기화한다.
 * 호출 예시: renderActionDialog()
 */
function renderActionDialog() {
  // 기존 액션 팝업 요소입니다.
  const existingDialog = select("#quest-action-dialog");
  if (existingDialog) {
    existingDialog.remove();
  }

  if (!state.actionDialog) {
    return;
  }

  // 팝업 배경 요소입니다.
  const overlay = createElement("div", "action-dialog-overlay");
  overlay.id = "quest-action-dialog";
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) {
      closeActionDialog();
    }
  });

  // 팝업 본문 요소입니다.
  const dialog = createElement("section", `action-dialog action-dialog--${state.actionDialog.tone}`);
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "quest-action-dialog-title");

  // 팝업 제목 요소입니다.
  const title = createElement("h2", "", state.actionDialog.title);
  title.id = "quest-action-dialog-title";

  // 팝업 안내 문구 요소입니다.
  const notice = createElement("p", "", state.actionDialog.message);
  // 팝업 세부 정보 목록입니다.
  const detailList = createElement("ul", "action-dialog-details");
  state.actionDialog.details.forEach((detail) => {
    detailList.append(createElement("li", "", detail));
  });

  // 팝업 닫기 버튼입니다.
  const closeButton = createElement("button", "primary-action", "확인");
  closeButton.type = "button";
  closeButton.addEventListener("click", closeActionDialog);

  dialog.append(title, notice, detailList);

  // 보상 연출이 없는 안내에는 대표 꿈돌이가 결과에 맞는 표정으로 함께 나옵니다.
  if (!state.actionDialog.reward) {
    dialog.prepend(createGgumdoriEmote(
      getGgumdoriImageRef(getSelectedGgumdori()),
      state.actionDialog.tone === "success" ? "happy" : "sad",
    ));
  }

  // GPS 인증 성공 연출입니다. 노드를 붙이는 순간 900ms 연출이 시작됩니다.
  if (state.actionDialog.reward) {
    dialog.prepend(createRewardFx(state.actionDialog.reward));
    playRewardFlash();

    // 보상 화면에는 도감에서 보기를 함께 둡니다. 900ms 에 함께 나타납니다. (명세 §10 S08)
    const rewardActions = createElement("div", "reward-actions");
    const catalogButton = createElement("button", "secondary-action", "도감에서 보기");
    catalogButton.type = "button";
    catalogButton.addEventListener("click", () => {
      // 방금 얻은 꿈돌이를 도감에서 바로 열어 줍니다.
      const earnedGgumdoriId = state.actionDialog?.reward?.ggumdoriId || "";
      closeActionDialog();
      setActiveView("collection");
      if (earnedGgumdoriId) {
        openCatalogSheet(earnedGgumdoriId);
      }
    });
    rewardActions.append(catalogButton, closeButton);
    dialog.append(rewardActions);
  } else {
    dialog.append(closeButton);
  }

  overlay.append(dialog);
  document.body.append(overlay);
  closeButton.focus({ preventScroll: true });
}

/**
 * 입력: 브라우저 Geolocation Position.
 * 출력: 추천 기준으로 쓸 위치 객체.
 * 역할: 대전 밖에서 열면 주변에 퀘스트가 없으므로 대전역에서 시작하는 것으로 본다.
 *       완료 인증은 이 값을 쓰지 않고 그 순간의 실측 위치를 따로 읽는다.
 * 호출 예시: state.location = toExplorationLocation(position)
 */
function toExplorationLocation(position) {
  const measured = normalizeMeasuredLocation(position);
  const distance = approximateDistanceMeters(measured.lat, measured.lng, FALLBACK_LOCATION.lat, FALLBACK_LOCATION.lng);
  return distance > DAEJEON_RADIUS_METERS ? { ...DAEJEON_STATION_LOCATION } : measured;
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 사용자 기기 위치를 가져와 추천 기준 좌표를 갱신한다.
 * 호출 예시: requestLocation()
 */
function requestLocation() {
  if (!ensureSessionReady()) {
    return;
  }

  readCurrentPositionWithRetry({ enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 }, 1)
    .then((position) => {
      state.location = toExplorationLocation(position);
      if (!state.location.measured) {
        updateSystemStatus(true, "지금은 대전 밖이라 대전역 주변을 보여 드려요.");
      }
    })
    .catch(() => {
      state.location = { ...FALLBACK_LOCATION };
      updateSystemStatus(false, "위치를 알 수 없어 대전시청 주변을 보여 드려요.");
    })
    .finally(() => {
      state.walkPosition = null;
      syncNaverPositionMarker();
      recenterNaverMapOnLocation(state.location);
      renderHomeContext();
      loadRecommendations();
    });
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: TAP-TO-START 로딩 화면이 떠 있는 동안 미리 위치를 요청해 둔다. 홈 화면에 도착한
 *       뒤에야 위치를 요청하면 기본 좌표가 잠깐 보였다가 실측 위치로 바뀌는 게 눈에 띄므로,
 *       로딩바가 사라지기 전에 끝내 그 전환 자체가 보이지 않게 한다. 세션 준비 여부와 무관하게
 *       항상 시도한다(ensureSessionReady()는 미동의 사용자를 동의 화면으로 강제 이동시키는
 *       부작용이 있어 로딩 중 호출에 부적합, 위치 요청 자체는 로그인 여부와 무관함).
 *       주의: setupStartScreenLoading()의 START_SCREEN_TASK_TIMEOUT_MS(8초)가 지나면 이 요청과
 *       무관하게 로딩화면은 강제로 사라진다. 이 함수의 대기 시간을 requestLocation()처럼 늘리면
 *       로딩화면이 사라진 뒤에도 이 요청이 계속 돌다가 뒤늦게 위치가 바뀌어 위 설명대로 전환이
 *       그대로 노출된다 — 그래서 재시도 없이 8초 예산 안에 끝나는 단발 시도로 짧게 유지한다.
 * 호출 예시: prefetchLocation()
 */
function prefetchLocation() {
  readCurrentPositionWithRetry({ enableHighAccuracy: true, timeout: 7000, maximumAge: 300000 }, 0)
    .then((position) => {
      state.location = toExplorationLocation(position);
      state.walkPosition = null;
      syncNaverPositionMarker();
    })
    .catch(() => {
      state.location = { ...FALLBACK_LOCATION };
      state.walkPosition = null;
      syncNaverPositionMarker();
    })
    .finally(() => {
      renderHomeContext();
      // 로그인 전이면 로그인한 뒤 첫 조회에서 이 위치를 씁니다.
      if (state.accessToken) {
        loadRecommendations();
      }
      markStartScreenTaskDone("geolocation");
    });
}

/**
 * 입력: 강제 새로고침 여부.
 * 출력: 추천 목록 로드 Promise.
 * 역할: 추천 API를 호출하고 실패 시 목업 데이터를 사용한다.
 * 호출 예시: await loadRecommendations(true)
 */
async function loadRecommendations(forceRefresh = false) {
  const mode = state.explorationMode;
  const location = getRecommendationLocation();
  const { selectedCategories } = state;
  const requestId = ++state.requestVersions.recommendation;
  const sessionVersion = state.sessionVersion;

  // 고른 카테고리 가운데 하나라도 맞는 곳을 서버가 모두 돌려줍니다.
  const themes = selectedCategories.map((category) => SERVER_THEMES[category]).filter(Boolean);
  if (themes.length === 0 && selectedCategories.length > 0) {
    state.recommendations = [];
    state.dataSource = "api";
    state.recommendationMeta = {
      sourceStatus: "unsupported_category",
      cacheHit: false,
      attribution: selectedCategories.includes("default")
        ? "기본 꿈돌이는 기본 지급되며, 연결된 퀘스트가 없습니다."
        : message("{category} 퀘스트는 준비 중입니다.", { category: message(CATEGORY_LABELS[selectedCategories[0]] || "선택한 분류") }),
      fetchedAt: "",
      expiresAt: "",
    };
    renderRecommendationMeta();
    renderHomeRecommendations();
    renderRecommendations();
    renderAdventure();
    renderMapView();
    loadNearbyShops();
    // 추천·인증 가게는 대전 전체 장소에 함께 옵니다. 한 번 받았으면 다시 받지 않습니다.
    loadMapPlaces();
    return;
  }

  const query = new URLSearchParams({
    lat: String(location.lat),
    lng: String(location.lng),
    category: "all",
    mode: getApiRecommendationMode(),
    lang: getLanguageMeta(state.uiLanguage).api,
    // 걸어서 갈 곳만이 아니라 대전 전체에서 고릅니다.
    reach: "city",
  });
  if (themes.length > 0) {
    query.set("theme", themes.join(","));
  }
  // 그날 열지 않는 축제를 서버가 빼도록 가는 날을 보냅니다.
  if (mode === "planned") {
    query.set("date", getQuestReferenceDate());
  }
  if (forceRefresh) {
    query.set("refresh", "1");
  }

  try {
    const payload = await fetchJson(`/api/recommendations?${query.toString()}`);
    if (!isCurrentRequest("recommendation", requestId, sessionVersion, mode)) {
      return;
    }
    state.recommendations = unwrapList(payload).map(normalizeRecommendation);
    if (selectedCategories.length > 0) {
      // 이미 시작한 퀘스트는 카테고리가 달라도 "진행 중"에 남겨 둡니다.
      state.recommendations = state.recommendations.filter((item) => (
        selectedCategories.includes(item.category) || isActiveQuest(item)
      ));
    }
    state.dataSource = "api";
    state.recommendationMeta = normalizeRecommendationMeta(payload);
  } catch (error) {
    if (!isCurrentRequest("recommendation", requestId, sessionVersion, mode)) {
      return;
    }
    state.recommendations = [...FALLBACK_RECOMMENDATIONS];
    state.dataSource = "fallback";
    state.recommendationMeta = {
      sourceStatus: "fallback:client_error",
      cacheHit: false,
      attribution: "관광정보 제공: 한국관광공사(TourAPI)",
      fetchedAt: "",
      expiresAt: "",
    };
  }

  renderRecommendationMeta();
  renderHomeRecommendations();
  renderRecommendations();
  renderAdventure();
  renderMapView();
  // 변수 의미: 추천이 새로 갱신될 때마다(언어 전환의 비동기 재번역 포함) 계획 목록도
  // 최신 번역 텍스트로 다시 그린다(renderPlannedQuestList의 liveItem 우선 로직 참고).
  renderPlannedQuestList();
  loadNearbyShops();
  loadMapPlaces();
}

/**
 * 입력: 퀘스트 인스턴스 식별자와 액션 이름.
 * 출력: 액션 처리 Promise.
 * 역할: 퀘스트 수락 또는 완료 API가 성공한 경우에만 로컬 상태를 갱신한다.
 * 호출 예시: await handleQuestAction("mock-nature-001", "accept")
 */
async function handleQuestAction(instanceId, action) {
  if (!ensureSessionReady()) {
    return;
  }
  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;

  // 액션에 따라 호출할 API 경로입니다.
  const path = `/api/quests/${encodeURIComponent(instanceId)}/${action}`;

  // 액션 대상 추천 항목입니다.
  const recommendation = state.recommendations.find((item) => item.instanceId === instanceId);

  state.pendingQuestActions[instanceId] = action;
  renderAll();

  try {
    // API 요청 옵션입니다.
    const requestOptions = { method: "POST" };

    if (action === "complete") {
      // 실측 GPS 기반 완료 인증 본문입니다.
      const completionBody = await buildCompletionBody(recommendation);
      if (sessionVersion !== state.sessionVersion || accessToken !== state.accessToken) {
        return;
      }
      requestOptions.headers = { "Content-Type": "application/json" };
      requestOptions.body = JSON.stringify(completionBody);
    }

    // 앱 서버에서 받은 액션 처리 결과입니다.
    const actionResult = await fetchJson(path, requestOptions);
    if (sessionVersion !== state.sessionVersion || accessToken !== state.accessToken) {
      return;
    }
    if (action === "complete" && actionResult.ok === false) {
      state.apiHealthy = true;
      // 변수 의미: 완료 실패 안내 문구입니다.
      const failureMessage = getActionFailureMessage(action, actionResult);
      updateSystemStatus(true, failureMessage);
      showQuestActionDialog(action, recommendation, actionResult, failureMessage);
      return;
    }

    // 이번 완료가 공통 축제의 추가 방문인지 여부입니다. (명세 §11.2)
    const additionalVisit = action === "complete" && isAdditionalFestivalVisit(recommendation);

    // 실제 방문한 행사만 기록합니다. 방문하지 않은 행사는 담지 않습니다. (명세 §11.1)
    if (action === "complete" && recommendation?.isCommonFestival) {
      recordFestivalVisit(recommendation, getSelectedFestivalTarget(recommendation));
    }

    // 액션 성공 후 반영할 상태입니다.
    const nextStatus = action === "complete" ? "completed" : "accepted";

    state.apiHealthy = true;
    state.questStatuses[instanceId] = nextStatus;
    persistQuestStatuses();

    if (action === "complete" && recommendation) {
      // 완료한 퀘스트는 오늘 다녀온 곳으로 자동으로 적습니다.
      recordTodayVisit(recommendation);
    }

    if (action === "complete") {
      await Promise.allSettled([loadUser(), loadBadges(), loadNotes(), loadGgumdori()]);
      await loadCatalog();
    }
    if (sessionVersion !== state.sessionVersion || accessToken !== state.accessToken) {
      return;
    }

    // 변수 의미: 액션 성공 안내 문구입니다. 성공 문구에는 실제 방문한 행사만 적습니다. (명세 §10 S07 행사형)
    const successMessage = additionalVisit
      ? "추가 방문으로 기록했어요"
      : action === "complete"
        ? state.user.isReviewAccount ? "심사용 인증 완료" : needsReceipt(recommendation) ? "위치와 영수증 인증 완료" : "위치 인증 완료"
        : "퀘스트를 시작했어요. 도착하면 완료 인증을 눌러 주세요.";
    updateSystemStatus(true, successMessage);
    // 시작은 짧은 알림이면 충분합니다. 보상이 있는 완료만 확인 창을 띄웁니다.
    if (action === "complete") {
      showQuestActionDialog(action, recommendation, actionResult, successMessage, additionalVisit);
    }
  } catch (error) {
    if (
      sessionVersion === state.sessionVersion &&
      accessToken === state.accessToken &&
      !isUnauthorizedError(error)
    ) {
      // 위치 권한 실패는 API 연결 상태를 바꾸지 않는다.
      const isLocationError =
        error?.name === "GeolocationPositionError" ||
        Number.isInteger(error?.code) ||
        String(error?.message || "").includes("위치");
      state.apiHealthy = isLocationError ? state.apiHealthy : false;
      // 변수 의미: 요청 실패 안내 문구입니다.
      const failureMessage = getRequestFailureMessage(error, action);
      updateSystemStatus(state.apiHealthy, failureMessage);
      showQuestActionDialog(action, recommendation, { ok: false, error }, failureMessage);
    }
  } finally {
    if (sessionVersion === state.sessionVersion && accessToken === state.accessToken) {
      delete state.pendingQuestActions[instanceId];
      renderAll();
    }
  }
}

/**
 * 입력: 사용자가 고른 서버 관심사 목록.
 * 출력: 저장 Promise.
 * 역할: 기존 6개 관심사를 /api/me/preferences의 평면 계약으로 저장합니다.
 * 호출 예시: await savePreferences()
 */
async function savePreferences() {
  const categories = state.interestDraft.filter((category) => INTEREST_CATEGORIES.includes(category));
  const requestId = ++state.requestVersions.preference;
  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;
  state.interestMessage = "관심사를 저장하는 중입니다.";

  try {
    const payload = await fetchJson("/api/me/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categories }),
    });
    if (
      !isCurrentRequest("preference", requestId, sessionVersion) ||
      accessToken !== state.accessToken
    ) {
      return;
    }
    state.preference = normalizePreference(payload);
    state.interestDraft = [...state.preference.categories];
    state.interestMessage = "관심사를 저장했어요.";
  } catch (error) {
    if (
      !isCurrentRequest("preference", requestId, sessionVersion) ||
      accessToken !== state.accessToken
    ) {
      return;
    }
    state.interestMessage = "관심사를 저장하지 못했어요.";
  }
  renderAccountPanel();
}

/**
 * 입력: 없음.
 * 출력: 대전 전체 관광지 로드 Promise.
 * 역할: GPS 좌표 없이 기존 citywide 관광지 API를 호출합니다.
 * 호출 예시: await loadAttractions()
 */
async function loadAttractions() {
  const requestId = ++state.requestVersions.attraction;
  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;
  // 서버가 저장된 관심사 전체로 정렬하도록 특정 첫 관심사로 제한하지 않습니다.
  const category = "all";
  state.attractionMessage = "관광지를 불러오는 중입니다.";

  try {
    const payload = await fetchJson(
      `/api/places/recommendations?category=${encodeURIComponent(category)}&lang=${getLanguageMeta(state.uiLanguage).api}`,
    );
    if (
      !isCurrentRequest("attraction", requestId, sessionVersion) ||
      accessToken !== state.accessToken
    ) {
      return;
    }
    state.attractions = unwrapList(payload).map((item) => {
      const place = item.place || item;
      return {
        ...item,
        placeName: String(place.title || place.placeName || place.name || place.address || "관광지"),
        lat: Number(place.latitude ?? place.lat),
        lng: Number(place.longitude ?? place.lng),
        category: PLACE_KINDS[place.placeKind]?.category || place.categoryCode || place.category || item.category || category,
      };
    });
    state.attractionLimit = 5;
    state.attractionMessage =
      state.attractions.length > 0 ? message("{count}곳을 찾았어요.", { count: state.attractions.length }) : "조건에 맞는 관광지가 없어요.";
  } catch (error) {
    if (
      !isCurrentRequest("attraction", requestId, sessionVersion) ||
      accessToken !== state.accessToken
    ) {
      return;
    }
    state.attractions = [];
    state.attractionMessage = "관광지를 불러오지 못했어요.";
  }
  renderAccountPanel();
}

/**
 * 입력: 없음.
 * 출력: 사용자 정보 로드 Promise.
 * 역할: /api/me 조회 상태를 표시하고 최신 응답을 받은 뒤 프로필을 갱신한다.
 * 호출 예시: await loadUser()
 */
async function loadUser() {
  const requestId = ++state.requestVersions.user;
  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;
  state.userLoadState = "loading";
  renderProfile();

  try {
    const payload = await fetchJson("/api/me");
    if (
      !isCurrentRequest("user", requestId, sessionVersion) ||
      accessToken !== state.accessToken
    ) {
      return;
    }
    const user = payload.data || payload.user || payload;
    const level = user.level || user.levelProgress || {};
    const stats = user.stats || {};

    state.user = {
      nickname: user.nickname || user.name || FALLBACK_USER.nickname,
      level: toNumber(user.currentLevel || level.currentLevel || level.level, FALLBACK_USER.level),
      xp: toNumber(user.xp ?? user.currentXp ?? level.currentXp ?? level.xp ?? level.totalXp, FALLBACK_USER.xp),
      nextLevelXp: toNumber(
        user.nextLevelXp || level.nextLevelRequiredXp || level.nextLevelXp,
        FALLBACK_USER.nextLevelXp,
      ),
      completedQuestCount: toNumber(
        user.completedQuestCount || stats.completedQuestCount,
        FALLBACK_USER.completedQuestCount,
      ),
      badgeCount: toNumber(user.badgeCount || stats.earnedBadgeCount, FALLBACK_USER.badgeCount),
      selectedGgumdoriName: user.selectedGgumdoriName || FALLBACK_USER.selectedGgumdoriName,
      accountType: user.accountType === "social" ? "social" : "demo",
      email: String(user.email || ""),
      provider: String(user.provider || ""),
      isReviewAccount: user.isReviewAccount === true,
    };
    state.selectedGgumdoriId = String(user.selectedGgumdoriId || state.selectedGgumdoriId || "");
    state.preference = normalizePreference(user.preference || user.preferences || {});
    state.interestDraft = [...state.preference.categories];
    state.userLoadState = "ready";
  } catch (error) {
    if (
      !isCurrentRequest("user", requestId, sessionVersion) ||
      accessToken !== state.accessToken
    ) {
      return;
    }
    state.userLoadState = "error";
  } finally {
    if (isCurrentRequest("user", requestId, sessionVersion) && accessToken === state.accessToken) {
      renderProfile();
      renderAppHeader();
      renderDrawerProfile();
    }
  }
}

/**
 * 입력: 없음.
 * 출력: 뱃지 목록 로드 Promise.
 * 역할: /api/badges를 호출하고 실패 시 기본 뱃지 목록을 사용한다.
 * 호출 예시: await loadBadges()
 */
async function loadBadges() {
  const requestId = ++state.requestVersions.badges;
  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;
  try {
    const payload = await fetchJson("/api/badges");
    if (!isCurrentRequest("badges", requestId, sessionVersion) || accessToken !== state.accessToken) {
      return;
    }
    state.badges = unwrapList(payload).map(normalizeBadge);
  } catch (error) {
    if (!isCurrentRequest("badges", requestId, sessionVersion) || accessToken !== state.accessToken) {
      return;
    }
    state.badges = IS_DESIGN_PREVIEW ? [...FALLBACK_BADGES] : [];
  }
}

/**
 * 입력: 없음.
 * 출력: 수첩 기록 로드 Promise.
 * 역할: /api/notes와 각 사진의 다운로드 URL을 호출하고 API의 빈 목록도 그대로 유지한다.
 * 호출 예시: await loadNotes()
 */
async function loadNotes() {
  const requestId = ++state.requestVersions.notes;
  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;
  try {
    const payload = await fetchJson("/api/notes");
    if (!isCurrentRequest("notes", requestId, sessionVersion) || accessToken !== state.accessToken) {
      return;
    }
    const notes = unwrapList(payload).map(normalizeNote);
    const previousDrafts = state.noteDrafts;

    state.notes = notes;
    state.notesSource = "api";
    state.notePhotos = {};
    state.noteDrafts = Object.fromEntries(
      notes.map((note) => {
        const previousDraft = previousDrafts[note.id];
        if (previousDraft?.dirty || previousDraft?.pending) {
          return [note.id, previousDraft];
        }

        return [
          note.id,
          {
            ...createNoteDraft(note),
            isOpen: Boolean(previousDraft?.isOpen),
          },
        ];
      }),
    );

    const photoRequests = notes
      .filter((note) => note.photoRef)
      .map((note) => requestNotePhoto(note));
    await Promise.allSettled(photoRequests);
  } catch (error) {
    if (!isCurrentRequest("notes", requestId, sessionVersion) || accessToken !== state.accessToken) {
      return;
    }
    state.notes = IS_DESIGN_PREVIEW ? [...FALLBACK_NOTES] : [];
    state.notesSource = IS_DESIGN_PREVIEW ? "fallback" : "api";
    state.notePhotos = {};
    state.noteDrafts = {};
  }
}

/**
 * 입력: 없음.
 * 출력: 꿈돌이 목록 로드 Promise.
 * 역할: /api/ggumdori를 호출하고 실패 시 기본 꿈돌이 도감을 사용한다.
 * 호출 예시: await loadGgumdori()
 */
async function loadGgumdori() {
  const requestId = ++state.requestVersions.ggumdori;
  const sessionVersion = state.sessionVersion;
  const accessToken = state.accessToken;
  try {
    const payload = await fetchJson("/api/ggumdori");
    if (!isCurrentRequest("ggumdori", requestId, sessionVersion) || accessToken !== state.accessToken) {
      return;
    }
    state.ggumdori = unwrapList(payload).map(normalizeGgumdori).filter((item) => !isNightviewGgumdori(item));
    state.selectedGgumdoriId = payload.selectedVariantId || state.selectedGgumdoriId;
    if (/nightview/.test(state.selectedGgumdoriId)) state.selectedGgumdoriId = "";
  } catch (error) {
    if (!isCurrentRequest("ggumdori", requestId, sessionVersion) || accessToken !== state.accessToken) {
      return;
    }
    state.ggumdori = IS_DESIGN_PREVIEW ? [...FALLBACK_GGUMDORI] : [];
  }
}

/**
 * 입력: 없음.
 * 출력: 지도 설정 로드 Promise.
 * 역할: /api/naver-map/config를 호출하되 비밀 값 없이 설정 여부만 확인한다.
 * 호출 예시: await loadMapConfig()
 */
async function loadMapConfig() {
  try {
    // NAVER 지도 설정 API 응답입니다.
    const payload = await fetchJson("/api/naver-map/config");
    state.naverMapConfig = normalizeNaverMapConfig(payload);
    state.naverMapConfigured = state.naverMapConfig.dynamicMapConfigured;
  } catch (error) {
    state.naverMapConfigured = false;
    state.naverMapConfig = {
      keyId: "",
      dynamicMapConfigured: false,
      restApiConfigured: false,
    };
  }
}

/**
 * 입력: 없음.
 * 출력: 헬스체크 Promise.
 * 역할: /api/health로 앱 서버 연결 가능 여부를 확인한다.
 * 호출 예시: await loadHealth()
 */
async function loadHealth() {
  try {
    const health = await fetchJson("/api/health");
    state.apiHealthy = true;
    state.receiptCheckReady = health?.externalApis?.ocr?.configured === true;
    state.photoUploadReady = health?.externalApis?.objectStorage?.configured === true;
  } catch (error) {
    state.apiHealthy = false;
  }

  updateSystemStatus(state.apiHealthy, state.apiHealthy ? "" : "서버에 연결하지 못해 예시 화면을 보여 드려요.");
}

/**
 * 입력: 없음.
 * 출력: 게임 뱃지 맞추기 Promise.
 * 역할: 게임에서 이긴 기록을 서버에 올리고, 새 게임 꿈돌이를 만났으면 도감을 다시 그린다.
 * 호출 예시: await syncGameWins()
 */
async function syncGameWins() {
  try {
    const { unlocked, isChanged } = await syncWins((wins) => fetchJson("/api/me/game-wins", { method: "POST", body: JSON.stringify({ wins }) }));
    if (!isChanged && unlocked.length === 0) return;
    await loadGgumdori();
    await loadCatalog();
    renderCollection();
  } catch (error) {
    // 서버에 닿지 못하면 기기에 남겨 두었다가 다음에 다시 올립니다.
  }
}

/**
 * 입력: 강제 새로고침 여부.
 * 출력: 초기 데이터 로드 Promise.
 * 역할: 화면에 필요한 API를 병렬 호출하고 실패 항목은 fallback으로 채운다.
 * 호출 예시: await loadInitialData(true)
 */
async function loadInitialData(forceRefresh = false) {
  // 이전 로그인에서 시작된 초기화의 후속 요청을 중단합니다.
  const isCurrentSession = captureSession();
  await Promise.allSettled([
    loadHealth(), loadUser(), loadBadges(), loadNotes(), loadGgumdori(), loadMapConfig(), loadAuthProviders(),
  ]);
  if (!isCurrentSession()) {
    return;
  }
  continueFirstVisit();
  loadEvents();
  await loadRecommendations(forceRefresh);
  if (!isCurrentSession()) {
    return;
  }
  // 도감은 서버의 꿈돌이 해금 상태와 뱃지 진행도에서 만듭니다.
  await loadCatalog();
  if (!isCurrentSession()) {
    return;
  }
  syncGameWins();
  // 날씨 연동 준비 상태를 표시하되 지도와 추천은 막지 않습니다.
  loadWeather();
  renderAll();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 사용자 입력 이벤트를 등록한다.
 * 호출 예시: bindEvents()
 */
function bindEvents() {
  // 앱을 가리면 위치 받기를 멈추고, 돌아오면 이어서 따라갑니다.
  document.addEventListener("visibilitychange", syncLocationWalker);

  // 직접 그린 날짜 필드(buildDateField)의 팝오버 바깥을 누르거나 Escape를 누르면 닫습니다.
  document.addEventListener("click", () => {
    if (!state.activeDatePickerField) {
      return;
    }
    state.activeDatePickerField = "";
    renderAll();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.activeDatePickerField) {
      state.activeDatePickerField = "";
      renderAll();
    }
  });

  // 이전 화면으로 돌아가는 버튼입니다.
  const backButton = select("#app-back-button");
  if (backButton) {
    backButton.addEventListener("click", goToPreviousView);
  }

  // 홈에서 대전 축제·행사를 다시 여는 단추입니다.
  select("#event-open-button")?.addEventListener("click", () => openEventSheet());
  select("[data-tashu-toggle]")?.addEventListener("click", tashuStations.toggle);
  select("#home-plan-button")?.addEventListener("click", () => openDayPlan(toKstDateKey(new Date())));
  // 카드가 길어지면 지도 단추도 그만큼 올라가서 서로 덮지 않습니다.
  const homeCards = select("#home-recommendation-list");
  if (homeCards && typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      if (homeCards.offsetHeight > 0) {
        homeCards.parentElement.style.setProperty("--home-cards-height", `${homeCards.offsetHeight}px`);
      }
    }).observe(homeCards);
  }

  // TAP-TO-START 시작 화면입니다. 클릭이나 Enter/Space로 닫습니다.
  const startScreen = select("#start-screen");
  if (startScreen) {
    startScreen.addEventListener("click", dismissStartScreen);
    startScreen.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        dismissStartScreen();
      }
    });
  }

  // 위치 권한 요청 버튼입니다.
  const mapLocationButton = select("#map-location-button");

  // 새로고침 버튼입니다.
  const refreshButton = select("#refresh-button");

  // demo-social 로그인 버튼입니다.
  const demoLoginButton = select("#demo-login-button");

  // 네이버 로그인 버튼입니다.
  const naverLoginButton = select("#naver-login-button");

  // 구글 로그인 버튼입니다.
  const googleLoginButton = select("#google-login-button");

  if (mapLocationButton) {
    mapLocationButton.addEventListener("click", requestLocation);
  }

  // 화면 언어 선택 드롭다운입니다. 시작 전 동의 화면과 드로어 메뉴 둘 다에 있습니다.
  ["#onboarding-language-select", "#ui-language-select"].forEach((selector) => {
    const languageSelect = select(selector);
    if (!languageSelect) {
      return;
    }
    languageSelect.value = state.uiLanguage;
    languageSelect.addEventListener("change", () => {
      handleUiLanguageChange(languageSelect.value);
    });
  });

  if (refreshButton) {
    refreshButton.addEventListener("click", () => {
      if (ensureSessionReady()) {
        loadInitialData(true);
      }
    });
  }

  // 네 가지 필수 동의를 한 번에 켜고 끕니다. 하나라도 끄면 전체 동의도 풀립니다.
  const consentAll = select("#consent-all");
  const consentInputs = [...document.querySelectorAll("#consent-step .consent-check-list input:not(#consent-all)")];
  consentAll?.addEventListener("change", () => {
    consentInputs.forEach((input) => { input.checked = consentAll.checked; });
  });
  consentInputs.forEach((input) => input.addEventListener("change", () => {
    consentAll.checked = consentInputs.every((item) => item.checked);
  }));

  document.querySelectorAll("[data-course-minutes]").forEach((button) => {
    button.addEventListener("click", () => openCourseSheet(
      Number(button.dataset.courseMinutes),
      button.id === "today-course-button" ? getTodayViewDate() : undefined,
    ));
  });
  bindTodayEvents();

  if (demoLoginButton) {
    demoLoginButton.addEventListener("click", () => {
      handleDemoLogin();
    });
  }

  if (naverLoginButton) {
    naverLoginButton.addEventListener("click", () => {
      handleOAuthLogin("naver");
    });
  }

  if (googleLoginButton) {
    googleLoginButton.addEventListener("click", () => {
      handleOAuthLogin("google");
    });
  }

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      setOAuthLoginPending("", false);
      setConsentMessage("");
    }
  });

  document.querySelectorAll("[data-category-tiles]").forEach((group) => {
    group.append(...CATEGORY_ORDER.map((category) => {
      const tile = createCategoryTile(category, CATEGORY_TILE_LABELS[category] || CATEGORY_LABELS[category]);
      tile.addEventListener("click", () => {
        if (category === "all") {
          state.isLocalOnly = false;
          state.isSavedOnly = false;
        }
        // 여러 개를 함께 고를 수 있고, 고른 것을 다시 누르면 그것만 빠집니다. "전체"는 모두 지웁니다.
        setCategories(category === "all" ? [] : toggleItem(state.selectedCategories, category));
      });
      return tile;
    }));
    // 홈 지도에서는 저장한 곳만 골라 볼 수 있습니다.
    if (group.closest("#view-home")) {
      const savedTile = createSavedTile();
      savedTile.addEventListener("click", () => showSavedOnMap(!state.isSavedOnly));
      group.firstElementChild.after(savedTile);
    }
  });

  select("#collection-categories")?.append(...["all", "default", "family", "game", ...CATEGORY_ORDER.slice(1)].map((category) => {
    const tile = createCategoryTile(category, CATEGORY_TILE_LABELS[category] || CATEGORY_LABELS[category]);
    tile.dataset.collectionCategory = category;
    // 장소 카테고리가 아닌 묶음은 별 대신 그 꿈돌이의 얼굴을 보여 줍니다.
    const face = { default: "default-1", family: "family_kkumsuni", game: "game_lv1" }[category];
    if (face) {
      tile.querySelector("img").src = `/assets/ggumdori/face/${face}.png`;
    }
    return tile;
  }));

  select("#home-weather-pill")?.addEventListener("click", openWeatherSheet);

  // 계획 위치·날짜 설정 시트를 엽니다. (명세 §10 S15)

  // S02 닉네임 단계 컨트롤입니다. (명세 §9.4, §10 S02)
  select("#nickname-input")?.addEventListener("input", (event) => {
    state.nicknameDraft = event.target.value || "";
    // 사용자가 직접 고친 값이니, 언어 토글 때 제안값으로 되돌려 조립하지 않도록 잊습니다.
    state.nicknameSuggestionIndices = null;
  });
  select("#nickname-suggest")?.addEventListener("click", () => {
    state.nicknameDraft = suggestNickname();
    renderAccountStep();
  });
  select("#nickname-confirm")?.addEventListener("click", confirmNickname);

  // S09 도감 검색입니다. 꿈돌이와 퀘스트 이름을 함께 찾습니다. (명세 §10 S09)
  select("#collection-search")?.addEventListener("input", (event) => {
    state.catalogSearch = event.target.value || "";
    renderCollection();
  });

  // S09 상단 "사진 찍기": 보유 꿈돌이를 골라 바로 촬영 시트(S11)로 넘어갑니다.
  select("#collection-photo-button")?.addEventListener("click", () => openGgumdoriPickerSheet("new"));

  // S09 획득 상태 필터입니다. (명세 §10 S09)
  document.querySelectorAll("[data-collection-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.catalogStatusFilter = button.dataset.collectionFilter || "all";
      renderCollection();
    });
  });

  // S09 카테고리 필터입니다. (명세 §10 S09)
  document.querySelectorAll("[data-collection-category]").forEach((button) => {
    button.addEventListener("click", () => {
      state.catalogCategory = button.dataset.collectionCategory || "all";
      renderCollection();
    });
  });

  // S05 필터 시트와 동네 가게·시장 바로 보기입니다. (명세 §10 S05)
  select("#quests-filter-button")?.addEventListener("click", openFilterSheet);
  select("[data-local-shops]")?.addEventListener("click", () => {
    state.isLocalOnly = !state.isLocalOnly;
    renderRecommendations();
  });

  // S05 정렬 기준입니다. (명세 §10 S05)
  select("#quests-sort")?.addEventListener("change", (event) => {
    state.questsSort = QUEST_SORT_LABELS[event.target.value] ? event.target.value : "recommended";
    renderRecommendations();
  });

  // 연결 상태가 바뀌면 퀘스트 목록의 오프라인 안내를 갱신합니다. (명세 §13.2)
  window.addEventListener("online", () => {
    state.isOnline = true;
    renderRecommendations();
  });
  window.addEventListener("offline", () => {
    state.isOnline = false;
    renderRecommendations();
  });

  document.querySelectorAll("[data-adventure-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      state.adventureSort = button.dataset.adventureSort === "started" ? "started" : "distance";
      state.adventureSortPinned = true;
      renderAdventure();
    });
  });

  document.addEventListener("click", (event) => {
    // 실제 클릭 대상 요소입니다.
    const target = event.target instanceof Element ? event.target : null;

    if (!target) {
      return;
    }

    // 도감 카드입니다. 누르면 도감 상세를 엽니다. (명세 §10 S09·S10)
    const catalogTarget = target.closest("[data-catalog-target]");
    if (catalogTarget) {
      openCatalogSheet(catalogTarget.dataset.catalogTarget || "");
      return;
    }

    // 퀘스트 카드입니다. 본문을 누르면 공용 상세 시트를 엽니다. (명세 §10 S04)
    const questTarget = target.closest("[data-quest-target]");
    if (questTarget) {
      openQuestSheet(questTarget.dataset.questTarget || "");
      return;
    }

    // 화면 전환 버튼입니다.
    const viewTarget = target.closest("[data-view-target]");
    if (!viewTarget) {
      return;
    }

    // 드로어에서 메뉴를 고를 때는 히스토리를 되감지 않습니다.
    // history.back() 은 비동기라 아래 setActiveView 가 replaceState 로 바꾼 해시를
    // 이전 값으로 되돌리고, 그 hashchange 가 화면을 홈으로 덮어씁니다.
    // 드로어가 쌓아 둔 항목은 setActiveView 의 replaceState 가 목적지 항목으로 바꿔 씁니다.
    closeDrawer(true);
    setActiveView(viewTarget.dataset.viewTarget || "home");
  });

  window.addEventListener("hashchange", () => {
    // 해시가 가리키는 화면입니다.
    const nextView = readInitialView();
    // 이미 그 화면이면 다시 그리지 않습니다. 히스토리 이동 중 화면이 되돌아가는 것을 막습니다.
    if (nextView === state.activeView) {
      return;
    }
    setActiveView(nextView, false);
  });

  bindDrawerEvents();
  bindHomeContextEvents();
  bindSettingEvents();

  window.addEventListener("keydown", (event) => {
    // 다른 시트 위에 연 드로어는 현재 화면의 최상위 모달입니다.
    if (event.key === "Escape" && isDrawerOpen()) {
      closeDrawer();
      return;
    }
    if (event.key === "Escape" && state.actionDialog) {
      closeActionDialog();
      return;
    }

    if (event.key === "Escape" && state.taxiCard) {
      closeTaxiCard();
      return;
    }

    if (event.key === "Escape" && state.isTravelHelpOpen) {
      closeTravelHelp();
      return;
    }
    if (event.key === "Escape" && state.routePlanner) {
      closeRoutePlanner();
      return;
    }

    if (event.key === "Escape" && !select("#day-picker-sheet").hidden) {
      closeDayPicker();
      return;
    }

    if (event.key === "Escape" && state.refreshPlacePicker) {
      closePlacePicker();
      return;
    }

    // 보상 모달 다음으로 퀘스트 상세 시트를 닫습니다. (명세 §7.4)
    if (event.key === "Escape" && state.recordSheetOpen) {
      closeRecordSheet();
      return;
    }

    if (event.key === "Escape" && state.isCharacterSheetOpen) {
      closeCharacterSheet();
      return;
    }

    if (event.key === "Escape" && state.ggumdoriPickerOpen) {
      closeGgumdoriPickerSheet();
      return;
    }

    if (event.key === "Escape" && photoStudio.isOpen()) {
      photoStudio.requestClose();
      return;
    }

    if (event.key === "Escape" && state.weatherSheetOpen) {
      closeWeatherSheet();
      return;
    }

    if (event.key === "Escape" && state.planSheetOpen) {
      closePlanSheet();
      return;
    }

    if (event.key === "Escape" && state.catalogSheetId) {
      closeCatalogSheet();
      return;
    }

    if (event.key === "Escape" && state.questSheetId) {
      closeQuestSheet();
      return;
    }

    if (event.key === "Escape" && state.courseSheet) {
      closeCourseSheet();
      return;
    }

    if (event.key === "Escape" && state.placeDetailSheet) {
      closePlaceDetailSheet();
      return;
    }

    if (event.key === "Escape" && state.isEventSheetOpen) {
      closeEventSheet();
      return;
    }

    if (event.key === "Escape" && state.isFilterSheetOpen) {
      closeFilterSheet();
      return;
    }

    if (event.key === "Escape" && guideTalk.isOpen()) {
      guideTalk.close();
      return;
    }

    if (event.key === "Tab") {
      trapDrawerFocus(event);
    }
  });
}

// 캐릭터와 이야기하며 알게 된 동행입니다. 날마다 달라질 수 있어 그날만 기억합니다.
const GUIDE_PARTY_KEY = "questbook.guide.party";

/**
 * 입력: 없음.
 * 출력: 오늘 함께 다니는 사람(solo, pair, kids, elders). 모르면 "".
 * 역할: 대화에서 고른 값을 먼저 쓰고, 없으면 취향 조사의 배려 항목으로 짐작해 같은 것을 두 번 묻지 않는다.
 * 호출 예시: const party = getTravelParty()
 */
function getTravelParty() {
  const [date, party] = (readStorageValue(GUIDE_PARTY_KEY) || "").split(":");
  if (party && date === toKstDateKey(new Date())) {
    return party;
  }
  const needs = state.preference.traveler?.needs || [];
  if (needs.includes("child") || needs.includes("stroller")) return "kids";
  return needs.includes("senior") ? "elders" : "";
}

/**
 * 입력: 없음.
 * 출력: 캐릭터가 답할 때 쓰는 앱 상황. (companion-guide.js)
 * 역할: 이미 받아 둔 장소, 날씨, 일정, 행사만 모아 넘긴다. 새로 통신하지 않는다.
 * 호출 예시: getTips(getGuideContext())
 */
function getGuideContext() {
  const todayKey = toKstDateKey(new Date());
  const location = getRecommendationLocation();
  const { temperatureC, precipitationProbability, condition, situation, status } = state.weather;
  const next = getNextStop();
  const isPlanned = (place) => findPlanDates(state.dayPlans, place).some((dateKey) => dateKey >= todayKey);
  return {
    language: state.uiLanguage,
    hour: Number(getKstTime().slice(0, 2)),
    here: { latitude: location.lat, longitude: location.lng },
    places: state.mapPlaces.length > 0 ? state.mapPlaces : state.recommendations,
    quests: state.recommendations,
    events: sortEvents(state.events, todayKey).filter((event) => event.availableFrom <= todayKey),
    categories: state.preference.categories || [],
    party: getTravelParty(),
    weather: {
      isReady: status === "ready" && Number.isFinite(temperatureC),
      situation,
      condition: message(condition),
      degrees: Math.round(temperatureC),
      rain: Number.isFinite(precipitationProbability) ? Math.round(precipitationProbability) : null,
    },
    next: next && { name: next.place.placeName, place: next.place, minutes: next.leg?.minutes, mode: next.leg?.mode },
    savedIdle: state.savedPlaces.filter((place) => !isPlanned(place)).map(getLivePlace),
    todayCount: getDayPlan(state.dayPlans, todayKey).items.length,
    activeCount: getActiveQuests().length,
    isPlanned,
    tipOf: (place) => message(getPlaceTip(place.placeNameKo || place.placeName)),
    hoursOf: (place) => describeVisitInfo(place.visitInfo, message, getLanguageMeta(state.uiLanguage).locale).hours,
  };
}

/**
 * 입력: 캐릭터의 답에 딸린 일 { type, view, minutes }.
 * 출력: 없음.
 * 역할: 대화에서 고른 일을 앱의 원래 화면으로 잇는다. 시트는 대화 위에 열리고, 닫으면 대화로 돌아온다.
 * 호출 예시: runGuideAction({ type: "course", minutes: 240 })
 */
function runGuideAction({ type, view, minutes }) {
  if (type === "view") setActiveView(view);
  else if (type === "course") void openCourseSheet(minutes);
  else if (type === "weather") openWeatherSheet();
  else if (type === "events") openEventSheet();
  else if (type === "saved") openSavedPlaces();
  else if (type === "help") openTravelHelp();
  else if (type === "photo") {
    guideTalk.close();
    openGgumdoriPickerSheet("new");
  }
}

// 산책로의 캐릭터를 누르면 여는 대화입니다. (companion-talk.js)
const guideTalk = createGuideTalk({
  root: select("#guide-talk"),
  stage: select("#app-stage"),
  getContext: getGuideContext,
  prepare: loadMapPlaces,
  setParty: (party) => writeStorageValue(GUIDE_PARTY_KEY, `${toKstDateKey(new Date())}:${party}`),
  createPlaceItem: ({ place, detail }) => createPlaceRow({
    name: place.placeName,
    thumb: createQuestThumb(place, "place-row__thumb"),
    detail,
    onOpen: () => void openMapPlace(place),
    buttons: [createPlaceSaveButton(place), createPlanButton(place)],
  }),
  createEventItem: (event) => {
    const row = createPlaceRow({
      name: event.placeName,
      thumb: createQuestThumb(event, "place-row__thumb"),
      detail: describeEvent(event, toKstDateKey(new Date()), formatContextDate, message).period,
      onOpen: () => openEventSheet(event.placeContentId),
      buttons: [],
    });
    // 누리집은 국문 이름만 줍니다.
    if (event.url) {
      row.querySelector("strong").dataset.keepKorean = "true";
    }
    return row;
  },
  createDirections: createDirectionsLink,
  run: runGuideAction,
});

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 우측 책갈피 손잡이, 닫기 버튼, 배경 탭, 가장자리 스와이프, 뒤로가기를 연결한다. (명세 §7.2)
 * 호출 예시: bindDrawerEvents()
 */
function bindDrawerEvents() {
  select("#bookmark-handle")?.addEventListener("click", openDrawer);
  select("#drawer-close")?.addEventListener("click", () => closeDrawer());
  select("#drawer-scrim")?.addEventListener("click", () => closeDrawer());

  // 뒤로가기는 열린 드로어를 먼저 닫습니다. (명세 §7.4)
  window.addEventListener("popstate", () => {
    if (isDrawerOpen()) {
      closeDrawer(true);
      return;
    }
    // 뒤로가기는 최상위 오버레이 → 열린 드로어 → 이전 화면 순으로 닫습니다. (명세 §7.4)
    if (closeTopOverlay()) {
      // 시트는 히스토리 항목을 쌓지 않으므로 되감긴 항목을 되돌려 보던 화면을 유지합니다.
      // 해시를 원래대로 돌려놓으면 뒤이어 오는 hashchange 도 같은 화면이라 아무 일도 하지 않습니다.
      window.history.pushState(null, "", `#view-${state.activeView}`);
      return;
    }
    setActiveView(readInitialView(), false);
  });

  // 스와이프 인식을 오른쪽 가장자리 24px 안에서 시작한 제스처로만 제한해
  // 지도 드래그·OS 뒤로가기 제스처와 충돌을 줄입니다. (명세 §7.2)
  const EDGE_WIDTH = 24;
  const SWIPE_MIN = 40;

  // 제스처 시작 좌표입니다.
  let touchStartX = 0;
  let touchStartY = 0;
  // 이번 제스처가 드로어 대상인지 여부입니다.
  let isEdgeGesture = false;

  document.addEventListener(
    "touchstart",
    (event) => {
      if (event.touches.length !== 1) {
        isEdgeGesture = false;
        return;
      }

      const touch = event.touches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      // 열려 있으면 드로어 안에서 시작한 오른쪽 스와이프를 닫기로 받습니다.
      isEdgeGesture = isDrawerOpen()
        ? Boolean(event.target instanceof Element && event.target.closest("#app-drawer"))
        : touch.clientX >= window.innerWidth - EDGE_WIDTH;
    },
    { passive: true },
  );

  document.addEventListener(
    "touchend",
    (event) => {
      if (!isEdgeGesture) {
        return;
      }
      isEdgeGesture = false;

      const touch = event.changedTouches[0];
      if (!touch) {
        return;
      }

      // 가로 이동량과 세로 이동량입니다. 세로가 크면 스크롤로 봅니다.
      const deltaX = touch.clientX - touchStartX;
      const deltaY = touch.clientY - touchStartY;
      if (Math.abs(deltaX) < SWIPE_MIN || Math.abs(deltaY) > Math.abs(deltaX)) {
        return;
      }

      if (!isDrawerOpen() && deltaX < 0) {
        openDrawer();
        return;
      }
      if (isDrawerOpen() && deltaX > 0) {
        closeDrawer();
      }
    },
    { passive: true },
  );
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 홈 지도 위의 버튼과 카드, 상단의 캐릭터 바꾸기 버튼을 연결한다. (명세 §6, §10 S03)
 * 호출 예시: bindHomeContextEvents()
 */
function bindHomeContextEvents() {
  document.querySelectorAll("[data-context-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      setExplorationMode(button.dataset.contextMode || "current");
    });
  });

  // 기준 장소 이름이 보이는 계획 모드에서는 그 이름을 바꾸려는 것으로 보고, 아니면 가고 싶은 곳을 찾습니다.
  select("#home-place-button")?.addEventListener("click", () => openPlanSheet(state.explorationMode === "planned" ? "base" : "wish"));
  select("[data-open-place-search]")?.addEventListener("click", () => openPlanSheet("wish"));
  select("#character-button")?.addEventListener("click", openCharacterSheet);
  bindMapCards();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 마이페이지 설정 항목을 연결하고 저장된 값을 화면에 반영한다. (명세 §12)
 * 호출 예시: bindSettingEvents()
 */
function bindSettingEvents() {
  applyReducedMotion();

  // 모험 기록은 마이페이지에서만 들어갑니다. (명세 §10 S13)
  select("#me-record-open")?.addEventListener("click", () => openRecordSheet());
  select("#me-travel-help-open")?.addEventListener("click", openTravelHelp);
  // 미니 게임 결과에서 어울리는 실제 퀘스트로 이어 줍니다.
  document.addEventListener("questbook:game-won", syncGameWins);
  document.addEventListener("questbook:show-quests", (event) => {
    openQuestSegment("find");
    setCategories([event.detail.category]);
  });

  // 권한 상태는 화면을 열 때 한 번 읽습니다. 여기서 권한을 요청하지는 않습니다. (명세 §9.5)
  refreshPermissionStates();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 앱 모션 줄이기 설정을 body 속성으로 내려 CSS가 연출을 멈추게 한다.
 * 호출 예시: applyReducedMotion()
 */
function applyReducedMotion() {
  document.body.dataset.reducedMotion = String(state.reducedMotion);
}

/**
 * 입력: "current" 또는 "planned".
 * 출력: 없음.
 * 역할: 탐색 기준 위치를 명시적으로 전환한다. (명세 §6.1)
 * 호출 예시: setExplorationMode("planned")
 */
function setExplorationMode(mode) {
  const nextMode = mode === "planned" ? "planned" : "current";
  if (state.explorationMode === nextMode) {
    return;
  }

  // 변수 의미: "내 일정" 보기는 계획 모드 전용이라, 계획 모드를 벗어나면 검색 결과
  // 화면으로 되돌려 둔다(현위치 모드로 돌아왔는데 계속 일정 마커만 보이는 걸 방지).
  state.mapViewMode = "search";
  state.mapViewModeSavedView = null;

  state.explorationMode === "planned"
    ? (state.plannedCategories = state.selectedCategories)
    : (state.currentCategories = state.selectedCategories);
  state.explorationMode = nextMode;
  state.selectedCategories = nextMode === "planned" ? state.plannedCategories : state.currentCategories;
  state.requestVersions.recommendation += 1;

  if (nextMode === "planned") {
    const saved = readPlanContext();
    if (saved?.label && Number.isFinite(Number(saved.lat)) && Number.isFinite(Number(saved.lng))) {
      state.plannedLocation = { lat: Number(saved.lat), lng: Number(saved.lng), label: saved.label, measured: false };
    }
    state.plannedDate = saved?.date || state.plannedDate || toKstDateKey(new Date());
  }

  renderHomeContext();
  renderRecommendations();
  // 변수 의미: 계획 모드에서만 보이는 목록이라, loadRecommendations()의 비동기 완료를
  // 기다리지 않고 모드 전환 즉시 보이기/숨기기를 반영한다.
  renderPlannedQuestList();
  loadRecommendations();
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 홈 지도 위의 탐색 기준 표시를 현재 상태로 갱신한다. (명세 §6)
 * 호출 예시: renderHomeContext()
 */
function renderHomeContext() {
  // 계획 모드인지 여부입니다.
  const isPlanned = state.explorationMode === "planned";

  // 탐색 모드를 body 에 내려 화면 전체가 같은 색 규칙을 따르게 합니다. (명세 §6.3)
  document.body.dataset.explorationMode = state.explorationMode;

  document.querySelectorAll("[data-context-mode]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.contextMode === state.explorationMode));
  });

  // 계획 위치·날짜 입력 줄입니다. 현위치 모드에서는 감춥니다.
  const planControls = select("#home-plan-controls");
  if (planControls) {
    planControls.hidden = !isPlanned;
  }

  // 계획 날짜 필드입니다. 계획 모드일 때만 뜨므로 감춰져 있을 때는 다시 그리지 않습니다.
  const dateSlot = select("#home-plan-date-slot");
  if (dateSlot && isPlanned) {
    dateSlot.replaceChildren(
      buildDateField(
        "home",
        state.plannedDate,
        (next) => {
          state.plannedDate = next;
          persistPlanContext();
          renderHomeContext();
          renderRecommendations();
          loadRecommendations();
          loadWeather(true);
        },
        renderHomeContext,
      ),
    );
    // 한 줄에 들어가게 단추에는 월과 일만 씁니다. 전체 날짜는 화면 낭독기가 읽습니다.
    const dateButton = dateSlot.querySelector(".date-field__toggle");
    if (state.plannedDate) {
      dateButton.setAttribute("aria-label", dateButton.textContent);
      dateButton.textContent = new Date(`${state.plannedDate}T00:00:00+09:00`)
        .toLocaleDateString(getLanguageMeta(state.uiLanguage).locale, { month: "short", day: "numeric", timeZone: "Asia/Seoul" });
    }
  }

  const placeText = select("#home-place-text");
  if (placeText) {
    placeText.textContent = getShortPlaceLabel();
  }

  // 지도 위 카테고리 단추도 퀘스트 화면과 같은 선택을 보여 줍니다.
  renderQuestsControls();

  // 계획 좌표를 고르는 동안 현위치 측위를 요청하는 버튼은 숨깁니다.
  const locationButton = select("#map-location-button");
  if (locationButton) {
    locationButton.hidden = isPlanned;
  }
}

/**
 * 입력: 없음.
 * 출력: 없음.
 * 역할: 앱을 시작하고 첫 화면을 fallback 데이터로 즉시 채운 뒤 API를 갱신한다.
 * 호출 예시: initializeApp()
 */
function initializeApp() {
  registerServiceWorker();
  configureHostedPreviewLogin();
  // OAuth callback code를 token으로 교환 중인지 여부입니다.
  const oauthRedirectPending = consumeOAuthRedirect();
  bindEvents();
  loadAuthProviders().finally(() => markStartScreenTaskDone("authProviders"));
  prefetchLocation();
  setupStartScreenLoading();
  setActiveView(state.activeView, false);
  // 실제 연결 모드는 서버의 보유 기록을 받기 전까지 보상과 수첩을 비워 둡니다.
  if (IS_DESIGN_PREVIEW || IS_HOSTED_STATIC_PREVIEW) {
    state.catalog = buildFallbackCatalog();
  } else {
    state.badges = [];
    state.ggumdori = [];
    state.notes = [];
    state.catalog = buildServerCatalog();
  }
  renderAll();
  setupUiLanguageObserver();
  applyUiLanguage(document.body);
  // 변수 의미: <input type="date"> 같은 네이티브 폼 컨트롤은 문서 lang 속성을 보고
  // 달력 팝업/플레이스홀더 언어(연-월-일 vs yyyy-mm-dd, "2026년 9월" vs "September 2026")를
  // 정하므로, 우리 사전 스윕으로는 못 건드리는 이 부분은 lang 속성으로 맞춰야 한다.
  document.documentElement.lang = getLanguageMeta(state.uiLanguage).html;
  // 음량을 먼저 맞추고, TAP-TO-START를 누르기 전에도 재생을 시도합니다.
  // 브라우저 자동재생 정책상 사용자 입력 기록이 쌓이기 전에는 대부분 막히지만(조용히
  // 실패하고 넘어감), 재방문 등으로 이미 허용된 경우라면 탭 전에도 바로 들립니다.
  // 막히는 경우엔 TAP-TO-START 클릭이 그대로 재생을 시작하는 사용자 입력이 됩니다.
  const bgmAudio = getBgmAudioElement();
  if (bgmAudio) {
    bgmAudio.volume = computeBgmVolume();
  }
  startBackgroundMusic();
  if (!oauthRedirectPending && ensureSessionReady()) {
    loadInitialData().then(enterReviewAccount);
  }
}

initializeApp();
