// @ts-check
// 저장소가 막힌 브라우저에서도 앱이 멈추지 않게 값을 읽고 씁니다.

/**
 * 입력: localStorage 키.
 * 출력: 저장된 문자열 또는 null.
 * 역할: 저장소 접근이 막힌 브라우저에서도 앱 초기화를 유지한다.
 * 호출 예시: readStorageValue(QUEST_STATUS_KEY)
 */
export function readStorageValue(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    return null;
  }
}

/**
 * 입력: localStorage 키와 저장할 문자열.
 * 출력: 저장했는지 여부.
 * 역할: 저장소 오류가 있어도 화면 흐름을 중단하지 않는다.
 * 호출 예시: writeStorageValue(QUEST_STATUS_KEY, "{}")
 */
export function writeStorageValue(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    // 저장소 사용이 불가능한 환경에서는 현재 메모리 상태만 유지합니다.
    return false;
  }
}

/**
 * 입력: localStorage 키.
 * 출력: 없음.
 * 역할: 저장된 세션 값이 만료됐을 때 브라우저 저장소에서 제거한다.
 * 호출 예시: removeStorageValue(ACCESS_TOKEN_KEY)
 */
export function removeStorageValue(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    // 저장소 사용이 불가능한 환경에서는 현재 메모리 상태만 정리합니다.
  }
}

/**
 * 입력: sessionStorage 키와 저장할 문자열.
 * 출력: 저장 성공 여부.
 * 역할: OAuth callback을 같은 브라우저 세션에 바인딩할 nonce를 보관한다.
 * 호출 예시: writeSessionValue(OAUTH_NONCE_KEY, nonce)
 */
export function writeSessionValue(key, value) {
  try {
    sessionStorage.setItem(key, value);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * 입력: sessionStorage 키.
 * 출력: 저장된 문자열 또는 null.
 * 역할: 이번에 연 동안만 남는 값을 읽는다. (로그인 확인값, 시작 화면을 지났는지)
 * 호출 예시: const nonce = readSessionValue(OAUTH_NONCE_KEY)
 */
export function readSessionValue(key) {
  try {
    return sessionStorage.getItem(key);
  } catch (error) {
    return null;
  }
}

/**
 * 입력: sessionStorage 키.
 * 출력: 없음.
 * 역할: OAuth nonce를 더 이상 쓰지 않을 때 제거한다.
 * 호출 예시: removeSessionValue(OAUTH_NONCE_KEY)
 */
export function removeSessionValue(key) {
  try {
    sessionStorage.removeItem(key);
  } catch (error) {
    // 세션 저장소 사용이 불가능한 환경에서는 제거할 값도 없습니다.
  }
}
