"""꿈돌이 그림을 공식 캐릭터의 살구색과 얼굴 비율로 다시 칠하는 스크립트입니다.

도감 꿈돌이는 몸이 도트 단위로 같습니다. 원본이 있는 28종을 여기서 만들고, 자연·문화 6종은 build_theme_outfits.py 가 만듭니다. 기본 꿈돌이의 몸을 새로 칠한 뒤, 기본 꿈돌이와 다른 도트(옷·소품)만
부드러운 색으로 바꿔 얹습니다. 표정은 apps/user-web/src/ggumdori-sprite.js 가 화면에서 그리고,
GIF·PNG 에는 같은 모양의 눈을 넣어 지도·도감·사진에서도 같은 얼굴로 보이게 합니다.

실행:  python3 scripts/build_ggumdori_faces.py        (Pillow 필요)
원본:  scripts/ggumdori-source/<꿈돌이>.gif
결과:  apps/user-web/public/assets/ggumdori/ 의 face/<꿈돌이>.png, <꿈돌이>_{128,1024}.{png,gif}, default-1.{gif,svg}
"""
import colorsys
from collections import Counter
from multiprocessing import Pool
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "ggumdori-source"
OUT = HERE.parent / "apps/user-web/public/assets/ggumdori"
SIZE = 128
CLEAR = (0, 0, 0, 0)


def rgb(code, alpha=255):
    return tuple(int(code[i:i + 2], 16) for i in (1, 3, 5)) + (alpha,)


LIGHT, SKIN, SHADE, DEEP = (rgb(c) for c in ("#ffd9b0", "#ffc897", "#ffae7d", "#ef8f68"))
LINE, LINE_SOFT = rgb("#94564c"), rgb("#c67a62")
BLUSH, BLUSH_DEEP = rgb("#ffa494"), rgb("#ff8a86")
EYE, GLOW, EYE_LOW = rgb("#33262e"), rgb("#ffffff"), rgb("#6d4d5c")

# 원본 몸에 쓰인 색을 새 색으로 옮기는 표입니다. 밝은 쪽은 아래 paint_body 가 빛 방향에 따라 다시 고릅니다.
BODY = {
    "#ffb823": SKIN, "#ffd044": LIGHT, "#f6d65b": LIGHT, "#ffe777": LIGHT, "#e0b27d": SKIN,
    "#ef961c": SHADE, "#bd7025": DEEP, "#895127": LINE_SOFT, "#543525": LINE, "#241e1b": LINE,
    "#ef6b8b": BLUSH, "#bf3e60": BLUSH,
}
BODY = {rgb(k): v for k, v in BODY.items()}
STAR = {rgb("#347ddf"): rgb("#8dbdf0"), rgb("#2251a1"): rgb("#6697d6"), rgb("#233a68"): rgb("#4f74ad"), rgb("#241e1b"): rgb("#5a6a9a")}
# 몸 전체가 금빛 점무늬라 살색과 구분되지 않는 꿈돌이입니다. 몸은 기본 그림을 쓰고 소품만 남깁니다.
GOLD_BODY = {"shopping_lv3"}
# 살색과 같은 노랑을 옷·소품에도 쓰는 꿈돌이입니다. 기본 몸과 다른 도트는 모두 소품으로 봅니다.
GOLD_ITEMS = {"baseball_lv3", "bread_lv1", "bread_lv2", "bread_lv3", "festival_lv3", "food_lv3", "spa_lv3", "tashu_lv3", "science_lv3", "shopping_lv3"}
# 별과 같은 남색 모자를 쓴 꿈돌이입니다. 별 자리에 걸친 모자까지 별 색으로 칠하지 않습니다.
NAVY_CAP = {"baseball_lv1", "baseball_lv2"}
# 원본이 두 칸 아래에 그려진 꿈돌이입니다. 저장할 때 끌어올려 눈과 발 높이를 다른 꿈돌이와 맞춥니다.
OFFSET = {"science_lv1": 2}
# 원본에서 소품과 몸 사이에 흰 배경이 남은 자리입니다. 흰 옷과 구분되지 않아 자리를 하나씩 적습니다.
HOLES = {
    "baseball_lv1": [(54, 20), (41, 35)],
    "baseball_lv2": [(54, 20), (44, 33), (43, 34), (32, 70), (33, 73), (40, 82), (48, 100), (49, 99), (47, 103), (77, 99), (79, 103), (45, 104)],
    "baseball_lv3": [(61, 19), (54, 20), (62, 24), (67, 25), (44, 33), (45, 34), (31, 60), (32, 62), (36, 76), (37, 77)],
    "bread_lv3": [(38, 90)],
    "festival_lv2": [(52, 32), (77, 32)],
    "food_lv3": [(93, 87), (92, 88), (91, 89), (78, 97)],
    "history_lv3": [(52, 21), (50, 27)],
    "shopping_lv1": [(50, 101)],
    "shopping_lv2": [(36, 93), (91, 93)],
    "shopping_lv3": [(32, 82), (94, 82), (45, 92), (82, 92), (63, 105)],
    "tashu_lv2": [(82, 82), (81, 83)],
    "tashu_lv3": [(29, 58), (82, 82), (81, 83)],
}
# 흰 바지와 맞닿은 자리입니다. 바지의 순백은 두고 배경의 연회색만 지웁니다.
GREY_HOLES = {("baseball_lv2", 48, 100), ("baseball_lv2", 77, 99)}
EYES = ((57, 62), (70, 62))
EYE_ROWS = (".###.", "#ww##", "#ww##", "#w###", "#####", "#####", "#####", "#####", "##ll#", "#lll#", ".###.")
BLINK_ROWS = ("#.....#", "##...##", ".#####.")
HALF_ROWS = (".###.", "#w###", "#####", "#####", ".###.")


def is_star(x, y):
    return x < 53 and y < 36


def read_source(name):
    """눈 뜬 장면과 감은 장면을 비교해 눈을 살색으로 지운 원본을 돌려줍니다."""
    gif = Image.open(SOURCE / f"{name}.gif")
    gif.seek(0)
    opened = gif.convert("RGBA").copy()
    gif.seek(2)
    closed = gif.convert("RGBA").copy()
    skin = rgb("#ffb823")
    src, dst = opened.load(), closed.load()
    for y in range(56, 73):
        for x in range(54, 74):
            is_lid = 56 <= x < 72 and 62 <= y < 70 and sum(dst[x, y][:3]) < 200
            if src[x, y] != dst[x, y] or is_lid:
                dst[x, y] = skin
    return clear_holes(name, closed)


def clear_holes(name, image):
    """HOLES 에 적힌 자리에서 이어진 흰 배경을 투명하게 지웁니다."""
    px = image.load()
    for x, y in HOLES.get(name, ()):
        lightest = 250 if (name, x, y) in GREY_HOLES else 256
        spots = [(x, y)]
        while spots:
            i, j = spots.pop()
            color = px[i, j]
            if color[3] and min(color[:3]) >= 200 and max(color[:3]) - min(color[:3]) < 30 and min(color[:3]) < lightest:
                px[i, j] = CLEAR
                spots += [(i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)]
    return image


def paint_body(base):
    """기본 꿈돌이의 몸을 살구색 네 단계로 다시 칠합니다. 빛은 왼쪽 위에서 옵니다."""
    old, new = base.load(), Image.new("RGBA", base.size)
    px = new.load()
    for y in range(SIZE):
        for x in range(SIZE):
            color = old[x, y]
            if not color[3]:
                continue
            if is_star(x, y):
                px[x, y] = STAR.get(color, tuple(min(255, c + 40) for c in color[:3]) + (255,))
                continue
            tone = BODY.get(color, SKIN)
            if tone in (LIGHT, SKIN, BLUSH) and 36 < y < 80:
                near = ((x - 50) / 11) ** 2 + ((y - 46) / 4.6) ** 2
                tone = LIGHT if near < 1 else SKIN
            px[x, y] = tone
            # 귀 안쪽은 볼과 같은 분홍입니다.
            if color[3] and tone != LINE and 50 < y < 57 and (x in range(30, 35) or x in range(93, 98)):
                px[x, y] = BLUSH
    # 볼은 공식 그림처럼 눈 바깥 아래에 넓게 번집니다.
    for cx in (45, 82):
        for y in range(62, 76):
            for x in range(cx - 9, cx + 10):
                reach = ((x - cx) / 7.6) ** 2 + ((y - 69.5) / 4.6) ** 2
                if reach < 1 and px[x, y] in (LIGHT, SKIN, SHADE):
                    px[x, y] = BLUSH_DEEP if reach < 0.3 else BLUSH
    return new


def soften(color):
    """소품 색을 밝고 맑게 바꿉니다. 거의 검은 선은 자두색으로 풉니다."""
    r, g, b = (c / 255 for c in color[:3])
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if v < 0.24:
        return rgb("#5f4858")
    if 0.07 < h < 0.17 and s > 0.45:
        # 진한 황토색과 금색은 탁해지지 않게 버터색으로 옮깁니다.
        h, s, v = (0.12 if v > 0.8 else 0.09), s * 0.62, min(1, v * 0.6 + 0.42)
    else:
        s, v = s * 0.72, min(1, v * 0.86 + 0.2)
    return tuple(round(c * 255) for c in colorsys.hsv_to_rgb(h, s, v)) + (255,)


def compose(name, base, body):
    """기본 몸 위에 이 꿈돌이의 옷과 소품을 얹습니다."""
    source, dy = read_source(name), OFFSET.get(name, 0)
    old, origin, fresh = source.load(), base.load(), body.load()
    image = Image.new("RGBA", source.size)
    px = image.load()
    for y in range(SIZE):
        for x in range(SIZE):
            color = old[x, y]
            if not color[3]:
                continue
            by = y - dy
            before = origin[x, by] if by >= 0 else CLEAR
            in_face = 54 <= x < 74 and 56 <= by < 73
            in_cheek = 64 <= by < 74 and (37 <= x < 54 or 74 <= x < 91)
            if color == before or (in_face and color in BODY and BODY[color] in (LIGHT, SKIN)) or (in_cheek and is_warm(color)):
                px[x, y] = fresh[x, by]
            elif name in GOLD_BODY and before[3] and not is_star(x, by) and BODY.get(color, color) != LINE and is_goldish(color):
                px[x, y] = fresh[x, by]
            elif name not in NAVY_CAP and is_star(x, by) and color in STAR and color != rgb("#241e1b"):
                px[x, y] = STAR[color]
            elif name not in GOLD_ITEMS and color in BODY and BODY[color] in (SKIN, SHADE, LIGHT, DEEP, LINE_SOFT):
                px[x, y] = BODY[color]
            else:
                px[x, y] = soften(color)
    level = Image.new("RGBA", image.size)
    level.paste(image, (0, -dy))
    return level


def is_warm(color):
    """볼 자리의 살색과 분홍입니다. 안경과 끈처럼 회색이거나 어두운 도트는 빼 둡니다."""
    h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in color[:3]))
    return (h < 0.18 or h > 0.88) and s > 0.35 and v > 0.5


def is_goldish(color):
    h, s, _ = colorsys.rgb_to_hsv(*(c / 255 for c in color[:3]))
    return 0.05 < h < 0.18 and s > 0.4


def draw_eyes(face, rows):
    image = face.copy()
    colors = {"#": EYE, "w": GLOW, "l": EYE_LOW}
    for cx, cy in EYES:
        left, top = cx - len(rows[0]) // 2, cy - len(rows) // 2
        for j, row in enumerate(rows):
            for i, key in enumerate(row):
                if key != ".":
                    image.putpixel((left + i, top + j), colors[key])
    return image


def save_gif(frames, path):
    """세 장면이 같은 색표를 쓰는 투명 GIF 로 저장합니다. 원본과 같은 박자로 눈을 깜빡입니다."""
    colors = [c for c, _ in Counter(p for f in frames for p in f.get_flattened_data() if p[3]).most_common(255)]
    index = {c: i + 1 for i, c in enumerate(colors)}
    palette = [0, 0, 0] + [v for c in colors for v in c[:3]]

    def convert(frame):
        flat = Image.new("P", frame.size)
        flat.putdata([index.get(p, 0) for p in frame.get_flattened_data()])
        flat.putpalette(palette + [0] * (768 - len(palette)))
        return flat

    opened, half, closed = (convert(f) for f in frames)
    opened.save(path, save_all=True, append_images=[half, closed, half], duration=[2700, 70, 160, 70],
                loop=0, transparency=0, disposal=2, optimize=False)


def save_svg(image, path):
    """기본 꿈돌이의 정지 그림입니다. 옆으로 이어진 같은 색을 한 막대로 묶습니다."""
    runs, px = {}, image.load()
    for y in range(SIZE):
        x = 0
        while x < SIZE:
            color, start = px[x, y], x
            while x < SIZE and px[x, y] == color:
                x += 1
            if color[3]:
                runs.setdefault(color, []).append(f"M{start} {y}h{x - start}v1h-{x - start}z")
    paths = "".join(f'<path fill="#{c[0]:02x}{c[1]:02x}{c[2]:02x}" d="{"".join(d)}"/>' for c, d in runs.items())
    path.write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" '
        f'shape-rendering="crispEdges" role="img"><title>기본 꿈돌이</title>{paths}</svg>\n', encoding="utf-8")


def main():
    (OUT / "face").mkdir(exist_ok=True)
    base = read_source("default-1")
    body = paint_body(base)
    names = sorted(p.stem for p in SOURCE.glob("*.gif"))
    with Pool() as pool:
        pool.starmap(build, [(name, base, body) for name in names])
    print(len(names), "characters")


def build(name, base, body):
    """한 마리의 바탕 그림, 정지 그림, 깜빡이는 GIF 를 저장합니다."""
    face = body if name == "default-1" else compose(name, base, body)
    face.save(OUT / f"face/{name}.png", optimize=True)
    frames = [draw_eyes(face, rows) for rows in (EYE_ROWS, HALF_ROWS, BLINK_ROWS)]
    if name == "default-1":
        save_gif(frames, OUT / "default-1.gif")
        save_svg(frames[0], OUT / "default-1.svg")
        return
    for size in (128, 1024):
        scaled = [f if size == SIZE else f.resize((size, size), Image.NEAREST) for f in frames]
        scaled[0].save(OUT / f"{name}_{size}.png", optimize=True)
        save_gif(scaled, OUT / f"{name}_{size}.gif")


if __name__ == "__main__":
    main()
