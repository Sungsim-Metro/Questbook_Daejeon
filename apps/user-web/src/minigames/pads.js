// @ts-check
// 폰 하나를 여럿이 함께 누르는 게임의 발판(패드)입니다. 사람마다 색과 자리가 다릅니다.
import { oval, rect } from "./pixel.js";

export const PLAYER_COLORS = [
  ["#c0506a", "#ff8fa3", "#ffc9d4"], ["#4f7fc0", "#7fb0ee", "#cfe3ff"], ["#c08a2c", "#ffd35c", "#fff0b8"], ["#3f8f63", "#86d8a4", "#d2f5dc"],
];
// 키보드로 할 때 사람마다 쓰는 키입니다. 혼자면 스페이스도 됩니다.
const KEYS = ["a", "f", "j", "l"];

/**
 * 입력: 발판 수, 화면 크기.
 * 출력: 발판의 자리 목록과 맨 위 높이.
 * 역할: 네 명이면 두 줄로 놓아 손이 겹치지 않게 한다.
 * 호출 예시: const { pads, top } = layoutPads(3, size);
 */
export function layoutPads(count, { width, height }) {
  const columns = count === 4 ? 2 : count;
  const rows = Math.ceil(count / columns);
  const gap = 8;
  const w = Math.min(230, Math.floor((width - 16 - gap * (columns - 1)) / columns));
  const h = rows === 2 ? Math.min(88, Math.round(height * 0.115)) : Math.min(128, Math.round(height * 0.17));
  const left = Math.round((width - w * columns - gap * (columns - 1)) / 2);
  const top = height - 18 - h * rows - gap * (rows - 1);
  const pads = Array.from({ length: count }, (_, i) => ({
    x: left + (i % columns) * (w + gap), y: top + Math.floor(i / columns) * (h + gap), w, h,
  }));
  return { pads, top };
}

/** 누른 자리의 발판 번호이다. 발판 위쪽을 눌러도 가장 가까운 줄로 본다. 없으면 -1. */
export const findPad = ({ pads, top }, x, y) => {
  const row = pads.filter((pad) => (y < top ? pad.y === top : y >= pad.y - 4 && y <= pad.y + pad.h + 18));
  return pads.indexOf(row.find((pad) => x >= pad.x - 5 && x <= pad.x + pad.w + 5));
};

export const keyToPad = (key, count) => {
  if (count === 1 && key === " ") return 0;
  const index = KEYS.indexOf(key.toLowerCase());
  return index < count ? index : -1;
};

/** 발판을 그린다. isDown 은 눌린 모습, isCue 는 지금 누르라는 빛이다. paint 로 가운데 그림을 얹는다. */
export function drawPad(context, { x, y, w, h }, colors, { isDown, isCue }, paint) {
  const [dark, base, light] = colors;
  const push = isDown ? 5 : 0;
  rect(context, "#4a3a70", x, y, w, h + 8);
  rect(context, dark, x + 3, y + 3, w - 6, h + 2);
  rect(context, isCue ? "#ffffff" : base, x + 3, y + 3 + push, w - 6, h - 8);
  rect(context, isCue ? "#fff6d8" : light, x + 3, y + 3 + push, w - 6, 6);
  if (isCue) rect(context, base, x + 9, y + 13 + push, w - 18, h - 26);
  oval(context, "rgba(255, 255, 255, 0.4)", x + w / 2, y + h / 2 + push, Math.min(w, h) * 0.34, Math.min(w, h) * 0.34);
  paint?.(x + w / 2, y + h / 2 + push);
}
