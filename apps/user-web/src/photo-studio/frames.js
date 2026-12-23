// 사진 프레임입니다. 그림 파일 없이 도트로 그려 어떤 비율과 크기에도 맞습니다.
// 모든 프레임은 너비를 200칸으로 나눈 도트(dot) 단위로 그립니다.
import { getSprite } from "../minigames/art.js";
import { paintMark, SCENES, SHAPES, WINDOWS } from "./frame-art.js";

export const FRAME_GROUPS = [
  { id: "mood", label: "감정" }, { id: "daejeon", label: "대전" }, { id: "season", label: "계절" }, { id: "fun", label: "모양" }, { id: "basic", label: "기본" },
];

/**
 * emotion 이 있는 프레임을 고르면 꿈돌이 표정도 함께 바뀝니다.
 * colors 는 [바탕, 무늬, 안쪽 선], marks 는 둘레에 놓는 기호, sprites 는 모서리에 놓는 대전 그림입니다.
 * footer 는 네 컷의 아래 여백 양옆에 놓는 그림입니다.
 * scene 은 사진 아래에 까는 풍경, shape 는 사진을 오려 내는 모양, window 는 화면 틀입니다. (frame-art.js)
 * isDark 는 바탕이 어두워 글자를 밝게 써야 하는 프레임입니다.
 */
export const FRAMES = [
  { id: "none", label: "없음" },
  { id: "happy", group: "mood", label: "신나는 날", emotion: "happy", colors: ["#ffe27a", "#fff3bd", "#c98a2b"], marks: ["spark", "note"] },
  { id: "love", group: "mood", label: "설레는 날", emotion: "love", colors: ["#ffb7cb", "#ffdbe6", "#c55c80"], marks: ["heart"] },
  { id: "excited", group: "mood", label: "흥겨운 날", emotion: "excited", colors: ["#cdb9f3", "#e8ddff", "#7559b8"], marks: ["note", "spark"] },
  { id: "cool", group: "mood", label: "멋진 날", emotion: "cool", colors: ["#9fd0f5", "#d8eefd", "#3a7fb0"], marks: ["spark"] },
  { id: "surprised", group: "mood", label: "깜짝 놀란 날", emotion: "surprised", colors: ["#ffc79b", "#ffe5cd", "#c2673a"], marks: ["bang"] },
  { id: "angry", group: "mood", label: "삐진 날", emotion: "angry", colors: ["#ffb0ae", "#ffd9d6", "#b8434f"], marks: ["huff"] },
  { id: "sleepy", group: "mood", label: "나른한 날", emotion: "sleepy", colors: ["#6f63a8", "#8579c0", "#3f3358"], marks: ["zzz", "spark"], isDark: true },
  { id: "sad", group: "mood", label: "촉촉한 날", emotion: "sad", colors: ["#a9c4de", "#c9dcee", "#54779b"], marks: ["tear"] },
  { id: "bakery", group: "daejeon", label: "빵 나들이", colors: ["#fff6e6", "#f3a78f", "#a9583f"], pattern: "gingham", sprites: ["soboro", "croissant", "strawberry", "croquette"], footer: ["soboro", "strawberry"] },
  { id: "expo", group: "daejeon", label: "엑스포의 밤", colors: ["#2f3270", "#3b3f86", "#1d1e4a"], marks: ["star"], scene: "expo", isDark: true },
  { id: "tashu", group: "daejeon", label: "타슈 나들이", colors: ["#a6dcf5", "#c9ecfb", "#3f8a5c"], pattern: "stripe", scene: "ride", footer: ["tree", "tree"] },
  { id: "spa", group: "daejeon", label: "유성 온천", colors: ["#ffdcc7", "#ffeadd", "#c07a5c"], pattern: "dots", scene: "spa", footer: ["duck", "duck"] },
  { id: "spring", group: "season", label: "벚꽃", colors: ["#ffd3e1", "#ffe8ef", "#d77a9d"], pattern: "dots", marks: ["petal"], scene: "petals" },
  { id: "summer", group: "season", label: "여름 물놀이", colors: ["#8fdcf2", "#b9ecf8", "#2f83b3"], pattern: "stripe", marks: ["sun"], scene: "waves" },
  { id: "autumn", group: "season", label: "단풍", colors: ["#ffd79a", "#ffe6bf", "#a85426"], pattern: "gingham", marks: ["leaf"], scene: "leaves" },
  { id: "winter", group: "season", label: "첫눈", colors: ["#9db9ea", "#b8cdf2", "#5a74b0"], pattern: "dots", marks: ["snow"], scene: "snow" },
  { id: "heart", group: "fun", label: "하트 창", colors: ["#ff9db8", "#ffc4d4", "#ffffff"], pattern: "dots", marks: ["heart"], shape: "heart" },
  { id: "cloud", group: "fun", label: "구름 창", colors: ["#9ad7f7", "#bfe7fb", "#ffffff"], pattern: "stripe", marks: ["spark"], shape: "cloud" },
  { id: "stamp", group: "fun", label: "우표", colors: ["#fffaf0", "#fffaf0", "#d8c7ae"], marks: [], window: "stamp" },
  { id: "console", group: "fun", label: "게임기", colors: ["#8fd8c4", "#8fd8c4", "#3f3358"], marks: [], window: "console" },
  { id: "quest", group: "fun", label: "퀘스트 완료", colors: ["#5d4c80", "#5d4c80", "#ffd84d"], marks: ["star"], window: "quest", isDark: true },
  { id: "desktop", group: "fun", label: "컴퓨터 창", colors: ["#f5e9ff", "#f5e9ff", "#5d4c80"], marks: ["heart"], window: "desktop" },
  { id: "white", group: "basic", label: "하양", colors: ["#ffffff", "#ffffff", "#e4deee"], marks: [] },
  { id: "black", group: "basic", label: "검정", colors: ["#26212e", "#26212e", "#0f0c14"], marks: [], isDark: true },
  { id: "polaroid", group: "basic", label: "폴라로이드", colors: ["#fffdf8", "#fffdf8", "#ddd6c8"], marks: [], bottom: 0.17 },
  { id: "film", group: "basic", label: "필름", colors: ["#1f1b24", "#1f1b24", "#000000"], marks: [], film: true, isDark: true },
];

export const getFrame = (id) => FRAMES.find((frame) => frame.id === id) || FRAMES[0];

// 테두리 두께입니다. 사진 너비에 대한 비율입니다.
const BAND = 0.052;
const FILM_BAND = 0.085;

const PATTERNS = {
  check(x, y) { return (x + y) % 2 === 0; },
  stripe(x) { return x % 2 === 0; },
  dots(x, y) { return y % 2 === 0 && (x + (y % 4 ? 2 : 0)) % 4 === 0; },
};

function fillPattern(context, width, height, { colors: [base, light], pattern = "check" }, dot) {
  context.fillStyle = base;
  context.fillRect(0, 0, width, height);
  if (base === light) return;
  context.fillStyle = light;
  if (pattern === "gingham") {
    // 가로줄과 세로줄이 겹치는 곳이 진해지는 식탁보 무늬입니다.
    const step = dot * 5;
    context.save();
    context.globalAlpha *= 0.5;
    for (let x = 0; x < width; x += step * 2) context.fillRect(x, 0, step, height);
    for (let y = 0; y < height; y += step * 2) context.fillRect(0, y, width, step);
    context.restore();
    return;
  }
  const step = dot * (pattern === "dots" ? 2 : 4);
  const isLight = PATTERNS[pattern];
  for (let y = 0; y * step < height; y += 1) {
    for (let x = 0; x * step < width; x += 1) if (isLight(x, y)) context.fillRect(x * step, y * step, step, step);
  }
}

// 안쪽 네 모서리를 한 칸씩 깎은 도트 테두리로 사진을 감쌉니다.
function drawInnerEdge(context, { x, y, w, h }, colors, dot) {
  context.fillStyle = colors[2];
  context.fillRect(x, y, w, dot);
  context.fillRect(x, y + h - dot, w, dot);
  context.fillRect(x, y, dot, h);
  context.fillRect(x + w - dot, y, dot, h);
  [[x, y], [x + w - dot * 2, y], [x, y + h - dot * 2], [x + w - dot * 2, y + h - dot * 2]].forEach(([left, top]) => {
    context.fillRect(left, top, dot * 2, dot * 2);
  });
}

// 둘레를 따라 기호를 놓습니다. 모서리는 크게, 변은 작게 두어 사진을 가리지 않습니다.
function drawMarks(context, width, height, marks, band, dot, hasSides = true) {
  if (marks.length === 0) return;
  const inset = band * 0.95;
  const big = dot * 2;
  [[inset, inset], [width - inset, inset], [inset, height - inset], [width - inset, height - inset]].forEach(([x, y], i) => {
    paintMark(context, marks[i % marks.length], x, y, big);
  });
  const small = dot;
  const line = band / 2;
  [0.3, 0.5, 0.7].forEach((ratio, i) => {
    const mark = marks[(i + 1) % marks.length];
    paintMark(context, mark, width * ratio, line, small);
    paintMark(context, mark, width * ratio, height - line, small);
    if (!hasSides) return;
    paintMark(context, mark, line, height * ratio, small);
    paintMark(context, mark, width - line, height * ratio, small);
  });
}

function drawFilm(context, width, height, cells) {
  const band = width * FILM_BAND;
  context.fillStyle = "#1f1b24";
  const isFour = cells.length > 1;
  if (!isFour) {
    context.fillRect(0, 0, band, height);
    context.fillRect(width - band, 0, band, height);
  }
  // 양옆으로 구멍이 줄지어 있는 세로 필름입니다.
  const hole = isFour ? width * 0.02 : band * 0.42;
  const count = Math.round(height / (hole * 2.3));
  context.fillStyle = "#f7f1e6";
  for (let i = 0; i < count; i += 1) {
    const y = ((i + 0.5) * height) / count - hole * 0.6;
    const x = isFour ? width * 0.0125 : (band - hole) / 2;
    context.fillRect(x, y, hole, hole * 1.2);
    context.fillRect(width - x - hole, y, hole, hole * 1.2);
  }
}

// 대전 그림을 가운데 자리와 한 변의 길이로 놓습니다.
function drawPicture(context, name, x, y, size) {
  const picture = getSprite(name);
  const scale = size / Math.max(picture.width, picture.height);
  context.imageSmoothingEnabled = false;
  context.drawImage(picture, x - (picture.width * scale) / 2, y - (picture.height * scale) / 2, picture.width * scale, picture.height * scale);
}

/**
 * 입력: 캔버스 context, 너비, 높이, 프레임.
 * 출력: 없음.
 * 역할: 네 컷 사진에서 사진보다 먼저 까는 바탕을 그린다.
 * 호출 예시: drawFramePaper(context, 1600, 2234, getFrame("love"))
 */
export function drawFramePaper(context, width, height, frame) {
  fillPattern(context, width, height, frame.colors ? frame : { colors: ["#ffffff", "#ffffff"] }, width / 200);
}

// 네 컷은 칸 둘레를 두르고, 그림은 이름을 적는 아래 여백의 양옆에 놓습니다.
function drawFourFrame(context, width, height, frame, cells, dot) {
  cells.forEach((cell) => drawInnerEdge(context, cell, frame.colors, dot));
  drawMarks(context, width, height, frame.marks || [], width * 0.04, dot);
  const last = cells[cells.length - 1];
  const middle = (last.y + last.h + height) / 2;
  (frame.footer || []).forEach((name, i) => drawPicture(context, name, width * (i ? 0.86 : 0.14), middle, dot * 24));
}

function drawSingleFrame(context, width, height, frame, dot) {
  if (frame.window) {
    WINDOWS[frame.window](context, width, height, dot, frame);
    return;
  }
  const band = width * BAND;
  if (frame.shape) {
    context.save();
    SHAPES[frame.shape](context, width, height, dot, frame.colors[2]);
    context.clip();
    fillPattern(context, width, height, frame, dot);
    context.restore();
    drawMarks(context, width, height, frame.marks, band * 1.6, dot, false);
    return;
  }
  const bottom = frame.bottom ? width * frame.bottom : band;
  const inner = { x: band, y: band, w: width - band * 2, h: height - band - bottom };
  context.save();
  context.beginPath();
  context.rect(0, 0, width, height);
  context.rect(inner.x, inner.y, inner.w, inner.h);
  context.clip("evenodd");
  fillPattern(context, width, height, frame, dot);
  context.restore();
  drawInnerEdge(context, inner, frame.colors, dot);
  // 풍경은 아래쪽 기호를 덮습니다.
  drawMarks(context, width, height, frame.marks || [], band, dot);
  if (frame.scene) SCENES[frame.scene](context, width, height, dot, drawPicture);
  const inset = dot * 17;
  (frame.sprites || []).forEach((name, i) => {
    drawPicture(context, name, i % 2 ? width - inset : inset, i < 2 ? inset : height - inset, dot * 32);
  });
}

/**
 * 입력: 캔버스 context, 너비, 높이, 프레임, 사진 칸 목록(px).
 * 출력: 없음.
 * 역할: 사진 위에 테두리와 기호를 그린다. 한 장이면 가장자리를 덮고, 네 컷이면 칸 둘레를 두른다.
 * 호출 예시: drawFrame(context, 1440, 1920, getFrame("happy"), cells)
 */
export function drawFrame(context, width, height, frame, cells) {
  if (!frame.colors) return;
  if (frame.film) {
    drawFilm(context, width, height, cells);
    return;
  }
  const dot = Math.max(0.5, width / 200);
  if (cells.length > 1) drawFourFrame(context, width, height, frame, cells, dot);
  else drawSingleFrame(context, width, height, frame, dot);
}

/**
 * 입력: 없음.
 * 출력: getLayer(width, height, frame, cells) 함수. 프레임만 그린 캔버스를 돌려준다.
 * 역할: 같은 프레임을 다시 그리지 않아, 촬영 미리보기와 끌어 옮기기가 끊기지 않게 한다.
 * 호출 예시: const getLayer = createFrameLayer(); context.drawImage(getLayer(720, 960, frame, cells), 0, 0)
 */
export function createFrameLayer() {
  let layer = null;
  let key = "";
  return (width, height, frame, cells) => {
    const next = `${frame.id}:${width}:${height}:${cells.length}`;
    if (key !== next) {
      layer = document.createElement("canvas");
      layer.width = width;
      layer.height = height;
      drawFrame(layer.getContext("2d"), width, height, frame, cells);
      key = next;
    }
    return layer;
  };
}
