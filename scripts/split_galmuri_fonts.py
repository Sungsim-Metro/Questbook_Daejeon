"""도트 글꼴 Galmuri11을 자주 쓰는 글자, 드문 한글, 한자와 가나로 나눈다.

원본은 한글 11,172자와 한자를 모두 담아 505KB와 167KB다. 화면에 있는 글자의 묶음만 내려받도록 나누고,
묶음마다 맡는 글자를 적은 src/fonts.css도 함께 만든다. 글꼴 판을 올릴 때만 다시 실행한다.

실행: pip install fonttools brotli && python scripts/split_galmuri_fonts.py <Galmuri11.woff2와 Galmuri11-Bold.woff2가 있는 폴더>
원본: https://github.com/quiple/galmuri/releases (2.40.3, SIL Open Font License 1.1)
"""
import sys
from pathlib import Path

from fontTools import subset

APP = Path(__file__).resolve().parents[1] / "apps/user-web"
FONTS = APP / "public/assets/fonts"

# 변수 의미: 이름 뒤에 붙는 말별 굵기다.
WEIGHTS = {"": 400, "-Bold": 700}

# 변수 의미: 생활에서 쓰는 한글 2,350자(KS X 1001)다. 장소 이름은 거의 모두 이 안에 있다.
COMMON_HANGUL = {
    ord(bytes([lead, trail]).decode("euc-kr")) for lead in range(0xB0, 0xC9) for trail in range(0xA1, 0xFF)
}

# 변수 의미: 나머지 한글, 한자와 가나와 옛 자모의 범위다.
HANGUL = [(0xAC00, 0xD7A3)]
EAST_ASIAN = [(0x1100, 0x11FF), (0x2E80, 0x312F), (0x3190, 0x9FFF), (0xA960, 0xA97F), (0xD7B0, 0xD7FF), (0xF900, 0xFAFF), (0x20000, 0x3FFFF)]


def is_in(code: int, ranges: list[tuple[int, int]]) -> bool:
    """
    입력: 글자 코드, (처음, 끝) 범위 목록.
    출력: 범위 안에 있는지 여부.
    역할: 글자가 어느 묶음에 드는지 가린다.
    호출 예시: is_in(ord("힣"), HANGUL) is True
    """
    return any(first <= code <= last for first, last in ranges)


def to_ranges(codes: set[int]) -> list[tuple[int, int]]:
    """
    입력: 글자 코드 집합.
    출력: 이어진 코드끼리 묶은 (처음, 끝) 목록.
    역할: unicode-range를 짧게 적는다.
    호출 예시: to_ranges({1, 2, 5}) == [(1, 2), (5, 5)]
    """
    ranges: list[tuple[int, int]] = []
    for code in sorted(codes):
        if ranges and ranges[-1][1] == code - 1:
            ranges[-1] = (ranges[-1][0], code)
        else:
            ranges.append((code, code))
    return ranges


# 변수 의미: 도트 글꼴이 늦게 와도 제목 줄이 다시 나뉘지 않게, 기기 글꼴의 폭과 높이를 Galmuri11에 맞춘 대체 글꼴이다.
# 한글 한 글자의 폭(글자 크기 대비)이 Galmuri11 1.0, 본고딕과 맑은 고딕 0.92라 그 비율로 키운다.
FALLBACK = """@font-face {
  font-family: "Galmuri11 Fallback";
  src: local("Noto Sans CJK KR"), local("Noto Sans KR"), local("NotoSansCJKkr-Bold"), local("Malgun Gothic");
  size-adjust: 109%;
  ascent-override: 92%;
  descent-override: 15%;
  line-gap-override: 15%;
}
"""


def write_part(source: Path, name: str, codes: set[int]) -> None:
    """
    입력: 원본 글꼴 경로, 만들 파일 이름, 담을 글자 코드.
    출력: 없음.
    역할: 고른 글자만 담은 woff2를 만든다.
    호출 예시: write_part(Path("Galmuri11.woff2"), "galmuri11-main.woff2", codes)
    """
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    font = subset.load_font(str(source), options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=codes)
    subsetter.subset(font)
    subset.save_font(font, str(FONTS / name), options)
    print(name, len(codes), "자", (FONTS / name).stat().st_size // 1024, "KB")


def main(folder: Path) -> None:
    """
    입력: 원본 글꼴이 있는 폴더.
    출력: 없음.
    역할: 굵기마다 세 묶음을 만들고 src/fonts.css를 새로 쓴다.
    호출 예시: main(Path("galmuri"))
    """
    rules = []
    for suffix, weight in WEIGHTS.items():
        source = folder / f"Galmuri11{suffix}.woff2"
        every = set(subset.load_font(str(source), subset.Options()).getBestCmap())
        parts = {
            "east": ({code for code in every if is_in(code, EAST_ASIAN)}, EAST_ASIAN),
            "rare": ({code for code in every if is_in(code, HANGUL)} - COMMON_HANGUL, HANGUL),
        }
        main_codes = every - parts["east"][0] - parts["rare"][0]
        parts["main"] = (main_codes, to_ranges(main_codes))
        # 범위가 겹치면 뒤에 적은 것이 먼저 쓰입니다. 그래서 자주 쓰는 묶음을 맨 뒤에 둡니다.
        for part, (codes, ranges) in parts.items():
            name = f"galmuri11{suffix.lower()}-{part}.woff2"
            write_part(source, name, codes)
            listed = ",".join(f"U+{first:X}" + (f"-{last:X}" if last > first else "") for first, last in ranges)
            rules.append(
                '@font-face {\n  font-family: "Galmuri11";\n'
                f"  font-weight: {weight};\n  font-display: swap;\n"
                f'  src: url("../assets/fonts/{name}") format("woff2");\n  unicode-range: {listed};\n}}\n'
            )
    head = "/* scripts/split_galmuri_fonts.py가 만듭니다. 손으로 고치지 않습니다.\n   화면에 있는 글자의 묶음만 받도록 도트 글꼴을 셋으로 나눴습니다. */\n\n"
    (APP / "src/fonts.css").write_text(head + FALLBACK + "\n" + "\n".join(rules), encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
