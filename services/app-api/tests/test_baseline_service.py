# Questbook baseline 앱 서비스 유스케이스를 검증한다.
from __future__ import annotations

from datetime import datetime
from pathlib import Path
import sys
from threading import Barrier, Thread
from typing import Any
import unittest


# 변수 의미: 테스트에서 앱 API 패키지를 import하기 위한 src 경로다.
APP_API_SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(APP_API_SRC))
# 변수 의미: 테스트 헬퍼 모듈이 있는 디렉토리 경로다.
TESTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS_DIR))

import data_services

from questbook_api.application.baseline_service import BaselineQuestbookService
from questbook_api.infrastructure.cache import TourPlaceRedisCache
from questbook_api.infrastructure.repository import QuestbookRepository
from questbook_api.integrations.tourapi.client import TourApiClient


@unittest.skipUnless(data_services.SERVICES_AVAILABLE, "local PostgreSQL/Redis not available")
class BaselineQuestbookServiceTest(unittest.TestCase):
    """
    입력: unittest 실행 컨텍스트.
    출력: baseline 유스케이스 검증 결과.
    역할: 추천 캐시, 퀘스트 생성, 완료 트랜잭션을 확인한다.
    호출 예시: python -m unittest services.app-api.tests.test_baseline_service
    """

    def setUp(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 테스트용 PostgreSQL 스키마와 Redis 캐시를 초기화한다.
        호출 예시: self.setUp()
        """
        # 변수 의미: 테스트 DB 접속 URL이다.
        self.database_url = data_services.ensure_test_database()
        data_services.reset_database(self.database_url)
        data_services.reset_redis(data_services.TEST_REDIS_URL)
        # 변수 의미: 테스트용 저장소다.
        self.repository = QuestbookRepository(self.database_url)
        self.repository.initialize()
        self.repository.ensure_user("demo-user")
        # 변수 의미: 테스트용 Redis 캐시다.
        self.cache = TourPlaceRedisCache(data_services.TEST_REDIS_URL, default_ttl_seconds=1800)
        # 변수 의미: API 키 없는 fallback TourAPI 클라이언트다.
        self.tour_client = TourApiClient("")
        # 변수 의미: 테스트 대상 baseline 서비스다.
        self.service = BaselineQuestbookService(self.repository, self.cache, self.tour_client)

    def tearDown(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 저장소 연결을 닫는다.
        호출 예시: self.tearDown()
        """
        self.repository.close()

    def _prepare_accepted_recommendation(self, category_key: str) -> tuple[str, dict[str, Any], dict[str, Any]]:
        """
        입력: 추천받을 카테고리 키.
        출력: 수락된 인스턴스 ID, 추천 장소, 추천 항목.
        역할: 완료 테스트에서 같은 추천·수락 준비 절차를 재사용한다.
        호출 예시: instance_id, place, recommendation = self._prepare_accepted_recommendation("market")
        """
        # 변수 의미: 지정 카테고리의 추천 응답이다.
        recommendations = self.service.get_recommendations("demo-user", 36.327, 127.427, category_key, 5000)
        # 변수 의미: 완료 테스트에 사용할 첫 번째 추천 항목이다.
        recommendation = recommendations["recommendations"][0]
        # 변수 의미: 추천된 퀘스트 인스턴스 ID다.
        instance_id = recommendation["quest"]["instanceId"]
        # 변수 의미: 추천 장소 좌표와 표시 정보다.
        place = recommendation["place"]
        self.service.accept_quest("demo-user", instance_id)
        return instance_id, place, recommendation

    def test_recommendations_use_user_scoped_cache(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 첫 추천은 캐시 miss, 같은 조건의 두 번째 추천은 캐시 hit인지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_recommendations_use_user_scoped_cache
        """
        # 변수 의미: 첫 번째 추천 응답이다.
        first_response = self.service.get_recommendations("demo-user", 36.327, 127.427, "market", 5000)
        # 변수 의미: 두 번째 추천 응답이다.
        second_response = self.service.get_recommendations("demo-user", 36.327, 127.427, "market", 5000)
        self.assertFalse(first_response["cache"]["hit"])
        self.assertTrue(second_response["cache"]["hit"])
        self.assertEqual(first_response["cache"]["ttlSeconds"], 1800)
        self.assertIn("관광정보 제공", first_response["attribution"])

    def test_category_change_invalidates_previous_user_cache(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 카테고리 변경 시 사용자의 기존 TourAPI 임시 캐시가 폐기되는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_category_change_invalidates_previous_user_cache
        """
        # 변수 의미: 자연 카테고리 첫 추천 응답이다.
        nature_first = self.service.get_recommendations("demo-user", 36.327, 127.427, "nature", 5000)
        # 변수 의미: 자연 카테고리 두 번째 추천 응답이다.
        nature_second = self.service.get_recommendations("demo-user", 36.327, 127.427, "nature", 5000)
        # 변수 의미: 시장 카테고리 변경 추천 응답이다.
        market_after_change = self.service.get_recommendations("demo-user", 36.327, 127.427, "market", 5000)
        self.assertFalse(nature_first["cache"]["hit"])
        self.assertTrue(nature_second["cache"]["hit"])
        self.assertFalse(market_after_change["cache"]["hit"])

    def test_force_refresh_bypasses_existing_cache(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 명시적 새로고침 요청이 같은 조건의 기존 캐시를 사용하지 않는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_force_refresh_bypasses_existing_cache
        """
        # 변수 의미: 첫 번째 추천 응답이다.
        first_response = self.service.get_recommendations("demo-user", 36.327, 127.427, "science", 5000)
        # 변수 의미: 같은 조건에서 캐시를 기대하는 응답이다.
        cached_response = self.service.get_recommendations("demo-user", 36.327, 127.427, "science", 5000)
        # 변수 의미: 강제 새로고침 응답이다.
        refreshed_response = self.service.get_recommendations("demo-user", 36.327, 127.427, "science", 5000, True)
        self.assertFalse(first_response["cache"]["hit"])
        self.assertTrue(cached_response["cache"]["hit"])
        self.assertFalse(refreshed_response["cache"]["hit"])

    def test_complete_quest_updates_progress_badges_and_notes(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 퀘스트 완료가 XP, 뱃지, 수첩 기록을 함께 갱신하는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_complete_quest_updates_progress_badges_and_notes
        """
        # 변수 의미: 시장 카테고리 추천 응답이다.
        recommendations = self.service.get_recommendations("demo-user", 36.327, 127.427, "market", 5000)
        # 변수 의미: 첫 번째 추천 항목이다.
        recommendation = recommendations["recommendations"][0]
        # 변수 의미: 추천된 퀘스트 인스턴스 ID다.
        instance_id = recommendation["quest"]["instanceId"]
        # 변수 의미: 추천 장소 좌표다.
        place = recommendation["place"]
        self.service.accept_quest("demo-user", instance_id)
        # 변수 의미: 완료 기록과 수첩에서 다시 조회할 사진 객체 키다.
        photo_ref = (
            f"users/demo-user/quests/{instance_id}/"
            "evidence/quest_receipt/test-receipt.jpg"
        )

        # 변수 의미: 퀘스트 완료 요청 결과다.
        completion = self.service.complete_quest(
            "demo-user",
            instance_id,
            {
                "latitude": place["latitude"],
                "longitude": place["longitude"],
                "accuracyMeters": 10,
                "photoAttached": True,
                "photoRef": photo_ref,
                "ocrText": place["title"],
                "checklistComplete": True,
            },
        )

        self.assertTrue(completion["ok"])
        self.assertEqual(completion["completion"]["earnedXp"], 60)
        self.assertGreaterEqual(self.repository.get_user("demo-user")["level"]["totalXp"], 60)
        self.assertTrue(any(badge["categoryCode"] == "market" and badge["earned"] for badge in self.repository.list_badges("demo-user")))
        # 변수 의미: 완료 기록과 결합해 조회한 수첩 기록이다.
        notes = self.repository.list_notes("demo-user")
        self.assertEqual(len(notes), 1)
        self.assertEqual(notes[0]["questTitle"], recommendation["quest"]["title"])
        self.assertEqual(notes[0]["earnedXp"], 60)
        self.assertEqual(
            datetime.fromisoformat(notes[0]["completedAt"]),
            datetime.fromisoformat(completion["completion"]["completedAt"]),
        )
        self.assertEqual(notes[0]["photoRef"], photo_ref)
        self.assertEqual(
            notes[0]["entry"],
            {
                "type": "diary",
                "title": "",
                "body": "",
                "rating": None,
                "updatedAt": None,
            },
        )

    def test_update_note_entry_persists_review_and_diary(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 같은 수첩 기록에 리뷰와 일기를 저장하고 평점 정책을 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_update_note_entry_persists_review_and_diary
        """
        # 변수 의미: 수락된 자연 퀘스트와 추천 장소다.
        instance_id, place, _recommendation = self._prepare_accepted_recommendation("nature")
        # 변수 의미: 수첩 기록을 만들기 위한 퀘스트 완료 결과다.
        completion = self.service.complete_quest(
            "demo-user",
            instance_id,
            {
                "latitude": place["latitude"],
                "longitude": place["longitude"],
                "accuracyMeters": 10,
            },
        )
        self.assertTrue(completion["ok"])
        # 변수 의미: 갱신할 수첩 기록 ID다.
        note_id = completion["completion"]["noteId"]

        # 변수 의미: 사용자 리뷰 저장 결과다.
        review_result = self.service.update_note_entry(
            "demo-user",
            note_id,
            {
                "entryType": "review",
                "title": "다시 가고 싶은 곳",
                "body": "전시가 알차고 동선이 편했습니다.",
                "rating": 5,
            },
        )
        self.assertIsNotNone(review_result)
        assert review_result is not None
        self.assertEqual(
            review_result["entry"],
            {
                "type": "review",
                "title": "다시 가고 싶은 곳",
                "body": "전시가 알차고 동선이 편했습니다.",
                "rating": 5,
                "updatedAt": review_result["entry"]["updatedAt"],
            },
        )
        self.assertIsNotNone(review_result["entry"]["updatedAt"])

        # 변수 의미: 같은 기록을 일기로 바꿔 저장한 결과다.
        diary_result = self.service.update_note_entry(
            "demo-user",
            note_id,
            {
                "entryType": "diary",
                "title": "오늘의 탐험",
                "body": "새로운 장소를 천천히 둘러봤다.",
                "rating": None,
            },
        )
        self.assertIsNotNone(diary_result)
        assert diary_result is not None
        self.assertEqual(diary_result["entry"]["type"], "diary")
        self.assertEqual(diary_result["entry"]["rating"], None)
        # 변수 의미: DB에서 다시 조회한 갱신 후 수첩 기록이다.
        persisted_note = self.repository.list_notes("demo-user")[0]
        self.assertEqual(persisted_note["entry"], diary_result["entry"])

    def test_update_note_entry_hides_other_users_note(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 다른 사용자가 수첩 기록 ID를 알아도 내용을 변경하지 못하는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_update_note_entry_hides_other_users_note
        """
        # 변수 의미: 수락된 자연 퀘스트와 추천 장소다.
        instance_id, place, _recommendation = self._prepare_accepted_recommendation("nature")
        # 변수 의미: demo-user의 수첩 기록을 만들기 위한 완료 결과다.
        completion = self.service.complete_quest(
            "demo-user",
            instance_id,
            {
                "latitude": place["latitude"],
                "longitude": place["longitude"],
                "accuracyMeters": 10,
            },
        )
        # 변수 의미: 다른 사용자가 수정하려는 demo-user의 수첩 기록 ID다.
        note_id = completion["completion"]["noteId"]
        self.repository.ensure_user("other-user")

        # 변수 의미: 타 사용자 ID로 보낸 수첩 기록 갱신 결과다.
        denied_result = self.service.update_note_entry(
            "other-user",
            note_id,
            {
                "entryType": "diary",
                "title": "바꾸기 시도",
                "body": "이 내용은 저장되면 안 됩니다.",
                "rating": None,
            },
        )

        self.assertIsNone(denied_result)
        self.assertEqual(self.repository.list_notes("demo-user")[0]["entry"]["body"], "")
        self.assertEqual(self.repository.list_notes("other-user"), [])

    def test_update_note_entry_validates_payload_boundaries(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 기록 유형, 제목, 본문, 리뷰 평점의 허용 범위를 검증한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_update_note_entry_validates_payload_boundaries
        """
        # 변수 의미: 수락된 자연 퀘스트와 추천 장소다.
        instance_id, place, _recommendation = self._prepare_accepted_recommendation("nature")
        # 변수 의미: 검증 대상 수첩 기록을 만들기 위한 완료 결과다.
        completion = self.service.complete_quest(
            "demo-user",
            instance_id,
            {
                "latitude": place["latitude"],
                "longitude": place["longitude"],
                "accuracyMeters": 10,
            },
        )
        # 변수 의미: payload 검증에 사용할 수첩 기록 ID다.
        note_id = completion["completion"]["noteId"]
        # 변수 의미: 최대 허용 길이와 평점 경계를 통과하는 리뷰 저장 결과다.
        boundary_result = self.service.update_note_entry(
            "demo-user",
            note_id,
            {
                "entryType": "review",
                "title": "제" * 100,
                "body": "본" * 2000,
                "rating": 1,
            },
        )
        self.assertIsNotNone(boundary_result)

        # 변수 의미: 각각의 입력 검증에서 거부돼야 하는 payload 목록이다.
        invalid_payloads = [
            {"entryType": "memo", "title": "", "body": "본문", "rating": None},
            {"entryType": "diary", "title": "제" * 101, "body": "본문", "rating": None},
            {"entryType": "diary", "title": "", "body": "   ", "rating": None},
            {"entryType": "diary", "title": "", "body": "본" * 2001, "rating": None},
            {"entryType": "review", "title": "", "body": "본문", "rating": None},
            {"entryType": "review", "title": "", "body": "본문", "rating": 0},
            {"entryType": "review", "title": "", "body": "본문", "rating": 6},
            {"entryType": "review", "title": "", "body": "본문", "rating": True},
            {"entryType": "diary", "title": "", "body": "본문", "rating": 5},
        ]
        for invalid_payload in invalid_payloads:
            with self.subTest(invalid_payload=invalid_payload):
                with self.assertRaises(ValueError):
                    self.service.update_note_entry("demo-user", note_id, invalid_payload)

    def test_market_completion_uses_gps_when_photo_is_missing(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 소비형 퀘스트에서 사진이 없어도 GPS 반경 안이면 임시 완료되는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_market_completion_uses_gps_when_photo_is_missing
        """
        # 변수 의미: 수락된 시장 퀘스트와 추천 장소다.
        instance_id, place, _recommendation = self._prepare_accepted_recommendation("market")

        # 변수 의미: 사진 없이 요청한 GPS-only 완료 결과다.
        completion = self.service.complete_quest(
            "demo-user",
            instance_id,
            {
                "latitude": place["latitude"],
                "longitude": place["longitude"],
                "accuracyMeters": 10,
                "photoAttached": False,
                "storeName": "",
            },
        )

        self.assertTrue(completion["ok"])
        self.assertEqual(completion["verification"]["decision"], "approved")
        self.assertEqual(completion["verification"]["decisionBasis"], "gps_only_temporary")
        # 변수 의미: 보조 검증 결과를 이름으로 조회하기 위한 맵이다.
        optional_checks = {check["name"]: check for check in completion["verification"]["optionalChecks"]}
        self.assertFalse(optional_checks["photo_attached"]["passed"])
        self.assertTrue(optional_checks["photo_attached"]["ignoredForDecision"])

    def _start_market_quest(self, user_id: str) -> str:
        """
        입력: 사용자 ID.
        출력: 시작한 소비 퀘스트의 인스턴스 ID.
        역할: 두 번째 사람의 소비 퀘스트를 준비한다.
        호출 예시: instance_id = self._start_market_quest("other-user")
        """
        found = self.service.get_recommendations(user_id, 36.327, 127.427, "market", 5000)
        instance_id = found["recommendations"][0]["quest"]["instanceId"]
        self.service.accept_quest(user_id, instance_id)
        return instance_id

    def test_market_completion_needs_receipt_when_receipt_check_is_on(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 영수증 확인을 켠 서버에서는 위치만으로 소비 퀘스트가 완료되지 않는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_market_completion_needs_receipt_when_receipt_check_is_on
        """
        instance_id, place, _recommendation = self._prepare_accepted_recommendation("market")
        here = {"latitude": place["latitude"], "longitude": place["longitude"], "accuracyMeters": 10}
        # 화면이 보낸 글자는 믿지 않습니다.
        rejected = self.service.complete_quest(
            "demo-user", instance_id, {**here, "ocrText": place["title"]}, receipt_match="",
        )
        self.assertFalse(rejected["ok"])
        self.assertEqual(rejected["verification"]["reason"], "receipt_required")
        # 위치 없이 눌러도 멀다고 하지 않고 영수증을 청합니다.
        asked = self.service.complete_quest("demo-user", instance_id, {}, receipt_match="")
        self.assertEqual(asked["verification"]["reason"], "receipt_required")
        # 도로명만 맞은 영수증은 500m 안에서만 인정합니다.
        for payload, reason in (({}, "invalid_location"), ({**here, "latitude": place["latitude"] + 0.01}, "outside_radius")):
            away = self.service.complete_quest("demo-user", instance_id, payload, receipt_match="address")
            self.assertEqual(away["verification"]["reason"], reason)
        # 가게 이름이 맞은 영수증은 위치가 없어도 완료됩니다.
        completion = self.service.complete_quest("demo-user", instance_id, {}, receipt_match="name", receipt_id="r1")
        self.assertEqual(completion["verification"]["decisionBasis"], "receipt")
        self.assertTrue(completion["ok"])
        self.assertTrue(completion["verification"]["receiptPassed"])
        # 같은 영수증은 다른 사람도 다시 쓸 수 없고, 퀘스트는 진행 중으로 남습니다.
        other_id = self._start_market_quest("other-user")
        reused = self.service.complete_quest("other-user", other_id, {}, receipt_match="name", receipt_id="r1")
        self.assertEqual((reused["ok"], reused["reason"]), (False, "receipt_already_used"))
        self.assertTrue(self.service.complete_quest("other-user", other_id, {}, receipt_match="name", receipt_id="r2")["ok"])

    def test_review_account_completes_from_anywhere_but_still_needs_receipt(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 심사용 계정은 위치 없이 완료하되 완료 기록에 심사용 위치로 남고, 영수증 조건은 그대로인지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_review_account_completes_from_anywhere_but_still_needs_receipt
        """
        instance_id, _place, _recommendation = self._prepare_accepted_recommendation("market")
        rejected = self.service.complete_quest("demo-user", instance_id, {}, at_place=True, receipt_match="")
        self.assertEqual(rejected["verification"]["reason"], "receipt_required")
        completion = self.service.complete_quest("demo-user", instance_id, {}, at_place=True, receipt_match="name")
        self.assertTrue(completion["ok"])
        self.assertEqual(completion["verification"]["decisionBasis"], "review_location")

    def test_receipt_is_accepted_only_for_started_purchase_quests(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 요금이 드는 글자 인식을 남의 퀘스트나 위치 퀘스트로 부르지 못하는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_receipt_is_accepted_only_for_started_purchase_quests
        """
        market_id, _place, _recommendation = self._prepare_accepted_recommendation("market")
        self.assertEqual(self.service.find_receipt_quest("demo-user", market_id)["instance_id"], market_id)
        science_id, _place, _recommendation = self._prepare_accepted_recommendation("science")
        for user_id, instance_id in (("other-user", market_id), ("demo-user", science_id), ("demo-user", "none")):
            with self.subTest(instance_id=instance_id), self.assertRaises(ValueError):
                self.service.find_receipt_quest(user_id, instance_id)

    def test_checklist_completion_uses_gps_when_checklist_is_incomplete(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 체크리스트 퀘스트에서 체크리스트가 미완료여도 GPS 반경 안이면 임시 완료되는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_checklist_completion_uses_gps_when_checklist_is_incomplete
        """
        # 변수 의미: 수락된 과학 퀘스트와 추천 장소다.
        instance_id, place, _recommendation = self._prepare_accepted_recommendation("science")

        # 변수 의미: 체크리스트 미완료 상태의 완료 결과다.
        completion = self.service.complete_quest(
            "demo-user",
            instance_id,
            {
                "latitude": place["latitude"],
                "longitude": place["longitude"],
                "accuracyMeters": 10,
                "checklistComplete": False,
            },
        )

        self.assertTrue(completion["ok"])
        # 변수 의미: 보조 검증 결과를 이름으로 조회하기 위한 맵이다.
        optional_checks = {check["name"]: check for check in completion["verification"]["optionalChecks"]}
        self.assertFalse(optional_checks["checklist_complete"]["passed"])
        self.assertEqual(optional_checks["checklist_complete"]["reason"], "checklist_incomplete")
        self.assertTrue(optional_checks["checklist_complete"]["ignoredForDecision"])

    def test_time_window_completion_uses_gps_when_photo_is_missing(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 시간대 사진 퀘스트에서 사진이 없어도 GPS 반경 안이면 임시 완료되는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_time_window_completion_uses_gps_when_photo_is_missing
        """
        # 변수 의미: 수락된 야경 퀘스트와 추천 장소다.
        instance_id, place, _recommendation = self._prepare_accepted_recommendation("nightview")

        # 변수 의미: 사진 없이 요청한 시간대 퀘스트 완료 결과다.
        completion = self.service.complete_quest(
            "demo-user",
            instance_id,
            {
                "latitude": place["latitude"],
                "longitude": place["longitude"],
                "accuracyMeters": 10,
                "photoAttached": False,
            },
        )

        self.assertTrue(completion["ok"])
        # 변수 의미: 보조 검증 결과를 이름으로 조회하기 위한 맵이다.
        optional_checks = {check["name"]: check for check in completion["verification"]["optionalChecks"]}
        self.assertFalse(optional_checks["photo_attached"]["passed"])
        self.assertEqual(optional_checks["photo_attached"]["reason"], "photo_required")
        self.assertTrue(optional_checks["photo_attached"]["ignoredForDecision"])

    def test_gps_failure_conditions_still_block_completion(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: GPS 정확도와 반경 실패가 여전히 완료를 막는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_gps_failure_conditions_still_block_completion
        """
        # 변수 의미: 수락된 자연 퀘스트와 추천 장소다.
        instance_id, place, _recommendation = self._prepare_accepted_recommendation("nature")

        # 변수 의미: 정확도가 낮은 GPS 완료 요청 결과다.
        low_accuracy_result = self.service.complete_quest(
            "demo-user",
            instance_id,
            {"latitude": place["latitude"], "longitude": place["longitude"], "accuracyMeters": 250},
        )
        self.assertFalse(low_accuracy_result["ok"])
        self.assertEqual(low_accuracy_result["verification"]["reason"], "low_gps_accuracy")

        # 변수 의미: 반경 밖 좌표로 요청한 완료 결과다.
        outside_radius_result = self.service.complete_quest(
            "demo-user",
            instance_id,
            {"latitude": 0, "longitude": 0, "accuracyMeters": 10},
        )
        self.assertFalse(outside_radius_result["ok"])
        self.assertEqual(outside_radius_result["verification"]["reason"], "outside_radius")

    def test_concurrent_completion_grants_xp_only_once(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 같은 인스턴스에 대한 동시 완료 요청 중 정확히 하나만 성공하고 XP가 중복 지급되지 않는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_concurrent_completion_grants_xp_only_once
        """
        # 변수 의미: 자연 카테고리 추천 응답이다.
        recommendations = self.service.get_recommendations("demo-user", 36.327, 127.427, "nature", 5000)
        # 변수 의미: 첫 번째 추천 항목이다.
        recommendation = recommendations["recommendations"][0]
        # 변수 의미: 추천된 퀘스트 인스턴스 ID다.
        instance_id = recommendation["quest"]["instanceId"]
        # 변수 의미: 추천 장소 좌표다.
        place = recommendation["place"]
        self.service.accept_quest("demo-user", instance_id)

        # 변수 의미: 동시 완료 요청 수다.
        request_count = 8
        # 변수 의미: 모든 스레드가 동시에 출발하게 하는 장벽이다.
        start_barrier = Barrier(request_count)
        # 변수 의미: 스레드별 완료 요청 결과 목록이다.
        results: list[dict] = [{} for _ in range(request_count)]

        def complete_from_thread(thread_index: int) -> None:
            """
            입력: 결과를 기록할 스레드 인덱스.
            출력: 없음.
            역할: 장벽에서 대기했다가 동시에 완료 요청을 보낸다.
            호출 예시: Thread(target=complete_from_thread, args=(0,))
            """
            start_barrier.wait()
            results[thread_index] = self.service.complete_quest(
                "demo-user",
                instance_id,
                {"latitude": place["latitude"], "longitude": place["longitude"], "accuracyMeters": 10},
            )

        # 변수 의미: 동시 완료 요청 스레드 목록이다.
        threads = [Thread(target=complete_from_thread, args=(index,)) for index in range(request_count)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        # 변수 의미: 성공한 완료 응답 수다.
        success_count = sum(1 for result in results if result.get("ok"))
        self.assertEqual(success_count, 1)
        self.assertTrue(all(result.get("reason") == "already_completed" for result in results if not result.get("ok")))
        self.assertEqual(self.repository.get_user("demo-user")["level"]["totalXp"], recommendation["quest"]["rewardXp"])
        self.assertEqual(len(self.repository.list_notes("demo-user")), 1)

    def test_completion_after_cache_expiry_refetches_place(self) -> None:
        """
        입력: 없음.
        출력: 없음.
        역할: 30분 캐시가 사라진 뒤에도 라이브 재조회로 반경 안 완료 인증이 성공하는지 확인한다.
        호출 예시: python -m unittest ...BaselineQuestbookServiceTest.test_completion_after_cache_expiry_refetches_place
        """
        # 변수 의미: 자연 카테고리 추천 응답이다.
        recommendations = self.service.get_recommendations("demo-user", 36.327, 127.427, "nature", 5000)
        # 변수 의미: 첫 번째 추천 항목이다.
        recommendation = recommendations["recommendations"][0]
        # 변수 의미: 추천된 퀘스트 인스턴스 ID다.
        instance_id = recommendation["quest"]["instanceId"]
        # 변수 의미: 추천 장소 좌표다.
        place = recommendation["place"]
        self.service.accept_quest("demo-user", instance_id)
        # 캐시 TTL 만료 또는 앱 서버 재시작과 같은 상황을 재현한다.
        self.cache.invalidate_for_user("demo-user")

        # 변수 의미: 캐시 소멸 후 반경 안 완료 요청 결과다.
        completion = self.service.complete_quest(
            "demo-user",
            instance_id,
            {"latitude": place["latitude"], "longitude": place["longitude"], "accuracyMeters": 10},
        )

        self.assertTrue(completion["ok"])
        self.assertEqual(completion["verification"]["decision"], "approved")


if __name__ == "__main__":
    unittest.main()
