// @ts-check
// 캐릭터와 나누는 잡담입니다. 여행 자료가 없어도 답할 수 있는 말만 두고, 답 끝에는 이어서 할 일을 붙입니다.
// 문장은 [국문(충청도 사투리), 영문, 일문, 중문(간체)] 이고, 여러 개면 물을 때마다 차례로 바꿔 말합니다.

/**
 * chips 는 이어서 물을 단추의 이름입니다. (companion-guide.js 의 CHIPS 나 KINDS)
 * @typedef {{ id: string, words: RegExp, emotion: string, chips: string[], lines: string[][], actions?: object[] }} SmallTalk
 */

/** @type {SmallTalk[]} */
export const SMALL_TALKS = [
  {
    // 힘든 마음을 털어놓은 말에는 농담도 사투리도 섞지 않고 바로 도움받을 곳을 알립니다.
    id: "distress", emotion: "sad", chips: ["guide"], actions: [{ type: "call", number: "109" }, { type: "call", number: "119" }],
    words: /죽고 ?싶|자살|자해|死にたい|自殺|想死|自杀|\b(?:suicid\w*|kill myself|want to die)/i,
    lines: [["많이 힘들었겠어요. 혼자 견디지 말고 109에 전화해 주세요. 하루 24시간 이야기를 들어 줘요. 지금 위험하면 119예요.", "That sounds really hard. Please don't carry it alone. In Korea, call 109 any time, day or night. If you're in danger now, call 119.", "とてもつらかったでしょう。一人で抱えず109に電話してください。24時間話を聞いてくれます。今危険なら119へ。", "你一定很难受。请不要一个人扛着，拨打109，24小时都有人倾听。现在有危险请拨119。"]],
  },
  {
    id: "tired", emotion: "love", chips: ["cafe", "spa", "stay"],
    words: /피곤|힘들|지쳤|지친|(?:다리|발)(?:가|이|도)? ?아[파프]|疲れ|つかれ|足が痛|累|脚疼|\b(?:tired|exhausted|my (?:feet|legs) hurt)/i,
    lines: [
      ["아이구, 고생했슈. 어디 앉아서 좀 쉬었다 가유. 카페나 온천 찾아 줄까유?", "You've worked hard. Let's sit down for a bit. A café or a hot spring?", "お疲れさま。どこかに座って休もう。カフェか温泉を探そうか?", "辛苦啦，先坐下歇歇。帮你找咖啡馆或温泉？"],
      ["급할 거 하나 없어유. 물 한 모금 마시고 천천히 가유.", "There's no rush at all. Have some water and take it slow.", "急ぐことないよ。お水を飲んでゆっくり行こう。", "一点也不急，喝口水慢慢走。"],
    ],
  },
  {
    id: "down", emotion: "sad", chips: ["nature", "bread", "game"],
    words: /우울|슬퍼|슬프|외로|속상|눈물|落ち込|悲し|さびし|寂し|难过|難過|孤单|孤單|伤心|傷心|\b(?:sad|lonely|depressed|feeling down)/i,
    lines: [
      ["그랬구먼유. 오늘은 제가 옆에 있을게유. 바람 쐬러 갈까유, 빵 먹으러 갈까유?", "I'm sorry to hear that. I'm right here today. Some fresh air, or some bread?", "そうだったんだね。今日はそばにいるよ。風に当たる? それともパン?", "这样啊，今天我陪着你。去吹吹风，还是吃个面包？"],
      ["그런 날도 있는 거쥬. 맛있는 거 먹고 쪼끔만 걸어 봐유.", "We all have days like that. Eat something nice and take a little walk.", "そんな日もあるよね。おいしいものを食べて、少し歩いてみよう。", "谁都有这样的日子。吃点好的，稍微走走吧。"],
    ],
  },
  {
    id: "glad", emotion: "cheer", chips: ["recommend", "events", "course"],
    words: /기분 ?(?:이|가)? ?좋|신나|신난|행복|재밌(?:다|어|네|었)|즐거|楽しい|うれしい|嬉しい|幸せ|开心|開心|高兴|高興|\b(?:happy|so fun|having fun|excited)/i,
    lines: [
      ["그려유? 저도 덩달아 신나네유! 이 기분으로 한 군데 더 가유.", "Really? Now I'm excited too! Let's keep going and see one more place.", "ほんと? こっちまで楽しくなるね! この勢いでもう一か所行こう。", "真的？我也跟着开心！趁兴再去一个地方吧。"],
      ["웃는 거 보니께 참말로 좋아유. 오늘 기록도 남겨 봐유!", "It's lovely to see you smile. Save a note about today!", "笑顔が見られてうれしいな。今日の記録も残してね!", "看你笑真好，把今天也记下来吧！"],
    ],
  },
  {
    id: "praise", emotion: "love", chips: ["photo", "recommend", "dance"],
    words: /귀여워|귀엽|예뻐|예쁘네|멋지다|멋있|사랑해|좋아해|네가 좋|니가 좋|かわいい|可愛い|大好き|すてき|可爱|可愛|喜欢你|喜歡你|爱你|愛你|\b(?:cute|adorable|love you|like you)/i,
    lines: [
      ["아이구, 부끄럽게 왜 그런대유. 저도 좋아해유!", "Oh my, you're making me blush. I like you too!", "もう、照れちゃうなあ。わたしも大好き!", "哎呀，害羞啦。我也喜欢你！"],
      ["보는 눈이 있으시네유! 같이 사진 한 장 찍을까유?", "You have a good eye! Shall we take a photo together?", "見る目があるね! 一緒に写真を撮ろうか?", "真有眼光！要不要合个影？"],
    ],
  },
  {
    id: "origin", emotion: "wink", chips: ["science", "recommend", "quest"],
    words: /몇 ?살|나이가|생일|고향|어디서 왔|언제 태어|何歳|いくつ|誕生日|ふるさと|出身|几岁|幾歲|多大|生日|故乡|故鄉|\b(?:how old|birthday|where are you from|hometown)/i,
    lines: [["꿈돌이가 1993년 대전 엑스포 마스코트였슈. 그 뒤로 꿈씨 가족이 다 같이 대전에서 살아유.", "Ggumdori was the mascot of Daejeon Expo '93. The whole Ggum family has lived in Daejeon since.", "クムドリは1993年の大田万博のマスコット。それからクム家族みんなで大田に住んでいるよ。", "Ggumdori是1993年大田世博会的吉祥物，之后梦氏一家就一直住在大田。"]],
  },
  {
    id: "robot", emotion: "think", chips: ["help", "recommend", "guide"],
    words: /로봇|사람이(?:야|니|에요|예요)|인공 ?지능|진짜 사람|챗봇|\bAI\b|ロボット|人間|机器人|機器人|真人|人工智能|\b(?:robot|chatbot|are you (?:human|real))/i,
    lines: [["저는 앱 속에 사는 캐릭터예유. 갖고 있는 자료에서 골라 답하는 거라 모르는 것도 있슈.", "I'm a character living in this app. I answer from the data I have, so there are things I don't know.", "アプリの中のキャラクターだよ。持っている情報から答えるので、知らないこともあるよ。", "我是住在应用里的角色，只能用现有资料回答，也有不知道的事。"]],
  },
  {
    id: "dialect", emotion: "giggle", chips: ["joke", "food", "recommend"],
    words: /사투리|말투|충청도|方言|なまり|口音|\b(?:dialect|accent)/i,
    lines: [
      ["충청도 말이 원래 이려유. 느긋하니 정겹쥬?", "In Korean I speak the Chungcheong dialect. It's slow and warm!", "韓国語では忠清道の方言で話しているよ。のんびりして温かいんだ。", "我说韩语时用的是忠清道方言，慢悠悠的，很亲切。"],
      ["여기선 '괜찮아요'를 '괜찮어유' 그래유. 한번 따라 해 봐유!", "Here, people say \"gwaenchaneoyu\" for \"it's okay\". Give it a try!", "ここでは「大丈夫」を「クェンチャノユ」と言うよ。まねしてみて!", "这里的人把“没关系”说成“gwaenchaneoyu”，跟着说说看！"],
    ],
  },
  {
    id: "boring", emotion: "excited", chips: ["recommend", "events", "game"],
    words: /노잼|재미 ?없|볼 ?(?:거|게|것).*없|지루|つまらない|退屈|无聊|無聊|没意思|沒意思|\b(?:boring|bored|nothing to (?:do|see))/i,
    lines: [
      ["대전이 노잼이라구유? 아이구, 아직 덜 봐서 그려유. 제가 보여 줄게유!", "Daejeon, boring? You just haven't seen enough yet. Let me show you!", "大田が退屈? まだ見てないだけだよ。案内するね!", "说大田无聊？那是还没看够，我带你看看！"],
      ["그럼 못써유. 게임 한 판 하든지, 축제 구경이라도 가유!", "We can't have that. How about a game, or a festival?", "それはいけない。ゲームで遊ぶか、お祭りを見に行こう!", "那可不行，玩一局游戏，或者去看看庆典吧！"],
    ],
  },
  {
    id: "joke", emotion: "giggle", chips: ["joke", "bread", "game"],
    words: /농담|개그|웃겨|웃긴|아재|재밌는 (?:얘기|이야기)|冗談|ジョーク|笑わせ|笑话|笑話|讲个|\b(?:joke|funny|make me laugh)/i,
    lines: [
      ["소가 보고 싶은 빵은 뭐게유? 소보로빵이쥬! 히히.", "Which bread wants to see a cow? Soboro! In Korean it sounds like \"off to see a cow\".", "牛に会いたいパンは? ソボロパン! 韓国語で「牛を見に」と聞こえるんだ。", "哪种面包想去看牛？Soboro！韩语听起来像“去看牛”。"],
      ["소금 유통기한이 얼만지 알어유? 천일염이니께 천 일이쥬!", "How long does sea salt last? A thousand days! In Korean, sea salt sounds like \"thousand-day salt\".", "天日塩の賞味期限は? 千日! 韓国語では「天日」と「千日」が同じ音なんだ。", "海盐能放多久？一千天！韩语里“天日盐”和“千日”同音。"],
      ["대전에서 젤로 뜨거운 데는유? 유성온천이쥬. 아이구, 썰렁했슈?", "Where's the hottest spot in Daejeon? Yuseong Hot Springs. Oh, was that one cold?", "大田で一番ホットな場所は? 儒城温泉! あれ、寒かった?", "大田最热的地方是哪里？儒城温泉！哎呀，冷场了？"],
    ],
  },
  {
    id: "famous", emotion: "love", chips: ["bread", "food", "science", "spa"],
    words: /유명|특산|명물|대표 ?음식|자랑|有名|名物|特産|特产|特產|出名|\b(?:famous|known for|must[- ]try|speciality|specialty)/i,
    lines: [["대전 하면 빵이랑 칼국수, 두부두루치기쥬. 과학관이랑 유성온천도 빼놓으면 섭섭해유!", "Daejeon is known for bread, kalguksu noodles and spicy tofu, plus science museums and Yuseong Hot Springs!", "大田といえばパン、カルグクス、豆腐炒め。科学館と儒城温泉も忘れないでね!", "说到大田，就是面包、刀切面和辣炒豆腐，还有科学馆和儒城温泉！"]],
  },
  {
    id: "fee", emotion: "think", chips: ["recommend", "pay", "guide"],
    words: /입장료|요금|얼마|공짜|무료|가격|料金|いくら|無料|入場料|门票|門票|多少钱|多少錢|免费|免費|\b(?:how much|price|fee|free entry|ticket)/i,
    lines: [["장소 이름을 적거나 눌러 봐유. 받은 요금 정보가 있으면 상세 화면에 나와유. 안 적힌 데는 전화로 물어보는 게 확실해유.", "Type or tap a place. Its page shows the fee if I have it. If not, it's best to call and ask.", "場所の名前を書くか押してみて。料金の情報があれば詳細に出るよ。なければ電話で確認してね。", "写下或点开地点，有费用信息就会显示在详情里。没写的最好打电话确认。"]],
  },
  {
    id: "sorry", emotion: "sad", chips: ["help", "guide"],
    words: /바보|멍청|짜증|답답|틀렸|못 ?알아|시끄|バカ|ばか|違う|うるさい|笨|烦|煩|不对|不對|\b(?:stupid|dumb|useless|wrong|annoying)/i,
    lines: [
      ["미안해유. 제가 말귀를 못 알아들었나 봐유. 쪼끔 다르게 물어봐 줄래유?", "Sorry, I must have misunderstood. Could you ask me another way?", "ごめんね。うまく聞き取れなかったみたい。別の言い方で聞いてくれる?", "对不起，我可能没听懂。换个说法再问我好吗？"],
      ["아이구, 죄송해유. 아래 단추를 누르면 더 잘 알아들어유.", "I'm sorry. I understand better if you tap a button below.", "ごめんなさい。下のボタンを押すともっと分かりやすいよ。", "真抱歉，点下面的按钮我会更明白。"],
    ],
  },
  {
    id: "bye", emotion: "wave", chips: ["next", "saved"],
    words: /잘 ?(?:가|있어|자)|안녕히|바이|다음에 (?:봐|보자)|さようなら|またね|バイバイ|おやすみ|再见|再見|拜拜|晚安|\b(?:bye|goodbye|see you|good night)/i,
    lines: [
      ["벌써 가유? 조심히 댕겨유. 또 불러유!", "Leaving already? Take care, and call me any time!", "もう行くの? 気をつけてね。また呼んでね!", "这就走啦？路上小心，随时再叫我！"],
      ["그려유, 오늘 고생 많었슈. 푹 쉬어유!", "All right. You did a lot today. Rest well!", "うん、今日もお疲れさま。ゆっくり休んでね!", "好的，今天辛苦啦，好好休息！"],
    ],
  },
];

/**
 * 입력: 사용자가 적은 글.
 * 출력: 잡담 이름. 잡담이 아니면 빈 문자열.
 * 역할: 여행 물음이 아닌 말에도 "모른다"고만 하지 않게 한다.
 * 호출 예시: findSmallTalk("농담 하나 해봐") // "joke"
 */
export function findSmallTalk(text) {
  return SMALL_TALKS.find(({ words }) => words.test(text))?.id || "";
}
