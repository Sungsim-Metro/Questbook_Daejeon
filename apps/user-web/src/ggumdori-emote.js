// <ggumdori-emote data-ref="이미지 경로" data-emotion="happy"> 요소입니다.
// 도감 상세, 안내 팝업, 보상 화면처럼 꿈돌이가 한 감정을 이어서 보여 주는 자리에 씁니다.
// data-still="true" 면 움직이지 않는 그림 한 장으로 보여 줍니다.
import { createGgumdoriSprite } from "./ggumdori-sprite.js";

class GgumdoriEmote extends HTMLElement {
  static observedAttributes = ["data-ref", "data-emotion"];

  connectedCallback() {
    const canvas = document.createElement("canvas");
    this.replaceChildren(canvas);
    this.sprite = createGgumdoriSprite(canvas);
    this.sprite.setStill(
      this.dataset.still === "true" || document.body.dataset.reducedMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    this.update();
  }

  disconnectedCallback() {
    this.sprite?.destroy();
    this.sprite = null;
  }

  attributeChangedCallback() {
    this.update();
  }

  update() {
    if (!this.sprite) return;
    this.sprite.setBase(this.dataset.emotion || "idle");
    void this.sprite.setFigure(this.dataset.ref).then((isDrawn) => {
      if (isDrawn || !this.isConnected) return;
      // 바탕 그림이 없는 옛 꿈돌이는 원래 이미지를 보여 줍니다.
      const image = document.createElement("img");
      image.src = this.dataset.ref;
      image.alt = "";
      this.replaceChildren(image);
    });
  }
}

customElements.define("ggumdori-emote", GgumdoriEmote);
