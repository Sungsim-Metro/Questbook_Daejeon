# 음식점·카페·숙박이 시장이나 역사로 뭉뚱그려지지 않는지 검증한다.
import pytest

from questbook_api.domain.place_kind import classify_place_kind


@pytest.mark.parametrize("category,title,content_type,codes,expected", [
    ("market", "훈불", "39", ("FD", "FD01"), "food"),
    ("market", "중앙시장 칼국수", "39", (), "food"),
    ("market", "성심당 본점", "39", ("FD",), "bread"),
    ("market", "어느 카페", "39", ("FD",), "cafe"),
    ("market", "이름만으로 모르는 곳", "39", ("A05", "A0502", "A05020900"), "cafe"),
    ("market", "대전중앙시장", "38", ("SH",), "market"),
    ("downtown", "유성온천 호텔", "32", ("AC",), "stay"),
    ("downtown", "대전 0시 축제", "15", (), "festival"),
    ("downtown", "대전시립미술관", "14", (), "culture"),
    ("mobility", "유성 골프장", "28", ("LS",), "sport"),
    ("mobility", "타슈 대여소", "28", ("LS",), ""),
    ("science", "국립중앙과학관", "14", (), ""),
    ("nature", "장태산자연휴양림", "12", ("NA",), ""),
    ("downtown", "은행동 스카이로드", "12", (), ""),
])
def test_classify_place_kind(category, title, content_type, codes, expected):
    assert classify_place_kind(category, title, content_type, codes) == expected
