// 편집 중인 사진 한 장의 상태와 되돌리기입니다. 화면과 무관한 계산만 둡니다.
//
// 위치와 크기는 사진에 대한 비율입니다. x·y 는 그림 한가운데(0~1), size 는 사진 너비에 대한 비율이라
// 작은 미리보기와 큰 저장본이 같은 모양이 됩니다.

import { NO_ADJUST } from "./filters.js";

export const RATIOS = [
  { id: "3:4", value: 3 / 4 },
  { id: "1:1", value: 1 },
  { id: "9:16", value: 9 / 16 },
];

// 네 컷 사진의 여백입니다. 너비를 1로 둔 길이입니다.
const FOUR = { margin: 0.045, gap: 0.028, footer: 0.15, cell: 3 / 4 };

export const SIZE_LIMITS = {
  character: [0.1, 1.3], sticker: [0.05, 0.9], text: [0.025, 0.2], date: [0.025, 0.2],
};
export const MAX_ITEMS = 40;
const HISTORY_LIMIT = 50;

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

let lastId = 0;
export const createId = () => `item-${(lastId += 1)}`;

/** 새로 찍은 사진의 편집 상태를 만든다. */
export function createDocument({ layout, ratio, items, date }) {
  return {
    layout,
    ratio,
    items,
    date,
    cells: Array.from({ length: layout === "four" ? 4 : 1 }, () => ({ zoom: 1, panX: 0, panY: 0 })),
    frame: "none",
    filter: "none",
    strength: 100,
    adjust: NO_ADJUST,
  };
}

/** 완성된 사진의 가로/세로 비율입니다. */
export function getAspect({ layout, ratio }) {
  if (layout !== "four") return RATIOS.find((item) => item.id === ratio)?.value || 3 / 4;
  const cellWidth = (1 - FOUR.margin * 2 - FOUR.gap) / 2;
  return 1 / (FOUR.margin + (cellWidth / FOUR.cell) * 2 + FOUR.gap + FOUR.footer);
}

/** 사진이 들어갈 칸들을 전체에 대한 비율 { x, y, w, h } 로 돌려준다. */
export function getCellRects(doc) {
  if (doc.layout !== "four") return [{ x: 0, y: 0, w: 1, h: 1 }];
  const aspect = getAspect(doc);
  const w = (1 - FOUR.margin * 2 - FOUR.gap) / 2;
  const h = (w / FOUR.cell) * aspect;
  return [0, 1, 2, 3].map((index) => ({
    x: FOUR.margin + (index % 2) * (w + FOUR.gap),
    y: (FOUR.margin + Math.floor(index / 2) * (w / FOUR.cell + FOUR.gap)) * aspect,
    w,
    h,
  }));
}

/**
 * 입력: 한 컷 화면에 놓인 꿈돌이, 그 컷이 들어갈 칸.
 * 출력: 네 컷 전체를 기준으로 옮긴 꿈돌이.
 * 역할: 촬영할 때 본 자리 그대로 칸 안에 세운다.
 * 호출 예시: placeInCell(item, getCellRects(doc)[2])
 */
export function placeInCell(item, cell) {
  return { ...item, x: cell.x + item.x * cell.w, y: cell.y + item.y * cell.h, size: item.size * cell.w };
}

/**
 * 입력: 원본 사진 크기, 채울 칸의 가로/세로 비율, { zoom, panX, panY }.
 * 출력: 원본에서 잘라 쓸 { sx, sy, sw, sh }.
 * 역할: 칸을 빈틈없이 채우며 확대하고 옮긴다. pan 은 -1~1 이고 사진 밖으로 나가지 않는다.
 * 호출 예시: getCrop(1920, 1440, 0.75, { zoom: 1, panX: 0, panY: 0 })
 */
export function getCrop(width, height, aspect, { zoom, panX, panY }) {
  const sw = Math.min(width, height * aspect) / zoom;
  const sh = sw / aspect;
  return { sx: ((width - sw) / 2) * (1 + panX), sy: ((height - sh) / 2) * (1 + panY), sw, sh };
}

/** 고른 것 하나만 바꾼 새 편집 상태를 돌려준다. */
export function patchItem(doc, id, patch) {
  return { ...doc, items: doc.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) };
}

/** 고른 것을 한 칸 앞(1)이나 뒤(-1)로 옮긴다. */
export function reorderItem(doc, id, step) {
  const from = doc.items.findIndex((item) => item.id === id);
  const to = clamp(from + step, 0, doc.items.length - 1);
  if (from < 0 || from === to) return doc;
  const items = [...doc.items];
  items.splice(to, 0, ...items.splice(from, 1));
  return { ...doc, items };
}

/**
 * 입력: 편집 상태, 프레임의 감정.
 * 출력: 꿈돌이 표정을 프레임에 맞춘 편집 상태.
 * 역할: 표정을 직접 고른 꿈돌이는 그대로 두고 나머지만 바꾼다.
 * 호출 예시: matchEmotion(doc, "love")
 */
export function matchEmotion(doc, emotion) {
  return {
    ...doc,
    items: doc.items.map((item) => (item.type === "character" && !item.isEmotionPicked ? { ...item, emotion } : item)),
  };
}

/**
 * 입력: 옮기려는 자리, 자석처럼 붙을 자리, 붙는 거리.
 * 출력: 가까우면 붙을 자리, 아니면 원래 자리.
 * 역할: 가운데 맞추기와 수평 맞추기를 돕는다.
 * 호출 예시: snap(0.505, 0.5, 0.012) === 0.5
 */
export const snap = (value, target, distance) => (Math.abs(value - target) < distance ? target : value);

/** 되돌리기 기록입니다. commit 으로 쌓고 undo·redo 로 오간다. */
export function createHistory(first) {
  let entries = [first];
  let index = 0;
  return {
    get current() { return entries[index]; },
    get canUndo() { return index > 0; },
    get canRedo() { return index < entries.length - 1; },
    commit(doc) {
      if (doc === entries[index]) return;
      entries = [...entries.slice(0, index + 1), doc].slice(-HISTORY_LIMIT);
      index = entries.length - 1;
    },
    undo() { index = Math.max(0, index - 1); return entries[index]; },
    redo() { index = Math.min(entries.length - 1, index + 1); return entries[index]; },
  };
}
