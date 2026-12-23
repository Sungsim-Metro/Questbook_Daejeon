"""꿈씨패밀리 캐릭터를 꿈돌이와 같은 도트 화풍으로 그리는 스크립트입니다.

대전광역시청의 꿈씨패밀리 소개(https://www.daejeon.go.kr/drh/DrhContentsHtmlView.do?menuSeq=7425)를 보고
색과 특징을 새로 그렸습니다. 시청의 그림 파일은 쓰지 않습니다. 변형 디자인이므로 공개 전에 사용 승인이 필요합니다.

그림마다 눈·볼·발의 자리가 다르므로, 화면에서 표정을 그리는 ggumdori-sprite.js 가 읽을 자리표도 함께 만듭니다.

실행:  python3 scripts/build_family_characters.py        (Pillow 필요, build_ggumdori_faces.py 를 먼저 실행)
결과:  apps/user-web/public/assets/ggumdori/ 의 face/family_<이름>.png, family_<이름>_{128,1024}.{png,gif}
       apps/user-web/src/family-figures.js
"""
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

from build_ggumdori_faces import (
    BLINK_ROWS, BLUSH, BLUSH_DEEP, DEEP, EYE, EYE_LOW, EYE_ROWS, GLOW, HALF_ROWS, LIGHT, LINE, LINE_SOFT, OUT, SHADE, SIZE, SKIN,
    is_star, rgb, save_gif,
)

HERE = Path(__file__).resolve().parent
FIGURES_JS = HERE.parent / "apps/user-web/src/family-figures.js"
# 도형을 크게 그린 뒤 줄여 도트 경계를 고르게 만드는 배율입니다.
ZOOM = 8


def tones(light, base, shade, line, blush, blush_deep):
    return dict(light=rgb(light), base=rgb(base), shade=rgb(shade), line=rgb(line), blush=rgb(blush), deep=rgb(blush_deep))


PINK = tones("#ffdbe2", "#ffbfcd", "#f39cb1", "#9c4f6a", "#ff94aa", "#f9738f")
GOLD = tones("#fff6a8", "#ffe25c", "#f7c235", "#96682a", "#ffbf5e", "#ffa648")
SILVER = tones("#ffffff", "#f3f3f8", "#d2d5e4", "#74779a", "#ffd0de", "#ffb4c9")
LEMON = tones("#fffbc4", "#fff07d", "#f3d64c", "#9a7a2e", "#ffcf7d", "#f7b565")
LILAC = tones("#dcd6f7", "#bfb8e8", "#9c92d2", "#5c5190", "#e8bfe6", "#dba4dc")
LIME = tones("#edf786", "#cfe657", "#a5c63c", "#5f7a26", "#c5bd45", "#aaa034")
ORANGE = tones("#ffdc8c", "#fbc154", "#e89d38", "#935a22", "#ffd97a", "#ffe08e")
TEAL = tones("#b0ebe5", "#7fd0cc", "#57aeb0", "#2e6a72", "#a5e4de", "#b8efe8")
SKY = tones("#dff2ff", "#b0dcfc", "#83c0f0", "#4577a8", "#ffd0dc", "#ffb8cb")
INDIGO = tones("#a8a4ec", "#857ed6", "#675cb8", "#3b3378", "#b7a5ee", "#c3b4f3")
AQUA = tones("#cdeeea", "#a3d9d6", "#78bcc0", "#3f7a84", "#ffcfd6", "#ffb9c5")
MAUVE = tones("#f1dcf1", "#dcbbdf", "#bf95c6", "#774f82", "#ffc6d4", "#ffaec3")
RIBBON = tones("#d3dcfa", "#a9b9ee", "#8093d6", "#4c5a9a", "#a9b9ee", "#a9b9ee")
ROSE = tones("#ffb3c4", "#ec7898", "#c9557a", "#7c2f52", "#ec7898", "#ec7898")
AZURE = tones("#d5ecff", "#9ccbf5", "#6fa5e0", "#406a9f", "#9ccbf5", "#9ccbf5")
CREAM = tones("#fffef0", "#fff2c2", "#ecd68e", "#8c7340", "#fff2c2", "#fff2c2")
BLUE_STAR, YELLOW_STAR = tones("#c3dcff", "#8dbdf0", "#6697d6", "#4c639c", "#8dbdf0", "#8dbdf0"), tones("#fffac8", "#ffe76a", "#f2c53e", "#93732c", "#ffe76a", "#ffe76a")
VIOLET_STAR = tones("#ded8fb", "#b9aeea", "#9385cd", "#5b4e94", "#b9aeea", "#b9aeea")
PINK_STAR = tones("#ffe0e6", "#fbb4c1", "#e48ca0", "#96506a", "#fbb4c1", "#fbb4c1")
LIME_STAR = tones("#f0fa9c", "#cbe34f", "#a1bf38", "#60782a", "#cbe34f", "#cbe34f")
WIRE = rgb("#5d4a5c")


# ── 도형: 크게 그려 도트 모양으로 줄인 흑백 그림을 돌려줍니다 ──

def shape(draw_on):
    big = Image.new("L", (SIZE * ZOOM, SIZE * ZOOM))
    draw_on(ImageDraw.Draw(big))
    return big.resize((SIZE, SIZE), Image.BOX).point(lambda v: 255 if v >= 128 else 0)


def polygon(points):
    return shape(lambda d: d.polygon([(x * ZOOM, y * ZOOM) for x, y in points], fill=255))


def ellipse(cx, cy, rx, ry, turn=0, power=2.0):
    """기울인 타원입니다. power 가 2보다 크면 네모에 가까워집니다."""
    angle, points = math.radians(turn), []
    for i in range(120):
        t = math.tau * i / 120
        x = rx * math.copysign(abs(math.cos(t)) ** (2 / power), math.cos(t))
        y = ry * math.copysign(abs(math.sin(t)) ** (2 / power), math.sin(t))
        points.append((cx + x * math.cos(angle) - y * math.sin(angle), cy + x * math.sin(angle) + y * math.cos(angle)))
    return polygon(points)


def star(cx, cy, r, turn=0):
    points = []
    for i in range(10):
        radius, angle = r if i % 2 == 0 else r * 0.52, math.radians(turn - 90 + 36 * i)
        points.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    return polygon(points)


def union(*masks):
    result = masks[0]
    for mask in masks[1:]:
        result = ImageChops.lighter(result, mask)
    return result


def moved(mask, dx, dy):
    result = Image.new("L", mask.size)
    result.paste(mask, (dx, dy))
    return result


def minus(mask, other):
    return ImageChops.subtract(mask, other)


# ── 칠하기 ──

def fill(image, mask, color):
    image.paste(color, (0, 0), mask)


def part(image, mask, tone, light=None, depth=3):
    """부위 하나를 외곽선·밑색·그늘·빛 순서로 얹습니다. 이미 그린 몸 위의 선은 연하게 풉니다."""
    rim = minus(union(moved(mask, 1, 0), moved(mask, -1, 0), moved(mask, 0, 1), moved(mask, 0, -1)), mask)
    inside = image.getchannel("A").point(lambda v: 255 if v else 0)
    soft = tuple((a + b * 2) // 3 for a, b in zip(tone["line"][:3], tone["shade"][:3])) + (255,)
    fill(image, minus(rim, inside), tone["line"])
    fill(image, ImageChops.darker(rim, inside), soft)
    fill(image, mask, tone["base"])
    fill(image, minus(mask, moved(mask, -1, -depth)), tone["shade"])
    if light:
        fill(image, ImageChops.darker(ellipse(*light), mask), tone["light"])


def flat(image, mask, color, clip=None):
    fill(image, ImageChops.darker(mask, clip) if clip else mask, color)


def cheeks(image, spots, tone, rx=7.6, ry=4.6):
    body = image.getchannel("A")
    for x, y in spots:
        flat(image, ellipse(x + 0.5, y + 0.5, rx, ry), tone["blush"], body)
        flat(image, ellipse(x + 0.5, y + 0.5, rx * 0.55, ry * 0.55), tone["deep"], body)


def antenna(image, points, tone, r=8, turn=-12):
    """머리에서 별까지 이어지는 더듬이입니다. points 의 마지막 자리에 별을 답니다."""
    curve = []
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = points
    for i in range(41):
        t = i / 40
        a, b, c, d = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
        curve.append((a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3))
    fill(image, shape(lambda d: d.line([(x * ZOOM, y * ZOOM) for x, y in curve], fill=255, width=int(1.7 * ZOOM), joint="curve")), WIRE)
    x, y = points[-1]
    part(image, star(x, y, r, turn), tone, (x - 2, y - 2, 2.4, 1.8), 2)


def beak(image, x, y, ring, wide=False):
    """동그란 테두리 안에 작은 입이 있는 주둥이입니다."""
    rx, ry = (5.5, 3) if wide else (3, 4.5)
    flat(image, ellipse(x + 0.5, y + 0.5, rx, ry), ring)
    flat(image, ellipse(x + 0.5, y + 0.5, rx * 0.5, ry * 0.45), EYE)


# ── 캐릭터 ──

def recolored(tone, star_tone, flip_star=False):
    """꿈돌이와 몸이 같은 가족은 완성된 꿈돌이 바탕 그림의 색만 바꿉니다."""
    source = Image.open(OUT / "face/default-1.png").convert("RGBA")
    # 어두운 순서로 맞춘 색 표입니다.
    table = {LIGHT: "light", SKIN: "base", SHADE: "shade", DEEP: "shade", LINE: "line", BLUSH: "blush", BLUSH_DEEP: "deep"}
    stars = {rgb("#8dbdf0"): "base", rgb("#6697d6"): "shade", rgb("#4f74ad"): "line", rgb("#5a6a9a"): "line"}
    soft = tuple((a + b * 2) // 3 for a, b in zip(tone["line"][:3], tone["shade"][:3])) + (255,)
    body, top = Image.new("RGBA", source.size), Image.new("RGBA", source.size)
    src, low, high = source.load(), body.load(), top.load()
    for y in range(SIZE):
        for x in range(SIZE):
            color = src[x, y]
            if not color[3]:
                continue
            if y < 34 or (is_star(x, y) and color in stars):
                in_star = is_star(x, y) and color in stars
                high[x, y] = star_tone[stars[color]] if in_star else (star_tone["light"] if is_star(x, y) and color not in table else WIRE)
            else:
                low[x, y] = soft if color == LINE_SOFT else tone[table.get(color, "base")]
    if flip_star:
        top = moved_image(top.transpose(Image.FLIP_LEFT_RIGHT), 1, 0)
    body.alpha_composite(top)
    return body


def moved_image(image, dx, dy):
    result = Image.new("RGBA", image.size)
    result.paste(image, (dx, dy))
    return result


def crown(image, tone, y, gem):
    part(image, polygon([(50, y), (48, y - 9), (55, y - 5), (64, y - 12), (73, y - 5), (80, y - 9), (78, y)]), tone, (56, y - 3, 4, 1.5), 2)
    part(image, star(64, y - 4.5, 3.6), gem, None, 1)


def with_cape(figure, tone, lining):
    """망토를 몸 뒤에 두고, 앞에는 여밈을 얹습니다."""
    image = Image.new("RGBA", (SIZE, SIZE))
    part(image, polygon([(50, 80), (78, 80), (90, 96), (98, 111), (88, 113), (40, 113), (30, 111), (38, 96)]), tone, None, 4)
    flat(image, polygon([(54, 86), (74, 86), (84, 109), (44, 109)]), lining["shade"])
    image.alpha_composite(figure)
    collar = union(ellipse(55, 84, 9, 3.4, 14), ellipse(73, 84, 9, 3.4, -14))
    part(image, collar, tone, None, 1)
    part(image, ellipse(64, 86, 3, 3), YELLOW_STAR, None, 1)
    return image


def kkumsuni():
    image = recolored(PINK, YELLOW_STAR, True)
    for turn, x in ((24, 40), (-24, 62)):
        part(image, ellipse(x, 38, 9, 7.5, turn, 2.6), RIBBON, (x - 2, 35, 3, 2), 2)
    part(image, ellipse(51, 38, 4.5, 4.5), RIBBON, (50, 36.5, 1.6, 1.4), 1)
    return image, {}


def geumdori():
    image = with_cape(recolored(GOLD, VIOLET_STAR), ROSE, ROSE)
    crown(image, ROSE, 39, YELLOW_STAR)
    # 콧수염은 입 자리를 덮습니다.
    mustache = union(ellipse(59, 73, 6.5, 3.4, -14), ellipse(69, 73, 6.5, 3.4, 14))
    part(image, mustache, tones("#d6c793", "#b8a86f", "#96864f", "#6b5a30", "#b8a86f", "#b8a86f"), None, 1)
    return image, {}


def eunsuni():
    image = with_cape(recolored(SILVER, PINK_STAR), AZURE, INDIGO)
    crown(image, AZURE, 39, CREAM)
    return image, {}


def small_body(image, tone, y=94, rx=14, ry=13, arm=15):
    """머리가 큰 아이들의 몸입니다. 다리, 팔, 배 순서로 그립니다."""
    for side in (-1, 1):
        part(image, ellipse(64 + side * 10, 108, 10, 5.6, side * -4, 2.4), tone, (64 + side * 10 - 3, 105.5, 3.5, 1.5), 2)
    for side in (-1, 1):
        part(image, ellipse(64 + side * arm, y - 2, 5.4, 9, side * -28), tone, None, 2)
    part(image, ellipse(64, y, rx, ry), tone, (60, y - 5, 5, 3))


def kkumbichi():
    image = Image.new("RGBA", (SIZE, SIZE))
    small_body(image, LEMON)
    flat(image, star(64.5, 95, 6.5), rgb("#f3c96a"))
    for side in (-1, 1):
        part(image, polygon([(64 + side * 22, 45), (64 + side * 40, 36), (64 + side * 51, 34), (64 + side * 53, 41), (64 + side * 45, 56), (64 + side * 28, 65)]), LEMON, None, 3)
    part(image, ellipse(64, 56, 31, 27), LEMON, (52, 41, 11, 5))
    cheeks(image, ((43, 67), (84, 67)), LEMON)
    beak(image, 64, 65, rgb("#f3b04f"))
    # 부리가 이미 있으므로 입 자리를 부리에 맞춰, 표정의 입이 하나 더 생기지 않게 합니다.
    return image, {"eyes": [[54, 62], [74, 62]], "mouth": [64, 65], "cheeks": [[43, 67], [84, 67]]}


def kkumgyeol():
    image = Image.new("RGBA", (SIZE, SIZE))
    small_body(image, LILAC, 96, 16, 12, 18)
    for side in (-1, 1):
        flat(image, star(64.5 + side * 10, 108, 3.6), CREAM["base"])
        part(image, polygon([(64 + side * 12, 40), (64 + side * 18, 22), (64 + side * 23, 16), (64 + side * 28, 18), (64 + side * 33, 32), (64 + side * 35, 52)]), LILAC, None, 3)
    part(image, ellipse(64, 60, 39, 27, 0, 2.3), LILAC, (50, 43, 13, 5))
    cheeks(image, ((38, 71), (89, 71)), LILAC)
    return image, {"eyes": [[50, 65], [78, 65]], "mouth": [64, 74], "cheeks": [[38, 71], [89, 71]]}


def kkumnuri():
    image = Image.new("RGBA", (SIZE, SIZE))
    ring = tones("#e0f0ff", "#a8d0f8", "#7dade6", "#4d74aa", "#a8d0f8", "#a8d0f8")
    for side in (-1, 1):
        part(image, ellipse(64 + side * 10, 108, 10, 5.6, side * -4, 2.4), LIME, (64 + side * 10 - 3, 105.5, 3.5, 1.5), 2)
    hoop = ellipse(64, 96, 35, 8, 6)
    hole = ellipse(64, 95, 28, 4, 6)
    part(image, minus(hoop, hole), ring, (44, 91, 9, 2), 2)
    part(image, ellipse(64, 93, 14, 13), LIME, (60, 88, 5, 3))
    # 고리의 앞쪽 절반은 배 앞을 지나갑니다.
    front = ImageChops.darker(minus(hoop, hole), polygon([(0, 95), (128, 101), (128, 128), (0, 128)]))
    part(image, front, ring, None, 2)
    for side in (-1, 1):
        part(image, ellipse(64 + side * 25, 88, 7, 7), LIME, None, 2)
        flat(image, star(64.5 + side * 25, 88.5, 4.4), rgb("#f4fbb0"))
        part(image, ellipse(64 + side * 33, 55, 9, 15, side * -24), LIME, None, 3)
    part(image, ellipse(64, 55, 33, 26), LIME, (52, 40, 12, 5))
    cheeks(image, ((44, 66), (83, 66)), LIME, 6, 5)
    return image, {"cheeks": [[44, 66], [83, 66]], "eyes": [[57, 60], [70, 60]], "mouth": [64, 70]}


def twins():
    """꿈별이와 꿈달이는 언제나 함께이므로 한 캐릭터로 포개어 둡니다."""
    image = Image.new("RGBA", (SIZE, SIZE))
    for side in (-1, 1):
        part(image, ellipse(64 + side * 10, 107, 5.4, 7, 0, 3), TEAL, None, 2)
        part(image, ellipse(64 + side * 31, 82, 7, 12, side * -32), TEAL, None, 3)
    part(image, ellipse(64, 85, 32, 19, 0, 2.3), TEAL, None)
    for side in (-1, 1):
        flat(image, star(64.5 + side * 19, 93, 5.5, side * 10), TEAL["blush"])
    beak(image, 64, 94, rgb("#f1fbf8"), True)
    for side in (-1, 1):
        part(image, ellipse(64 + side * 28, 52, 9, 21, side * -8), ORANGE, None, 3)
    part(image, ellipse(64, 45, 30, 26, 0, 2.2), ORANGE, (53, 29, 11, 5))
    for side in (-1, 1):
        flat(image, star(64.5 + side * 19, 55, 5.5, side * 10), ORANGE["blush"])
        part(image, ellipse(64 + side * 11, 70, 6, 5.4), ORANGE, None, 2)
    beak(image, 64, 53, rgb("#fff07a"))
    return image, {
        "eyes": [[55, 49], [73, 49], [55, 87], [73, 87]], "cheeks": [[45, 55], [84, 55], [45, 93], [84, 93]],
        "neck": 72, "soles": [[46, 14], [68, 14]],
    }


def kkumdongi():
    image = Image.new("RGBA", (SIZE, SIZE))
    # 엎드린 몸이 뒤에, 큰 얼굴이 앞에 옵니다.
    part(image, ellipse(25, 104, 13, 8, -14), SKY, None, 3)
    part(image, ellipse(42, 92, 23, 20), SKY, (33, 80, 7, 4))
    antenna(image, ((58, 50), (50, 47), (44, 40), (42, 31)), LIME_STAR, 8.5, 8)
    part(image, polygon([(44, 74), (41, 57), (44, 50), (52, 49), (60, 56), (62, 70)]), SKY, None, 3)
    part(image, polygon([(88, 60), (95, 50), (101, 50), (104, 58), (103, 74)]), SKY, None, 3)
    part(image, ellipse(74, 82, 36, 29, 0, 2.2), SKY, (63, 61, 12, 5))
    part(image, ellipse(48, 107, 16, 6.6, 6), SKY, (44, 104, 6, 1.8), 2)
    part(image, ellipse(103, 107, 13, 6.6, -6), SKY, (99, 104, 5, 1.8), 2)
    cheeks(image, ((52, 93), (99, 93)), SKY, 6, 4.4)
    beak(image, 76, 93, rgb("#ffe45c"), True)
    return image, {"eyes": [[61, 86], [91, 86]], "cheeks": [[52, 93], [99, 93]], "neck": 98, "soles": [[34, 28], [90, 27]]}


def mongmong():
    image = Image.new("RGBA", (SIZE, SIZE))
    part(image, ellipse(27, 80, 11, 10), INDIGO, (24, 75, 4, 2.5))
    for x in (43, 57, 73, 87):
        part(image, ellipse(x, 105, 6, 8.6, 0, 4), INDIGO, None, 2)
    part(image, ellipse(65, 80, 36, 26, 0, 2.4), INDIGO, None)
    flat(image, star(47, 78, 19, -10), rgb("#9cc3f5"), ellipse(65, 80, 36, 26, 0, 2.4))
    for x, turn in ((50, -10), (80, 14)):
        part(image, ellipse(x, 46, 14, 23, turn, 2.3), INDIGO, (x - 4, 32, 5, 6), 4)
    # 활짝 벌린 입과 혀입니다.
    part(image, polygon([(63, 77), (82, 77), (81, 83), (77, 87), (68, 87), (64, 83)]), dict(INDIGO, base=EYE, shade=EYE, line=INDIGO["line"]), None, 1)
    flat(image, ellipse(74.5, 88, 4, 5), rgb("#ff9a86"))
    return image, {"eyes": [[56, 78], [89, 78]], "cheeks": [[47, 87], [95, 87]], "neck": 96, "soles": [[36, 28], [66, 28]]}


def nebeu():
    image = Image.new("RGBA", (SIZE, SIZE))
    for side in (-1, 1):
        part(image, polygon([(64 + side * 11, 44), (64 + side * 15, 32), (64 + side * 21, 29), (64 + side * 25, 38), (64 + side * 26, 52)]), AQUA, None, 3)
        part(image, ellipse(64 + side * 39, 86, 10, 23, side * -14), AQUA, None, 3)
    bell = polygon([(64 + 38 * math.sin(t) * (0.72 + 0.28 * (1 - math.cos(t)) / 2), 73 - 36 * math.cos(t)) for t in (math.tau * i / 120 for i in range(120))])
    part(image, bell, AQUA, (52, 45, 9, 4.5))
    for side in (-1, 1):
        part(image, ellipse(64 + side * 20, 100, 12, 13.5, side * 10), AQUA, None, 3)
        flat(image, ellipse(64 + side * 20, 101, 7, 9, side * 10), AQUA["shade"])
    antenna(image, ((68, 37), (76, 18), (58, 16), (56, 40)), VIOLET_STAR, 7.5, 0)
    cheeks(image, ((44, 65), (83, 65)), AQUA, 6.5, 4.4)
    return image, {"eyes": [[57, 59], [71, 59]], "mouth": [64, 69], "cheeks": [[44, 65], [83, 65]], "neck": 82, "soles": [[30, 33], [65, 33]]}


def doreu():
    image = Image.new("RGBA", (SIZE, SIZE))
    small_body(image, MAUVE)
    antenna(image, ((70, 34), (73, 26), (78, 22), (86, 19)), YELLOW_STAR, 8.5, 12)
    part(image, ellipse(64, 56, 32, 25), MAUVE, (54, 41, 11, 5))
    for side in (-1, 1):
        part(image, ellipse(64 + side * 35, 61, 10.5, 22, side * -16), MAUVE, (64 + side * 32 - 2, 48, 4, 4))
    cheeks(image, ((45, 67), (82, 67)), MAUVE, 6.5, 4.4)
    return image, {}


CHARACTERS = {
    "kkumsuni": (kkumsuni, PINK), "geumdori": (geumdori, GOLD), "eunsuni": (eunsuni, SILVER), "kkumbichi": (kkumbichi, LEMON),
    "kkumgyeol": (kkumgyeol, LILAC), "kkumnuri": (kkumnuri, LIME), "twins": (twins, ORANGE), "kkumdongi": (kkumdongi, SKY),
    "mongmong": (mongmong, INDIGO), "nebeu": (nebeu, AQUA), "doreu": (doreu, MAUVE),
}


def draw_eyes(face, rows, eyes):
    image, colors = face.copy(), {"#": EYE, "w": GLOW, "l": EYE_LOW}
    for cx, cy in eyes:
        left, top = cx - len(rows[0]) // 2, cy - len(rows) // 2
        for j, row in enumerate(rows):
            for i, key in enumerate(row):
                if key != ".":
                    image.putpixel((left + i, top + j), colors[key])
    return image


def hex_code(color):
    return "#" + "".join(f"{v:02x}" for v in color[:3])


def main():
    figures = {}
    for name, (draw, tone) in CHARACTERS.items():
        face, layout = draw()
        face.save(OUT / f"face/family_{name}.png", optimize=True)
        eyes = layout.get("eyes", [[57, 62], [70, 62]])
        frames = [draw_eyes(face, rows, eyes) for rows in (EYE_ROWS, HALF_ROWS, BLINK_ROWS)]
        for size in (128, 1024):
            scaled = [f if size == SIZE else f.resize((size, size), Image.NEAREST) for f in frames]
            scaled[0].save(OUT / f"family_{name}_{size}.png", optimize=True)
            save_gif(scaled, OUT / f"family_{name}_{size}.gif")
        figures[f"family_{name}"] = dict(layout, skin={"base": hex_code(tone["base"]), "shade": hex_code(tone["shade"]), "line": hex_code(tone["line"]), "blush": hex_code(tone["deep"])})
    lines = "".join(f"  {name}: {json.dumps(value)},\n" for name, value in figures.items())
    FIGURES_JS.write_text(
        "// 꿈씨패밀리의 눈·입·볼·발 자리와 살색입니다. 적지 않은 자리는 꿈돌이와 같습니다.\n"
        "// scripts/build_family_characters.py 가 만드는 파일이므로 직접 고치지 않습니다.\n"
        f"export const FAMILY_FIGURES = {{\n{lines}}};\n", encoding="utf-8")
    print(len(figures), "characters")


if __name__ == "__main__":
    main()
