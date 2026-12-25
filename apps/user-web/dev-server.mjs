// 백엔드 없이 user-web 을 브라우저에서 확인하기 위한 개발 전용 정적 서버입니다.
// infra/nginx/questbook-baseline.conf 와 같은 경로 매핑을 씁니다.
//   root      -> apps/user-web/public
//   /src/     -> apps/user-web/src/
//   /assets/  -> apps/user-web/public/assets/
//
// 실행:  node apps/user-web/dev-server.mjs
//        ACCOUNT_TYPE=social node apps/user-web/dev-server.mjs   (소셜 계정 화면 확인)
//        WEATHER=none|fail    node apps/user-web/dev-server.mjs   (예보 미제공·실패 확인)
//        RECS=none            node apps/user-web/dev-server.mjs   (추천을 받지 못할 때 확인)
//
// 여기의 목 응답은 화면 확인용입니다. 실제 계약은 services/ 의 API 가 정본입니다.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EXAMPLE_RECOMMENDATIONS } from "./src/example-data.js";

// 이 파일이 있는 apps/user-web 디렉터리입니다. 어느 위치에서 실행해도 동작합니다.
const APP = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(APP, "public");
const SRC_DIR = path.join(APP, "src");
const PORT = Number(process.env.PORT || 4173);

// 계정 흐름 확인용 목 사용자입니다. ACCOUNT_TYPE 로 게스트/소셜을 바꿔 실행합니다.
const MOCK = {
  nickname: "대전 탐험가",
  accountType: process.env.ACCOUNT_TYPE || "guest",
  email: process.env.ACCOUNT_TYPE === "social" ? "explorer@example.com" : "",
  provider: process.env.ACCOUNT_TYPE === "social" ? "naver" : "",
};

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
};

function resolveFile(urlPath) {
  // 쿼리스트링을 떼어낸 경로입니다.
  const clean = decodeURIComponent(urlPath.split("?")[0]);

  if (clean.startsWith("/src/")) {
    return path.join(SRC_DIR, clean.slice("/src/".length));
  }
  if (clean === "/" || clean === "") {
    return path.join(PUBLIC_DIR, "index.html");
  }
  return path.join(PUBLIC_DIR, clean);
}

http
  .createServer((req, res) => {
    // 계정 흐름만 확인할 수 있게 최소한의 목 API 를 둡니다. 나머지는 503 으로 폴백시킵니다.
    if (req.url.startsWith("/api/")) {
      const apiPath = req.url.split("?")[0];
      const json = (code, body) => {
        res.writeHead(code, { "Content-Type": "application/json" });
        res.end(JSON.stringify(body));
      };
      // 앱이 만료 시각을 읽으므로 토큰 모양을 갖춥니다. 서명이 없어 실제 서버에서는 쓸 수 없습니다.
      const mockToken = ["{}", JSON.stringify({ sub: "guest_dev-server", exp: Math.floor(Date.now() / 1000) + 86_400 }), "mock"]
        .map((part) => Buffer.from(part).toString("base64url")).join(".");
      if (apiPath === "/api/health") return json(200, { ok: true });
      if (apiPath === "/api/auth/demo-login") return json(200, { accessToken: mockToken, guestId: "guest_dev-server" });
      // 아이디 로그인 목업입니다. 비밀번호가 wrong으로 시작하면 틀린 것으로 답합니다.
      if (["/api/auth/login", "/api/auth/signup"].includes(apiPath)) {
        let raw = "";
        req.on("data", (d) => (raw += d));
        req.on("end", () => {
          const { loginId, password } = JSON.parse(raw);
          if (password.startsWith("wrong")) return json(200, { ok: false, reason: "invalid_credentials" });
          MOCK.accountType = "member";
          MOCK.loginId = loginId;
          json(200, { ok: true, accessToken: mockToken, user: { nickname: apiPath.endsWith("signup") ? "꼬마 탐험가" : MOCK.nickname, loginId } });
        });
        return;
      }
      // 퀘스트를 시작하고 포기하는 목업입니다. 완료는 위치를 확인해야 하므로 두지 않습니다.
      if (/^\/api\/quests\/[^/]+\/accept$/.test(apiPath)) return json(200, { status: "accepted" });
      if (/^\/api\/quests\/[^/]+\/abandon$/.test(apiPath)) return json(200, { ok: true, status: "recommended" });
      if (apiPath === "/api/me" && req.method === "GET")
        return json(200, {
          nickname: MOCK.nickname,
          accountType: MOCK.accountType,
          loginId: MOCK.loginId,
          email: MOCK.email,
          provider: MOCK.provider,
          currentLevel: 3,
          xp: 1240,
          nextLevelXp: 1800,
        });
      if (apiPath === "/api/me/nickname") {
        let raw = "";
        req.on("data", (d) => (raw += d));
        req.on("end", () => {
          try { MOCK.nickname = JSON.parse(raw).nickname || MOCK.nickname; } catch {}
          // 실제 서버(services/app-api)의 /api/me/nickname은 { user: {...} } 형태로
          // 갱신된 사용자 프로필 전체를 돌려준다. app.js의 saveNickname()이
          // payload.user.nickname을 읽으므로 목업도 같은 모양이어야 한다.
          json(200, {
            user: {
              nickname: MOCK.nickname,
              accountType: MOCK.accountType,
              email: MOCK.email,
              provider: MOCK.provider,
              currentLevel: 3,
              xp: 1240,
              nextLevelXp: 1800,
            },
          });
        });
        return;
      }
      // 날씨 목업입니다. WEATHER=none 이면 예보 미제공, WEATHER=fail 이면 실패를 흉내냅니다.
      if (apiPath === "/api/weather") {
        if (process.env.WEATHER === "fail") return json(500, { ok: false });
        if (process.env.WEATHER === "none") return json(200, { outOfRange: true });
        // WEATHER=rain 이면 비 예보를 흉내내 실내 퀘스트가 먼저 나오는지 봅니다.
        if (process.env.WEATHER === "rain") {
          return json(200, {
            temperatureC: 19,
            precipitationProbability: 80,
            condition: "비",
            situation: "rain",
            outdoorNote: "비 소식이 있어요. 우산을 꼭 챙기세요.",
            hourly: [{ time: "15시", temperatureC: 19, pop: 80 }],
          });
        }
        return json(200, {
          situation: "clear",
          temperatureC: 21.4,
          precipitationProbability: 20,
          condition: "구름 조금",
          outdoorNote: "오후에 바람이 조금 불어요. 겉옷을 챙기면 좋아요.",
          hourly: [
            { time: "09시", temperatureC: 17, pop: 10 },
            { time: "12시", temperatureC: 21, pop: 20 },
            { time: "15시", temperatureC: 23, pop: 30 },
            { time: "18시", temperatureC: 20, pop: 40 },
            { time: "21시", temperatureC: 16, pop: 10 },
          ],
        });
      }
      // 축제·행사 목업입니다. EVENTS=none 이면 알릴 행사가 없는 때를 흉내냅니다. 실제 행사가 아닙니다.
      if (apiPath === "/api/events") {
        const day = (offset) => new Date(Date.now() + (9 * 60 + offset * 24 * 60) * 60000).toISOString().slice(0, 10);
        const event = (id, title, start, end, imageUrl = "") => ({ place: {
          contentId: id, title, titleKo: title, address: "대전광역시 중구 중앙로 101", contentTypeId: "15", placeKind: "festival",
          categoryCode: "festival", latitude: 36.3277, longitude: 127.4273, imageUrl, eventStart: day(start), eventEnd: day(end),
        } });
        return json(200, { today: day(0), recommendations: process.env.EVENTS === "none" ? [] : [
          event("mock-event-1", "목업 야시장", -20, 8, "/assets/splash/start-screen.png"),
          event("mock-event-2", "목업 빛 축제", 1, 1),
          event("mock-event-3", "목업 불꽃 축제", 8, 9),
        ], cityEvents: process.env.EVENTS === "none" ? [] : [
          { id: "1", title: "목업 누리집 축제", kind: "축제", eventStart: day(8), eventEnd: day(9), venue: "목업 박물관", url: "https://daejeontour.co.kr/festival_djt" },
          { id: "2", title: "목업 음악회", kind: "공연", eventStart: day(0), eventEnd: day(0), venue: "목업 공연장", url: "https://daejeontour.co.kr/festival_djt" },
        ] });
      }
      // 추천 목업입니다. 미리보기용 예시 퀘스트를 그대로 냅니다. RECS=none 이면 추천을 받지 못하는 서버를 흉내냅니다.
      if (apiPath === "/api/recommendations" && process.env.RECS !== "none") {
        return json(200, { cache: { sourceStatus: "live" }, recommendations: EXAMPLE_RECOMMENDATIONS });
      }
      // 반나절 코스 목업입니다. 실제 서버의 /api/courses 와 같은 모양입니다.
      if (apiPath === "/api/courses") {
        const stop = (id, title, address, walk, stay) => ({
          travelMode: "walk",
          travelMinutes: walk,
          distanceMeters: walk * 60,
          stayMinutes: stay,
          weatherFit: "good",
          quest: { instanceId: `mock-${id}`, title: `${title} 둘러보기`, categoryCode: "downtown", rewardXp: 40, estimatedMinutes: stay },
          place: { contentId: id, title, titleKo: title, address, environment: "indoor", latitude: 36.3277, longitude: 127.4273 },
        });
        return json(200, {
          totalMinutes: 95,
          rewardXp: 80,
          situation: "clear",
          stops: [
            stop("mock-bakery", "성심당 본점", "대전광역시 중구 대종로480번길 15", 10, 30),
            stop("mock-museum", "대전근현대사전시관", "대전광역시 중구 중앙로 101", 10, 45),
          ],
        });
      }
      // 한산한 날 목업입니다. 오늘부터 7일을 냅니다.
      if (/^\/api\/places\/[^/]+\/crowd$/.test(apiPath)) {
        const days = [82, 75, 31, 48, 55, 66, 90].map((rate, offset) => ({
          date: new Date(Date.now() + (9 * 60 + offset * 24 * 60) * 60000).toISOString().slice(0, 10),
          rate,
          level: rate < 40 ? "quiet" : rate >= 70 ? "busy" : "normal",
        }));
        return json(200, { available: true, days, quietestDate: days[2].date });
      }
      // 장소 사진 목업입니다. PHOTOS=none 이면 대표 사진만 있는 장소를 흉내냅니다.
      if (/^\/api\/places\/[^/]+\/photos$/.test(apiPath)) {
        return json(200, {
          photos: process.env.PHOTOS === "none" ? [] : [
            { url: "/assets/splash/start-screen.png", credit: "한국관광공사", keepWhole: false },
            { url: "/assets/splash/start-screen.png?tall", credit: "한국관광공사", keepWhole: true },
            { url: "/assets/splash/start-screen.png?credit", credit: "한국관광공사 김목업", keepWhole: false },
            { url: "/assets/mock-photo-missing.jpg", credit: "한국관광공사", keepWhole: false },
          ],
        });
      }
      // 네이버 블로그 후기 목업입니다. REVIEWS=none 이면 키가 없는 서버를 흉내냅니다.
      if (/^\/api\/places\/[^/]+\/reviews$/.test(apiPath)) {
        if (process.env.REVIEWS === "none") return json(200, { available: false, reason: "not_configured", items: [] });
        const name = new URL(req.url, "http://localhost").searchParams.get("name");
        return json(200, {
          available: true,
          reason: "",
          items: ["주말에 다녀온 후기", "아이와 함께 가기 좋은 곳", "사진 찍기 좋은 시간대"].map((title, index) => ({
            title: `${name} ${title}`,
            snippet: "목업 글입니다. 실제 서버에서는 블로그 요약이 이 자리에 두세 줄로 나옵니다.",
            url: `https://blog.naver.com/mock/${index}`,
            bloggerName: `목업 블로그 ${index + 1}`,
            postedOn: `2026-12-0${index + 1}`,
          })),
        });
      }
      // 유튜브 쇼츠 목업입니다. SHORTS=none 이면 키가 없는 서버를 흉내냅니다. 영상 ID는 실제가 아닙니다.
      if (/^\/api\/places\/[^/]+\/shorts$/.test(apiPath)) {
        const items = process.env.SHORTS === "none" ? [] : ["오픈런으로 먹어본 튀김소보로", "대전 하루 코스에 꼭 넣는 곳", "아침 8시 풍경"].map((title, index) => ({
          videoId: `mock-video-${index}`,
          title: `목업 영상 ${index + 1}: ${title}`,
          channelTitle: `목업 채널 ${index + 1}`,
          thumbnailUrl: "/assets/splash/start-screen.png",
          seconds: 38 + index * 20,
        }));
        return json(200, { available: items.length > 0, items });
      }
      // 택시 예상 목업입니다.
      // TAXI=none 이면 Directions 5를 켜지 않은 서버를 흉내내 어림값이 나오는지 봅니다.
      if (apiPath === "/api/naver-map/taxi-estimate" && process.env.TAXI === "none")
        return json(200, { available: false, reason: "not_configured", minutes: 0, distanceMeters: 0, fareWon: 0 });
      if (apiPath === "/api/naver-map/taxi-estimate")
        {
        // 실제 도로처럼 꺾이는 경로를 출발·도착 좌표 사이에 만들어 줍니다.
        const query = new URL(req.url, "http://localhost").searchParams;
        const [startLat, startLng, goalLat, goalLng] = ["startLat", "startLng", "goalLat", "goalLng"].map((name) => Number(query.get(name)));
        const path = [[0, 0], [0, 0.35], [0.45, 0.35], [0.45, 0.8], [1, 0.8], [1, 1]].map(([x, y]) =>
          [startLng + (goalLng - startLng) * x, startLat + (goalLat - startLat) * y]);
        return json(200, { available: true, reason: "", minutes: 12, distanceMeters: 4300, fareWon: 8900, path });
      }
      // 대전 전체 장소 목업입니다. 검색, 지도, 분류 필터를 확인할 만큼만 둡니다.
      if (apiPath === "/api/places/map") {
        const place = (contentId, title, address, latitude, longitude, categoryCode, placeKind = "", awards = {}, shopStatus = {}) => ({ place: {
          contentId, title, titleKo: title, address, latitude, longitude, categoryCode, placeKind, contentTypeId: "39", environment: "indoor", imageUrl: "", awards, shopStatus,
        } });
        const taste = (concept, details = {}) => ({ asOf: "2026-10", concept, ...details });
        const nightdj = { asOf: "2026-12-24", concepts: ["night"] };
        const guidebook = (...concepts) => ({ asOf: "2025-09", concepts });
        const anytime = (...concepts) => ({ asOf: "2026-08", concepts });
        return json(200, { recommendations: [
          place("mock-sungsim", "성심당", "대전광역시 중구 대종로480번길 15", 36.3277, 127.4272, "market", "bread", { taste: taste("bread", { hours: "매일 08:00-22:00", menus: [{ name: "튀김소보로" }, { name: "튀소구마" }, { name: "판타롱부추빵" }] }), breadwalk: { asOf: "2025-08", concept: "bread" }, century: { asOf: "2026-08-20" } }),
          place("mock-sungsim-culture", "성심당문화원", "대전광역시 중구 중교로73번길 11", 36.3271, 127.4274, "downtown", "culture"),
          place("branch-sungsimdang-dcc", "성심당 DCC점", "대전광역시 유성구 엑스포로 107 대전컨벤션센터 1층", 36.375, 127.3917, "market", "bread"),
          place("branch-sungsimdang-lotte", "성심당 롯데백화점 대전점", "대전광역시 서구 계룡로 598 롯데백화점 1층", 36.3406, 127.3895, "market", "bread"),
          place("branch-sungsimdang-station", "성심당 대전역점", "대전광역시 동구 중앙로 215 대전역", 36.3324, 127.4342, "market", "bread"),
          place("mock-arboretum", "한밭수목원", "대전광역시 서구 둔산대로 169", 36.3671, 127.3882, "nature", "", { nightdj, guidebook: guidebook("must", "nature"), anytime: anytime("nature") }),
          place("mock-science", "국립중앙과학관", "대전광역시 유성구 대덕대로 481", 36.3762, 127.3745, "science", "", { guidebook: guidebook("science"), anytime: anytime("science") }),
          place("mock-market", "대전중앙시장", "대전광역시 동구 대전로 783", 36.329, 127.4315, "market", "market"),
          // 책자와 인증 자료로 더한 관광지와 가게입니다.
          place("award-mock-bridge", "목척교", "대전광역시 동구 중동", 36.3304, 127.4298, "downtown", "", { nightdj, anytime: anytime("downtown") }),
          place("award-mock-heredium", "헤레디움", "대전광역시 동구 대전로 735", 36.3266, 127.4347, "downtown", "culture", { guidebook: guidebook("culture"), anytime: anytime("downtown"), wondomap: { asOf: "2026-06", concepts: ["downtown"] } }),
          place("award-mock-temi", "테미오래", "대전광역시 중구 보문로205번길 27", 36.3211, 127.4224, "downtown", "culture", { guidebook: guidebook("must"), anytime: anytime("downtown") }),
          place("award-mock-daedong", "대동하늘공원", "대전광역시 동구 동대전로110번길 182", 36.3317, 127.4516, "nature", "", { nightdj, guidebook: guidebook("must", "nature") }),
          place("award-mock-jinro", "진로집", "대전광역시 중구 중교로 45-5", 36.3262, 127.4256, "market", "food", { taste: taste("kalguksu", { hours: "수~월 10:00-22:00", closed: "화", menus: [{ name: "두부두루치기" }, { name: "수육" }] }), noodle: { asOf: "2024-09", concept: "noodle", hours: "수~월 11:30-22:00", break: "15:00-16:30", closed: "화", menus: [{ name: "칼국수", price: 5000 }, { name: "수육(소)", price: 18000 }, { name: "두부두루치기(소)", price: 13000 }] }, century: { asOf: "2026-08-20" } }, { code: "open", asOf: "2026-12-24" }),
          place("award-mock-taehwajang", "태화장", "대전광역시 동구 중앙로203번길 78", 36.3336, 127.4312, "market", "food", { noodle: { asOf: "2024-09", concept: "noodle", hours: "매일 09:30-21:00", break: "14:00-17:00", closed: "1·3월", menus: [{ name: "유니짜장면", price: 10000 }] }, century: { asOf: "2026-08-20" }, model: { asOf: "2025-08-14" } }),
          place("award-mock-sinchon", "신촌설렁탕", "대전광역시 서구 대덕대로 390", 36.3676, 127.3829, "market", "food", { taste: taste("seolleongtang", { hours: "매일 00:00-24:00", notes: ["명절 휴무"], menus: [{ name: "설렁탕" }, { name: "도가니탕" }] }) }),
          place("award-mock-rice", "귀빈돌솥밥", "대전광역시 서구 만년로68번길 21", 36.3667, 127.3777, "market", "food", { taste: taste("dolsot", { hours: "매일 10:30-20:00", menus: [{ name: "돌솥밥" }, { name: "석갈비" }] }) }),
          place("award-mock-moved", "옮긴국숫집", "대전광역시 서구 만년로 1", 36.3668, 127.3779, "market", "food", { century: { asOf: "2026-08-20" } }, { code: "moved", date: "2026-03-02", address: "대전광역시 서구 둔산로 100", asOf: "2026-12-24" }),
          place("award-mock-price", "만년건강보리밥", "대전광역시 서구 만년남로11번길 43", 36.3661, 127.3756, "market", "food", { goodprice: { asOf: "2026-09-30", menus: [{ name: "보리밥", price: 6000 }, { name: "수제비", price: 6000 }] } }, { code: "open", asOf: "2026-12-24" }),
          place("award-mock-far", "먼동네짜장", "대전광역시 대덕구 석봉로37번길 60", 36.4505, 127.4253, "market", "food", { goodprice: { asOf: "2026-09-30", menus: [{ name: "짜장면", price: 6000 }] } }),
        ] });
      }
      // 동네 가게 검색 목업입니다.
      if (apiPath === "/api/places/stores") {
        const word = new URL(req.url, "http://localhost").searchParams.get("query") || "";
        const stores = ["궁칼국수", "진칼국수", "공주칼국수"].filter((name) => name.includes(word)).map((name, index) => ({
          name, address: `대전광역시 중구 중앙로 ${index + 1} (은행동) 1층`, roadAddress: `대전광역시 중구 중앙로 ${index + 1}`, market: "목업 시장",
        }));
        return json(200, { stores });
      }
      // 네이버 지역 검색 목업입니다. 결과 모양은 실제 서버와 같습니다.
      const shop = (label, category, roadAddress, y, x) => ({ label, category, roadAddress, jibunAddress: "", x, y });
      if (apiPath === "/api/places/nearby-shops") {
        const theme = new URL(req.url, "http://localhost").searchParams.get("theme") || "food";
        return json(200, { area: "유성구 도룡동", shops: [
          ...(theme.includes("food") ? [
            shop("목업 샤브", "음식점>일식>샤브샤브", "대전광역시 유성구 엑스포로151번길 19", 36.3772, 127.3885),
            shop("목업 커피", "카페,디저트>카페", "대전광역시 유성구 유성대로1184번길 11-16", 36.3741, 127.3902)] : []),
          ...(theme.includes("bread") ? [shop("목업 빵집", "음식점>카페,디저트>베이커리", "대전광역시 유성구 엑스포로 1", 36.3752, 127.3815)] : []),
        ] });
      }
      // 장소와 주소 검색 목업입니다.
      if (apiPath === "/api/naver-map/geocode") {
        const word = new URL(req.url, "http://localhost").searchParams.get("query") || "";
        const station = shop("시청역 대전1호선", "교통,운수>지하철,전철", "대전광역시 서구 둔산중로 55", 36.3515, 127.3850);
        if (station.label.includes(word)) return json(200, { addresses: [station] });
        return json(200, { addresses: /[로길]\s?\d/.test(word)
          ? [{ roadAddress: word.startsWith("대전") ? word : `대전광역시 중구 ${word}`, jibunAddress: "", x: "127.4270", y: "36.3280" }] : [] });
      }
      return json(503, { ok: false, error: "api-not-running" });
    }

    const file = resolveFile(req.url);

    fs.readFile(file, (error, data) => {
      if (error) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("not found: " + req.url);
        return;
      }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
      res.end(data);
    });
  })
  .listen(PORT, () => console.log("serving user-web on http://localhost:" + PORT));
