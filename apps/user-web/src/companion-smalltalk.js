// @ts-check
// 캐릭터와 나누는 잡담입니다. 여행 자료가 없어도 답할 수 있는 말만 두고, 답 끝에는 이어서 할 일을 붙입니다.
// 문장은 [국문(충청도 사투리), 영문, 일문, 중문(간체)] 이고, 여러 개면 물을 때마다 차례로 바꿔 말합니다.

/**
 * sign 과 label 은 이 말을 거는 단추의 그림과 글이고(표준어), chips 는 이어서 물을 단추의 이름입니다. (companion-guide.js 의 CHIPS 나 KINDS)
 * @typedef {{ id: string, sign: string, label: string[], emotion: string, chips: string[], lines: string[][], actions?: object[] }} SmallTalk
 */

/** @type {SmallTalk[]} */
export const SMALL_TALKS = [
  {
    // 힘든 마음을 털어놓은 말에는 농담도 사투리도 섞지 않고 바로 도움받을 곳을 알립니다.
    id: "distress", emotion: "sad", chips: ["guide"], actions: [{ type: "call", number: "109" }, { type: "call", number: "119" }],
    sign: "phone", label: ["마음이 너무 힘들어요", "I'm really struggling", "心がとてもつらい", "心里很难受"],
    lines: [["많이 힘들었겠어요. 혼자 견디지 말고 109에 전화해 주세요. 하루 24시간 이야기를 들어 줘요. 지금 위험하면 119예요.", "That sounds really hard. Please don't carry it alone. In Korea, call 109 any time, day or night. If you're in danger now, call 119.", "とてもつらかったでしょう。一人で抱えず109に電話してください。24時間話を聞いてくれます。今危険なら119へ。", "你一定很难受。请不要一个人扛着，拨打109，24小时都有人倾听。现在有危险请拨119。"]],
  },
  {
    id: "tired", emotion: "love", chips: ["cafe", "spa", "stay"],
    sign: "knee", label: ["다리 아파요", "My feet hurt", "足が痛い", "脚好累"],
    lines: [
      ["아이구, 고생했슈. 어디 앉아서 좀 쉬었다 가유. 카페나 온천 찾아 줄까유?", "You've worked hard. Let's sit down for a bit. A café or a hot spring?", "お疲れさま。どこかに座って休もう。カフェか温泉を探そうか?", "辛苦啦，先坐下歇歇。帮你找咖啡馆或温泉？"],
      ["급할 거 하나 없어유. 물 한 모금 마시고 천천히 가유.", "There's no rush at all. Have some water and take it slow.", "急ぐことないよ。お水を飲んでゆっくり行こう。", "一点也不急，喝口水慢慢走。"],
    ],
  },
  {
    id: "down", emotion: "sad", chips: ["nature", "bread", "game"],
    sign: "rain", label: ["기분이 울적해요", "Feeling down", "気分が沈む", "心情低落"],
    lines: [
      ["그랬구먼유. 오늘은 제가 옆에 있을게유. 바람 쐬러 갈까유, 빵 먹으러 갈까유?", "I'm sorry to hear that. I'm right here today. Some fresh air, or some bread?", "そうだったんだね。今日はそばにいるよ。風に当たる? それともパン?", "这样啊，今天我陪着你。去吹吹风，还是吃个面包？"],
      ["그런 날도 있는 거쥬. 맛있는 거 먹고 쪼끔만 걸어 봐유.", "We all have days like that. Eat something nice and take a little walk.", "そんな日もあるよね。おいしいものを食べて、少し歩いてみよう。", "谁都有这样的日子。吃点好的，稍微走走吧。"],
    ],
  },
  {
    id: "glad", emotion: "cheer", chips: ["recommend", "events", "course"],
    sign: "sun", label: ["기분 좋아요", "I'm having fun", "楽しい!", "好开心"],
    lines: [
      ["그려유? 저도 덩달아 신나네유! 이 기분으로 한 군데 더 가유.", "Really? Now I'm excited too! Let's keep going and see one more place.", "ほんと? こっちまで楽しくなるね! この勢いでもう一か所行こう。", "真的？我也跟着开心！趁兴再去一个地方吧。"],
      ["웃는 거 보니께 참말로 좋아유. 오늘 기록도 남겨 봐유!", "It's lovely to see you smile. Save a note about today!", "笑顔が見られてうれしいな。今日の記録も残してね!", "看你笑真好，把今天也记下来吧！"],
    ],
  },
  {
    id: "praise", emotion: "love", chips: ["photo", "recommend", "dance"],
    sign: "heart", label: ["귀여워요", "You're cute", "かわいい!", "你好可爱"],
    lines: [
      ["아이구, 부끄럽게 왜 그런대유. 저도 좋아해유!", "Oh my, you're making me blush. I like you too!", "もう、照れちゃうなあ。わたしも大好き!", "哎呀，害羞啦。我也喜欢你！"],
      ["보는 눈이 있으시네유! 같이 사진 한 장 찍을까유?", "You have a good eye! Shall we take a photo together?", "見る目があるね! 一緒に写真を撮ろうか?", "真有眼光！要不要合个影？"],
    ],
  },
  {
    id: "origin", emotion: "wink", chips: ["science", "recommend", "quest"],
    sign: "flag", label: ["고향이 어디예요?", "Where are you from?", "どこから来たの?", "你从哪里来？"],
    lines: [["꿈돌이가 1993년 대전 엑스포 마스코트였슈. 그 뒤로 꿈씨 가족이 다 같이 대전에서 살아유.", "Ggumdori was the mascot of Daejeon Expo '93. The whole Ggum family has lived in Daejeon since.", "クムドリは1993年の大田万博のマスコット。それからクム家族みんなで大田に住んでいるよ。", "Ggumdori是1993年大田世博会的吉祥物，之后梦氏一家就一直住在大田。"]],
  },
  {
    id: "robot", emotion: "think", chips: ["joke", "recommend", "guide"],
    sign: "help", label: ["로봇이에요?", "Are you a robot?", "ロボットなの?", "你是机器人吗？"],
    lines: [["저는 앱 속에 사는 캐릭터예유. 갖고 있는 자료에서 골라 답하는 거라 모르는 것도 있슈.", "I'm a character living in this app. I answer from the data I have, so there are things I don't know.", "アプリの中のキャラクターだよ。持っている情報から答えるので、知らないこともあるよ。", "我是住在应用里的角色，只能用现有资料回答，也有不知道的事。"]],
  },
  {
    id: "dialect", emotion: "giggle", chips: ["joke", "food", "recommend"],
    sign: "speaker", label: ["왜 사투리 써요?", "Do you speak a dialect?", "方言を話すの?", "你说方言吗？"],
    lines: [
      ["충청도 말이 원래 이려유. 느긋하니 정겹쥬?", "In Korean I speak the Chungcheong dialect. It's slow and warm!", "韓国語では忠清道の方言で話しているよ。のんびりして温かいんだ。", "我说韩语时用的是忠清道方言，慢悠悠的，很亲切。"],
      ["여기선 '괜찮아요'를 '괜찮어유' 그래유. 한번 따라 해 봐유!", "Here, people say \"gwaenchaneoyu\" for \"it's okay\". Give it a try!", "ここでは「大丈夫」を「クェンチャノユ」と言うよ。まねしてみて!", "这里的人把“没关系”说成“gwaenchaneoyu”，跟着说说看！"],
    ],
  },
  {
    id: "boring", emotion: "excited", chips: ["recommend", "events", "game"],
    sign: "look", label: ["대전은 노잼이에요?", "Is Daejeon boring?", "大田は退屈?", "大田无聊吗？"],
    lines: [
      ["대전이 노잼이라구유? 아이구, 아직 덜 봐서 그려유. 제가 보여 줄게유!", "Daejeon, boring? You just haven't seen enough yet. Let me show you!", "大田が退屈? まだ見てないだけだよ。案内するね!", "说大田无聊？那是还没看够，我带你看看！"],
      ["그럼 못써유. 게임 한 판 하든지, 축제 구경이라도 가유!", "We can't have that. How about a game, or a festival?", "それはいけない。ゲームで遊ぶか、お祭りを見に行こう!", "那可不行，玩一局游戏，或者去看看庆典吧！"],
    ],
  },
  {
    id: "joke", emotion: "giggle", chips: ["joke", "bread", "game"],
    sign: "speaker", label: ["농담 듣기", "Tell me a joke", "冗談を聞く", "听个笑话"],
    lines: [
      ["소가 보고 싶은 빵은 뭐게유? 소보로빵이쥬! 히히.", "Which bread wants to see a cow? Soboro! In Korean it sounds like \"off to see a cow\".", "牛に会いたいパンは? ソボロパン! 韓国語で「牛を見に」と聞こえるんだ。", "哪种面包想去看牛？Soboro！韩语听起来像“去看牛”。"],
      ["소금 유통기한이 얼만지 알어유? 천일염이니께 천 일이쥬!", "How long does sea salt last? A thousand days! In Korean, sea salt sounds like \"thousand-day salt\".", "天日塩の賞味期限は? 千日! 韓国語では「天日」と「千日」が同じ音なんだ。", "海盐能放多久？一千天！韩语里“天日盐”和“千日”同音。"],
      ["대전에서 젤로 뜨거운 데는유? 유성온천이쥬. 아이구, 썰렁했슈?", "Where's the hottest spot in Daejeon? Yuseong Hot Springs. Oh, was that one cold?", "大田で一番ホットな場所は? 儒城温泉! あれ、寒かった?", "大田最热的地方是哪里？儒城温泉！哎呀，冷场了？"],
    ],
  },
  {
    id: "famous", emotion: "love", chips: ["bread", "food", "science", "spa"],
    sign: "stamp", label: ["대전은 뭐가 유명해요?", "What is Daejeon known for?", "大田の名物は?", "大田有什么有名？"],
    lines: [["대전 하면 빵이랑 칼국수, 두부두루치기쥬. 과학관이랑 유성온천도 빼놓으면 섭섭해유!", "Daejeon is known for bread, kalguksu noodles and spicy tofu, plus science museums and Yuseong Hot Springs!", "大田といえばパン、カルグクス、豆腐炒め。科学館と儒城温泉も忘れないでね!", "说到大田，就是面包、刀切面和辣炒豆腐，还有科学馆和儒城温泉！"]],
  },
  {
    id: "fee", emotion: "think", chips: ["recommend", "pay", "guide"],
    sign: "receipt", label: ["입장료", "Entry fees", "入場料", "门票"],
    lines: [["장소 이름을 눌러 봐유. 받은 요금 정보가 있으면 상세 화면에 나와유. 안 적힌 데는 전화로 물어보는 게 확실해유.", "Tap a place. Its page shows the fee if I have it. If not, it's best to call and ask.", "場所の名前を押してみて。料金の情報があれば詳細に出るよ。なければ電話で確認してね。", "点开地点，有费用信息就会显示在详情里。没写的最好打电话确认。"]],
  },
  {
    id: "bye", emotion: "wave", chips: ["next", "saved"],
    sign: "rest", label: ["오늘은 여기까지", "That's all for today", "今日はここまで", "今天就到这儿"],
    lines: [
      ["벌써 가유? 조심히 댕겨유. 또 불러유!", "Leaving already? Take care, and call me any time!", "もう行くの? 気をつけてね。また呼んでね!", "这就走啦？路上小心，随时再叫我！"],
      ["그려유, 오늘 고생 많었슈. 푹 쉬어유!", "All right. You did a lot today. Rest well!", "うん、今日もお疲れさま。ゆっくり休んでね!", "好的，今天辛苦啦，好好休息！"],
    ],
  },
];
