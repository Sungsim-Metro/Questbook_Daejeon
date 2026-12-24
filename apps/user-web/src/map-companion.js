// 지도의 내 위치에 서 있는 대표 캐릭터 요소입니다. <map-companion data-ref="이미지 경로">
//
// 산책로의 캐릭터와 같은 도트 엔진으로 그려, 가만히 있으면 숨 쉬고 눈을 깜빡이다가 가끔 감정을 보여 주고,
// 실제로 걷는 동안(data-walking)에는 가는 방향(data-facing)을 보며 발을 번갈아 딛습니다.
import { createGgumdoriSprite, REACTIONS } from "./ggumdori-sprite.js";

// 가만히 서 있을 때 보여 주는 감정과 그 사이의 간격(ms)입니다.
const MOODS = ["happy", "love", "excited"];
const MOOD_EVERY = [12000, 24000];

const systemMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
// 움직임을 줄이거나 배터리를 아끼는 설정에서는 가만히 서 있습니다.
const isStill = () => systemMotion.matches || document.body.dataset.reducedMotion === "true" || document.body.dataset.saveBattery === "true";

class MapCompanion extends HTMLElement {
  static observedAttributes = ["data-ref", "data-walking", "data-facing"];

  // 지도에서 마커가 빠졌다가 다시 올라오면 새로 시작합니다.
  connectedCallback() {
    const canvas = document.createElement("canvas");
    this.replaceChildren(canvas);
    this.sprite = createGgumdoriSprite(canvas, { hasOutline: true });
    this.applyMotion = () => this.sprite.setStill(isStill());
    this.applyMotion();
    systemMotion.addEventListener("change", this.applyMotion);
    // 앱 설정의 "움직임 줄이기"는 body 속성으로 바뀝니다.
    this.motionObserver = new MutationObserver(this.applyMotion);
    this.motionObserver.observe(document.body, { attributeFilter: ["data-reduced-motion", "data-save-battery"] });
    void this.drawFigure();
    this.pose();
    this.waitForMood();
  }

  disconnectedCallback() {
    window.clearTimeout(this.moodTimer);
    systemMotion.removeEventListener("change", this.applyMotion);
    this.motionObserver.disconnect();
    this.sprite.destroy();
    this.sprite = null;
  }

  attributeChangedCallback(name) {
    if (!this.sprite) return;
    if (name === "data-ref") void this.drawFigure();
    else this.pose();
  }

  pose() {
    const isWalking = this.dataset.walking === "true";
    if (isWalking) this.sprite.stop();
    this.sprite.setBase(isWalking ? "walk" : "idle");
    this.sprite.setFacing(this.dataset.facing === "-1" ? -1 : 1);
  }

  waitForMood() {
    const [shortest, longest] = MOOD_EVERY;
    this.moodTimer = window.setTimeout(() => {
      const mood = MOODS[Math.floor(Math.random() * MOODS.length)];
      const canPlay = !isStill() && !document.hidden && this.dataset.walking !== "true" && this.offsetParent !== null;
      if (canPlay) this.sprite.play(mood);
      this.moodTimer = window.setTimeout(() => this.waitForMood(), canPlay ? REACTIONS[mood] : 0);
    }, shortest + Math.random() * (longest - shortest));
  }

  async drawFigure() {
    const { ref } = this.dataset;
    const { sprite } = this;
    const isDrawn = await sprite.setFigure(ref);
    if (isDrawn || this.sprite !== sprite || this.dataset.ref !== ref) return;
    // 도트 엔진이 모르는 그림은 원래 이미지를 그대로 보여 줍니다.
    const image = document.createElement("img");
    image.src = ref;
    image.alt = "";
    this.replaceChildren(image);
  }
}

customElements.define("map-companion", MapCompanion);
