# 일일 카탈로그와 기존 예시 추천에서 공유하는 순수 템플릿 퀘스트 생성을 담당한다.
from __future__ import annotations

from typing import Any

from questbook_api.domain.local_quest_places import LOCAL_QUEST_SOURCE
from questbook_api.domain.models import QuestTemplate, TourPlaceCandidate
from questbook_api.domain.special_quests import QUEST_KINDS, SPECIAL_QUESTS_BY_ID


# 변수 의미: baseline 카테고리별 템플릿 기반 퀘스트 생성 정책이다.
QUEST_TEMPLATES: dict[str, QuestTemplate] = {
    "nature": QuestTemplate("nature", "방문형", "gps", 50, "{place_name} 자연 관찰 체크인", "{place_name} 주변에서 오늘의 자연 단서를 기록하고 초록 탐험가 XP를 획득합니다."),
    "science": QuestTemplate("science", "테마형", "checklist", 80, "{place_name} 전시 탐험", "{place_name}에서 전시 키워드 하나를 수첩에 남기고 XP를 획득합니다."),
    "downtown": QuestTemplate("downtown", "이동형", "gps_distance", 40, "{place_name} 원도심 걷기", "{place_name} 주변을 걸으며 원도심 산책 기록을 완성합니다."),
    "market": QuestTemplate("market", "소비형", "receipt_or_sign_photo", 60, "{place_name} 로컬 상권 방문", "{place_name}에서 산 영수증으로 인증하고 지역 상권 XP를 획득합니다."),
    "mobility": QuestTemplate("mobility", "이동형", "gps_distance", 70, "{place_name} 이동 루트", "{place_name}을 출발점으로 가까운 관광지를 연결하는 이동형 퀘스트입니다."),
    "nightview": QuestTemplate("nightview", "활동형", "time_window_photo", 70, "{place_name} 야경 기록", "{place_name}에서 저녁 시간대 전망 기록을 남깁니다."),
}

# 변수 의미: 위 6개 템플릿의 영문 버전이다. 사람이 직접 옮긴 고정 문구라 기계번역 호출이
# 필요 없다 — 영문 모드에서 장소명만 갈아 끼우면 되므로(get_recommendations/get_place_recommendations
# 참고), 매 요청마다 Google Translate를 부르지 않고도 퀘스트 제목/설명 전체를 영문화할 수 있다.
QUEST_TEMPLATE_TEXT_EN: dict[str, tuple[str, str]] = {
    "nature": ("Nature Check-in at {place_name}", "Record today's nature clue around {place_name} and earn Green Explorer XP."),
    "science": ("Exhibit Expedition at {place_name}", "Note one exhibit keyword at {place_name} in your notebook and earn XP."),
    "downtown": ("Old Downtown Walk at {place_name}", "Walk around {place_name} and complete your old-downtown stroll record."),
    "market": ("Visit the Local Market at {place_name}", "Verify a purchase at {place_name} with your receipt to earn Market Explorer XP."),
    "mobility": ("Mobility Route from {place_name}", "A mobility quest connecting nearby attractions, starting from {place_name}."),
    "nightview": ("Night View Record at {place_name}", "Capture an evening view record at {place_name}."),
}

# 변수 의미: 같은 6개 템플릿의 일문 버전이다.
QUEST_TEMPLATE_TEXT_JA: dict[str, tuple[str, str]] = {
    "nature": ("{place_name}で自然観察チェックイン", "{place_name}の周辺で今日見つけた自然を記録して、みどりの探検家XPを獲得しましょう。"),
    "science": ("{place_name}で展示探検", "{place_name}の展示からキーワードをひとつ手帳に残して、XPを獲得しましょう。"),
    "downtown": ("{place_name}で旧市街さんぽ", "{place_name}の周辺を歩いて、旧市街さんぽの記録を完成させましょう。"),
    "market": ("{place_name}で地元のお店めぐり", "{place_name}で買い物したレシートで認証して、地元のお店XPを獲得しましょう。"),
    "mobility": ("{place_name}から移動ルート", "{place_name}を出発点に、近くの観光スポットをつなぐ移動クエストです。"),
    "nightview": ("{place_name}で夜景の記録", "{place_name}で夕方以降の眺めを記録しましょう。"),
}

# 변수 의미: 같은 6개 템플릿의 중문 간체 버전이다.
QUEST_TEMPLATE_TEXT_ZH: dict[str, tuple[str, str]] = {
    "nature": ("{place_name} 自然观察打卡", "在{place_name}周边记录今天发现的自然线索，获得绿色探险家XP。"),
    "science": ("{place_name} 展览探险", "在{place_name}把一个展览关键词记入手册，获得XP。"),
    "downtown": ("{place_name} 老城区漫步", "在{place_name}周边走一走，完成老城区漫步记录。"),
    "market": ("{place_name} 本地商圈打卡", "用在{place_name}消费的小票完成认证，获得本地商圈XP。"),
    "mobility": ("{place_name} 出行路线", "以{place_name}为起点，串联附近景点的出行任务。"),
    "nightview": ("{place_name} 夜景记录", "傍晚以后在{place_name}记录眼前的景色。"),
}

# 변수 의미: 온통대전 가맹점 방문 퀘스트의 유형 이름이다. 같은 장소의 일반 상권 퀘스트를 대신한다.
ONTONG_QUEST_TYPE = "지역화폐형"
# 변수 의미: 온통대전 가맹점으로 확인된 상권 장소에 적용하는 퀘스트다.
# 카드가 없는 관광객도 참여할 수 있게 결제 수단은 따지지 않는다.
ONTONG_QUEST_TEMPLATE = QuestTemplate(
    "market", ONTONG_QUEST_TYPE, "receipt_or_sign_photo", 80,
    "{place_name} 온통대전 가맹점 탐험",
    "대전 지역화폐 온통대전을 쓸 수 있는 {place_name}에 들러 산 영수증으로 인증하고 지역 상권 XP를 획득합니다. 온통대전 카드가 없어도 참여할 수 있어요.",
)
# 변수 의미: 온통대전 가맹점 퀘스트의 언어별 문구다.
ONTONG_QUEST_TEXTS: dict[str, tuple[str, str]] = {
    "eng": ("Ontong Daejeon Shop Quest at {place_name}", "Drop by {place_name}, a shop that takes Daejeon's local currency card, Ontong Daejeon. Verify with your receipt to earn Market Explorer XP. You can join without the card."),
    "jpn": ("{place_name}でオントン大田加盟店めぐり", "大田の地域通貨「オントン大田」が使える{place_name}に立ち寄り、買い物したレシートで認証して、地元のお店XPを獲得しましょう。カードがなくても参加できます。"),
    "chs": ("{place_name} 温通大田加盟店探访", "到访可使用大田地区货币“温通大田”的{place_name}，用消费小票完成认证，获得本地商圈XP。没有卡也可以参加。"),
}

# 변수 의미: 온누리상품권만 쓸 수 있는 가게나 전통시장의 방문 퀘스트 유형 이름이다.
ONNURI_QUEST_TYPE = "온누리형"
# 변수 의미: 온통대전 가맹점은 아니지만 온누리상품권을 쓸 수 있는 상권 장소에 적용하는 퀘스트다.
ONNURI_QUEST_TEMPLATE = QuestTemplate(
    "market", ONNURI_QUEST_TYPE, "receipt_or_sign_photo", 80,
    "{place_name} 온누리상품권 사용처 탐험",
    "온누리상품권을 쓸 수 있는 {place_name}에 들러 산 영수증으로 인증하고 지역 상권 XP를 획득합니다. 상품권이 없어도 참여할 수 있어요.",
)
# 변수 의미: 온누리상품권 사용처 퀘스트의 언어별 문구다.
ONNURI_QUEST_TEXTS: dict[str, tuple[str, str]] = {
    "eng": ("Onnuri Gift Certificate Quest at {place_name}", "Drop by {place_name}, where you can pay with Onnuri Gift Certificates, made for Korea's traditional markets. Verify with your receipt to earn Market Explorer XP. You can join without one."),
    "jpn": ("{place_name}でオンヌリ商品券スポットめぐり", "伝統市場の商品券「オンヌリ商品券」が使える{place_name}に立ち寄り、買い物したレシートで認証して、地元のお店XPを獲得しましょう。商品券がなくても参加できます。"),
    "chs": ("{place_name} 温努里商品券使用处探访", "到访可使用传统市场“温努里商品券”的{place_name}，用消费小票完成认证，获得本地商圈XP。没有商品券也可以参加。"),
}

# 변수 의미: 축제가 열린 자리를 찾아가는 퀘스트의 유형 이름과 템플릿이다. 축제가 없는 계절에도 참여할 수 있다.
FESTIVAL_QUEST_TYPE = "축제형"
FESTIVAL_QUEST_TEMPLATE = QuestTemplate(
    "downtown", FESTIVAL_QUEST_TYPE, "gps", 60,
    "{place_name} 찾아가기",
    "대전의 대표 축제가 열린 {place_name}에 들러 축제 현장을 미리 둘러봅니다. 축제 기간이 아니어도 참여할 수 있어요.",
)
FESTIVAL_QUEST_TEXTS: dict[str, tuple[str, str]] = {
    "eng": ("Find the {place_name}", "Drop by the {place_name}, where one of Daejeon's best-known festivals was held, and look around the festival grounds. You can join even when the festival is not on."),
    "jpn": ("{place_name}を訪ねる", "大田を代表するお祭りが開かれた{place_name}に立ち寄り、会場をひと足先に見てまわりましょう。お祭りの期間でなくても参加できます。"),
    "chs": ("寻访{place_name}", "到访举办过大田代表性庆典的{place_name}，提前逛逛庆典现场。非庆典期间也可以参加。"),
}

# 변수 의미: 관광지 옆 타슈 대여소를 찾아가는 퀘스트의 유형 이름과 템플릿이다. 위치로만 확인하므로 자전거를 빌리지 않아도 된다.
TASHU_QUEST_TYPE = "타슈형"
TASHU_QUEST_TEMPLATE = QuestTemplate(
    "mobility", TASHU_QUEST_TYPE, "gps_distance", 70,
    "{place_name}에서 출발하기",
    "대전 공영자전거 타슈를 탈 수 있는 {place_name}에 들러 자전거 여행을 시작합니다. 자전거를 빌리지 않아도 참여할 수 있어요.",
)
TASHU_QUEST_TEXTS: dict[str, tuple[str, str]] = {
    "eng": ("Start from {place_name}", "Drop by {place_name}, where you can ride Tashu, Daejeon's public bikes, and start a bike trip. You can join without renting a bike."),
    "jpn": ("{place_name}から出発", "大田の公共自転車「タシュ」に乗れる{place_name}に立ち寄り、自転車の旅を始めましょう。自転車を借りなくても参加できます。"),
    "chs": ("从{place_name}出发", "到访可以骑大田公共自行车“Tashu”的{place_name}，开始骑行之旅。不租车也可以参加。"),
}

# 변수 의미: 현장 퀴즈, 시간 맞춰 가기, 도장 걷기 퀘스트의 (유형 이름, 경험치, 제목, 설명)이다. 카테고리는 장소를 따른다.
SPECIAL_QUEST_STYLES: dict[str, tuple[str, int, str, str]] = {
    "quiz": ("퀴즈형", 70, "{place_name}: 둘러보고 문제 맞히기",
             "그곳에 도착해 문제 하나를 맞히면 완료돼요. 틀려도 다시 고를 수 있고, 건물에 들어가지 않아도 참여할 수 있어요."),
    "time": ("시간형", 70, "{place_name}: 정해진 시간에 찾아가기",
             "정해진 시간에 찾아가야 완료돼요. 그 시간에만 만나는 풍경을 즐겨 보세요."),
    "walk": ("걷기형", 120, "{place_name}: 도장 모두 모으기",
             "들를 곳마다 도착해서 도장을 찍어요. 순서는 상관없고, 다른 날에 이어서 걸어도 돼요."),
}
QUIZ_QUEST_TEXTS: dict[str, tuple[str, str]] = {
    "eng": ("{place_name}: Look Around and Answer", "Get there and answer one question to finish. You can try again if you miss, and you don't need to go inside."),
    "jpn": ("{place_name}: 見てまわってクイズに答える", "現地に着いて問題に一つ答えると完了です。間違えても選び直せて、建物に入らなくても参加できます。"),
    "chs": ("{place_name}: 逛一逛再答题", "到达现场并答对一道题即可完成。答错可以重选，不进入建筑也能参加。"),
}
TIME_QUEST_TEXTS: dict[str, tuple[str, str]] = {
    "eng": ("{place_name}: Visit at the Right Time", "Visit within the set hours to finish, and enjoy a view you only get at that time of day."),
    "jpn": ("{place_name}: 決まった時間に訪ねる", "決まった時間に訪ねると完了です。その時間だけの風景を楽しみましょう。"),
    "chs": ("{place_name}: 在指定时间到访", "在指定时间内到访即可完成，欣赏只有这个时段才有的风景。"),
}
WALK_QUEST_TEXTS: dict[str, tuple[str, str]] = {
    "eng": ("{place_name}: Collect Every Stamp", "Collect a stamp at each stop. Go in any order, and finish on another day if you like."),
    "jpn": ("{place_name}: スタンプを全部集める", "立ち寄り先に着くたびにスタンプを押します。順番は自由で、別の日に続きを歩いてもかまいません。"),
    "chs": ("{place_name}: 集齐所有印章", "每到一处就盖一个章。顺序不限，也可以改天接着走。"),
}
# 변수 의미: 카테고리 문구 대신 쓰는 퀘스트의 유형별 언어 문구다.
TYPED_QUEST_TEXTS = {
    ONTONG_QUEST_TYPE: ONTONG_QUEST_TEXTS, ONNURI_QUEST_TYPE: ONNURI_QUEST_TEXTS,
    FESTIVAL_QUEST_TYPE: FESTIVAL_QUEST_TEXTS, TASHU_QUEST_TYPE: TASHU_QUEST_TEXTS,
    "퀴즈형": QUIZ_QUEST_TEXTS, "시간형": TIME_QUEST_TEXTS, "걷기형": WALK_QUEST_TEXTS,
}

# 변수 의미: 앱 언어 코드별 퀘스트 템플릿 문구다. 국문은 저장된 문장을 그대로 쓰므로 없다.
LOCALIZED_QUEST_TEMPLATE_TEXTS: dict[str, dict[str, tuple[str, str]]] = {
    "eng": QUEST_TEMPLATE_TEXT_EN,
    "jpn": QUEST_TEMPLATE_TEXT_JA,
    "chs": QUEST_TEMPLATE_TEXT_ZH,
}

# 변수 의미: 카테고리별로 보통 머무는 시간(분)이다. TourAPI에 체류 시간이 없어 직접 정한
# 추정값이며, 화면에도 예상 시간이라고 밝힌다.
ESTIMATED_STAY_MINUTES: dict[str, int] = {
    "nature": 60, "science": 90, "downtown": 40, "market": 30, "mobility": 40, "nightview": 40,
}
# 변수 의미: 카테고리보다 먼저 보는 장소 종류별 체류 시간(분)이다. 식사는 가게 구경보다 오래 걸린다.
STAY_MINUTES_BY_PLACE_KIND: dict[str, int] = {"food": 60, "cafe": 40}
# 변수 의미: 카테고리를 알 수 없을 때 쓰는 체류 시간(분)이다.
DEFAULT_STAY_MINUTES = 40


def estimated_stay_minutes(category_code: str, place_kind: str = "") -> int:
    """
    입력: 퀘스트 카테고리 코드와 장소 세부 종류.
    출력: 예상 체류 시간(분).
    역할: 퀘스트 카드와 반나절 코스가 같은 예상 시간을 쓰게 한다.
    호출 예시: estimated_stay_minutes("science") == 90
    """
    if place_kind in STAY_MINUTES_BY_PLACE_KIND:
        return STAY_MINUTES_BY_PLACE_KIND[place_kind]
    return ESTIMATED_STAY_MINUTES.get(category_code, DEFAULT_STAY_MINUTES)


def build_localized_quest_text(
    category_code: str, place_name: str, language: str = "eng", quest_type: str = "",
) -> tuple[str, str]:
    """
    입력: 퀘스트 카테고리 코드, 해당 언어로 표시할 장소명, 앱 언어 코드(eng, jpn, chs), 선택적 퀘스트 유형.
    출력: (해당 언어 제목, 해당 언어 설명).
    역할: 저장된 국문 title/description 대신, 요청 시점에 언어별 템플릿 + 장소명으로 다시 조립한다.
          카테고리가 없는 예외 상황은 발생하지 않지만(퀘스트는 항상 지원 카테고리에서만 생성됨),
          방어적으로 downtown 템플릿을 기본값으로 둔다.
    호출 예시: title, description = build_localized_quest_text("nature", "Hanbat Arboretum")
    """
    # 변수 의미: 요청 언어의 카테고리별 템플릿이다. 모르는 언어는 영문으로 보여준다.
    templates = LOCALIZED_QUEST_TEMPLATE_TEXTS.get(language, QUEST_TEMPLATE_TEXT_EN)
    if quest_type in TYPED_QUEST_TEXTS:
        texts = TYPED_QUEST_TEXTS[quest_type]
        title_template, description_template = texts.get(language, texts["eng"])
    else:
        title_template, description_template = templates.get(category_code, templates["downtown"])
    return title_template.format(place_name=place_name), description_template.format(place_name=place_name)

def build_template_quest(
    place: TourPlaceCandidate,
    template: QuestTemplate,
    created_for_user_id: str | None = None,
) -> dict[str, Any]:
    """
    입력: 장소, 적용할 템플릿, 선택적 최초 생성 사용자 ID.
    출력: 공용 퀘스트 저장용 데이터.
    역할: 장소명과 카테고리를 기존 템플릿 정책에 삽입한다.
    호출 예시: quest = build_template_quest(place, QUEST_TEMPLATES["nature"])
    """
    return {
        "title": template.title_template.format(place_name=place.title),
        "description": template.description_template.format(place_name=place.title),
        "type": template.quest_type,
        "categoryCode": template.category_code,
        "rewardXp": template.reward_xp,
        "verificationType": template.verification_type,
        "placeContentId": place.content_id,
        "placeName": place.title,
        "source": "template",
        "createdForUserId": created_for_user_id,
    }


def build_catalog_quest(
    place: TourPlaceCandidate, is_ontong_merchant: bool = False, accepts_onnuri: bool = False,
) -> dict[str, Any] | None:
    """
    입력: 일일 수집으로 확보한 관광지 후보와 온통대전 가맹점 여부, 온누리상품권 사용 가능 여부.
    출력: 사용자 귀속이 없는 저장 퀘스트 데이터 또는 미지원 카테고리의 None.
    역할: 지원 테마의 장소만 일일 공용 퀘스트 생성 대상으로 변환한다.
    호출 예시: quest = build_catalog_quest(place)
    """
    if is_ontong_merchant and place.category_code == ONTONG_QUEST_TEMPLATE.category_code:
        return build_template_quest(place, ONTONG_QUEST_TEMPLATE)
    if accepts_onnuri and place.category_code == ONNURI_QUEST_TEMPLATE.category_code:
        return build_template_quest(place, ONNURI_QUEST_TEMPLATE)
    # 변수 의미: 관광지 카테고리에 정의된 생성 정책이다.
    template = QUEST_TEMPLATES.get(place.category_code)
    return build_template_quest(place, template) if template is not None else None


def build_local_quest(place: TourPlaceCandidate, created_for_user_id: str | None = None) -> dict[str, Any]:
    """
    입력: 직접 정리한 축제 자리, 타슈 대여소, 특별한 퀘스트의 장소 가운데 하나와 선택적 최초 생성 사용자 ID.
    출력: 공용 퀘스트 저장용 데이터.
    역할: 관광공사 카탈로그가 관리하지 않는 퀘스트임을 출처로 남겨 매일 배치가 지우지 않게 한다.
    호출 예시: quest = build_local_quest(LOCAL_QUEST_PLACES[0])
    """
    special = SPECIAL_QUESTS_BY_ID.get(place.content_id)
    if special is not None:
        quest_type, reward_xp, title, description = SPECIAL_QUEST_STYLES[special.kind]
        template = QuestTemplate(place.category_code, quest_type, QUEST_KINDS[special.kind], reward_xp, title, description)
    else:
        template = FESTIVAL_QUEST_TEMPLATE if place.place_kind == "festival" else TASHU_QUEST_TEMPLATE
    return {**build_template_quest(place, template, created_for_user_id), "source": LOCAL_QUEST_SOURCE}
