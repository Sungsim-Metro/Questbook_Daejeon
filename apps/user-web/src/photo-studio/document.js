// @ts-check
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

/**
 * 여러 컷을 한 장에 담는 포토부스 틀입니다. 길이는 모두 도트 칸 수이고, 저장할 때 정수 배로 키웁니다.
 * head 는 제목이, foot 은 이름과 날짜가 들어가는 자리입니다.
 */
export const BOOTH_LAYOUTS = [
  { id: "grid4", label: "네모 네 컷", columns: 2, rows: 2, width: 480, height: 720, head: 54, foot: 42, side: 18, gap: 16 },
  { id: "strip4", label: "세로 네 컷", columns: 1, rows: 4, width: 360, height: 1080, head: 54, foot: 42, side: 20, gap: 16 },
  { id: "grid6", label: "여섯 컷", columns: 2, rows: 3, width: 480, height: 720, head: 54, foot: 42, side: 16, gap: 15 },
  { id: "wide3", label: "가로 세 컷", columns: 3, rows: 1, width: 930, height: 360, head: 54, foot: 36, side: 18, gap: 18 },
];
/** 여러 컷이면 그 틀을, 한 장이면 undefined 를 돌려준다. */
export const getBoothLayout = (id) => BOOTH_LAYOUTS.find((layout) => layout.id === id);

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
    // 여러 컷 프레임에 함께 나오는 꿈돌이 그림들입니다.
    heroes: [],
    cells: getCellRects({ layout }).map(() => ({ zoom: 1, panX: 0, panY: 0 })),
    frame: "none",
    // 얼굴 필터와, 컷마다 찾은 얼굴 자리입니다. 아직 찾지 않은 컷은 null 입니다.
    // 얼굴 자리는 고칠 수 있는 값이 아니라서, 찾으면 이 배열을 그 자리에서 채우고 되돌리기 기록과 함께 씁니다.
    face: "none",
    faces: getCellRects({ layout }).map(() => null),
    filter: "none",
    strength: 100,
    adjust: NO_ADJUST,
  };
}

/** 완성된 사진의 가로/세로 비율입니다. */
export function getAspect({ layout, ratio }) {
  const booth = getBoothLayout(layout);
  return booth ? booth.width / booth.height : RATIOS.find((item) => item.id === ratio)?.value || 3 / 4;
}

/** 사진이 들어갈 칸들을 전체에 대한 비율 { x, y, w, h } 로 돌려준다. */
export function getCellRects({ layout }) {
  const booth = getBoothLayout(layout);
  if (!booth) return [{ x: 0, y: 0, w: 1, h: 1 }];
  const { columns, rows, width, height, head, foot, side, gap } = booth;
  const w = Math.floor((width - side * 2 - gap * (columns - 1)) / columns);
  const h = Math.floor((height - head - foot - gap * (rows - 1)) / rows);
  return Array.from({ length: columns * rows }, (_, index) => ({
    x: (side + (index % columns) * (w + gap)) / width,
    y: (head + Math.floor(index / columns) * (h + gap)) / height,
    w: w / width,
    h: h / height,
  }));
}

/** 컷 하나의 가로/세로 비율입니다. 촬영 화면을 이 모양으로 보여 줍니다. */
export function getCellAspect({ layout, ratio }) {
  const [cell] = getCellRects({ layout });
  return (cell.w / cell.h) * getAspect({ layout, ratio });
}

/**
 * 입력: 한 컷 화면에 놓인 꿈돌이, 그 컷이 들어갈 칸.
 * 출력: 여러 컷 전체를 기준으로 옮긴 꿈돌이.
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
