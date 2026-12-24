// @ts-check
// 도트 그림을 그리는 가장 작은 도구입니다.
const LINE = "#6b4a5c";

export function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function rect(context, color, x, y, w, h) {
  context.fillStyle = color;
  context.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** 가장자리가 번지지 않게 한 줄씩 채우는 타원입니다. */
export function oval(context, color, cx, cy, rx, ry) {
  context.fillStyle = color;
  for (let y = -Math.floor(ry); y <= Math.floor(ry); y += 1) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.4) ** 2))));
    context.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2 + 1, 1);
  }
}

/** 칠한 곳의 바깥 한 칸을 선으로 두릅니다. */
function addOutline(canvas, color = LINE) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  const { data } = context.getImageData(0, 0, width, height);
  const filled = (x, y) => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] > 0;
  context.fillStyle = color;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) {
        context.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}

export function drawSprite(width, height, paint, line = LINE) {
  const canvas = makeCanvas(width, height);
  paint(canvas.getContext("2d"));
  return line ? addOutline(canvas, line) : canvas;
}
