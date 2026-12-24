"""퀘스트로 만나는 꿈씨패밀리 옷차림과 특별 꿈돌이의 목록과 집계 기준이다.

테마 꿈돌이 Lv.1~3 다음의 목표이자, 테마와 상관없이 대전 곳곳을 다닌 사람에게 주는 보상이다.
수는 같은 퀘스트를 한 번만 세는 서로 다른 완료를 기준으로 한다.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import re

KST = timezone(timedelta(hours=9))
DISTRICTS = ("동구", "중구", "서구", "유성구", "대덕구")
DISTRICT_PATTERN = re.compile(rf"대전\S*\s+({'|'.join(DISTRICTS)})(?=\s|$)")

# 테마 코드, 꿈씨패밀리 이름, 필요한 완료 수, 표시 이름, 한 줄 소개.
FAMILY_OUTFITS = (
    ("science", "kkumbichi", 4, "실험실 꿈빛이", "플라스크마다 궁금한 것이 가득한 꿈빛이예요."),
    ("science", "nebeu", 6, "별 관측 네브", "고향 별 이야기를 들려주러 온 네브예요."),
    ("bread", "kkumsuni", 4, "제빵사 꿈순이", "갓 구운 빵을 안고 온 꿈순이예요."),
    ("bread", "twins", 6, "소보로 꿈별이·꿈달이", "소보로빵을 모자처럼 쓴 막내들이에요."),
    ("food", "eunsuni", 4, "칼국수 은순이", "따끈한 칼국수를 끓여 온 은순이예요."),
    ("food", "doreu", 6, "요리사 도르", "달걀을 노릇하게 부치는 도르예요."),
    ("nature", "kkumgyeol", 4, "새싹 꿈결이", "화분의 새싹을 가만히 지켜보는 꿈결이예요."),
    ("nature", "mongmong", 6, "꽃놀이 몽몽", "네잎클로버를 찾아낸 몽몽이에요."),
    ("sport", "geumdori", 4, "응원단장 금돌이", "응원 막대를 힘껏 흔드는 금돌이예요."),
    ("sport", "twins", 6, "야구단 꿈별이·꿈달이", "공과 방망이를 나눠 챙긴 막내들이에요."),
    ("downtown", "eunsuni", 4, "족두리 은순이", "족두리를 곱게 쓴 은순이예요."),
    ("downtown", "geumdori", 6, "선비 금돌이", "갓을 쓰고 부채를 든 금돌이예요."),
    ("culture", "kkumdongi", 4, "화가 꿈동이", "꿈에서 본 풍경을 그리는 꿈동이예요."),
    ("culture", "kkumgyeol", 6, "책벌레 꿈결이", "책 한 권이면 하루가 짧은 꿈결이예요."),
    ("market", "doreu", 4, "장보기 도르", "양손 가득 장을 본 도르예요."),
    ("market", "kkumsuni", 6, "시장 나들이 꿈순이", "바구니에 꽃과 과일을 담은 꿈순이예요."),
    ("mobility", "kkumnuri", 4, "타슈 여행자 꿈누리", "안전모를 쓰고 어디든 달려가는 꿈누리예요."),
    ("mobility", "kkumbichi", 6, "안전 대장 꿈빛이", "깃발을 들고 길을 살피는 꿈빛이예요."),
    ("hotspring", "kkumdongi", 4, "온천 꿈동이", "온천물에 몸을 담근 꿈동이예요."),
    ("hotspring", "nebeu", 6, "족욕 네브", "노란 오리와 함께 쉬는 네브예요."),
    ("festival", "mongmong", 4, "잔치 몽몽", "고깔을 쓰고 잔치에 온 몽몽이에요."),
    ("festival", "kkumnuri", 6, "풍선 꿈누리", "양손에 풍선을 든 꿈누리예요."),
)

# 그림 이름, 집계 이름, 필요한 완료 수, 표시 이름, 만나는 방법, 한 줄 소개.
SPECIALS = (
    ("donggu_lv1", "district:동구", 2, "대전역 꿈돌이", "동구에서 퀘스트 2회 성공", "대전역에서 여행자를 맞이하는 꿈돌이예요."),
    ("junggu_lv1", "district:중구", 2, "보문산 꿈돌이", "중구에서 퀘스트 2회 성공", "보문산을 오르는 꿈돌이예요."),
    ("seogu_lv1", "district:서구", 2, "장태산 꿈돌이", "서구에서 퀘스트 2회 성공", "메타세쿼이아 숲을 산책하는 꿈돌이예요."),
    ("yuseong_lv1", "district:유성구", 2, "한빛탑 꿈돌이", "유성구에서 퀘스트 2회 성공", "한빛탑 앞에서 엑스포를 떠올리는 꿈돌이예요."),
    ("daedeok_lv1", "district:대덕구", 2, "계족산 꿈돌이", "대덕구에서 퀘스트 2회 성공", "계족산 황톳길을 맨발로 걸은 꿈돌이예요."),
    ("spring_lv1", "season:spring", 3, "벚꽃 꿈돌이", "봄(3~5월)에 퀘스트 3회 성공", "벚꽃 가지를 든 봄날의 꿈돌이예요."),
    ("summer_lv1", "season:summer", 3, "물놀이 꿈돌이", "여름(6~8월)에 퀘스트 3회 성공", "튜브를 끼고 여름을 즐기는 꿈돌이예요."),
    ("autumn_lv1", "season:autumn", 3, "단풍 꿈돌이", "가을(9~11월)에 퀘스트 3회 성공", "단풍잎을 모으는 가을의 꿈돌이예요."),
    ("winter_lv1", "season:winter", 3, "눈사람 꿈돌이", "겨울(12~2월)에 퀘스트 3회 성공", "눈사람을 만든 겨울의 꿈돌이예요."),
    ("morning_lv1", "time:morning", 2, "아침 산책 꿈돌이", "아침(5~9시)에 퀘스트 2회 성공", "해와 함께 하루를 여는 꿈돌이예요."),
    ("night_lv1", "time:night", 2, "달밤 꿈돌이", "밤(19시~새벽 4시)에 퀘스트 2회 성공", "등불을 들고 밤길을 걷는 꿈돌이예요."),
    ("quiz_lv1", "type:퀴즈형", 3, "척척박사 꿈돌이", "퀴즈형 퀘스트 3회 성공", "대전 이야기라면 모르는 게 없는 꿈돌이예요."),
    ("walk_lv1", "type:걷기형", 3, "도보 여행 꿈돌이", "걷기형 퀘스트 3회 성공", "운동화를 신고 골목을 누비는 꿈돌이예요."),
    ("explorer_lv1", "total", 5, "새내기 탐험가 꿈돌이", "퀘스트를 모두 5회 성공", "쌍안경을 목에 건 꿈돌이예요."),
    ("explorer_lv2", "total", 15, "길잡이 탐험가 꿈돌이", "퀘스트를 모두 15회 성공", "지도를 펼쳐 길을 찾는 꿈돌이예요."),
    ("explorer_lv3", "total", 30, "대전 지킴이 꿈돌이", "퀘스트를 모두 30회 성공", "대전 곳곳을 다 아는 꿈돌이예요."),
)


def completion_keys(completed_at: datetime | str, address: str, quest_type: str) -> list[str]:
    """
    입력: 완료 시각(저장소는 ISO 문자열로 준다), 장소 주소, 퀘스트 유형.
    출력: 이 완료를 더할 특별 꿈돌이 집계 이름 목록.
    역할: 구·계절·시간대·유형·전체로 나눠 센다. 시각은 한국 시간으로 보고, 주소에 구가 없으면 구는 세지 않는다.
    호출 예시: completion_keys(now, "대전광역시 유성구 대덕대로 481", "방문형")
    """
    local = datetime.fromisoformat(str(completed_at)).astimezone(KST)
    season = ("winter", "spring", "summer", "autumn")[local.month % 12 // 3]
    keys = ["total", f"season:{season}"]
    if 5 <= local.hour < 9:
        keys.append("time:morning")
    elif local.hour >= 19 or local.hour < 4:
        keys.append("time:night")
    if district := DISTRICT_PATTERN.search(address or ""):
        keys.append(f"district:{district[1]}")
    if quest_type:
        keys.append(f"type:{quest_type}")
    return keys
