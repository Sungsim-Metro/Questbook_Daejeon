"""지도 마커, 분류 아이콘, 뱃지를 같은 16x16 도트 그림에서 함께 만든다.

세 가지가 모두 MOTIFS 의 그림 하나를 쓰므로 지도·목록·도감에서 같은 분류가 같은 모양으로 보인다.
- 마커   assets/markers/marker-<이름>.svg       22x26 도트. 화면에서 44x52px. 아래 가운데가 좌표다.
- 아이콘 assets/markers/icon-<이름>.svg         20x20 도트. 화면에서 40x40px.
- 뱃지   assets/badge/badge_<이름>_<단계>_64.png 32x32 도트를 2배로 저장. 화면에서 32px 의 배수로 쓴다.
도트 한 칸은 pixel-theme.css 와 같은 CSS 2px 이다.

실행: pip install pillow && python scripts/build_pixel_markers.py
"""
from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / "apps/user-web/public/assets"
MOTIF = 16

# 그림에서 쓰는 글자와 색이다. 대문자는 밝은 면, 소문자는 같은 색의 그늘이다.
PALETTE = {
    "K": "#43356b", "W": "#ffffff", "C": "#fff3e4",
    "R": "#ff7d7d", "r": "#d9566a", "O": "#ffa75e", "o": "#e07f3f",
    "Y": "#ffdb66", "y": "#f0b03f", "G": "#7fd492", "g": "#4fa974",
    "B": "#82bffa", "b": "#4f86d6", "P": "#ff9fce", "p": "#d9659f",
    "V": "#bda2f5", "v": "#8767cf", "T": "#7fdcd6", "t": "#35a0a6",
    "N": "#d09a6b", "n": "#96633f", "S": "#dcd8ee", "s": "#a7a0c8",
}
INK = PALETTE["K"]

# 이름: (테두리 색, 바탕 색, 16x16 그림). 테두리 색은 분류마다 다르다.
MOTIFS = {
    "food": ("#ff8a66", "#ffe8df", """
..........Kn.Kn.
.........Kn.Kn..
.........Kn.Kn..
.....KKKKnKKn...
...KKWWWWnWnKK..
..KWWWWWWWWWWSK.
.KWWWWWWWWWWWSSK
.KWWSWWWWSWWWSSK
KKKKKKKKKKKKKKKK
KRRRRRRRRRRRRRrK
KRWWRRWWRRWWRRrK
.KRRRRRRRRRRRrK.
.KRRRRRRRRRRrrK.
..KKRRRRRRrrKK..
....KKrrrrKK....
....KKKKKKKK....
"""),
    "cafe": ("#c79a7c", "#f8ebe4", """
....s...s.......
.....s...s......
.....s...s......
....s...s.......
................
.KKKKKKKKKKKK...
.KnnnnnnnnnnKKK.
.KWWWWWWWWWSK.K.
.KWWWWWWWWWSK.K.
.KWWWPWPWWWSK.K.
.KWWWPPPWWWSKKK.
.KWWWWPWWWSSK...
..KWWWWWWSSK....
KKKKKKKKKKKKKK..
.KSSSSSSSSSSK...
..KKKKKKKKKK....
"""),
    "bread": ("#f9bb58", "#fff0d6", """
................
..KKKKKKKKKKKK..
.KNNNNNNNNNNNNK.
KNNOOOOOOOOOONNK
KNOOCCCCCCCCOONK
KNOCCCCCCCCCCONK
KNOOCCCCCCCCOONK
.KNOCCCCCCCCONK.
.KNOCCYCCCCCONK.
.KNOCCCCCYCCONK.
.KNOCCCCCCCCONK.
.KNOCCCYCCCCONK.
.KNOOOOOOOOOONK.
.KnnnnnnnnnnnnK.
..KKKKKKKKKKKK..
................
"""),
    "market": ("#f0688f", "#ffe6ee", """
.KKKKKKKKKKKKKK.
KRRWWRRWWRRWWRRK
KRRWWRRWWRRWWRRK
KRRWWRRWWRRWWRRK
KRRWWRRWWRRWWRRK
KrrSSrrSSrrSSrrK
.KKKKKKKKKKKKKK.
..KCCCCCCCCCCK..
..KCOOCGGCYYCK..
..KCOOCGGCYYCK..
.KKKKKKKKKKKKKK.
.KNNNNNNNNNNNNK.
.KNnNNnNNnNNnNK.
.KNnNNnNNnNNnNK.
.KKKKKKKKKKKKKK.
................
"""),
    "nature": ("#79cf8d", "#e3f7e6", """
.....KKKKKK.....
...KKGGGGGGKK...
..KGGWGGGGGGgK..
.KGGWGGGGGGGGgK.
.KGGGGGGGGGGggK.
KGGGGGGgGGGGGggK
KGGgGGGGGGgGgggK
KGGGGGGGGGGGgggK
.KgGGGgGGGggggK.
.KKggggggggggKK.
...KKKKNnKKKK...
......KNnK......
......KNnK......
.....KNNnnK.....
....KKKKKKKK....
................
"""),
    "science": ("#6fb1f7", "#e1f0ff", """
....KKKKKKKK....
....KWWWWWSK....
.....KWWWSK.....
.....KWWWSK.....
.....KWWWSK.....
.....KWWWSK.....
....KWWWWWSK....
...KWWWWWWWSK...
...KPPPPPPPpK...
..KPPWPPPPPPpK..
..KPWPPPPWPPpK..
.KPPPPPPPPPPPpK.
.KPPPPWPPPPPPpK.
.KppPPPPPPPpppK.
..KKKKKKKKKKKK..
................
"""),
    "sport": ("#6f88e0", "#e6ebfd", """
.....KKKKKK.....
...KKWWWWWWKK...
..KRWWWWWWWWRK..
.KWWRWWWWWWRWSK.
.KWWRRWWWWRRWSK.
KWWWWRWWWWRWWWSK
KWWWRRWWWWRRWWSK
KWWWWRWWWWRWWWSK
KWWWWRWWWWRWWWSK
KWWWRRWWWWRRWWSK
KWWWWRWWWWRWWSSK
.KWWRRWWWWRRWSK.
.KWWRWWWWWWRSSK.
..KRWWWWWWSSRK..
...KKSSSSSSKK...
.....KKKKKK.....
"""),
    "heritage": ("#a98ceb", "#eee6fe", """
.......KK.......
....KKKKKKKK....
..KKbBbBbBbBKK..
K.KbBbBbBbBbBK.K
KKbBbbBbbBbbBbKK
KbBbbBbbBbbBbbbK
.KKKKKKKKKKKKKK.
..KGRGRGRGRGRK..
...KRCCCCCCRK...
...KRCKKKKCRK...
...KRCKNnKCRK...
...KRCKNnKCRK...
...KRCKNnKCRK...
..KKKKKKKKKKKK..
.KSSSSSSSSSSSSK.
.KKKKKKKKKKKKKK.
"""),
    "culture": ("#ee92da", "#fde6f8", """
................
....KKKKKKKK....
..KKWWWWWWWWKK..
.KWWRRWWBBWWWWK.
.KWWRRWWBBWWYYK.
KWWWWWWWWWWWYYWK
KWGGWWWWWWWWWWWK
KWGGWWWWWWKKKKK.
KWWWWWWWWK......
KWWWWWWWWK......
KWWVVWWWWWKKKK..
.KWVVWWPPWWWWWK.
.KSWWWWPPWWWWSK.
..KSSWWWWWWSSK..
...KKKSSSSKKK...
......KKKK......
"""),
    "tashu": ("#5fcac6", "#def7f5", """
................
..........KKK...
..KKKK......K...
....K......K....
....tttttttt....
....tt....tt....
....t.t..t.t....
..KKtK.tt.KtKK..
.K.t..Kt.K..t.K.
K..t..ttK...t..K
K..tttttK...t..K
K.....K.K......K
.K...K...K....K.
..KKK.....KKKK..
................
................
"""),
    "spa": ("#58c0e8", "#def3fd", """
...R...R...R....
..RR..RR..RR....
..R...R...R.....
..RR..RR..RR....
...RR..RR..RR...
....R...R...R...
...RR..RR..RR...
................
KKKKKKKKKKKKKKKK
KNBBWWBBBBWWBBNK
KNTTTTTTTTTTTTNK
.KKKKKKKKKKKKKK.
.KNNnNNnNNnNNnK.
.KNNnNNnNNnNNnK.
..KKKKKKKKKKKK..
................
"""),
    "festival": ("#ffd54f", "#fff7d2", """
......KKKK......
.......KK.......
.....KKKKKK.....
...KKYYYYYYKK...
..KRRRRRRRRRrK..
.KRRWRRRRRRRRrK.
.KRWRRRYYRRRRrK.
.KRRRRYYYYRRRrK.
.KBBBBYYYYBBBbK.
.KBBBBBYYBBBBbK.
.KBBBBBBBBBBBbK.
..KBBBBBBBBBbK..
...KKYYYYYYKK...
.....KKKKKK.....
.......RR.......
......RR.R......
"""),
    "stay": ("#8f93d9", "#e8e9fb", """
..........yYY...
.........yY.....
.........yY.....
..........yYY...
KKK.............
KNK.............
KNKKKKKK........
KNKWWWWSKKKKKKK.
KNKWWWWSKVVVVVVK
KNKSSSSSKVVVVVvK
KNKKKKKKKVVVVvvK
KNNNNNNNNNNNNNNK
KnnnnnnnnnnnnnnK
KKKKKKKKKKKKKKKK
KNK..........KNK
KKK..........KKK
"""),
    "nightview": ("#7d74cf", "#dcd9f8", """
............yYY.
......KK...yY...
......KK...yY...
.....KRRK...yYY.
....KKKKKK......
...KWWBBBBK.....
...KKKKKKKK.....
.....KWSK.......
.....KWSK..KKKKK
KKKK.KWSK..KbbbK
KvvK.KWSK..KYbYK
KYvKKKWSKKKKbbbK
KvvKVKWSKVVKYbYK
KYvKVKWSKYVKbbbK
KvvKVKWSKVVKYbYK
KKKKKKKKKKKKKKKK
"""),
    "default": ("#c4b5ee", "#f3eefe", """
.......KK.......
......KYYK......
......KYYK......
.....KYWYyK.....
KKKKKKYWYYKKKKKK
KYYYYYYYYYYYYYyK
.KYYWYYYYYYYyyK.
..KYYYYYYYYyyK..
...KYYYYYYyyK...
...KYYYYYYyyK...
..KYYYYYYYYyyK..
..KYYYYKKYYyyK..
.KYYYKK..KKyyyK.
.KYKK......KKyK.
.KK..........KK.
................
"""),
}

# 뱃지로 만드는 분류다. cafe 와 stay 는 마커에만 있고 뱃지는 음식·역사로 묶인다.
BADGES = [name for name in MOTIFS if name not in {"cafe", "stay", "default"}]
# 단계별 테두리의 밝은 면, 가운데, 그늘이다. 별 개수로도 구분하므로 색만으로 구분하지 않는다.
TIERS = {
    "lv1": ("#ffd9c0", "#eba884", "#c47f62", 1),
    "lv2": ("#ffffff", "#c9d2ee", "#949fca", 2),
    "lv3": ("#fff3b0", "#ffd24d", "#e3a02c", 3),
    "locked": ("#f1eff9", "#d6d2e6", "#b3adcb", 0),
}


def rgba(color: str) -> tuple[int, int, int, int]:
    return (*bytes.fromhex(color[1:]), 255)


def draw_motif(name: str) -> Image.Image:
    rows = MOTIFS[name][2].split()
    if len(rows) != MOTIF or any(len(row) != MOTIF for row in rows):
        raise ValueError(f"{name}: 그림은 {MOTIF}x{MOTIF} 이어야 합니다. {[len(row) for row in rows]}")
    image = Image.new("RGBA", (MOTIF, MOTIF))
    for y, row in enumerate(rows):
        for x, dot in enumerate(row):
            if dot != ".":
                image.putpixel((x, y), rgba(PALETTE[dot]))
    return image


def draw_tile(name: str) -> Image.Image:
    """모서리를 한 칸 깎은 20x20 칸에 그림을 얹는다. 마커 머리와 목록 아이콘이 함께 쓴다."""
    rim, ground, _ = MOTIFS[name]
    image = Image.new("RGBA", (20, 20))
    for y in range(20):
        for x in range(20):
            edge = min(x, y, 19 - x, 19 - y)
            corner = min(x, 19 - x) + min(y, 19 - y)
            if corner < 2:
                continue
            color = INK if edge == 0 or corner == 2 else rim if edge == 1 or corner == 3 else ground
            image.putpixel((x, y), rgba(color))
    image.alpha_composite(draw_motif(name), (2, 2))
    return image


def draw_marker(name: str) -> Image.Image:
    """칸 아래에 뾰족한 꼬리를 달고, 어떤 지도 색 위에서도 보이게 흰 테를 한 칸 두른다."""
    image = Image.new("RGBA", (22, 26))
    image.alpha_composite(draw_tile(name), (1, 1))
    rim = rgba(MOTIFS[name][0])
    for depth, y in enumerate(range(20, 25)):
        half = 5 - depth  # 꼬리의 안쪽 절반 폭이다. 마지막 줄은 먹선만 남는다.
        for x in range(11 - half, 11 + half):
            inside = 11 - half < x < 10 + half
            image.putpixel((x, y), rim if inside or y == 20 else rgba(INK))
    filled = {(x, y) for y in range(26) for x in range(22) if image.getpixel((x, y))[3]}
    for x, y in filled:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            spot = (x + dx, y + dy)
            if spot not in filled and 0 <= spot[0] < 22 and 0 <= spot[1] < 26:
                image.putpixel(spot, rgba("#ffffff"))
    return image


def draw_badge(name: str, stage: str) -> Image.Image:
    light, middle, dark, stars = TIERS[stage]
    locked = stage == "locked"
    image = Image.new("RGBA", (32, 32))
    for y in range(29):
        for x in range(2, 30):
            distance = ((x - 15.5) ** 2 + (y - 13.5) ** 2) ** 0.5
            if distance > 14:
                continue
            if distance > 13:
                color = INK if not locked else "#8e87ad"
            elif distance > 11.2:
                slope = (x - 15.5) + (y - 13.5)
                color = light if slope < -9 else dark if slope > 9 else middle
            else:
                color = MOTIFS[name][1] if not locked else "#e9e6f4"
            image.putpixel((x, y), rgba(color))
    motif = draw_motif(name)
    if locked:
        motif = Image.composite(Image.new("RGBA", motif.size, rgba("#aaa3c6")), Image.new("RGBA", motif.size), motif.getchannel("A"))
    image.alpha_composite(motif, (8, 5))
    if stars:
        # 아래쪽 띠에 단계 수만큼 네모 별을 놓는다.
        left, right = 15 - stars * 2 - 1, 16 + stars * 2 + 1
        for y in range(24, 31):
            for x in range(left, right + 1):
                corner = min(x - left, right - x) + min(y - 24, 30 - y)
                if corner >= 1:
                    edge = x in (left, right) or y in (24, 30) or corner == 1
                    image.putpixel((x, y), rgba(INK if edge else dark))
        for index in range(stars):
            start = 16 - stars * 2 + index * 4 + 1
            for x in (start, start + 1):
                for y in (26, 27, 28):
                    image.putpixel((x, y), rgba("#ffffff" if y < 28 else light))
    return image


def write_svg(image: Image.Image, path: Path) -> None:
    """같은 색이 가로로 이어진 칸을 묶고 색마다 path 하나로 저장한다."""
    runs: dict[str, list[str]] = {}
    for y in range(image.height):
        x = 0
        while x < image.width:
            pixel = image.getpixel((x, y))
            start = x
            while x < image.width and image.getpixel((x, y)) == pixel:
                x += 1
            if pixel[3]:
                runs.setdefault("#%02x%02x%02x" % pixel[:3], []).append(f"M{start} {y}h{x - start}v1h-{x - start}z")
    paths = "".join(f'<path fill="{color}" d="{"".join(parts)}"/>' for color, parts in runs.items())
    path.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{image.width * 2}" height="{image.height * 2}" '
        f'viewBox="0 0 {image.width} {image.height}" shape-rendering="crispEdges">{paths}</svg>\n',
        encoding="utf-8", newline="\n",
    )


def main() -> None:
    for name in MOTIFS:
        write_svg(draw_marker(name), ASSETS / f"markers/marker-{name}.svg")
        write_svg(draw_tile(name), ASSETS / f"markers/icon-{name}.svg")
    for name in BADGES:
        for stage in TIERS:
            badge = draw_badge(name, stage)
            badge.resize((64, 64), Image.Resampling.NEAREST).save(ASSETS / f"badge/badge_{name}_{stage}_64.png", optimize=True)


if __name__ == "__main__":
    main()
