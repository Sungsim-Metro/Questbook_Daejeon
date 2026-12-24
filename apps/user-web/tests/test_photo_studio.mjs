// 사진 편집 상태, 되돌리기, 색 보정, AR 자리 계산을 검증합니다.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { EYE_HEIGHT, findFloor, getCameraAxes, getTurn, project, standAt } from "../src/photo-studio/ar.js";
import {
  BOOTH_LAYOUTS, createDocument, createHistory, getAspect, getCellAspect, getCellRects, getCrop, matchEmotion, placeInCell, reorderItem, snap,
} from "../src/photo-studio/document.js";
import { PHOTO_EMOTIONS } from "../src/ggumdori-sprite.js";
import { UI_STRINGS_EN } from "../src/i18n/en.js";
import { UI_STRINGS_JA } from "../src/i18n/ja.js";
import { UI_STRINGS_ZH } from "../src/i18n/zh.js";
import { BOOTH_REFS, BOOTH_THEMES } from "../src/photo-studio/booth.js";
import { WINDOW_SHAPES } from "../src/photo-studio/booth-art.js";
import { getIconRows, ICON_NAMES } from "../src/photo-studio/camera-icons.js";
import { TOOLS } from "../src/photo-studio/panels.js";
import { applyLook, FILTERS, getLook, NO_ADJUST } from "../src/photo-studio/filters.js";
import { SCENES, SHAPES, WINDOWS } from "../src/photo-studio/frame-art.js";
import { FACE_ART } from "../src/photo-studio/face-filter-sizes.js";
import { FACE_FILTERS } from "../src/photo-studio/face-filters.js";
import { getPose, settle } from "../src/photo-studio/face-pose.js";
import { FRAME_GROUPS, FRAMES } from "../src/photo-studio/frames.js";
import { formatSeconds, getClipSize, getClipType } from "../src/photo-studio/recorder.js";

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

test("포토부스 컷은 겹치지 않고 제목과 아래 글자리를 비우며, 촬영 비율은 컷 모양과 같다", () => {
  const counts = { grid4: 4, strip4: 4, grid6: 6, wide3: 3 };
  BOOTH_LAYOUTS.forEach((layout) => {
    const doc = makeDoc(layout.id);
    const cells = getCellRects(doc);
    assert.equal(cells.length, counts[layout.id]);
    assert.equal(doc.cells.length, cells.length);
    cells.forEach((cell, i) => {
      near((cell.w * getAspect(doc)) / cell.h, getCellAspect(doc), "컷 비율");
      assert.ok(cell.x > 0 && cell.x + cell.w < 1);
      assert.ok(cell.y * layout.height >= layout.head - 0.001 && (1 - cell.y - cell.h) * layout.height >= layout.foot - 0.001);
      cells.slice(i + 1).forEach((other) => {
        assert.ok(cell.x + cell.w < other.x || other.x + other.w < cell.x || cell.y + cell.h < other.y || other.y + other.h < cell.y, "겹침");
      });
    });
    const last = cells[cells.length - 1];
    near(placeInCell({ x: 0.5, y: 0.5, size: 0.4 }, last).x, last.x + last.w / 2, "칸 가운데");
  });
  near(getCellAspect({ layout: "single", ratio: "9:16" }), 9 / 16, "한 장");
});

test("포토부스 주제는 가장 많은 컷까지 채우고, 있는 캐릭터·표정·창 모양만 쓴다", () => {
  const most = Math.max(...BOOTH_LAYOUTS.map(({ columns, rows }) => columns * rows));
  const emotions = PHOTO_EMOTIONS.map(({ id }) => id);
  BOOTH_THEMES.forEach((theme) => {
    assert.ok(theme.cells.length >= most, theme.id);
    [theme.single, ...theme.cells].forEach((cell) => {
      if (cell.face) assert.ok(cell.face === "hero" || BOOTH_REFS.includes(cell.face), theme.id);
      else assert.ok(WINDOW_SHAPES[cell.shape], `${theme.id} ${cell.shape}`);
      cell.cast.forEach(([who, emotion, how]) => {
        assert.ok(who === "hero" || BOOTH_REFS.includes(who), `${theme.id} ${who}`);
        assert.ok(emotions.includes(emotion), `${theme.id} ${emotion}`);
        assert.ok(["stand", "peek"].includes(how), `${theme.id} ${how}`);
      });
    });
  });
});

test("컷 창은 어느 틀에서나 가운데가 뚫려 있고 칸 밖으로 나가지 않는다", () => {
  BOOTH_LAYOUTS.forEach((layout) => {
    const [cell] = getCellRects({ layout: layout.id });
    const [a, b] = [(cell.w * layout.width) / 2, (cell.h * layout.height) / 2];
    Object.entries(WINDOW_SHAPES).forEach(([name, make]) => {
      const isIn = make(a, b);
      let open = 0;
      for (let y = -b - 6; y <= b + 6; y += 2) {
        for (let x = -a - 6; x <= a + 6; x += 2) {
          if (!isIn(x, y)) continue;
          open += 4;
          assert.ok(Math.abs(x) <= a + 0.5 && Math.abs(y) <= b + 0.5, `${name} 밖`);
        }
      }
      assert.ok(isIn(0, 0), `${name} 가운데`);
      assert.ok(open > a * b * 4 * 0.6, `${name} 창이 너무 좁음`);
    });
  });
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

test("프레임은 이름이 겹치지 않고 모두 고를 수 있는 갈래에 들어 있다", () => {
  const groups = FRAME_GROUPS.map(({ id }) => id);
  const [none, ...framed] = FRAMES;
  assert.equal(none.id, "none");
  assert.equal(new Set(FRAMES.map(({ id }) => id)).size, FRAMES.length);
  assert.equal(new Set(FRAMES.map(({ label }) => label)).size, FRAMES.length);
  framed.forEach((frame) => {
    assert.ok(groups.includes(frame.group), `${frame.id} 갈래`);
    if (frame.booth) return;
    assert.equal(frame.colors.length, 3, `${frame.id} 색`);
    if (frame.scene) assert.ok(SCENES[frame.scene], `${frame.id} 풍경`);
    if (frame.shape) assert.ok(SHAPES[frame.shape], `${frame.id} 모양`);
    if (frame.window) assert.ok(WINDOWS[frame.window], `${frame.id} 틀`);
  });
});

test("새 프레임과 동영상 문구는 세 언어로 모두 번역되어 있다", () => {
  const labels = [...FRAMES, ...FRAME_GROUPS, ...BOOTH_LAYOUTS].map(({ label }) => label).concat("포토부스", "동영상", "소리 켬", "소리 끔", "동영상 찍기", "찍은 동영상");
  [UI_STRINGS_EN, UI_STRINGS_JA, UI_STRINGS_ZH].forEach((strings) => labels.forEach((label) => assert.ok(strings[label], label)));
});

test("동영상 크기는 비율을 지키며 짝수이고, 시간은 분:초로 적는다", () => {
  [3 / 4, 1, 9 / 16].forEach((aspect) => {
    const { width, height } = getClipSize(aspect);
    assert.equal(width % 2 + height % 2, 0);
    assert.ok(Math.abs(width / height - aspect) < 0.002);
  });
  assert.equal(formatSeconds(7.9), "0:07");
  assert.equal(formatSeconds(65), "1:05");
});

test("동영상을 녹화할 수 없는 환경에서는 빈 형식을 돌려준다", () => {
  assert.equal(getClipType(), "");
});

test("카메라 단추 그림은 모두 12 x 12 도트이고, 편집 도구와 컷 틀마다 그림이 있다", () => {
  ICON_NAMES.forEach((name) => {
    const rows = getIconRows(name);
    assert.equal(rows.length, 12, name);
    rows.forEach((row) => assert.match(row, /^[.#]{12}$/, name));
  });
  [...TOOLS, ...BOOTH_LAYOUTS].forEach(({ id }) => assert.ok(ICON_NAMES.includes(id), id));
});

// 1920 x 1440 화면 가운데에 있는 정면 얼굴입니다. 값은 화면에 대한 비율이고, 적지 않은 점은 가운데에 둡니다.
const makeFace = (moves = {}) => {
  const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  Object.assign(points, {
    10: { x: 0.5, y: 0.35 }, 152: { x: 0.5, y: 0.65 }, 234: { x: 0.41, y: 0.5 }, 454: { x: 0.59, y: 0.5 },
    33: { x: 0.45, y: 0.46 }, 133: { x: 0.47, y: 0.46 }, 263: { x: 0.55, y: 0.46 }, 362: { x: 0.53, y: 0.46 },
    13: { x: 0.5, y: 0.58 }, 14: { x: 0.5, y: 0.581 }, ...moves,
  });
  return points;
};
const VIDEO = { width: 1920, height: 1440 };

test("얼굴 자리는 화면에 보이는 가운데를 기준으로 하고, 앞 카메라에서도 왼쪽은 왼쪽이다", () => {
  const plain = getPose(makeFace(), VIDEO, 0.75, false);
  // 1440 높이의 3:4 화면은 너비 1080 이므로 얼굴 너비 0.18 * 1920 이 0.32 가 됩니다.
  near(plain.size, (0.18 * 1920) / 1080, "크기");
  near(plain.angle, 0, "기울기");
  near(plain.spots.eyes.x, 0.5, "눈 가운데");
  const shifted = makeFace().map(({ x, y }) => ({ x: x + 0.1, y }));
  const [normal, mirrored] = [getPose(shifted, VIDEO, 0.75, false), getPose(shifted, VIDEO, 0.75, true)];
  near(mirrored.spots.nose.x, 1 - normal.spots.nose.x, "반전");
  [normal, mirrored].forEach(({ spots, angle }) => {
    assert.ok(spots.leftEar.x < spots.rightEar.x && spots.leftEye.x < spots.eyes.x);
    near(angle, 0, "반전 기울기");
  });
});

test("고개를 돌려도 필터 크기는 그대로이고, 입을 벌린 것을 알아본다", () => {
  const front = getPose(makeFace(), VIDEO, 0.75, false);
  const side = getPose(makeFace({ 234: { x: 0.46, y: 0.5 }, 454: { x: 0.54, y: 0.5 } }), VIDEO, 0.75, false);
  assert.ok(side.size > front.size * 0.9 && side.turn < 0.6);
  assert.equal(front.isOpen, false);
  assert.equal(getPose(makeFace({ 14: { x: 0.5, y: 0.63 } }), VIDEO, 0.75, false).isOpen, true);
});

test("얼굴 자리는 작은 떨림은 줄이고 크게 움직이면 바로 따라간다", () => {
  const move = (dx) => getPose(makeFace().map(({ x, y }) => ({ x: x + dx, y })), VIDEO, 0.75, false);
  const before = move(0);
  const small = move(0.001);
  assert.ok(settle(before, small).spots.nose.x < small.spots.nose.x);
  const large = move(0.1);
  assert.equal(settle(before, large), large);
  assert.equal(settle(undefined, large), large);
});

test("얼굴 필터는 있는 자리와 그림만 쓰고, 이름과 안내가 세 언어로 번역되어 있다", () => {
  const { spots } = getPose(makeFace(), VIDEO, 0.75, false);
  const pictures = new URL("../public/assets/face-filters/", import.meta.url);
  assert.equal(new Set(FACE_FILTERS.map(({ id }) => id)).size, FACE_FILTERS.length);
  FACE_FILTERS.forEach(({ id, label, hint, parts }) => {
    parts.forEach(({ art, spot }) => {
      assert.ok(spots[spot], `${id} ${spot}`);
      assert.ok(FACE_ART[art] && existsSync(new URL(`${art}.webp`, pictures)), `${id} ${art}`);
    });
    assert.ok(existsSync(new URL(`sample-${id}.webp`, pictures)), id);
    [UI_STRINGS_EN, UI_STRINGS_JA, UI_STRINGS_ZH].forEach((strings) => [label, hint].filter(Boolean).forEach((text) => assert.ok(strings[text], text)));
  });
});

test("얼굴을 찾는 도구는 밖으로 통계를 보내지 않는 판이다", () => {
  const folder = new URL("../public/assets/face/", import.meta.url);
  const [version, ...others] = readdirSync(folder);
  assert.deepEqual(others, []);
  assert.ok(readFileSync(new URL("../src/photo-studio/face-tracker.js", import.meta.url), "utf8").includes(`"/assets/face/${version}"`));
  // MediaPipe 1.0 부터는 vision.mjs 가 구글 주소로 사용 통계를 보냅니다.
  assert.doesNotMatch(readFileSync(new URL(`${version}/vision.mjs`, folder), "utf8"), /https?:\/\//);
});
