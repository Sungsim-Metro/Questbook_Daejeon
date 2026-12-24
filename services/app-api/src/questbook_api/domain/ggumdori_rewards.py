"""꿈돌이 테마와 퀘스트 누적 완료 기준, 처음부터 고를 수 있는 꿈씨패밀리. 이미지 형식·해상도는 같은 보상으로 취급한다."""
from __future__ import annotations

from questbook_api.domain.place_kind import PLACE_KIND_THEMES
from questbook_api.domain.quest_characters import FAMILY_OUTFITS, SPECIALS

# DB 카테고리, 화면 카테고리, 이름, 이미지 접두사.
THEMES = (
    ("science", "science", "과학", "science"),
    ("bread", "bread", "빵", "bread"),
    ("food", "noodle", "음식", "food"),
    ("nature", "nature", "자연", "nature"),
    ("sport", "sport", "스포츠", "baseball"),
    ("downtown", "heritage", "역사", "history"),
    ("culture", "culture", "문화", "culture"),
    ("market", "market", "시장·쇼핑", "shopping"),
    ("mobility", "tashu", "타슈", "tashu"),
    ("hotspring", "spa", "온천", "spa"),
    ("festival", "festival", "축제", "festival"),
)
THEME_CODES = {row[0] for row in THEMES}
THEME_LABELS = {code: label for code, _, label, _ in THEMES}
# 꿈씨패밀리 이미지 이름, 표시 이름, 한 줄 소개. 순서는 대전광역시청 소개 페이지를 따른다.
FAMILY = (
    ("kkumsuni", "꿈순이", "대전을 사랑하는 꿈돌이의 짝꿍이에요."),
    ("geumdori", "금돌이", "여유와 재치가 넘치는 꿈돌이의 아버지예요."),
    ("eunsuni", "은순이", "사람들의 웃음을 아끼는 꿈돌이의 어머니예요."),
    ("kkumbichi", "꿈빛이", "과학을 좋아해 질문이 끊이지 않는 첫째예요."),
    ("kkumgyeol", "꿈결이", "가만히 앉아 생각하기를 좋아하는 둘째예요."),
    ("kkumnuri", "꿈누리", "사람과 여행을 좋아하는 셋째예요."),
    ("twins", "꿈별이·꿈달이", "잠잘 때도 사고 칠 때도 함께하는 막내들이에요."),
    ("kkumdongi", "꿈동이", "좋은 꿈을 연구하는 꿈돌이의 동생이에요."),
    ("mongmong", "몽몽", "혜성 늑대였다가 강아지가 된 꿈씨 가족의 반려견이에요."),
    ("nebeu", "네브", "데네브 별을 대표해서 온 친구예요."),
    ("doreu", "도르", "사드르 별에서 온 오랜 소꿉친구예요."),
)

# 미니 게임 이름과 난이도 수. 화면 목록에서 숨긴 게임도 이미 얻은 뱃지를 지키려고 남긴다.
GAMES = ("quiz", "jump", "nongak", "tashu", "spa", "blocks", "merge", "shell", "memory", "bakery", "flight", "bites", "poses")
GAME_LEVELS = (0, 1, 2)
# 게임 꿈돌이 단계별로 필요한 게임 뱃지 수. 게임 7종 × 난이도 3개 = 21개이고, 17개는 상 뱃지를 세 개 넘게 모아야 닿는다.
GAME_BADGE_COUNTS = {1: 3, 2: 9, 3: 17}


def artwork(prefix: str, tier: int) -> str:
    return f"/assets/ggumdori/{prefix}_lv{tier}_128.png"


GGUMDORI_SEEDS = [
    ("ggumdori_default_1", "기본 꿈돌이", "default", 1, "기본 지급",
     "/assets/ggumdori/default-1.svg", "대전 탐험을 시작하는 기본 꿈돌이입니다.", "common", 0),
    # tier 는 단계가 아니라 순번이다. DB 가 분류와 tier 조합을 하나씩만 허용한다.
    *[
        (f"family_{code}", name, "family", order, "기본 지급", f"/assets/ggumdori/family_{code}_128.png", intro, "common", order)
        for order, (code, name, intro) in enumerate(FAMILY, 1)
    ],
    *[
        (f"ggumdori_{code}_{tier}", f"{label} 꿈돌이 Lv.{tier}", code, tier,
         f"{label} 퀘스트 누적 {tier}회 성공", artwork(prefix, tier),
         f"{label} 퀘스트를 {tier}회 완료하면 해금됩니다.",
         ("common", "rare", "epic")[tier - 1], order * 10 + tier)
        for order, (code, _, label, prefix) in enumerate(THEMES, 2)
        for tier in (1, 2, 3)
    ],
    *[
        (f"ggumdori_game_{tier}", f"게임 꿈돌이 Lv.{tier}", "game", tier, f"게임 뱃지 {count}개 모으기", artwork("game", tier),
         f"게임 뱃지를 {count}개 모으면 해금됩니다.", ("common", "rare", "epic")[tier - 1], 200 + tier)
        for tier, count in GAME_BADGE_COUNTS.items()
    ],
    # 두 분류의 tier 도 단계가 아니라 순번이다. 이미 나간 순번은 바꾸지 않고 뒤에만 더한다.
    *[
        (f"family_{member}_{theme}", name, "outfit", order, f"{THEME_LABELS[theme]} 퀘스트 {count}회 성공",
         f"/assets/ggumdori/family_{member}_{theme}_128.png", intro, "rare" if count < 6 else "epic", 300 + order)
        for order, (theme, member, count, name, intro) in enumerate(FAMILY_OUTFITS, 1)
    ],
    *[
        (f"ggumdori_{art}", name, "special", order, condition, f"/assets/ggumdori/{art}_128.png", intro, "rare", 400 + order)
        for order, (art, _, _, name, condition, intro) in enumerate(SPECIALS, 1)
    ],
]
ACTIVE_VARIANT_IDS = [row[0] for row in GGUMDORI_SEEDS]
# 퀘스트를 완료하지 않아도 누구나 고를 수 있는 캐릭터다. 사용자별 획득 기록을 따로 만들지 않는다.
FREE_VARIANT_IDS = {row[0] for row in GGUMDORI_SEEDS if row[2] in {"default", "family"}}

# 해금에 필요한 횟수다. 퀘스트 보상은 단계 수와 같고, 게임 꿈돌이는 게임 뱃지 수를 쓴다.
REQUIRED_COUNTS = {
    row[0]: 0 if row[0] in FREE_VARIANT_IDS else GAME_BADGE_COUNTS[row[3]] if row[2] == "game" else row[3]
    for row in GGUMDORI_SEEDS
}
REQUIRED_COUNTS.update({f"family_{member}_{theme}": count for theme, member, count, *_ in FAMILY_OUTFITS})
REQUIRED_COUNTS.update({f"ggumdori_{art}": count for art, _, count, *_ in SPECIALS})

# 무엇을 세어 해금하는지다. 테마 꿈돌이와 게임 꿈돌이는 자기 분류를, 옷차림은 옷의 테마를 센다.
UNLOCK_KEYS = {row[0]: row[2] for row in GGUMDORI_SEEDS}
UNLOCK_KEYS.update({f"family_{member}_{theme}": theme for theme, member, *_ in FAMILY_OUTFITS})
UNLOCK_KEYS.update({f"ggumdori_{art}": key for art, key, *_ in SPECIALS})


def badge_artwork(theme: str, tier: int) -> str:
    """도감 테마와 단계에 맞는 뱃지 그림 경로다. 뱃지 그림이 없는 테마는 빈 문자열이다."""
    name = {"downtown": "heritage", "mobility": "tashu", "hotspring": "spa"}.get(theme, theme)
    has_art = theme in THEME_CODES or theme in {"nightview", "game"}
    return f"/assets/badge/badge_{name}_lv{min(3, max(1, tier))}_64.png" if has_art else ""


def exhibition_theme(place_name: str) -> str:
    """관광공사 분류는 미술관과 역사 박물관도 과학관과 한 묶음이라, 이름으로 문화와 역사를 나눈다.
    과학 단어가 있으면 과학이 먼저다. 어느 쪽도 아니면 과학으로 둔다."""
    for theme, keywords in (
        ("science", ("과학", "지질", "천문", "수학", "생태")),
        ("culture", ("미술관", "문학", "예술", "헤레디움", "컨벤션", "전통나래")),
        ("downtown", ("역사", "근현대", "선사", "민속", "박물관", "기념관", "테미오래")),
    ):
        if any(keyword in place_name for keyword in keywords):
            return theme
    return "science"


def completion_theme(category: str, place_name: str, title: str = "", place_kind: str = "") -> str:
    """장소 종류를 알면 그 테마를 쓴다. 밥집이 시장·쇼핑으로 집계되지 않게 한다.
    이전 6분류 퀘스트는 저장된 장소·제목으로 세분화한다. 한 완료는 한 테마에만 집계한다."""
    if place_kind in PLACE_KIND_THEMES:
        return PLACE_KIND_THEMES[place_kind]
    category = {
        "heritage": "downtown", "history": "downtown", "shopping": "market",
        "tashu": "mobility", "spa": "hotspring", "hot_spring": "hotspring",
        "noodle": "food", "baseball": "sport", "nightview": "culture",
    }.get(category, category)
    if category == "science":
        return exhibition_theme(place_name)
    # 이미 세분화된 분류는 이름 추정보다 우선한다.
    if category in {"bread", "food", "sport", "festival", "hotspring", "culture", "mobility"}:
        return category
    text = f"{place_name} {title}".lower()
    for theme, keywords in (
        ("festival", ("축제", "페스티벌", "festival")),
        ("hotspring", ("온천", "족욕", "스파")),
        ("sport", ("야구", "볼파크", "이글스", "스포츠", "경기장", "체육")),
        ("bread", ("성심당", "베이커리", "제빵", "빵", "브레드")),
        ("food", ("칼국수", "국수", "우동", "라멘", "냉면", "음식", "식당", "맛집", "한식", "중식")),
    ):
        if any(keyword in text for keyword in keywords):
            return theme
    return category if category in THEME_CODES else ""
