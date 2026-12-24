// 처리하지 못한 오류를 사용자와 운영자에게 알리는 파일입니다.

// 한 번 여는 동안 보낼 최대 건수입니다. 같은 오류는 한 번만 보냅니다.
const MAX_REPORTS = 5;

/**
 * 입력: 오류, 오류가 난 파일 주소와 줄, 칸.
 * 출력: { name, where }. 이름과 파일 이름, 줄과 칸 번호만 담는다.
 * 역할: 오류 글에는 장소 이름이나 주소가 섞일 수 있어 보내지 않는다.
 * 호출 예시: describeError(new TypeError("x"), "https://a.kr/src/app.js?v=1", 10, 2) → { name: "TypeError", where: "app.js:10:2" }
 */
export function describeError(error, fileName = "", line = 0, column = 0) {
  const fromStack = /([\w-]+\.js)[^:\s]*:(\d+):?(\d*)/.exec(error?.stack || "");
  const file = fileName.split("/").pop().split("?")[0] || fromStack?.[1] || "";
  return { name: String(error?.name || "Error").slice(0, 40), where: `${file}:${line || fromStack?.[2] || 0}:${line ? column : fromStack?.[3] || 0}` };
}

/**
 * 입력: 안내를 띄우는 함수, 알림을 보내는 함수(글).
 * 출력: 없음.
 * 역할: 앱 코드에서 난 처리되지 않은 오류를 받아 새로고침을 권하고, 어디서 났는지만 서버 로그에 남긴다.
 *       연결이 끊긴 것과 취소한 요청은 고장이 아니므로 넘긴다.
 * 호출 예시: installErrorReport(() => showReloadNotice(), (text) => navigator.sendBeacon("/client-error", text))
 */
export function installErrorReport(onError, send) {
  const sent = new Set();
  const handle = (error, fileName, line, column) => {
    if (["AbortError", "TimeoutError", "NotAllowedError"].includes(error?.name) || /fetch|network|load failed/i.test(error?.message || "")) {
      return;
    }
    const report = describeError(error, fileName, line, column);
    // 지도나 영상처럼 바깥에서 받은 코드의 오류는 우리가 고칠 수 없습니다.
    if (!/\.js:/.test(report.where) || (fileName && !fileName.startsWith(window.location.origin))) {
      return;
    }
    const key = JSON.stringify(report);
    if (sent.has(key) || sent.size >= MAX_REPORTS) {
      return;
    }
    sent.add(key);
    send(key);
    onError();
  };
  window.addEventListener("error", (event) => event.error && handle(event.error, event.filename, event.lineno, event.colno));
  window.addEventListener("unhandledrejection", (event) => handle(event.reason));
}
