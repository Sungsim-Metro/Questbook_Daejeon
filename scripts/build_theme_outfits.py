"""자연·문화·게임 꿈돌이 9종을 다른 도감 꿈돌이와 같은 몸으로 그리는 스크립트입니다.

이 테마들은 기본 꿈돌이의 바탕 그림 위에 소품만 새로 얹습니다.
옛 이름의 그림(<분류>-<단계>.png)도 같은 단계의 새 그림으로 덮어, 예전 주소를 쓰는 화면에서도 같은 모습이 나오게 합니다.

실행:  python3 scripts/build_theme_outfits.py        (Pillow 필요, build_ggumdori_faces.py 를 먼저 실행)
결과:  apps/user-web/public/assets/ggumdori/ 의 face/<테마>_lv<단계>.png, <테마>_lv<단계>_{128,1024}.{png,gif}, <옛 이름>-<단계>.png
        apps/user-web/public/assets/badge/ 의 badge_game_{locked,lv1,lv2,lv3}_64.png
"""
import math
import shutil

from PIL import Image

from build_family_characters import ZOOM, draw_eyes, ellipse, fill, flat, minus, part, polygon, shape, tones, union
from build_ggumdori_faces import BLINK_ROWS, EYE_ROWS, EYES, HALF_ROWS, OUT, SIZE, rgb, save_gif

BODY = tones("#ffd9b0", "#ffc897", "#ffae7d", "#94564c", "#ffa494", "#ff8a86")
STEM = tones("#c5e8a0", "#93cf7c", "#66ad62", "#40704a", "#93cf7c", "#93cf7c")
RED = tones("#ffb0a8", "#f9807f", "#dc5a68", "#8a3a4c", "#f9807f", "#f9807f")
PINK = tones("#ffe0ea", "#ffb3cb", "#f088aa", "#96506e", "#ffb3cb", "#ffb3cb")
BUTTER = tones("#fff8c4", "#ffe58a", "#f3c65c", "#94702f", "#ffe58a", "#ffe58a")
WICKER = tones("#f0cf9c", "#d9a970", "#b9834f", "#7a5238", "#d9a970", "#d9a970")
PAPER = tones("#ffffff", "#fdf6ee", "#e6d8d2", "#8a6a78", "#fdf6ee", "#fdf6ee")
BERET = tones("#ff9da0", "#e8606e", "#c24560", "#74304a", "#e8606e", "#e8606e")
WOOD = tones("#e2b88c", "#c18f63", "#9c6c48", "#643f34", "#c18f63", "#c18f63")
SKY, HILL, RIVER = rgb("#bfe4fb"), rgb("#8fd08a"), rgb("#8dbdf0")

# 옛 이름의 그림을 대신할 테마입니다.
LEGACY = {
    "science": "science", "bread": "bread", "noodle": "food", "nature": "nature", "sport": "baseball", "heritage": "history",
    "culture": "culture", "market": "shopping", "tashu": "tashu", "festival": "festival",
}


def line(image, points, color, width=2):
    fill(image, shape(lambda d: d.line([(x * ZOOM, y * ZOOM) for x, y in points], fill=255, width=int(width * ZOOM), joint="curve")), color)


def hand(image, x, y):
    """소품을 쥔 손입니다. 팔 끝을 소품 앞에 한 번 더 그립니다."""
    part(image, ellipse(x, y, 4.4, 4), BODY, None, 1)


def leaf(image, x, y, turn, tone=STEM, size=1.0):
    part(image, ellipse(x, y, 5.6 * size, 2.7 * size, turn), tone, None, 1)


def tulip(image, x, y, tone):
    part(image, polygon([(x - 6, y - 5), (x - 3, y - 2), (x, y - 7), (x + 3, y - 2), (x + 6, y - 5), (x + 5, y + 3), (x, y + 6), (x - 5, y + 3)]), tone, (x - 2, y, 1.6, 2), 2)


def rose(image, x, y, tone, r=6):
    part(image, ellipse(x, y, r, r - 0.4), tone, (x - 2, y - 2.4, 2.4, 1.6), 2)
    flat(image, minus(ellipse(x, y + 0.4, r * 0.52, r * 0.46), ellipse(x - 0.6, y - 0.4, r * 0.3, r * 0.24)), tone["shade"])


def daisy(image, x, y, tone, r=5):
    petals = union(*(ellipse(x + math.cos(a) * r * 0.6, y + math.sin(a) * r * 0.6, r * 0.5, r * 0.5) for a in (math.tau * i / 5 - math.pi / 2 for i in range(5))))
    part(image, petals, tone, None, 1)
    flat(image, ellipse(x, y, r * 0.36, r * 0.36), BUTTER["shade"])


def basket(image, x, y, flowers=()):
    """바닥에 놓인 바구니입니다. x 는 가운데, y 는 바닥입니다."""
    part(image, minus(ellipse(x, y - 13, 11, 12), ellipse(x, y - 13, 8.6, 9.6)), WICKER, None, 1)
    for dx, dy, tone in flowers:
        daisy(image, x + dx, y - 14 + dy, tone)
    part(image, polygon([(x - 13, y - 13), (x + 13, y - 13), (x + 10, y), (x - 10, y)]), WICKER, None, 2)
    for row in range(3):
        for col in range(5):
            flat(image, ellipse(x - 9 + col * 4.6 + (row % 2) * 2, y - 10 + row * 3.4, 1.2, 0.9), WICKER["shade"])


def nature_1(image):
    line(image, [(98, 113), (95, 100), (94, 76)], STEM["line"], 3)
    line(image, [(98, 113), (95, 100), (94, 76)], STEM["shade"], 1.4)
    leaf(image, 100, 88, -38)
    tulip(image, 94, 72, PINK)
    hand(image, 93, 97)


def nature_2(image):
    # 귀 옆에 꽂은 꽃과 꽃바구니입니다.
    leaf(image, 87, 37, 40)
    daisy(image, 81, 39, PAPER, 7)
    basket(image, 26, 113, ((-7, 0, PINK), (7, 0, BUTTER), (0, -3, PAPER)))
    nature_1(image)


def nature_3(image):
    gold = tones("#fffbd0", "#ffe27a", "#eebb4c", "#8d6828", "#ffe27a", "#ffe27a")
    # 이마를 두르는 금빛 월계관입니다. 가운데를 비우고 양쪽에서 위로 올라갑니다.
    for side in (-1, 1):
        for i in range(5):
            angle = math.radians(12 + i * 14)
            x, y = 64 + side * 31 * math.sin(angle), 59 - 20 * math.cos(angle)
            leaf(image, x, y - 3, side * (20 + i * 14) + 180, gold, 1.05)
            leaf(image, x + side * 1.5, y + 3, side * (-30 + i * 12), gold, 0.9)
    # 두 손으로 안은 꽃다발입니다.
    part(image, polygon([(46, 92), (82, 92), (68, 113), (60, 113)]), PAPER, None, 3)
    for x, y, turn in ((43, 92, 30), (85, 92, -30), (52, 82, 60), (77, 82, -60)):
        leaf(image, x, y, turn)
    for x, y, tone in ((49, 91, RED), (79, 91, RED), (57, 86, PINK), (71, 86, BUTTER), (64, 94, RED)):
        rose(image, x, y, tone, 7)
    part(image, polygon([(56, 103), (64, 106), (56, 109)]), PINK, None, 1)
    part(image, polygon([(72, 103), (64, 106), (72, 109)]), PINK, None, 1)
    hand(image, 47, 99)
    hand(image, 81, 99)


def beret(image, tone):
    part(image, ellipse(68, 33, 25, 9.5, -6), tone, (60, 28, 9, 2.6), 3)
    part(image, ellipse(64, 41, 20, 2.6, -2), tone, None, 1)
    line(image, [(70, 25), (72, 20)], tone["line"], 2.6)


def culture_1(image):
    # 두 손으로 펼쳐 든 책입니다.
    part(image, polygon([(40, 87), (64, 91), (88, 87), (88, 105), (64, 109), (40, 105)]), RED, None, 2)
    part(image, polygon([(43, 85), (63, 89), (63, 105), (43, 102)]), PAPER, None, 1)
    part(image, polygon([(65, 89), (85, 85), (85, 102), (65, 105)]), PAPER, None, 1)
    for row in range(3):
        line(image, [(47, 90.5 + row * 3.6), (59, 92.6 + row * 3.6)], PAPER["shade"], 1.2)
    flat(image, polygon([(69, 92), (81, 90), (81, 98), (69, 100)]), SKY)
    flat(image, polygon([(69, 97), (74, 94), (81, 96), (81, 98), (69, 100)]), HILL)
    hand(image, 40, 97)
    hand(image, 88, 97)


def easel(image):
    for points in ([(104, 78), (94, 113)], [(104, 78), (115, 113)], [(104, 78), (104, 110)]):
        line(image, points, WOOD["line"], 3.4)
        line(image, points, WOOD["base"], 1.6)
    part(image, polygon([(91, 70), (119, 70), (119, 97), (91, 97)]), PAPER, None, 1)
    flat(image, polygon([(93, 72), (117, 72), (117, 95), (93, 95)]), SKY)
    flat(image, polygon([(93, 88), (100, 82), (107, 87), (112, 83), (117, 87), (117, 95), (93, 95)]), HILL)
    flat(image, ellipse(112, 77, 2.4, 2.4), BUTTER["base"])


def palette(image):
    part(image, minus(ellipse(31, 95, 13, 9.5, -12), ellipse(36, 99, 2.2, 1.8)), WOOD, None, 2)
    for x, y, color in ((24, 95, RED["base"]), (28, 90, BUTTER["base"]), (35, 89, STEM["base"]), (27, 100, RIVER)):
        flat(image, ellipse(x, y, 2.4, 2), color)
    hand(image, 41, 96)


def culture_2(image):
    behind = Image.new("RGBA", image.size)
    easel(behind)
    behind.alpha_composite(image)
    image.paste(behind)
    beret(image, BERET)
    palette(image)


def culture_3(image):
    gold = tones("#fffbd0", "#ffe27a", "#eebb4c", "#8d6828", "#ffe27a", "#ffe27a")
    beret(image, gold)
    for side in (-1, 1):
        part(image, polygon([(64, 85), (64 + side * 9, 81), (64 + side * 9, 90)]), gold, None, 1)
    part(image, ellipse(64, 85.5, 2.4, 2.6), gold, None, 1)
    # 금빛 액자 속 엑스포 한빛탑과 갑천입니다.
    part(image, polygon([(90, 72), (124, 72), (124, 110), (90, 110)]), gold, None, 2)
    for x, y in ((92, 74), (122, 74), (92, 108), (122, 108)):
        flat(image, ellipse(x, y, 2, 2), gold["light"])
    flat(image, polygon([(94, 76), (120, 76), (120, 106), (94, 106)]), SKY)
    flat(image, ellipse(100, 81, 2.2, 2.2), BUTTER["base"])
    flat(image, polygon([(94, 99), (102, 93), (112, 96), (120, 92), (120, 106), (94, 106)]), HILL)
    flat(image, polygon([(94, 101), (120, 101), (120, 106), (94, 106)]), RIVER)
    flat(image, polygon([(107, 77), (109, 85), (110, 101), (105, 101), (106, 85)]), PAPER["base"])
    flat(image, ellipse(107.5, 86, 4.6, 2), RED["base"])
    hand(image, 89, 97)


def controller(image, x, y, tone, size=1.0):
    """두 손으로 쥐는 게임 패드입니다."""
    part(image, union(
        ellipse(x - 13 * size, y + 3 * size, 9 * size, 9 * size), ellipse(x + 13 * size, y + 3 * size, 9 * size, 9 * size),
        polygon([(x - 14 * size, y - 6 * size), (x + 14 * size, y - 6 * size), (x + 14 * size, y + 6 * size), (x - 14 * size, y + 6 * size)]),
    ), tone, (x - 12 * size, y - 2 * size, 5, 2), 2)
    flat(image, polygon([(x - 16, y - 1), (x - 8, y - 1), (x - 8, y + 2), (x - 16, y + 2)]), tone["line"])
    flat(image, polygon([(x - 13.5, y - 3.5), (x - 10.5, y - 3.5), (x - 10.5, y + 4.5), (x - 13.5, y + 4.5)]), tone["line"])
    flat(image, ellipse(x + 9, y + 2, 2.2, 2.2), RED["base"])
    flat(image, ellipse(x + 14.5, y - 1, 2.2, 2.2), RIVER)


def headset(image, tone):
    """머리띠와 귀덮개, 입 앞 마이크입니다."""
    # 몸통의 윤곽을 벗어나지 않게 정수리를 따라 두릅니다.
    band = minus(ellipse(64, 62, 34, 32.5), union(ellipse(64, 64, 31, 31), polygon([(0, 62), (128, 62), (128, 128), (0, 128)])))
    part(image, band, tone, (54, 28, 9, 2), 1)
    for side in (-1, 1):
        part(image, ellipse(64 + side * 34, 63, 6.5, 10), tone, (64 + side * 34 - 2, 57, 2, 3), 2)
        flat(image, ellipse(64 + side * 34, 63, 2.6, 5), STEM["base"])
    line(image, [(33, 73), (37, 82), (47, 84)], tone["line"], 2.4)
    part(image, ellipse(49, 84, 3, 2.4), tone, None, 1)


def game_1(image):
    controller(image, 64, 98, tones("#ffffff", "#e9e4fb", "#bdb2e6", "#5c5190", "#e9e4fb", "#e9e4fb"))
    hand(image, 43, 100)
    hand(image, 85, 100)


def game_2(image):
    headset(image, tones("#b3aefc", "#7d74e0", "#5a50b8", "#352d74", "#7d74e0", "#7d74e0"))
    controller(image, 64, 98, tones("#8f97c4", "#5a6296", "#434a78", "#2a2e50", "#5a6296", "#5a6296"))
    hand(image, 43, 100)
    hand(image, 85, 100)


def game_3(image):
    gold = tones("#fffbd0", "#ffe27a", "#eebb4c", "#8d6828", "#ffe27a", "#ffe27a")
    headset(image, gold)
    # 옆에 세운 우승컵입니다.
    part(image, polygon([(99, 106), (117, 106), (120, 113), (96, 113)]), tones("#9a86c8", "#6d5a9e", "#52427e", "#352a58", "#6d5a9e", "#6d5a9e"), None, 1)
    part(image, polygon([(105, 96), (111, 96), (112, 106), (104, 106)]), gold, None, 1)
    for side in (-1, 1):
        part(image, minus(ellipse(108 + side * 11, 83, 6, 6), ellipse(108 + side * 11, 83, 3.4, 3.4)), gold, None, 1)
    part(image, polygon([(96, 74), (120, 74), (119, 87), (112, 97), (104, 97), (97, 87)]), gold, (101, 81, 2, 5), 3)
    flat(image, star_mask(108, 84, 5.5), RED["base"])
    controller(image, 60, 99, gold)
    hand(image, 39, 101)
    hand(image, 81, 101)


def star_mask(cx, cy, r):
    points = []
    for i in range(10):
        radius, angle = r if i % 2 == 0 else r * 0.5, math.radians(36 * i - 90)
        points.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    return polygon(points)


# 게임 뱃지 가운데의 게임 패드입니다. 한 글자가 2px 점입니다.
PAD_ROWS = (
    "...####....####...", "..#LLLL####LLLL#..", ".#LLLLLLLLLLLLLL#.", ".#LL#LLLLLLLLRLL#.", "#LL###LLLLLLRLBLL#", "#LLL#LLLLLLLLBLLL#",
    "#LLLLLLLLLLLLLLLL#", "#LLLLL######LLLLL#", "#LLLL#......#LLLL#", ".#LL#........#LL#.", "..##..........##..",
)


def build_game_badges():
    """타슈 뱃지의 테두리를 그대로 쓰고 가운데 그림만 게임 패드로 바꿉니다."""
    folder = OUT.parent / "badge"
    for state in ("locked", "lv1", "lv2", "lv3"):
        badge = Image.open(folder / f"badge_tashu_{state}_64.png").convert("RGBA")
        is_locked = state == "locked"
        back = badge.getpixel((32, 46))
        for y in range(8, 44):
            for x in range(10, 54):
                if (x - 31.5) ** 2 + (y - 27) ** 2 < 20 ** 2:
                    badge.putpixel((x, y), back)
        mark = rgb("#a9a0c8") if is_locked else rgb("#3d2b6b")
        ink = {"#": mark, "L": back if is_locked else rgb("#c9bdf5"), "R": mark if is_locked else rgb("#ef6f86"), "B": mark if is_locked else rgb("#4f8fe0")}
        for row, dots in enumerate(PAD_ROWS):
            for column, dot in enumerate(dots):
                if dot != ".":
                    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
                        badge.putpixel((14 + column * 2 + dx, 16 + row * 2 + dy), ink[dot])
        badge.save(folder / f"badge_game_{state}_64.png", optimize=True)


OUTFITS = {
    "game_lv1": game_1, "game_lv2": game_2, "game_lv3": game_3,
    "nature_lv1": nature_1, "nature_lv2": nature_2, "nature_lv3": nature_3,
    "culture_lv1": culture_1, "culture_lv2": culture_2, "culture_lv3": culture_3,
}


def main():
    for name, dress in OUTFITS.items():
        face = Image.open(OUT / "face/default-1.png").convert("RGBA")
        dress(face)
        face.save(OUT / f"face/{name}.png", optimize=True)
        frames = [draw_eyes(face, rows, EYES) for rows in (EYE_ROWS, HALF_ROWS, BLINK_ROWS)]
        for size in (128, 1024):
            scaled = [f if size == SIZE else f.resize((size, size), Image.NEAREST) for f in frames]
            scaled[0].save(OUT / f"{name}_{size}.png", optimize=True)
            save_gif(scaled, OUT / f"{name}_{size}.gif")
    for old, theme in LEGACY.items():
        for tier in (1, 2, 3):
            shutil.copyfile(OUT / f"{theme}_lv{tier}_128.png", OUT / f"{old}-{tier}.png")
    build_game_badges()
    print(len(OUTFITS), "outfits,", len(LEGACY) * 3, "legacy names")


if __name__ == "__main__":
    main()
