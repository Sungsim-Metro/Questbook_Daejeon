"""대전시 온통대전 가맹점 CSV를 앱이 읽는 압축 파일로 바꾼다.

원본: https://www.data.go.kr/data/15178402/fileData.do (분기 갱신, 이용허락범위 제한 없음)
사용법: python scripts/update_ontong_merchants.py <내려받은 CSV> <기준일 YYYYMMDD>
"""
from __future__ import annotations

import csv
import gzip
import io
from pathlib import Path
import sys

OUTPUT_DIRECTORY = Path(__file__).resolve().parent.parent / "services/app-api/src/questbook_api/data"


def main() -> int:
    if len(sys.argv) != 3 or not (sys.argv[2].isdigit() and len(sys.argv[2]) == 8):
        print(__doc__)
        return 2
    raw = Path(sys.argv[1]).read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp949")
    reader = csv.DictReader(io.StringIO(text))
    if reader.fieldnames is None or not {"가맹점명", "주소"} <= set(reader.fieldnames):
        print(f"예상한 항목이 없습니다: {reader.fieldnames}")
        return 1
    rows = [(row["가맹점명"].strip(), row["주소"].strip()) for row in reader]
    unique_rows = sorted({row for row in rows if all(row)})

    OUTPUT_DIRECTORY.mkdir(parents=True, exist_ok=True)
    output = OUTPUT_DIRECTORY / f"ontong_merchants_{sys.argv[2]}.csv.gz"
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(["name", "address"])
    writer.writerows(unique_rows)
    # mtime을 고정해 내용이 같으면 파일도 같게 만든다.
    output.write_bytes(gzip.compress(buffer.getvalue().encode("utf-8"), mtime=0))
    print(f"원본 {len(rows)}행, 중복 제외 {len(unique_rows)}행 -> {output} ({output.stat().st_size // 1024}KB)")
    for old_file in OUTPUT_DIRECTORY.glob("ontong_merchants_*.csv.gz"):
        if old_file != output:
            print(f"이전 자료가 남아 있습니다. 확인 후 지워 주세요: {old_file}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
