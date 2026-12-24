// 산책로의 캐릭터가 여행을 돕는 머리입니다. 물음을 알아듣고, 지금 상황에 맞는 답과 되물음을 고릅니다.
// 화면과 통신은 다루지 않습니다. 필요한 자료는 app.js 가 context 로 넘겨주고, 대화 화면은 companion-talk.js 가 그립니다.
// 외부 AI 를 부르지 않으므로 키도 비용도 없고, 앱이 이미 받아 둔 자료에 없는 사실은 지어내지 않습니다.
//
// 문장은 [국문, 영문, 일문, 중문(간체)] 입니다. 국문은 캐릭터의 말이므로 충청도 사투리로 적고, 단추에 쓰는 label 은 표준어로 적습니다. 번체는 companion-talk.js 가 간체에서 바꿉니다.
import { getVoice } from "./companion-lines.js";
import { findSmallTalk, SMALL_TALKS } from "./companion-smalltalk.js";
import { searchPlaces } from "./place-search.js";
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

// 추천할 수 있는 장소 종류입니다. art 는 카테고리 그림, sign 은 안내 그림, isMatch 는 그 종류의 장소인지, words 는 물음에서 찾는 낱말입니다.
const KINDS = {
  bread: {
    art: "bread", label: ["빵집", "Bakeries", "パン屋", "面包店"], isMatch: (place) => place.placeKind === "bread" || place.category === "bread" || /성심당|빵|베이커리/.test(place.placeNameKo),
    words: /빵|베이커리|성심당 같은|튀김소보로|パン|ベーカリー|面包|麵包|\b(?:bakery|bakeries|bread|pastry)/i,
  },
  cafe: {
    sign: "snack", label: ["카페", "Cafés", "カフェ", "咖啡馆"], isMatch: (place) => place.placeKind === "cafe",
    words: /카페|커피|디저트|케이크|カフェ|コーヒー|喫茶|咖啡|甜点|甜點|\b(?:cafe|café|coffee|dessert)/i,
  },
  food: {
    art: "noodle", label: ["밥집", "Places to eat", "食事", "餐馆"], isMatch: (place) => place.placeKind === "food",
    words: /배고|배가 고|맛집|밥|식사|먹|점심|저녁|아침|칼국수|국밥|두부|식당|お腹|ごはん|食べ|食事|ランチ|グルメ|レストラン|饿|餓|吃|美食|餐|午饭|晚饭|\b(?:hungry|eat\b|food|lunch|dinner|restaurant|noodle)/i,
  },
  nature: {
    art: "nature", label: ["자연", "Nature", "自然", "自然"], isMatch: (place) => place.category === "nature",
    words: /자연|산책|공원|숲|수목원|호수|등산|꽃|바람 쐬|自然|公園|森|湖|散歩|花|公园|森林|散步|爬山|\b(?:nature|park|forest|lake|hike|hiking|flower)/i,
  },
  science: {
    art: "science", label: ["과학", "Science", "科学", "科学"], isMatch: (place) => place.category === "science",
    words: /과학|천문|우주|박물관|科学|宇宙|天文|博物館|博物馆|\b(?:science|astronomy|space\b|museum)/i,
  },
  culture: {
    art: "culture", label: ["전시·문화", "Arts", "アート", "艺术"], isMatch: (place) => place.category === "culture",
    words: /전시|미술|문화|예술|갤러리|공방|美術|展示|文化|アート|美术|艺术|藝術|展览|\b(?:art\b|gallery|exhibition|culture)/i,
  },
  heritage: {
    art: "heritage", label: ["역사", "History", "歴史", "历史"], isMatch: (place) => place.category === "heritage" && place.placeKind !== "stay",
    words: /역사|유적|옛날|근대|한옥|고택|歴史|遺跡|歷史|历史|古迹|\b(?:history|historic|heritage)/i,
  },
  market: {
    art: "market", label: ["시장·쇼핑", "Markets & shops", "市場・買い物", "市场·购物"], isMatch: (place) => place.category === "market",
    words: /시장|쇼핑|기념품|선물|굿즈|백화점|市場|買い物|お土産|ショッピング|市场|购物|購物|纪念品|伴手礼|\b(?:market|shopping|souvenir|gift)/i,
  },
  spa: {
    art: "spa", label: ["온천", "Hot springs", "温泉", "温泉"], isMatch: (place) => place.category === "spa",
    words: /온천|족욕|찜질|사우나|温泉|足湯|サウナ|溫泉|泡脚|\b(?:spa\b|hot spring|sauna)/i,
  },
  sport: {
    art: "sport", label: ["스포츠", "Sports", "スポーツ", "运动"], isMatch: (place) => place.category === "sport",
    words: /야구|한화|이글스|축구|스포츠|운동|野球|スポーツ|棒球|运动|運動|\b(?:baseball|sports?|stadium|soccer)/i,
  },
  stay: {
    art: "stay", label: ["숙소", "Places to stay", "宿泊", "住宿"], isMatch: (place) => place.placeKind === "stay",
    words: /숙소|호텔|모텔|게스트하우스|잘 곳|묵을|ホテル|宿|泊ま|酒店|住宿|旅馆|\b(?:hotel|hostel|stay|accommodation)/i,
  },
};

// 누구와 다니는지입니다. sign 은 pictures.js 의 안내 그림입니다.
const PARTIES = {
  solo: { sign: "walk", label: ["혼자", "Just me", "ひとり", "一个人"], words: /혼자|나 홀로|一人で|ひとり|一个人|一個人|\b(?:alone|by myself|solo)/i },
  pair: { sign: "heart", label: ["친구·연인", "Friends or partner", "友だち・恋人", "朋友·恋人"], words: /친구|연인|남자친구|여자친구|커플|데이트|友だち|友達|恋人|デート|朋友|情侣|约会|\b(?:friends?|partner|couple|date\b)/i },
  kids: { sign: "child", label: ["아이와", "With kids", "子ども連れ", "带孩子"], words: /아이(?!스|디)|애들|애기|아기|자녀|유모차|子ども|子供|赤ちゃん|孩子|宝宝|小孩|\b(?:kids?|child|baby)/i },
  elders: { sign: "cane", label: ["어른 모시고", "With older family", "年配の家族と", "带长辈"], words: /부모님|엄마|아빠|어머니|아버지|할머니|할아버지|어르신|両親|祖父|祖母|父母|爸妈|长辈|\b(?:parents?|grandm|grandf)/i },
};

// 장소 추천이 아닌 물음입니다. 위에 있는 것부터 살핍니다.
const TOPICS = [
  ["emergency", /응급|다쳤|다쳐|다침|아파|아프|병원|경찰|도둑|소매치기|신고|지갑.*(잃|없)|여권.*(잃|없)|잃어버|救急|病院|警察|怪我|けが|痛い|盗まれ|なくし|急救|医院|醫院|報警|报警|受伤|受傷|不舒服|疼|丢了|丟了|\b(?:emergency|hospital|doctor|police|ambulance|stolen|pickpocket|hurt|injur|sick|lost my)/i],
  ["pharmacy", /약국|약 ?(사|파)|편의점|薬局|コンビニ|药店|藥局|药局|便利店|\b(?:pharmacy|drug ?store|medicine|convenience store)/i],
  ["lost", /길.*잃|여기가? 어디|지금 어디|迷った|迷子|道に迷|ここはどこ|迷路|我在哪|\b(?:i['’]?m lost|am lost|got lost|where am i)/i],
  ["luggage", /짐 ?(맡|보관|을)|캐리어|보관함|물품 ?보관|荷物|コインロッカー|スーツケース|行李|寄存|\b(?:luggage|locker|suitcase)/i],
  // 24시간은 몇 시간짜리 코스를 묻는 말이 아니라 문 여는 시간을 묻는 말입니다.
  ["allnight", /24 ?(?:시간|h\b|hours?|時間|(?:个)?小时|(?:個)?小時).*(?:영업|가게|식당|여는|편의|문|open|shop|store|営業|店|营业|營業)|(?:영업|가게|식당|open|営業|营业|營業).*24|밤새|심야|深夜|通宵|\b(?:open late|all[- ]night)/i],
  ["facility", /와이파이|wi-?fi|에이티엠|현금 ?(인출|지급)|환전|유심|이심|충전|교통 ?카드|티머니|막차|첫차|24 ?시간|両替|現金|充電|終電|始発|换钱|換錢|兑换|兌換|取钱|充电|末班|首班|交通卡|\b(?:atm|cash|currency|e?sim|charg(?:e|er|ing)|t-?money|transit card|ktx|last (?:train|bus|subway)|24 ?(?:hours|h|\/7))\b/i],
  // 못 먹는 음식을 잘못 권하면 안 되므로 음식 추천보다 먼저 봅니다.
  ["diet", /채식|비건|할랄|알레르기|알러지|글루텐|못 먹|ベジタリアン|ヴィーガン|ビーガン|ハラー?ル|アレルギー|素食|清真|过敏|過敏|\b(?:vegan|vegetarian|halal|kosher|allerg|gluten)/i],
  ["safety", /안전|위험|무서|밤길|밤에.*(걸|혼자|다녀)|危ない|安全|危険|怖い|夜道|危险|危險|晚上.*走|\b(?:safe|safety|dangerous|scary)\b/i],
  ["toilet", /화장실|トイレ|お手洗い|洗手间|洗手間|厕所|\b(?:toilet|restroom|bathroom)/i],
  ["dance", /춤|댄스|踊|ダンス|跳舞|\b(?:dance)/i],
  ["photo", /사진|카메라|찍|写真|撮|拍照|照片|相机|\b(?:photo|picture|camera|selfie)/i],
  ["game", /게임|심심|지루|ゲーム|退屈|ひま|游戏|遊戲|无聊|\b(?:game|bored)/i],
  ["saved", /저장|찜(?!질|닭)|하트|保存|お気に入り|收藏|\b(?:saved|bookmark)/i],
  ["events", /축제|행사|공연|이벤트|祭り?|イベント|公演|ライブ|庆典|慶典|活动|活動|演出|\b(?:festival|event|concert|show)/i],
  ["pay", /온누리|온통대전|상품권|지역화폐|할인|商品券|地域通貨|代金券|优惠|\b(?:voucher|gift certificate|local currency)/i],
  ["quest", /퀘스트|미션|인증|認証|认证|認證|\bcheck ?in|\bverif|경험치|뱃지|보상|레벨|クエスト|バッジ|ミッション|任务|任務|徽章|奖励|\b(?:quest|mission|badge|reward|level)/i],
  ["tashu", /타슈|자전거|따릉이|自転車|自行车|单车|單車|\b(?:bike|bicycle|tashu)/i],
  ["taxi", /택시|タクシー|出租车|計程車|出租車|打车|\b(?:taxi|cab)\b/i],
  ["next", /다음|어디로 가|길 ?(찾|안내|좀)|어떻게 가|늦|도착|버스|지하철|택시|교통|次|行き方|道順|バス|地下鉄|タクシー|下一|怎么走|怎麼走|怎么去|公交|地铁|出租车|\b(?:next|directions?|how (do|can) (i|we) get|bus|subway|taxi|late\b)/i],
  ["guide", /안내소|투어|해설|시티 ?투어|案内所|ツアー|咨询处|旅游团|导览|\b(?:tourist info|information cent|tour\b)/i],
  ["course", /코스|일정|계획|하루|반나절|\d+ ?시간|시간.*(있|남|비)|\d+ ?hours?|コース|予定|プラン|\d+ ?時間|行程|计划|\d+ ?(个)?(小时|小時)|\b(?:plan|itinerary|course|half a? ?day)/i],
  ["weather", /날씨|비(가|도|는| 와| 오|와|올|오)|우산|기온|몇 도|추워|추운|더워|더운|天気|雨|傘|気温|寒い|暑い|天气|天氣|下雨|伞|温度|好冷|好热|\b(?:weather|rain|umbrella|temperature|cold|hot\b)/i],
  ["thanks", /고마|감사|최고|잘했|ありがと|最高|谢谢|謝謝|太棒|\b(?:thank|thx|great job)/i],
  ["who", /누구(야|니|세요|예요)|이름이|이름은|자기소개|誰|だれ|名前|你是谁|你叫什么|\b(?:who are you|your name)/i],
  ["help", /도와|도움|뭐 ?(할 수|물어)|무엇을|사용법|이용 ?방법|(앱|이거).*(어떻게|쓰는)|助けて|何ができ|使い方|帮|幫|能做什么|怎么用|怎麼用|\b(?:help|what can you|how (?:do|can|to|does).*(?:use|work|app))/i],
  ["hello", /안녕|하이|반가|^야$|こんにち|やあ|おはよう|你好|您好|嗨|\b(?:hello|hi|hey)/i],
  ["another", /다른|말고|별로|싫어|ほか|他の|別の|別的|别的|换(一|个|別|别)|換|\b(?:else|another|other|different)/i],
  ["recommend", /추천|어디|갈 ?곳|갈 ?만|뭐 하지|뭐 할|볼거리|아무|おすすめ|どこ|見どころ|推荐|推薦|哪里|哪儿|哪裡|\b(?:recommend|suggest|where|what should|anything)/i],
];
const MORE_WORDS = /다른|또 |말고|\b(?:another|other|else)\b|ほか|他の|別の|別的|别的/i;
const WHERE_WORDS = /어디|갈 ?(곳|만)|where|どこ|哪/i;
// 장소 이름의 첫 낱말이어도 그 장소를 가리키지 않는 지역 이름입니다.
const AREA_NAMES = /^(?:대전(?:역|시|광역시|시립|시민)?|유성구?|엑스포|국립.*|the|old|new|daejeon|museum|hotel|cafe|大田.*|国立.*|國立.*)$/i;
const HOURS_WORDS = /몇 ?시|운영|영업|열어|열었|닫|문 ?여|휴무|open|clos|hours|時間|何時|営業|休み|几点|幾點|营业|营業|开门|開門|关门/i;
// 물음에 짧게 답한 말입니다.
const YES_WORDS = /^(응+|네+|넵|예|그래|좋아요?|ㅇㅇ|ㅇㅋ|오케이|yes|yeah|yep|ok|okay|sure|はい|うん|お願い(します)?|好|好的|好呀|是|嗯)[\s!.~]*$/i;
const NO_WORDS = /^(아니요?|아뇨|ㄴㄴ|no|nope|いいえ|いや|不|不要|不用)[\s!.~]*$/i;
const INDOOR_WORDS = /실내|비 안 맞|屋内|室内|\b(?:indoor|inside)/i;
const NEAR_WORDS = /가까|근처|주변|걸어|도보|近|歩い|附近|走路|\b(?:near|close|walk)/i;

// 캐릭터마다 가장 잘 아는 일입니다. 말을 걸면 이것부터 권합니다. [주제, 첫인사]
const SPECIALTIES = {
  "default-1": ["recommend", ["뭐든지 물어봐유. 대전은 제가 훤해유!", "Ask me anything. I know Daejeon well!", "何でも聞いて。大田なら任せて!", "尽管问吧，大田我最熟！"]],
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
  joke: { sign: "speaker", label: ["농담 하나 더", "Another joke", "もう一つ冗談", "再来一个笑话"] },
  dance: { sign: "xp", label: ["같이 춤추기", "Dance together", "一緒に踊る", "一起跳舞"] },
  help: { sign: "note", label: ["뭘 물어볼까?", "What can I ask?", "何が聞ける?", "能问什么？"] },
  any: { sign: "map", label: ["아무거나 좋아요", "Surprise me", "おまかせ", "随便"] },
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
  keep: [
    ["좋아유! 이름을 누르면 자세히 보고, 달력을 누르면 일정에 넣어유.", "Great! Tap a name for details, or the calendar to add it to your plan.", "よかった! 名前で詳しく、カレンダーで予定に入れられます。", "太好了！点名字看详情，点日历加入行程。"],
    ["잘 골랐슈! 달력을 누르면 오늘 갈 데로 적어 둘게유.", "Good pick! Tap the calendar and I'll put it in your plan.", "いい選択! カレンダーを押すと予定に入れるよ。", "选得好！点日历就帮你写进行程。"],
  ],
  thanks: [
    ["헤헤, 도움이 됐다니 기뻐유!", "Hehe, glad I could help!", "えへへ、役に立ててうれしい!", "嘿嘿，能帮上忙真开心！"],
    ["뭘 이런 걸 가지구유. 또 물어봐유!", "It was nothing. Ask me again any time!", "たいしたことないよ。また聞いてね!", "小事一桩，随时再问我！"],
    ["제가 더 고맙쥬. 다음은 워디로 갈까유?", "Thank you! Where shall we go next?", "こちらこそ。次はどこへ行く?", "该我谢谢你。接下来去哪儿？"],
  ],
  unknown: [
    ["그건 아직 잘 모르겄슈. 이런 건 바로 알려 줄 수 있어유.", "I don't know that one yet. I can help with these.", "それはまだ分かりません。これならすぐ答えられます。", "这个我还不太懂，这些可以马上告诉你。"],
    ["그건 제가 모르는 얘기네유. 갈 데나 날씨, 축제는 훤해유!", "That one's beyond me. But I know places, weather and festivals!", "それは知らないなあ。行き先や天気、お祭りなら任せて!", "这个我不清楚，不过去处、天气和庆典我都熟！"],
    ["음, 쪼끔 다르게 물어봐 줄래유? 장소 이름을 적어도 돼유.", "Hmm, could you put it another way? A place name works too.", "うーん、別の言い方で聞いてくれる? 場所の名前でもいいよ。", "嗯，换个说法问问？写地名也可以。"],
  ],
};
const lineTurns = new Map();
function takeTurn(key, lines) {
  const count = lineTurns.get(key) || 0;
  lineTurns.set(key, count + 1);
  return lines[count % lines.length];
}
const vary = (key) => takeTurn(key, VARIED_LINES[key]);

const chip = (id, message = {}) => ({ ...(CHIPS[id] || KINDS[id]), message: { topic: id, ...message } });
const kindChip = (kind) => ({ art: KINDS[kind].art, sign: KINDS[kind].sign, label: KINDS[kind].label, message: { topic: "recommend", want: { kind } } });

/**
 * 입력: 사용자가 적은 글.
 * 출력: { topic, want }. 알아듣지 못하면 topic 은 "".
 * 역할: 낱말을 보고 무엇을 묻는지, 어떤 조건(종류·실내·가까운 곳·동행)을 붙였는지 가려낸다.
 * 호출 예시: understand("비 오는데 아이랑 갈 만한 실내 있어?") // { topic: "recommend", want: { isIndoor: true, party: "kids" } }
 */
export function understand(text) {
  const want = {};
  const kind = Object.keys(KINDS).find((key) => KINDS[key].words.test(text));
  // "빵 말고"는 빵을 찾는 말이 아닙니다.
  if (kind && !/말고|빼고/.test(text)) want.kind = kind;
  if (INDOOR_WORDS.test(text)) want.isIndoor = true;
  if (NEAR_WORDS.test(text)) want.isNear = true;
  const party = Object.keys(PARTIES).find((key) => PARTIES[key].words.test(text));
  if (party) want.party = party;
  const hours = Number(text.match(/(\d{1,2}) ?(시간|hours?|時間|个小时|小时|小時)/i)?.[1]);
  if (hours > 0) want.minutes = Math.min(hours, 10) * 60;
  else if (/반나절|half a? ?day|半日|半天/i.test(text)) want.minutes = 240;
  else if (/하루|종일|all day|一日|1日|一整天/i.test(text)) want.minutes = 480;

  let topic = TOPICS.find(([, words]) => words.test(text))?.[0] || "";
  // 갈 곳이나 여행 정보를 함께 물으면 그 물음에 답하고, 그렇지 않을 때만 잡담으로 받습니다.
  const smallTalk = findSmallTalk(text);
  if (smallTalk === "distress") return { topic: smallTalk, want: {} };
  // "다리 아파"는 다친 것이 아니라 쉬고 싶은 말입니다.
  const isJustChat = ["", "hello", "thanks", "another", "recommend", "game", "who", "help"].includes(topic) || (smallTalk === "tired" && topic === "emergency" && !/다쳤|다쳐|다침|병원/.test(text));
  if (smallTalk && isJustChat && !want.kind && !WHERE_WORDS.test(text)) return { topic: smallTalk, want: {} };
  // "심심한데 어디 가지?"는 게임이 아니라 갈 곳을 묻는 말입니다.
  if (topic === "game" && !/게임|game|ゲーム|游戏|遊戲/i.test(text) && WHERE_WORDS.test(text)) topic = "recommend";
  // "비 오는데 어디 가지?"는 날씨가 아니라 비를 피할 곳을 묻는 말입니다.
  if (topic === "weather" && WHERE_WORDS.test(text)) return { topic: "recommend", want: { ...want, isIndoor: true } };
  // "근처 빵집 추천"처럼 종류가 분명하면 추천이 먼저이고, "축제에서 사진"처럼 다른 일이 분명하면 그 일이 먼저입니다.
  const isAboutPlaces = Object.keys(want).some((key) => key !== "minutes");
  if (isAboutPlaces && MORE_WORDS.test(text)) want.isMore = true;
  if (isAboutPlaces && ["", "recommend", "another", "next", "weather", "help", "hello", "thanks"].includes(topic)) return { topic: "recommend", want };
  return { topic, want };
}

/**
 * 입력: 사용자가 적은 글, 대전 전체 장소, 기준 위치(없으면 거리는 보지 않는다).
 * 출력: 글에 이름이 들어 있는 장소. 없으면 null.
 * 역할: "성심당 몇 시까지 해?"처럼 이름을 콕 집은 물음을 먼저 알아듣는다.
 * 호출 예시: findNamedPlace("한밭수목원 어떻게 가?", context.places, context.here)?.placeName
 */
export function findNamedPlace(text, places, here = null) {
  const toKey = (value) => String(value || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
  const key = toKey(text);
  const named = places
    .map((place) => ({ place, size: Math.max(...[place.placeName, place.placeNameKo].map(toKey).map((name) => (name.length >= 3 && key.includes(name) ? name.length : 0))) }))
    .filter(({ size }) => size > 0)
    .sort((left, right) => right.size - left.size);
  if (named.length > 0) return named[0].place;
  // "성심당 몇 시까지 해?"처럼 지점을 빼고 적으면 그 이름으로 시작하는 곳 가운데 가까운 곳으로 봅니다.
  const heard = understand(text);
  if (!heard.want.kind && !heard.want.isNear) {
    const branches = places.filter((place) => [place.placeName, place.placeNameKo].some((name) => {
      const [head, ...rest] = String(name || "").trim().split(/\s+/);
      return rest.length > 0 && toKey(head).length >= 3 && !AREA_NAMES.test(head) && key.includes(toKey(head));
    }));
    const getDistance = (place) => (here && getTrip(place, here)?.distanceMeters) || 0;
    if (branches.length > 0) return branches.sort((left, right) => getDistance(left) - getDistance(right))[0];
  }
  // 한 낱말만 적었으면 "한밭"처럼 이름의 일부여도 찾습니다. "빵집"처럼 종류를 적은 것은 추천으로 넘깁니다.
  const isWord = key.length >= 2 && !/\s/.test(text.trim()) && heard.topic === "";
  return isWord ? searchPlaces(places, text)[0] || null : null;
}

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

/**
 * 입력: 앱 상황, 말하는 캐릭터의 그림 경로, 먼저 꺼낸 귀띔(없으면 null).
 * 출력: 대화를 여는 답.
 * 역할: 캐릭터가 잘 아는 일을 소개하고, 귀띔이 있으면 그 이야기부터 잇는다.
 * 호출 예시: const reply = openTalk(context, ref, null)
 */
export function openTalk(context, ref, tip = null) {
  const [specialty, line] = SPECIALTIES[getVoice(ref)];
  if (tip) return answer(context, tip.message, ref);
  const rest = [context.next ? "next" : "course", "recommend", "events", "weather", ...(context.savedIdle.length > 0 ? ["saved"] : []), "tashu", "luggage"];
  return {
    emotion: "wave", line,
    chips: [KINDS[specialty] ? kindChip(specialty) : chip(specialty), ...rest.filter((id) => id !== specialty).map((id) => chip(id))].slice(0, 6),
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
      chips: [...["bread", "food", "cafe", "nature", "science"].map(kindChip), chip("any", { topic: "recommend", want: { isAny: true } })],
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
      chips: [chip("recommend", { want: { party: want.party || context.party || "solo" } }), chip("course"), chip("events")],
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
      ...(want.isNear ? [] : [chip("near", again({ isNear: true }))]),
      ...(want.isIndoor || ["bread", "cafe", "food", "market", "stay"].includes(want.kind) ? [] : [chip("indoor", again({ isIndoor: true }))]),
      chip("course"),
    ],
  };
}

// 이름을 콕 집어 물은 곳의 운영 시간, 가는 시간, 도움말을 답합니다.
function describePlace(context, place, text) {
  const trip = getTrip(place, context.here);
  // 도움말은 상세 화면과 함께 쓰는 표준어라, 캐릭터가 말할 때만 말끝을 바꿉니다.
  const tip = context.language === "kor" ? context.tipOf(place).replace(/요(?=[.!?]|$)/g, "유") : context.tipOf(place);
  const hours = context.hoursOf(place);
  if (!hours && HOURS_WORDS.test(text)) {
    return {
      emotion: "think", places: [{ place, trip, reason: null }], actions: [{ type: "directions", place }],
      line: ["{place} 운영 시간은 못 받았슈. 이름을 눌러서 자세히 한번 봐유.", "I don't have the hours for {place}. Tap its name for details.", "{place}の営業時間は分かりません。名前を押して詳細を見てね。", "没有拿到{place}的开放时间，点名字看看详情吧。"],
      values: { place: place.placeName }, chips: [chip("next"), chip("recommend")],
    };
  }
  return {
    emotion: "excited", places: [{ place, trip, reason: null }],
    line: hours
      ? ["{place} 운영 시간은 {hours}예유. {tip}", "{place} is open {hours}. {tip}", "{place}の営業時間は{hours}です。{tip}", "{place}的开放时间是{hours}。{tip}"]
      : tip
        ? ["{place}! {tip}", "{place}! {tip}", "{place}! {tip}", "{place}！{tip}"]
        : ["{place}, 여기 말하는 거쥬?", "{place}, right?", "{place}、ここですね?", "{place}，是这里吧？"],
    values: { place: place.placeName, hours, tip },
    actions: [{ type: "directions", place }],
    chips: [chip("another", { topic: "recommend", want: { kind: Object.keys(KINDS).find((key) => KINDS[key].isMatch(place)), isAny: true, isMore: true } }), chip("course"), chip("next")],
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
      line: ["아직 정한 일정이 없슈. 갈 데 이름을 적으면 얼마나 걸리나 알려 줄게유.", "No plan yet. Type a place and I'll tell you how long it takes.", "まだ予定がありません。行きたい場所を書けば所要時間を教えます。", "还没有行程。写下想去的地方，我告诉你要多久。"],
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
    actions: [{ type: "search", query: "24시간 영업" }, { type: "call", number: "1330" }], chips: [chip("stay"), chip("next")],
  }),
  // 일정이 있으면 다음 갈 곳까지의 시간을, 없으면 택시를 부르는 법을 답합니다.
  taxi: (context) => (context.next ? ANSWERS.next(context) : {
    emotion: "wave", line: ["큰길에서 손을 들거나 카카오T 앱으로 불러유. 갈 데를 적으면 걸리는 시간을 알려 주고, 상세 화면에는 기사님께 보여 줄 카드도 있어유.", "Wave one down on a main street or use the Kakao T app. Type a place and I'll tell you how long it takes. Each place also has a card to show the driver.", "大通りで手を挙げるか、Kakao Tアプリで呼べます。行き先を書けば所要時間を教えます。各場所の詳細には運転手に見せるカードもあります。", "可以在大路边招手，或用Kakao T叫车。写下目的地，我告诉你要多久。地点详情里还有给司机看的卡片。"],
    chips: [chip("recommend"), chip("guide")],
  }),
  lost: () => ({
    emotion: "surprised", line: ["괜찮어유. 홈 지도에서 지금 위치를 볼 수 있어유. 말로 물어보고 싶으면 1330에 전화해유.", "It's okay. The home map shows where you are. Call 1330 if you'd rather ask someone.", "大丈夫。ホームの地図で今いる場所が見られます。話して聞きたいときは1330へ。", "别担心。首页地图能看到你现在的位置，想找人问可以拨1330。"],
    actions: [{ type: "view", view: "home" }, { type: "call", number: "1330" }], chips: [chip("next"), chip("guide")],
  }),
  photo: () => ({ emotion: "wink", line: ["좋아유, 같이 찍어유! 하나, 둘, 셋!", "Let's take one together! One, two, three!", "いいね、一緒に撮ろう! はい、チーズ!", "好呀，一起拍！一二三！"], actions: [{ type: "photo" }], chips: [chip("events"), kindChip("nature")] }),
  game: () => ({ emotion: "excited", line: ["한 판 할까유? 밖이 궁금하면 행사도 있어유.", "Fancy a game? Or see what's on outside.", "一勝負する? 外のイベントもあるよ。", "来一局？想出门也有活动。"], actions: [{ type: "view", view: "games" }], chips: [chip("events"), chip("recommend")] }),
  dance: () => ({ emotion: "dance", line: ["그려유, 다 같이 춤춰유!", "Yes! Everybody dance!", "いいよ、みんなで踊ろう!", "好呀，大家一起跳！"], effect: "dance", chips: [chip("recommend"), chip("game")] }),
  keep: () => ({ emotion: "cheer", line: vary("keep"), chips: [chip("course"), chip("next"), chip("recommend")] }),
  thanks: () => ({ emotion: "love", line: vary("thanks"), chips: [chip("next"), chip("recommend"), chip("events")] }),
  ...Object.fromEntries(SMALL_TALKS.map(({ id, emotion, lines, actions, chips }) => [id, () => ({
    emotion, actions, line: takeTurn(id, lines), chips: chips.map((name) => (KINDS[name] ? kindChip(name) : chip(name))),
  })])),
  help: () => ({ emotion: "wave", line: ["갈 데, 다음 일정, 날씨, 행사, 짐 맡기기까지 다 물어봐유. 장소 이름을 적어도 돼유.", "Ask about places, your next stop, weather, events or luggage. Place names work too.", "行き先、次の予定、天気、イベント、荷物のことも聞いてね。場所の名前でもOK。", "去处、下一站、天气、活动、寄存行李都可以问，写地名也行。"], chips: ["recommend", "next", "weather", "events", "course", "luggage"].map((id) => chip(id)), actions: [{ type: "how-to" }] }),
};

/**
 * 입력: 사용자가 적은 글, 바로 앞의 { message, reply }(없으면 null).
 * 출력: 이어지는 물음 { topic, want } 또는 바로 할 일 { action }. 앞말과 이어지지 않으면 null.
 * 역할: "응", "아니", "다른 곳은?"처럼 앞말이 있어야 뜻이 통하는 말을 알아듣는다.
 * 호출 예시: followUp("응", { message: { topic: "course", want: { minutes: 120 } }, reply }) // { action: { type: "course", minutes: 120 } }
 */
export function followUp(text, last) {
  if (!last) return null;
  const words = text.trim();
  if (YES_WORDS.test(words)) {
    if (last.reply.places?.length > 0) return { topic: "keep" };
    if (last.reply.actions?.length > 0) return { action: last.reply.actions[0] };
    return null;
  }
  const isAnother = NO_WORDS.test(words) || understand(words).topic === "another";
  if (!isAnother) return null;
  // 장소를 보여 준 뒤라면 같은 조건으로 다른 곳을, 아니면 무엇을 하고 싶은지 다시 묻습니다.
  return last.reply.places?.length > 0 && last.message.topic === "recommend" 
    ? { topic: "recommend", want: { ...last.message.want, isMore: true } } : { topic: "recommend" };
}

/**
 * 입력: 앱 상황, 물음 { topic, want, text }, 말하는 캐릭터의 그림 경로, 이미 보여 준 장소 ID 집합.
 * 출력: 답 { emotion, line, values, places, events, actions, chips, party, effect }.
 *       party 는 새로 알게 된 동행이고, effect 가 "dance" 면 다 함께 춤춘다.
 * 역할: 누른 단추는 topic 으로, 적은 글은 text 로 받아 한 번에 답한다. 모르면 모른다고 하고 물을 수 있는 것을 보여 준다.
 * 호출 예시: answer(context, { text: "근처 빵집 알려줘" }, ref, new Set())
 */
export function answer(context, { topic = "", want = {}, text = "" }, ref, seen = new Set()) {
  if (text) {
    const heard = understand(text);
    const isUrgent = ["distress", "emergency", "pharmacy", "lost", "luggage", "toilet"].includes(heard.topic);
    const place = isUrgent ? null : findNamedPlace(text, context.places, context.here);
    if (place) return describePlace(context, place, text);
    if (heard.topic) return answer(context, heard, ref, seen);
    return {
      emotion: "sad", isUnknown: true,
      line: vary("unknown"),
      chips: ["recommend", "next", "weather", "events", "course", "guide"].map((id) => chip(id)),
    };
  }
  if (KINDS[topic]) return recommend(context, { ...want, kind: topic }, seen);
  if (topic === "another") return recommend(context, want, seen);
  if (topic === "hello" || topic === "who" || !ANSWERS[topic]) return openTalk(context, ref);
  return ANSWERS[topic](context, want, seen);
}

/** 검사에서 모든 문장이 네 언어를 갖췄는지 볼 때 쓴다. */
export const GUIDE_LABELS = [
  ...Object.values(KINDS).map(({ label }) => label), ...Object.values(PARTIES).map(({ label }) => label),
  ...Object.values(CHIPS).map(({ label }) => label), ...COURSE_CHOICES.map(({ label }) => label),
  ...Object.values(SPECIALTIES).map(([, line]) => line),
];
