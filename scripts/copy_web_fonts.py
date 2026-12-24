"""본문 글꼴 Pretendard와 손글씨 Jua를 앱 폴더로 옮기고, 글자 묶음을 적은 CSS를 만든다.

글꼴을 바깥 서버에서 받으면 앱을 열 때마다 그 회사에 접속 주소가 전달되므로 앱과 함께 제공한다.
두 묶음 모두 화면에 있는 글자의 파일만 내려받게 나뉘어 있다. 글꼴 판을 올릴 때만 다시 실행한다.

실행: python scripts/copy_web_fonts.py <pretendard 패키지 폴더> <@fontsource/jua 패키지 폴더>
원본: https://registry.npmjs.org/pretendard/-/pretendard-1.3.9.tgz, https://registry.npmjs.org/@fontsource/jua/-/jua-5.3.1.tgz
      (둘 다 SIL Open Font License 1.1)
"""
import re
import shutil
import sys
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "apps/user-web"
FONTS = APP / "public/assets/fonts"

# 변수 의미: 늦게 온 글꼴로 바뀔 때 줄이 다시 나뉘지 않게, 기기 글꼴의 폭과 높이를 Pretendard에 맞춘 대체 글꼴이다.
# 한글 한 글자의 폭(글자 크기 대비)이 Pretendard 0.864, 본고딕 0.92, 맑은 고딕 0.92, 애플 산돌고딕 0.865라 그 비율로 줄인다.
FALLBACK = """
@font-face {
  font-family: "Pretendard Fallback";
  src: local("Noto Sans CJK KR"), local("Noto Sans KR"), local("NotoSansCJKkr-Regular"), local("Malgun Gothic");
  size-adjust: 94%;
  ascent-override: 101%;
  descent-override: 26%;
  line-gap-override: 0%;
}
"""


def copy_family(css_path: Path, folder: str, pattern: str, prefix: str) -> str:
    """
    입력: 패키지의 CSS 경로, 앱 안의 글꼴 폴더 이름, CSS에서 woff2 주소를 찾는 정규식, 파일 이름 앞말.
    출력: 주소를 앱 안으로 바꾼 @font-face 글.
    역할: 쓰는 파일만 옮기고 이름을 짧게 줄인다.
    호출 예시: css = copy_family(css, "pretendard", r"url\\((\\S+?woff2)\\)", "p")
    """
    target = FONTS / folder
    shutil.rmtree(target, ignore_errors=True)
    target.mkdir(parents=True)
    faces = []
    for index, block in enumerate(re.findall(r"@font-face\s*{[^}]*}", css_path.read_text(encoding="utf-8"))):
        source = css_path.parent / re.search(pattern, block)[1]
        shutil.copyfile(source, target / f"{prefix}{index}.woff2")
        family = re.search(r"font-family:\s*'([^']+)'", block)[1]
        weight = re.search(r"font-weight:\s*([^;]+);", block)[1]
        ranges = re.search(r"unicode-range:\s*([^;]+);", block)[1].replace(", ", ",").upper()
        faces.append(
            f'@font-face{{font-family:"{family}";font-weight:{weight};font-display:swap;'
            f'src:url("../assets/fonts/{folder}/{prefix}{index}.woff2") format("woff2");unicode-range:{ranges}}}'
        )
    return "\n".join(faces) + "\n"


def main() -> None:
    """
    입력: 명령줄로 받은 두 패키지 폴더.
    출력: src/pretendard.css, src/jua.css와 글꼴 파일.
    역할: 받아 둔 npm 패키지에서 앱이 쓰는 것만 옮긴다.
    호출 예시: python scripts/copy_web_fonts.py package-pretendard package-jua
    """
    pretendard, jua = (Path(argument) for argument in sys.argv[1:3])
    note = "/* scripts/copy_web_fonts.py가 만듭니다. 손으로 고치지 않습니다. */\n"
    (APP / "src/pretendard.css").write_text(note + FALLBACK.lstrip() + copy_family(
        pretendard / "dist/web/variable/pretendardvariable-dynamic-subset.css", "pretendard", r"url\((\S+?woff2)\)", "p",
    ), encoding="utf-8")
    (APP / "src/jua.css").write_text(note + copy_family(jua / "400.css", "jua", r"url\((\S+?woff2)\)", "j"), encoding="utf-8")
    shutil.copyfile(pretendard / "dist/LICENSE.txt", FONTS / "Pretendard-LICENSE.txt")
    shutil.copyfile(jua / "LICENSE", FONTS / "Jua-LICENSE.txt")


if __name__ == "__main__":
    main()
