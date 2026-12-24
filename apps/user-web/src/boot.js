// @ts-check
// 화면 언어의 사전을 먼저 받고 나머지 코드를 순서대로 시작하는 파일입니다.
// 국문이면 받을 사전이 없어 바로 시작합니다.
import { loadDictionary, readStoredUiLanguage } from "./i18n/index.js";

// index.html이 붙인 ?v=입니다. 새로 배포했을 때 옛 코드와 섞이지 않게 아래 파일에도 붙입니다.
const { search } = new URL(import.meta.url);

/**
 * 입력: 없음.
 * 출력: 앱이 시작되면 끝나는 Promise.
 * 역할: 사전을 받지 못해도 국문으로 시작한다. 배경과 꿈돌이는 app.js가 보내는 첫 이벤트를 받도록 먼저 시작한다.
 * 호출 예시: await boot()
 */
async function boot() {
  await loadDictionary(readStoredUiLanguage()).catch(() => {});
  for (const name of ["pixel-world", "companion", "folding", "app"]) {
    await import(`./${name}.js${search}`);
  }
}

boot().catch((error) => {
  // index.html의 멈춤 안내가 이 이벤트를 받아 다시 불러오기 단추를 보여 줍니다.
  window.dispatchEvent(new Event("error"));
  throw error;
});
