// @ts-check
// 대전 퀴즈 문제입니다. 문제마다 확인한 자료의 이름과 주소를 함께 적습니다. (2026년 12월 23일 확인)
//
// 한 줄은 [주제, 난이도(1 쉬움·2 보통·3 어려움), 자료, 언어별 [질문, 보기 넷, 풀이]] 입니다.
// 보기의 첫 번째가 정답이고, 화면에서는 섞어서 보여 줍니다.
// 시사(now) 문제는 해가 바뀌면 답이 달라질 수 있으니 자료를 다시 확인해 고칩니다.
const ENCY = (id) => ["한국민족문화대백과사전", `https://encykorea.aks.ac.kr/Article/${id}`];
const CITY = (menu) => ["대전광역시", `https://www.daejeon.go.kr/drh/DrhContentsHtmlView.do?menuSeq=${menu}`];
const EXPO_NEWS = ["전자신문", "https://www.etnews.com/20260224000019"];
const SEONGSIM = ["서울신문", "https://seoul.co.kr/news/plan/founder-secret-notebook/2026/07/06/20260706500063"];
const SIKJANG = ["서울신문", "https://m.seoul.co.kr/news/2009/11/02/20091102028002"];
const TRAM = ["경향신문", "https://www.khan.co.kr/article/202612172042025/"];

export const QUIZ_BANK = [
  /* ── 역사 ── */
  ["history", 1, ENCY("E0014708"), {
    ko: ["1905년에 대전을 지나게 되면서 도시가 커지는 계기가 된 철도는?", ["경부선", "경인선", "경춘선", "강릉선"], "경부선이 ‘한밭’ 마을을 지나면서 역이 생기고 도시가 자라기 시작했어요."],
    en: ["Which railway, passing through Daejeon from 1905, helped the city grow?", ["Gyeongbu Line", "Gyeongin Line", "Gyeongchun Line", "Gangneung Line"], "The Gyeongbu Line ran through the village of Hanbat, and a city grew around the station."],
    ja: ["1905年に大田を通り、街が大きくなるきっかけになった鉄道は？", ["京釜線", "京仁線", "京春線", "江陵線"], "京釜線が「ハンバッ」の村を通り、駅ができて街が育ち始めました。"],
    zh: ["1905年经过大田、带动城市发展的铁路是？", ["京釜线", "京仁线", "京春线", "江陵线"], "京釜线穿过名为“韩巴”的村庄，建起车站后城市开始成长。"],
  }],
  ["history", 2, ENCY("E0041553"), {
    ko: ["1932년 충청남도 도청은 어느 도시에서 대전으로 옮겨 왔을까요?", ["공주", "부여", "천안", "서산"], "충청남도 도청은 1932년 공주에서 대전으로 옮겨 왔어요."],
    en: ["From which city did the South Chungcheong provincial office move to Daejeon in 1932?", ["Gongju", "Buyeo", "Cheonan", "Seosan"], "The provincial office moved from Gongju to Daejeon in 1932."],
    ja: ["1932年、忠清南道の道庁はどの街から大田へ移ってきた？", ["公州", "扶余", "天安", "瑞山"], "忠清南道の道庁は1932年に公州から大田へ移りました。"],
    zh: ["1932年，忠清南道道厅从哪座城市迁到大田？", ["公州", "扶余", "天安", "瑞山"], "忠清南道道厅于1932年从公州迁到大田。"],
  }],
  ["history", 1, ENCY("E0013654"), {
    ko: ["대전 중구 어남동에 생가지가 있는 독립운동가이자 역사학자는?", ["신채호", "안중근", "윤봉길", "안창호"], "단재 신채호 선생의 생가지예요. 1992년 발굴조사 뒤 집을 복원했어요."],
    en: ["Which independence activist and historian was born in Eonam-dong, Daejeon?", ["Shin Chae-ho", "An Jung-geun", "Yun Bong-gil", "Ahn Chang-ho"], "It is the birthplace of Shin Chae-ho. The house was restored after a dig in 1992."],
    ja: ["大田・中区於南洞に生家跡がある独立運動家で歴史学者は？", ["申采浩", "安重根", "尹奉吉", "安昌浩"], "申采浩先生の生家跡です。1992年の発掘調査の後に復元されました。"],
    zh: ["故居位于大田中区於南洞的独立运动家、历史学家是？", ["申采浩", "安重根", "尹奉吉", "安昌浩"], "这里是申采浩先生的故居，1992年发掘调查后进行了复原。"],
  }],
  ["history", 3, CITY(1717), {
    ko: ["대전이 ‘직할시’가 된 해는?", ["1989년", "1979년", "1969년", "2002년"], "1989년에 대전직할시가 되었고, 1995년에 이름이 대전광역시로 바뀌었어요."],
    en: ["In which year did Daejeon become a directly governed city (jikhalsi)?", ["1989", "1979", "1969", "2002"], "It became a directly governed city in 1989, and a metropolitan city in 1995."],
    ja: ["大田が「直轄市」になった年は？", ["1989年", "1979年", "1969年", "2002年"], "1989年に大田直轄市になり、1995年に大田広域市へ名前が変わりました。"],
    zh: ["大田成为“直辖市”是哪一年？", ["1989年", "1979年", "1969年", "2002年"], "1989年成为大田直辖市，1995年改称大田广域市。"],
  }],
  ["history", 3, ["굿모닝충청", "https://www.goodmorningcc.com/news/articleView.html?idxno=89074"], {
    ko: ["세종실록에 유성온정에 행차해 목욕했다고 적힌 임금은?", ["태종", "숙종", "영조", "고종"], "태종 13년에 충청도 유성온정에 행차해 목욕했다는 기록이 전해요."],
    en: ["Which king is recorded as visiting the Yuseong hot spring to bathe?", ["King Taejong", "King Sukjong", "King Yeongjo", "King Gojong"], "Records say King Taejong traveled to the Yuseong spring in the 13th year of his reign."],
    ja: ["儒城の温泉へ出かけて湯に入ったと記録に残る王は？", ["太宗", "粛宗", "英祖", "高宗"], "太宗13年に忠清道の儒城温井へ出かけて入浴したという記録が伝わります。"],
    zh: ["史书记载曾到儒城温泉沐浴的朝鲜国王是？", ["太宗", "肃宗", "英祖", "高宗"], "据记载，太宗13年曾前往忠清道儒城温井沐浴。"],
  }],

  /* ── 문화 ── */
  ["culture", 1, SEONGSIM, {
    ko: ["성심당이 1980년에 처음 내놓은 대표 빵은?", ["튀김소보로", "마늘바게트", "크림단팥빵", "호두파이"], "튀김소보로는 1980년 5월 20일에 처음 나왔어요."],
    en: ["Which signature bread did Sungsimdang first sell in 1980?", ["Fried soboro", "Garlic baguette", "Cream red bean bun", "Walnut pie"], "Fried soboro first went on sale on May 20, 1980."],
    ja: ["聖心堂が1980年に初めて出した看板パンは？", ["揚げソボロ", "ガーリックバゲット", "クリームあんパン", "くるみパイ"], "揚げソボロは1980年5月20日に初めて発売されました。"],
    zh: ["圣心堂1980年首次推出的招牌面包是？", ["油炸酥皮面包", "蒜香法棍", "奶油红豆面包", "核桃派"], "油炸酥皮面包于1980年5月20日首次上市。"],
  }],
  ["culture", 1, SEONGSIM, {
    ko: ["성심당이 1956년 처음 장사를 시작한 곳은?", ["대전역 앞", "유성온천 앞", "엑스포다리 앞", "대청호 앞"], "대전역 한편의 찐빵 노점에서 시작했어요."],
    en: ["Where did Sungsimdang open for business in 1956?", ["By Daejeon Station", "By Yuseong Spa", "By Expo Bridge", "By Daecheong Lake"], "It began as a steamed bun stall beside Daejeon Station."],
    ja: ["聖心堂が1956年に商売を始めた場所は？", ["大田駅の前", "儒城温泉の前", "エキスポ橋の前", "大清湖の前"], "大田駅のそばの蒸しパンの屋台から始まりました。"],
    zh: ["圣心堂1956年最初在哪里开始营业？", ["大田站前", "儒城温泉前", "世博桥前", "大清湖前"], "最初是大田站旁的一个蒸面包摊。"],
  }],
  ["culture", 2, ENCY("E0069289"), {
    ko: ["2007년 대전에 문을 연, 한 화가의 이름을 딴 미술관은?", ["이응노미술관", "이중섭미술관", "박수근미술관", "환기미술관"], "이응노 화백의 작품을 만나는 곳이에요. 프랑스 건축가 로랑 보두앵이 설계했어요."],
    en: ["Which museum, named after a painter, opened in Daejeon in 2007?", ["Lee Ungno Museum", "Lee Jung-seop Museum", "Park Soo-keun Museum", "Whanki Museum"], "It shows the art of Lee Ungno. French architect Laurent Beaudouin designed it."],
    ja: ["2007年に大田に開館した、画家の名前がついた美術館は？", ["李応魯美術館", "李仲燮美術館", "朴寿根美術館", "煥基美術館"], "李応魯画伯の作品に出会える場所で、フランスの建築家ローラン・ボードゥアンが設計しました。"],
    zh: ["2007年在大田开馆、以画家命名的美术馆是？", ["李应鲁美术馆", "李仲燮美术馆", "朴寿根美术馆", "焕基美术馆"], "这里展出李应鲁画伯的作品，由法国建筑师洛朗·博杜安设计。"],
  }],
  ["culture", 2, ["채널김 브런치", "https://brunch.co.kr/@channel-kim/66"], {
    ko: ["2023년 7대 특·광역시 가운데 대전이 인구에 견줘 가장 많았던 음식점은?", ["칼국수 전문점", "냉면 전문점", "밀면 전문점", "막국수 전문점"], "칼국수 전문점이 727곳으로, 인구 1만 명당 5곳꼴이었어요."],
    en: ["In 2023, Daejeon had the most of which restaurant per person among Korea's big cities?", ["Kalguksu shops", "Naengmyeon shops", "Milmyeon shops", "Makguksu shops"], "There were 727 kalguksu shops, about 5 for every 10,000 people."],
    ja: ["2023年、7大都市の中で大田が人口あたり最も多かった飲食店は？", ["カルグクス専門店", "冷麺専門店", "ミルミョン専門店", "マッククス専門店"], "カルグクス専門店は727軒で、人口1万人あたり約5軒でした。"],
    zh: ["2023年，大田人均数量在韩国七大城市中居首的餐馆是？", ["刀切面店", "冷面店", "小麦冷面店", "荞麦面店"], "刀切面专门店有727家，约每1万人5家。"],
  }],
  ["culture", 3, SEONGSIM, {
    ko: ["성심당의 ‘성심(聖心)’은 무슨 뜻일까요?", ["예수님의 마음", "별을 보는 마음", "성을 지키는 마음", "봄을 기다리는 마음"], "어려운 이웃을 위해 살겠다는 뜻을 담은 이름이에요."],
    en: ["What does \"Sungsim\" in Sungsimdang mean?", ["The heart of Jesus", "A heart for the stars", "A heart that guards a castle", "A heart waiting for spring"], "The name carries a promise to live for neighbors in need."],
    ja: ["聖心堂の「聖心」の意味は？", ["イエスの心", "星を見る心", "城を守る心", "春を待つ心"], "困っている隣人のために生きるという思いが込められた名前です。"],
    zh: ["圣心堂的“圣心”是什么意思？", ["耶稣的心", "仰望星星的心", "守护城堡的心", "等待春天的心"], "这个名字蕴含着为困难邻居而活的心愿。"],
  }],

  /* ── 시사 ── */
  ["now", 1, ["굿모닝충청", "https://www.goodmorningcc.com/news/articleView.html?idxno=458063"], {
    ko: ["2026년 대전시정 10대 뉴스 1위에 오른 지역화폐의 이름은?", ["온통대전 2.0", "한밭페이", "꿈돌이머니", "빵빵캐시"], "9월에 다시 시작한 온통대전 2.0이 795표로 1위에 올랐어요."],
    en: ["Which local currency topped Daejeon's city news of the year for 2026?", ["Ontong Daejeon 2.0", "Hanbat Pay", "Ggumdori Money", "Bread Cash"], "Ontong Daejeon 2.0, relaunched in September, came first with 795 votes."],
    ja: ["2026年の大田市政10大ニュースで1位になった地域通貨の名前は？", ["オントン大田2.0", "ハンバッペイ", "クムドリマネー", "パンパンキャッシュ"], "9月に再開したオントン大田2.0が795票で1位になりました。"],
    zh: ["登上2026年大田市政十大新闻榜首的地区货币叫什么？", ["温通大田2.0", "韩巴Pay", "Ggumdori币", "面包现金"], "9月重新启动的温通大田2.0以795票位居第一。"],
  }],
  ["now", 1, TRAM, {
    ko: ["대전 도시철도 2호선 트램은 무엇으로 달릴 예정일까요?", ["수소", "석탄", "휘발유", "장작"], "2026년 12월, 대전시가 수소트램 방식을 그대로 쓰기로 했어요."],
    en: ["What will power the trams on Daejeon's Metro Line 2?", ["Hydrogen", "Coal", "Gasoline", "Firewood"], "In December 2026 the city confirmed it will keep the hydrogen tram plan."],
    ja: ["大田都市鉄道2号線のトラムは何で走る予定？", ["水素", "石炭", "ガソリン", "まき"], "2026年12月、大田市は水素トラムの方式を続けると発表しました。"],
    zh: ["大田城市铁路2号线有轨电车将使用什么能源？", ["氢能", "煤炭", "汽油", "木柴"], "2026年12月，大田市决定维持氢能电车方案。"],
  }],
  ["now", 2, TRAM, {
    ko: ["2026년 12월 발표에서, 2호선 트램이 먼저 일부 구간을 열기로 한 해는?", ["2030년", "2027년", "2033년", "2040년"], "32.2km를 2030년에 먼저 열고, 2031년에 38.8km 전체를 열 계획이에요."],
    en: ["As announced in December 2026, when will part of the Line 2 tram open first?", ["2030", "2027", "2033", "2040"], "The plan is 32.2 km in 2030 and all 38.8 km in 2031."],
    ja: ["2026年12月の発表で、2号線トラムが一部区間を先に開業する年は？", ["2030年", "2027年", "2033年", "2040年"], "2030年に32.2kmを先に開業し、2031年に全38.8kmを開業する計画です。"],
    zh: ["按2026年12月公布的计划，2号线电车哪年先开通部分区间？", ["2030年", "2027年", "2033年", "2040年"], "计划2030年先开通32.2公里，2031年开通全程38.8公里。"],
  }],
  ["now", 1, ["뉴시스", "https://www.newsis.com/view/NISX20250220_0003072751"], {
    ko: ["2025년에 문을 연 대전 한화생명 볼파크에서 야구를 보며 즐길 수 있는 시설은?", ["수영장", "스키장", "낚시터", "놀이공원"], "4층 3루 쪽에 인피니티 풀이 있어요. 야구장에 수영장이 생긴 건 세계 최초로 소개됐어요."],
    en: ["What can you enjoy while watching baseball at the Daejeon ballpark opened in 2025?", ["A swimming pool", "A ski slope", "A fishing pond", "A theme park"], "There is an infinity pool on the 4th floor by third base, introduced as a world first."],
    ja: ["2025年に開場した大田の新球場で、野球を見ながら楽しめる施設は？", ["プール", "スキー場", "釣り堀", "遊園地"], "4階の三塁側にインフィニティプールがあり、球場のプールとして世界初と紹介されました。"],
    zh: ["在2025年启用的大田新棒球场，可以边看球边享受什么？", ["泳池", "滑雪场", "钓鱼场", "游乐园"], "4楼三垒侧设有无边泳池，被介绍为世界首个棒球场泳池。"],
  }],
  ["now", 3, ["위키트리", "https://www.wikitree.co.kr/articles/1176235"], {
    ko: ["2026년 한 해 이용이 800만 건을 넘은 대전의 탈거리는?", ["공영자전거 타슈", "시티투어버스", "대청호 유람선", "보문산 케이블카"], "2025년의 597만 건보다 크게 늘었어요. 타슈는 2009년에 시작했어요."],
    en: ["Which ride in Daejeon passed 8 million uses in 2026 alone?", ["Tashu public bikes", "City tour bus", "Lake cruise", "Mountain cable car"], "That is up from 5.97 million in 2025. Tashu began in 2009."],
    ja: ["2026年の1年間で利用が800万件を超えた大田の乗り物は？", ["公共自転車タシュ", "シティツアーバス", "湖の遊覧船", "山のケーブルカー"], "2025年の597万件から大きく増えました。タシュは2009年に始まりました。"],
    zh: ["2026年全年使用次数突破800万次的大田交通工具是？", ["公共自行车Tashu", "城市观光巴士", "湖上游船", "登山缆车"], "比2025年的597万次大幅增加。Tashu始于2009年。"],
  }],

  /* ── 꿈돌이 ── */
  ["kkumdori", 1, CITY(7637), {
    ko: ["꿈돌이 머리 위 안테나에 달린 것은?", ["별", "하트", "꽃", "방울"], "우주와 이야기하게 해 주는 별이에요. 기분에 따라 색도 바뀐대요."],
    en: ["What sits on top of Ggumdori's antenna?", ["A star", "A heart", "A flower", "A bell"], "The star lets Ggumdori talk with space, and its color changes with mood."],
    ja: ["クムドリの頭のアンテナについているものは？", ["星", "ハート", "花", "鈴"], "宇宙と交信できる星で、気分によって色が変わるそうです。"],
    zh: ["Ggumdori头顶天线上的是什么？", ["星星", "爱心", "花", "铃铛"], "这颗星能与宇宙交流，颜色还会随心情变化。"],
  }],
  ["kkumdori", 1, CITY(7425), {
    ko: ["꿈돌이의 배우자는 누구일까요?", ["꿈순이", "은순이", "꿈빛이", "도르"], "꿈돌이와 꿈순이는 대전을 아끼는 부부예요. 은순이는 꿈돌이의 어머니랍니다."],
    en: ["Who is Ggumdori married to?", ["Ggumsuni", "Eunsuni", "Ggumbichi", "Dor"], "Ggumdori and Ggumsuni are a couple who love Daejeon. Eunsuni is Ggumdori's mother."],
    ja: ["クムドリの結婚相手は誰？", ["クムスニ", "ウンスニ", "クムビチ", "ドル"], "クムドリとクムスニは大田を愛する夫婦です。ウンスニはクムドリの母です。"],
    zh: ["Ggumdori的伴侣是谁？", ["Ggumsuni", "Eunsuni", "Ggumbichi", "Dor"], "Ggumdori和Ggumsuni是一对热爱大田的夫妻。Eunsuni是Ggumdori的母亲。"],
  }],
  ["kkumdori", 2, CITY(7425), {
    ko: ["꿈돌이의 아버지 금돌이가 왕으로 있는 곳은?", ["감필라고", "데네브", "사드르", "안드로메다"], "금돌이는 감필라고의 왕이에요. 데네브는 네브, 사드르는 도르가 온 별이에요."],
    en: ["Ggumdori's father Geumdori is the king of which place?", ["Gampilago", "Deneb", "Sadr", "Andromeda"], "Geumdori is the king of Gampilago. Neb comes from Deneb, and Dor from Sadr."],
    ja: ["クムドリの父グムドリが王を務める場所は？", ["カムピラゴ", "デネブ", "サドル", "アンドロメダ"], "グムドリはカムピラゴの王です。ネブはデネブ、ドルはサドルから来ました。"],
    zh: ["Ggumdori的父亲Geumdori是哪里的国王？", ["Gampilago", "天津四", "天津一", "仙女座"], "Geumdori是Gampilago的国王。Neb来自天津四，Dor来自天津一。"],
  }],
  ["kkumdori", 2, CITY(7425), {
    ko: ["꿈씨네 첫째 꿈빛이가 아주 좋아하는 것은?", ["과학", "낚시", "요리", "낮잠"], "꿈빛이는 어려운 과학 질문으로 꿈돌이와 꿈순이를 자주 당황하게 해요."],
    en: ["What does Ggumbichi, the oldest child, love most?", ["Science", "Fishing", "Cooking", "Napping"], "Ggumbichi often puzzles the parents with difficult science questions."],
    ja: ["長子のクムビチが大好きなものは？", ["科学", "釣り", "料理", "昼寝"], "クムビチは難しい質問でクムドリとクムスニをよく困らせます。"],
    zh: ["老大Ggumbichi最喜欢什么？", ["科学", "钓鱼", "做饭", "午睡"], "Ggumbichi常用难题让Ggumdori和Ggumsuni不知所措。"],
  }],
  ["kkumdori", 3, CITY(7425), {
    ko: ["꿈씨패밀리의 반려견 몽몽은 지구에 오기 전 무엇이었을까요?", ["혜성 늑대", "달토끼", "은하 고래", "별 여우"], "긴 꼬리가 멋진 혜성 늑대였는데, 지구에 오면서 작은 강아지가 됐어요."],
    en: ["What was Mongmong, the family dog, before coming to Earth?", ["A comet wolf", "A moon rabbit", "A galaxy whale", "A star fox"], "Mongmong was a comet wolf with a splendid long tail, and became a puppy on Earth."],
    ja: ["愛犬モンモンは地球に来る前、何だった？", ["彗星オオカミ", "月ウサギ", "銀河クジラ", "星ギツネ"], "長いしっぽが立派な彗星オオカミでしたが、地球に来て小さな子犬になりました。"],
    zh: ["宠物狗Mongmong来到地球之前是什么？", ["彗星狼", "月兔", "银河鲸", "星狐"], "它原是拥有漂亮长尾巴的彗星狼，来到地球后变成了小狗。"],
  }],

  /* ── 엑스포 ── */
  ["expo", 1, ENCY("E0014725"), {
    ko: ["대전엑스포가 열린 해는?", ["1993년", "1988년", "2002년", "2012년"], "1993년 8월 7일부터 11월 7일까지 열렸어요."],
    en: ["In which year was the Daejeon Expo held?", ["1993", "1988", "2002", "2012"], "It ran from August 7 to November 7, 1993."],
    ja: ["大田エキスポが開かれた年は？", ["1993年", "1988年", "2002年", "2012年"], "1993年8月7日から11月7日まで開かれました。"],
    zh: ["大田世博会是哪一年举办的？", ["1993年", "1988年", "2002年", "2012年"], "从1993年8月7日举办到11月7日。"],
  }],
  ["expo", 1, ENCY("E0014725"), {
    ko: ["대전엑스포를 상징하는 탑의 이름은?", ["한빛탑", "다보탑", "남산서울타워", "부산타워"], "과거를 바탕으로 현재와 미래를 잇는 빛을 뜻하는 탑이에요."],
    en: ["What is the symbol tower of the Daejeon Expo called?", ["Hanbit Tower", "Dabotap", "N Seoul Tower", "Busan Tower"], "The tower stands for a light joining the past, present and future."],
    ja: ["大田エキスポのシンボルタワーの名前は？", ["ハンビッ塔", "多宝塔", "Nソウルタワー", "釜山タワー"], "過去をもとに現在と未来をつなぐ光を表す塔です。"],
    zh: ["大田世博会的标志塔叫什么？", ["韩光塔", "多宝塔", "N首尔塔", "釜山塔"], "这座塔象征着连接过去、现在与未来的光。"],
  }],
  ["expo", 2, ENCY("E0014725"), {
    ko: ["대전엑스포는 며칠 동안 열렸을까요?", ["93일", "30일", "150일", "365일"], "1993년에 93일 동안 열렸고, 한빛탑의 높이도 93m예요."],
    en: ["How many days did the Daejeon Expo last?", ["93 days", "30 days", "150 days", "365 days"], "It lasted 93 days in 1993, and Hanbit Tower is 93 m tall too."],
    ja: ["大田エキスポは何日間開かれた？", ["93日", "30日", "150日", "365日"], "1993年に93日間開かれ、ハンビッ塔の高さも93mです。"],
    zh: ["大田世博会持续了多少天？", ["93天", "30天", "150天", "365天"], "1993年举办了93天，韩光塔的高度也是93米。"],
  }],
  ["expo", 2, EXPO_NEWS, {
    ko: ["대전엑스포를 찾은 관람객은 모두 몇 명쯤일까요?", ["약 1,400만 명", "약 14만 명", "약 140만 명", "약 1억 4천만 명"], "모두 1,400만 5,808명이 다녀갔어요. 108개 나라가 함께했답니다."],
    en: ["About how many people visited the Daejeon Expo?", ["About 14 million", "About 140,000", "About 1.4 million", "About 140 million"], "In all, 14,005,808 people came, and 108 countries took part."],
    ja: ["大田エキスポの来場者はおよそ何人？", ["約1,400万人", "約14万人", "約140万人", "約1億4千万人"], "合わせて1,400万5,808人が訪れ、108か国が参加しました。"],
    zh: ["参观大田世博会的人数大约是多少？", ["约1400万人", "约14万人", "约140万人", "约1.4亿人"], "共有14,005,808人到访，108个国家参加。"],
  }],
  ["expo", 3, ENCY("E0014725"), {
    ko: ["한빛탑 아래쪽을 화강석으로 만들어 나타낸 문화유산은?", ["첨성대", "숭례문", "석굴암", "해인사"], "아래쪽은 첨성대를 뜻하는 화강석, 위쪽은 스테인리스 스틸이에요."],
    en: ["Which heritage site does the granite base of Hanbit Tower stand for?", ["Cheomseongdae", "Sungnyemun", "Seokguram", "Haeinsa"], "The granite base stands for Cheomseongdae observatory, and the top is stainless steel."],
    ja: ["ハンビッ塔の下部の花崗岩が表している文化遺産は？", ["瞻星台", "崇礼門", "石窟庵", "海印寺"], "下部は瞻星台を表す花崗岩、上部はステンレススチールです。"],
    zh: ["韩光塔底部的花岗石象征哪处文化遗产？", ["瞻星台", "崇礼门", "石窟庵", "海印寺"], "底部的花岗石象征瞻星台，上部为不锈钢。"],
  }],

  /* ── 과학 ── */
  ["science", 1, ["뉴시스", "https://mobile.newsis.com/view/NISX20230223_0002203502"], {
    ko: ["대전에 있는 핵융합 연구 장치 KSTAR의 별명은?", ["인공태양", "인공달", "인공화산", "인공무지개"], "2021년 1억 도의 플라스마를 30초 동안 유지하는 세계 기록을 세웠어요."],
    en: ["What is the nickname of KSTAR, the fusion device in Daejeon?", ["Artificial sun", "Artificial moon", "Artificial volcano", "Artificial rainbow"], "In 2021 it set a world record by holding 100-million-degree plasma for 30 seconds."],
    ja: ["大田にある核融合研究装置KSTARの愛称は？", ["人工太陽", "人工月", "人工火山", "人工の虹"], "2021年に1億度のプラズマを30秒間保つ世界記録を立てました。"],
    zh: ["位于大田的核聚变研究装置KSTAR的昵称是？", ["人造太阳", "人造月亮", "人造火山", "人造彩虹"], "2021年，它创下将1亿度等离子体维持30秒的世界纪录。"],
  }],
  ["science", 1, ["데일리안", "https://www.dailian.co.kr/news/view/1293999/"], {
    ko: ["대전 유성구의 한국항공우주연구원이 우리 기술로 개발한 우주 발사체는?", ["누리호", "아폴로호", "보이저호", "소유즈호"], "누리호는 2022년 6월 두 번째 발사에서 성공했어요."],
    en: ["Which space rocket was developed by the institute KARI in Daejeon?", ["Nuri", "Apollo", "Voyager", "Soyuz"], "Nuri succeeded on its second launch in June 2022."],
    ja: ["大田・儒城区の韓国航空宇宙研究院が開発したロケットは？", ["ヌリ号", "アポロ", "ボイジャー", "ソユーズ"], "ヌリ号は2022年6月の2回目の打ち上げで成功しました。"],
    zh: ["位于大田儒城区的韩国航空宇宙研究院研发的运载火箭是？", ["世界号（Nuri）", "阿波罗", "旅行者", "联盟号"], "世界号在2022年6月第二次发射时取得成功。"],
  }],
  ["science", 2, ["주간경향", "https://weekly.khan.co.kr/article/17009"], {
    ko: ["대전 KAIST가 만들어 1992년에 쏘아 올린 인공위성은?", ["우리별 1호", "무궁화 1호", "아리랑 1호", "천리안 1호"], "우리별 1호 뒤로 1993년 2호, 1999년 3호가 이어졌어요."],
    en: ["Which satellite made by KAIST in Daejeon was launched in 1992?", ["KITSAT-1 (Uribyeol)", "Koreasat 1", "Arirang 1", "Chollian 1"], "KITSAT-2 followed in 1993 and KITSAT-3 in 1999."],
    ja: ["大田のKAISTが作り、1992年に打ち上げた人工衛星は？", ["ウリビョル1号", "ムグンファ1号", "アリラン1号", "チョリアン1号"], "続いて1993年に2号、1999年に3号が打ち上げられました。"],
    zh: ["大田KAIST研制、1992年发射的人造卫星是？", ["我们的星1号", "无穷花1号", "阿里郎1号", "千里眼1号"], "随后1993年发射了2号，1999年发射了3号。"],
  }],
  ["science", 2, ENCY("E0006246"), {
    ko: ["국립중앙과학관의 지름 23m 돔에서 볼 수 있는 것은?", ["밤하늘의 별", "살아 있는 고래", "눈 덮인 스키장", "비밀 금고"], "천체관이에요. 국립중앙과학관은 1990년에 대전으로 옮겨 왔어요."],
    en: ["What can you see in the 23 m dome of the National Science Museum?", ["The stars at night", "Live whales", "A snowy ski slope", "A secret vault"], "It is the planetarium. The museum moved to Daejeon in 1990."],
    ja: ["国立中央科学館の直径23mのドームで見られるものは？", ["夜空の星", "生きたクジラ", "雪のスキー場", "秘密の金庫"], "プラネタリウムです。科学館は1990年に大田へ移りました。"],
    zh: ["在国立中央科学馆直径23米的穹顶里能看到什么？", ["夜空的星星", "活的鲸鱼", "滑雪场", "秘密金库"], "那是天体馆。科学馆于1990年迁到大田。"],
  }],
  ["science", 3, ["국가기록원", "https://theme.archives.go.kr/next/koreaOfRecord/daedukResearch.do"], {
    ko: ["1996년 대덕의 ETRI가 세계 최초로 상용화한 기술은?", ["CDMA 이동통신", "와이파이", "GPS", "블루투스"], "휴대전화 통신 기술인 CDMA를 세계에서 처음으로 상용화했어요."],
    en: ["Which technology did ETRI in Daedeok commercialize first in the world in 1996?", ["CDMA mobile phones", "Wi-Fi", "GPS", "Bluetooth"], "It was the first in the world to put CDMA mobile communication to commercial use."],
    ja: ["1996年に大徳のETRIが世界で初めて商用化した技術は？", ["CDMA移動通信", "Wi-Fi", "GPS", "Bluetooth"], "携帯電話の通信技術CDMAを世界で初めて商用化しました。"],
    zh: ["1996年大德的ETRI在全球首次商用的技术是？", ["CDMA移动通信", "Wi-Fi", "GPS", "蓝牙"], "它在全球首次实现了手机通信技术CDMA的商用化。"],
  }],

  /* ── 유래 ── */
  ["origin", 1, CITY(1717), {
    ko: ["‘대전(大田)’을 뜻하는 우리말 이름은?", ["한밭", "달구벌", "빛고을", "서라벌"], "크다는 뜻의 ‘한’과 ‘밭’이 만나, 넓은 들판을 뜻해요."],
    en: ["What is the native Korean name for Daejeon?", ["Hanbat", "Dalgubeol", "Bitgoeul", "Seorabeol"], "\"Han\" means big and \"bat\" means field, so it means a wide field."],
    ja: ["「大田」を表す固有語の名前は？", ["ハンバッ", "タルグボル", "ピッコウル", "ソラボル"], "「大きい」の「ハン」と「畑」の「バッ」で、広い野原を意味します。"],
    zh: ["“大田”的韩语固有名称是？", ["韩巴（Hanbat）", "达句伐", "光之乡", "徐罗伐"], "“韩”意为大，“巴”意为田，合起来就是宽广的田野。"],
  }],
  ["origin", 1, ["시대", "https://www.sidae.com/article/2019121008008056301"], {
    ko: ["계족산은 산줄기가 무엇을 닮아 붙은 이름일까요?", ["닭의 발", "소의 뿔", "거북의 등", "용의 꼬리"], "산줄기가 닭발처럼 펼쳐져서 닭 계(鷄), 발 족(足)을 써요."],
    en: ["Gyejoksan is named after what its ridges look like. What is it?", ["A chicken's foot", "A cow's horn", "A turtle's back", "A dragon's tail"], "The ridges spread out like a chicken's foot, which is what \"gyejok\" means."],
    ja: ["鶏足山の名前は、山並みが何に似ていることから？", ["鶏の足", "牛の角", "亀の甲羅", "竜の尾"], "山並みが鶏の足のように広がっていることから名づけられました。"],
    zh: ["鸡足山因山势像什么而得名？", ["鸡爪", "牛角", "龟背", "龙尾"], "山脉像鸡爪一样展开，因此得名。"],
  }],
  ["origin", 2, SIKJANG, {
    ko: ["식장산(食藏山)의 이름에 담긴 뜻은?", ["밥을 저장한 산", "나무를 심은 산", "별을 세는 산", "구름이 쉬는 산"], "백제의 한 장군이 군량미를 숨겨 두었다는 이야기가 전해요."],
    en: ["What does the name of Mt. Sikjang mean?", ["The mountain that stored food", "The mountain of planted trees", "The mountain that counts stars", "The mountain where clouds rest"], "One story says a Baekje general hid army rice there."],
    ja: ["食蔵山という名前の意味は？", ["ご飯を蓄えた山", "木を植えた山", "星を数える山", "雲が休む山"], "百済のある将軍が兵糧米を隠したという話が伝わっています。"],
    zh: ["食藏山这个名字是什么意思？", ["储藏粮食的山", "种满树木的山", "数星星的山", "云休息的山"], "相传百济的一位将军曾把军粮藏在这里。"],
  }],
  ["origin", 3, ENCY("E0014844"), {
    ko: ["대청호의 ‘대청’은 어디에서 온 이름일까요?", ["대덕군과 청원군", "대구와 청도군", "대마도와 청도", "대문과 대청마루"], "호수를 만들 때 있던 두 군의 앞 글자를 땄어요."],
    en: ["Where does the name \"Daecheong\" Lake come from?", ["Daedeok and Cheongwon counties", "Daegu and Cheongdo", "Two islands", "A gate and a hall"], "It joins the first syllables of the two counties where the lake was made."],
    ja: ["大清湖の「大清」は何から来た名前？", ["大徳郡と清原郡", "大邱と清道郡", "2つの島", "門と板の間"], "湖を造った当時の2つの郡の頭文字を取りました。"],
    zh: ["大清湖的“大清”来自哪里？", ["大德郡和清原郡", "大邱和清道郡", "两座岛屿", "大门和厅堂"], "取自建湖时两个郡名的首字。"],
  }],
  ["origin", 2, ["경향신문", "https://www.khan.co.kr/article/201109051605502/amp"], {
    ko: ["보문산은 원래 무엇이라 불리다 이름이 바뀌었다고 전할까요?", ["보물산", "보름산", "보리산", "보라산"], "보물이 묻혀 있는 산이라는 뜻의 ‘보물산’이 ‘보문산’이 되었다고 해요."],
    en: ["What is Mt. Bomun said to have been called before?", ["Bomulsan (treasure)", "Boreumsan (full moon)", "Borisan (barley)", "Borasan (purple)"], "It is said that \"treasure mountain\" slowly turned into Bomunsan."],
    ja: ["宝文山はもともと何と呼ばれていたと伝わる？", ["宝物山", "満月山", "麦山", "紫山"], "宝物が埋まっている山という意味の「宝物山」が「宝文山」になったそうです。"],
    zh: ["相传宝文山原来叫什么？", ["宝物山", "满月山", "大麦山", "紫色山"], "据说意为埋着宝物的“宝物山”后来变成了“宝文山”。"],
  }],

  /* ── 전통 ── */
  ["tradition", 1, ENCY("E0072918"), {
    ko: ["대전 부사동에서 부사칠석놀이를 하는 날은 음력으로 언제일까요?", ["7월 7일", "1월 1일", "5월 5일", "8월 15일"], "견우와 직녀가 만난다는 칠석에 두 마을이 함께 샘을 치우고 놀아요."],
    en: ["On which lunar day is the Busa Chilseok festival held in Daejeon?", ["7th day of the 7th month", "1st day of the 1st month", "5th day of the 5th month", "15th day of the 8th month"], "On Chilseok, two villages clean the spring and celebrate together."],
    ja: ["大田・芙沙洞の芙沙七夕ノリを行うのは旧暦のいつ？", ["7月7日", "1月1日", "5月5日", "8月15日"], "牽牛と織女が会う七夕に、2つの村が一緒に泉を掃除して遊びます。"],
    zh: ["大田芙沙洞的七夕游戏在农历哪一天举行？", ["七月初七", "正月初一", "五月初五", "八月十五"], "在牛郎织女相会的七夕，两个村子一起清理泉水并庆祝。"],
  }],
  ["tradition", 2, ENCY("E0040532"), {
    ko: ["대전시 무형유산으로 지정된 농악의 이름은?", ["웃다리농악", "강릉농악", "진주삼천포농악", "이리농악"], "충청·경기 지역의 농악이에요. 칠채가락과 무동놀이가 발달했어요."],
    en: ["Which farmers' music is Daejeon's city intangible heritage?", ["Utdari Nongak", "Gangneung Nongak", "Jinju Samcheonpo Nongak", "Iri Nongak"], "It comes from the Chungcheong and Gyeonggi regions, known for its chilchae rhythm."],
    ja: ["大田市の無形遺産に指定された農楽の名前は？", ["ウッタリ農楽", "江陵農楽", "晋州三千浦農楽", "裡里農楽"], "忠清・京畿地域の農楽で、チルチェのリズムと子どもの舞が発達しました。"],
    zh: ["被指定为大田市非物质遗产的农乐是？", ["Utdari农乐", "江陵农乐", "晋州三千浦农乐", "里里农乐"], "这是忠清、京畿地区的农乐，以“七采”节奏闻名。"],
  }],
  ["tradition", 2, ENCY("E0065464"), {
    ko: ["대전 송촌동의 보물 ‘동춘당’을 지은 조선의 학자는?", ["송준길", "정약용", "이황", "허준"], "송준길은 자신의 호 ‘동춘당’을 집 이름으로 붙였어요."],
    en: ["Which Joseon scholar built Dongchundang, a treasure in Songchon-dong?", ["Song Jun-gil", "Jeong Yak-yong", "Yi Hwang", "Heo Jun"], "Song Jun-gil named the house after his own pen name."],
    ja: ["大田・宋村洞の宝物「同春堂」を建てた朝鮮の学者は？", ["宋浚吉", "丁若鏞", "李滉", "許浚"], "宋浚吉は自分の号「同春堂」を家の名前にしました。"],
    zh: ["建造大田宋村洞宝物“同春堂”的朝鲜学者是？", ["宋浚吉", "丁若镛", "李滉", "许浚"], "宋浚吉用自己的号“同春堂”为房子命名。"],
  }],
  ["tradition", 2, ["브라보마이라이프", "https://bravo.etoday.co.kr/view/atc_view/11981"], {
    ko: ["송시열이 지은 대전 남간정사의 대청마루 밑으로 지나가는 것은?", ["물길", "기찻길", "지하철", "비밀 계단"], "뒷산에서 내려온 물이 마루 밑을 지나 앞의 연못으로 흘러요."],
    en: ["What passes under the wooden floor of Namganjeongsa, built by Song Si-yeol?", ["A stream", "A railway", "A subway", "A secret stairway"], "Water from the hill behind runs under the floor and into the pond."],
    ja: ["宋時烈が建てた南澗精舎の板の間の下を通るものは？", ["水の流れ", "線路", "地下鉄", "秘密の階段"], "裏山からの水が床の下を通り、前の池へ流れます。"],
    zh: ["宋时烈所建南涧精舍的厅堂下面流过的是？", ["溪水", "铁路", "地铁", "秘密楼梯"], "后山流下的水从地板下穿过，流入前面的池塘。"],
  }],
  ["tradition", 3, ENCY("E0072918"), {
    ko: ["부사칠석놀이의 마지막 놀이 ‘장치기’는 어떻게 이길까요?", ["공을 쳐서 상대 깃대 맞히기", "줄을 당겨 상대 끌어오기", "연줄을 먼저 끊기", "그네를 더 높이 타기"], "견우 쪽과 직녀 쪽이 나뉘어 공을 치는 민속 경기예요."],
    en: ["How do you win Jangchigi, the last game of the Busa Chilseok festival?", ["Hit the other flagpole with a ball", "Pull the other team over", "Cut the other kite's string", "Swing the highest"], "Two teams, for the herder and the weaver, hit a ball toward the other's flagpole."],
    ja: ["芙沙七夕ノリの最後の遊び「チャンチギ」の勝ち方は？", ["球を打って相手の旗ざおに当てる", "綱で相手を引き寄せる", "たこの糸を先に切る", "ブランコを高くこぐ"], "牽牛側と織女側に分かれて球を打つ民俗競技です。"],
    zh: ["芙沙七夕游戏最后的“杖击球”怎样取胜？", ["击球打中对方旗杆", "拔河拉动对方", "先割断风筝线", "秋千荡得更高"], "这是分成牛郎队和织女队击球的民俗竞技。"],
  }],

  /* ── 관광지 ── */
  ["sights", 1, ["시대", "https://www.sidae.com/article/2019121008008056301"], {
    ko: ["계족산에서 맨발로 걷기 좋은 14.5km 길은?", ["황톳길", "유릿길", "얼음길", "모래사막길"], "계족산 허리를 한 바퀴 도는 숲길에 황토를 깔았어요."],
    en: ["Which 14.5 km trail on Gyejoksan is loved for barefoot walking?", ["Red clay trail", "Glass trail", "Ice trail", "Desert trail"], "Red clay covers a forest road that loops around the mountain."],
    ja: ["鶏足山で裸足で歩くのに人気の14.5kmの道は？", ["黄土の道", "ガラスの道", "氷の道", "砂漠の道"], "山の中腹を一周する林道に黄土が敷かれています。"],
    zh: ["鸡足山上适合赤脚行走的14.5公里小路是？", ["黄土路", "玻璃路", "冰路", "沙漠路"], "环绕山腰的林道上铺了黄土。"],
  }],
  ["sights", 1, ["브라보마이라이프", "https://bravo.etoday.co.kr/view/atc_view/17900"], {
    ko: ["장태산자연휴양림의 숲을 이루는 나무는?", ["메타세쿼이아", "야자나무", "바오밥나무", "올리브나무"], "6천 그루가 넘는 메타세쿼이아 사이로 스카이타워가 서 있어요."],
    en: ["Which trees make up the forest at Jangtaesan?", ["Metasequoias", "Palms", "Baobabs", "Olive trees"], "The Sky Tower rises among more than 6,000 metasequoias."],
    ja: ["チャンテサン自然休養林の森をつくる木は？", ["メタセコイア", "ヤシ", "バオバブ", "オリーブ"], "6千本を超えるメタセコイアの間にスカイタワーが立っています。"],
    zh: ["长泰山自然休养林由哪种树组成？", ["水杉", "棕榈树", "猴面包树", "橄榄树"], "天空塔矗立在六千多棵水杉之间。"],
  }],
  ["sights", 2, ["서울신문", "https://m.go.seoul.co.kr/news/2015/04/06/20150406014005"], {
    ko: ["대전 뿌리공원에 줄지어 선 조형물의 주제는?", ["성씨", "공룡", "별자리", "자동차"], "문중마다 세운 조형물에서 내 성씨의 뿌리를 찾아볼 수 있어요. 1997년에 문을 열었어요."],
    en: ["What are the sculptures in Daejeon's Ppuri Park about?", ["Family names", "Dinosaurs", "Constellations", "Cars"], "Each clan set up its own sculpture, so you can look for your family roots. It opened in 1997."],
    ja: ["大田のプリ公園に並ぶ造形物のテーマは？", ["姓氏", "恐竜", "星座", "自動車"], "一族ごとに建てた造形物で姓のルーツを探せます。1997年に開園しました。"],
    zh: ["大田根源公园里成排雕塑的主题是？", ["姓氏", "恐龙", "星座", "汽车"], "各宗族都立了雕塑，可以寻找自己姓氏的根源。公园于1997年开放。"],
  }],
  ["sights", 2, ENCY("E0075243"), {
    ko: ["정부대전청사 가까이에 있는, 전국 최대의 도심 속 인공수목원은?", ["한밭수목원", "천리포수목원", "국립세종수목원", "아침고요수목원"], "둔산대공원 안에 있어요. 2천 종이 넘는 식물을 만날 수 있어요."],
    en: ["Which arboretum in Daejeon is known as Korea's largest man-made one in a city?", ["Hanbat Arboretum", "Chollipo Arboretum", "Sejong National Arboretum", "Garden of Morning Calm"], "It is in Dunsan Grand Park and has more than 2,000 kinds of plants."],
    ja: ["政府大田庁舎の近くにある、国内最大の都心の人工樹木園は？", ["ハンバッ樹木園", "千里浦樹木園", "国立世宗樹木園", "アチムゴヨ樹木園"], "屯山大公園の中にあり、2千種を超える植物に出会えます。"],
    zh: ["位于政府大田厅舍附近、韩国最大的城市人工树木园是？", ["韩巴树木园", "千里浦树木园", "国立世宗树木园", "晨静树木园"], "位于屯山大公园内，可以看到两千多种植物。"],
  }],
  ["sights", 3, ENCY("E0014844"), {
    ko: ["대청호를 만든 대청댐이 완공된 해는?", ["1980년", "1960년", "1995년", "2008년"], "1975년에 공사를 시작해 1980년 12월에 마쳤어요."],
    en: ["When was Daecheong Dam, which formed the lake, completed?", ["1980", "1960", "1995", "2008"], "Work began in 1975 and finished in December 1980."],
    ja: ["大清湖をつくった大清ダムが完成した年は？", ["1980年", "1960年", "1995年", "2008年"], "1975年に工事を始め、1980年12月に終えました。"],
    zh: ["形成大清湖的大清水坝是哪年建成的？", ["1980年", "1960年", "1995年", "2008年"], "1975年动工，1980年12月完工。"],
  }],

  /* ── 전설 ── */
  ["legend", 1, ["굿모닝충청", "https://www.goodmorningcc.com/news/articleView.html?idxno=89074"], {
    ko: ["유성온천 전설에서, 어머니가 뜨거운 물웅덩이에서 본 새는?", ["학", "부엉이", "까마귀", "앵무새"], "학이 다녀간 물로 다친 아들을 씻겼더니 상처가 나았다고 전해요."],
    en: ["In the Yuseong Spa legend, which bird did the mother see in the hot water?", ["A crane", "An owl", "A crow", "A parrot"], "She washed her wounded son in that water, and he was healed."],
    ja: ["儒城温泉の伝説で、母が熱い水たまりで見た鳥は？", ["鶴", "フクロウ", "カラス", "オウム"], "鶴がいた湯で傷ついた息子を洗うと、傷が治ったと伝わります。"],
    zh: ["在儒城温泉的传说中，母亲在热水塘里看到了什么鸟？", ["鹤", "猫头鹰", "乌鸦", "鹦鹉"], "相传她用那里的水为受伤的儿子清洗，伤口就痊愈了。"],
  }],
  ["legend", 1, SIKJANG, {
    ko: ["식장산 전설에서, 가난한 부부가 땅에서 파낸 신기한 물건은?", ["먹을 것이 끝없이 나오는 그릇", "하늘을 나는 신발", "말하는 거울", "노래하는 종"], "부부는 어머니가 돌아가신 뒤 그 그릇을 다시 산에 묻었다고 해요."],
    en: ["In the Mt. Sikjang legend, what did a poor couple dig up?", ["A bowl that never ran out of food", "Flying shoes", "A talking mirror", "A singing bell"], "After their mother passed away, they buried the bowl in the mountain again."],
    ja: ["食蔵山の伝説で、貧しい夫婦が掘り出した不思議な物は？", ["食べ物が尽きない器", "空を飛ぶ靴", "話す鏡", "歌う鐘"], "母が亡くなった後、夫婦はその器をまた山に埋めたそうです。"],
    zh: ["在食藏山传说中，贫穷的夫妇从地里挖出了什么宝物？", ["食物取之不尽的碗", "会飞的鞋", "会说话的镜子", "会唱歌的钟"], "母亲去世后，夫妇又把碗埋回了山里。"],
  }],
  ["legend", 2, ENCY("E0014708"), {
    ko: ["대전천 목척교의 이름은 누가 받쳐 둔 지게에서 왔다고 전할까요?", ["새우젓 장수", "엿장수", "붓 장수", "우산 장수"], "징검다리에 받쳐 둔 지게가 나무 자(목척)처럼 보였다고 해요."],
    en: ["Mokcheok Bridge is said to be named after whose propped-up carrier frame?", ["A salted shrimp seller", "A taffy seller", "A brush seller", "An umbrella seller"], "Set on the stepping stones, the frame looked like a wooden ruler, or \"mokcheok.\""],
    ja: ["木尺橋の名前は、誰が立てた背負子から来たと伝わる？", ["アミの塩辛売り", "あめ売り", "筆売り", "傘売り"], "飛び石に立てた背負子が木の物差し（木尺）のように見えたそうです。"],
    zh: ["相传木尺桥的名字来自谁支起的背架？", ["卖虾酱的人", "卖麦芽糖的人", "卖毛笔的人", "卖伞的人"], "据说支在踏脚石上的背架看起来像一把木尺。"],
  }],
  ["legend", 2, ENCY("E0072918"), {
    ko: ["부사동 전설에서, 부용이 전쟁에 나간 사득을 기다리던 곳은?", ["보문산 선바위", "계족산성 성벽", "대청호 나루터", "갑천 징검다리"], "서로 사랑한 부용과 사득의 이야기는 마을의 ‘부사샘’에도 남아 있어요."],
    en: ["In the Busa-dong legend, where did Buyong wait for Sadeuk to return from war?", ["Seonbawi rock on Mt. Bomun", "The wall of Gyejoksan Fortress", "A ferry on Daecheong Lake", "Stepping stones on Gapcheon"], "The spring of the two lovers, Buyong and Sadeuk, is called Busa Spring."],
    ja: ["芙沙洞の伝説で、プヨンが戦に出たサドゥクを待った場所は？", ["宝文山の立ち岩", "鶏足山城の城壁", "大清湖の渡し場", "甲川の飛び石"], "恋人プヨンとサドゥクの物語とともに「芙沙の泉」が伝わります。"],
    zh: ["在芙沙洞的传说中，芙蓉在哪里等待出征的沙得？", ["宝文山立岩", "鸡足山城城墙", "大清湖渡口", "甲川踏脚石"], "与恋人芙蓉、沙得的故事一起，流传着“芙沙泉”的传说。"],
  }],
  ["legend", 3, SIKJANG, {
    ko: ["식장산에 3년을 먹고도 남을 보물을 묻었다고 전하는 도술가는?", ["전우치", "홍길동", "임꺽정", "김삿갓"], "조선 중종 때의 도술가 전우치 이야기에서 산 이름이 왔다고도 해요."],
    en: ["Which magician is said to have buried a huge treasure on Mt. Sikjang?", ["Jeon Woo-chi", "Hong Gil-dong", "Im Kkeok-jeong", "Kim Satgat"], "Some say the mountain's name comes from this tale of Jeon Woo-chi, set in the 16th century."],
    ja: ["食蔵山に3年分を超える宝を埋めたと伝わる道士は？", ["田禹治", "洪吉童", "林巨正", "金サッカ"], "朝鮮中宗の時代の道士・田禹治の話が山の名の由来ともいわれます。"],
    zh: ["相传在食藏山埋下足够吃三年的宝物的道士是？", ["田禹治", "洪吉童", "林巨正", "金笠"], "也有说法认为，山名来自朝鲜中宗时期道士田禹治的故事。"],
  }],
  /* ── 난이도 상에만 나오는 문제: 위 문제의 풀이에서 확인한 내용을 다시 묻습니다 ── */
  ["history", 3, CITY(1717), {
    ko: ["대전직할시의 이름이 대전광역시로 바뀐 해는?", ["1995년", "1989년", "1993년", "1998년"], "1989년에 직할시가 되었고, 1995년에 광역시로 이름이 바뀌었어요."],
    en: ["In which year was Daejeon Jikhalsi renamed Daejeon Metropolitan City?", ["1995", "1989", "1993", "1998"], "It became a directly governed city in 1989 and was renamed in 1995."],
    ja: ["大田直轄市が大田広域市に名前を変えた年は？", ["1995年", "1989年", "1993年", "1998年"], "1989年に直轄市となり、1995年に広域市へ名前が変わりました。"],
    zh: ["大田直辖市是哪一年更名为大田广域市的？", ["1995年", "1989年", "1993年", "1998年"], "1989年成为直辖市，1995年更名为广域市。"],
  }],
  ["culture", 3, ENCY("E0069289"), {
    ko: ["이응노미술관을 설계한 프랑스 건축가는?", ["로랑 보두앵", "장 누벨", "르 코르뷔지에", "도미니크 페로"], "로랑 보두앵이 설계해 2007년에 문을 열었어요."],
    en: ["Which French architect designed the Lee Ungno Museum?", ["Laurent Beaudouin", "Jean Nouvel", "Le Corbusier", "Dominique Perrault"], "Laurent Beaudouin designed it, and it opened in 2007."],
    ja: ["李応魯美術館を設計したフランスの建築家は？", ["ローラン・ボードゥアン", "ジャン・ヌーヴェル", "ル・コルビュジエ", "ドミニク・ペロー"], "ローラン・ボードゥアンが設計し、2007年に開館しました。"],
    zh: ["设计李应鲁美术馆的法国建筑师是？", ["洛朗·博杜安", "让·努维尔", "勒·柯布西耶", "多米尼克·佩罗"], "由洛朗·博杜安设计，2007年开馆。"],
  }],
  ["culture", 3, ["채널김 브런치", "https://brunch.co.kr/@channel-kim/66"], {
    ko: ["2023년 대전에 있던 칼국수 전문점은 모두 몇 곳일까요?", ["727곳", "127곳", "327곳", "1,527곳"], "727곳으로, 인구 1만 명당 5곳꼴이었어요."],
    en: ["How many kalguksu restaurants did Daejeon have in 2023?", ["727", "127", "327", "1,527"], "There were 727, about 5 for every 10,000 people."],
    ja: ["2023年、大田にあったカルグクス専門店は全部で何軒？", ["727軒", "127軒", "327軒", "1,527軒"], "727軒で、人口1万人あたり約5軒でした。"],
    zh: ["2023年大田共有多少家刀切面专营店？", ["727家", "127家", "327家", "1527家"], "共727家，约每1万人5家。"],
  }],
  ["now", 3, TRAM, {
    ko: ["2026년 12월 발표에서, 대전 2호선 트램 전체 길이는?", ["38.8km", "18.8km", "28.8km", "58.8km"], "2030년에 32.2km를 먼저 열고, 2031년에 38.8km 전체를 열 계획이에요."],
    en: ["As announced in December 2026, how long is Daejeon's whole Line 2 tram?", ["38.8 km", "18.8 km", "28.8 km", "58.8 km"], "The plan is to open 32.2 km in 2030 and all 38.8 km in 2031."],
    ja: ["2026年12月の発表で、大田2号線トラムの全長は？", ["38.8km", "18.8km", "28.8km", "58.8km"], "2030年に32.2kmを先に、2031年に38.8km全線を開く計画です。"],
    zh: ["按2026年12月公布的计划，大田2号线有轨电车全长是？", ["38.8公里", "18.8公里", "28.8公里", "58.8公里"], "计划2030年先开通32.2公里，2031年全线38.8公里开通。"],
  }],
  ["now", 3, ["위키트리", "https://www.wikitree.co.kr/articles/1176235"], {
    ko: ["2025년 한 해 동안 타슈는 몇 번쯤 이용됐을까요?", ["597만 건", "59만 건", "297만 건", "1,597만 건"], "2025년 597만 건에서 2026년에는 800만 건을 넘었어요."],
    en: ["About how many Tashu rides were taken in 2025?", ["5.97 million", "0.59 million", "2.97 million", "15.97 million"], "It grew from 5.97 million in 2025 to over 8 million in 2026."],
    ja: ["2025年の1年間に、タシュはおよそ何回利用された？", ["597万件", "59万件", "297万件", "1,597万件"], "2025年の597万件から、2026年には800万件を超えました。"],
    zh: ["2025年全年Tashu大约被使用了多少次？", ["597万次", "59万次", "297万次", "1597万次"], "从2025年的597万次增加到2026年的800多万次。"],
  }],
  ["kkumdori", 3, CITY(7425), {
    ko: ["꿈씨패밀리 도르가 온 별은?", ["사드르", "데네브", "베가", "알타이르"], "도르는 사드르, 네브는 데네브에서 왔어요."],
    en: ["Which star did Dor of the Ggumssi Family come from?", ["Sadr", "Deneb", "Vega", "Altair"], "Dor came from Sadr, and Neb came from Deneb."],
    ja: ["クムシファミリーのドルが来た星は？", ["サドル", "デネブ", "ベガ", "アルタイル"], "ドルはサドル、ネブはデネブから来ました。"],
    zh: ["Ggumssi家族的Dor来自哪颗星？", ["天津一", "天津四", "织女星", "牛郎星"], "Dor来自天津一（Sadr），Neb来自天津四（Deneb）。"],
  }],
  ["kkumdori", 3, CITY(7425), {
    ko: ["꿈돌이의 어머니는 누구일까요?", ["은순이", "꿈순이", "꿈누리", "네브"], "은순이는 어머니, 금돌이는 아버지예요. 꿈순이는 꿈돌이의 짝꿍이랍니다."],
    en: ["Who is Ggumdori's mother?", ["Eunsuni", "Ggumsuni", "Ggumnuri", "Neb"], "Eunsuni is the mother and Geumdori the father. Ggumsuni is Ggumdori's partner."],
    ja: ["クムドリのお母さんはだれ？", ["ウンスニ", "クムスニ", "クムヌリ", "ネブ"], "ウンスニがお母さん、グムドリがお父さんです。クムスニはクムドリのパートナーです。"],
    zh: ["Ggumdori的妈妈是谁？", ["Eunsuni", "Ggumsuni", "Ggumnuri", "Neb"], "Eunsuni是妈妈，Geumdori是爸爸。Ggumsuni是Ggumdori的伴侣。"],
  }],
  ["expo", 3, EXPO_NEWS, {
    ko: ["1993년 대전엑스포에 함께한 나라는 몇 개국일까요?", ["108개국", "58개국", "88개국", "158개국"], "108개 나라가 함께했고 1,400만 명이 넘게 다녀갔어요."],
    en: ["How many countries took part in Expo '93 in Daejeon?", ["108", "58", "88", "158"], "108 countries took part, and more than 14 million people came."],
    ja: ["1993年の大田エキスポに参加した国はいくつ？", ["108か国", "58か国", "88か国", "158か国"], "108か国が参加し、1,400万人以上が訪れました。"],
    zh: ["有多少个国家参加了1993年大田世博会？", ["108个", "58个", "88个", "158个"], "共有108个国家参加，参观者超过1400万人次。"],
  }],
  ["expo", 3, ENCY("E0014725"), {
    ko: ["대전엑스포가 막을 올린 날은?", ["1993년 8월 7일", "1993년 5월 5일", "1993년 10월 3일", "1993년 11월 7일"], "8월 7일에 열어 11월 7일에 닫았어요."],
    en: ["On what date did the Daejeon Expo open?", ["August 7, 1993", "May 5, 1993", "October 3, 1993", "November 7, 1993"], "It opened on August 7 and closed on November 7."],
    ja: ["大田エキスポが開幕した日は？", ["1993年8月7日", "1993年5月5日", "1993年10月3日", "1993年11月7日"], "8月7日に開幕し、11月7日に閉幕しました。"],
    zh: ["大田世博会是哪天开幕的？", ["1993年8月7日", "1993年5月5日", "1993年10月3日", "1993年11月7日"], "8月7日开幕，11月7日闭幕。"],
  }],
  ["science", 3, ["뉴시스", "https://mobile.newsis.com/view/NISX20230223_0002203502"], {
    ko: ["2021년 KSTAR가 1억 도의 플라스마를 유지한 시간은?", ["30초", "3초", "10초", "100초"], "당시 세계에서 가장 긴 기록이었어요."],
    en: ["In 2021, how long did KSTAR hold plasma at 100 million degrees?", ["30 seconds", "3 seconds", "10 seconds", "100 seconds"], "It was the longest in the world at the time."],
    ja: ["2021年、KSTARが1億度のプラズマを保った時間は？", ["30秒", "3秒", "10秒", "100秒"], "当時の世界最長記録でした。"],
    zh: ["2021年KSTAR将1亿度等离子体维持了多久？", ["30秒", "3秒", "10秒", "100秒"], "这是当时的世界最长纪录。"],
  }],
  ["science", 3, ENCY("E0006246"), {
    ko: ["국립중앙과학관이 대전으로 옮겨 온 해는?", ["1990년", "1970년", "1980년", "2000년"], "1990년에 옮겨 왔고, 지름 23m 돔에서 별을 볼 수 있어요."],
    en: ["In which year did the National Science Museum move to Daejeon?", ["1990", "1970", "1980", "2000"], "It moved in 1990. Its 23 m dome shows the night sky."],
    ja: ["国立中央科学館が大田に移ってきた年は？", ["1990年", "1970年", "1980年", "2000年"], "1990年に移り、直径23mのドームで星空が見られます。"],
    zh: ["国立中央科学馆是哪一年迁到大田的？", ["1990年", "1970年", "1980年", "2000年"], "1990年迁来，在直径23米的穹顶里可以看星空。"],
  }],
  ["origin", 3, SIKJANG, {
    ko: ["식장산에 군량미를 숨겨 두었다고 전하는 장군은 어느 나라 사람일까요?", ["백제", "고구려", "가야", "발해"], "그래서 ‘밥을 저장한 산’이라는 이름이 붙었다고 해요."],
    en: ["The general said to have hidden army rice on Mt. Sikjang was from which kingdom?", ["Baekje", "Goguryeo", "Gaya", "Balhae"], "That is why the name is said to mean a mountain that stored food."],
    ja: ["食蔵山に兵糧米を隠したと伝わる将軍は、どの国の人？", ["百済", "高句麗", "伽耶", "渤海"], "それで「食べ物を蓄えた山」という名がついたといわれます。"],
    zh: ["相传在食藏山藏军粮的将军是哪国人？", ["百济", "高句丽", "伽倻", "渤海"], "据说因此得名“储藏粮食的山”。"],
  }],
  ["origin", 3, ENCY("E0014708"), {
    ko: ["대전천 목척교의 ‘목척’은 무엇을 뜻할까요?", ["나무 자", "나무 배", "나무 다리", "나무 우물"], "징검다리에 받쳐 둔 지게가 나무 자처럼 보였다고 전해요."],
    en: ["What does Mokcheok in Mokcheokgyo Bridge mean?", ["A wooden ruler", "A wooden boat", "A wooden bridge", "A wooden well"], "A carrying frame propped on the stepping stones is said to have looked like a wooden ruler."],
    ja: ["大田川の木尺橋の「木尺」とは何のこと？", ["木のものさし", "木の船", "木の橋", "木の井戸"], "飛び石に立てかけた背負子が、木のものさしに見えたと伝わります。"],
    zh: ["大田川木尺桥的“木尺”是什么意思？", ["木头尺子", "木船", "木桥", "木井"], "相传支在踏石上的背架看起来像一把木尺。"],
  }],
  ["tradition", 3, ENCY("E0040532"), {
    ko: ["웃다리농악에서 특히 발달한 가락은?", ["칠채가락", "자진모리", "휘모리", "중중모리"], "칠채가락과 무동놀이가 웃다리농악의 자랑이에요."],
    en: ["Which rhythm is Utdari nongak especially known for?", ["Chilchae", "Jajinmori", "Hwimori", "Jungjungmori"], "Its pride is the chilchae rhythm and the dancers on shoulders."],
    ja: ["ウッタリ農楽で特に発達したリズムは？", ["チルチェ", "チャジンモリ", "フィモリ", "チュンジュンモリ"], "チルチェのリズムと、肩に乗って舞うムドンノリが自慢です。"],
    zh: ["Utdari农乐中特别发达的节奏是？", ["七采", "快节奏“자진모리”", "急节奏“휘모리”", "中快节奏“중중모리”"], "“七采”节奏和站肩舞童是它的特色。"],
  }],
  ["tradition", 3, ENCY("E0065464"), {
    ko: ["보물 ‘동춘당’의 이름은 어디에서 왔을까요?", ["지은 사람의 호", "마을 이름", "뒷산 이름", "임금의 시"], "송준길이 자신의 호를 집 이름으로 붙였어요."],
    en: ["Where does the name of the treasure Dongchundang come from?", ["Its builder's pen name", "The village name", "The hill behind it", "A king's poem"], "Song Jun-gil named the house after his own pen name."],
    ja: ["宝物「同春堂」の名前はどこから来た？", ["建てた人の号", "村の名前", "裏山の名前", "王の詩"], "宋浚吉が自分の号を家の名前にしました。"],
    zh: ["宝物“同春堂”的名字从何而来？", ["建造者的号", "村名", "后山的名字", "国王的诗"], "宋浚吉用自己的号给房子命名。"],
  }],
  ["sights", 3, ["서울신문", "https://m.go.seoul.co.kr/news/2015/04/06/20150406014005"], {
    ko: ["대전 뿌리공원이 문을 연 해는?", ["1997년", "1987년", "2007년", "2017년"], "1997년에 문을 열었고, 성씨마다 세운 조형물을 볼 수 있어요."],
    en: ["In which year did Daejeon's Ppuri Park open?", ["1997", "1987", "2007", "2017"], "It opened in 1997 and shows sculptures for each family name."],
    ja: ["大田のプリ公園が開園した年は？", ["1997年", "1987年", "2007年", "2017年"], "1997年に開園し、姓ごとに建てた造形物が見られます。"],
    zh: ["大田根源公园是哪一年开放的？", ["1997年", "1987年", "2007年", "2017年"], "1997年开放，可以看到各姓氏建造的雕塑。"],
  }],
  ["sights", 3, ["머니S", "https://www.sidae.com/article/2019121008008056301"], {
    ko: ["계족산 황톳길의 길이는?", ["14.5km", "4.5km", "24.5km", "34.5km"], "계족산 허리를 한 바퀴 도는 숲길이에요."],
    en: ["How long is the red clay trail on Gyejoksan?", ["14.5 km", "4.5 km", "24.5 km", "34.5 km"], "It is a forest path that circles the mountain's waist."],
    ja: ["鶏足山の黄土道の長さは？", ["14.5km", "4.5km", "24.5km", "34.5km"], "山の中腹をぐるりと回る森の道です。"],
    zh: ["鸡足山黄土路全长多少？", ["14.5公里", "4.5公里", "24.5公里", "34.5公里"], "这是一条环绕山腰的林间小路。"],
  }],
  ["legend", 3, ENCY("E0072918"), {
    ko: ["부용과 사득의 이야기가 이름에 남아 있는 샘은?", ["부사샘", "용두샘", "선녀샘", "칠석샘"], "부사동의 부사샘이에요. 칠석이면 두 마을이 함께 샘을 치워요."],
    en: ["Which spring keeps the story of Buyong and Sadeuk in its name?", ["Busa Spring", "Yongdu Spring", "Fairy Spring", "Chilseok Spring"], "It is Busa Spring in Busa-dong. Two villages clean it together on Chilseok."],
    ja: ["プヨンとサドゥクの物語が名前に残る泉は？", ["芙沙の泉", "竜頭の泉", "仙女の泉", "七夕の泉"], "芙沙洞の泉です。七夕に二つの村が一緒に掃除します。"],
    zh: ["名字里留有芙蓉与沙得故事的泉是？", ["芙沙泉", "龙头泉", "仙女泉", "七夕泉"], "就是芙沙洞的芙沙泉。每到七夕，两个村子一起清理泉水。"],
  }],
  ["legend", 3, SIKJANG, {
    ko: ["전우치가 식장산에 묻었다는 보물은 몇 년을 먹고도 남을 만큼이었을까요?", ["3년", "1년", "10년", "100년"], "조선 중종 때의 도술가 전우치가 묻었다고 전해요."],
    en: ["The treasure Jeon Woo-chi hid on Mt. Sikjang could feed people for how many years?", ["3 years", "1 year", "10 years", "100 years"], "The tale says it was enough to live on for 3 years and more."],
    ja: ["田禹治が食蔵山に埋めた宝は、何年食べても余るほどだった？", ["3年", "1年", "10年", "100年"], "3年食べても余るほどの宝だったと伝わります。"],
    zh: ["相传田禹治埋在食藏山的宝物够吃多少年？", ["3年", "1年", "10年", "100年"], "传说那些宝物吃三年都还有剩。"],
  }],
];
