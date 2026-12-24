// 앱 파일을 받지 못했거나 앱이 멈췄을 때 알리는 코드입니다.
// 앱이 켜지지 않아도 움직여야 하므로 다른 파일을 부르지 않고, 오래된 브라우저도 읽는 문법만 씁니다.
(function () {
  var texts = {
    ko: ["앱을 불러오지 못했어요. 연결을 확인하고 다시 불러와 주세요. 계속 안 되면 브라우저를 업데이트해 주세요.", "다시 불러오기"],
    en: ["The app could not load. Check your connection and reload. If it keeps failing, update your browser.", "Reload"],
    ja: ["アプリを読み込めませんでした。接続を確認して読み込み直してください。続く場合はブラウザを更新してください。", "読み込み直す"],
    zh: ["应用未能加载。请检查网络后重新加载。如仍失败，请更新浏览器。", "重新加载"]
  };

  // 본문 글꼴과 안쪽 화면의 모양은 첫 화면을 막지 않게, 다 받은 뒤에 켭니다. 받기 전에 켜면 첫 화면이 기다립니다.
  Array.prototype.forEach.call(document.querySelectorAll("[data-late-style]"), function (link) {
    function turnOn() { link.media = "all"; }
    if (link.sheet) turnOn(); else link.addEventListener("load", turnOn);
  });

  function show() {
    if (document.documentElement.dataset.appReady) return;
    var notice = document.getElementById("boot-notice");
    var text = texts[(navigator.language || "ko").slice(0, 2)] || texts.en;
    notice.children[0].textContent = text[0];
    notice.children[1].textContent = text[1];
    notice.children[1].onclick = function () { location.reload(); };
    notice.hidden = false;
  }

  window.addEventListener("error", function (event) {
    if (event.target === window || event.target.tagName === "SCRIPT") show();
  }, true);
  setTimeout(show, 20000);
})();
