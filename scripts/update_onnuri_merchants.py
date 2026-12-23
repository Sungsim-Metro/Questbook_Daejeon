"""전국 온누리상품권 가맹점 CSV에서 대전 가맹점만 골라 앱이 읽는 압축 파일로 바꾼다.

원본: https://www.data.go.kr/data/3060079/fileData.do (이용허락범위 제한 없음)
사용법: python scripts/update_onnuri_merchants.py <내려받은 CSV> <기준일 YYYYMMDD>
"""
from __future__ import annotations

import csv
import gzip
import io
from pathlib import Path
import sys

SOURCE_DIRECTORY = Path(__file__).resolve().parent.parent / "services/app-api/src"
OUTPUT_DIRECTORY = SOURCE_DIRECTORY / "questbook_api/data"
sys.path.insert(0, str(SOURCE_DIRECTORY))

from questbook_api.integrations.onnuri.client import read_merchant  # noqa: E402


def main() -> int:
    if len(sys.argv) != 3 or not (sys.argv[2].isdigit() and len(sys.argv[2]) == 8):
        print(__doc__)
        return 2
    raw = Path(sys.argv[1]).read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp949")
    rows = list(csv.DictReader(io.StringIO(text, newline="")))
    # 앱이 API 응답을 읽을 때와 같은 함수로 대전 가맹점만 고른다.
    merchants = {merchant for row in rows if (merchant := read_merchant(row)) is not None}
    if not merchants:
        print("대전 가맹점을 찾지 못했습니다. 항목 이름이 바뀌었는지 확인해 주세요.")
        return 1

    OUTPUT_DIRECTORY.mkdir(parents=True, exist_ok=True)
    output = OUTPUT_DIRECTORY / f"onnuri_merchants_{sys.argv[2]}.csv.gz"
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(["name", "address", "market", "paper", "digital"])
    writer.writerows(sorted(
        (item.name, item.address, item.market_name, "Y" if item.accepts_paper else "N", "Y" if item.accepts_digital else "N")
        for item in merchants
    ))
    # mtime을 고정해 내용이 같으면 파일도 같게 만든다.
    output.write_bytes(gzip.compress(buffer.getvalue().encode("utf-8"), mtime=0))
    print(f"원본 {len(rows)}행, 대전 {len(merchants)}행 -> {output} ({output.stat().st_size // 1024}KB)")
    for old_file in OUTPUT_DIRECTORY.glob("onnuri_merchants_*.csv.gz"):
        if old_file != output:
            print(f"이전 자료가 남아 있습니다. 확인 후 지워 주세요: {old_file}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
