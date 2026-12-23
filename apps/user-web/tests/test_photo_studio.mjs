// 사진 편집 상태, 되돌리기, 색 보정, AR 자리 계산을 검증합니다.
import assert from "node:assert/strict";
import test from "node:test";
import { EYE_HEIGHT, findFloor, getCameraAxes, getTurn, project, standAt } from "../src/photo-studio/ar.js";
import {
  createDocument, createHistory, getAspect, getCellRects, getCrop, matchEmotion, placeInCell, reorderItem, snap,
} from "../src/photo-studio/document.js";
import { applyLook, FILTERS, getLook, NO_ADJUST } from "../src/photo-studio/filters.js";

const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: ${actual} ≠ ${expected}`);
const makeDoc = (layout, items = []) => createDocument({ layout, ratio: "3:4", items, date: "2026-12-23T09:30" });

test("똑바로 세운 폰은 앞을 보고, 왼쪽으로 돌면 꿈돌이가 화면 오른쪽으로 간다", () => {
  const front = getCameraAxes(0, 90, 0);
  [0, 1, 0].forEach((value, i) => near(front.forward[i], value, "forward"));
  [0, 0, 1].forEach((value, i) => near(front.up[i], value, "up"));
  const spot = [0, 3, -EYE_HEIGHT];
  near(project(spot, front, 0.75).x, 0.5, "정면");
  assert.ok(project(spot, getCameraAxes(15, 90, 0), 0.75).x > 0.5);
  assert.equal(getTurn(spot, getCameraAxes(90, 90, 0), 0.75), 1);
  assert.equal(getTurn(spot, getCameraAxes(-90, 90, 0), 0.75), -1);
  assert.equal(getTurn(spot, front, 0.75), 0);
});

test("가로로 눕힌 폰도 화면 위쪽이 하늘이다", () => {
  const axes = getCameraAxes(0, 0, -90, 90);
  near(axes.up[2], 1, "up");
});

test("바닥을 누른 자리에 꿈돌이의 발이 온다", () => {
  const axes = getCameraAxes(20, 70, 5);
  const spot = findFloor(0.7, 0.8, axes, 0.75);
  const seen = project(spot, axes, 0.75);
  near(seen.x, 0.7, "x");
  near(seen.y, 0.8, "y");
  // 하늘을 눌러도 끝없이 멀어지지 않습니다.
  assert.ok(Math.hypot(...findFloor(0.5, 0, getCameraAxes(0, 100, 0), 0.75)) < 10);
});

test("AR 꿈돌이는 멀수록 작고, 카메라 뒤에 있으면 그리지 않는다", () => {
  const axes = getCameraAxes(0, 80, 0);
  const close = standAt([0, 2, -EYE_HEIGHT], 0.9, axes, 0.75);
  const far = standAt([0, 5, -EYE_HEIGHT], 0.9, axes, 0.75);
  assert.ok(close.size > far.size * 1.8);
  near(close.rotation, 0, "기울기");
  assert.equal(standAt([0, -2, -EYE_HEIGHT], 0.9, axes, 0.75), null);
});

test("네 컷은 겹치지 않고 전체 안에 들어가며, 각 칸은 3:4 이다", () => {
  const doc = makeDoc("four");
  const cells = getCellRects(doc);
  assert.equal(cells.length, 4);
  cells.forEach((cell) => {
    near((cell.w * getAspect(doc)) / cell.h, 0.75, "칸 비율");
    assert.ok(cell.x > 0 && cell.y > 0 && cell.x + cell.w < 1 && cell.y + cell.h < 0.95);
  });
  assert.ok(cells[0].x + cells[0].w < cells[1].x && cells[0].y + cells[0].h < cells[2].y);
  const placed = placeInCell({ x: 0.5, y: 0.5, size: 0.4 }, cells[3]);
  near(placed.x, cells[3].x + cells[3].w / 2, "칸 가운데");
});

test("사진을 끝까지 옮기거나 확대해도 원본 밖을 자르지 않는다", () => {
  for (const zoom of [1, 2.5]) {
    for (const pan of [-1, 0, 1]) {
      const { sx, sy, sw, sh } = getCrop(1920, 1440, 0.75, { zoom, panX: pan, panY: pan });
      assert.ok(sx >= 0 && sy >= 0 && sx + sw <= 1920.001 && sy + sh <= 1440.001);
      near(sw / sh, 0.75, "비율");
    }
  }
});

test("감정 프레임은 직접 고른 표정을 바꾸지 않는다", () => {
  const doc = makeDoc("single", [
    { id: "a", type: "character", emotion: "idle" },
    { id: "b", type: "character", emotion: "cool", isEmotionPicked: true },
    { id: "c", type: "sticker" },
  ]);
  assert.deepEqual(matchEmotion(doc, "love").items.map((item) => item.emotion), ["love", "cool", undefined]);
});

test("되돌린 뒤 새로 고치면 다시 하기가 사라진다", () => {
  const history = createHistory("처음");
  history.commit("둘째");
  history.commit("셋째");
  assert.equal(history.undo(), "둘째");
  assert.equal(history.canRedo, true);
  history.commit("넷째");
  assert.equal(history.canRedo, false);
  assert.equal(history.undo(), "둘째");
  assert.equal(history.undo(), "처음");
  assert.equal(history.undo(), "처음");
});

test("앞뒤 순서는 끝에서 멈추고 가운데 근처는 가운데로 붙는다", () => {
  const doc = makeDoc("single", [{ id: "a" }, { id: "b" }, { id: "c" }]);
  assert.deepEqual(reorderItem(doc, "a", 1).items.map((item) => item.id), ["b", "a", "c"]);
  assert.equal(reorderItem(doc, "c", 1), doc);
  assert.equal(snap(0.507, 0.5, 0.014), 0.5);
  assert.equal(snap(0.55, 0.5, 0.014), 0.55);
});

test("원본은 사진을 건드리지 않고, 흑백은 색을 없애며, 세기 0은 원본과 같다", () => {
  assert.equal(getLook("none", 100, NO_ADJUST), null);
  FILTERS.forEach(({ id }) => assert.equal(getLook(id, 0, NO_ADJUST), null, id));
  const pixels = Uint8ClampedArray.from([200, 90, 30, 255, 20, 120, 220, 255]);
  applyLook(pixels, 2, 1, { ...getLook("mono"), grain: 0 });
  assert.ok(Math.max(...pixels.slice(0, 3)) - Math.min(...pixels.slice(0, 3)) <= 1);
  assert.equal(pixels[3], 255);
});
