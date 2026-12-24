// @ts-check
// 앱이 쓰는 이름표, 분류, 저장 키, 한도처럼 바뀌지 않는 값을 모아 둡니다.

// 서버에서 내 정보를 받기 전의 기본값입니다. 받지 않은 레벨과 기록을 지어내지 않도록 처음 시작한 사람과 같습니다.
export const FALLBACK_USER = {
  nickname: "대전 탐험가",
  // demo | social. demo는 로그인 없이 시작한 사람마다 따로 생기는 체험 계정입니다.
  accountType: "demo",
  // 소셜 사용자만 값이 있습니다. 마이페이지에서만 표시합니다. (명세 §9.4)
  email: "",
  provider: "",
  level: 1,
  xp: 0,
  nextLevelXp: 100,
  completedQuestCount: 0,
  badgeCount: 0,
  selectedGgumdoriName: "기본 꿈돌이",
};

// API 요청이 실패했을 때 사용할 기본 위치입니다.
export const FALLBACK_LOCATION = {
  lat: 36.3504,
  lng: 127.3845,
  label: "대전광역시청",
  // 실측 GPS 좌표인지 여부입니다. 계획 좌표로는 완료 인증을 할 수 없습니다. (명세 §19)
  measured: false,
};

// 대전 밖에서 앱을 열면 여행이 시작되는 대전역을 기준으로 추천합니다.
export const DAEJEON_STATION_LOCATION = {
  lat: 36.3324,
  lng: 127.4342,
  label: "대전역",
  measured: false,
};

// 대전시청에서 이 거리(m)를 넘으면 대전 밖으로 봅니다. 시청에서 가장 먼 시 경계가 약 25km입니다.
export const DAEJEON_RADIUS_METERS = 30000;

// 퀘스트와 도감이 함께 사용하는 카테고리 이름과 표시 순서입니다.
export const CATEGORY_LABELS = {
  all: "전체", default: "기본", family: "꿈씨패밀리", science: "과학", bread: "빵", noodle: "밥",
  nature: "자연", sport: "야구", heritage: "역사", culture: "문화",
  market: "쇼핑", tashu: "타슈", spa: "온천", festival: "축제", stay: "숙소", game: "게임",
  outfit: "꿈씨패밀리 옷차림", special: "특별 꿈돌이",
};

export const CATALOG_CATEGORY_LABELS = CATEGORY_LABELS;

// 카테고리 단추의 순서입니다. 여행자가 많이 찾는 먹거리와 쇼핑을 앞에 둡니다. 이름은 기능설명서와 같습니다.
export const CATEGORY_ORDER = [
  "all", "bread", "noodle", "market", "nature", "science",
  "heritage", "culture", "festival", "sport", "tashu", "spa",
];

// 좁은 단추에서 두 줄로 넘치는 이름만 짧게 씁니다. 그림이 뜻을 함께 알립니다.
export const CATEGORY_TILE_LABELS = { family: "패밀리", special: "특별" };

// 테마 퀘스트로 만나지 않는 특별 꿈돌이도 그림에 어울리는 도감 칸에 넣습니다. 여기에 없으면 "특별" 칸에 남습니다.
export const SPECIAL_SHELVES = {
  ggumdori_donggu_lv1: "heritage", ggumdori_yuseong_lv1: "science", ggumdori_quiz_lv1: "science",
  ggumdori_junggu_lv1: "nature", ggumdori_seogu_lv1: "nature", ggumdori_daedeok_lv1: "nature",
  ggumdori_spring_lv1: "nature", ggumdori_summer_lv1: "nature", ggumdori_autumn_lv1: "nature", ggumdori_winter_lv1: "nature",
};

// 홈 지도와 퀘스트 화면의 카테고리 단추입니다. 카드에도 data-category가 있어 단추만 가리킵니다.
export const CATEGORY_TILES = "[data-category-tiles] .category-tile";

// 서버가 알려 주는 세부 장소 종류입니다. 카페는 분류는 그대로 두고 그림만 따로 씁니다.
// 숙소는 볼거리가 아니라서 역사나 문화에 섞지 않습니다. 고르는 단추가 없고 "전체"와 이름 검색에서만 나옵니다.
export const PLACE_KINDS = {
  food: { category: "noodle", art: "food", label: "밥" },
  cafe: { category: "noodle", art: "cafe", label: "카페" },
  bread: { category: "bread", art: "bread", label: "빵" },
  market: { category: "market", art: "market", label: "쇼핑" },
  stay: { category: "stay", art: "stay", label: "숙소" },
  sport: { category: "sport", art: "sport", label: "스포츠" },
  festival: { category: "festival", art: "festival", label: "축제" },
  culture: { category: "culture", art: "culture", label: "문화" },
};

export const DEFAULT_GGUMDORI_IMAGE = "/assets/ggumdori/default-1.svg";

export const DEFAULT_GGUMDORI_ANIMATED_IMAGE = "/assets/ggumdori/default-1.gif";

// 인증 5종의 표시 이름입니다. (명세 §4.3) 뒤의 세 가지는 색다른 퀘스트의 종류입니다.
export const QUEST_TYPE_LABELS = {
  visit: "방문형",
  move: "이동형",
  activity: "활동형",
  spend: "소비형",
  theme: "테마형",
  quiz: "퀴즈형",
  time: "시간형",
  walk: "걷기형",
};

// 난이도 3종의 표시 이름입니다. 보상 단계가 아닙니다. (명세 §4.2)
export const DIFFICULTY_LABELS = {
  discover: "발견",
  explore: "탐험",
  conquer: "정복",
};

// S05 정렬 기준의 표시 이름입니다. (명세 §10 S05)
export const QUEST_SORT_LABELS = {
  recommended: "추천 순",
  distance: "가까운 순",
  duration: "짧은 순",
  reward: "보상 높은 순",
};

// 퀘스트 카드에 쓰는 실내 여부 이름입니다. 섞인 곳은 확실하지 않아 표시하지 않습니다.
export const ENVIRONMENT_LABELS = { indoor: "실내", outdoor: "야외" };

// 이동 거리 필터의 그림입니다. 키는 quest-view.js의 TRAVEL_BANDS와 같습니다.
export const REACH_SIGNS = { walk: "walk", ride: "bus", far: "taxi" };

// v1 콘텐츠의 카테고리 값을 v2 8종으로 옮기는 표입니다. (명세 §4.1)
export const LEGACY_CATEGORY_MAP = {
  downtown: "heritage",
  mobility: "tashu",
  hotspring: "spa",
  food: "noodle",
  nightview: "culture",
};

// 화면 카테고리를 서버의 도감 테마 코드로 옮깁니다. 여기에 없는 기본·꿈씨패밀리는 퀘스트가 없습니다.
export const SERVER_THEMES = {
  science: "science", bread: "bread", noodle: "food", nature: "nature", sport: "sport",
  heritage: "downtown", culture: "culture", market: "market", tashu: "mobility", spa: "hotspring", festival: "festival",
};

// 네이버에서 동네 가게를 더 찾을 카테고리입니다. 나머지는 관광공사 자료로 충분합니다.
export const SHOP_CATEGORIES = ["noodle", "bread", "market"];

// 현재 서버가 관심사로 저장하는 6개 카테고리입니다.
export const INTEREST_CATEGORIES = ["nature", "science", "downtown", "market", "mobility", "nightview"];

// 기록이 이보다 많을 때만 찾는 칸을 둡니다.
export const RECORD_SEARCH_MIN = 8;

// 필터에 맞는 퀘스트가 이보다 적으면 근처 가게도 이어서 보여 줍니다.
export const FEW_QUESTS = 3;

// 계획 위치를 빠르게 정할 수 있는 대전 주요 지점입니다.
export const PLAN_LOCATION_PRESETS = [
  { label: "대전역", lat: 36.3321, lng: 127.4344 },
  { label: "유성온천역", lat: 36.3538, lng: 127.3412 },
  { label: "국립중앙과학관", lat: 36.3752, lng: 127.3764 },
  { label: "한밭수목원", lat: 36.3664, lng: 127.3881 },
];

// 최상위 화면의 메타데이터입니다. (명세 §7.1)
// icon 값은 Material Symbols 리거처 이름이며 이모지를 쓰지 않습니다. (명세 §3.2)
export const VIEW_META = {
  home: {
    title: "홈",
    eyebrow: "QUESTBOOK",
    icon: "home",
    label: "홈",
    description: "내 위치·계획 지도와 주변 퀘스트",
    accent: "var(--cat-festival)",
  },
  today: {
    title: "오늘 일정",
    eyebrow: "TODAY",
    icon: "event",
    label: "오늘 일정",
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
    tabLabel: ["도감", "Collection"],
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
export const NAVIGATION_ITEMS = ["home", "quests", "today", "games", "collection"];

// v1 해시를 v2 라우트로 넘겨 주는 표입니다. 설치된 PWA의 북마크를 깨뜨리지 않습니다.
export const LEGACY_VIEW_MAP = {
  map: "home",
  adventure: "quests",
  badges: "collection",
  customize: "collection",
  notes: "me",
};

// 화면마다 처음 한 번만 보여 줄 스포트라이트 안내입니다.
// targetSelector가 가리키는 요소만 밝게 남기고 나머지는 어둡게 덮어 게임 튜토리얼처럼 보여 줍니다.
export const VIEW_TUTORIAL_TIPS = {
  home: {
    targetSelector: "#home-recommendation-list",
    title: "카드를 옆으로 넘겨 보세요",
    text: "카드를 넘기면 지도가 그곳을 보여 주고, 카드를 누르면 자세히 볼 수 있어요. 다른 화면은 맨 위 가운데 이름을 누르면 나와요.",
  },
  today: {
    targetSelector: "#today-date-toggle",
    title: "하루를 수첩에 적기",
    text: "날짜를 고르고 장소를 담으면 일정이 되고, 다녀와서 체크하면 기록이 돼요.",
  },
};

// 도감 상세에서 고를 수 있는 꿈돌이 표정입니다. ggumdori-sprite.js 의 감정 이름과 같습니다.
export const EMOTION_OPTIONS = [
  ["happy", "기쁨", "Happy"],
  ["love", "사랑", "Love"],
  ["excited", "신남", "Excited"],
  ["surprised", "놀람", "Surprised"],
  ["sad", "슬픔", "Sad"],
  ["sleepy", "졸림", "Sleepy"],
];

// NAVER Maps JavaScript SDK URL입니다.
export const NAVER_MAPS_SDK_URL = "https://oapi.map.naver.com/openapi/v3/maps.js";

// Dynamic Map 기본 줌 레벨입니다.
export const NAVER_MAP_DEFAULT_ZOOM = 14;

// 장소 선택 시 사용할 줌 레벨입니다.
export const NAVER_MAP_FOCUSED_ZOOM = 16;

// 비 올 확률이 이만큼(%)이면 우산이 필요하다고 보고 홈 날씨에 함께 적습니다.
export const UMBRELLA_PERCENT = 40;

// 브라우저에 저장할 퀘스트 상태 키입니다.
export const QUEST_STATUS_KEY = "questbook:user-web:quest-status";

// 브라우저에 저장할 선택 꿈돌이 키입니다.
export const SELECTED_GGUMDORI_KEY = "questbook:user-web:selected-ggumdori";

// 계획 모드에서 사용자가 지도에서 골라 담은 퀘스트 목록을 저장하는 키입니다(1단계: 로컬
// 상태만, 서버 저장 없음). 경로/드래그 정렬은 다음 단계에서 추가한다.
export const PLANNED_QUEST_LIST_KEY = "questbook:user-web:planned-quest-list";

// "어제 못 간 곳" 안내를 닫은 날짜를 저장하는 키입니다.
export const LATE_DISMISSED_KEY = "questbook:user-web:late-dismissed";

// 마이페이지의 앱 설정 전체를 저장하는 키입니다. (명세 §10 S12)
export const APP_SETTINGS_KEY = "questbook:user-web:app-settings";

// 첫 소개를 봤는지 적어 두는 키입니다.
export const INTRO_SEEN_KEY = "questbook:user-web:intro-seen";

// 이번에 앱을 연 동안 시작 화면을 이미 지났는지 적어 두는 키입니다. 탭을 닫으면 지워집니다.
export const STARTED_KEY = "questbook:user-web:started";

// PC에서 모바일 권장 안내를 닫았는지 적어 두는 키입니다.
export const MOBILE_HINT_CLOSED_KEY = "questbook:user-web:mobile-hint-closed";

// 동의를 받기 전에 보여 주는 소개입니다.
export const INTRO_CARDS = [
  { art: "/assets/signs/map.svg", title: "지도에서 퀘스트를 골라요", copy: "퀘스트는 대전에서 가 볼 곳과 거기서 할 일이에요. 가까운 곳부터 보여 드려요." },
  { art: "/assets/signs/stamp.svg", title: "도착하면 인증해요", copy: "그 자리에서 위치나 영수증으로 다녀왔음을 확인해요." },
  { art: "/assets/ggumdori/face/default-1.png", title: "꿈돌이를 모아요", copy: "같은 종류의 퀘스트를 끝낼 때마다 새 꿈돌이가 도감에 들어와요." },
];

// 퀘스트 목록에서 고른 정렬을 저장하는 키입니다.
export const QUEST_SORT_KEY = "questbook:user-web:quest-sort";

// 행사 소식을 그만 보기로 한 날짜입니다. 다음 날에는 새 소식이 있으면 다시 알립니다.
export const EVENTS_MUTED_KEY = "questbook:user-web:events-muted";

// 마이페이지의 움직임 줄이기 설정을 저장하는 키입니다.
export const REDUCED_MOTION_KEY = "questbook:user-web:reduced-motion";

// 첫 안내(스포트라이트 튜토리얼)를 이미 본 화면 id 목록을 저장하는 키입니다.
export const VIEW_TUTORIAL_DISMISSED_KEY = "questbook:user-web:view-tutorial-dismissed";

// 브라우저에 저장할 baseline access token 키입니다.
export const ACCESS_TOKEN_KEY = "questbook:user-web:access-token";

// 서버 시계와 이 기기 시계의 차이(밀리초)를 저장하는 키입니다.
export const CLOCK_GAP_KEY = "questbook:user-web:clock-gap";

// 브라우저 세션에 저장할 OAuth callback nonce 키입니다.
export const OAUTH_NONCE_KEY = "questbook:user-web:oauth-nonce";

// 받은 주소가 가리키는 장소입니다. 동의와 로그인을 마칠 때까지 이 탭에만 적어 둡니다.
export const INSTALL_OFFERED_KEY = "questbook:user-web:install-offered";
export const DEEP_LINK_KEY = "questbook:user-web:deep-link";

// 공통 축제에서 고른 행사 타깃을 기억하는 키입니다. (명세 §11.1)
export const FESTIVAL_SELECTION_KEY = "questbook:user-web:festival-selection";

// 실제 방문한 행사 회차 기록 키입니다. 중복 기록을 막는 데 씁니다. (명세 §11.1)
export const FESTIVAL_VISIT_KEY = "questbook:user-web:festival-visits";

// 마지막 계획 위치와 날짜를 복원하는 키입니다. (명세 §6.3)
export const PLAN_CONTEXT_KEY = "questbook:user-web:plan-context";

// 서버가 발급한 게스트 ID 키입니다. 이 값으로 같은 기기가 자기 체험 계정으로 돌아옵니다. (명세 §9.3)
// 값을 아는 사람은 그 계정에 들어갈 수 있으므로 화면이나 로그에 남기지 않습니다.
export const GUEST_ID_KEY = "questbook:user-web:guest-id";

// 서버가 새 체험 계정에 붙여 두는 닉네임입니다. 아직 이름을 정하지 않았다는 뜻입니다.
export const DEFAULT_GUEST_NICKNAME = "꼬마 탐험가";

// 소셜 연결 중 보관하는 게스트 토큰 키입니다. 연결이 성공해야만 버립니다. (명세 §9.3)
export const GUEST_TOKEN_KEY = "questbook:user-web:guest-token";

// 이번 OAuth 왕복이 신규 로그인인지 게스트 승계인지 기억하는 세션 키입니다. (명세 §9.3)
export const OAUTH_INTENT_KEY = "questbook:user-web:oauth-intent";

// 닉네임 자동 추천에 쓰는 조각입니다. 중복을 허용하므로 확인 API를 부르지 않습니다. (명세 §9.4)
export const NICKNAME_PREFIXES = ["씩씩한", "느긋한", "호기심 많은", "부지런한", "용감한", "다정한", "엉뚱한", "꼼꼼한"];

export const NICKNAME_NOUNS = ["꿈돌이", "탐험가", "기록가", "산책러", "미식가", "수집가", "여행자", "모험가"];

// NICKNAME_PREFIXES/NICKNAME_NOUNS와 같은 순서로 대응하는 영문 닉네임 조각입니다.
// 조합이 랜덤이라 applyUiLanguage()의 문자열 정확 일치로는 못 잡아, suggestNickname()이
// 뽑을 때 인덱스를 맞춰 직접 영문/국문 중 하나를 고른다.
export const NICKNAME_PREFIXES_EN = ["Brave", "Easygoing", "Curious", "Diligent", "Bold", "Kind", "Quirky", "Meticulous"];

export const NICKNAME_NOUNS_EN = ["Ggumdori", "Explorer", "Recorder", "Stroller", "Foodie", "Collector", "Traveler", "Adventurer"];

// 사진 증빙 기본 업로드 제한 바이트 값입니다.
export const DEFAULT_EVIDENCE_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// 마지막으로 받은 추천을 두는 저장 키와 개수입니다. 연결이 끊긴 채 앱을 열었을 때 보여 줍니다.
export const SAVED_RECOMMENDATIONS_KEY = "questbook:user-web:last-recommendations";

export const SAVED_RECOMMENDATIONS_LIMIT = 60;

// 쓰다 만 기록을 두는 저장 키입니다. 로그인이 풀리거나 앱이 꺼져도 쓴 글이 남습니다.
export const NOTE_DRAFTS_KEY = "questbook:user-web:note-drafts";

// 서버가 이만큼 답하지 않으면 기다리기를 멈추고 다시 시도하게 합니다. 게이트웨이가 25초에 먼저 답하므로 그보다 조금 깁니다.
export const API_TIMEOUT_MS = 28_000;

// 수첩 기록 제목의 최대 글자 수입니다.
export const NOTE_ENTRY_TITLE_MAX_LENGTH = 100;

// 수첩 기록 본문의 최대 글자 수입니다.
export const NOTE_ENTRY_BODY_MAX_LENGTH = 2000;

// 홈 지도 위에 놓는 추천 카드 수입니다. 더 많은 퀘스트는 퀘스트 화면에서 봅니다.
export const HOME_CARD_LIMIT = 12;

// 요청을 기다리는 동안 단추에 적는 글입니다. "locate"는 GPS를, 나머지는 서버를 기다리는 때입니다.
export const PENDING_LABELS = { accept: "시작하는 중", locate: "내 위치 확인 중", complete: "인증하는 중", abandon: "그만두는 중" };

// 끄는 손가락이 화면 위아래 끝에서 이만큼(px) 안에 들어오면 화면을 밉니다.
export const DRAG_SCROLL_EDGE = 80;

// 장소 넣기 시트에서 한 종류에 보여 줄 장소 수입니다.
export const PICKER_LIMIT = 20;

// 저장한 곳이 많을 때 처음에 골라 두는 장소 수입니다. 하루에 무리 없이 도는 수입니다.
export const ROUTE_START_COUNT = 6;

// 교통 상황이 바뀌므로 이 시간이 지난 택시 예상은 다시 받습니다. 서버 캐시와 같은 5분입니다.
export const TRAVEL_ESTIMATE_TTL_MS = 5 * 60 * 1000;

// 지금 위치가 일정에서 이보다 멀면(m) 아직 여행지에 오지 않은 것으로 보고 이동에 넣지 않습니다.
export const HERE_LIMIT_METERS = 30000;

// 시작 화면 로딩 바가 추적하는 항목입니다. 전부 끝나야 TAP TO START로 바뀝니다.
// 위치와 배경음악은 첫 화면을 보는 데 필요하지 않아 기다리지 않습니다.
export const START_SCREEN_TASKS = ["splashImage", "iconFont", "authProviders"];

// 느린 네트워크 등으로 항목 하나가 안 끝나도 화면이 멈추지 않도록 두는 최대 대기 시간입니다.
export const START_SCREEN_TASK_TIMEOUT_MS = 8000;

// 로딩 바가 번쩍이지 않을 만큼만 두는 최소 시간입니다. 다 받은 사람을 더 기다리게 하지 않습니다.
export const START_SCREEN_MIN_DURATION_MS = 300;

// 진행률 갱신 주기입니다. 부드럽게 차오르도록 짧게 잡습니다.
export const START_SCREEN_TICK_MS = 80;

// 변수 의미: 대전 기준 좌표에서 이 거리(미터)를 넘어서면 GPS 오차로 보고 실측 위치를 거부한다.
// 대한민국 전역을 넉넉히 덮는 반경이라, 국내 사용자의 정상적인 위치는 절대 이 값을 넘지 않는다.
export const PLAUSIBLE_LOCATION_RADIUS_METERS = 300000;

// 캐릭터와 이야기하며 알게 된 동행입니다. 날마다 달라질 수 있어 그날만 기억합니다.
export const GUIDE_PARTY_KEY = "questbook.guide.party";
