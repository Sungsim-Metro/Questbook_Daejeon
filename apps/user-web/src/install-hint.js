// 마이페이지의 "홈 화면에 두기" 줄입니다. 저장한 곳과 일정이 이 기기에만 남으므로 다시 찾아오기 쉽게 돕습니다.

/**
 * 입력: 브라우저 정보 문자열.
 * 출력: 설치 창을 띄울 수 없는 브라우저에서 보여 줄 방법.
 * 역할: 아이폰은 공유 단추에, 다른 브라우저는 메뉴에 있으므로 나눠 알린다.
 * 호출 예시: getInstallGuide(navigator.userAgent)
 */
export function getInstallGuide(userAgent) {
  return /iPhone|iPad|iPod/.test(userAgent)
    ? "브라우저의 공유 단추를 누르고 ‘홈 화면에 추가’를 골라 주세요."
    : "브라우저 메뉴에서 ‘홈 화면에 추가’를 골라 주세요.";
}

/**
 * 입력: 줄 요소, 방법을 알리는 함수.
 * 출력: 아직 홈 화면에 두지 않았으면 설치 방법을 여는 함수를, 이미 두었으면 null을 돌려주는 함수.
 * 역할: 이미 홈 화면에서 열었으면 줄을 숨긴다. 설치 창을 띄울 수 있으면 띄우고, 아니면 방법을 알린다.
 * 호출 예시: bindInstallHint(select("#me-install"), (text) => updateSystemStatus(true, text))
 */
export function bindInstallHint(row, notify) {
  if (!row) {
    return () => null;
  }
  row.hidden = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let prompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    // 바로 뜨는 안내 대신, 사용자가 이 줄을 눌렀을 때 띄웁니다.
    event.preventDefault();
    prompt = event;
  });
  window.addEventListener("appinstalled", () => { row.hidden = true; });
  const open = () => {
    if (!prompt) {
      notify(getInstallGuide(navigator.userAgent));
      return;
    }
    // 한 번 띄운 설치 창은 다시 쓸 수 없습니다.
    prompt.prompt();
    prompt = null;
  };
  row.addEventListener("click", open);
  return () => (row.hidden ? null : open);
}
