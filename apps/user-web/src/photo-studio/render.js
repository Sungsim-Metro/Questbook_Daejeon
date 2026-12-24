// 편집 상태를 캔버스 한 장으로 그립니다. 화면에 보이는 미리보기와 저장본이 모두 이 파일을 거칩니다.
import { getBoothLayout, getCellRects, getCrop } from "./document.js";
import { drawFaceFilter, isFaceFilterReady } from "./face-filters.js";
import { applyLook, getDots, getLook } from "./filters.js";
import { createFrameLayer, drawFramePaper, getFrame, paintLayer } from "./frames.js";
import { SINGLE_WIDTH } from "./booth.js";
import { drawItem, formatDate } from "./items.js";

const EXPORT_SCALE = 3;

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function drawPhoto(shot, faces, cell, view, doc) {
  const { sx, sy, sw, sh } = getCrop(shot.width, shot.height, cell.w / cell.h, view);
  const dots = getDots(doc.filter, doc.strength);
  // 도트 필터는 작게 줄인 사진에 색을 입힌 뒤 번지지 않게 키웁니다.
  const cellDots = dots && cell.w < cell.full ? Math.round(dots * 0.6) : dots;
  const small = cellDots ? makeCanvas(cellDots, (cellDots * cell.h) / cell.w) : makeCanvas(cell.w, cell.h);
  const context = small.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(shot, sx, sy, sw, sh, 0, 0, small.width, small.height);
  if (faces) {
    // 얼굴 자리는 자르기 전 사진을 기준으로 하므로, 사진을 확대하고 옮긴 만큼 필터도 함께 옮깁니다.
    const scale = small.width / sw;
    context.save();
    context.translate(-sx * scale, -sy * scale);
    drawFaceFilter(context, doc.face, faces, shot.width * scale, shot.height * scale);
    context.restore();
  }
  const look = getLook(doc.filter, doc.strength, doc.adjust);
  if (look) {
    const image = context.getImageData(0, 0, small.width, small.height);
    applyLook(image.data, small.width, small.height, look);
    context.putImageData(image, 0, 0);
  }
  return small;
}

// 여러 컷 사진의 아래 여백에는 포토부스처럼 이름과 날짜를 남깁니다.
function drawCredit(context, doc, frame, booth) {
  const { width, height } = context.canvas;
  const dot = height / booth.height;
  const middle = height - (booth.foot * dot) / 2;
  const date = formatDate(doc.date, "line", false);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = frame.booth ? frame.booth.line : frame.isDark ? "#fff6df" : "#3f3358";
  if (frame.booth) {
    context.font = `700 ${dot * 11}px "Galmuri11", sans-serif`;
    context.fillText(`QUESTBOOK DAEJEON  ${date}`, width / 2, middle + dot * 6);
    return;
  }
  context.font = `700 ${dot * 17}px "Galmuri11", sans-serif`;
  context.fillText("QUESTBOOK DAEJEON", width / 2, middle - dot * 8);
  context.font = `400 ${dot * 11}px "Galmuri11", sans-serif`;
  context.fillText(date, width / 2, middle + dot * 9);
}

/**
 * 입력: 없음.
 * 출력: render(context, doc, shots) 함수.
 * 역할: 사진과 색 보정은 바뀌지 않았으면 다시 계산하지 않아 꿈돌이를 끌 때 끊기지 않게 한다.
 * 호출 예시: const render = createRenderer(); render(context, doc, shots);
 */
export function createRenderer() {
  let cached = [];
  const getLayer = createFrameLayer();

  return function render(context, doc, shots) {
    const { width, height } = context.canvas;
    const cells = getCellRects(doc).map((cell) => ({
      x: Math.round(cell.x * width), y: Math.round(cell.y * height), w: Math.round(cell.w * width), h: Math.round(cell.h * height), full: width,
    }));
    const frame = getFrame(doc.frame);
    const booth = getBoothLayout(doc.layout);
    context.clearRect(0, 0, width, height);
    if (booth && !frame.booth) drawFramePaper(context, width, height, frame);

    cells.forEach((cell, i) => {
      const keys = [shots[i], doc.cells[i], doc.face, isFaceFilterReady(doc.face), doc.faces[i], doc.filter, doc.strength, doc.adjust, cell.w, cell.h];
      if (!cached[i] || keys.some((key, k) => key !== cached[i].keys[k])) {
        cached[i] = { keys, picture: drawPhoto(shots[i], doc.faces[i], cell, doc.cells[i], doc) };
      }
      context.imageSmoothingEnabled = cached[i].picture.width === cell.w;
      context.drawImage(cached[i].picture, cell.x, cell.y, cell.w, cell.h);
    });
    if (frame.booth || frame.colors) paintLayer(context, getLayer(width, height, frame, cells, doc));

    if (booth) drawCredit(context, doc, frame, booth);
    doc.items.forEach((item) => drawItem(context, item, width, height));
  };
}

/**
 * 입력: 편집 상태, 찍은 사진들.
 * 출력: PNG Blob 을 담은 Promise.
 * 역할: 화면 크기와 상관없이 원본에 가까운 크기로 다시 그려 저장본을 만든다.
 * 호출 예시: const blob = await exportPhoto(doc, shots, getAspect(doc))
 */
export function exportPhoto(doc, shots, aspect) {
  // 포토부스 프레임의 도트가 고르게 커지도록 도트 칸 수의 정수 배로 저장합니다.
  const booth = getBoothLayout(doc.layout);
  const single = Math.min(1920, Math.max(1080, shots[0].width));
  const width = booth ? booth.width * EXPORT_SCALE : getFrame(doc.frame).booth ? Math.round(single / SINGLE_WIDTH) * SINGLE_WIDTH : single;
  const canvas = makeCanvas(width, width / aspect);
  const context = canvas.getContext("2d");
  createRenderer()(context, doc, shots);
  // 사진이 바탕이라 JPEG가 훨씬 작아 빨리 보내집니다. 비어 있는 곳이 까맣게 되지 않게 흰색을 깝니다.
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("photo-export"))), "image/jpeg", 0.92);
  });
}
