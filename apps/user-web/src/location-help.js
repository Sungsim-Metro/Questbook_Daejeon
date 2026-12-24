// @ts-check
// 위치를 받지 못했을 때 다시 물을지와, 위치를 켜는 방법을 정합니다.
//
// 아이폰의 Safari는 위치를 막아 둔 사이트에도 권한을 "granted"나 "prompt"로 알려 줄 때가 있습니다.
// 그래서 권한 상태보다 실제로 위치를 받아 본 결과를 믿습니다. (WebKit 버그 258726, 275950)

/**
 * 입력: 브라우저 정보 문자열.
 * 출력: 아이폰·아이패드 브라우저면 true.
 * 역할: 위치를 켜는 방법과 권한 상태를 믿을지가 달라 나눈다.
 * 호출 예시: isAppleMobile(navigator.userAgent)
 */
export function isAppleMobile(userAgent) {
  return /iPhone|iPad|iPod/.test(userAgent);
}

/**
 * 입력: 앞서 위치를 받지 못했는지, 지금 권한 상태, 브라우저 정보 문자열.
 * 출력: 앱으로 돌아왔을 때 위치를 다시 받아 볼지 여부.
 * 역할: 설정에서 위치를 켜고 돌아온 사람은 바로 보이게 하고, 권한 창이 갑자기 다시 뜨지는 않게 한다.
 * 호출 예시: shouldRetryOnReturn(true, "granted", navigator.userAgent)
 */
export function shouldRetryOnReturn(hasFailed, permission, userAgent) {
  if (!hasFailed || permission === "denied") return false;
  // 아이폰은 허용한 뒤에도 "prompt"로 알려 줍니다. 한 번 거절한 화면에서는 권한 창을 다시 띄우지 않습니다.
  return permission === "granted" || isAppleMobile(userAgent);
}

/**
 * 입력: 브라우저 정보 문자열.
 * 출력: 위치를 켜는 차례를 적은 문장 목록.
 * 역할: 아이폰은 앱이 아니라 휴대폰 설정에서 켜므로 메뉴 이름을 그대로 적는다.
 * 호출 예시: getLocationSteps(navigator.userAgent)
 */
export function getLocationSteps(userAgent) {
  return isAppleMobile(userAgent)
    ? [
      "아이폰 설정 › 개인정보 보호 및 보안 › 위치 서비스를 켜 주세요.",
      "그 아래 목록에서 ‘Safari 웹 사이트’를 누르고 ‘앱을 사용하는 동안’과 ‘정확한 위치’를 켜 주세요.",
      "카카오톡이나 크롬으로 열었으면 목록에서 그 앱을 골라 똑같이 켜 주세요.",
    ]
    : [
      "휴대폰의 위치(GPS)를 켜 주세요.",
      "브라우저의 사이트 설정에서 이 사이트의 위치를 허용해 주세요.",
    ];
}
