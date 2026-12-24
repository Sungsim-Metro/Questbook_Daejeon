// @ts-check
// 미니 게임이나 시작 화면이 무대를 완전히 가리면 배경과 꿈돌이를 그리지 않아 배터리와 게임 속도를 아낍니다.

// 무대가 가려졌는지 적어 두는 body 속성입니다. 바뀌면 그리기를 다시 살핍니다.
export const COVER_ATTRIBUTES = ["data-splash-open", "data-minigame-open"];

/**
 * 입력: 없음.
 * 출력: 무대가 다른 화면에 완전히 가려졌으면 true.
 * 역할: 배경(pixel-world.js)과 꿈돌이(ggumdori-sprite.js)가 같은 기준으로 쉬게 한다.
 * 호출 예시: if (!isSceneCovered()) requestAnimationFrame(tick)
 */
export function isSceneCovered() {
  return COVER_ATTRIBUTES.some((name) => document.body.hasAttribute(name));
}
