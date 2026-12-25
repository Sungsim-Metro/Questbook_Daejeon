// main UI와 기존 백엔드의 계획, 계정, 수첩, 보상 계약을 검증합니다.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import * as dayPlan from "../src/day-plan.js";
import * as i18n from "../src/i18n/index.js";
import * as naverTools from "../src/naver-tools.js";
import * as placeDetail from "../src/place-detail.js";
import * as readableText from "../src/readable-text.js";
import * as placeShorts from "../src/place-shorts.js";
import * as ontong from "../src/ontong.js";
import * as awardShops from "../src/award-shops.js";
import * as receiptCheck from "../src/receipt-check.js";
import * as todayRoute from "../src/today-route.js";
import * as savedPlaces from "../src/saved-places.js";
import * as todayPlan from "../src/today-plan.js";
import * as placeFinder from "../src/place-finder.js";
import * as placeSearch from "../src/place-search.js";
import * as placePicker from "../src/place-picker.js";
import * as routeOptimizer from "../src/route-optimizer.js";
import * as routePlanner from "../src/route-planner.js";
import * as travelEstimate from "../src/travel-estimate.js";
import * as tasteSurvey from "../src/taste-survey.js";
import * as touristTools from "../src/tourist-tools.js";
import * as travelHelp from "../src/travel-help.js";
import { REVIEW_STEPS } from "../src/review-guide.js";
import * as eventPopup from "../src/event-popup.js";
import * as tashuStations from "../src/tashu-stations.js";
import * as locationWalker from "../src/location-walker.js";
import * as companionFriends from "../src/companion-friends.js";
import * as mapPlaces from "../src/map-places.js";
import * as questView from "../src/quest-view.js";
import * as specialQuests from "../src/special-quests.js";
import * as pictures from "../src/pictures.js";
import * as installHint from "../src/install-hint.js";
import * as orderCard from "../src/order-card.js";
import * as deepLink from "../src/deep-link.js";
import * as completionQueue from "../src/completion-queue.js";
import * as courseThemes from "../src/course-themes.js";
import * as deviceData from "../src/device-data.js";
import * as errorReport from "../src/error-report.js";
import * as planShare from "../src/plan-share.js";
import * as appConfig from "../src/app-config.js";
import * as apiData from "../src/api-data.js";
import * as browserStorage from "../src/browser-storage.js";
import * as requestError from "../src/request-error.js";
import * as accountForm from "../src/account-form.js";

// 앱은 고른 언어의 사전만 받으므로 검사할 사전을 먼저 받아 둡니다.
await Promise.all(["eng", "jpn", "chs", "cht"].map(i18n.loadDictionary));

// 변수 의미: ESM import와 자동 시작을 제외한 실제 앱 소스입니다.
const source = readFileSync(new URL("../src/app.js", import.meta.url), "utf8")
  .replace(/^import [\s\S]*?;\s*$/gm, "")
  .replace(/if \(IS_STATIC_PREVIEW\) \{\s*import\([\s\S]*$/, "");

// 변수 의미: 마지막에 만든 앱의 환경입니다. browser-storage.js가 그 앱의 저장소를 읽게 합니다.
let latestContext = null;
["localStorage", "sessionStorage"].forEach((name) => {
  Object.defineProperty(globalThis, name, { configurable: true, get: () => latestContext?.[name] });
});

/**
 * 입력: 없음.
 * 출력: 테스트에서 제어할 최소 DOM 요소.
 * 역할: 실제 앱 함수의 DOM 부수 효과를 브라우저 없이 받아냅니다.
 * 호출 예시: const node = createNode();
 */
function createNode() {
  return {
    hidden: false,
    disabled: false,
    value: "",
    textContent: "",
    children: [],
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute() {},
    addEventListener() {},
    focus() {},
  };
}

/**
 * 입력: 없음.
 * 출력: 실제 app.js가 실행된 격리 컨텍스트.
 * 역할: 네트워크와 DOM만 경계에서 제어하고 상태 로직은 실제 코드를 실행합니다.
 * 호출 예시: const app = createApp();
 */
function createApp() {
  // 변수 의미: 테스트에서 조회할 선택자별 DOM 요소입니다.
  const elements = new Map();
  // 변수 의미: 앱이 읽고 갱신할 브라우저 주소입니다.
  const location = { search: "", hash: "", hostname: "localhost", pathname: "/" };
  // 변수 의미: app.js를 실행할 브라우저 대체 컨텍스트입니다.
  const context = vm.createContext({
    URL,
    URLSearchParams,
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    ...dayPlan,
    ...i18n,
    ...touristTools, ...tasteSurvey,
    ...naverTools, ...placeDetail, ...readableText, ...placeShorts, ...ontong, ...awardShops, ...receiptCheck, ...todayRoute, ...travelEstimate, ...routeOptimizer, ...routePlanner, createTodayRoute: () => ({ show() {}, replay() {} }),
    createRouteMap: () => ({ update: async () => {}, autoplay: async () => {} }),
    ...tashuStations, ...locationWalker, ...companionFriends, createGuideTalk: () => ({ isOpen: () => false, close() {} }), createViewTour: () => ({ isSeen: () => true, start() {}, close() {} }), ...mapPlaces, ...questView, ...specialQuests, ...pictures, ...installHint, ...orderCard, ...deepLink, ...completionQueue, ...courseThemes, ...deviceData, ...appConfig, ...apiData, ...browserStorage, ...requestError, ...errorReport, ...planShare, ...savedPlaces, ...todayPlan, ...placePicker, ...placeSearch, ...placeFinder, ...travelHelp, ...eventPopup,
    createRewardFx: () => createNode(),
    ...accountForm, createAccountForm: () => ({ form: createNode(), setSignup() {}, clear() {} }),
    MAX_PHOTO_CAST: 5,
    history: { replaceState() {}, pushState() {}, back() {} },
    window: {
      location,
      history: { replaceState() {}, pushState() {}, back() {} },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      addEventListener() {},
      scrollTo() {},
      requestAnimationFrame() {},
      setTimeout() {},
    },
    document: {
      body: { dataset: {}, classList: { add() {}, remove() {}, toggle() {} } },
      activeElement: null,
      querySelector: (selector) => elements.get(selector) || null,
      querySelectorAll: () => [],
      createElement: () => createNode(),
    },
    navigator: {},
    fetch: async () => ({ ok: true, json: async () => ({ recommendations: [] }) }),
  });
  latestContext = context;
  vm.runInContext(source, context);
  vm.runInContext(`
    state.accessToken = "user-a";
    // 짧은 이름을 토큰으로 쓰므로 만료 판정은 건너뜁니다.
    var actualTokenCheck = isAccessTokenExpired;
    isAccessTokenExpired = () => false;
    var actualRenderMapView = renderMapView;
    var actualRenderHomeRecommendations = renderHomeRecommendations;
    renderAll = renderRecommendationMeta = renderHomeRecommendations =
      renderRecommendations = renderAdventure = renderMapView = renderHomeContext =
      renderPlanSheet = renderCatalog = renderCatalogSheet = renderAccountPanel =
      renderActionDialog = renderGgumdori = renderProfile = renderWeather = updateSystemStatus =
      syncNaverPositionMarker = () => {};
    loadWeather = async () => {};
  `, context);
  return {
    context,
    element(selector) {
      // 변수 의미: 요청한 선택자의 기존 또는 새 DOM 요소입니다.
      const element = elements.get(selector) || createNode();
      elements.set(selector, element);
      return element;
    },
    run: (code) => vm.runInContext(code, context),
  };
}

/**
 * 입력: 없음.
 * 출력: 외부에서 완료 순서를 제어할 Promise.
 * 역할: 먼저 시작한 요청을 나중에 끝내는 경쟁 상황을 만듭니다.
 * 호출 예시: const pending = deferred();
 */
function deferred() {
  // 변수 의미: Promise를 완료할 외부 함수입니다.
  let resolve;
  // 변수 의미: 테스트가 완료 시점을 제어하는 Promise입니다.
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test("계획 추천은 별도 위치와 planning 모드를 사용하고 정상 빈 결과를 유지한다", async () => {
  // 변수 의미: 실제 추천 호출 경로를 기록할 앱입니다.
  const app = createApp();
  // 변수 의미: 추천을 받은 URL입니다. 뒤이은 동네 가게 요청은 뺍니다.
  let path = "";
  app.context.fetch = async (url) => {
    path = url.startsWith("/api/recommendations") ? url : path;
    return { ok: true, json: async () => ({ recommendations: [] }) };
  };
  app.run("state.location={lat:36.35,lng:127.38,label:'내 위치'}; state.plannedLocation={lat:36.32,lng:127.42,label:'대전역'}; state.explorationMode='planned';");
  await app.run("loadRecommendations()");
  assert.match(path, /lat=36.32/);
  assert.match(path, /mode=planning/);
  assert.equal(app.run("state.recommendations.length"), 0);
  assert.equal(app.run("state.dataSource"), "api");
  assert.equal(app.run("state.location.lat"), 36.35);
});

test("카테고리는 서버의 테마 코드로 요청하고 퀘스트가 없는 카테고리는 요청하지 않는다", async () => {
  // 변수 의미: 실제 추천 요청과 동네 가게 요청 목록입니다.
  const paths = [];
  const shopPaths = [];
  // 변수 의미: 카테고리 전환을 실행할 앱입니다.
  const app = createApp();
  app.context.fetch = async (url) => {
    // 추천·인증 가게가 담긴 대전 전체 장소는 카테고리와 상관없이 한 번 받으므로 세지 않습니다.
    if (!url.startsWith("/api/places/map")) {
      (url.startsWith("/api/places/nearby-shops") ? shopPaths : paths).push(url);
    }
    return { ok: true, json: async () => ({ recommendations: [] }) };
  };
  app.run("state.selectedCategories=['heritage']");
  await app.run("loadRecommendations()");
  assert.match(paths.at(-1), /reach=city&theme=downtown/);
  app.run("state.selectedCategories=['bread', 'nature', 'family']");
  await app.run("loadRecommendations()");
  assert.match(paths.at(-1), /theme=bread%2Cnature/);
  app.run("state.selectedCategories=[]");
  await app.run("loadRecommendations()");
  assert.doesNotMatch(paths.at(-1), /theme=/);
  app.run("state.selectedCategories=['family']");
  await app.run("loadRecommendations()");
  assert.equal(paths.length, 3);
  assert.equal(app.run("state.recommendations.length"), 0);
  // 동네 가게는 전체와 먹거리, 시장에서만 찾습니다.
  assert.deepEqual(shopPaths.map((path) => new URL(path, "http://localhost").searchParams.get("theme")), ["bread", ""]);
});

test("동네 가게는 관광공사 목록과 겹치는 곳을 빼고, 카테고리를 바꾸면 비운다", async () => {
  const app = createApp();
  const shop = (label, y) => ({ label, category: "음식점>카페,디저트>베이커리", roadAddress: `대전광역시 중구 ${label}길 1`, x: 127.4273, y });
  app.context.fetch = async () => ({ ok: true, json: async () => ({ shops: [shop("성심당 본점", 36.3277), shop("동네 빵집", 36.33)] }) });
  app.run("state.mapPlaces=[normalizeRecommendation({instanceId:'place:1', place:{contentId:'1', title:'성심당', latitude:36.3277, longitude:127.4273}})]");
  await app.run("loadNearbyShops()");
  assert.deepEqual([...app.run("state.nearbyShops")].map((place) => [place.placeName, place.category]), [["동네 빵집", "bread"]]);
  app.run("state.selectedCategories=['nature']");
  await app.run("loadNearbyShops()");
  assert.equal(app.run("state.nearbyShops.length"), 0);
});

test("계획 위치 검색은 기존 NAVER geocode의 x y 응답을 좌표로 사용한다", async () => {
  // 변수 의미: 실제 geocode 호출 경로입니다.
  let path = "";
  // 변수 의미: 계획 검색을 실행할 앱입니다.
  const app = createApp();
  app.context.fetch = async (url) => {
    path = url;
    return { ok: true, json: async () => ({ addresses: [{ x: "127.42", y: "36.32", roadAddress: "대전역" }] }) };
  };
  const [place] = await app.run("searchAddress('대전역')");
  assert.match(path, /^\/api\/naver-map\/geocode\?/);
  assert.equal(place.placeLatitude, 36.32);
  assert.equal(place.placeLongitude, 127.42);
});

test("주소만 아는 가게는 저장할 때 좌표를 찾고, 다시 누르면 찾지 않고 취소한다", async () => {
  const paths = [];
  const app = createApp();
  app.context.fetch = async (url) => {
    paths.push(url);
    return { ok: true, json: async () => ({ addresses: [{ x: "127.42", y: "36.32", roadAddress: "대전광역시 중구 중앙로 1" }] }) };
  };
  app.run("globalThis.store = createFoundPlace({ name: '궁칼국수', address: '대전광역시 중구 중앙로 1' })");
  await app.run("toggleFoundPlace(store)");
  assert.equal(app.run("state.savedPlaces[0].placeLatitude"), 36.32);
  assert.equal(app.run("state.savedPlaces[0].placeName"), "궁칼국수");
  await app.run("toggleFoundPlace(store)");
  assert.equal(app.run("state.savedPlaces.length"), 0);
  assert.equal(paths.length, 1);
});

test("주소와 가게 검색 가운데 하나만 실패하면 다른 결과를 보여 준다", async () => {
  const app = createApp();
  app.context.fetch = async (url) => {
    if (url.includes("geocode")) {
      throw new Error("지도 서버 오류");
    }
    return { ok: true, json: async () => ({ stores: [{ name: "궁칼국수", address: "", roadAddress: "대전광역시 중구 중앙로 1", market: "" }] }) };
  };
  assert.deepEqual([...(await app.run("findMorePlaces('칼국수')")).stores].map((place) => place.placeName), ["궁칼국수"]);
  app.context.fetch = async () => { throw new Error("연결 끊김"); };
  await assert.rejects(app.run("findMorePlaces('칼국수')"));
});

test("대전 전체 관광지 조회는 위치를 보내지 않는다", async () => {
  // 변수 의미: 호출된 API를 기록할 목록입니다.
  const calls = [];
  const app = createApp();
  app.context.fetch = async (url) => {
    calls.push(url);
    return { ok: true, json: async () => ({ recommendations: [] }) };
  };
  await app.run("loadAttractions()");
  assert.match(calls.at(-1), /^\/api\/places\/recommendations\?/);
  assert.doesNotMatch(calls.at(-1), /lat=|lng=/);
});

test("일정에 남긴 하루와 완료한 퀘스트를 한 목록에 날짜순으로 모은다", () => {
  const app = createApp();
  app.run(`state.dayPlans = {
    '2026-01-05': { items: [{ instanceId: 'a', placeName: '성심당', visited: true }], note: '', start: '' },
    '2026-01-07': { items: [{ instanceId: 'b', placeName: '한빛탑', visited: false }], note: '', start: '' },
  }; state.notes = [{ id: 'n', title: '퀘스트', createdAt: '2026-01-05T03:00:00Z' }, { id: 'm', title: '퀘스트', createdAt: '2025-12-31T03:00:00Z' }]`);
  const groups = JSON.parse(app.run("JSON.stringify([...groupRecordsByMonth()].map(([month, records]) => [month, records.map(({ day, note }) => note ? note.id : 'day')]))"));
  assert.deepEqual(groups, [["2026-01", ["day", "n"]], ["2025-12", ["m"]]]);
});

test("늦게 도착한 이전 추천과 사용자 응답은 최신 상태를 덮지 않는다", async () => {
  // 변수 의미: 먼저 시작한 추천과 사용자 응답입니다.
  const oldRecommendation = deferred();
  const oldUser = deferred();
  // 변수 의미: 요청 경쟁을 실행할 앱입니다.
  const app = createApp();
  app.context.fetch = (url) => url.startsWith("/api/recommendations") ? oldRecommendation.promise : oldUser.promise;
  // 변수 의미: 이전 상태에서 시작한 비동기 요청입니다.
  const recommendationRequest = app.run("loadRecommendations()");
  const userRequest = app.run("loadUser()");
  app.run("state.explorationMode='planned'; state.plannedLocation={lat:36.32,lng:127.42,label:'대전역'}; state.accessToken='user-b'; state.user={...state.user,nickname:'새 사용자'};");
  oldRecommendation.resolve({ ok: true, json: async () => ({ recommendations: [{ instanceId: "old" }] }) });
  oldUser.resolve({ ok: true, json: async () => ({ user: { nickname: "이전 사용자" } }) });
  await Promise.all([recommendationRequest, userRequest]);
  assert.notEqual(app.run("state.recommendations[0]?.instanceId"), "old");
  assert.equal(app.run("state.user.nickname"), "새 사용자");
});

test("모험 기록 수정은 평면 수첩 PATCH 계약을 보낸다", async () => {
  // 변수 의미: 실제 PATCH 옵션입니다.
  let requestOptions;
  // 변수 의미: 기록 저장을 실행할 앱입니다.
  const app = createApp();
  app.context.fetch = async (_url, options) => {
    // 화면이 열리며 뒤에서 받는 추천 같은 조회는 빼고 저장 요청만 봅니다.
    requestOptions = options.method === "PATCH" ? options : requestOptions;
    return { ok: true, json: async () => ({ note: {} }) };
  };
  app.run("state.notes=[{id:'note-1',entry:{type:'review',title:'제목',body:'이전',rating:4}}]");
  await app.run("saveRecordEntry(state.notes[0], '새 기록')");
  assert.deepEqual(JSON.parse(requestOptions.body), {
    entryType: "review",
    title: "제목",
    body: "새 기록",
    rating: 4,
  });
});

test("도감은 서버 꿈돌이의 실제 해금 상태와 식별자만 사용한다", () => {
  // 변수 의미: 서버 도감 변환을 실행할 앱입니다.
  const app = createApp();
  app.run(`state.ggumdori=[
    {id:'ggumdori_default_1',name:'기본 꿈돌이',themeCategory:'default',unlocked:true,imageRef:'/default.svg'},
    {id:'ggumdori_science_2',name:'플라스크 꿈돌이',themeCategory:'science',unlocked:false,imageRef:'/science.svg'}
  ]; state.badges=[]; state.catalog=buildServerCatalog();`);
  assert.equal(app.run("state.catalog.entries.length"), 2);
  assert.equal(app.run("state.catalog.entries[0].ggumdoriId"), "ggumdori_default_1");
  assert.equal(app.run("state.catalog.entries[0].state"), "earned");
  assert.equal(app.run("state.catalog.entries[1].state"), "locked");
});

test("완료 연출은 서버가 이번에 지급한 보상만 표시한다", () => {
  // 변수 의미: 완료 결과를 대화상자로 변환할 앱입니다.
  const app = createApp();
  app.run("showQuestActionDialog('complete',{instanceId:'q',questTitle:'퀘스트',placeName:'장소'},{ok:true,completion:{earnedXp:50,badges:{earnedBadges:[]},unlockedGgumdori:[]}})");
  assert.equal(app.run("state.actionDialog.reward"), null);
  app.run("showQuestActionDialog('complete',{instanceId:'q',questTitle:'퀘스트',placeName:'장소'},{ok:true,completion:{earnedXp:50,badges:{earnedBadges:[{name:'과학 탐험가',categoryCode:'science',tier:1}]},unlockedGgumdori:[{id:'ggumdori_science_1',name:'안경 꿈돌이',image_ref:'/science.svg'}]}})");
  assert.equal(app.run("state.actionDialog.reward.name"), "과학 탐험가");
  assert.equal(app.run("state.actionDialog.reward.ggumdoriId"), "ggumdori_science_1");
  // 한 번에 여럿을 만나면 첫 캐릭터를 크게 보여 주고 나머지 이름을 함께 알린다.
  app.run("showQuestActionDialog('complete',{instanceId:'q',questTitle:'퀘스트',placeName:'장소'},{ok:true,completion:{earnedXp:50,badges:{earnedBadges:[]},unlockedGgumdori:[{id:'ggumdori_bread_3',name:'빵 꿈돌이 Lv.3'},{id:'ggumdori_winter_lv1',name:'눈사람 꿈돌이'}]}})");
  assert.equal(app.run("state.actionDialog.reward.ggumdoriId"), "ggumdori_bread_3");
  assert.equal(app.run("state.actionDialog.reward.otherNames.join()"), "눈사람 꿈돌이");
});

test("계정 변경 뒤 늦게 온 뱃지 수첩 꿈돌이 응답을 모두 무시한다", async () => {
  const app = createApp();
  const badgeResponse = deferred();
  const noteResponse = deferred();
  const ggumdoriResponse = deferred();
  app.context.fetch = (url) => {
    if (url === "/api/badges") return badgeResponse.promise;
    if (url === "/api/notes") return noteResponse.promise;
    return ggumdoriResponse.promise;
  };
  const requests = [app.run("loadBadges()"), app.run("loadNotes()"), app.run("loadGgumdori()")];
  app.run("state.accessToken='user-b'; state.sessionVersion+=1; state.badges=[{name:'B'}]; state.notes=[{id:'B'}]; state.ggumdori=[{id:'B'}]");
  badgeResponse.resolve({ ok: true, json: async () => ({ badges: [{ name: "A" }] }) });
  noteResponse.resolve({ ok: true, json: async () => ({ notes: [{ id: "A" }] }) });
  ggumdoriResponse.resolve({ ok: true, json: async () => ({ variants: [{ id: "A" }] }) });
  await Promise.all(requests);
  assert.equal(app.run("state.badges[0].name"), "B");
  assert.equal(app.run("state.notes[0].id"), "B");
  assert.equal(app.run("state.ggumdori[0].id"), "B");
});

test("도감은 꿈돌이와 같은 카테고리 단계의 뱃지만 연결한다", () => {
  const app = createApp();
  app.run(`state.ggumdori=[{id:'ggumdori_science_1',name:'안경 꿈돌이',themeCategory:'science',tier:1,unlocked:true,imageRef:'/one.svg'}];
    state.badges=[{name:'과학 입문',category:'science',tier:1,earned:true},{name:'과학 정복',category:'science',tier:3,earned:false}];
    state.catalog=buildServerCatalog();`);
  assert.equal(app.run("state.catalog.entries[0].badgeName"), "과학 입문");
});

test("대표 꿈돌이는 서버 저장 실패 시 기존 선택을 유지한다", async () => {
  const app = createApp();
  app.context.fetch = async () => {
    throw new Error("offline");
  };
  app.run("state.selectedGgumdoriId='ggumdori_default_1'");
  await app.run("setFeaturedGgumdori({state:'earned',ggumdoriId:'ggumdori_science_1'})");
  assert.equal(app.run("state.selectedGgumdoriId"), "ggumdori_default_1");
  assert.match(app.run("state.catalogMessage"), /저장하지 못/);
});

test("OAuth provider 설정을 조회해 미설정 로그인 버튼을 잠근다", async () => {
  // 변수 의미: 로그인 버튼 두 개를 가진 앱입니다.
  const app = createApp();
  const naver = app.element("#naver-login-button");
  const google = app.element("#google-login-button");
  app.context.fetch = async () => ({
    ok: true,
    json: async () => ({ providers: [{ id: "naver", configured: false }, { id: "google", configured: true }] }),
  });
  await app.run("loadAuthProviders()");
  assert.equal(naver.disabled, true);
  assert.equal(google.disabled, false);
});

test("닉네임 저장 실패는 기존 이름과 입력 단계를 유지한다", async () => {
  // 변수 의미: 저장 실패를 주입할 실제 앱입니다.
  const app = createApp();
  app.context.fetch = async () => { throw new Error("offline"); };
  app.run("state.user={nickname:'기존 이름'}; state.nicknameDraft='새 이름'; state.accountStep='nickname'");
  assert.equal(await app.run("saveNickname('새 이름')"), false);
  assert.equal(app.run("state.user.nickname"), "기존 이름");
  await app.run("confirmNickname()");
  assert.equal(app.run("state.accountStep"), "nickname");
  assert.equal(app.run("state.user.nickname"), "기존 이름");
});

test("기록 저장 실패와 이전 계정의 응답은 현재 기록을 바꾸지 않는다", async () => {
  // 변수 의미: 저장 작업을 실행할 앱과 지연 응답입니다.
  const app = createApp();
  const pending = deferred();
  app.run("state.notes=[{id:'note-1',entry:{type:'diary',body:'원본'}}]");
  app.context.fetch = async () => { throw new Error("offline"); };
  await app.run("saveRecordEntry(state.notes[0], '실패한 변경')");
  assert.equal(app.run("state.notes[0].entry.body"), "원본");
  app.context.fetch = () => pending.promise;
  // 변수 의미: 계정 전환 이전에 시작된 저장입니다.
  const saving = app.run("saveRecordEntry(state.notes[0], 'A의 변경')");
  app.run("state.accessToken='user-b'; state.sessionVersion+=1; state.notes=[{id:'B'}]; state.recordMessage='B의 화면'");
  pending.resolve({ ok: true, json: async () => ({ note: { id: "note-1", entry: { body: "A의 변경" } } }) });
  await saving;
  assert.equal(app.run("state.notes[0].id"), "B");
  assert.equal(app.run("state.recordMessage"), "B의 화면");
});

test("인증 안내는 서버에 켜진 확인 방법만 말한다", () => {
  const app = createApp();
  const guide = (type) => app.run(`getVerificationGuide(normalizeRecommendation({ quest: { verificationType: "${type}" } }))`);
  assert.match(guide("receipt_or_sign_photo"), /가게에 도착해서 .*내 위치로 확인해요\. 사진은 내지 않아도 돼요/);
  assert.match(guide("gps"), /장소에서 200m 안에 들어가 .*내 위치로 확인해요/);
  app.run("state.receiptCheckReady = true");
  assert.match(guide("receipt_or_sign_photo"), /영수증을 올리고 .*가게 이름, 결제 시간, 금액/);
  assert.match(guide("gps"), /장소에서 200m 안에 들어가/);
});

test("영수증이 맞으면 확인 서명을 완료 요청에 붙이고, 틀리면 고칠 점을 알려 준다", async () => {
  const app = createApp();
  let reply = { requirementCheck: { checks: [{ passed: false, reason: "store_not_matched" }, { passed: true, reason: "" }] }, receiptProof: "" };
  app.context.fetch = async () => ({ ok: true, json: async () => reply });
  app.run("state.uiLanguage = 'kor'; encodeReceipt = async () => 'AAAA'; readCurrentPosition = async () => ({ coords: { latitude: 36.35, longitude: 127.38, accuracy: 5 } })");
  await app.run("handleReceipt({instanceId:'q'}, {})");
  assert.equal(app.run("state.evidenceUploads.q.status"), "failed");
  assert.match(app.run("state.evidenceUploads.q.message"), /이 장소의 영수증인지/);
  assert.equal((await app.run("buildCompletionBody({instanceId:'q'})")).receiptProof, "");
  reply = { requirementCheck: { checks: [] }, receiptProof: "signed" };
  await app.run("handleReceipt({instanceId:'q'}, {})");
  assert.equal((await app.run("buildCompletionBody({instanceId:'q'})")).receiptProof, "signed");
});

test("가게 이름이 맞은 영수증은 위치를 묻지 않고, 주소만 맞은 영수증은 위치를 묻는다", async () => {
  const app = createApp();
  let matchedBy = "name";
  app.context.fetch = async () => ({ ok: true, json: async () => ({ requirementCheck: { checks: [], matchedBy }, receiptProof: "signed" }) });
  app.run("var asked = 0; encodeReceipt = async () => 'AAAA'; readCurrentPosition = async () => { asked += 1; return { coords: { latitude: 36.35, longitude: 127.38, accuracy: 5 } }; }; state.receiptCheckReady = true; var shop = { instanceId: 'q', questType: 'spend' }");
  await app.run("handleReceipt(shop, {})");
  // 화면을 다시 그리며 미리 받는 위치는 세지 않습니다.
  app.run("asked = 0");
  const body = await app.run("buildCompletionBody(shop)");
  assert.deepEqual([body.receiptProof, body.latitude, app.run("asked")], ["signed", undefined, 0]);
  matchedBy = "address";
  await app.run("handleReceipt(shop, {})");
  assert.match(app.run("getEvidenceStatusText(state.evidenceUploads.q, true)"), /500m 안에서/);
  assert.equal((await app.run("buildCompletionBody(shop)")).latitude, 36.35);
});

test("심사용 계정은 위치를 묻지 않고 완료를 요청한다", async () => {
  const app = createApp();
  app.run("var asked = 0; readCurrentPosition = async () => { asked += 1; throw new Error('위치'); }; state.user = { ...state.user, isReviewAccount: true }");
  const body = await app.run("buildCompletionBody({instanceId:'q'})");
  assert.equal(app.run("asked"), 0);
  assert.equal("latitude" in body, false);
});

test("심사용 계정에는 취향 조사와 화면 안내 대신 심사 둘러보기를 한 번만 띄운다", () => {
  const app = createApp();
  app.run(`var opened = [], shown = [], saved = {}; readStorageValue = (key) => saved[key] || ""; writeStorageValue = (key, value) => { saved[key] = value; };
    select = () => document.createElement("div");
    openReviewGuide = () => opened.push("guide"); openTasteSurvey = () => opened.push("survey"); viewTour.start = (id) => shown.push(id);
    state.areViewsOpen = true; state.accessToken = "token"; state.userLoadState = "ready";
    state.user = { ...state.user, id: "review-a", isReviewAccount: true }; continueFirstVisit();`);
  assert.deepEqual([...app.run("opened")], ["guide"]);
  app.run("hideReviewGuide(); continueFirstVisit();");
  assert.deepEqual([...app.run("opened")], ["guide"]);
  assert.equal(app.run("shown.length"), 0);
  // 보통 계정에는 뜨지 않습니다.
  app.run("state.user = { ...state.user, id: 'usr_a', isReviewAccount: false }; continueFirstVisit();");
  assert.deepEqual([...app.run("opened")], ["guide", "survey"]);
});

test("심사 둘러보기의 단추는 모두 여는 화면이 있다", () => {
  const app = createApp();
  app.run(`var opened = []; select = () => document.createElement("div"); state.recommendations = [];
    setActiveView = openQuestSegment = openPlanSheet = openRecordSheet = (...args) => opened.push(args);
    setExplorationMode = () => {}; handleUiLanguageChange = async () => opened.push("english");`);
  REVIEW_STEPS.flatMap(({ actions }) => actions).forEach(({ id }) => {
    app.run(`opened = []; openReviewStep(${JSON.stringify(id)})`);
    assert.ok(app.run("opened.length") > 0, id);
  });
});

test("처음으로 되돌릴 때 로그인은 남기고 다른 기록만 지운다", () => {
  const values = { "questbook:a": "1", "questbook:token": "2", "other": "3" };
  const storage = Object.defineProperties({ ...values }, {
    removeItem: { value(key) { delete this[key]; } },
  });
  deviceData.eraseDeviceData([storage], ["questbook:token"]);
  assert.deepEqual(Object.keys(storage), ["questbook:token", "other"]);
});

test("사진 URL 발급 중 계정이 바뀌면 업로드와 OCR을 시작하지 않는다", async () => {
  // 변수 의미: 업로드 경계를 제어할 앱과 지연 응답입니다.
  const app = createApp();
  const pending = deferred();
  app.context.fetch = () => pending.promise;
  app.run("var uploads=0; uploadEvidenceFile=async()=>{uploads+=1;}; state.evidenceUploads={}");
  // 변수 의미: 이전 계정에서 시작된 사진 처리입니다.
  const uploading = app.run("handleQuestEvidenceUpload({instanceId:'q',verificationType:'photo'}, {name:'test.jpg',type:'image/jpeg',size:12})");
  app.run("state.accessToken='user-b'; state.sessionVersion+=1; state.evidenceUploads={}");
  pending.resolve({ ok: true, json: async () => ({ url: "/upload", objectKey: "A/photo", maxUploadBytes: 100 }) });
  await uploading;
  assert.equal(app.run("uploads"), 0);
  assert.equal(app.run("Object.keys(state.evidenceUploads).length"), 0);
});

test("이전 세션의 401은 다시 로그인한 같은 토큰의 세션도 만료시키지 않는다", async () => {
  // 변수 의미: 인증 오류의 도착 시점을 제어할 앱과 응답입니다.
  const app = createApp();
  const pending = deferred();
  app.context.fetch = () => pending.promise;
  // 변수 의미: 재로그인 전에 시작한 API 요청입니다.
  const request = app.run("fetchJson('/api/me')");
  app.run("state.sessionVersion+=1");
  pending.resolve({ ok: false, status: 401, clone: () => ({ json: async () => ({}) }) });
  await assert.rejects(request);
  assert.equal(app.run("state.accessToken"), "user-a");
});

test("초기 로드 도중 계정이 바뀌면 첫 방문 안내와 도감 조회를 이어 가지 않는다", async () => {
  // 변수 의미: 초기 조회를 멈출 Promise와 실제 앱입니다.
  const app = createApp();
  const pending = deferred();
  app.context.initialPending = pending.promise;
  app.run("loadHealth=()=>initialPending; loadUser=loadBadges=loadNotes=loadGgumdori=loadMapConfig=loadAuthProviders=async()=>{}; var laterSteps=0; loadRecommendations=async()=>{}; continueFirstVisit=loadEvents=loadCatalog=()=>{laterSteps+=1;}");
  // 변수 의미: 이전 계정의 초기 로드입니다.
  const loading = app.run("loadInitialData()");
  app.run("state.accessToken='user-b'; state.sessionVersion+=1");
  pending.resolve();
  await loading;
  assert.equal(app.run("laterSteps"), 0);
});

test("모드를 왕복해도 현위치와 카테고리 선택은 복원된다", async () => {
  // 변수 의미: 모드 전환 후 네트워크만 생략한 앱입니다.
  const app = createApp();
  app.run("loadRecommendations=async()=>{}; state.location={lat:36.35,lng:127.38}; state.selectedCategories=['market']; state.explorationMode='current'");
  app.run("setExplorationMode('planned'); state.selectedCategories=['science', 'bread']; state.plannedLocation={lat:36.37,lng:127.37}; setExplorationMode('current')");
  assert.equal(app.run("state.selectedCategories.join()"), "market");
  assert.equal(app.run("state.location.lat"), 36.35);
  app.run("setExplorationMode('planned')");
  assert.equal(app.run("state.selectedCategories.join()"), "science,bread");
  assert.equal(app.run("state.plannedLocation.lat"), 36.37);
});

test("GPS 대기 중 계정이 바뀌면 완료 요청과 위치 변경을 하지 않는다", async () => {
  // 변수 의미: GPS 응답을 지연시킬 앱과 Promise입니다.
  const app = createApp();
  const pending = deferred();
  app.context.gpsPending = pending.promise;
  app.run("readCurrentPosition=()=>gpsPending; state.location={lat:36.35,lng:127.38}");
  // 변수 의미: 실제 완료 본문 생성 경로입니다.
  const completion = app.run("buildCompletionBody({instanceId:'q'})");
  app.run("state.accessToken='user-b'; state.sessionVersion+=1");
  pending.resolve({ coords: { latitude: 37.5, longitude: 127.0, accuracy: 5 } });
  await assert.rejects(completion, /session changed/);
  assert.equal(app.run("state.location.lat"), 36.35);
});

test("실제 등록된 Escape 처리기는 맨 위에 열린 창을 닫는다", () => {
  // 변수 의미: 실제 이벤트 바인딩에서 등록한 콜백 목록과 앱입니다.
  const app = createApp();
  const listeners = {};
  app.context.window.addEventListener = (type, callback) => { listeners[type] = callback; };
  app.context.document.addEventListener = () => {};
  app.run("var topClosed=false; overlayStack={closeTop:()=>{topClosed=true;}}; bindEvents()");
  listeners.keydown({ key: "Escape" });
  assert.equal(app.run("topClosed"), true);
});

test("관광지 조회는 중첩된 실제 장소명과 계획 좌표를 보존한다", async () => {
  // 변수 의미: 기존 API의 관광지 응답을 제공할 앱입니다.
  const app = createApp();
  app.context.fetch = async () => ({ ok: true, json: async () => ({ recommendations: [{
    place: { title: "국립중앙과학관", categoryCode: "science", latitude: 36.37, longitude: 127.37 },
  }] }) });
  await app.run("loadAttractions()");
  assert.equal(app.run("state.attractions[0].placeName"), "국립중앙과학관");
  assert.equal(app.run("state.attractions[0].lat"), 36.37);
  assert.equal(app.run("state.attractions[0].category"), "science");
});

test("정상 빈 추천은 지도 마커와 선택 장소에도 예시 퀘스트를 만들지 않는다", () => {
  // 변수 의미: 실제 지도 렌더러의 DOM 경계를 제공할 앱입니다.
  const app = createApp();
  app.element("#quest-map");
  const cards = app.element("#home-recommendation-list");
  app.run("state.recommendations=[]; state.recommendationState='ready'; var markerCount=-1; renderMockMapView=(_canvas,places)=>{markerCount=places.length;}; actualRenderMapView(); actualRenderHomeRecommendations()");
  assert.equal(app.run("markerCount"), 0);
  assert.equal(app.run("state.selectedMapInstanceId"), "");
  assert.equal(cards.children.length, 1);
  const [note, button] = cards.children[0].children;
  assert.match(note.textContent, /추천 퀘스트가 없어요/);
  assert.equal(button.textContent, "대전역 둘레에서 찾기");
});

test("서버가 시장으로 묶은 밥집·카페·숙소도 지도에서 제 그림을 쓴다", () => {
  // 변수 의미: 실제 추천 응답 형식을 정규화할 앱입니다.
  const app = createApp();
  app.context.items = [
    ["훈불", "market", "food", "food"], ["어느 카페", "market", "cafe", "food"],
    ["유성 호텔", "downtown", "stay", "downtown"], ["중앙시장", "market", "market", "market"],
    ["은행동 스카이로드", "downtown", "", "downtown"],
  ].map(([title, categoryCode, placeKind, rewardCategory]) => ({
    place: { title, categoryCode, placeKind, latitude: 36.3, longitude: 127.4 }, quest: { rewardCategory },
  }));
  app.run("var normalized=items.map(normalizeRecommendation)");
  assert.equal(app.run("normalized.map(getPlaceArtName).join()"), "food,cafe,stay,market,heritage");
  assert.equal(app.run("normalized.map((item)=>item.category).join()"), "noodle,noodle,stay,market,heritage");
  // 퀘스트가 아직 없는 관광지도 서버 카테고리 대신 장소 종류로 분류합니다.
  assert.equal(app.run("normalizeRecommendation({place:{categoryCode:'market',placeKind:'food'}}).category"), "noodle");
});

test("지도 핀·목록 아이콘·뱃지 그림이 모두 파일로 있다", () => {
  const app = createApp();
  // 변수 의미: 앱이 만들 수 있는 모든 그림 이름입니다.
  const names = app.run("[...Object.entries(CATEGORY_ART).filter(([key])=>key!=='all').map(([,art])=>art),...Object.values(PLACE_KINDS).map((kind)=>kind.art),'default'].join()").split(",");
  names.forEach((name) => ["marker", "icon"].forEach((shape) => {
    assert.match(readFileSync(new URL(`../public/assets/markers/${shape}-${name}.svg`, import.meta.url), "utf8"), /^<svg/);
  }));
  assert.equal(app.run("getPlaceArtName({category:'all'})"), "default");
  // 고르기 단추와 안내 그림도 코드에 적힌 이름마다 파일이 있어야 빈칸이 되지 않습니다.
  app.run("CATEGORY_ORDER").forEach((category) => {
    assert.ok(existsSync(new URL(`../public/assets/markers/icon-${pictures.CATEGORY_ART[category]}.svg`, import.meta.url)), category);
  });
  const code = ["app.js", "today-route.js", "tourist-tools.js"]
    .map((name) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8")).join("");
  const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const signs = [
    ...[...code.matchAll(/create(?:Sign|Fact)\("([\w-]+)"/g)].map(([, name]) => name),
    ...[...page.matchAll(/\/signs\/([\w-]+)\.svg/g)].map(([, name]) => name),
    ...app.run("[...Object.values(REACH_SIGNS),...Object.keys(ENVIRONMENT_LABELS)].join()").split(","),
  ];
  assert.ok(signs.length > 20);
  signs.forEach((name) => assert.ok(existsSync(new URL(`../public/assets/signs/${name}.svg`, import.meta.url)), name));
  app.run("state.ggumdori=[{id:'a',themeCategory:'food',tier:2,unlocked:false,badgeImageRef:'/assets/badge/badge_food_lv2_64.png'}]; state.badges=[]");
  assert.equal(app.run("buildServerCatalog().entries[0].badgeImageRef"), "/assets/badge/badge_food_locked_64.png");
});

test("처음 로그인한 계정에만 취향을 묻고, 닉네임을 정하는 동안에는 기다린다", () => {
  const app = createApp();
  app.run("renderTasteSurvey = () => {}; state.areViewsOpen = false; state.userLoadState = 'ready';");
  app.run("continueFirstVisit()");
  assert.equal(app.run("state.tasteSurvey"), null);
  app.run("state.areViewsOpen = true; continueFirstVisit()");
  assert.equal(app.run("state.tasteSurvey.isFirst"), true);
  app.run("state.tasteSurvey = null; state.preference.isConfigured = true; continueFirstVisit()");
  assert.equal(app.run("state.tasteSurvey"), null);
});

test("취향 조사를 마치면 답을 저장한 뒤에 고른 시간의 코스를 연다", async () => {
  const calls = [];
  const app = createApp();
  app.context.fetch = async (url, options = {}) => {
    calls.push({ url, body: options.body });
    return { ok: true, json: async () => (url === "/api/me/preferences"
      ? { preference: { categories: ["science"], pace: "여유롭게", isConfigured: true } }
      : { recommendations: [], stops: [] }) };
  };
  app.run("renderTasteSurvey = renderCourseSheet = () => {}; state.userLoadState = 'ready'; openTasteSurvey();");
  await app.run("saveTasteSurvey({ categories: ['science'], pace: '여유롭게' }, 120)");
  assert.equal(calls[0].url, "/api/me/preferences");
  assert.deepEqual(JSON.parse(calls[0].body), { categories: ["science"], pace: "여유롭게" });
  assert.match(calls[1].url, /^\/api\/courses\?.*minutes=120/);
  assert.equal(app.run("state.tasteSurvey"), null);
  assert.equal(app.run("state.preference.pace"), "여유롭게");
});

test("답을 저장하지 못하면 고른 답을 둔 채 알리고, 코스를 열지 않는다", async () => {
  const app = createApp();
  app.context.fetch = async () => { throw new Error("offline"); };
  app.run("renderTasteSurvey = () => {}; openTasteSurvey(); state.tasteSurvey.styles = ['nature'];");
  await app.run("saveTasteSurvey({ categories: ['nature'], pace: '보통' }, 240)");
  assert.equal(app.run("state.tasteSurvey.styles[0]"), "nature");
  assert.notEqual(app.run("state.tasteSurvey.error"), "");
  assert.equal(app.run("state.courseSheet"), null);
  // 또 실패하면 붙잡아 두지 않고, 고른 답으로 코스를 엽니다.
  app.run("renderCourseSheet = () => {};");
  await app.run("saveTasteSurvey({ categories: ['nature'], pace: '보통' }, 240)");
  assert.equal(app.run("state.tasteSurvey"), null);
  assert.notEqual(app.run("state.courseSheet"), null);
  assert.equal(app.run("state.preference.categories.join()"), "nature");
});

test("추천을 새로 받아도 취향 조사를 다시 띄우지 않는다", () => {
  const app = createApp();
  app.run("renderTasteSurvey = maybeShowViewTutorial = () => {}; state.userLoadState = 'ready'; state.areViewsOpen = true; continueFirstVisit();");
  assert.notEqual(app.run("state.tasteSurvey"), null);
  app.run("closeTasteSurvey(); continueFirstVisit();");
  assert.equal(app.run("state.tasteSurvey"), null);
});

test("좌표를 모르는 장소를 내 위치나 0,0에 두지 않는다", () => {
  const app = createApp();
  assert.equal(app.run("Number.isNaN(normalizeRecommendation({ latitude: null, longitude: null }).placeLatitude)"), true);
  assert.equal(app.run("normalizeRecommendation({ place: { latitude: 36.3, longitude: 127.4 } }).placeLatitude"), 36.3);
});

test("기기 시계가 빨라도 서버 시계로 로그인 만료를 가린다", () => {
  const app = createApp();
  const token = `a.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 3600 })).toString("base64")}.b`;
  Object.assign(app.context, { token, atob });
  const saved = new Map();
  app.context.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) };
  app.run("isAccessTokenExpired = actualTokenCheck");
  assert.equal(app.run("isAccessTokenExpired(token)"), true);
  app.context.reply = { headers: new Headers({ Date: new Date(Date.now() - 86400000).toUTCString() }) };
  app.run("rememberClockGap(reply)");
  assert.equal(app.run("isAccessTokenExpired(token)"), false);
});

test("고른 스타일을 6개 관심사로 바꾸고, 이동과 배려 답을 함께 저장한다", () => {
  const app = createApp();
  app.run("renderTasteSurvey = () => {}; openTasteSurvey(); Object.assign(state.tasteSurvey, { styles: ['food', 'cafe', 'spa'], transport: 'car', maxTravelMinutes: 30, ageGroup: 'senior', needs: ['knee'], healthConsent: true });");
  assert.deepEqual(JSON.parse(app.run("JSON.stringify(getTasteAnswers(state.tasteSurvey))")), {
    categories: ["market", "mobility"],
    traveler: { styles: ["food", "cafe", "spa"], transport: "car", maxTravelMinutes: 30, ageGroup: "senior", needs: ["knee"], healthConsent: true },
  });
  // 자세한 스타일을 묻기 전에 답한 계정은 관심사에 속한 스타일을 모두 골라 둡니다.
  app.run("state.preference = { categories: ['science'], pace: '보통', isConfigured: true, traveler: {} }; openTasteSurvey();");
  assert.equal(app.run("state.tasteSurvey.styles.join()"), "science");
});

test("1박 이상이면 날마다 코스를 받고, 앞날에 간 곳을 다음 날에서 뺀다", async () => {
  const calls = [];
  const app = createApp();
  app.context.fetch = async (url) => {
    calls.push(new URL(url, "http://local").searchParams);
    const id = `place-${calls.length}`;
    return { ok: true, json: async () => ({
      startHour: 10, startsTomorrow: false,
      stops: [{ slot: "meal", arrivalMinutes: 120, stayMinutes: 60, place: { contentId: id, title: id, latitude: 36.3, longitude: 127.4 }, quest: { id, instanceId: id, title: id } }],
    }) };
  };
  app.run("renderCourseSheet = () => {}; ensureSessionReady = () => true;");
  await app.run("openCourseSheet(1440, '2099-12-31')");
  assert.deepEqual(calls.map((query) => query.get("date")), ["2099-12-31", "2100-01-01", "2100-01-02"]);
  assert.deepEqual(calls.map((query) => query.get("minutes")), ["480", "480", "480"]);
  assert.deepEqual(calls.map((query) => query.get("exclude")), [null, "place-1", "place-1,place-2"]);
  assert.equal(app.run("state.courseSheet.status"), "ready");
  assert.equal(app.run("state.courseSheet.times[0]"), "12:00");
});

test("다시 고르다가 닫으면 저장된 취향을 지우지 않는다", async () => {
  const app = createApp();
  let requests = 0;
  app.context.fetch = async () => { requests += 1; return { ok: true, json: async () => ({}) }; };
  app.run("renderTasteSurvey = () => {}; state.preference = { categories: ['nature'], pace: '보통', isConfigured: true }; openTasteSurvey();");
  await app.run("skipTasteSurvey()");
  assert.equal(requests, 0);
  assert.equal(app.run("state.preference.categories[0]"), "nature");
});

test("코스를 담으면 쉬는 시간은 그다음 장소 앞에 들어가고, 다시 담아도 늘지 않는다", () => {
  const app = createApp();
  const run = (plans) => JSON.parse(app.run(`JSON.stringify(createCoursePlanItems({ dateKey: "2099-12-31", stops: [
    { quest: { instanceId: "a", placeName: "가", category: "noodle" }, leg: { slot: "meal", stayMinutes: 50, restBeforeMinutes: 0 } },
    { quest: { instanceId: "b", placeName: "나", category: "nature" }, leg: { slot: "", stayMinutes: 40, restBeforeMinutes: 15 } },
  ] }, ${JSON.stringify(plans)}))`));
  const items = run({});
  assert.deepEqual(items.map((item) => [item.placeName, item.slot, item.estimatedMinutes]), [["가", "meal", 50], ["", "rest", 15], ["나", "", 40]]);
  assert.deepEqual(run({ "2099-12-31": { items, note: "" } }), []);
});

test("추천을 새로 받지 못하면 받아 둔 목록을 남기고, 예시 퀘스트로 바꾸지 않는다", async () => {
  const app = createApp();
  app.run("state.recommendations = [{ instanceId: 'real-1', category: 'nature' }];");
  app.context.fetch = async () => { throw new TypeError("Failed to fetch"); };
  await app.run("loadRecommendations()");
  assert.equal(app.run("state.recommendations.map((item) => item.instanceId).join()"), "real-1");
  assert.equal(app.run("state.recommendationState"), "failed");
  app.run("state.recommendations = [];");
  await app.run("loadRecommendations()");
  assert.equal(app.run("state.recommendations.length"), 0);
});

test("완료에 실패하면 권한, 신호, 연결 문제를 나눠 알린다", () => {
  const app = createApp();
  const say = (code) => app.run(`getRequestFailureMessage(${code}, "complete")`);
  assert.match(say("{ code: 1 }"), /위치를 켜야/);
  assert.match(say("{ code: 3 }"), /하늘이 보이는 곳/);
  assert.match(say("{ name: 'TypeError', message: 'Failed to fetch' }"), /인터넷 연결/);
  assert.match(say("{ name: 'ApiError', status: 500 }"), /완료 인증을 처리하지 못했어요/);
});

test("추천이 바뀌어도 코스에서 고른 퀘스트와 보던 상세를 찾는다", () => {
  const app = createApp();
  app.run("state.recommendations = []; state.courseSheet = { days: [{ stops: [{ quest: { instanceId: 'in-course' } }] }] };");
  assert.equal(app.run("findQuest('in-course').instanceId"), "in-course");
  app.run("state.openedQuest = { instanceId: 'opened' };");
  assert.equal(app.run("findQuest('opened').instanceId"), "opened");
  assert.equal(app.run("findQuest('none')"), null);
});

/**
 * 입력: 처음 들어 있을 값.
 * 출력: 브라우저 저장소처럼 쓰는 객체.
 * 역할: 앱이 남기고 지우는 값을 그대로 확인합니다.
 * 호출 예시: app.context.localStorage = createStorage({ token: "a" });
 */
function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: (key) => { values.delete(key); },
  };
}

test("계정 연결을 취소하면 쓰던 체험 계정으로 돌아온다", async () => {
  const app = createApp();
  app.context.localStorage = createStorage();
  app.context.sessionStorage = createStorage();
  app.run(`
    writeStorageValue(ACCESS_TOKEN_KEY, "user-a");
    state.user.accountType = "demo";
    state.authProviders.naver = true;
    handleOAuthLogin = async () => { writeSessionValue(OAUTH_NONCE_KEY, "nonce"); };
    setConsentPanelVisible = () => {};
  `);
  await app.run("startAccountLink('naver')");
  // 제공자 화면에 다녀오면 앱이 새로 열리고, 주소에 취소했다는 표시가 붙습니다.
  app.context.window.location.hash = "#oauth_error=access_denied";
  app.run("consumeOAuthRedirect()");
  assert.equal(app.run("state.accessToken"), "user-a");
  assert.equal(app.run("readStorageValue(ACCESS_TOKEN_KEY)"), "user-a");
  assert.equal(app.run("state.accountLinkState"), "failed");
});

test("이 브라우저에서 시작하지 않은 로그인 오류 주소는 로그인을 풀지 않는다", () => {
  const app = createApp();
  app.context.localStorage = createStorage();
  app.context.sessionStorage = createStorage();
  app.run("writeStorageValue(ACCESS_TOKEN_KEY, 'user-a')");
  app.context.window.location.hash = "#oauth_error=access_denied";
  app.run("consumeOAuthRedirect()");
  assert.equal(app.run("state.accessToken"), "user-a");
  assert.equal(app.run("readStorageValue(ACCESS_TOKEN_KEY)"), "user-a");
});

test("로그아웃하면 토큰과 앞사람의 기록을 화면과 기기에서 지운다", () => {
  const app = createApp();
  app.context.localStorage = createStorage();
  app.context.sessionStorage = createStorage();
  app.run(`
    writeStorageValue(ACCESS_TOKEN_KEY, "user-a");
    writeStorageValue(GUEST_TOKEN_KEY, "user-a");
    state.notes = [{ id: "n1" }];
    state.notePhotos = { n1: "blob:1" };
    guideTalk.forget = () => {};
    ensureSessionReady = setConsentPanelVisible = setActiveView = renderAccountStep = resetLoggedOutNavigation = () => {};
    handleLogout();
  `);
  assert.equal(app.run("state.accessToken"), "");
  assert.equal(app.run("state.notes.length + Object.keys(state.notePhotos).length"), 0);
  assert.equal(app.run("readStorageValue(ACCESS_TOKEN_KEY)"), null);
  assert.equal(app.run("readStorageValue(GUEST_TOKEN_KEY)"), null);
});
