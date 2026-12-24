// @ts-check
// 산책로의 캐릭터마다 다른 말과 특기 동작입니다. 성격은 대전광역시청의 꿈씨패밀리 소개를 따릅니다.
//
// 한 줄은 [동작, 국문, 영문, 일문, 중문(간체)] 입니다. 말투를 한눈에 견주어 고칠 수 있게 네 언어를 함께 둡니다.
// 국문은 대전 캐릭터답게 정겨운 충청도 사투리로 적고, 다른 언어는 평범한 말로 적습니다.
//   taps  누를 때마다 차례로 하는 말 · idle 가만히 있을 때 혼자 하는 말
// 말풍선이 좁으므로 국문은 24자를 넘기지 않습니다.

const FAMILY_LINES = {
  "default-1": {
    taps: [
      ["wave", "반가워유!", "Nice to see you!", "会えてうれしい!", "很高兴见到你！"],
      ["dance", "신나는 날엔 춤이쥬!", "Good days call for dancing!", "うれしい日はダンス!", "开心就要跳舞！"],
      ["love", "같이 댕기니께 좋아유", "I love traveling with you", "一緒でうれしいな", "和你同行真好"],
      ["spin", "빙글빙글, 어지러워유", "Round and round… dizzy!", "くるくる、目が回る", "转呀转，头晕啦"],
      ["excited", "오늘은 워디로 갈까유?", "Where to today?", "今日はどこへ行く?", "今天去哪儿？"],
      ["surprised", "아이구, 깜짝이여!", "Oh! You startled me!", "わっ、びっくり!", "哇，吓我一跳！"],
    ],
    idle: [
      ["sing", "룰루랄라, 대전 산책이여", "La la la, strolling Daejeon", "ルンルン、大田散歩", "啦啦啦，漫步大田"],
      ["stretch", "으랏차, 몸 좀 풀구유", "Time for a good stretch", "うーん、のびのび", "嘿哟，伸个懒腰"],
      ["wink", "저 1993년 엑스포서 왔어유", "I'm from Expo '93!", "1993年の万博生まれです", "我来自1993年世博会"],
      ["giggle", "빵 냄새 나는 거 같은디유?", "Do I smell fresh bread?", "パンの香りがするような?", "好像闻到面包香了？"],
      ["happy", "급할 거 있슈? 쉬엄쉬엄 가유", "No rush, let's take it slow", "急がず、のんびり行こう", "不着急，慢慢来"],
      ["think", "칼국수냐 두부냐, 고민이네유", "Kalguksu or tofu? Tough call", "カルグクスか豆腐か、悩むね", "刀切面还是豆腐，好纠结"],
      ["cheer", "대전 노잼이라구유? 아녀유!", "Daejeon, boring? No way!", "大田が退屈? そんなことない!", "说大田无聊？才不是呢！"],
      ["love", "보고 있으니께 기분 좋네유", "You make me smile", "一緒だと気分がいいな", "看到你就很开心"],
    ],
  },
  family_kkumsuni: {
    taps: [
      ["wave", "왔어? 오늘도 날이 예쁘네유", "Hi! What a lovely day!", "やっほー、すてきな日!", "你好，今天也很美！"],
      ["love", "난 대전이 참말로 좋아유", "I really love Daejeon", "大田が大好き", "我真的好爱大田"],
      ["dance", "리본도 같이 춤춰유", "My ribbon dances too", "リボンも一緒にダンス", "蝴蝶结也一起跳舞"],
      ["giggle", "히히, 간지러워유!", "Hee hee, that tickles!", "ふふ、くすぐったい!", "嘻嘻，好痒呀！"],
      ["spin", "한 바퀴 돌아 볼까유?", "Shall I do a twirl?", "一回転してみよっか?", "转一圈给你看？"],
    ],
    idle: [
      ["wink", "꿈돌이는 워디 갔댜?", "Where did Ggumdori go?", "クムドリはどこかな?", "Ggumdori去哪儿了？"],
      ["sing", "갑천 바람이 살랑살랑하네유", "A soft breeze off Gapcheon", "カプチョンの風がそよそよ", "甲川的风轻轻吹"],
      ["love", "사진 예쁘게 찍어 줘유", "Take a pretty photo of me", "かわいく撮ってね", "帮我拍美一点哦"],
    ],
  },
  family_geumdori: {
    taps: [
      ["cool", "허허, 여행은 여유여", "Ho ho, travel takes no hurry", "ほっほ、旅はゆったりと", "呵呵，旅行要从容"],
      ["twist", "왕년에 춤 좀 췄어!", "I had moves in my day!", "昔はよく踊ったものさ!", "想当年我可会跳舞！"],
      ["wave", "어여 와, 여행자 양반!", "Welcome, traveler!", "ようこそ、旅の人!", "欢迎你，旅行者！"],
      ["think", "빵이 웃으면? 빵 터지는 겨!", "Bread jokes? I'm on a roll!", "パンの冗談? パンッと爆笑!", "面包笑了？笑到爆！"],
      ["cheer", "자네, 아주 잘하고 있구먼", "You're doing splendidly", "君、とてもいい調子だ", "你做得非常好"],
    ],
    idle: [
      ["stretch", "아이구, 허리여", "Oof, my poor back", "あいたた、腰が", "哎哟，我的腰"],
      ["cool", "이 콧수염, 멋지지 않여?", "Fine mustache, isn't it?", "このひげ、いかすだろう", "这胡子，帅不帅？"],
      ["sing", "흥이 절로 나는구먼그려", "I feel a song coming on", "つい歌いたくなるねえ", "忍不住想哼一曲"],
    ],
  },
  family_eunsuni: {
    taps: [
      ["love", "웃는 게 참말로 고와유", "What a lovely smile", "その笑顔、すてきね", "你的笑容真美"],
      ["wave", "어여 와유, 기다렸슈", "Welcome, I was waiting", "いらっしゃい、待ってたわ", "快来，等你好久啦"],
      ["float", "마음이 둥실 떠오르네유", "My heart is floating", "心がふわっと浮かぶわ", "心情轻飘飘的"],
      ["giggle", "호호, 재미난 양반이네유", "Ho ho, you're a funny one", "ほほ、おもしろい方ね", "呵呵，你真有趣"],
      ["cheer", "오늘도 아주 잘했어유", "Well done today", "今日もよくできました", "今天也做得很棒"],
    ],
    idle: [
      ["think", "밥은 먹구 댕기는 겨?", "Have you eaten yet?", "ごはんは食べた?", "吃过饭了吗？"],
      ["sing", "천천히 걸어도 괜찮어유", "It's fine to walk slowly", "ゆっくり歩いていいのよ", "慢慢走也没关系"],
      ["love", "물 한 모금 마시고 가유", "Take a sip of water", "お水をひと口どうぞ", "喝口水再走吧"],
    ],
  },
  family_kkumbichi: {
    taps: [
      ["think", "별은 왜 반짝인대유?", "Why do stars twinkle?", "星はなぜ光るのかな?", "星星为什么会闪？"],
      ["surprised", "우아, 새로운 발견이여!", "Wow, a new discovery!", "わあ、新発見!", "哇，新发现！"],
      ["spin", "회전 실험, 시작해유!", "Spin experiment, go!", "回転実験、開始!", "旋转实验，开始！"],
      ["excited", "과학관에 가 볼래유?", "Want to see the science museum?", "科学館に行ってみる?", "要去科学馆吗？"],
      ["wave", "뭐 하나 물어봐도 돼유?", "Can I ask you something?", "質問してもいい?", "可以问个问题吗？"],
    ],
    idle: [
      ["think", "음, 왜 그러는 걸까유?", "Hmm, I wonder why", "うーん、なんでだろう", "嗯，为什么呢？"],
      ["stretch", "귀로 바람 재는 중이에유", "Measuring wind with my ears", "耳で風を測ってます", "用耳朵测风中"],
      ["cheer", "가설이 딱 맞았어유!", "My hypothesis was right!", "仮説どおり!", "假设成立！"],
    ],
  },
  family_kkumgyeol: {
    taps: [
      ["float", "조용히… 생각 중이여", "Shh… I'm thinking", "しーっ…考え中", "嘘…我在思考"],
      ["think", "이 길엔 이야기가 있어유", "This path has a story", "この道には物語がある", "这条路有故事"],
      ["wave", "왔어유? 옆에 앉을래유?", "Hi. Sit with me?", "やあ。となりに座る?", "嗨，坐我旁边吗？"],
      ["giggle", "…쪼끔 재미있네유", "…That's a little funny", "…ちょっとおもしろい", "…有点好笑"],
      ["dance", "가끔은 나도 춤춰유", "Sometimes I dance too", "たまには踊るよ", "偶尔我也会跳舞"],
    ],
    idle: [
      ["float", "구름처럼 둥실둥실혀", "Drifting like a cloud", "雲みたいにふわふわ", "像云一样飘呀飘"],
      ["sleepy", "눈 감으면 더 잘 보여유", "I see better eyes closed", "目を閉じるとよく見える", "闭上眼看得更清楚"],
      ["think", "강물은 워디로 갈까유", "Where does the river go?", "川はどこへ行くのかな", "河水流向哪里呢"],
    ],
  },
  family_kkumnuri: {
    taps: [
      ["twist", "훌라후프 돌릴래유?", "Hula hoop with me?", "フラフープやる?", "一起转呼啦圈？"],
      ["wave", "새 친구네! 반가워유!", "A new friend! Hello!", "新しい友だちだ!", "是新朋友！你好！"],
      ["excited", "다음 여행지는 워디예유?", "Where's our next stop?", "次の行き先はどこ?", "下一站去哪儿？"],
      ["cheer", "가유, 대전 한 바퀴!", "Let's go around Daejeon!", "行こう、大田一周!", "出发，环游大田！"],
      ["love", "사람들 만나는 게 좋아유", "I love meeting people", "人に会うのが大好き", "我喜欢认识大家"],
    ],
    idle: [
      ["twist", "하나 둘, 하나 둘!", "One two, one two!", "いち に、いち に!", "一二，一二！"],
      ["sing", "여행 노래 불러 줄게유", "I'll sing a travel song", "旅の歌をうたうね", "给你唱首旅行歌"],
      ["think", "짐은 다 챙겼쥬?", "Did you pack everything?", "荷物は全部持った?", "行李都带齐了吗？"],
    ],
  },
  family_twins: {
    taps: [
      ["wave", "왔슈? 왔슈! 우린 둘이여", "Hi! Hi! There's two of us", "やあ!やあ!ふたりだよ", "嗨！嗨！我们是两个"],
      ["giggle", "우리가 그런 거 아녀유!", "It wasn't us!", "ぼくたちじゃないよ!", "不是我们干的！"],
      ["dance", "둘이 추면 두 배 신나유!", "Two dancers, double fun!", "ふたりで踊れば2倍楽しい!", "两个一起跳，双倍快乐！"],
      ["shake", "으악, 무너져유!", "Whoa, we're wobbling!", "わあ、くずれる!", "哇，要倒啦！"],
      ["cheer", "꿈별이! 꿈달이! 가유!", "Ggumbyeori! Ggumdari! Go!", "クムビョリ!クムダリ!出動!", "Ggumbyeori！Ggumdari！出动！"],
    ],
    idle: [
      ["sleepy", "졸려유… 나도 졸려…", "Sleepy… me too…", "ねむい…ぼくも…", "好困…我也是…"],
      ["think", "무슨 장난 칠 겨?", "What prank is next?", "次は何のいたずら?", "接下来搞什么恶作剧？"],
      ["twist", "흔들흔들 탑이여!", "We're a wobbly tower!", "ゆらゆらタワーだ!", "摇摇晃晃的高塔！"],
    ],
  },
  family_kkumdongi: {
    taps: [
      ["sleepy", "좋은 꿈을 연구 중이에유", "Researching good dreams", "いい夢を研究中です", "正在研究美梦"],
      ["float", "꿈속에서는 날 수 있어유", "In dreams, we can fly", "夢の中なら飛べるよ", "梦里可以飞哦"],
      ["wave", "어젯밤 무슨 꿈 꿨슈?", "What did you dream about?", "昨日はどんな夢を見た?", "昨晚梦见什么了？"],
      ["surprised", "앗, 꿈인 줄 알았슈", "Oh, I thought it was a dream", "あっ、夢かと思った", "啊，还以为在做梦"],
      ["love", "오늘 여행도 꿈 같어유", "Today feels like a dream", "今日の旅も夢みたい", "今天的旅行像梦一样"],
    ],
    idle: [
      ["sleepy", "연구하다 깜빡 졸았슈", "I dozed off researching", "研究中についうとうと", "研究着就睡着了"],
      ["stretch", "하암, 잘 잤구먼", "Yawn… slept well", "ふわあ、よく寝た", "哈欠…睡得真香"],
      ["think", "좋은 꿈의 재료는 산책이여", "Walks make good dreams!", "いい夢の素は散歩!", "散步是美梦的原料！"],
    ],
  },
  family_mongmong: {
    taps: [
      ["shake", "멍! 부르르르!", "Woof! Brrrr!", "ワン!ブルブル!", "汪！抖抖抖！"],
      ["cheer", "멍멍! 산책이여!", "Woof woof! Walkies!", "ワンワン!お散歩だ!", "汪汪！去散步！"],
      ["love", "더 쓰다듬어 줘유, 멍", "More pets please, woof", "もっとなでて、ワン", "再摸摸我嘛，汪"],
      ["spin", "꼬리 잡기 할 겨, 멍!", "Chasing my tail, woof!", "しっぽ追いかけっこ、ワン!", "追尾巴游戏，汪！"],
      ["cool", "저 원래 혜성 늑대였슈", "I used to be a comet wolf", "もとは彗星のオオカミ", "我以前是彗星狼哦"],
    ],
    idle: [
      ["think", "킁킁, 빵 냄새가 나유", "Sniff… I smell bread", "くんくん、パンのにおい", "嗅嗅，有面包香"],
      ["shake", "털에 별가루가 묻었슈", "Stardust in my fur", "毛に星くずがついた", "毛上沾了星尘"],
      ["excited", "간식 시간인가유, 멍?", "Is it snack time, woof?", "おやつの時間、ワン?", "到点心时间了吗，汪？"],
    ],
  },
  family_nebeu: {
    taps: [
      ["wave", "데네브 별 대표, 네브여유", "Neb, here for the star Deneb", "デネブ星代表、ネブです", "我是天津四星代表Neb"],
      ["think", "대전 인사는 이렇게 하쥬?", "Is this how Earthlings greet?", "地球のあいさつはこう?", "地球人是这样打招呼吗？"],
      ["float", "제 별에서는 이렇게 걸어유", "We walk like this back home", "ぼくの星ではこう歩くよ", "我们星球这样走路"],
      ["surprised", "지구에는 빵이 많구먼유!", "Earth has so much bread!", "地球はパンが多いですね!", "地球的面包真多！"],
      ["dance", "우주식 춤을 보여 드릴게유", "Let me show you a space dance", "宇宙式ダンスをどうぞ", "来看看宇宙舞步"],
    ],
    idle: [
      ["sing", "별들에게 신호 보내유", "Signaling the stars", "星に信号を送信中", "正在向星星发信号"],
      ["think", "대전 보고서를 써야겄슈", "I must write my Daejeon report", "大田報告書を書かなきゃ", "得写大田报告了"],
      ["wink", "이 별, 마음에 들어유", "I like this planet", "この星、気に入りました", "我喜欢这个星球"],
    ],
  },
  family_doreu: {
    taps: [
      ["giggle", "어릴 때랑 똑같네유, 헤헤", "Just like when we were kids", "小さいころと同じだね、へへ", "和小时候一样呢，嘿嘿"],
      ["wave", "사드르 별에서 놀러 왔슈", "Visiting from the star Sadr", "サドル星から遊びに来たよ", "我从天津一星来玩"],
      ["love", "오랜 친구가 최고여", "Old friends are the best", "幼なじみが一番だね", "老朋友最好了"],
      ["twist", "귀까지 흔들흔들혀!", "Even my ears are swaying!", "耳までゆらゆら!", "连耳朵都在摇！"],
      ["excited", "숨바꼭질할 겨?", "Play hide and seek?", "かくれんぼする?", "玩捉迷藏吗？"],
    ],
    idle: [
      ["sing", "옛날 노래가 생각나유", "An old song comes to mind", "昔の歌を思い出すな", "想起一首老歌"],
      ["stretch", "소풍 가기 좋은 날이여", "A fine day for a picnic", "ピクニック日和だね", "真是郊游的好日子"],
      ["wink", "비밀 장소 알려 줄까유?", "Want to know a secret spot?", "秘密の場所、教えよっか?", "告诉你个秘密地点？"],
    ],
  },
};

// 옷을 갈아입은 꿈돌이는 기본 꿈돌이의 말에 이 말을 앞세웁니다. 열쇠는 그림 이름의 테마입니다.
const OUTFIT_LINES = {
  science: [
    ["think", "실험 결과가 궁금해유", "I wonder how it turns out", "実験の結果が楽しみ", "好想知道实验结果"],
    ["surprised", "아이구, 거품이 넘쳐유!", "Oh no, it's bubbling over!", "わっ、泡があふれる!", "啊，泡泡溢出来了！"],
  ],
  bread: [
    ["love", "갓 구운 빵 냄새, 최고여!", "Fresh bread smells the best!", "焼きたてパンの香り、最高!", "刚出炉的面包最香！"],
    ["giggle", "머리에 얹은 건 간식이에유", "This hat is my snack", "頭にのせたのはおやつです", "头上这个是点心哦"],
  ],
  food: [
    ["excited", "칼국수 먹으러 갈까유?", "Shall we get kalguksu?", "カルグクスを食べに行く?", "去吃刀削面吗？"],
    ["cheer", "잘 먹겄슈!", "Let's eat!", "いただきます!", "我开动啦！"],
  ],
  nature: [
    ["sing", "꽃향기 맡으며 산책해유", "Strolling among the flowers", "花の香りとお散歩", "闻着花香散步"],
    ["stretch", "숲 공기 마시고 쭉 펴유!", "Breathe in the forest air!", "森の空気でうーん!", "深吸一口森林的空气！"],
  ],
  baseball: [
    ["cheer", "홈런! 넘어갔슈!", "Home run! It's gone!", "ホームラン!入りました!", "全垒打！飞出去啦！"],
    ["dance", "응원 춤 한번 갈까유?", "Ready for a cheer dance?", "応援ダンス、いく?", "来段应援舞？"],
  ],
  history: [
    ["cool", "옛이야기 들려줄까유?", "Want to hear an old tale?", "昔話を聞かせようか?", "想听老故事吗？"],
    ["wave", "어여 오슈, 나그네 양반!", "Welcome, wanderer!", "ようこそ、旅人よ!", "欢迎，过路人！"],
  ],
  culture: [
    ["think", "이 그림은 뭔 뜻이래유?", "What does this painting mean?", "この絵の意味は?", "这幅画是什么意思？"],
    ["wink", "오늘 풍경을 그려 줄게유", "I'll paint today's view", "今日の景色を描くね", "为你画下今天的风景"],
  ],
  shopping: [
    ["excited", "시장 구경 가유!", "Let's explore the market!", "市場を見に行こう!", "去逛市场吧！"],
    ["giggle", "쪼끔만 산다는 게 그만…", "I meant to buy just a little…", "少しだけのつもりが…", "本来只想买一点点…"],
  ],
  tashu: [
    ["cheer", "타슈, 타슈! 출발해유!", "Hop on a Tashu, let's go!", "タシュで出発!", "骑上Tashu出发！"],
    ["wave", "헬멧은 꼭 써유!", "Always wear a helmet!", "ヘルメットは必ずね!", "一定要戴头盔！"],
  ],
  spa: [
    ["float", "유성온천, 노곤노곤해유", "Yuseong hot springs… so cozy", "ユソン温泉でぽかぽか", "儒城温泉，好放松"],
    ["stretch", "피로가 싹 풀려유", "All my tiredness is gone", "疲れがすっきり", "疲劳一扫而空"],
  ],
  festival: [
    ["dance", "축제엔 춤이 빠질 수 없쥬", "No festival without dancing", "お祭りといえばダンス", "庆典怎能没有舞蹈"],
    ["spin", "신나유, 한 바퀴 더!", "So fun, one more spin!", "楽しい、もう一回転!", "太开心了，再转一圈！"],
  ],
};

// 테마와 다른 기준으로 만나는 특별 꿈돌이의 말입니다. 열쇠는 그림 이름의 앞부분입니다.
Object.assign(OUTFIT_LINES, {
  donggu: [["wave", "대전역에 잘 오셨슈!", "Welcome to Daejeon Station!", "大田駅へようこそ!", "欢迎来到大田站！"]],
  junggu: [["stretch", "보문산 바람이 시원해유", "The Bomunsan breeze is cool", "宝文山の風が涼しい", "宝文山的风真凉爽"]],
  seogu: [["float", "숲에서 천천히 걸어유", "Let's walk slowly in the woods", "森をゆっくり歩こう", "在森林里慢慢走"]],
  yuseong: [["excited", "한빛탑이 제 단짝이에유", "Hanbit Tower is my best pal", "ハンビッ塔は大親友です", "韩光塔是我的好搭档"]],
  daedeok: [["giggle", "황토가 발가락 새로 쏙!", "Clay squishes between my toes!", "黄土が足の指にむにゅっ!", "黄土从脚趾缝冒出来！"]],
  spring: [["love", "벚꽃 보러 갈까유?", "Shall we see the blossoms?", "桜を見に行く?", "去看樱花吗？"]],
  summer: [["cheer", "풍덩! 더위야 가라!", "Splash! Goodbye, heat!", "ざぶん!暑さよさらば!", "扑通！暑气走开！"]],
  autumn: [["sing", "바스락바스락, 가을이에유", "Crunch, crunch, sounds of fall", "カサカサ、秋の音", "沙沙沙，秋天的声音"]],
  winter: [["shake", "으, 추워도 눈은 좋아유", "Brr! Cold, but I love snow", "うう、寒いけど雪は好き", "好冷，但我爱雪"]],
  morning: [["stretch", "일찍 나오니께 상쾌해유", "An early start feels great", "早起きは気持ちいい", "早起真清爽"]],
  night: [["sleepy", "달이 길을 밝혀 주네유", "The moon lights our way", "月が道を照らしてくれる", "月亮照亮了路"]],
  quiz: [["think", "문제 하나 내 볼까유?", "Shall I ask you a question?", "問題を一つ出そうか?", "我来出个题吧？"]],
  walk: [["excited", "만 보쯤은 거뜬해유!", "Ten thousand steps? Easy!", "一万歩なんて楽勝!", "一万步轻轻松松！"]],
  explorer: [["cool", "아직 못 가 본 데 있슈?", "Any place we haven't been?", "まだ行っていない所は?", "还有没去过的地方吗？"]],
});

// 옷을 갈아입은 꿈씨패밀리는 자기 말에 이 말을 앞세웁니다. 열쇠는 그림 이름에서 family_ 를 뺀 것입니다.
const FAMILY_OUTFIT_LINES = {
  kkumbichi_science: [["think", "이 색은 왜 변했대유?", "Why did this one change color?", "どうして色が変わったの?", "这个颜色为什么变了？"]],
  nebeu_science: [["think", "저 별이 제 고향이에유", "That star is my home", "あの星がふるさとです", "那颗星是我的故乡"]],
  kkumsuni_bread: [["love", "빵 나왔슈, 하나 먹을래유?", "Fresh bread! Want one?", "パンが焼けたよ、食べる?", "面包出炉啦，来一个？"]],
  twins_bread: [["giggle", "모자 먹어도 뎌? 안 뎌!", "Can we eat the hat? No!", "帽子食べていい?だめ!", "能吃帽子吗？不行！"]],
  eunsuni_food: [["love", "식기 전에 어여 들어유", "Eat up while it's warm", "冷めないうちにどうぞ", "趁热快吃吧"]],
  doreu_food: [["cheer", "뒤집어유, 하나 둘 셋!", "Flipping it, one, two, three!", "ひっくり返すよ、せーの!", "要翻面啦，一二三！"]],
  kkumgyeol_nature: [["float", "…오늘 쪼끔 자랐슈", "…It grew a little today", "…今日すこし伸びたよ", "…今天长高了一点"]],
  mongmong_nature: [["excited", "멍! 행운을 찾았슈", "Woof! I found good luck", "ワン!幸運を見つけた", "汪！找到好运啦"]],
  geumdori_sport: [["cheer", "자, 목청껏 응원하자구!", "Come on, cheer out loud!", "さあ、大声で応援だ!", "来，放声加油！"]],
  twins_sport: [["excited", "내가 던질겨! 내가 칠겨!", "I'll pitch! I'll bat!", "ぼくが投げる!ぼくが打つ!", "我来投！我来打！"]],
  eunsuni_downtown: [["wink", "이 족두리, 곱쥬?", "Isn't this jokduri lovely?", "この冠、きれいでしょう?", "这顶头冠好看吧？"]],
  geumdori_downtown: [["cool", "에헴, 이게 양반걸음이여", "Ahem, behold my noble stride", "えへん、品のある歩きだろう", "咳咳，看我的方步"]],
  kkumdongi_culture: [["sleepy", "꿈에서 본 색이에유…", "A color from my dream…", "夢で見た色です…", "这是梦里的颜色…"]],
  kkumgyeol_culture: [["think", "…다음 장이 궁금해유", "…I wonder what's next", "…次のページが気になる", "…好想看下一页"]],
  doreu_market: [["giggle", "덤까지 받아 버렸슈!", "They even gave me extras!", "おまけまでもらっちゃった!", "还多送了我一些！"]],
  kkumsuni_market: [["sing", "골목마다 구경거리네유", "Something to see in every alley", "どの路地も楽しいな", "每条巷子都好逛"]],
  kkumnuri_mobility: [["excited", "바람 가르며 달려 볼까유!", "Let's ride with the wind!", "風を切って走ろう!", "迎着风骑起来！"]],
  kkumbichi_mobility: [["wave", "왜 멈추냐구유? 빨간불!", "Why stop? It's a red light!", "なぜ止まる?赤信号だよ!", "为什么停？红灯呀！"]],
  kkumdongi_hotspring: [["sleepy", "좋은 꿈이 올 온도예유…", "Perfect heat for good dreams…", "いい夢を見られる温度です…", "适合做好梦的温度…"]],
  nebeu_hotspring: [["float", "지구의 물은 따뜻하네유", "Earth's water is so warm", "地球の水は温かいですね", "地球的水真暖和"]],
  mongmong_festival: [["dance", "멍멍! 잔치여, 잔치!", "Woof! It's a party!", "ワンワン!お祝いだ!", "汪汪！开派对啦！"]],
  kkumnuri_festival: [["cheer", "풍선 하나 줄까유? 받아유!", "Want a balloon? Here!", "風船ほしい?はい!", "要气球吗？给你！"]],
};

// 서로 특별한 사이가 나란히 있을 때 주고받는 말입니다. [먼저 말하는 이, 대답하는 이, 첫마디, 대답]
const PAIR_TALKS = [
  ["default-1", "family_kkumsuni",
    ["love", "꿈순아, 같이 걷자구!", "Ggumsuni, walk with me!", "クムスニ、一緒に歩こう!", "Ggumsuni，一起走吧！"],
    ["giggle", "그려, 손잡고 가유", "Sure, hand in hand", "うん、手をつなごう", "好呀，牵手走"]],
  ["family_geumdori", "family_eunsuni",
    ["cool", "여보, 나 오늘 멋지쥬?", "Dear, don't I look sharp?", "おまえ、今日もいかすだろ?", "老婆，我今天帅吗？"],
    ["giggle", "어제도 그 말 했잖어유", "You said that yesterday too", "昨日も同じこと言ってたわ", "你昨天也这么说"]],
  ["family_kkumbichi", "family_kkumgyeol",
    ["think", "하늘은 왜 파랗대유?", "Why is the sky blue?", "空はなぜ青いの?", "天空为什么是蓝的？"],
    ["float", "…가만히 보면 알게 뎌", "…Watch quietly, you'll see", "…じっと見ればわかるよ", "…静静看就会懂"]],
  ["family_kkumnuri", "family_twins",
    ["excited", "얘들아, 여행 가자구!", "Little ones, let's travel!", "みんな、旅に出よう!", "小家伙们，去旅行！"],
    ["cheer", "와! 와! 우리도 갈 겨!", "Yay! Yay! We're coming!", "わーい!ぼくたちも行く!", "耶！耶！我们也去！"]],
  ["family_nebeu", "family_doreu",
    ["wave", "도르, 오랜만이에유", "Dor, it's been a while", "ドル、ひさしぶりです", "Dor，好久不见"],
    ["dance", "네브! 옛날처럼 춤춰유", "Neb! Let's dance like old times", "ネブ!昔みたいに踊ろう", "Neb！像从前那样跳舞吧"]],
  ["default-1", "family_kkumdongi",
    ["wave", "동생아, 또 자는 겨?", "Asleep again, little one?", "おーい、また寝てるの?", "又在睡觉吗？"],
    ["sleepy", "자는 게 아녀, 연구여…", "Not sleeping… researching…", "寝てないよ、研究だよ…", "不是睡觉，是研究…"]],
  ["default-1", "family_mongmong",
    ["cheer", "몽몽, 이리 와유!", "Mongmong, come here!", "モンモン、おいで!", "Mongmong，过来！"],
    ["shake", "멍멍! 가유!", "Woof! On my way!", "ワンワン!今行く!", "汪汪！来啦！"]],
  ["family_geumdori", "default-1",
    ["think", "아들, 길은 알고 가는 겨?", "Son, do you know the way?", "息子よ、道はわかるか?", "儿子，认得路吗？"],
    ["wink", "지도는 제가 볼게유!", "Leave the map to me!", "地図はまかせて!", "地图交给我！"]],
];

// 특별한 사이가 아니어도 누구나 주고받는 말입니다. [첫마디, 대답]
const COMMON_TALKS = [
  [["wave", "왔어유? 같이 가유!", "Hey, let's go together!", "ねえ、一緒に行こう!", "嘿，一起走吧！"],
    ["cheer", "그려유, 출발!", "Great, let's go!", "いいね、出発!", "好呀，出发！"]],
  [["think", "다음엔 워디 갈까유?", "Where should we go next?", "次はどこ行く?", "接下来去哪儿？"],
    ["excited", "맛있는 데로 가유!", "Somewhere tasty!", "おいしいところ!", "去好吃的地方！"]],
  [["sing", "랄랄라, 따라 불러 봐유", "La la la, sing along", "ラララ、一緒に歌おう", "啦啦啦，跟着唱"],
    ["sing", "랄랄라!", "La la la!", "ラララ!", "啦啦啦！"]],
  [["dance", "이 춤 따라 할 수 있슈?", "Can you copy this dance?", "この踊り、まねできる?", "能学会这个舞吗？"],
    ["dance", "이 정도야 쉽쥬!", "Easy as pie!", "これくらい簡単!", "这太简单啦！"]],
];

// 다 함께 춤출 때의 첫마디와, 이어서 하는 동작 묶음입니다.
export const SHOW_LINE = ["dance", "다 같이 춤춰유!", "Everybody dance!", "みんなで踊ろう!", "大家一起跳舞！"];
export const SHOWS = [["dance", "spin", "cheer"], ["twist", "dance", "wink"], ["cheer", "twist", "spin"]];

const LANGUAGE_COLUMN = { kor: 1, eng: 2, jpn: 3, chs: 4 };

/**
 * 입력: 캐릭터 이미지 경로.
 * 출력: 말 묶음을 찾는 이름. 옷을 입은 꿈돌이도 기본 꿈돌이(default-1)로 본다.
 * 역할: 128·1024px 그림이나 GIF 가 와도 같은 캐릭터의 말을 찾는다.
 * 호출 예시: getVoice("/assets/ggumdori/family_nebeu_128.png") // "family_nebeu"
 */
export function getVoice(ref) {
  const name = String(ref || "").match(/\/(family_[a-z]+)/)?.[1];
  return FAMILY_LINES[name] ? name : "default-1";
}

/**
 * 입력: 캐릭터 이미지 경로.
 * 출력: { taps, idle } — 이 캐릭터가 할 말과 동작.
 * 역할: 옷에 맞는 말이 있으면 기본 꿈돌이의 말보다 먼저 하게 한다.
 * 호출 예시: const { taps } = getLines("/assets/ggumdori/bread_lv1_128.png")
 */
export function getLines(ref) {
  const { taps, idle } = FAMILY_LINES[getVoice(ref)];
  const name = String(ref || "");
  const outfit = OUTFIT_LINES[name.match(/\/([a-z]+)_lv\d/)?.[1]]
    || FAMILY_OUTFIT_LINES[name.match(/\/family_([a-z]+_[a-z]+)/)?.[1]] || [];
  return { taps: [...outfit, ...taps], idle: [...outfit, ...idle] };
}

/**
 * 입력: 함께 있는 캐릭터들의 이미지 경로, 바로 앞에서 나눈 첫마디, 0 이상 1 미만의 난수를 주는 함수.
 * 출력: { from, to, first, reply } — 말할 두 캐릭터의 순서와 대사. 혼자면 null.
 * 역할: 특별한 사이가 함께 있으면 절반은 그 사이의 대화를 고른다. 같은 이야기를 잇달아 하지 않는다.
 * 호출 예시: const talk = pickTalk(refs, lastTalk)
 */
export function pickTalk(refs, last = null, random = Math.random) {
  if (refs.length < 2) return null;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const voices = refs.map(getVoice);
  const special = PAIR_TALKS.flatMap(([a, b, first, reply]) => {
    const from = voices.indexOf(a);
    const to = voices.indexOf(b);
    return from >= 0 && to >= 0 && first !== last ? [{ from, to, first, reply }] : [];
  });
  if (special.length > 0 && random() < 0.5) return pick(special);
  const from = Math.floor(random() * refs.length);
  const to = (from + 1 + Math.floor(random() * (refs.length - 1))) % refs.length;
  const [first, reply] = pick(COMMON_TALKS.filter(([line]) => line !== last));
  return { from, to, first, reply };
}

/**
 * 입력: 대사 한 줄, 화면 언어(번체는 간체 문장을 받아 부르는 쪽에서 바꾼다).
 * 출력: 그 언어의 문장.
 * 역할: 화면 언어에 맞는 칸을 고른다.
 * 호출 예시: getLineText(["wave", "안녕", "Hi", "やあ", "嗨"], "eng") // "Hi"
 */
export function getLineText(line, language) {
  return line[LANGUAGE_COLUMN[language] || (language === "cht" ? 4 : 1)];
}

/** 검사에서 모든 대사를 훑을 때 쓴다. */
export const ALL_LINES = [
  SHOW_LINE,
  ...Object.values(FAMILY_LINES).flatMap(({ taps, idle }) => [...taps, ...idle]),
  ...Object.values(OUTFIT_LINES).flat(),
  ...Object.values(FAMILY_OUTFIT_LINES).flat(),
  ...PAIR_TALKS.flatMap(([, , first, reply]) => [first, reply]),
  ...COMMON_TALKS.flat(),
];
