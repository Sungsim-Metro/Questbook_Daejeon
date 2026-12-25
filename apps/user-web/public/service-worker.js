// 사용자 모바일 웹/PWA의 캐시를 관리하는 서비스워커입니다. (명세 §14.2)
//
// 원칙
//   - 앱 셸·핵심 CSS/JS·기본 꿈돌이·필수 아이콘만 precache 한다.
//   - 공개된 꿈돌이·뱃지는 별도 runtime cache 로 지연 로드하고, 고정 배열에 나열하지 않는다.
//   - runtime cache 는 용량 상한과 오래된 항목 제거 정책을 둔다.
//   - 토큰·인증 응답·OAuth callback·비공개 사진·presigned URL 은 Cache Storage 에 넣지 않는다.
//   - 릴리스 버전 하나로 캐시 이름과 정적 자산 버전을 원자적으로 올린다.

// 이 릴리스의 버전입니다. 아래 캐시 이름과 자산 주소가 모두 이 값을 씁니다.
const RELEASE_VERSION = "20261225-location-1";

// 앱 셸 캐시입니다.
const STATIC_CACHE_NAME = `questbook-static-${RELEASE_VERSION}`;

// 도감 이미지처럼 나중에 늘어나는 자산의 캐시입니다.
// 배포해도 바뀌지 않는 그림이라 릴리스 버전과 따로 둡니다. 같은 이름으로 그림을 바꿔 올릴 때만 끝 숫자를 올립니다.
const RUNTIME_CACHE_NAME = "questbook-runtime-1";

// runtime cache 에 둘 최대 항목 수입니다. 넘으면 쓴 지 오래된 것부터 지웁니다. (명세 §14.2)
const RUNTIME_CACHE_LIMIT = 80;

// 담아 둔 파일이 있을 때 네트워크를 기다리는 시간입니다. 신호는 잡히지만 답이 없는 지하철, 터널에서 흰 화면으로 두지 않습니다.
const NETWORK_WAIT_MS = 3000;

// 설치 시 미리 저장할 앱 셸입니다. 도감 이미지는 여기 넣지 않습니다. (명세 §14.2)
const STATIC_ASSETS = [
  "./index.html",
  "./manifest.webmanifest",
  `../src/boot.js?v=${RELEASE_VERSION}`,
  `../src/boot-notice.js?v=${RELEASE_VERSION}`,
  `../src/pretendard.css?v=${RELEASE_VERSION}`,
  `../src/app.js?v=${RELEASE_VERSION}`,
  `../src/tokens.css?v=${RELEASE_VERSION}`,
  `../src/styles.css?v=${RELEASE_VERSION}`,
  `../src/stitch-theme.css?v=${RELEASE_VERSION}`,
  `../src/reward-fx.css?v=${RELEASE_VERSION}`,
  // app.js 가 그냥 import 하므로 요청 주소에 ?v= 가 붙지 않습니다. 쿼리 없이 담습니다.
  "../src/reward-fx.js",
  "../src/day-plan.js",
  "../src/deep-link.js",
  "../src/app-config.js",
  "../src/api-data.js",
  "../src/browser-storage.js",
  "../src/request-error.js",
  "../src/account-form.js",
  "../src/tourist-tools.js",
  "../src/taste-survey.js",
  "../src/course-themes.js",
  "../src/travel-help.js",
  "../src/how-to.js",
  "../src/review-guide.js",
  `../src/taste-survey.css?v=${RELEASE_VERSION}`,
  "../src/quest-view.js",
  "../src/special-quests.js",
  "../src/pictures.js",
  "../src/place-search.js",
  "../src/place-finder.js",
  "../src/plan-share.js",
  "../src/naver-tools.js",
  "../src/today-route.js",
  "../src/jua.css",
  "../src/saved-places.js",
  "../src/today-plan.js",
  "../src/place-picker.js",
  "../src/event-popup.js",
  "../src/tashu-stations.js",
  `../src/tashu-stations.css?v=${RELEASE_VERSION}`,
  `../src/event-popup.css?v=${RELEASE_VERSION}`,
  `../src/companion-talk.css?v=${RELEASE_VERSION}`,
  `../src/today-plan.css?v=${RELEASE_VERSION}`,
  "../src/route-optimizer.js",
  "../src/route-planner.js",
  `../src/route-planner.css?v=${RELEASE_VERSION}`,
  "../src/route-map.js",
  "../src/travel-estimate.js",
  "../src/ontong.js",
  "../src/award-shops.js",
  "../src/overlays.js",
  "../src/view-tour.js",
  "../src/receipt-check.js",
  "../src/scene-cover.js",
  `../src/screen-fit.css?v=${RELEASE_VERSION}`,
  `../src/wide-screen.css?v=${RELEASE_VERSION}`,
  "../src/shop-info.js",
  "../src/order-card.js",
  "../src/install-hint.js",
  "../src/mobile-hint.js",
  "../src/completion-queue.js",
  "../src/device-data.js",
  "../src/error-report.js",
  "../src/map-places.js",
  `../src/map-places.css?v=${RELEASE_VERSION}`,
  `../src/ontong.css?v=${RELEASE_VERSION}`,
  `../src/award-shops.css?v=${RELEASE_VERSION}`,
  `../src/shop-info.css?v=${RELEASE_VERSION}`,
  `../src/app-shell.css?v=${RELEASE_VERSION}`,
  `../src/pictures.css?v=${RELEASE_VERSION}`,
  "../src/place-detail.js",
  "../src/readable-text.js",
  "../src/place-guide.js",
  "../src/place-shorts.js",
  `../src/place-detail.css?v=${RELEASE_VERSION}`,
  "../src/i18n/index.js",
  "../src/i18n/en.js",
  "../src/i18n/ja.js",
  "../src/i18n/zh.js",
  "../src/i18n/traditional.js",
  "../src/i18n/character-strings.js",
  // 완료 연출이 300ms 에 바로 쓰는 스프라이트입니다. 첫 완료에서 늦으면 안 됩니다.
  "./assets/fx/dumdori_cheer_96x96_4f.png",
  // TAP-TO-START 시작 화면은 앱을 열 때마다 가장 먼저 보이므로 미리 담아 둡니다.
  // 배경음악 mp3는 preload="none"이라 재생 시점에만 받으면 되므로 여기 넣지 않습니다.
  "./assets/splash/start-screen.webp",
  "./assets/signs/speaker.svg",
  "./assets/signs/speaker-off.svg",
  "./assets/signs/phone.svg",
  "./assets/signs/undo.svg",
  // 픽셀 테마가 첫 화면부터 쓰는 글꼴과 배경 장면입니다.
  `../src/pixel-theme.css?v=${RELEASE_VERSION}`,
  `../src/fonts.css?v=${RELEASE_VERSION}`,
  // 드문 한글과 한자 묶음은 그 글자가 처음 나올 때 받습니다.
  "./assets/fonts/galmuri11-main.woff2",
  "./assets/fonts/galmuri11-bold-main.woff2",
  "./assets/fonts/qb-pixel-icons.woff2",
  `../src/pixel-world.js?v=${RELEASE_VERSION}`,
  `../src/companion.js?v=${RELEASE_VERSION}`,
  `../src/folding.js?v=${RELEASE_VERSION}`,
  "../src/ggumdori-sprite.js",
  "../src/family-figures.js",
  "../src/location-walker.js",
  "../src/location-help.js",
  "../src/map-companion.js",
  "../src/companion-actor.js",
  "../src/companion-lines.js",
  "../src/companion-smalltalk.js",
  "../src/companion-friends.js",
  "../src/companion-guide.js",
  "../src/companion-talk.js",
  "../src/ggumdori-emote.js",
  `../src/minigames/minigames.css?v=${RELEASE_VERSION}`,
  ...["index", "art", "badges", "bakery", "bites", "blocks", "camera-art", "cards", "daejeon-art", "demo", "drums", "face-cam", "flight", "jump", "landmarks", "memory", "merge", "nongak", "pads", "pixel", "poser", "poses", "quiz", "quiz-bank", "quiz-scenes", "rewards", "shell", "soft-art", "sound", "spa", "strings", "tashu"]
    .map((name) => `../src/minigames/${name}.js`),
  `../src/photo-studio/photo-studio.css?v=${RELEASE_VERSION}`,
  ...["ar", "booth", "booth-art", "camera", "camera-icons", "document", "face-filters", "face-filter-sizes", "face-pose", "face-tracker", "filters", "frame-art", "frames", "gestures", "items", "panels", "recorder", "render", "studio"]
    .map((name) => `../src/photo-studio/${name}.js`),
  "./assets/ggumdori/face/default-1.png",
  ...["day", "sunset", "night"].flatMap((time) =>
    ["back", "front", "clouds"].map((layer) => `./assets/scene/daejeon-${time}-${layer}.png`)),
];

/**
 * 입력: 캐시 이름과 자산 경로 목록.
 * 출력: 저장 Promise.
 * 역할: 하나가 404 여도 설치 전체를 실패시키지 않고 개별로 담는다. (명세 §14.2)
 *       cache.addAll 은 원자적이라 지운 레거시 자산 하나가 남으면 PWA 가 통째로 죽는다.
 * 호출 예시: await cacheEachSafely(cache, STATIC_ASSETS)
 */
async function cacheEachSafely(cache, assets) {
  // 담지 못한 자산들입니다. 설치는 계속 진행합니다.
  const failed = [];

  await Promise.all(
    assets.map(async (asset) => {
      try {
        // 방금 배포한 모듈 대신 브라우저에 남은 이전 파일을 담지 않도록 서버에 다시 확인합니다.
        await cache.add(new Request(asset, { cache: "no-cache" }));
      } catch (error) {
        failed.push(asset);
      }
    }),
  );

  if (failed.length > 0) {
    console.warn("[sw] precache 실패(설치는 계속):", failed);
  }
}

/**
 * 입력: 없음.
 * 출력: 정리 Promise.
 * 역할: runtime cache 가 상한을 넘으면 오래된 항목부터 지운다. (명세 §14.2)
 * 호출 예시: await trimRuntimeCache()
 */
async function trimRuntimeCache() {
  // 지연 로드 자산 캐시입니다.
  const cache = await caches.open(RUNTIME_CACHE_NAME);
  // 저장 순서대로 나열된 요청 목록입니다. 쓸 때마다 뒤로 보내므로 앞쪽이 쓴 지 오래된 항목입니다.
  const keys = await cache.keys();

  if (keys.length <= RUNTIME_CACHE_LIMIT) {
    return;
  }

  await Promise.all(keys.slice(0, keys.length - RUNTIME_CACHE_LIMIT).map((key) => cache.delete(key)));
}

/**
 * 입력: 요청 URL 객체.
 * 출력: 캐시에 담아도 되는지 여부.
 * 역할: 토큰·인증 응답·비공개 사진·presigned URL 을 Cache Storage 에서 배제한다. (명세 §14.2)
 * 호출 예시: if (!isCacheable(url)) return;
 */
function isCacheable(url) {
  // 다른 출처는 담지 않습니다. presigned URL 과 외부 SDK 가 여기 걸립니다.
  if (url.origin !== self.location.origin) {
    return false;
  }
  // API 응답은 캐시 대상 정적 경로와 분명히 분리합니다.
  if (url.pathname.startsWith("/api/")) {
    return false;
  }
  // OAuth callback 과 인증 경로입니다.
  if (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/oauth/")) {
    return false;
  }
  // 서명이 붙은 주소는 만료되므로 담지 않습니다.
  if (url.searchParams.has("X-Amz-Signature") || url.searchParams.has("signature") || url.searchParams.has("token")) {
    return false;
  }
  // 비공개 인증 사진입니다.
  if (url.pathname.startsWith("/evidence/") || url.pathname.startsWith("/private/")) {
    return false;
  }

  return true;
}

/**
 * 입력: 요청 URL 객체.
 * 출력: 지연 로드 자산인지 여부.
 * 역할: 도감 꿈돌이와 뱃지를 별도 runtime cache 로 보낸다. 고정 배열에 나열하지 않는다. (명세 §14.2)
 * 호출 예시: if (isRuntimeAsset(url)) { ... }
 */
function isRuntimeAsset(url) {
  return url.pathname.includes("/assets/ggumdori/") || url.pathname.includes("/assets/badge/")
    // 얼굴을 찾는 도구는 크고, 판마다 폴더가 달라 바뀌지 않습니다. 얼굴 필터를 처음 고를 때 담습니다.
    || url.pathname.includes("/assets/face/");
}

self.addEventListener("install", (event) => {
  // 데이터 절약을 켠 사람에게는 코드만 담고, 그림은 볼 때 받습니다. 크롬 계열만 알려 줍니다.
  const assets = self.navigator?.connection?.saveData
    ? STATIC_ASSETS.filter((asset) => !asset.startsWith("./assets/"))
    : STATIC_ASSETS;
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME).then((cache) => cacheEachSafely(cache, assets)),
  );
  // 대기 중인 새 서비스워커는 사용자가 안내를 받고 수락할 때 활성화합니다. (명세 §14.1)
});

self.addEventListener("activate", (event) => {
  // 이번 릴리스가 유지할 캐시 이름입니다.
  const allowed = [STATIC_CACHE_NAME, RUNTIME_CACHE_NAME];

  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => !allowed.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

/**
 * 입력: 요청 객체, 응답을 돌려준 뒤에도 끝까지 기다리게 하는 함수(event.waitUntil).
 * 출력: Response Promise.
 * 역할: 도감 이미지를 캐시 우선으로 돌려주고 없을 때만 받아 온다. 대표 꿈돌이의 오프라인 재사용을 보장한다. (명세 §14.2, §5.4)
 * 호출 예시: event.respondWith(handleRuntimeAsset(request, keepAlive))
 */
async function handleRuntimeAsset(request, keepAlive) {
  // 이미 받아 둔 이미지입니다.
  const cached = await caches.match(request, { cacheName: RUNTIME_CACHE_NAME });

  if (cached) {
    // 자주 쓰는 대표 꿈돌이가 먼저 지워지지 않게 맨 뒤로 다시 담습니다.
    const copy = cached.clone();
    keepAlive(caches.open(RUNTIME_CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {}));
    return cached;
  }

  // 처음 보는 이미지입니다. 받아서 담아 둡니다. 받지 못하면 설치할 때 담은 기본 꿈돌이라도 찾습니다.
  const response = await fetch(request).catch(async (error) => {
    const shipped = await caches.match(request);
    if (shipped) {
      return shipped;
    }
    throw error;
  });
  if (response.ok) {
    // 저장 공간이 모자라 담지 못해도 잘 받은 그림은 보여 줍니다. 담는 일을 기다리지도 않습니다.
    const copy = response.clone();
    keepAlive(caches.open(RUNTIME_CACHE_NAME).then((cache) => cache.put(request, copy)).then(trimRuntimeCache).catch(() => {}));
  }
  return response;
}

/**
 * 입력: 요청 객체.
 * 출력: 캐시에서 쓸 이름. 화면 이동이면 질의문을 뺀 경로, 나머지는 요청 그대로.
 * 역할: 같은 화면을 질의문마다 따로 담지 않고, 심사용 코드 같은 주소의 값을 기기에 남기지 않는다.
 * 호출 예시: getShellKey(request) → "/" (주소가 "/?review=abc"일 때)
 */
function getShellKey(request) {
  return request.mode === "navigate" ? new URL(request.url).pathname : request;
}

/**
 * 입력: 요청 객체.
 * 출력: 담아 둔 응답 Promise. 없으면 undefined.
 * 역할: 화면 이동은 주소가 달라도 담아 둔 앱 화면으로 연다.
 * 호출 예시: const cached = await matchShell(request)
 */
async function matchShell(request) {
  return await caches.match(getShellKey(request)) || (request.mode === "navigate" ? caches.match("./index.html") : undefined);
}

/**
 * 입력: 요청 객체.
 * 출력: Response Promise.
 * 역할: 앱 셸은 네트워크를 우선하고, 실패하거나 답이 늦으면 담아 둔 것으로 돌려준다. 늦게 온 응답은 다음을 위해 담는다.
 * 호출 예시: event.respondWith(handleShellRequest(request))
 */
async function handleShellRequest(request) {
  const network = fetch(request).then(async (response) => {
    // 일부만 받은 응답(206)은 담을 수 없습니다.
    if (response.status === 200) {
      const cache = await caches.open(STATIC_CACHE_NAME);
      await cache.put(getShellKey(request), response.clone()).catch(() => {});
    }
    return response;
  });
  const timeout = new Promise((resolve) => { setTimeout(resolve, NETWORK_WAIT_MS); });

  try {
    const cached = timeout.then(() => matchShell(request));
    return await Promise.race([network, cached.then((response) => response || network)]);
  } catch (error) {
    // 오프라인입니다. 담아 둔 것으로 대신합니다.
    const cached = await matchShell(request);
    if (cached) {
      return cached;
    }
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  // 요청 주소입니다.
  const url = new URL(event.request.url);

  // 음악은 크고 나눠 받으므로 담지 않고 브라우저에 맡깁니다.
  if (!isCacheable(url) || url.pathname.includes("/assets/audio/") || event.request.headers.has("range")) {
    return;
  }

  event.respondWith(isRuntimeAsset(url) ? handleRuntimeAsset(event.request, (work) => event.waitUntil(work)) : handleShellRequest(event.request));
});

// 사용자가 새 버전 안내를 수락하면 대기 중인 워커를 즉시 올립니다. (명세 §14.1)
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
