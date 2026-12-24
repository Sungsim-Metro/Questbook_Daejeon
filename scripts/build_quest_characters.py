"""퀘스트로 만나는 꿈씨패밀리 옷차림 22종과 특별 꿈돌이 16종을 그리는 스크립트입니다.

이미 있는 바탕 그림(face/*.png) 위에 옷과 소품만 얹습니다. 몸과 얼굴 자리가 그대로라서
화면에서 표정을 그리는 ggumdori-sprite.js 가 같은 자리표를 씁니다.
꿈씨패밀리는 대전광역시 공식 캐릭터를 바탕으로 한 변형 디자인이므로 공개 전에 사용 승인이 필요합니다.

실행:  python3 scripts/build_quest_characters.py
       (Pillow 필요. build_ggumdori_faces.py, build_family_characters.py 를 먼저 실행)
결과:  apps/user-web/public/assets/ggumdori/ 의 family_<이름>_<테마>, <이름>_lv<단계> 그림(face, 128, 1024)
"""
import math
from multiprocessing import Pool

from PIL import Image

from build_family_characters import (
    AZURE, CHARACTERS, INDIGO, PINK_STAR, ROSE, SILVER, VIOLET_STAR, draw_eyes, ellipse, flat, minus, part, polygon, recolored, star,
    tones, union, with_cape,
)
from build_family_characters import GOLD as GEUMDORI
from build_ggumdori_faces import BLINK_ROWS, EYE_ROWS, EYES, HALF_ROWS, OUT, SIZE, rgb, save_gif
from build_theme_outfits import (
    BERET, BUTTER, HILL, PAPER, PINK, RED, RIVER, SKY, STEM, WICKER, WOOD, basket, beret, daisy, hand, leaf, line, palette, rose,
)

GOLD = tones("#fffbd0", "#ffe27a", "#eebb4c", "#8d6828", "#ffe27a", "#ffe27a")
NAVY = tones("#8f9fd8", "#5b6bab", "#43508a", "#2b3360", "#5b6bab", "#5b6bab")
BLUE = tones("#c4e2ff", "#86b9f2", "#5f93d6", "#36598f", "#86b9f2", "#86b9f2")
GREEN = tones("#b5e3a4", "#74bd78", "#4f9a62", "#2f6044", "#74bd78", "#74bd78")
ORANGE = tones("#ffd09a", "#fb9d56", "#dc7a3a", "#87431f", "#fb9d56", "#fb9d56")
INK = tones("#8b7488", "#5f4858", "#47323f", "#2f1f2a", "#5f4858", "#5f4858")
CLAY = tones("#e59a70", "#c9704a", "#a65538", "#6b3222", "#c9704a", "#c9704a")
BUN = tones("#f6d08e", "#e0a457", "#c07f3b", "#7d4a22", "#e0a457", "#e0a457")
MINT = tones("#d9f7ea", "#a0e0cb", "#74c0ab", "#3f7a6c", "#a0e0cb", "#a0e0cb")
GLASS = tones("#ffffff", "#d8f0fb", "#a9d2ea", "#5a86a8", "#d8f0fb", "#d8f0fb")
STEEL = tones("#ffffff", "#dfe3ee", "#b1b8cc", "#646b88", "#dfe3ee", "#dfe3ee")
VIOLET = tones("#dcd2fa", "#a996e0", "#8370c0", "#4a3a80", "#a996e0", "#a996e0")


def behind(image, draw):
    """draw 가 그린 소품을 몸 뒤에 둡니다."""
    back = Image.new("RGBA", image.size)
    draw(back)
    back.alpha_composite(image)
    image.paste(back)


# ── 머리에 쓰는 것: x 는 가운데, y 는 머리에 닿는 줄, s 는 크기입니다 ──

def baker_hat(image, x, y, s=1.0):
    part(image, union(ellipse(x - 10 * s, y - 12 * s, 9 * s, 8 * s), ellipse(x + 10 * s, y - 12 * s, 9 * s, 8 * s), ellipse(x, y - 16 * s, 11 * s, 9 * s)), PAPER, (x - 4 * s, y - 20 * s, 4 * s, 2 * s), 2)
    part(image, polygon([(x - 14 * s, y - 9 * s), (x + 14 * s, y - 9 * s), (x + 13 * s, y), (x - 13 * s, y)]), PAPER, None, 2)
    for i in (-1, 0, 1):
        line(image, [(x + i * 7 * s, y - 7 * s), (x + i * 7 * s, y - 2 * s)], PAPER["shade"], 1.2)


def cap(image, x, y, tone, s=1.0, mark=None):
    part(image, minus(ellipse(x, y, 24 * s, 16 * s), polygon([(0, y), (128, y), (128, 128), (0, 128)])), tone, (x - 8 * s, y - 11 * s, 7 * s, 2.4 * s), 2)
    part(image, ellipse(x, y + 0.6, 26 * s, 3.4 * s), tone, None, 1)
    if mark:
        mark(x, y - 7 * s)


def helmet(image, x, y, tone, s=1.0):
    part(image, minus(ellipse(x, y, 27 * s, 19 * s), polygon([(0, y + 1), (128, y + 1), (128, 128), (0, 128)])), tone, (x - 9 * s, y - 13 * s, 7 * s, 2.4 * s), 3)
    for i in (-1, 0, 1):
        flat(image, ellipse(x + i * 11 * s, y - 8 * s + abs(i) * 1.6, 2.2 * s, 5 * s, i * 22), tone["line"])
    part(image, ellipse(x, y + 1, 28 * s, 2.2 * s), PAPER, None, 1)


def towel(image, x, y, s=1.0):
    part(image, polygon([(x - 13 * s, y - 7 * s), (x + 12 * s, y - 9 * s), (x + 14 * s, y), (x - 12 * s, y + 1 * s)]), PAPER, None, 2)
    line(image, [(x - 11 * s, y - 3.4 * s), (x + 12 * s, y - 5 * s)], PINK["base"], 1.6)


def party_hat(image, x, y, tone, s=1.0):
    part(image, polygon([(x, y - 23 * s), (x + 11 * s, y), (x - 11 * s, y)]), tone, None, 2)
    for dx, dy, color in ((-3, -5, BUTTER), (4, -8, PAPER), (0, -14, BLUE)):
        flat(image, ellipse(x + dx * s, y + dy * s, 1.8, 1.8), color["base"])
    part(image, ellipse(x, y - 24 * s, 4 * s, 4 * s), BUTTER, None, 1)


def straw_hat(image, x, y, band, s=1.0):
    part(image, ellipse(x, y, 33 * s, 5.4 * s), BUTTER, None, 2)
    part(image, minus(ellipse(x, y - 1, 19 * s, 16 * s), polygon([(0, y - 1), (128, y - 1), (128, 128), (0, 128)])), BUTTER, (x - 6 * s, y - 12 * s, 6 * s, 2 * s), 2)
    flat(image, polygon([(x - 18 * s, y - 5 * s), (x + 18 * s, y - 5 * s), (x + 19 * s, y - 1), (x - 19 * s, y - 1)]), band["base"])


def beanie(image, x, y, tone, s=1.0):
    part(image, minus(ellipse(x, y, 25 * s, 20 * s), polygon([(0, y), (128, y), (128, 128), (0, 128)])), tone, (x - 8 * s, y - 14 * s, 7 * s, 2.4 * s), 3)
    part(image, ellipse(x, y, 27 * s, 4 * s, 0, 4), PAPER, None, 2)
    part(image, ellipse(x, y - 21 * s, 5.4 * s, 5 * s), PAPER, None, 1)


def flower_crown(image, spots, r=4.6):
    line(image, [(x, y) for x, y in spots], STEM["shade"], 2.4)
    for i, (x, y) in enumerate(spots):
        daisy(image, x, y, (PINK, PAPER, BUTTER)[i % 3], r)


def scarf(image, tone, y=83, x=64, wide=17):
    part(image, ellipse(x, y, wide, 4.4, 0, 3), tone, None, 2)
    part(image, polygon([(x + 5, y + 2), (x + 14, y + 2), (x + 14, y + 17), (x + 6, y + 17)]), tone, None, 2)
    for i in range(3):
        line(image, [(x + 7.5 + i * 2.6, y + 14), (x + 7.5 + i * 2.6, y + 18)], tone["light"], 1)


# ── 손에 들거나 옆에 두는 것 ──

def loaf(image, x, y, s=1.0, turn=0):
    part(image, ellipse(x, y, 11 * s, 6.4 * s, turn, 2.4), BUN, (x - 3 * s, y - 3 * s, 4 * s, 1.6 * s), 2)
    for dx in (-4, 0, 4):
        line(image, [(x + dx * s - 1, y - 3 * s), (x + dx * s + 1.4, y + 1.6 * s)], BUN["light"], 1.2)


def flask(image, x, y, tone):
    part(image, polygon([(x - 3, y - 17), (x + 3, y - 17), (x + 3, y - 10), (x + 9, y), (x - 9, y), (x - 3, y - 10)]), GLASS, None, 1)
    flat(image, polygon([(x - 5, y - 6), (x + 5, y - 6), (x + 8, y - 1), (x - 8, y - 1)]), tone["base"])
    flat(image, ellipse(x - 1, y - 9, 1.2, 1.2), tone["base"])


def bowl(image, x, y, s=1.0):
    """김이 오르는 칼국수 그릇입니다."""
    for dx in (-6, 5):
        line(image, [(x + dx, y - 17 * s), (x + dx + 2, y - 14 * s), (x + dx, y - 11 * s)], PAPER["shade"], 1.6)
    part(image, ellipse(x, y - 7 * s, 15 * s, 4 * s), BUTTER, None, 1)
    for dx in (-9, -3, 3, 9):
        line(image, [(x + dx * s - 2, y - 8 * s), (x + dx * s + 2, y - 6 * s)], PAPER["base"], 1.6)
    flat(image, ellipse(x + 3, y - 8 * s, 2.4, 1.2), GREEN["shade"])
    part(image, polygon([(x - 15 * s, y - 6 * s), (x + 15 * s, y - 6 * s), (x + 9 * s, y + 4 * s), (x - 9 * s, y + 4 * s)]), BLUE, None, 2)


def bag(image, x, y, tone, s=1.0):
    part(image, minus(ellipse(x, y - 14 * s, 5 * s, 6 * s), ellipse(x, y - 14 * s, 3 * s, 4 * s)), tone, None, 1)
    part(image, polygon([(x - 9 * s, y - 14 * s), (x + 9 * s, y - 14 * s), (x + 10 * s, y), (x - 10 * s, y)]), tone, None, 2)
    flat(image, star(x, y - 7 * s, 3.4 * s), PAPER["base"])


def bat(image, x, y):
    line(image, [(x, y), (x - 9, y - 27)], WOOD["line"], 7.4)
    line(image, [(x, y), (x - 9, y - 27)], WOOD["base"], 5)
    line(image, [(x + 2, y + 5), (x, y - 1)], WOOD["line"], 4)


def ball(image, x, y, r=6):
    part(image, ellipse(x, y, r, r), PAPER, None, 2)
    for side in (-1, 1):
        flat(image, ellipse(x + side * r * 0.62, y, 0.9, r * 0.55), RED["base"])


def balloon(image, x, y, tone, to):
    line(image, [(x, y + 9), to], INK["base"], 1.2)
    part(image, ellipse(x, y, 8.4, 10), tone, (x - 3, y - 4, 2, 3), 2)


def lantern(image, x, y):
    line(image, [(x, y - 18), (x, y - 10)], WOOD["line"], 2)
    part(image, ellipse(x, y, 8, 10, 0, 3), RED, (x - 2.6, y - 4, 2, 3), 2)
    flat(image, ellipse(x, y, 3.6, 5), BUTTER["base"])
    for dy in (-10, 10):
        part(image, polygon([(x - 5, y + dy - 1), (x + 5, y + dy - 1), (x + 5, y + dy + 1), (x - 5, y + dy + 1)]), GOLD, None, 1)


def planet(image, x, y, r=8):
    part(image, ellipse(x, y, r, r), ORANGE, (x - 3, y - 3, 2.6, 2), 2)
    part(image, minus(ellipse(x, y, r * 1.8, r * 0.52, -16), ellipse(x, y - 1.6, r * 1.3, r * 0.3, -16)), BUTTER, None, 1)


def goggles(image, x, y, gap=10, r=7):
    line(image, [(x - gap - r - 12, y + 1), (x + gap + r + 12, y + 1)], INK["base"], 3)
    for side in (-1, 1):
        part(image, ellipse(x + side * gap, y, r, r * 0.8), STEEL, None, 1)
        flat(image, ellipse(x + side * gap, y, r * 0.66, r * 0.5), RIVER)
        flat(image, ellipse(x + side * gap - 1.6, y - 1.2, 1.4, 1), PAPER["base"])


def map_sheet(image, x, y):
    part(image, polygon([(x - 13, y - 8), (x - 4, y - 6), (x + 4, y - 8), (x + 13, y - 6), (x + 13, y + 8), (x + 4, y + 6), (x - 4, y + 8), (x - 13, y + 6)]), PAPER, None, 1)
    flat(image, polygon([(x - 11, y - 5), (x - 5, y - 4), (x - 5, y + 5), (x - 11, y + 4)]), HILL)
    flat(image, polygon([(x + 5, y - 5), (x + 11, y - 4), (x + 11, y + 5), (x + 5, y + 4)]), SKY)
    line(image, [(x - 8, y + 2), (x - 1, y - 1), (x + 7, y + 1)], RED["base"], 1.4)


def cape(image, tone, half=26):
    behind(image, lambda back: part(back, polygon([(50, 80), (78, 80), (64 + half, 98), (64 + half + 6, 112), (64 - half - 6, 112), (64 - half, 98)]), tone, None, 4))


# ── 꿈씨패밀리 옷차림 ──

def kkumsuni_bread(image):
    # 리본과 별이 보이게 모자를 조금 작게 가운데에 씌웁니다.
    baker_hat(image, 67, 38, 0.92)
    loaf(image, 64, 97, 1.25)
    hand_of(image, "kkumsuni", (47, 98), (81, 98))


def twins_bread(image):
    # 위의 꿈별이가 소보로빵을 모자처럼 썼습니다.
    part(image, ellipse(64, 23, 23, 10, 0, 2.3), BUN, (56, 17, 7, 2.4), 3)
    for x, y in ((50, 23), (57, 19), (65, 24), (72, 18), (78, 24), (61, 15), (69, 28)):
        flat(image, ellipse(x, y, 1.8, 1.3), BUN["light"])
        flat(image, ellipse(x + 1.4, y + 1.4, 1.2, 0.8), BUN["shade"])
    loaf(image, 26, 106, 1.0, -8)
    loaf(image, 102, 106, 1.0, 8)


def without_crown(image, tone, star_tone, robe, lining):
    """왕관 대신 다른 모자를 쓰도록 망토만 두른 모습으로 되돌립니다."""
    mustache = image.crop((50, 66, 79, 80))
    image.paste(with_cape(recolored(tone, star_tone), robe, lining))
    image.paste(mustache, (50, 66))


def geumdori_sport(image):
    without_crown(image, GEUMDORI, VIOLET_STAR, ROSE, ROSE)
    cap(image, 64, 39, NAVY, 1.02, lambda x, y: part(image, star(x, y, 5), ORANGE, None, 1))
    for x, tone in ((38, ORANGE), (90, NAVY)):
        side = -1 if x < 64 else 1
        line(image, [(x, 98), (x + side * 11, 74)], tone["line"], 8)
        line(image, [(x, 98), (x + side * 11, 74)], tone["base"], 5.6)
        line(image, [(x + side * 1.5, 92), (x + side * 9, 76)], tone["light"], 1.4)
    hand_of(image, "geumdori", (40, 97), (88, 97))


def geumdori_downtown(image):
    # 챙이 넓은 갓과 부채입니다.
    without_crown(image, GEUMDORI, VIOLET_STAR, ROSE, ROSE)
    part(image, polygon([(52, 40), (54, 19), (74, 19), (76, 40)]), INK, (60, 24, 3, 4), 2)
    part(image, ellipse(64, 41, 36, 4.6), INK, (54, 39.6, 12, 1), 1)
    for side in (-1, 1):
        for i in range(6):
            flat(image, ellipse(64 + side * (31 - i * 1.4), 47 + i * 5.4, 1.5, 1.5), GOLD["base"] if i % 2 else RED["base"])
    fan = [(92, 98)] + [(92 + 23 * math.cos(math.radians(a)), 98 + 23 * math.sin(math.radians(a))) for a in range(-108, 1, 12)]
    part(image, polygon(fan), PAPER, None, 2)
    for a in range(-96, 0, 16):
        line(image, [(92, 98), (92 + 21 * math.cos(math.radians(a)), 98 + 21 * math.sin(math.radians(a)))], PAPER["shade"], 1)
    flat(image, ellipse(103, 85, 4, 4), RED["base"])
    hand_of(image, "geumdori", (90, 98))


def eunsuni_food(image):
    # 머릿수건과 칼국수 그릇입니다.
    without_crown(image, SILVER, PINK_STAR, AZURE, INDIGO)
    part(image, polygon([(40, 45), (46, 36), (64, 32), (82, 36), (88, 45), (76, 42), (64, 41), (52, 42)]), RED, None, 2)
    for x, y in ((50, 40), (58, 36), (67, 37), (76, 39)):
        flat(image, ellipse(x, y, 1.3, 1.3), PAPER["base"])
    bowl(image, 64, 102, 1.06)
    hand_of(image, "eunsuni", (47, 100), (81, 100))


def eunsuni_downtown(image):
    # 족두리와 저고리, 복주머니입니다.
    without_crown(image, SILVER, PINK_STAR, AZURE, INDIGO)
    part(image, polygon([(52, 41), (54, 27), (74, 27), (76, 41)]), INK, (59, 30, 4, 1.6), 2)
    part(image, ellipse(64, 27, 10, 3), RED, None, 1)
    for x, tone in ((57, RED), (64, GOLD), (71, GREEN)):
        flat(image, ellipse(x, 35, 2.4, 2.4), tone["base"])
    part(image, polygon([(50, 84), (64, 89), (78, 84), (82, 100), (46, 100)]), PINK, None, 2)
    line(image, [(55, 85), (65, 94), (73, 85)], PAPER["base"], 3)
    line(image, [(64, 93), (60, 106)], RED["base"], 3)
    line(image, [(65, 93), (68, 104)], RED["shade"], 3)
    part(image, union(ellipse(93, 103, 8, 7.4), polygon([(88, 94), (98, 94), (96, 100), (90, 100)])), GOLD, (90, 100, 2, 2), 2)
    line(image, [(88, 97), (98, 97)], RED["base"], 1.8)


def kkumbichi_science(image):
    goggles(image, 64, 42, 10, 8)
    flask(image, 38, 113, STEM)
    flask(image, 91, 113, PINK)


def kkumbichi_mobility(image):
    helmet(image, 64, 40, GREEN, 1.0)
    # 가슴에 두른 안전띠와 타슈 바구니의 깃발입니다.
    line(image, [(53, 88), (75, 104)], ORANGE["shade"], 5)
    line(image, [(53, 88), (75, 104)], BUTTER["light"], 2)
    line(image, [(88, 113), (88, 76)], WOOD["line"], 2.6)
    part(image, polygon([(89, 76), (107, 81), (89, 88)]), GREEN, None, 1)


def kkumgyeol_nature(image):
    flower_crown(image, ((40, 46), (48, 39), (57, 35.5), (66, 34.5), (75, 36.5), (84, 41), (91, 48)), 5)
    # 무릎에 앉은 새싹 화분입니다.
    leaf(image, 60, 85, 35, STEM, 1.2)
    leaf(image, 69, 84, -35, STEM, 1.2)
    line(image, [(64.5, 95), (64.5, 86)], STEM["shade"], 2)
    part(image, polygon([(55, 93), (74, 93), (71, 105), (58, 105)]), CLAY, None, 2)


def kkumgyeol_culture(image):
    beret(image, VIOLET)
    # 펼친 책입니다.
    part(image, polygon([(45, 91), (64, 95), (83, 91), (83, 105), (64, 109), (45, 105)]), BLUE, None, 1)
    for side in (-1, 1):
        part(image, polygon([(64 + side, 93), (64 + side * 17, 89), (64 + side * 17, 102), (64 + side, 106)]), PAPER, None, 1)
        for row in range(3):
            line(image, [(64 + side * 4, 95.5 + row * 3.2), (64 + side * 14, 93.2 + row * 3.2)], PAPER["shade"], 1)


def kkumnuri_mobility(image):
    helmet(image, 64, 39, ORANGE, 1.08)
    goggles(image, 64, 44, 9, 6)


def kkumnuri_festival(image):
    balloon(image, 22, 28, RED, (39, 86))
    balloon(image, 108, 30, BLUE, (89, 86))
    party_hat(image, 64, 32, VIOLET, 0.95)


def twins_sport(image):
    cap(image, 64, 29, ORANGE, 0.96, lambda x, y: part(image, star(x, y, 4.4), PAPER, None, 1))
    ball(image, 24, 107)
    bat(image, 106, 107)


def kkumdongi_culture(image):
    beret(image_shift(image, 8, 24), BERET)
    palette(image_shift(image, -4, 13))


def kkumdongi_hotspring(image):
    towel(image, 76, 57, 1.25)
    # 온천물에 몸을 담갔습니다.
    water = tones("#e0f8ff", "#a5dff0", "#7cc3dc", "#4b8dab", "#a5dff0", "#a5dff0")
    part(image, ellipse(64, 111, 57, 6.6, 0, 3), water, (48, 108, 16, 1.4), 2)
    for x, y in ((22, 73), (112, 66), (17, 58)):
        line(image, [(x, y), (x + 3, y - 4), (x, y - 8), (x + 3, y - 12)], GLASS["shade"], 2)


def mongmong_nature(image):
    flower_crown(image, ((38, 61), (47, 57), (57, 55), (67, 54.5), (77, 55.5), (87, 58), (95, 63)), 5)
    # 네잎클로버를 물어다 놓았습니다.
    line(image, [(110, 113), (108, 102)], STEM["shade"], 2)
    for dx, dy in ((-4, -4), (4, -4), (-4, 4), (4, 4)):
        part(image, ellipse(108 + dx, 98 + dy, 4, 4), STEM, None, 1)


def mongmong_festival(image):
    party_hat(image, 65, 54, PINK, 1.0)
    # 목에 두른 색색의 깃발 장식입니다.
    line(image, [(33, 93), (50, 98), (72, 99), (96, 93)], INK["base"], 1.4)
    for i, (x, y) in enumerate(((39, 95), (49, 98), (60, 99), (71, 99), (82, 97), (91, 95))):
        flat(image, polygon([(x - 4, y), (x + 4, y), (x, y + 8)]), (RED, BUTTER, GREEN, PAPER)[i % 4]["base"])


def nebeu_science(image):
    # 우주에서 가져온 행성과 연구원 이름표입니다.
    goggles(image, 64, 45, 9, 6.4)
    planet(image, 108, 45, 9)
    part(image, polygon([(57, 82), (71, 82), (71, 92), (57, 92)]), PAPER, None, 1)
    flat(image, star(64.5, 86.5, 3.4), VIOLET["base"])


def nebeu_hotspring(image):
    towel(image, 52, 41, 1.0)
    # 노란 오리와 함께합니다.
    part(image, ellipse(64, 95, 10, 6.4), BUTTER, None, 2)
    part(image, ellipse(69, 86, 5.6, 5.4), BUTTER, (67, 84, 1.6, 1.4), 1)
    part(image, polygon([(74, 85), (79, 86.6), (74, 88.4)]), ORANGE, None, 1)
    flat(image, ellipse(70.5, 85, 0.9, 1.1), INK["line"])


def doreu_food(image):
    baker_hat(image, 60, 36, 0.98)
    # 프라이팬에 달걀을 부칩니다.
    line(image, [(82, 98), (95, 98)], INK["line"], 5)
    part(image, ellipse(106, 97, 14, 5.4), INK, None, 2)
    part(image, ellipse(105, 94.6, 9, 3.4), PAPER, None, 1)
    flat(image, ellipse(105, 94, 3.2, 1.8), ORANGE["base"])


def doreu_market(image):
    straw_hat(image, 63, 36, RED, 0.9)
    bag(image, 41, 113, PINK, 1.0)
    bag(image, 88, 113, MINT, 1.0)


def kkumsuni_market(image):
    straw_hat(image, 66, 40, PINK, 0.88)
    basket(image, 30, 113, ((-6, 1, RED), (6, 1, BUTTER), (0, -3, STEM)))
    hand_of(image, "kkumsuni", (41, 97))


def hand_of(image, name, *spots):
    tone = CHARACTERS[name][1]
    for x, y in spots:
        part(image, ellipse(x, y, 4.4, 4), tone, None, 1)


class image_shift:
    """소품 함수를 그대로 쓰되 (dx, dy)만큼 옮겨 얹게 하는 얇은 덮개입니다."""

    def __init__(self, image, dx, dy):
        self._image, self._dx, self._dy = image, dx, dy
        self.size = image.size

    def getchannel(self, name):
        moved = Image.new("L", self.size)
        moved.paste(self._image.getchannel(name), (-self._dx, -self._dy))
        return moved

    def paste(self, color, box, mask):
        moved = Image.new("L", self.size)
        moved.paste(mask, (self._dx, self._dy))
        self._image.paste(color, box, moved)


# ── 특별 꿈돌이 ──

def donggu(image):
    # 대전역 역무원 모자와 기차입니다.
    part(image, polygon([(44, 40), (42, 29), (52, 24), (76, 24), (86, 29), (84, 40)]), NAVY, (56, 28, 8, 2), 3)
    part(image, polygon([(43, 36), (85, 36), (85, 41), (43, 41)]), GOLD, None, 1)
    part(image, ellipse(64, 43, 22, 3.4), INK, None, 1)
    part(image, star(64, 31, 4.6), GOLD, None, 1)
    part(image, polygon([(86, 99), (96, 91), (124, 91), (124, 109), (84, 109)]), BLUE, None, 3)
    flat(image, polygon([(84, 103), (124, 103), (124, 106), (84, 106)]), PAPER["base"])
    for x in (100, 108, 116):
        flat(image, polygon([(x, 94), (x + 5, 94), (x + 5, 99), (x, 99)]), SKY)
    flat(image, polygon([(89, 99), (96, 94), (97, 99)]), SKY)
    for x in (93, 104, 115):
        part(image, ellipse(x, 111, 2.8, 2.8), INK, None, 1)


def junggu(image):
    # 보문산에 오르는 등산 차림입니다.
    behind(image, lambda back: part(back, ellipse(64, 92, 27, 16, 0, 3), ORANGE, None, 3))
    straw_hat(image, 65, 41, GREEN, 0.86)
    for side in (-1, 1):
        line(image, [(64 + side * 12, 84), (64 + side * 13, 99)], ORANGE["shade"], 4)
    line(image, [(94, 113), (91, 72)], WOOD["line"], 4)
    line(image, [(94, 113), (91, 72)], WOOD["base"], 1.8)
    hand(image, 91, 97)


def tree(image, x, y, s=1.0):
    line(image, [(x, y), (x, y - 16 * s)], WOOD["line"], 5 * s)
    line(image, [(x, y), (x, y - 16 * s)], WOOD["base"], 2.6 * s)
    for i, half in enumerate((13, 11, 8)):
        top = y - (12 + i * 11) * s
        part(image, polygon([(x, top - 17 * s), (x + half * s, top), (x - half * s, top)]), GREEN, None, 3)


def seogu(image):
    # 장태산의 메타세쿼이아 숲입니다.
    def woods(back):
        tree(back, 106, 113, 1.25)
        tree(back, 22, 113, 0.95)
    behind(image, woods)
    scarf(image, RED)
    beanie_top = STEM
    leaf(image, 74, 36, -30, beanie_top, 1.3)
    leaf(image, 81, 41, 10, beanie_top, 1.1)


def yuseong(image):
    # 엑스포과학공원의 한빛탑입니다.
    def tower(back):
        part(back, polygon([(104, 113), (107, 70), (109, 30), (111, 70), (116, 113)]), PAPER, None, 2)
        part(back, ellipse(109.5, 68, 12, 4.4), RED, None, 2)
        part(back, ellipse(109.5, 62, 8, 3), BLUE, None, 1)
        flat(back, polygon([(107, 90), (112, 90), (112, 112), (106, 112)]), PAPER["shade"])
    behind(image, tower)
    goggles(image, 64, 44, 10, 7)
    # 팔 옆까지 덮어, 손을 드는 표정에서 망토가 잘려 보이지 않게 합니다.
    cape(image, BLUE, 31)
    part(image, union(ellipse(56, 84, 9, 3.2, 14), ellipse(72, 84, 9, 3.2, -14)), BLUE, None, 1)
    part(image, star(64, 86, 4.6), GOLD, None, 1)


def daedeok(image):
    # 계족산 황톳길을 맨발로 걸어 발에 황토가 묻었습니다.
    for x in (53, 75):
        flat(image, ellipse(x, 110, 11, 4.4), CLAY["base"], image.getchannel("A"))
        flat(image, ellipse(x - 3, 108, 3, 1), CLAY["light"], image.getchannel("A"))
    for x, y, r in ((29, 111, 7), (101, 112, 8), (112, 110, 4)):
        part(image, ellipse(x, y, r, 2.4), CLAY, None, 1)
    # 닭의 발을 닮은 산이라 닭 볏 모자를 썼습니다.
    part(image, union(ellipse(56, 30, 5.6, 7), ellipse(65, 26, 6, 8.4), ellipse(74, 30, 5.6, 7)), RED, (63, 21, 2, 2), 2)
    part(image, minus(ellipse(64, 44, 27, 11), polygon([(0, 44), (128, 44), (128, 128), (0, 128)])), PAPER, None, 2)
    part(image, ellipse(64, 44, 28, 2.8, 0, 3), PAPER, None, 1)
    part(image, polygon([(60, 39), (68, 39), (64, 45)]), ORANGE, None, 1)


def spring(image):
    line(image, [(97, 113), (94, 92), (101, 70), (113, 57)], WOOD["line"], 3.4)
    line(image, [(101, 72), (91, 62)], WOOD["line"], 2.6)
    for x, y, r in ((113, 55, 6), (104, 64, 5.4), (91, 60, 6), (109, 73, 5), (97, 75, 4.6)):
        daisy(image, x, y, PINK, r)
    flower_crown(image, ((44, 46), (54, 40), (64, 38), (74, 40), (84, 46)), 5)
    for x, y in ((24, 66), (31, 84), (22, 100), (116, 94)):
        flat(image, ellipse(x, y, 2.4, 1.5, 30), PINK["base"])
    hand(image, 94, 97)


def summer(image):
    # 물안경과 줄무늬 튜브입니다.
    goggles(image, 64, 44, 10, 7.4)
    ring = minus(ellipse(64, 98, 35, 11), ellipse(64, 95, 21, 4.4))
    front = minus(ring, polygon([(0, 0), (128, 0), (128, 93), (0, 93)]))
    part(image, front, PAPER, None, 3)
    for x, turn in ((33, 24), (49, 8), (79, -8), (95, -24)):
        flat(image, ellipse(x, 102, 5, 12, turn), RED["base"], front)
    for x, y in ((20, 84), (110, 82), (115, 92)):
        part(image, ellipse(x, y, 2.6, 3.2), BLUE, None, 1)


def maple(image, x, y, tone, s=1.0):
    points = []
    for i in range(10):
        r, a = (8 if i % 2 == 0 else 3.6) * s, math.radians(36 * i - 90)
        points.append((x + r * math.cos(a), y + r * math.sin(a)))
    line(image, [(x, y), (x + 1, y + 11 * s)], tone["line"], 1.8)
    part(image, polygon(points), tone, None, 2)


def autumn(image):
    beret(image, CLAY)
    scarf(image, ORANGE)
    maple(image, 98, 84, RED, 1.25)
    maple(image, 28, 106, ORANGE, 1.0)
    maple(image, 110, 107, BUTTER, 0.9)
    hand(image, 92, 97)


def winter(image):
    beanie(image, 64, 43, BLUE, 1.06)
    scarf(image, RED)
    # 옆에 세운 눈사람입니다.
    part(image, ellipse(106, 103, 12, 10.4), PAPER, None, 3)
    part(image, ellipse(106, 86, 8.6, 8), PAPER, None, 2)
    for x in (103, 109):
        flat(image, ellipse(x, 85, 1.1, 1.3), INK["line"])
    part(image, polygon([(105, 88), (112, 89), (105, 90.4)]), ORANGE, None, 1)
    part(image, polygon([(100, 78), (112, 78), (110, 70), (102, 70)]), INK, None, 1)
    for x, y in ((22, 62), (30, 78), (18, 94), (116, 58)):
        flat(image, ellipse(x, y, 1.8, 1.8), GLASS["shade"])


def morning(image):
    # 떠오르는 해와 달리기 머리띠, 물통입니다.
    def sun(back):
        for a in range(0, 360, 30):
            line(back, [(104 + 16 * math.cos(math.radians(a)), 50 + 16 * math.sin(math.radians(a))), (104 + 21 * math.cos(math.radians(a)), 50 + 21 * math.sin(math.radians(a)))], ORANGE["base"], 3)
        part(back, ellipse(104, 50, 13, 13), BUTTER, (100, 45, 3, 2.6), 3)
    behind(image, sun)
    band = minus(ellipse(64, 60, 31, 24), union(ellipse(64, 65, 34, 23), polygon([(0, 62), (128, 62), (128, 128), (0, 128)])))
    part(image, band, RED, None, 1)
    part(image, polygon([(28, 86), (38, 86), (39, 104), (27, 104)]), MINT, None, 2)
    part(image, polygon([(30, 81), (36, 81), (36, 86), (30, 86)]), NAVY, None, 1)
    hand(image, 41, 97)


def night(image):
    # 밤 모자와 등불, 초승달입니다.
    part(image, polygon([(38, 46), (44, 33), (60, 24), (80, 24), (98, 33), (108, 47), (100, 48), (88, 41), (90, 46)]), VIOLET, (62, 29, 8, 2.4), 3)
    part(image, ellipse(64, 45, 28, 3.8, 0, 3), PAPER, None, 1)
    part(image, ellipse(105, 50, 5, 5), PAPER, None, 1)
    for x, y in ((56, 34), (72, 30), (80, 38)):
        flat(image, star(x, y, 3), BUTTER["base"])
    part(image, minus(ellipse(22, 58, 10, 10), ellipse(27, 55, 9, 9)), BUTTER, None, 1)
    lantern(image, 99, 98)
    hand(image, 94, 84)


def explorer_1(image):
    straw_hat(image, 64, 41, WICKER, 0.94)
    # 목에 건 쌍안경입니다.
    line(image, [(52, 82), (57, 92)], INK["base"], 1.8)
    line(image, [(76, 82), (71, 92)], INK["base"], 1.8)
    for side in (-1, 1):
        part(image, ellipse(64 + side * 6, 96, 5.4, 6.4), INK, None, 2)
        flat(image, ellipse(64 + side * 6, 98, 2.8, 2.8), RIVER)


def explorer_2(image):
    behind(image, lambda back: part(back, ellipse(64, 91, 28, 18, 0, 3), CLAY, None, 3))
    straw_hat(image, 64, 41, RED, 0.94)
    for side in (-1, 1):
        line(image, [(64 + side * 13, 84), (64 + side * 14, 94)], CLAY["shade"], 4)
    scarf(image, RED, 83, 64, 15)
    map_sheet(image, 64, 99)
    hand(image, 50, 100)
    hand(image, 78, 100)


def explorer_3(image):
    # 별 왕관과 망토, 대전 지도를 완성한 별 지팡이입니다.
    cape(image, VIOLET, 31)
    part(image, polygon([(45, 42), (42, 24), (53, 32), (64, 19), (75, 32), (86, 24), (83, 42)]), GOLD, (54, 36, 6, 1.6), 2)
    for x, tone in ((53, RED), (64, BLUE), (75, GREEN)):
        flat(image, ellipse(x, 37, 2.4, 2.4), tone["base"])
    part(image, union(ellipse(56, 84, 9, 3.2, 14), ellipse(72, 84, 9, 3.2, -14)), PAPER, None, 1)
    line(image, [(96, 113), (96, 72)], GOLD["line"], 4)
    line(image, [(96, 113), (96, 72)], GOLD["base"], 1.8)
    part(image, star(96, 64, 12), GOLD, (93, 61, 3, 2), 2)
    hand(image, 94, 97)


def quiz(image):
    # 학사모와 물음표 팻말입니다.
    part(image, polygon([(47, 35), (81, 35), (80, 45), (48, 45)]), INK, None, 2)
    part(image, polygon([(64, 21), (97, 31), (64, 41), (31, 31)]), INK, (58, 28, 8, 2), 2)
    line(image, [(64, 31), (88, 35), (89, 47)], GOLD["base"], 1.8)
    part(image, ellipse(89, 50, 2.4, 4), GOLD, None, 1)
    line(image, [(101, 113), (101, 88)], WOOD["line"], 3.4)
    part(image, ellipse(103, 75, 14, 14), BUTTER, None, 2)
    for dots in (((98, 71), (100, 68), (104, 67.4), (107.6, 70), (106.6, 74), (103, 76), (103, 79)),):
        line(image, dots, RED["shade"], 3)
    flat(image, ellipse(103, 83, 1.9, 1.9), RED["shade"])
    hand(image, 96, 98)


def walk(image):
    # 이정표와 운동화입니다.
    cap(image, 64, 42, MINT, 0.98)
    line(image, [(107, 113), (107, 66)], WOOD["line"], 4.6)
    line(image, [(107, 113), (107, 66)], WOOD["base"], 2)
    part(image, polygon([(96, 68), (117, 68), (123, 73), (117, 78), (96, 78)]), BUTTER, None, 1)
    part(image, polygon([(118, 82), (99, 82), (93, 87), (99, 92), (118, 92)]), PINK, None, 1)
    for side in (-1, 1):
        x = 64 + side * 11
        part(image, ellipse(x + side * 1, 109, 11, 5, 0, 3), RED, None, 2)
        flat(image, polygon([(x - 9 + side, 111.5), (x + 9 + side, 111.5), (x + 9 + side, 114), (x - 9 + side, 114)]), PAPER["base"])
        for dx in (-3, 1):
            line(image, [(x + dx, 105.5), (x + dx + 3, 107)], PAPER["base"], 1.2)


FAMILY_OUTFITS = {
    "kkumbichi_science": kkumbichi_science, "nebeu_science": nebeu_science,
    "kkumsuni_bread": kkumsuni_bread, "twins_bread": twins_bread,
    "eunsuni_food": eunsuni_food, "doreu_food": doreu_food,
    "kkumgyeol_nature": kkumgyeol_nature, "mongmong_nature": mongmong_nature,
    "geumdori_sport": geumdori_sport, "twins_sport": twins_sport,
    "eunsuni_downtown": eunsuni_downtown, "geumdori_downtown": geumdori_downtown,
    "kkumdongi_culture": kkumdongi_culture, "kkumgyeol_culture": kkumgyeol_culture,
    "doreu_market": doreu_market, "kkumsuni_market": kkumsuni_market,
    "kkumnuri_mobility": kkumnuri_mobility, "kkumbichi_mobility": kkumbichi_mobility,
    "kkumdongi_hotspring": kkumdongi_hotspring, "nebeu_hotspring": nebeu_hotspring,
    "mongmong_festival": mongmong_festival, "kkumnuri_festival": kkumnuri_festival,
}
SPECIALS = {
    "donggu_lv1": donggu, "junggu_lv1": junggu, "seogu_lv1": seogu, "yuseong_lv1": yuseong, "daedeok_lv1": daedeok,
    "spring_lv1": spring, "summer_lv1": summer, "autumn_lv1": autumn, "winter_lv1": winter,
    "morning_lv1": morning, "night_lv1": night, "quiz_lv1": quiz, "walk_lv1": walk,
    "explorer_lv1": explorer_1, "explorer_lv2": explorer_2, "explorer_lv3": explorer_3,
}


def save(name, face, eyes):
    face.save(OUT / f"face/{name}.png", optimize=True)
    frames = [draw_eyes(face, rows, eyes) for rows in (EYE_ROWS, HALF_ROWS, BLINK_ROWS)]
    for size in (128, 1024):
        scaled = [f if size == SIZE else f.resize((size, size), Image.NEAREST) for f in frames]
        scaled[0].save(OUT / f"{name}_{size}.png", optimize=True)
        save_gif(scaled, OUT / f"{name}_{size}.gif")


def build_outfit(name):
    member = name.split("_")[0]
    face = Image.open(OUT / f"face/family_{member}.png").convert("RGBA")
    FAMILY_OUTFITS[name](face)
    save(f"family_{name}", face, CHARACTERS[member][0]()[1].get("eyes", EYES))


def build_special(name):
    face = Image.open(OUT / "face/default-1.png").convert("RGBA")
    SPECIALS[name](face)
    save(name, face, EYES)


def main():
    with Pool() as pool:
        pool.map(build_outfit, FAMILY_OUTFITS)
        pool.map(build_special, SPECIALS)
    print(len(FAMILY_OUTFITS), "family outfits,", len(SPECIALS), "special ggumdori")


if __name__ == "__main__":
    main()
