"""한 번 들르면 끝나는 방문 퀘스트와 다르게 즐기는 퀘스트. 현장 퀴즈, 시간 맞춰 가기, 도장 걷기 세 가지다.

사실과 이용 시간 확인 (2026-12-24)
- 퀴즈의 사실: 한국관광공사 TourAPI 장소 소개
  (동춘당 231937, 남간정사 1955668, 대전근현대사전시관 1964617, 헤레디움 3085034, 테미오래 2663239, 둔산선사유적지 250279,
  대전전통나래관 2605913, 유성온천공원 2760707, 숭현서원 1058971, 천연기념물센터 1906578, 도산서원 1955818)
- 유성온천 한방족욕장(무료, 연중무휴 08~22시, 체질별로 온도를 맞춘 족욕장): 유성구청 https://www.yuseong.go.kr/tour/sub01_03.do,
  대전관광 누리집 https://daejeontour.co.kr/subway_djt/11
- 대전시민천문대의 개관: https://ktriptips.com/kor/tourspot/128344
- 스카이로드 운영 시간(4~9월 19~23시, 10~3월 18~22시): 대전광역시 누리집 menuSeq=5825. 두 계절에 모두 켜지는 시간만 쓴다.
- 늘 여는 곳: 대동하늘공원 https://ktriptips.com/kor/tourspot/2612261, 유림공원 https://ktriptips.com/kor/tourspot/2674960
좌표는 앱에 실린 책자 자료(data/award_spots.csv)와 관광공사 자료의 같은 장소 좌표다.
유성온천공원 안의 두 곳은 자료마다 좌표가 200m쯤 달라, 공원 어디에 있어도 되게 반경을 넓혔다.
"""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any
from zlib import crc32

from questbook_api.domain.local_quest_places import LOCAL_QUEST_SOURCE
from questbook_api.domain.models import VERIFICATION_RADIUS_METERS, TourPlaceCandidate


# 변수 의미: (국문, 영문, 일문, 중문 간체) 문구다.
Text = tuple[str, str, str, str]
# 변수 의미: 화면 언어별로 Text에서 꺼낼 자리다. 모르는 언어는 국문이다.
TEXT_COLUMNS = {"eng": 1, "jpn": 2, "chs": 3}
# 변수 의미: 요청 주소의 kind 값과 저장하는 인증 방식이다.
QUEST_KINDS = {"quiz": "quiz", "time": "time_window", "walk": "stamp_walk"}
# 변수 의미: 시간 퀘스트의 시각 기준이다.
KOREA_TIMEZONE = timezone(timedelta(hours=9))
# 변수 의미: 지금 갈 곳을 찾을 때, 몇 시간 안에 시작하는 시간 퀘스트까지 보여 줄지다.
SOON_HOURS = 3
# 변수 의미: 통신이 끊겨 늦게 온 인증을 받아 주는 기간과, 기기 시계가 앞서가도 봐 주는 시간이다.
LATE_ANSWER_LIMIT = timedelta(hours=24)
CLOCK_SKEW_LIMIT = timedelta(minutes=10)


# 변수 의미: 도장 하나를 받는 거리(m)다. 들를 곳끼리 가까워서, 한자리에서 여러 개를 받지 않게 도착 인증보다 좁게 둔다.
STOP_RADIUS_METERS = 100


@dataclass(frozen=True)
class Quiz:
    """현장 퀴즈 하나. choices의 첫 번째가 정답이고, 보낼 때 자리를 섞는다."""

    question: Text
    choices: tuple[Text, Text, Text, Text]
    explanation: Text


@dataclass(frozen=True)
class Stop:
    """도장 걷기에서 들르는 곳. 다리처럼 긴 곳은 인증 반경을 넓힌다."""

    stop_id: str
    name: Text
    latitude: float
    longitude: float
    radius_meters: int = STOP_RADIUS_METERS


@dataclass(frozen=True)
class SpecialQuest:
    """장소 하나에 딸린 특별한 퀘스트. kind는 quiz, time, walk 가운데 하나다."""

    kind: str
    # 변수 의미: 실제 장소의 국문 이름이다. 길찾기와 기사님께 보여 줄 카드, 이용 시간에 쓴다. 걷기 퀘스트는 출발하는 곳이다.
    spot: str
    place: TourPlaceCandidate
    minutes: int
    # 변수 의미: 위치를 인증하는 반경(m)이다. 공원처럼 넓은 곳은 어느 쪽에서 봐도 되게 넓힌다.
    radius_meters: int = VERIFICATION_RADIUS_METERS
    quiz: Quiz | None = None
    # 변수 의미: 시간 퀘스트를 할 수 있는 시각(HH:MM, 한국 시각)이다.
    start_time: str = ""
    end_time: str = ""
    stops: tuple[Stop, ...] = ()

    def is_open_at(self, moment: datetime) -> bool:
        """
        입력: 시간대가 있는 시각.
        출력: 시간 퀘스트를 할 수 있는 때인지 여부. 시간이 정해지지 않은 퀘스트는 늘 True.
        역할: 완료 인증을 한 시각이 정해진 시간 안인지 확인한다.
        호출 예시: quest.is_open_at(utc_now())
        """
        if not self.start_time:
            return True
        return self.start_time <= moment.astimezone(KOREA_TIMEZONE).strftime("%H:%M") <= self.end_time

    def is_open_soon(self, moment: datetime) -> bool:
        """
        입력: 시간대가 있는 시각.
        출력: 지금 할 수 있거나 곧 시작하는지 여부.
        역할: 한낮에 밤 산책을 권하지 않게 한다.
        호출 예시: quest.is_open_soon(utc_now())
        """
        return any(self.is_open_at(moment + timedelta(hours=hours)) for hours in range(SOON_HOURS + 1))


def text_in(text: Text, language: str) -> str:
    """
    입력: 네 언어 문구와 앱 언어 코드.
    출력: 그 언어의 문구. 모르는 언어면 국문.
    역할: 퀴즈와 도장 이름을 기계번역 없이 보여 준다.
    호출 예시: text_in(stop.name, "eng")
    """
    return text[TEXT_COLUMNS.get(language, 0)]


def _place(
    content_id: str, title: str, latitude: float, longitude: float, category: str, address: str, summary: str,
) -> TourPlaceCandidate:
    """
    입력: 식별자, 이름, 위도, 경도, 카테고리 코드, 주소, 짧은 소개.
    출력: 직접 정리한 장소.
    역할: 같은 곳의 관광공사 퀘스트와 섞이지 않게 고유한 식별자와 이름을 쓴다.
    호출 예시: _place("quiz-dongchundang", "동춘당 현장 퀴즈", 36.36, 127.44, "downtown", "대전광역시 ...", "...")
    """
    category_name = {"nature": "자연 관찰", "science": "과학 문화", "downtown": "원도심 걷기", "nightview": "야경 기록"}[category]
    return TourPlaceCandidate(
        content_id, title, latitude, longitude, category, category_name, summary, None, LOCAL_QUEST_SOURCE, address=address,
    )


# 변수 의미: 퀴즈는 둘러보고 푸는 짧은 퀘스트라 예상 시간이 같다.
QUIZ_MINUTES = 20

QUIZ_QUESTS: tuple[SpecialQuest, ...] = (
    SpecialQuest("quiz", "동춘당", _place(
        "quiz-dongchundang", "동춘당 현장 퀴즈", 36.365439, 127.441599, "downtown", "대전광역시 대덕구 동춘당로 80",
        "옛 선비의 집 동춘당 앞에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("동춘당에 걸린 현판의 글씨는 누가 썼을까요?", "Who wrote the characters on the name board of Dongchundang?",
         "同春堂に掛かる扁額の字を書いたのは誰でしょう？", "同春堂匾额上的字是谁写的？"),
        (("송시열", "Song Si-yeol", "宋時烈", "宋时烈"), ("이황", "Yi Hwang", "李滉", "李滉"),
         ("김정희", "Kim Jeong-hui", "金正喜", "金正喜"), ("정약용", "Jeong Yak-yong", "丁若鏞", "丁若镛")),
        ("1678년에 우암 송시열이 썼어요. 동춘당은 만물과 더불어 봄을 함께 한다는 뜻이에요.",
         "Song Si-yeol wrote it in 1678. Dongchundang means sharing spring with all living things.",
         "1678年に宋時烈が書きました。同春堂は、万物とともに春を分かち合うという意味です。",
         "由宋时烈于1678年题写。同春堂的意思是与万物共享春天。"),
    )),
    SpecialQuest("quiz", "남간정사", _place(
        "quiz-namgan", "남간정사 현장 퀴즈", 36.347703, 127.458201, "downtown", "대전광역시 동구 충정로 53",
        "우암사적공원 안의 남간정사를 둘러보고 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("남간정사의 대청 밑으로 지나가는 것은 무엇일까요?", "What passes beneath the main wooden floor of Namganjeongsa?",
         "南澗精舎の板の間の下を通っているものは何でしょう？", "从南涧精舍的木地板大厅下面经过的是什么？"),
        (("계곡의 샘물", "Spring water from the valley", "谷の湧き水", "山谷的泉水"), ("기찻길", "A railway", "線路", "铁路"),
         ("등산로", "A hiking trail", "登山道", "登山路"), ("지하철", "A subway line", "地下鉄", "地铁")),
        ("계곡에서 내려온 샘물이 대청 밑을 지나 앞의 연못으로 흘러가요.",
         "Spring water from the valley runs under the floor and into the pond in front.",
         "谷から流れてきた湧き水が、板の間の下を通って前の池に注ぎます。",
         "山谷流下的泉水从木地板大厅下穿过，流入前面的池塘。"),
    )),
    SpecialQuest("quiz", "대전근현대사전시관", _place(
        "quiz-old-provincial-hall", "옛 충남도청사 현장 퀴즈", 36.326717, 127.420963, "downtown", "대전광역시 중구 중앙로 101",
        "대전근현대사전시관이 된 옛 충남도청사 앞에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("이 건물은 처음 언제 지었을까요?", "When was this building first built?", "この建物が最初に建てられたのはいつでしょう？", "这座建筑最初建于哪一年？"),
        (("1932년", "1932", "1932年", "1932年"), ("1972년", "1972", "1972年", "1972年"),
         ("1993년", "1993", "1993年", "1993年"), ("2012년", "2012", "2012年", "2012年")),
        ("1932년에 충남도청으로 지었고, 지금은 대전의 근현대사를 보여 주는 전시관이에요.",
         "It was built in 1932 as the South Chungcheong provincial office. Today it is an exhibition hall on Daejeon's modern history.",
         "1932年に忠清南道庁として建てられ、今は大田の近現代史を紹介する展示館です。",
         "建于1932年，原为忠清南道厅，如今是介绍大田近现代史的展览馆。"),
    )),
    SpecialQuest("quiz", "헤레디움", _place(
        "quiz-heredium", "헤레디움 현장 퀴즈", 36.325577, 127.435455, "downtown", "대전광역시 동구 대전로 735",
        "1922년에 지은 건물을 되살린 문화 공간 헤레디움 앞에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("헤레디움은 라틴어로 무슨 뜻일까요?", "What does Heredium mean in Latin?", "ヘレディウムはラテン語でどんな意味でしょう？", "Heredium在拉丁语中是什么意思？"),
        (("유산으로 물려받은 토지", "Land received as an inheritance", "遺産として受け継いだ土地", "作为遗产继承的土地"),
         ("빛나는 별", "A shining star", "輝く星", "闪亮的星星"), ("노래하는 숲", "A singing forest", "歌う森", "歌唱的森林"),
         ("오래된 다리", "An old bridge", "古い橋", "古老的桥")),
        ("1922년에 동양척식회사 대전지점으로 지은 건물을 되살린 문화 공간이에요.",
         "The building went up in 1922 as the Daejeon branch of the Oriental Development Company and is now a cultural space.",
         "1922年に東洋拓殖会社の大田支店として建てられた建物を生かした文化空間です。",
         "这座建筑建于1922年，原为东洋拓殖会社大田分店，如今是文化空间。"),
    )),
    SpecialQuest("quiz", "테미오래", _place(
        "quiz-temiorae", "테미오래 현장 퀴즈", 36.321106, 127.422424, "downtown", "대전광역시 중구 보문로205번길 27",
        "옛 충남도 관사촌 테미오래의 골목에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("테미오래의 '오래'는 무슨 뜻일까요?", "What does \"orae\" in Temi-orae mean?", "テミオレの「オレ」はどんな意味でしょう？", "Temi-orae中的“orae”是什么意思？"),
        (("골목에 대문을 마주한 집들이 있는 마을", "A cluster of houses facing each other along an alley", "路地に門を向かい合わせた家々のある集落", "巷子里大门相对的几户人家组成的村落"),
         ("아주 긴 시간", "A very long time", "とても長い時間", "很长的时间"), ("높은 언덕", "A high hill", "高い丘", "高高的山丘"),
         ("깊은 우물", "A deep well", "深い井戸", "深深的水井")),
        ("'오래'는 골목에 대문을 마주한 집이 몇 채 있는 마을을 뜻하는 우리말이에요.",
         "Orae is a native Korean word for a few houses that face each other along an alley.",
         "「オレ」は、路地に門を向かい合わせた家が何軒かある集落を指す韓国の固有語です。",
         "“orae”是韩语固有词，指巷子里几户大门相对的人家组成的村落。"),
    )),
    SpecialQuest("quiz", "둔산선사유적지", _place(
        "quiz-dunsan-prehistoric", "둔산선사유적지 현장 퀴즈", 36.360953, 127.378937, "downtown", "대전광역시 서구 대덕대로317번길 9",
        "도심 속 둔산선사유적지에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("이곳에서는 세 시대의 유적이 함께 나왔어요. 구석기, 신석기, 그리고 어느 시대일까요?",
         "Remains from three periods were found here together: Paleolithic, Neolithic, and which other?",
         "ここでは三つの時代の遺跡が一緒に見つかりました。旧石器、新石器、もう一つはどの時代でしょう？",
         "这里同时出土了三个时代的遗迹：旧石器时代、新石器时代，还有哪个时代？"),
        (("청동기 시대", "Bronze Age", "青銅器時代", "青铜器时代"), ("고려 시대", "Goryeo dynasty", "高麗時代", "高丽时代"),
         ("조선 시대", "Joseon dynasty", "朝鮮時代", "朝鲜时代"), ("대한제국", "Korean Empire", "大韓帝国", "大韩帝国")),
        ("1991년에 구석기, 신석기, 청동기 유적이 국내에서 처음으로 한곳에서 함께 발굴됐어요.",
         "In 1991, Paleolithic, Neolithic and Bronze Age remains were dug up at one site for the first time in Korea.",
         "1991年に、旧石器、新石器、青銅器時代の遺跡が韓国で初めて一か所から一緒に発掘されました。",
         "1991年，旧石器、新石器和青铜器时代的遗迹在韩国首次于同一地点一起被发掘。"),
    )),
    SpecialQuest("quiz", "대전전통나래관", _place(
        "quiz-narae-hall", "대전전통나래관 현장 퀴즈", 36.334973, 127.437394, "downtown", "대전광역시 동구 철갑2길 2",
        "대전의 무형유산을 알리는 대전전통나래관 앞에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("대전에 전해 오는 '앉은굿'은 어떻게 하는 굿일까요?", "How is Anjeun-gut, a ritual handed down in Daejeon, performed?",
         "大田に伝わる「アンジュングッ」は、どのように行う儀式でしょう？", "大田流传的“坐式巫祭（Anjeun-gut）”是怎样进行的？"),
        (("앉아서 경을 읽어요", "By sitting and chanting scripture", "座って経を読みます", "坐着诵经"),
         ("줄 위에서 춤을 춰요", "By dancing on a tightrope", "綱の上で踊ります", "在绳索上跳舞"),
         ("말을 타고 달려요", "By riding a horse", "馬に乗って走ります", "骑马奔跑"),
         ("배 위에서 노래해요", "By singing on a boat", "船の上で歌います", "在船上唱歌")),
        ("무당이 앉아서 경을 읽는 굿이에요. 이곳에서 대전의 무형유산을 더 만날 수 있어요.",
         "The shaman sits and chants scripture. You can learn more about Daejeon's intangible heritage here.",
         "巫堂が座って経を読む儀式です。ここでは大田の無形遺産にもっと触れられます。",
         "这是巫师坐着诵经的仪式。在这里可以了解更多大田的无形遗产。"),
    )),
    SpecialQuest("quiz", "유성온천 족욕체험장", _place(
        "quiz-yuseong-spa", "유성온천 족욕체험장 현장 퀴즈", 36.354834, 127.347805, "downtown", "대전광역시 유성구 온천로 89",
        "발을 담그고 쉴 수 있는 유성온천 족욕체험장에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, radius_meters=300, quiz=Quiz(
        ("새 도읍 후보지를 보러 계룡산에 왔다가 유성온천에서 목욕했다고 전하는 임금은 누구일까요?",
         "Which king is said to have bathed at Yuseong hot springs while visiting Gyeryongsan to look for a new capital?",
         "新しい都の候補地を見に鶏龍山を訪れ、儒城温泉に入ったと伝わる王は誰でしょう？",
         "相传哪位国王为考察新都候选地来到鸡龙山，并在儒城温泉沐浴？"),
        (("태조 이성계", "King Taejo", "太祖 李成桂", "太祖李成桂"), ("정조", "King Jeongjo", "正祖", "正祖"),
         ("고종", "King Gojong", "高宗", "高宗"), ("광개토대왕", "King Gwanggaeto", "広開土大王", "广开土大王")),
        ("조선을 세운 태조 이성계예요. 도읍을 정하던 때의 이야기로 전해 와요.",
         "It was King Taejo, the founder of Joseon. The story goes back to the days when he was choosing his capital.",
         "朝鮮を建てた太祖 李成桂です。都を決めるころの話として伝わっています。",
         "是建立朝鲜王朝的太祖李成桂。这是他选定都城时期流传下来的故事。"),
    )),
    SpecialQuest("quiz", "유성온천 한방족욕장", _place(
        "quiz-yuseong-herbal-spa", "유성온천 한방족욕장 현장 퀴즈", 36.355151, 127.344633, "downtown", "대전광역시 유성구 봉명동 574",
        "유성온천공원 안에서 무료로 발을 담그는 한방족욕장에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, radius_meters=300, quiz=Quiz(
        ("한방족욕장은 무엇에 따라 족욕탕의 온도를 다르게 맞출까요?",
         "What does the herbal foot bath use to set a different temperature for each tub?",
         "韓方足湯では、何に合わせて足湯の温度を変えているでしょう？",
         "韩方足浴场根据什么来设定不同的水温？"),
        (("사람의 체질", "Body constitution type", "人の体質", "人的体质"), ("태어난 띠", "Zodiac animal", "生まれた干支", "生肖"),
         ("혈액형", "Blood type", "血液型", "血型"), ("신발 크기", "Shoe size", "靴のサイズ", "鞋码")),
        ("사람을 네 가지 체질로 나누는 사상체질에 맞췄어요. 열이 많은 태양인을 위한 탕이 보통 가장 덜 뜨거워요.",
         "It follows Sasang, a Korean medicine theory of four body types. The tub for the warmest type, Taeyang, is usually the coolest.",
         "人を四つの体質に分ける「四象体質」に合わせています。熱の多い太陽人のための湯が、ふつう一番ぬるめです。",
         "依据的是将人分为四种体质的“四象体质”。为体热较多的太阳人准备的池子，水温通常最低。"),
    )),
    SpecialQuest("quiz", "숭현서원", _place(
        "quiz-sunghyeon", "숭현서원 현장 퀴즈", 36.379612, 127.404361, "downtown", "대전광역시 유성구 엑스포로251번길 36",
        "다시 세운 옛 학교 숭현서원에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("숭현서원이 1871년에 문을 닫은 까닭은 무엇일까요?", "Why did Sunghyeon Seowon close in 1871?",
         "崇賢書院が1871年に閉じられた理由は何でしょう？", "崇贤书院为什么在1871年关闭？"),
        (("서원을 없애라는 명령 때문에", "An order to shut down Confucian academies", "書院を廃止する命令のため", "因为撤除书院的命令"),
         ("큰 홍수 때문에", "A great flood", "大きな洪水のため", "因为大洪水"),
         ("철도 공사 때문에", "Railway construction", "鉄道工事のため", "因为修建铁路"),
         ("온천이 나와서", "A hot spring was found", "温泉が出たため", "因为发现了温泉")),
        ("흥선대원군이 내린 서원철폐령으로 헐렸고, 1994년부터 다시 세웠어요.",
         "It was closed by the regent Heungseon Daewongun's order against Confucian academies. Rebuilding began in 1994.",
         "興宣大院君の書院撤廃令で閉じられ、1994年から復元されました。",
         "因兴宣大院君的书院撤废令而关闭，自1994年起重建。"),
    )),
    SpecialQuest("quiz", "천연기념물센터", _place(
        "quiz-natural-heritage", "천연기념물센터 현장 퀴즈", 36.367833, 127.392506, "science", "대전광역시 서구 유등로 927",
        "우리나라의 자연유산을 모은 천연기념물센터 앞에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("천연기념물센터에서 볼 수 있는 것은 무엇일까요?", "What can you see at the Natural Heritage Center?",
         "天然記念物センターで見られるものは何でしょう？", "在天然纪念物中心可以看到什么？"),
        (("공룡알 화석", "Dinosaur egg fossils", "恐竜の卵の化石", "恐龙蛋化石"), ("달에서 가져온 돌", "Rocks from the Moon", "月から持ち帰った石", "从月球带回的石头"),
         ("로마의 금화", "Roman gold coins", "ローマの金貨", "罗马金币"), ("잠수함", "A submarine", "潜水艦", "潜水艇")),
        ("공룡의 알과 발자국 화석, 천연기념물 동물의 박제를 전시하고 있어요.",
         "It shows fossils of dinosaur eggs and footprints, and mounted specimens of protected animals.",
         "恐竜の卵と足跡の化石、天然記念物の動物の剥製を展示しています。",
         "这里展出恐龙蛋和足迹化石，以及天然纪念物动物的标本。"),
    )),
    SpecialQuest("quiz", "대전시민천문대", _place(
        "quiz-observatory", "대전시민천문대 현장 퀴즈", 36.381606, 127.353708, "science", "대전광역시 유성구 과학로 213-48",
        "언덕 위의 대전시민천문대 앞에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("대전시민천문대는 언제 문을 열었을까요?", "When did the Daejeon Observatory open?", "大田市民天文台が開館したのはいつでしょう？", "大田市民天文台是什么时候开馆的？"),
        (("2001년", "2001", "2001年", "2001年"), ("1932년", "1932", "1932年", "1932年"),
         ("1961년", "1961", "1961年", "1961年"), ("2020년", "2020", "2020年", "2020年")),
        ("2001년 5월에 문을 연, 지방자치단체가 세운 첫 번째 천문과학관이에요.",
         "It opened in May 2001 as the first astronomy museum run by a local government in Korea.",
         "2001年5月に開館した、韓国の自治体が建てた最初の天文科学館です。",
         "2001年5月开馆，是韩国地方政府设立的第一座天文科学馆。"),
    )),
    SpecialQuest("quiz", "대전 도산서원", _place(
        "quiz-dosan", "도산서원 현장 퀴즈", 36.344064, 127.396191, "downtown", "대전광역시 서구 남선로 8",
        "1693년에 세운 대전의 도산서원에서 푸는 한 문제 퀴즈예요.",
    ), QUIZ_MINUTES, quiz=Quiz(
        ("도산서원이 기리는 권득기와 권시는 어떤 사이일까요?", "How were Gwon Deuk-gi and Gwon Si, honored at Dosan Seowon, related?",
         "道山書院が祀る権得己と権諰は、どんな間柄でしょう？", "道山书院供奉的权得己与权諰是什么关系？"),
        (("아버지와 아들", "Father and son", "父と息子", "父子"), ("임금과 신하", "King and subject", "王と臣下", "君臣"),
         ("남편과 아내", "Husband and wife", "夫と妻", "夫妻"), ("쌍둥이 형제", "Twin brothers", "双子の兄弟", "双胞胎兄弟")),
        ("아버지 권득기와 아들 권시를 기리려고 1693년에 세웠어요.",
         "It was founded in 1693 to honor the father, Gwon Deuk-gi, and his son, Gwon Si.",
         "父の権得己と息子の権諰をしのんで1693年に建てられました。",
         "为纪念父亲权得己和儿子权諰，于1693年修建。"),
    )),
)

TIME_QUESTS: tuple[SpecialQuest, ...] = (
    SpecialQuest("time", "유림공원", _place(
        "time-yurim-morning", "유림공원 아침 산책", 36.360684, 127.357688, "nature", "대전광역시 유성구 어은로 27",
        "하루 내내 열려 있는 유림공원을 이른 아침에 걷는 퀘스트예요.",
    ), 40, start_time="06:30", end_time="10:00"),
    SpecialQuest("time", "갑천생태호수공원", _place(
        "time-gapcheon-lake-morning", "갑천생태호수공원 아침 산책", 36.327816, 127.348704, "nature", "대전광역시 서구 도안동 382-2",
        "호수를 따라 산책로가 이어지는 갑천생태호수공원을 이른 아침에 걷는 퀘스트예요.",
    ), 60, radius_meters=300, start_time="06:30", end_time="10:00"),
    SpecialQuest("time", "대동하늘공원", _place(
        "time-daedong-evening", "대동하늘공원 저녁 전망", 36.331719, 127.451570, "nightview", "대전광역시 동구 동대전로110번길 182",
        "언덕 위 대동하늘공원에서 해가 지는 도심을 내려다보는 퀘스트예요.",
    ), 40, start_time="17:00", end_time="22:00"),
    SpecialQuest("time", "대전 스카이로드", _place(
        "time-skyroad-evening", "스카이로드 저녁 나들이", 36.328400, 127.427700, "nightview", "대전광역시 중구 중앙로164번길",
        "거리 천장의 큰 화면이 켜지는 저녁에 스카이로드를 걷는 퀘스트예요. 사정에 따라 화면이 꺼져 있을 수 있어요.",
    ), 30, start_time="19:00", end_time="22:00"),
    SpecialQuest("time", "한빛탑", _place(
        "time-hanbit-night", "한빛탑 밤 산책", 36.376626, 127.387199, "nightview", "대전광역시 유성구 대덕대로 480",
        "대전엑스포의 상징 한빛탑을 밤에 찾아가는 퀘스트예요. 탑에 영상을 비추는 미디어파사드는 운영 기간에만 볼 수 있어요.",
    ), 40, start_time="18:30", end_time="22:00"),
)

WALK_QUESTS: tuple[SpecialQuest, ...] = (
    SpecialQuest("walk", "대전근현대사전시관", _place(
        "walk-old-downtown", "원도심 근대 걷기", 36.326717, 127.420963, "downtown", "대전광역시 중구 중앙로 101",
        "옛 충남도청사에서 목척교까지, 대전의 어제와 오늘을 잇는 네 곳을 걸으며 도장을 모아요.",
    ), 70, stops=(
        Stop("hall", ("옛 충남도청사", "Former Provincial Hall", "旧忠清南道庁舎", "旧忠清南道厅舍"), 36.326717, 127.420963),
        Stop("cathedral", ("대흥동성당", "Daeheung-dong Cathedral", "大興洞聖堂", "大兴洞圣堂"), 36.327025, 127.426338),
        Stop("skyroad", ("스카이로드", "Sky Road", "スカイロード", "Sky Road天幕街"), 36.328400, 127.427700),
        Stop("mokcheok", ("목척교", "Mokcheokgyo Bridge", "木尺橋", "木尺桥"), 36.330392, 127.429775),
    )),
    SpecialQuest("walk", "대전예술의전당", _place(
        "walk-dunsan-arts", "둔산 예술 걷기", 36.366614, 127.383759, "downtown", "대전광역시 서구 둔산대로 135",
        "공연장과 미술관이 나란히 선 둔산대로의 네 곳을 걸으며 도장을 모아요.",
    ), 50, stops=(
        Stop("arts-center", ("대전예술의전당", "Daejeon Arts Center", "大田芸術の殿堂", "大田艺术殿堂"), 36.366614, 127.383759),
        Stop("museum", ("대전시립미술관", "Daejeon Museum of Art", "大田市立美術館", "大田市立美术馆"), 36.367048, 127.385726),
        Stop("leeungno", ("이응노미술관", "Lee Ungno Museum", "李應魯美術館", "李应鲁美术馆"), 36.366863, 127.387028),
        Stop("gugak", ("대전시립연정국악원", "Daejeon Yeonjeong Korean Music Center", "大田市立然亭国楽院", "大田市立然亭国乐院"), 36.366267, 127.389285),
    )),
    SpecialQuest("walk", "한밭수목원", _place(
        "walk-gapcheon-bridge", "갑천 건너 걷기", 36.368824, 127.387982, "nature", "대전광역시 서구 둔산대로 169",
        "한밭수목원에서 엑스포다리로 갑천을 건너 한빛탑까지 걸으며 도장을 모아요.",
    ), 60, stops=(
        Stop("arboretum", ("한밭수목원", "Hanbat Arboretum", "ハンバッ樹木園", "韩巴树木园"), 36.368824, 127.387982),
        Stop("expo-bridge", ("엑스포다리", "Expo Bridge", "エキスポ橋", "世博桥"), 36.374000, 127.386800, 150),
        Stop("hanbit", ("한빛탑", "Hanbit Tower", "ハンビッ塔", "韩光塔"), 36.376626, 127.387199),
    )),
    SpecialQuest("walk", "대전역", _place(
        "walk-soje-railway", "소제동 철도마을 걷기", 36.332350, 127.434200, "downtown", "대전광역시 동구 중앙로 215",
        "대전역에서 철도 관사촌이 있던 소제동 골목까지 세 곳을 걸으며 도장을 모아요.",
    ), 50, stops=(
        Stop("station", ("대전역", "Daejeon Station", "大田駅", "大田站"), 36.332350, 127.434200),
        Stop("artsite", ("아트사이트 소제", "Artsite Soje", "アートサイト素堤", "Artsite素堤"), 36.333874, 127.438097),
        Stop("narae", ("대전전통나래관", "Daejeon Tradition Center", "大田伝統ナレ館", "大田传统Narae馆"), 36.334973, 127.437394),
    )),
    SpecialQuest("walk", "동춘당", _place(
        "walk-songchon-houses", "송촌 옛집 걷기", 36.365439, 127.441599, "downtown", "대전광역시 대덕구 동춘당로 80",
        "동춘당에서 송애당까지, 조선 시대 선비들의 집 네 곳을 걸으며 도장을 모아요.",
    ), 70, stops=(
        Stop("dongchundang", ("동춘당", "Dongchundang", "同春堂", "同春堂"), 36.365439, 127.441599),
        Stop("hoyeonjae", ("소대헌·호연재 고택", "Sodaeheon and Hoyeonjae House", "小大軒・浩然斎古宅", "小大轩·浩然斋古宅"), 36.365389, 127.442598),
        Stop("ssangcheongdang", ("쌍청당", "Ssangcheongdang", "双清堂", "双清堂"), 36.363871, 127.434394),
        Stop("songaedang", ("송애당", "Songaedang", "松崖堂", "松崖堂"), 36.364600, 127.432868),
    )),
)

# 변수 의미: 특별한 퀘스트 전체와, 추천에 더할 장소, 장소 식별자로 바로 찾는 색인이다.
SPECIAL_QUESTS: tuple[SpecialQuest, ...] = (*QUIZ_QUESTS, *TIME_QUESTS, *WALK_QUESTS)
SPECIAL_QUEST_PLACES: tuple[TourPlaceCandidate, ...] = tuple(quest.place for quest in SPECIAL_QUESTS)
SPECIAL_QUESTS_BY_ID: dict[str, SpecialQuest] = {quest.place.content_id: quest for quest in SPECIAL_QUESTS}


def _choice_shift(quest: SpecialQuest) -> int:
    """정답이 늘 첫 자리에 오지 않게 미는 칸 수. 서버를 다시 켜도 같아야 해서 식별자로 정한다."""
    return crc32(quest.place.content_id.encode("utf-8")) // 64 % 4


def is_correct_answer(quest: SpecialQuest, answer: Any) -> bool:
    """
    입력: 퀴즈 퀘스트와 화면에서 고른 보기 번호(0~3).
    출력: 맞혔는지 여부.
    역할: 섞어서 보낸 보기의 번호를 되돌려 첫 번째 보기인지 본다.
    호출 예시: is_correct_answer(SPECIAL_QUESTS_BY_ID["quiz-dongchundang"], 2)
    """
    return type(answer) is int and answer == _choice_shift(quest)


def special_quest_fields(content_id: str, stamped: Mapping[str, str], language: str = "kor") -> dict[str, Any]:
    """
    입력: 장소 식별자, 이미 받은 도장(들를 곳 식별자와 받은 시각), 앱 언어 코드.
    출력: 퀘스트 응답에 더할 필드. 특별한 퀘스트가 아니면 빈 딕셔너리.
    역할: 문제와 보기, 할 수 있는 시간, 도장판을 요청 언어로 보낸다. 정답은 보내지 않는다.
    호출 예시: special_quest_fields("walk-soje-railway", {"station": "2026-12-24T05:00:00+00:00"}, "eng")
    """
    quest = SPECIAL_QUESTS_BY_ID.get(content_id)
    if quest is None:
        return {}
    fields: dict[str, Any] = {"kind": quest.kind, "estimatedMinutes": quest.minutes, "radiusMeters": quest.radius_meters}
    if quest.quiz:
        shift = _choice_shift(quest)
        choices = quest.quiz.choices[-shift:] + quest.quiz.choices[:-shift] if shift else quest.quiz.choices
        fields["quiz"] = {
            "question": text_in(quest.quiz.question, language),
            "choices": [text_in(choice, language) for choice in choices],
        }
    if quest.start_time:
        fields.update(startTime=quest.start_time, endTime=quest.end_time)
    if quest.stops:
        fields["stamps"] = [
            {
                "id": stop.stop_id, "name": text_in(stop.name, language), "nameKo": stop.name[0],
                "latitude": stop.latitude, "longitude": stop.longitude, "stampedAt": stamped.get(stop.stop_id, ""),
            }
            for stop in quest.stops
        ]
    return fields


def visited_moment(raw_visited_at: Any, now: datetime) -> datetime:
    """
    입력: 화면이 보낸 인증 시각(ISO 8601)과 지금 시각.
    출력: 시간 퀘스트를 판단할 시각.
    역할: 통신이 끊겨 나중에 보낸 인증은 누른 시각으로 보고, 하루가 넘었거나 앞선 시각은 믿지 않는다.
    호출 예시: visited_moment("2026-12-24T21:00:00+09:00", utc_now())
    """
    try:
        visited_at = datetime.fromisoformat(str(raw_visited_at))
    except ValueError:
        return now
    if visited_at.tzinfo is None or not now - LATE_ANSWER_LIMIT <= visited_at <= now + CLOCK_SKEW_LIMIT:
        return now
    return visited_at
