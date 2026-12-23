"""대전 대표 명소의 지도 마커와 목록 아이콘을 도트로 그린다.

분류 마커(build_pixel_markers.py)는 네모 칸 안의 그림이고, 명소는 칸 없이 건물이나 물건 모양이
그대로 보이는 그림이다. 크기와 좌표점은 분류 마커와 같아서 화면 코드는 둘을 똑같이 다룬다.
- 마커   assets/markers/marker-spot-<이름>.svg  22x26 도트
- 아이콘 assets/markers/icon-spot-<이름>.svg    20x20 도트
어떤 장소에 어떤 그림을 쓰는지는 apps/user-web/src/map-places.js 의 LANDMARKS 가 정한다.

실행: pip install pillow && python scripts/build_landmark_markers.py
"""
from collections.abc import Callable

from PIL import Image, ImageDraw

from build_pixel_markers import ASSETS, PALETTE, rgba, write_svg

# 명소 그림을 그리는 칸이다. 바깥 한 칸은 먹선이 쓰므로 안쪽 18x18(1~18)에만 색을 칠한다.
SIZE = 20
Box = tuple[int, int, int, int]


class Pen:
    """팔레트 글자로 도형을 칠하는 붓이다. 좌표는 양 끝 칸을 모두 포함한다."""

    def __init__(self) -> None:
        self.image = Image.new("RGBA", (SIZE, SIZE))
        self.draw = ImageDraw.Draw(self.image)

    def box(self, area: Box, color: str) -> None:
        self.draw.rectangle(area, fill=rgba(PALETTE[color]))

    def oval(self, area: Box, color: str) -> None:
        self.draw.ellipse(area, fill=rgba(PALETTE[color]))

    def shape(self, points: list[tuple[int, int]], color: str) -> None:
        self.draw.polygon(points, fill=rgba(PALETTE[color]))

    def line(self, points: list[tuple[int, int]], color: str) -> None:
        self.draw.line(points, fill=rgba(PALETTE[color]))

    def dots(self, points: list[tuple[int, int]], color: str) -> None:
        self.draw.point(points, fill=rgba(PALETTE[color]))


def sungsimdang(pen: Pen) -> None:
    """성심당: 튀김소보로."""
    pen.oval((1, 3, 18, 17), "o")
    pen.oval((1, 2, 17, 15), "O")
    pen.oval((3, 3, 13, 10), "Y")
    pen.dots([(5, 5), (9, 4), (12, 6), (7, 8), (4, 9), (10, 9), (14, 9), (6, 12), (12, 12), (15, 12), (9, 13)], "n")
    pen.dots([(6, 5), (10, 4), (8, 8), (5, 9), (11, 9), (7, 12), (13, 12)], "C")


def arboretum(pen: Pen) -> None:
    """한밭수목원: 유리 온실과 나무."""
    pen.oval((1, 2, 9, 11), "G")
    pen.oval((2, 3, 6, 6), "T")
    pen.box((4, 11, 5, 17), "n")
    pen.oval((7, 6, 18, 20), "B")
    pen.box((7, 13, 18, 17), "B")
    pen.box((1, 18, 18, 18), "g")
    pen.line([(9, 10), (11, 8)], "W")
    pen.line([(12, 6), (12, 17)], "W")
    pen.line([(7, 13), (18, 13)], "W")
    pen.box((15, 14, 16, 17), "G")
    pen.box((9, 15, 10, 17), "G")
    pen.dots([(3, 9), (7, 5), (6, 8)], "g")


def hot_spring(pen: Pen) -> None:
    """유성온천: 김이 오르는 돌 족욕탕."""
    for x in (5, 10, 15):
        pen.line([(x, 1), (x - 1, 2), (x - 1, 3), (x, 4), (x + 1, 5), (x, 6)], "R")
    pen.oval((1, 7, 18, 17), "s")
    pen.oval((1, 7, 18, 15), "S")
    pen.oval((3, 9, 16, 14), "t")
    pen.oval((3, 9, 16, 13), "T")
    pen.line([(6, 11), (9, 11)], "W")
    pen.line([(11, 12), (13, 12)], "W")


def hanbit_tower(pen: Pen) -> None:
    """한빛탑: 엑스포 때 세운 전망탑."""
    pen.box((9, 1, 10, 5), "R")
    pen.shape([(8, 6), (11, 6), (13, 17), (6, 17)], "W")
    pen.shape([(10, 6), (11, 6), (13, 17), (10, 17)], "S")
    pen.oval((2, 6, 17, 11), "B")
    pen.box((3, 9, 16, 10), "b")
    pen.dots([(5, 9), (8, 9), (11, 9), (14, 9)], "Y")
    pen.box((3, 17, 16, 18), "V")


def expo_bridge(pen: Pen) -> None:
    """엑스포다리: 빨강과 파랑 아치가 엇갈린 다리."""
    pen.draw.arc((1, 3, 15, 23), 180, 360, fill=rgba(PALETTE["R"]), width=2)
    pen.draw.arc((5, 5, 18, 21), 180, 360, fill=rgba(PALETTE["b"]), width=2)
    pen.box((1, 13, 18, 14), "W")
    pen.box((1, 15, 18, 15), "S")
    pen.box((1, 16, 18, 18), "T")
    pen.dots([(3, 17), (4, 17), (9, 17), (10, 17), (15, 17), (16, 17)], "W")


def science_museum(pen: Pen) -> None:
    """국립중앙과학관: 둥근 천체관과 고리 달린 행성."""
    pen.oval((2, 5, 17, 21), "V")
    pen.box((1, 13, 18, 18), "W")
    pen.oval((4, 7, 9, 11), "S")
    pen.box((8, 14, 11, 18), "b")
    for x in (3, 5, 13, 15):
        pen.box((x, 15, x, 16), "B")
    pen.oval((11, 1, 16, 6), "Y")
    pen.line([(9, 5), (18, 2)], "o")


def o_world(pen: Pen) -> None:
    """오월드: 대관람차."""
    pen.oval((2, 1, 17, 16), "P")
    pen.oval((4, 3, 15, 14), "C")
    pen.line([(9, 9), (4, 18)], "v")
    pen.line([(10, 9), (15, 18)], "v")
    pen.line([(9, 3), (9, 14)], "p")
    pen.line([(4, 8), (15, 8)], "p")
    for index, (x, y) in enumerate([(9, 1), (15, 4), (16, 8), (14, 13), (4, 13), (2, 8), (3, 4)]):
        pen.box((x, y, x + 1, y + 1), "YBGROTV"[index])
    pen.box((9, 8, 10, 9), "R")
    pen.box((3, 18, 16, 18), "v")


def jangtaesan(pen: Pen) -> None:
    """장태산: 뾰족한 메타세쿼이아 숲과 하늘길."""
    for center, top, color, shade in ((4, 4, "g", "t"), (15, 4, "g", "t"), (9, 1, "G", "g")):
        pen.shape([(center, top), (center + 3, 15), (center - 3, 15)], color)
        pen.line([(center + 1, top + 4), (center + 3, 15)], shade)
        pen.box((center, 16, center, 18), "n")
    pen.box((1, 12, 18, 13), "O")
    pen.dots([(2, 11), (6, 11), (12, 11), (17, 11)], "O")
    pen.box((1, 18, 18, 18), "g")


def gyejoksan(pen: Pen) -> None:
    """계족산: 봉우리 사이로 굽이도는 황톳길."""
    pen.shape([(6, 1), (13, 14), (1, 14), (1, 10)], "G")
    pen.shape([(14, 3), (18, 10), (18, 14), (8, 14)], "g")
    pen.box((1, 13, 18, 18), "G")
    # 멀리서 가까이로 올수록 넓어지는 길이다.
    pen.box((10, 8, 11, 8), "O")
    for y, left, right in ((9, 10, 13), (10, 12, 14), (11, 8, 14), (12, 5, 12), (13, 4, 8), (14, 4, 10), (15, 6, 14), (16, 9, 16), (17, 9, 17), (18, 8, 17)):
        pen.box((left, y, right, y), "O")
        pen.dots([(right, y)], "o")


def daedong(pen: Pen) -> None:
    """대동하늘공원: 언덕 위 풍차."""
    pen.oval((-3, 14, 22, 26), "G")
    pen.shape([(8, 7), (11, 7), (13, 17), (6, 17)], "C")
    pen.shape([(10, 7), (11, 7), (13, 17), (10, 17)], "S")
    pen.box((8, 5, 11, 7), "R")
    pen.box((9, 14, 10, 17), "n")
    pen.line([(3, 1), (16, 14)], "W")
    pen.line([(4, 1), (16, 13)], "b")
    pen.line([(16, 1), (3, 14)], "W")
    pen.line([(15, 1), (3, 13)], "b")
    pen.box((9, 7, 10, 8), "Y")


def ppuri_park(pen: Pen) -> None:
    """뿌리공원: 뿌리가 땅속으로 뻗은 나무."""
    pen.oval((2, 1, 17, 10), "G")
    pen.oval((4, 2, 10, 6), "T")
    pen.dots([(13, 4), (15, 6), (12, 8), (6, 8), (9, 7)], "g")
    pen.box((8, 9, 11, 12), "N")
    pen.box((11, 9, 11, 12), "n")
    pen.box((1, 12, 18, 18), "C")
    pen.box((1, 12, 7, 12), "g")
    pen.box((12, 12, 18, 12), "g")
    pen.box((8, 12, 11, 14), "N")
    for points in ([(8, 13), (5, 14), (3, 17)], [(9, 14), (8, 18)], [(10, 14), (12, 18)], [(11, 13), (14, 14), (16, 17)]):
        pen.line(points, "n")


def daecheong_lake(pen: Pen) -> None:
    """대청호: 산으로 둘러싸인 호수와 돛단배."""
    pen.shape([(5, 3), (11, 11), (1, 11), (1, 8)], "G")
    pen.shape([(14, 4), (18, 9), (18, 11), (8, 11)], "g")
    pen.box((1, 11, 18, 18), "B")
    pen.box((1, 16, 18, 18), "b")
    pen.shape([(10, 6), (10, 13), (14, 13)], "W")
    pen.shape([(8, 8), (8, 13), (6, 13)], "R")
    pen.box((5, 14, 14, 15), "N")
    pen.dots([(2, 13), (3, 13), (16, 14), (17, 14), (3, 17), (4, 17), (11, 17), (12, 17)], "W")


def ballpark(pen: Pen) -> None:
    """한화생명 볼파크: 관중석이 둘러싼 야구장과 야구공."""
    pen.oval((1, 8, 18, 18), "O")
    pen.oval((3, 10, 16, 18), "G")
    pen.shape([(10, 14), (13, 16), (10, 18), (7, 16)], "N")
    pen.oval((4, 1, 15, 12), "K")
    pen.oval((5, 1, 14, 10), "W")
    pen.line([(7, 2), (8, 4), (8, 7), (7, 9)], "R")
    pen.line([(12, 2), (11, 4), (11, 7), (12, 9)], "R")


def sky_road(pen: Pen) -> None:
    """스카이로드: 으능정이 거리의 영상 지붕."""
    pen.shape([(1, 5), (5, 1), (18, 1), (18, 7), (14, 10), (1, 10)], "v")
    pen.box((2, 4, 17, 7), "V")
    pen.oval((3, 3, 7, 7), "P")
    pen.oval((10, 2, 16, 7), "B")
    pen.dots([(9, 3), (8, 7), (17, 2), (13, 8), (5, 9), (2, 8)], "Y")
    pen.dots([(12, 4), (4, 4)], "W")
    pen.box((2, 11, 3, 17), "S")
    pen.box((16, 9, 17, 17), "S")
    pen.box((1, 17, 18, 18), "C")
    pen.box((7, 13, 8, 17), "R")
    pen.box((11, 13, 12, 17), "T")
    pen.box((7, 12, 8, 12), "C")
    pen.box((11, 12, 12, 12), "C")


# 파일 이름에 쓰는 명소 이름과 그리는 함수다.
SPOTS: dict[str, Callable[[Pen], None]] = {
    "sungsimdang": sungsimdang, "arboretum": arboretum, "hotspring": hot_spring, "hanbit": hanbit_tower,
    "expobridge": expo_bridge, "science": science_museum, "oworld": o_world, "jangtaesan": jangtaesan,
    "gyejoksan": gyejoksan, "daedong": daedong, "ppuri": ppuri_park, "daecheong": daecheong_lake,
    "ballpark": ballpark, "skyroad": sky_road,
}


def add_rim(image: Image.Image, color: str) -> None:
    """칠한 칸과 맞닿은 빈칸을 한 겹 두른다."""
    filled = {(x, y) for y in range(image.height) for x in range(image.width) if image.getpixel((x, y))[3]}
    for x, y in filled:
        for spot in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if spot not in filled and 0 <= spot[0] < image.width and 0 <= spot[1] < image.height:
                image.putpixel(spot, rgba(color))


def draw_icon(name: str) -> Image.Image:
    pen = Pen()
    SPOTS[name](pen)
    # 먹선이 들어갈 바깥 한 칸은 비운다.
    icon = Image.new("RGBA", (SIZE, SIZE))
    icon.paste(pen.image.crop((1, 1, SIZE - 1, SIZE - 1)), (1, 1))
    add_rim(icon, PALETTE["K"])
    return icon


def draw_marker(name: str) -> Image.Image:
    """그림 아래에 노란 꼬리를 달아 좌표를 가리키고, 지도 위에서 잘 보이게 흰 테를 두른다."""
    image = Image.new("RGBA", (22, 26))
    for depth, y in enumerate(range(20, 25)):
        half = 5 - depth
        for x in range(11 - half, 11 + half):
            image.putpixel((x, y), rgba(PALETTE["Y" if 11 - half < x < 10 + half else "K"]))
    image.alpha_composite(draw_icon(name), (1, 1))
    add_rim(image, PALETTE["W"])
    return image


def main() -> None:
    for name in SPOTS:
        write_svg(draw_marker(name), ASSETS / f"markers/marker-spot-{name}.svg")
        write_svg(draw_icon(name), ASSETS / f"markers/icon-spot-{name}.svg")


if __name__ == "__main__":
    main()
