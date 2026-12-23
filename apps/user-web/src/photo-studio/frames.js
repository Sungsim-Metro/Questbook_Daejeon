// 감정별 사진 프레임입니다. 그림 파일 없이 도트로 그려 어떤 비율과 크기에도 맞습니다.
import { drawMark } from "../ggumdori-sprite.js";

/**
 * emotion 이 있는 프레임을 고르면 꿈돌이 표정도 함께 바뀝니다.
 * colors 는 [바탕, 체크무늬, 안쪽 선]이고 marks 는 둘레에 놓는 기호입니다.
 */
export const FRAMES = [
  { id: "none", label: "없음" },
  { id: "happy", label: "신나는 날", emotion: "happy", colors: ["#ffe27a", "#fff3bd", "#c98a2b"], marks: ["spark", "note"] },
  { id: "love", label: "설레는 날", emotion: "love", colors: ["#ffb7cb", "#ffdbe6", "#c55c80"], marks: ["heart"] },
  { id: "excited", label: "흥겨운 날", emotion: "excited", colors: ["#cdb9f3", "#e8ddff", "#7559b8"], marks: ["note", "spark"] },
  { id: "cool", label: "멋진 날", emotion: "cool", colors: ["#9fd0f5", "#d8eefd", "#3a7fb0"], marks: ["spark"] },
  { id: "surprised", label: "깜짝 놀란 날", emotion: "surprised", colors: ["#ffc79b", "#ffe5cd", "#c2673a"], marks: ["bang"] },
  { id: "angry", label: "삐진 날", emotion: "angry", colors: ["#ffb0ae", "#ffd9d6", "#b8434f"], marks: ["huff"] },
  { id: "sleepy", label: "나른한 날", emotion: "sleepy", colors: ["#6f63a8", "#8579c0", "#3f3358"], marks: ["zzz", "spark"] },
  { id: "sad", label: "촉촉한 날", emotion: "sad", colors: ["#a9c4de", "#c9dcee", "#54779b"], marks: ["tear"] },
  { id: "white", label: "하양", colors: ["#ffffff", "#ffffff", "#e4deee"], marks: [] },
  { id: "polaroid", label: "폴라로이드", colors: ["#fffdf8", "#fffdf8", "#ddd6c8"], marks: [], bottom: 0.17 },
  { id: "film", label: "필름", colors: ["#1f1b24", "#1f1b24", "#000000"], marks: [], film: true },
];

export const getFrame = (id) => FRAMES.find((frame) => frame.id === id) || FRAMES[0];

// 테두리 두께입니다. 사진 너비에 대한 비율입니다.
const BAND = 0.052;
const FILM_BAND = 0.085;

function fillPattern(context, width, height, [base, light], dot) {
  context.fillStyle = base;
  context.fillRect(0, 0, width, height);
  if (base === light) return;
  context.fillStyle = light;
  const step = dot * 4;
  for (let y = 0; y * step < height; y += 1) {
    for (let x = y % 2; x * step < width; x += 2) context.fillRect(x * step, y * step, step, step);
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
function drawMarks(context, width, height, marks, band, dot) {
  if (marks.length === 0) return;
  const inset = band * 0.95;
  const big = dot * 2;
  [[inset, inset], [width - inset, inset], [inset, height - inset], [width - inset, height - inset]].forEach(([x, y], i) => {
    drawMark(context, marks[i % marks.length], x, y, big);
  });
  const small = dot;
  const line = band / 2;
  [0.3, 0.5, 0.7].forEach((ratio, i) => {
    const mark = marks[(i + 1) % marks.length];
    drawMark(context, mark, width * ratio, line, small);
    drawMark(context, mark, width * ratio, height - line, small);
    drawMark(context, mark, line, height * ratio, small);
    drawMark(context, mark, width - line, height * ratio, small);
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

/**
 * 입력: 캔버스 context, 너비, 높이, 프레임, 사진 칸 목록(px).
 * 출력: 없음.
 * 역할: 네 컷 사진에서 사진보다 먼저 까는 바탕을 그린다.
 * 호출 예시: drawFramePaper(context, 1600, 2234, getFrame("love"))
 */
export function drawFramePaper(context, width, height, frame) {
  fillPattern(context, width, height, frame.colors || ["#ffffff", "#ffffff"], width / 200);
}

/**
 * 입력: 캔버스 context, 너비, 높이, 프레임, 사진 칸 목록(px).
 * 출력: 없음.
 * 역할: 사진 위에 테두리와 기호를 그린다. 한 장이면 가장자리를 덮고, 네 컷이면 칸 둘레를 두른다.
 * 호출 예시: drawFrame(context, 1440, 1920, getFrame("happy"), cells)
 */
export function drawFrame(context, width, height, frame, cells) {
  if (frame.film) {
    drawFilm(context, width, height, cells);
    return;
  }
  const dot = Math.max(1, width / 200);
  if (cells.length > 1) {
    if (!frame.colors) return;
    cells.forEach((cell) => drawInnerEdge(context, cell, frame.colors, dot));
    drawMarks(context, width, height, frame.marks, width * 0.04, dot);
    return;
  }
  if (!frame.colors) return;
  const band = width * BAND;
  const bottom = frame.bottom ? width * frame.bottom : band;
  const inner = { x: band, y: band, w: width - band * 2, h: height - band - bottom };
  context.save();
  context.beginPath();
  context.rect(0, 0, width, height);
  context.rect(inner.x, inner.y, inner.w, inner.h);
  context.clip("evenodd");
  fillPattern(context, width, height, frame.colors, dot);
  context.restore();
  drawInnerEdge(context, inner, frame.colors, dot);
  drawMarks(context, width, height, frame.marks, band, dot);
}
