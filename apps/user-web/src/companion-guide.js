// 산책로의 캐릭터가 여행을 돕는 머리입니다. 고른 단추를 보고, 지금 상황에 맞는 답과 다음에 고를 단추를 정합니다.
// 글은 받지 않습니다. 단추로 물을 수 있는 것은 모두 답할 수 있어야 하고, 모든 답은 "다른 질문"에서 몇 번 눌러 닿을 수 있어야 합니다.
// 화면과 통신은 다루지 않습니다. 필요한 자료는 app.js 가 context 로 넘겨주고, 대화 화면은 companion-talk.js 가 그립니다.
// 외부 AI 를 부르지 않으므로 키도 비용도 없고, 앱이 이미 받아 둔 자료에 없는 사실은 지어내지 않습니다.
//
// 문장은 [국문, 영문, 일문, 중문(간체)] 입니다. 국문은 캐릭터의 말이므로 충청도 사투리로 적고, 단추에 쓰는 label 은 표준어로 적습니다. 번체는 companion-talk.js 가 간체에서 바꿉니다.
import { getVoice } from "./companion-lines.js";
import { SMALL_TALKS } from "./companion-smalltalk.js";
import { buildLegs } from "./travel-estimate.js";

const LANGUAGE_INDEX = { kor: 0, eng: 1, jpn: 2, chs: 3, cht: 3 };
// 한 번에 권하는 장소 수입니다.
const PICK_COUNT = 3;
// 이 안에 있으면 "바로 근처"라고 말합니다.
const NEARBY_MINUTES = 8;
const BAD_WEATHER = new Set(["rain", "snow", "hot", "cold"]);

/**
 * 입력: 화면 언어, [국문, 영문, 일문, 중문] 문장, 끼워 넣을 값.
 * 출력: 화면 언어의 문장.
 * 역할: 한 줄에 모아 둔 네 언어 가운데 하나를 고르고 {이름} 자리를 채운다.
 * 호출 예시: readLine("eng", ["{place} 가요", "Off to {place}", "{place}へ", "去{place}"], { place: "Expo Park" })
 */
export function readLine(language, line, values = {}) {
  return line[LANGUAGE_INDEX[language] ?? 0].replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);
}

// 추천할 수 있는 장소 종류입니다. art 는 카테고리 그림, sign 은 안내 그림, isMatch 는 그 종류의 장소인지 여부입니다.
const KINDS = {
  bread: {
    art: "bread", label: ["빵집", "Bakeries", "パン屋", "面包店"], isMatch: (place) => place.placeKind === "bread" || place.category === "bread" || /성심당|빵|베이커리/.test(place.placeNameKo),
  },
  cafe: {
    sign: "snack", label: ["카페", "Cafés", "カフェ", "咖啡馆"], isMatch: (place) => place.placeKind === "cafe",
  },
  food: {
    art: "noodle", label: ["밥집", "Places to eat", "食事", "餐馆"], isMatch: (place) => place.placeKind === "food",
  },
  nature: {
    art: "nature", label: ["자연", "Nature", "自然", "自然"], isMatch: (place) => place.category === "nature",
  },
  science: {
    art: "science", label: ["과학", "Science", "科学", "科学"], isMatch: (place) => place.category === "science",
  },
  culture: {
    art: "culture", label: ["전시·문화", "Arts", "アート", "艺术"], isMatch: (place) => place.category === "culture",
  },
  heritage: {
    art: "heritage", label: ["역사", "History", "歴史", "历史"], isMatch: (place) => place.category === "heritage" && place.placeKind !== "stay",
  },
  market: {
    art: "market", label: ["시장·쇼핑", "Markets & shops", "市場・買い物", "市场·购物"], isMatch: (place) => place.category === "market",
  },
  spa: {
    art: "spa", label: ["온천", "Hot springs", "温泉", "温泉"], isMatch: (place) => place.category === "spa",
  },
  sport: {
    art: "sport", label: ["스포츠", "Sports", "スポーツ", "运动"], isMatch: (place) => place.category === "sport",
  },
  stay: {
    art: "stay", label: ["숙소", "Places to stay", "宿泊", "住宿"], isMatch: (place) => place.placeKind === "stay",
  },
};

// 누구와 다니는지입니다. sign 은 pictures.js 의 안내 그림입니다.
const PARTIES = {
  solo: { sign: "walk", label: ["혼자", "Just me", "ひとり", "一个人"] },
  pair: { sign: "heart", label: ["친구·연인", "Friends or partner", "友だち・恋人", "朋友·恋人"] },
  kids: { sign: "child", label: ["아이와", "With kids", "子ども連れ", "带孩子"] },
  elders: { sign: "cane", label: ["어른 모시고", "With older family", "年配の家族と", "带长辈"] },
};

// 캐릭터마다 가장 잘 아는 일입니다. 말을 걸면 이것부터 권합니다. [주제, 첫인사]
const SPECIALTIES = {
  "default-1": ["recommend", ["뭐가 궁금해유? 대전은 제가 훤해유!", "What would you like to know? I know Daejeon well!", "何が知りたい? 大田なら任せて!", "想知道什么？大田我最熟！"]],
  family_kkumsuni: ["events", ["지금 하는 축제랑 예쁜 데, 제가 알려 줄게유.", "I'll find you festivals and pretty spots.", "お祭りときれいな場所は私に聞いてね。", "庆典和漂亮的地方，问我就对了。"]],
  family_geumdori: ["food", ["여행은 밥심이여! 뭘 먹을지 같이 골라 보자구.", "Good trips need good food. Let's pick something!", "旅は食が大事! 一緒に選ぼうじゃないか。", "旅行先吃饱！一起选吃的吧。"]],
  family_eunsuni: ["cafe", ["많이 걸었쥬? 쉬어 갈 데를 찾아 줄게유.", "Walked a lot? I'll find you a place to rest.", "たくさん歩いたでしょう? 休める所を探すわね。", "走累了吧？我帮你找歇脚的地方。"]],
  family_kkumbichi: ["science", ["궁금한 게 많쥬? 과학관부터 볼까유?", "Curious? Let's start with the science spots!", "気になること、ある? 科学スポットから見る?", "好奇吗？先去看看科学馆吧！"]],
  family_kkumgyeol: ["nature", ["조용히 걷기 좋은 데를 알어유.", "I know quiet places to walk.", "静かに歩ける場所を知ってるよ。", "我知道适合安静散步的地方。"]],
  family_kkumnuri: ["course", ["시간만 말해 줘유. 코스를 짜 줄게유!", "Tell me how long you have. I'll plan a route!", "時間を教えて。コースを作るよ!", "告诉我有多少时间，我来排路线！"]],
  family_twins: ["game", ["심심햐? 우리랑 놀아유! 게임도 있슈!", "Bored? Play with us! We have games!", "ひま? 一緒に遊ぼう! ゲームもあるよ!", "无聊吗？和我们玩吧！还有游戏！"]],
  family_kkumdongi: ["spa", ["푹 쉬어야 좋은 꿈을 꾸쥬. 온천은 어때유?", "Rest well for good dreams. How about a hot spring?", "よく休むといい夢が見られるよ。温泉はどう?", "休息好才有好梦，泡温泉怎么样？"]],
  family_mongmong: ["tashu", ["멍! 산책 갈 겨유? 자전거도 좋아유, 멍!", "Woof! A walk? Or a bike ride, woof!", "ワン! お散歩? 自転車もいいワン!", "汪！去散步吗？骑车也不错，汪！"]],
  family_nebeu: ["guide", ["지구 여행은 저도 처음이라, 안내소를 싹 외워 뒀슈.", "I'm new to Earth too, so I memorized every info desk.", "地球は初めてなので、案内所は全部覚えました。", "我也是第一次来地球，所以把咨询处都背下来了。"]],
  family_doreu: ["heritage", ["옛날이야기가 남은 동네를 보여 줄게유.", "Let me show you places with old stories.", "昔話が残る町を案内するね。", "带你去看有老故事的地方。"]],
};

// 누르면 바로 묻는 단추입니다. art 는 카테고리 그림, sign 은 안내 그림, icon 은 아이콘 글꼴입니다.
const CHIPS = {
  recommend: { sign: "map", label: ["어디 갈까?", "Where to go?", "どこ行く?", "去哪儿？"] },
  next: { sign: "calendar", label: ["다음 일정", "My next stop", "次の予定", "下一站"] },
  weather: { sign: "outdoor", label: ["날씨", "Weather", "天気", "天气"] },
  events: { art: "festival", label: ["축제·행사", "Events", "イベント", "活动"] },
  course: { sign: "course", label: ["코스 짜기", "Plan a route", "コース作り", "排路线"] },
  saved: { sign: "heart", label: ["저장한 곳", "Saved places", "保存した場所", "收藏的地方"] },
  tashu: { art: "tashu", label: ["타슈", "Tashu bikes", "タシュ", "Tashu单车"] },
  guide: { sign: "note", label: ["안내소·투어", "Info & tours", "案内所・ツアー", "咨询处·导览"] },
  luggage: { sign: "shop", label: ["짐 맡기기", "Store luggage", "荷物預かり", "寄存行李"] },
  game: { icon: "sports_esports", label: ["게임", "Games", "ゲーム", "游戏"] },
  another: { sign: "course", label: ["다른 곳", "Something else", "ほかの場所", "换一批"] },
  near: { sign: "walk", label: ["걸어갈 만한 곳", "Walking distance", "歩ける距離", "走路能到"] },
  indoor: { sign: "indoor", label: ["실내로", "Indoors", "屋内で", "室内"] },
  photo: { sign: "camera", label: ["같이 사진", "Photo together", "一緒に写真", "合影"] },
  quest: { sign: "quest", label: ["퀘스트", "Quests", "クエスト", "任务"] },
  pay: { sign: "coin", label: ["상품권 받는 곳", "Voucher shops", "商品券が使える店", "收代金券的店"] },
  dance: { sign: "xp", label: ["같이 춤추기", "Dance together", "一緒に踊る", "一起跳舞"] },
  ...Object.fromEntries(SMALL_TALKS.map(({ id, sign, label }) => [id, { sign, label }])),
  thanks: { sign: "award", label: ["고마워요", "Thank you", "ありがとう", "谢谢你"] },
  hours: { sign: "clock", label: ["운영 시간", "Opening hours", "営業時間", "开放时间"] },
  party: { sign: "child", label: ["일행 바꾸기", "Change who's with me", "同行者を変える", "换同行的人"] },
  taxi: { sign: "taxi", label: ["택시 타기", "Taking a taxi", "タクシー", "打车"] },
  facility: { sign: "bus", label: ["와이파이·환전·막차", "Wi-Fi, cash, last train", "Wi-Fi・両替・終電", "Wi-Fi·换钱·末班车"] },
  allnight: { sign: "clock", label: ["늦게까지 여는 곳", "Open late", "深夜営業の店", "深夜营业"] },
  diet: { sign: "meal", label: ["못 먹는 음식이 있어요", "Dietary needs", "食べられない物がある", "有忌口"] },
  emergency: { sign: "phone", label: ["다쳤거나 잃어버렸어요", "Hurt or lost something", "けが・紛失", "受伤或丢东西"] },
  lost: { sign: "way", label: ["길을 잃었어요", "I'm lost", "道に迷った", "迷路了"] },
  toilet: { sign: "pin", label: ["화장실", "Restrooms", "トイレ", "洗手间"] },
  pharmacy: { sign: "shop", label: ["약국", "Pharmacies", "薬局", "药店"] },
  safety: { sign: "look", label: ["밤길이 걱정돼요", "Is it safe at night?", "夜道は安全?", "晚上安全吗？"] },
  // 아래 다섯은 단추를 묶어 보여 주는 차림표입니다. (MENUS)
  help: { sign: "help", label: ["다른 질문", "Other questions", "ほかの質問", "其他问题"] },
  kinds: { sign: "map", label: ["종류로 찾기", "Find by type", "種類で探す", "按种类找"] },
  info: { sign: "note", label: ["여행 정보", "Travel info", "旅行情報", "旅行信息"] },
  trouble: { sign: "phone", label: ["급할 때", "Urgent help", "困ったとき", "紧急求助"] },
  chat: { sign: "speaker", label: ["수다 떨기", "Small talk", "おしゃべり", "闲聊"] },
  any: { sign: "map", label: ["아무거나 좋아요", "Surprise me", "おまかせ", "随便"] },
};
// 차림표마다 보여 줄 말과 단추입니다. 단추는 CHIPS 나 KINDS 의 이름입니다.
const MENUS = {
  help: { emotion: "wave", line: ["뭐가 궁금해유? 골라 봐유.", "What would you like to know? Take your pick.", "何が知りたい? 選んでね。", "想知道什么？选一个吧。"], chips: ["kinds", "info", "trouble", "chat", "next", "weather", "events", "course", "saved"], actions: [{ type: "how-to" }] },
  kinds: { emotion: "excited", line: ["어떤 데를 찾아유? 가까운 데부터 보여 줄게유.", "What kind of place? I'll show the closest first.", "どんな場所? 近い順に見せるよ。", "想找哪类地方？我从近的开始给你看。"], chips: [...Object.keys(KINDS), "near", "indoor", "party"] },
  info: { emotion: "wave", line: ["여행할 때 자주 찾는 것만 모아 뒀슈.", "Here's what travelers often look for.", "旅でよく聞かれることを集めたよ。", "旅行常问的都在这里。"], chips: ["tashu", "taxi", "luggage", "guide", "facility", "allnight", "diet", "pay", "fee", "famous", "quest"] },
  trouble: { emotion: "surprised", line: ["무슨 일이래유? 급한 거부터 도와줄게유.", "What happened? Let's take care of it.", "どうしたの? すぐ手伝うよ。", "怎么了？我马上帮你。"], chips: ["emergency", "lost", "toilet", "pharmacy", "safety", "distress"] },
  chat: { emotion: "giggle", line: ["좋아유, 쪼끔 놀다 가유!", "Sure, let's hang out for a bit!", "いいね、ちょっとおしゃべりしよう!", "好呀，聊一会儿吧！"], chips: ["joke", "dance", "photo", "game", "tired", "down", "glad", "praise", "origin", "dialect", "robot", "boring", "thanks", "bye"] },
};
const COURSE_CHOICES = [
  { minutes: 120, sign: "hours-2", label: ["2시간", "2 hours", "2時間", "2小时"] },
  { minutes: 240, sign: "hours-half", label: ["4시간", "4 hours", "4時間", "4小时"] },
  { minutes: 480, sign: "hours-day", label: ["하루", "All day", "1日", "一整天"] },
];

// 자주 하는 말은 여러 가지로 적어 두고, 물을 때마다 차례로 바꿔 말합니다.
const VARIED_LINES = {
  who: [
    ["좋아유! 오늘은 누구랑 댕겨유?", "Sure! Who are you with today?", "いいね! 今日は誰と一緒?", "好呀！今天和谁一起？"],
    ["그려유, 같이 찾아봐유. 누구랑 왔슈?", "Let's find something together. Who's with you?", "うん、一緒に探そう。誰と来たの?", "好呀，一起找找。你和谁来的？"],
  ],
  want: [
    ["시방 뭐가 젤로 끌려유?", "What sounds best right now?", "今いちばん気になるのは?", "现在最想做什么？"],
    ["먹는 게 좋아유, 구경하는 게 좋아유? 골라 봐유.", "Something to eat, or something to see? Take your pick.", "食べる? 見て回る? 選んでね。", "想吃东西，还是想逛逛？选一个吧。"],
    ["오늘은 워디가 당겨유?", "What are you in the mood for today?", "今日はどんな気分?", "今天想去哪类地方？"],
  ],
  near: [
    ["가까운 데부터 골라 봤슈. 워뗘유?", "Here are good ones nearby. What do you think?", "近い所から選んでみました。どう?", "先挑了近的，怎么样？"],
    ["여기 워뗘유? 가까운 순으로 골랐슈.", "How about these? Closest ones first.", "ここはどう? 近い順に選んだよ。", "这些怎么样？从近的开始选的。"],
    ["제가 아끼는 데로 골라 봤슈. 이름을 눌러 봐유.", "Here are some I'm fond of. Tap a name to see more.", "お気に入りを選んだよ。名前を押してみて。", "挑了几个我喜欢的，点名字看看吧。"],
  ],
  events: [
    ["지금 하는 행사가 {count}개 있어유.", "{count} events are on now.", "開催中のイベントは{count}件です。", "现在有{count}个活动。"],
    ["마침 잘 왔슈! 지금 {count}개가 열리고 있어유.", "Good timing! {count} events are on right now.", "ちょうどよかった! 今{count}件開催中だよ。", "来得正好！现在有{count}个活动。"],
  ],
  walk: [
    ["걷기 딱 좋은 날이에유!", "A nice day for a walk!", "お散歩日和です!", "很适合散步！"],
    ["날이 참말로 좋네유. 밖으로 나가유!", "What lovely weather. Let's get outside!", "本当にいい天気。外に出よう!", "天气真好，出去走走吧！"],
  ],
  thanks: [
    ["헤헤, 도움이 됐다니 기뻐유!", "Hehe, glad I could help!", "えへへ、役に立ててうれしい!", "嘿嘿，能帮上忙真开心！"],
    ["뭘 이런 걸 가지구유. 또 물어봐유!", "It was nothing. Ask me again any time!", "たいしたことないよ。また聞いてね!", "小事一桩，随时再问我！"],
    ["제가 더 고맙쥬. 다음은 워디로 갈까유?", "Thank you! Where shall we go next?", "こちらこそ。次はどこへ行く?", "该我谢谢你。接下来去哪儿？"],
  ],
};
const lineTurns = new Map();
function takeTurn(key, lines) {
  const count = lineTurns.get(key) || 0;
  lineTurns.set(key, count + 1);
  return lines[count % lines.length];
}
const vary = (key) => takeTurn(key, VARIED_LINES[key]);

// 묻는 말이 topic 만으로 끝나지 않는 단추입니다.
const CHIP_MESSAGES = {
  near: { topic: "recommend", want: { isNear: true } },
  indoor: { topic: "recommend", want: { isIndoor: true } },
};
const chip = (id, message = CHIP_MESSAGES[id]) => ({ ...CHIPS[id], message: { topic: id, ...message } });
const kindChip = (kind) => ({ art: KINDS[kind].art, sign: KINDS[kind].sign, label: KINDS[kind].label, message: { topic: "recommend", want: { kind } } });
const toChip = (name) => (KINDS[name] ? kindChip(name) : chip(name));

/**
 * 입력: 장소, 지금 있는 곳 { latitude, longitude }.
 * 출력: { mode, minutes, distanceMeters }. 좌표가 없으면 null.
 * 역할: 가까우면 걷는 시간, 멀면 택시로 가는 시간을 어림한다.
 * 호출 예시: getTrip(place, context.here).minutes
 */
export function getTrip(place, here) {
  const [, leg] = buildLegs([{ placeLatitude: here.latitude, placeLongitude: here.longitude }, place]);
  return leg || null;
}

/**
 * 입력: 앱 상황, 조건 { kind, isIndoor, isNear, party }, 이미 보여 준 장소 ID 집합.
 * 출력: [{ place, trip, reason }] 최대 세 곳. reason 은 고른 까닭 한 줄([네 언어]) 또는 null.
 * 역할: 가까움, 날씨, 동행, 취향, 사진 유무를 함께 보고 고른다. 같은 곳을 두 번 권하지 않는다.
 * 호출 예시: pickPlaces(context, { kind: "bread" }, new Set())
 */
export function pickPlaces(context, want, seen = new Set()) {
  const isBadWeather = context.weather.isReady && BAD_WEATHER.has(context.weather.situation);
  const party = want.party || context.party;
  const isMatch = want.kind ? KINDS[want.kind].isMatch : (place) => !["stay", "food", "cafe"].includes(place.placeKind) && place.category !== "all";
  const scored = context.places
    .filter((place) => isMatch(place) && !seen.has(place.instanceId) && !context.isPlanned(place))
    .map((place) => ({ place, trip: getTrip(place, context.here) }))
    .filter(({ place, trip }) => trip && (!want.isIndoor || place.environment === "indoor") && (!want.isNear || trip.mode === "walk"))
    .map(({ place, trip }) => {
      let cost = trip.minutes + (trip.mode === "walk" ? 0 : 6);
      if (isBadWeather) cost += { outdoor: 30, mixed: 8 }[place.environment] || 0;
      if (party === "kids") cost += place.category === "science" || place.category === "nature" ? -8 : 0;
      if (party === "elders") cost += (trip.mode === "walk" && trip.minutes > 10 ? 12 : 0) + (["spa", "heritage"].includes(place.category) ? -6 : 0);
      if (!want.kind && context.categories.includes(place.category)) cost -= 6;
      // 사진과 소개가 있는 곳이 여행자에게 알려진 곳일 때가 많습니다.
      if (place.placeImageUrl) cost -= 6;
      if (context.tipOf(place)) cost -= 10;
      return { place, trip, cost };
    })
    .sort((left, right) => left.cost - right.cost);

  const picks = [];
  for (const item of scored) {
    // 종류를 정하지 않았으면 같은 종류만 줄줄이 권하지 않습니다.
    if (!want.kind && picks.some(({ place }) => place.category === item.place.category)) continue;
    picks.push(item);
    if (picks.length === PICK_COUNT) break;
  }
  return picks.map(({ place, trip }) => ({
    place, trip,
    reason: isBadWeather && place.environment === "indoor"
      ? ["실내", "Indoors", "屋内", "室内"]
      : context.weather.isReady && ["rain", "snow"].includes(context.weather.situation) && place.environment === "outdoor"
        ? ["우산 챙기기", "Bring an umbrella", "傘が必要", "要带伞"]
        : trip.mode === "walk" && trip.minutes <= NEARBY_MINUTES
          ? ["바로 근처예유", "Right nearby", "すぐ近くです", "就在附近"]
          : !want.kind && context.categories.includes(place.category)
            ? ["좋아한다고 한 종류예유", "Matches your taste", "お好みに合いそう", "符合你的喜好"] : null,
  }));
}

/**
 * 입력: 앱 상황.
 * 출력: 지금 도움이 될 만한 귀띔을 급한 순서로 담은 배열 [{ id, emotion, line, values, message }].
 * 역할: 캐릭터가 먼저 말을 걸 때 같은 인사 대신 쓸모 있는 소식을 전하게 한다. message 는 눌렀을 때 이어 물을 말이다.
 * 호출 예시: const [first] = getTips(context)
 */
export function getTips(context) {
  const { hour, next, weather, events, savedIdle, todayCount } = context;
  const tips = [];
  const add = (id, emotion, line, values, message) => tips.push({ id, emotion, line, values, message });
  if (next?.minutes) {
    add(`next:${next.name}`, "wave", ["다음은 {place}! {minutes}분쯤 걸려유", "Next: {place}! About {minutes} min", "次は{place}! 約{minutes}分です", "下一站{place}！约{minutes}分钟"],
      { place: next.name, minutes: next.minutes }, { topic: "next" });
  }
  if (weather.isReady && ["rain", "snow"].includes(weather.situation)) {
    add("weather", "surprised", weather.situation === "rain"
      ? ["비 소식이 있어유. 실내로 갈까유?", "Rain ahead. Shall we go indoors?", "雨の予報です。屋内にする?", "要下雨了，去室内吧？"]
      : ["눈 소식이 있어유. 실내로 갈까유?", "Snow ahead. Shall we go indoors?", "雪の予報です。屋内にする?", "要下雪了，去室内吧？"],
    {}, { topic: "recommend", want: { isIndoor: true } });
  }
  if ((hour >= 11 && hour < 14) || (hour >= 17 && hour < 20)) {
    add(`meal:${hour < 14 ? "lunch" : "dinner"}`, "think", ["배고프지 않어유? 밥집 찾아 줄게유", "Hungry? I'll find a place to eat", "お腹すいてない? 食事を探すよ", "饿了吗？我帮你找吃的"],
      {}, { topic: "recommend", want: { kind: "food" } });
  }
  if (todayCount === 0 && !next && hour < 18) {
    add("plan", "think", ["오늘 시간 얼마나 있슈?", "How much time do you have today?", "今日は何時間ある?", "今天有多少时间？"], {}, { topic: "course" });
  }
  if (savedIdle.length > 0) {
    add("saved", "love", ["저장한 곳 {count}곳, 언제 갈 거예유?", "{count} saved. When shall we go?", "保存した{count}か所、いつ行く?", "收藏了{count}处，什么时候去？"],
      { count: savedIdle.length }, { topic: "saved" });
  }
  if (events.length > 0) {
    add(`event:${events[0].placeName}`, "excited", ["지금 하는 행사가 있어유!", "There's an event on now!", "開催中のイベントがあるよ!", "现在有活动哦！"], {}, { topic: "events" });
  }
  if (!context.party) {
    add("party", "wave", ["오늘은 누구랑 댕겨유?", "Who are you with today?", "今日は誰と一緒?", "今天和谁一起？"], {}, { topic: "party" });
  }
  if (hour >= 14 && hour < 17) {
    add("cafe", "stretch", ["잠깐 쉬었다 갈까유?", "Time for a short break?", "ちょっと休憩する?", "歇一会儿吧？"], {}, { topic: "recommend", want: { kind: "cafe" } });
  }
  return tips;
}

// 어떤 답에서든 다른 것을 물을 수 있게 끝에 "다른 질문"을 둡니다.
const withHelp = (chips) => [...chips, chip("help")];

/**
 * 입력: 앱 상황, 말하는 캐릭터의 그림 경로, 먼저 꺼낸 귀띔(없으면 null).
 * 출력: 대화를 여는 답.
 * 역할: 캐릭터가 잘 아는 일을 소개하고, 귀띔이 있으면 그 이야기부터 잇는다.
 * 호출 예시: const reply = openTalk(context, ref, null)
 */
export function openTalk(context, ref, tip = null) {
  const [specialty, line] = SPECIALTIES[getVoice(ref)];
  if (tip) return answer(context, tip.message, ref);
  const rest = [context.next ? "next" : "course", "recommend", "events", "weather", ...(context.savedIdle.length > 0 ? ["saved"] : []), "tashu"];
  return {
    emotion: "wave", line,
    chips: withHelp([toChip(specialty), ...rest.filter((id) => id !== specialty).map(toChip)].slice(0, 5)),
  };
}

const partyChips = () => Object.entries(PARTIES).map(([key, { sign, label }]) => ({ sign, label, message: { topic: "recommend", want: { party: key } } }));

function recommend(context, want, seen) {
  // 처음에는 누구와 다니는지, 그다음에는 무엇을 하고 싶은지 물어봅니다. 이미 아는 것은 다시 묻지 않습니다.
  const isOpen = !want.kind && !want.isIndoor && !want.isNear && !want.isAny;
  if (isOpen && !want.party && !context.party) {
    return { emotion: "think", line: vary("who"), chips: partyChips() };
  }
  if (isOpen) {
    return {
      emotion: "excited", party: want.party,
      line: vary("want"),
      chips: [...["bread", "food", "cafe", "nature", "science"].map(kindChip), chip("any", { topic: "recommend", want: { isAny: true } }), chip("kinds")],
    };
  }
  // "다른 곳"이라고 했을 때만 이미 보여 준 곳을 뺍니다.
  const skipped = want.isMore ? seen : undefined;
  const nearPlaces = pickPlaces(context, want, skipped);
  const isFar = want.isNear && nearPlaces.length === 0;
  const places = isFar ? pickPlaces(context, { ...want, isNear: false }, skipped) : nearPlaces;
  const again = (more) => ({ topic: "recommend", want: { ...want, isMore: false, ...more } });
  if (places.length === 0) {
    const isLoading = context.places.length === 0;
    return {
      emotion: "sad", party: want.party,
      line: isLoading
        ? ["장소를 아직 불러오는 중이에유. 쪼끔 있다 다시 물어봐유.", "Still loading places. Ask me again in a moment.", "場所を読み込み中です。少し後でもう一度聞いてね。", "地点还在加载，请稍后再问我。"]
        : want.isMore
          ? ["보여 줄 데는 다 보여 줬슈. 다른 걸 찾아볼까유?", "That's everything I had. Try something else?", "これで全部です。ほかを探す?", "都给你看过啦，换别的找找？"]
          : ["딱 맞는 데를 못 찾았슈. 조건을 바꿔 볼까유?", "Nothing fits. Shall we change what we look for?", "合う場所がないみたい。条件を変える?", "没有合适的，换个条件吧？"],
      chips: [chip("recommend", { want: { party: want.party || context.party || "solo" } }), chip("kinds"), chip("course"), chip("events")],
    };
  }
  return {
    emotion: want.kind === "food" || want.kind === "bread" ? "love" : "cheer", party: want.party, places,
    line: isFar
      ? ["걸어갈 만한 데가 없어서 쪼끔 먼 데로 골랐슈.", "Nothing within walking distance, so these are a little further.", "歩ける距離にはないので、少し遠い所を選びました。", "步行范围内没有，挑了稍远的地方。"]
      : want.isIndoor
        ? ["실내에서 가까운 순서로 골랐슈.", "Indoor places, closest first.", "屋内で近い順に選びました。", "按距离挑了室内的地方。"]
        : want.party === "kids" || (!want.kind && context.party === "kids")
          ? ["아이랑 가기 좋은 데로 골랐슈.", "Picked with kids in mind.", "子どもと行きやすい場所です。", "挑了适合带孩子去的地方。"]
          : vary("near"),
    chips: [
      chip("another", again({ isAny: !want.kind, isMore: true })),
      // 받아 둔 운영 시간이 하나라도 있을 때만 물을 수 있게 합니다.
      ...(places.some(({ place }) => context.hoursOf(place)) ? [chip("hours", { want: { places } })] : []),
      ...(want.isNear ? [] : [chip("near", again({ isNear: true }))]),
      ...(want.isIndoor || ["bread", "cafe", "food", "market", "stay"].includes(want.kind) ? [] : [chip("indoor", again({ isIndoor: true }))]),
      chip("course"),
    ],
  };
}

// 방금 보여 준 장소의 운영 시간을 장소 줄에 적습니다. 받지 못한 시간은 지어내지 않습니다.
function showHours(context, places = []) {
  return {
    emotion: "wink",
    line: ["받아 둔 운영 시간이에유. 가기 전에 한 번 더 확인해유.", "Here are the hours I have. Please check again before you go.", "分かっている営業時間だよ。行く前にもう一度確認してね。", "这是我查到的开放时间，出发前请再确认一下。"],
    places: places.map(({ place, trip }) => {
      const hours = context.hoursOf(place);
      return { place, trip, reason: hours ? [hours, hours, hours, hours] : ["시간 정보 없음", "Hours not listed", "時間の情報なし", "没有时间信息"] };
    }),
    chips: [chip("course"), chip("next"), chip("recommend")],
  };
}

// 다음 갈 곳까지 가는 시간입니다. 일정에서 고른 이동 방법(travel-estimate.js의 LEG_STYLES)마다 하나씩 둡니다.
const NEXT_LINES = {
  walk: ["다음은 {place}, 걸어서 {minutes}분쯤 걸려유.", "Next is {place}, about {minutes} min on foot.", "次は{place}。歩いて約{minutes}分です。", "下一站是{place}，步行约{minutes}分钟。"],
  taxi: ["다음은 {place}, 택시로 {minutes}분쯤 걸려유.", "Next is {place}, about {minutes} min by taxi.", "次は{place}。タクシーで約{minutes}分です。", "下一站是{place}，打车约{minutes}分钟。"],
  transit: ["다음은 {place}, 버스로 {minutes}분쯤 걸려유.", "Next is {place}, about {minutes} min by bus.", "次は{place}。バスで約{minutes}分です。", "下一站是{place}，乘公交约{minutes}分钟。"],
  bike: ["다음은 {place}, 자전거로 {minutes}분쯤 걸려유.", "Next is {place}, about {minutes} min by bike.", "次は{place}。自転車で約{minutes}分です。", "下一站是{place}，骑车约{minutes}分钟。"],
};

// 주제마다의 답입니다. 앱 자료에 없는 것은 없다고 말하고 물어볼 곳을 알려 줍니다.
const ANSWERS = {
  recommend: (context, want, seen) => recommend(context, want, seen),
  party: () => ({ emotion: "think", line: ["오늘은 누구랑 댕겨유? 맞춰서 골라 줄게유.", "Who are you with? I'll pick places to match.", "今日は誰と一緒? 合わせて選ぶよ。", "今天和谁一起？我按情况推荐。"], chips: partyChips() }),
  next: (context) => (context.next
    ? {
      emotion: "cheer",
      line: context.next.minutes
        ? NEXT_LINES[context.next.mode] || NEXT_LINES.taxi
        : ["다음은 {place}, 거기로 가면 돼유.", "Next is {place}.", "次は{place}です。", "下一站是{place}。"],
      values: { place: context.next.name, minutes: context.next.minutes },
      actions: [{ type: "directions", place: context.next.place }, { type: "view", view: "today" }],
      chips: [chip("weather"), kindChip("cafe"), kindChip("food")],
    }
    : {
      emotion: "think",
      line: ["아직 정한 일정이 없슈. 갈 데를 일정에 넣으면 얼마나 걸리나 알려 줄게유.", "No plan yet. Add a place to your plan and I'll tell you how long it takes.", "まだ予定がありません。行きたい場所を予定に入れれば所要時間を教えます。", "还没有行程。把想去的地方加入行程，我告诉你要多久。"],
      chips: [chip("course"), chip("recommend")],
    }),
  weather: (context) => {
    const { weather } = context;
    if (!weather.isReady) {
      return { emotion: "sad", line: ["시방은 날씨를 못 받았슈. 쪼끔 있다 다시 물어봐유.", "I can't get the weather now. Ask me again later.", "今は天気を取得できません。後でもう一度どうぞ。", "现在拿不到天气，稍后再问我吧。"], chips: [chip("recommend"), chip("indoor", { topic: "recommend", want: { isIndoor: true } })] };
    }
    const isBad = BAD_WEATHER.has(weather.situation);
    const advice = {
      rain: ["우산 챙겨유. 실내가 편하겄슈.", "Take an umbrella. Indoors is better.", "傘を忘れずに。屋内がおすすめ。", "记得带伞，室内更合适。"],
      snow: ["길이 미끄러우니께 천천히 걸어유.", "It may be slippery, so walk slowly.", "滑りやすいのでゆっくりね。", "路滑，慢慢走。"],
      hot: ["엄청 더워유. 물 마시고 실내에서 쉬어유.", "It's hot. Drink water and rest indoors.", "暑いので水分と休憩を。", "天气热，多喝水，去室内歇歇。"],
      cold: ["추워유. 따숩게 입고 실내도 섞어서 댕겨유.", "It's cold. Dress warmly and mix in indoor stops.", "寒いので暖かくして、屋内も回ろう。", "天冷，穿暖和点，多安排室内。"],
      clear: vary("walk"),
    }[weather.situation] || ["", "", "", ""];
    // 강수확률을 받지 못했으면 0%로 꾸미지 않고 뺍니다.
    const hasRain = weather.rain !== null;
    return {
      emotion: isBad ? "surprised" : "happy", 
      line: hasRain
        ? ["{sky}{degrees}°C, 비 올 확률은 {rain}%예유. {advice}", "{sky}{degrees}°C, {rain}% chance of rain. {advice}", "{sky}{degrees}°C、降水確率は{rain}%です。{advice}", "{sky}{degrees}°C，降水概率{rain}%。{advice}"]
        : ["{sky}{degrees}°C예유. {advice}", "{sky}{degrees}°C. {advice}", "{sky}{degrees}°Cです。{advice}", "{sky}{degrees}°C。{advice}"],
      values: { sky: weather.condition && readLine(context.language, ["{name}, ", "{name}, ", "{name}、", "{name}，"], { name: weather.condition }), degrees: weather.degrees, rain: weather.rain, advice: readLine(context.language, advice) }, actions: [{ type: "weather" }],
      chips: isBad ? [chip("indoor", { topic: "recommend", want: { isIndoor: true } }), kindChip("cafe"), kindChip("spa")] : [kindChip("nature"), chip("tashu"), chip("course")],
    };
  },
  events: (context) => (context.events.length > 0
    ? {
      emotion: "excited", line: vary("events"),
      values: { count: context.events.length }, events: context.events.slice(0, PICK_COUNT), actions: [{ type: "events" }], chips: [chip("course"), chip("weather"), chip("recommend")],
    }
    : { emotion: "sad", line: ["지금 하는 행사는 못 찾았슈.", "I couldn't find any events right now.", "開催中のイベントは見つかりませんでした。", "没有找到正在举行的活动。"], actions: [{ type: "events" }], chips: [chip("recommend"), kindChip("culture")] }),
  course: (context, want) => (want.minutes
    ? {
      emotion: "cheer", line: ["{hours}시간 코스를 짜 줄게유. 바로 볼까유?", "I'll plan {hours} hours for you. See it now?", "{hours}時間コースを作ります。見てみる?", "我来排{hours}小时的路线，现在看看？"],
      values: { hours: want.minutes / 60 }, actions: [{ type: "course", minutes: want.minutes }], chips: [chip("weather"), chip("recommend")],
    }
    : {
      emotion: "think", line: ["시간이 얼마나 있슈?", "How much time do you have?", "時間はどのくらいある?", "你有多少时间？"],
      chips: COURSE_CHOICES.map(({ minutes, sign, label }) => ({ sign, label, message: { topic: "course", want: { minutes } } })),
    }),
  saved: (context) => (context.savedIdle.length > 0
    ? {
      emotion: "love", line: ["아직 일정에 안 넣은 데예유. 달력을 누르면 날짜를 골라유.", "Not planned yet. Tap the calendar to pick a day.", "まだ予定に入れていない場所です。カレンダーで日を選べます。", "这些还没排进行程，点日历选日期。"],
      places: context.savedIdle.slice(0, PICK_COUNT).map((place) => ({ place, trip: getTrip(place, context.here), reason: null })), actions: [{ type: "saved" }], chips: [chip("course"), chip("next")],
    }
    : { emotion: "wink", line: ["아직 저장한 데가 없슈. 맘에 드는 데 하트를 눌러 봐유.", "Nothing saved yet. Tap the heart on places you like.", "まだ保存した場所がありません。ハートを押してね。", "还没有收藏，点喜欢的地方的爱心吧。"], chips: [chip("recommend"), chip("events")] }),
  pay: (context) => {
    const accepting = { ...context, places: context.places.filter((place) => place.paymentMethods?.length > 0) };
    const picks = [...pickPlaces(accepting, { kind: "market" }), ...pickPlaces(accepting, { kind: "food" })].slice(0, PICK_COUNT);
    return picks.length > 0
      ? { emotion: "wink", line: ["지역 상품권을 받는 데예유. 결제 전에 매장에서 한 번 더 확인해유.", "These take local vouchers. Check with the shop before paying.", "地域の商品券が使えるお店です。支払い前に確認してね。", "这些店收本地代金券，付款前请再确认。"], places: picks, chips: [kindChip("market"), kindChip("food")] }
      : { emotion: "think", line: ["근처에서 상품권 받는 데를 못 찾았슈.", "I couldn't find places that take vouchers nearby.", "近くで商品券が使える所は見つかりませんでした。", "附近没找到收代金券的店。"], chips: [kindChip("market"), kindChip("food")] };
  },
  quest: (context) => ({
    emotion: "cheer", places: pickPlaces({ ...context, places: context.quests }, { isAny: true }),
    line: context.activeCount > 0
      ? ["하고 있는 퀘스트가 {count}개예유. 가까운 퀘스트도 골라 봤슈.", "You have {count} quests going. Here are more nearby.", "進行中のクエストは{count}件。近くのクエストも選びました。", "进行中的任务有{count}个，附近的也挑了几个。"]
      : ["장소를 눌러서 퀘스트를 시작해유. 끝내면 꿈돌이를 만나유!", "Tap a place to start its quest. Finish to meet a new Ggumdori!", "場所を押してクエスト開始。終えるとクムドリに会えるよ!", "点地点开始任务，完成就能遇到新的Ggumdori！"],
    values: { count: context.activeCount }, actions: [{ type: "view", view: "quests" }, { type: "how-to" }], chips: [chip("recommend"), chip("course")],
  }),
  tashu: (context) => {
    const chips = [kindChip("nature"), chip("weather"), chip("course")];
    const places = context.places.filter((place) => place.category === "tashu")
      .map((place) => ({ place, trip: getTrip(place, context.here), reason: null }))
      .filter(({ trip }) => trip)
      .sort((left, right) => left.trip.distanceMeters - right.trip.distanceMeters)
      .slice(0, PICK_COUNT);
    return places.length > 0
      ? { emotion: "excited", places, line: ["타슈는 대전 공공자전거예유. 가까운 대여소부터 보여 줄게유. 헬멧은 꼭 써유!", "Tashu is Daejeon's public bike. Here are the closest stations. Wear a helmet!", "タシュは大田の公共自転車。近い貸出所から見せるね。ヘルメットを忘れずに!", "Tashu是大田公共自行车，先看看最近的站点。记得戴头盔！"], chips }
      : { emotion: "think", line: ["타슈는 대전 공공자전거예유. 대여소 위치는 아직 못 받았슈.", "Tashu is Daejeon's public bike. I don't have the station list yet.", "タシュは大田の公共自転車。貸出所の情報はまだ取得できていません。", "Tashu是大田公共自行车，站点信息还没有拿到。"], chips };
  },
  guide: () => ({ emotion: "wave", line: ["관광안내소, 투어, 걷기 길을 모아 뒀슈.", "I've gathered info desks, tours and walks.", "案内所、ツアー、散歩道をまとめました。", "我整理了咨询处、导览和步行路线。"], actions: [{ type: "help" }, { type: "call", number: "1330" }], chips: [chip("luggage"), chip("recommend")] }),
  luggage: () => ({
    emotion: "wink", line: ["대전역 근처 대전트래블라운지에서 짐을 무료로 맡아 줘유. 매일 09:00~21:00이고, 설과 추석 연휴에는 쉬어유.", "Daejeon Travel Lounge near Daejeon Station keeps luggage for free, daily 09:00–21:00 except Seollal and Chuseok holidays.", "大田駅近くの大田トラベルラウンジで荷物を無料で預かってくれます。毎日09:00~21:00、旧正月と秋夕の連休は休みです。", "大田站附近的大田旅行休息室免费寄存行李，每天09:00~21:00，春节和中秋连休休息。"],
    actions: [{ type: "help" }, { type: "call", number: "042-226-8410" }], chips: [chip("recommend"), kindChip("bread")],
  }),
  facility: () => ({
    emotion: "think", line: ["와이파이, 현금, 교통카드, 막차 같은 자료는 아직 없슈. 1330이 하루 내내 알려 주고, 관광안내소에 물어봐도 돼유.", "I don't have data on Wi-Fi, cash, transit cards or last trains yet. 1330 answers around the clock, and info desks can help too.", "Wi-Fi、現金、交通カード、終電の情報はまだありません。1330が24時間案内してくれます。案内所でも聞けます。", "我还没有Wi-Fi、取现、交通卡、末班车的资料。1330全天都能咨询，也可以问旅游咨询处。"],
    actions: [{ type: "call", number: "1330" }, { type: "help" }], chips: [chip("guide"), chip("next")],
  }),
  toilet: () => ({ emotion: "think", line: ["화장실 자료는 제가 갖고 있지 않어유. 네이버 지도에서 가까운 데를 바로 찾아 줄게유. 지하철역에는 늘 있어유.", "I don't have restroom data, but NAVER Map can find the closest one now. Every subway station has one.", "トイレの情報は持っていませんが、NAVER地図で近くをすぐ探せます。地下鉄駅には必ずあります。", "我没有洗手间资料，不过可以用NAVER地图马上找最近的。每个地铁站都有。"], actions: [{ type: "search", query: "화장실" }, { type: "help" }], chips: [kindChip("cafe"), chip("guide")] }),
  emergency: () => ({
    emotion: "surprised", line: ["다쳤거나 급하면 119, 도난이나 분실은 112예유. 외국어 안내는 1330이 도와줘유.", "Call 119 for injuries, 112 for theft or loss. 1330 helps in other languages.", "けがは119、盗難・紛失は112へ。1330は外国語で案内してくれます。", "受伤拨119，被盗或丢失拨112，外语咨询拨1330。"],
    actions: [{ type: "call", number: "119" }, { type: "call", number: "112" }, { type: "call", number: "1330" }], chips: [chip("guide")],
  }),
  pharmacy: () => ({
    emotion: "think", line: ["네이버 지도에서 가까운 약국을 찾아 줄게유. 가기 전에 문을 열었는지 확인해유. 급하게 아프면 119예유.", "NAVER Map can find a pharmacy near you. Check that it's open first. For urgent illness, call 119.", "NAVER地図で近くの薬局を探せます。行く前に営業中か確認してね。急病は119へ。", "可以用NAVER地图找附近的药店，去之前先看看是否营业。急病请拨119。"],
    actions: [{ type: "search", query: "약국" }, { type: "call", number: "1330" }, { type: "call", number: "119" }], chips: [chip("guide")],
  }),
  // 못 먹는 음식이 있는 사람에게는 추측해서 권하지 않고, 가게에 보여 줄 국문 문장을 알려 줍니다.
  diet: () => ({
    emotion: "think", line: ["채식, 할랄, 알레르기 자료는 없어서 함부로 권하지 않을게유. 가게에 이렇게 물어봐유. \"{ask}\"", "I don't have vegetarian, halal or allergy data, so I won't guess. Show this to the staff: \"{ask}\" (Does it contain meat, seafood or broth?)", "ベジタリアン、ハラール、アレルギーの情報がないので、推測では勧めません。お店でこれを見せてね。「{ask}」(肉、魚介、だしは入っていますか?)", "我没有素食、清真、过敏的资料，不会乱推荐。请把这句给店员看：“{ask}”（里面有肉、海鲜或高汤吗？）"],
    values: { ask: "고기, 해산물, 육수가 들어가나요?" },
    actions: [{ type: "search", query: "채식 식당" }, { type: "call", number: "1330" }], chips: [chip("guide"), kindChip("cafe")],
  }),
  safety: () => ({
    emotion: "think", line: ["밤에는 큰길로 댕기고, 늦으면 택시를 타유. 무섭거나 위험하면 바로 112에 전화해유. 외국어 안내는 1330이에유.", "At night, keep to the main streets and take a taxi if it's late. If you feel unsafe, call 112 right away. 1330 helps in other languages.", "夜は大通りを歩き、遅くなったらタクシーを使ってね。怖いと感じたらすぐ112へ。外国語の案内は1330です。", "晚上走大路，太晚就打车。感到害怕或危险请马上拨112，外语咨询拨1330。"],
    actions: [{ type: "call", number: "112" }, { type: "call", number: "1330" }], chips: [chip("next"), chip("guide")],
  }),
  allnight: () => ({
    emotion: "think", line: ["24시간 여는 가게 자료는 없슈. 네이버 지도에서 지금 문 연 데를 찾아봐유.", "I don't have data on places open 24 hours. Try NAVER Map to see what's open now.", "24時間営業のお店の情報はありません。NAVER地図で今開いている所を探してみてね。", "我没有24小时营业店铺的资料。用NAVER地图看看现在开着的地方吧。"],
    actions: [{ type: "search", query: "24시간 영업" }, { type: "call", number: "1330" }], chips: [kindChip("stay"), chip("next")],
  }),
  taxi: () => ({
    emotion: "wave", line: ["큰길에서 손을 들거나 카카오T 앱으로 불러유. 장소를 누르면 기사님께 보여 줄 카드도 있어유.", "Wave one down on a main street or use the Kakao T app. Tap a place to find a card to show the driver.", "大通りで手を挙げるか、Kakao Tアプリで呼べます。場所を押すと運転手に見せるカードもあります。", "可以在大路边招手，或用Kakao T叫车。点开地点，还有给司机看的卡片。"],
    chips: [chip("recommend"), chip("next"), chip("guide")],
  }),
  lost: () => ({
    emotion: "surprised", line: ["괜찮어유. 홈 지도에서 지금 위치를 볼 수 있어유. 말로 물어보고 싶으면 1330에 전화해유.", "It's okay. The home map shows where you are. Call 1330 if you'd rather ask someone.", "大丈夫。ホームの地図で今いる場所が見られます。話して聞きたいときは1330へ。", "别担心。首页地图能看到你现在的位置，想找人问可以拨1330。"],
    actions: [{ type: "view", view: "home" }, { type: "call", number: "1330" }], chips: [chip("next"), chip("guide")],
  }),
  photo: () => ({ emotion: "wink", line: ["좋아유, 같이 찍어유! 하나, 둘, 셋!", "Let's take one together! One, two, three!", "いいね、一緒に撮ろう! はい、チーズ!", "好呀，一起拍！一二三！"], actions: [{ type: "photo" }], chips: [chip("events"), kindChip("nature")] }),
  game: () => ({ emotion: "excited", line: ["한 판 할까유? 밖이 궁금하면 행사도 있어유.", "Fancy a game? Or see what's on outside.", "一勝負する? 外のイベントもあるよ。", "来一局？想出门也有活动。"], actions: [{ type: "view", view: "games" }], chips: [chip("events"), chip("recommend")] }),
  dance: () => ({ emotion: "dance", line: ["그려유, 다 같이 춤춰유!", "Yes! Everybody dance!", "いいよ、みんなで踊ろう!", "好呀，大家一起跳！"], effect: "dance", chips: [chip("recommend"), chip("game")] }),
  thanks: () => ({ emotion: "love", line: vary("thanks"), chips: [chip("next"), chip("recommend"), chip("events")] }),
  ...Object.fromEntries(SMALL_TALKS.map(({ id, emotion, lines, actions, chips }) => [id, () => ({
    emotion, actions, line: takeTurn(id, lines), chips: chips.map(toChip),
  })])),
  hours: (context, want) => showHours(context, want.places),
  ...Object.fromEntries(Object.entries(MENUS).map(([id, { chips, ...menu }]) => [id, () => ({ ...menu, chips: chips.map(toChip) })])),
};

/**
 * 입력: 앱 상황, 고른 단추의 물음 { topic, want }, 말하는 캐릭터의 그림 경로, 이미 보여 준 장소 ID 집합.
 * 출력: 답 { emotion, line, values, places, events, actions, chips, party, effect }.
 *       party 는 새로 알게 된 동행이고, effect 가 "dance" 면 다 함께 춤춘다.
 * 역할: 단추의 물음에 답하고, 이어서 고를 단추를 붙인다.
 * 호출 예시: answer(context, { topic: "recommend", want: { kind: "bread" } }, ref, new Set())
 */
export function answer(context, { topic, want = {} }, ref, seen = new Set()) {
  if (topic === "hello") return openTalk(context, ref);
  const reply = ANSWERS[topic](context, want, seen);
  if (topic === "help") return reply;
  // 차림표는 단추가 많아 끝이 가려질 수 있으므로, 돌아가는 단추를 맨 앞에 둡니다.
  return { ...reply, chips: MENUS[topic] ? [chip("help"), ...reply.chips] : withHelp(reply.chips) };
}

/** 검사에서 모든 문장이 네 언어를 갖췄는지 볼 때 쓴다. */
export const GUIDE_LABELS = [
  ...Object.values(KINDS).map(({ label }) => label), ...Object.values(PARTIES).map(({ label }) => label),
  ...Object.values(CHIPS).map(({ label }) => label), ...COURSE_CHOICES.map(({ label }) => label),
  ...Object.values(SPECIALTIES).map(([, line]) => line), ...Object.values(MENUS).map(({ line }) => line),
];
