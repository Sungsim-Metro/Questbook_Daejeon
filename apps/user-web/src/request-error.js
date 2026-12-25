// @ts-check
// 서버 요청이 실패했을 때 오류를 만들고, 사용자에게 보여 줄 말을 고릅니다.

/**
 * 입력: 실패한 fetch Response.
 * 출력: HTTP 상태와 응답 본문을 포함한 Error Promise.
 * 역할: 401 같은 실패 상태를 호출부에서 구분할 수 있게 만든다.
 * 호출 예시: const error = await createApiError(response)
 */
export async function createApiError(response) {
  // 호출부에 전달할 API 오류 객체입니다.
  const error = Object.assign(new Error(`API 요청 실패: ${response.status}`), { status: response.status, payload: null });
  error.name = "ApiError";

  try {
    // 서버가 내려준 오류 JSON 본문입니다.
    error.payload = await response.clone().json();
  } catch (parseError) {
    error.payload = null;
  }

  return error;
}

/**
 * 입력: 오류 객체.
 * 출력: 인증 만료 오류 여부.
 * 역할: API 호출 실패 중 401만 세션 만료 처리 대상으로 구분한다.
 * 호출 예시: if (isUnauthorizedError(error)) resetExpiredSession()
 */
export function isUnauthorizedError(error) {
  return Number(error?.status) === 401;
}

/**
 * 입력: 업로드 오류 객체.
 * 출력: 사용자에게 보여줄 업로드 실패 문구.
 * 역할: Object Storage 설정 누락, 인증 만료, 네트워크 오류를 구분한다.
 * 호출 예시: const message = getEvidenceUploadFailureMessage(error)
 */
export function getEvidenceUploadFailureMessage(error) {
  if (isUnauthorizedError(error)) {
    return "로그인이 풀려 사진을 올리지 못했어요.";
  }
  if (Number(error?.status) === 503) {
    return "지금은 사진을 확인할 수 없어요. 잠시 뒤 다시 올려 주세요.";
  }
  return error?.isForUser ? error.message : "사진을 올리지 못했어요. 다시 골라 주세요.";
}

/**
 * 입력: 오류 객체.
 * 출력: 기기 위치를 얻지 못한 오류인지 여부.
 * 역할: 위치 문제와 연결 문제를 다르게 안내하게 한다. 코드는 Geolocation 규격(1 거절, 2 못 찾음, 3 시간 초과)을 따른다.
 * 호출 예시: if (isLocationError(error)) ...
 */
export function isLocationError(error) {
  return [1, 2, 3, "unsupported", "far"].includes(error?.code);
}

/**
 * 입력: 오류 객체와 퀘스트 액션 이름.
 * 출력: 사용자에게 보여줄 요청 실패 문구.
 * 역할: 네트워크·위치 권한·인증 오류별로 로컬 상태를 바꾸지 않았음을 알린다.
 * 호출 예시: const message = getRequestFailureMessage(error, "complete")
 */
export function getRequestFailureMessage(error, action) {
  if (isUnauthorizedError(error)) {
    return "로그인이 풀렸어요. 다시 시작해 주세요.";
  }

  if (isLocationError(error)) {
    // 이미 권한을 준 사람이 설정만 뒤지지 않게 원인을 나눠 알립니다.
    return {
      1: "위치를 켜야 인증할 수 있어요. 브라우저 설정에서 위치를 허용하고 다시 눌러 주세요.",
      2: "위치를 아직 찾지 못했어요. 하늘이 보이는 곳에서 다시 눌러 주세요.",
      3: "위치를 아직 찾지 못했어요. 하늘이 보이는 곳에서 다시 눌러 주세요.",
    }[error.code] || error.message;
  }
  if (error?.name === "TimeoutError") {
    return error.message;
  }
  if (error?.name === "TypeError") {
    // 요청이 서버에 닿지 못한 경우입니다. 장소를 옮길 필요는 없습니다.
    return "인터넷 연결이 불안정해요. 이 자리에서 다시 시도해 주세요.";
  }
  if (action === "complete") {
    return "완료 인증을 처리하지 못했어요. 잠시 뒤 다시 눌러 주세요.";
  }

  return "퀘스트를 시작하지 못했어요. 다시 눌러 주세요.";
}

/**
 * 입력: 실패한 액션 결과.
 * 출력: 같은 요청을 다시 보내 볼 만하면 true.
 * 역할: 다시 해도 같은 결과인 실패(이미 완료, 없는 퀘스트, 거절한 위치 권한)에는 다시 시도 단추를 두지 않는다.
 * 호출 예시: canRetryQuestAction({ ok: false, reason: "outside_radius" }) === true
 */
export function canRetryQuestAction(actionResult) {
  const reason = actionResult?.reason || actionResult?.verification?.reason || "";
  const isDenied = isLocationError(actionResult?.error) && [1, "unsupported"].includes(actionResult.error.code);
  return !isDenied && !["already_completed", "quest_not_found", "receipt_required", "receipt_already_used", "answer_required", "wrong_answer", "outside_time"].includes(reason);
}
