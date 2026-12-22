from __future__ import annotations

from typing import Any

from .curated_place_names import CURATED_PLACE_NAMES

# 변수 의미: 화면 언어별로 CURATED_PLACE_NAMES에서 꺼낼 자리다.
LANGUAGE_COLUMNS = {"eng": 1, "jpn": 2, "chs": 3}

# 변수 의미: 국어의 로마자 표기법에 따른 첫소리, 가운뎃소리, 끝소리다.
INITIALS = ("g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h")
VOWELS = (
    "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i",
)
FINALS = (
    "", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t",
    "k", "t", "p", "t",
)
# 변수 의미: 받침 뒤에 모음이 오면 받침이 다음 글자로 넘어가며 달라지는 소리다.
LINKED_FINALS = {1: "g", 2: "kk", 7: "d", 8: "r", 17: "b", 19: "s", 20: "ss", 22: "j", 23: "ch", 24: "k", 25: "t", 26: "p", 27: ""}
SILENT_INITIAL = 11
RIEUL_INITIAL = 5
RIEUL_FINAL = 8


def romanize(text: str) -> str:
    """
    입력: 국문이 섞인 이름.
    출력: 국문 글자만 로마자로 바꾼 이름. 낱말 첫 글자는 대문자다.
    역할: 외국어 이름이 없는 가게도 외국인이 소리 내어 읽을 수 있게 한다.
          지도에서 알아볼 정도면 되므로 연음과 ㄹㄹ만 맞추고 나머지 소리 변화는 다루지 않는다.
    호출 예시: romanize("둔산 소바") == "Dunsan Soba"
    """
    # 변수 의미: 완성형 글자는 (첫소리, 가운뎃소리, 끝소리) 번호로, 나머지는 글자 그대로 둔 목록이다.
    units: list[tuple[int, int, int] | str] = []
    for character in text:
        code = ord(character) - 0xAC00
        units.append((code // 588, code % 588 // 28, code % 28) if 0 <= code < 11172 else character)

    result = ""
    previous_final = 0
    for index, unit in enumerate(units):
        if isinstance(unit, str):
            result += unit
            previous_final = 0
            continue
        initial, vowel, final = unit
        following = units[index + 1] if index + 1 < len(units) else ""
        is_linked = isinstance(following, tuple) and following[0] == SILENT_INITIAL and final in LINKED_FINALS
        onset = "l" if initial == RIEUL_INITIAL and previous_final == RIEUL_FINAL else INITIALS[initial]
        syllable = onset + VOWELS[vowel] + (LINKED_FINALS[final] if is_linked else FINALS[final])
        is_word_start = index == 0 or (isinstance(units[index - 1], str) and not units[index - 1].isalnum())
        result += syllable.capitalize() if is_word_start else syllable
        previous_final = final
    return result


def fallback_place_name(place: dict[str, Any], language: str) -> str:
    """
    입력: 공개 장소 딕셔너리와 화면 언어.
    출력: 관광공사 외국어 이름이 없을 때 보여 줄 이름.
    역할: 직접 정리한 이름을 먼저 쓰고, 없으면 로마자로 적는다. 국문 이름은 titleKo에 그대로 남는다.
    호출 예시: fallback_place_name(place, "eng") == "Hanbit Tower"
    """
    names = CURATED_PLACE_NAMES.get(str(place.get("contentId", "")))
    return names[LANGUAGE_COLUMNS[language]] if names else romanize(str(place.get("titleKo") or place["title"]))
