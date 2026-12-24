// @ts-check
// 카메라 게임에서 얼굴 필터와 어울리게 쓰는 폭신한 그림입니다. 원본은 scripts/camera-game-art 에 있습니다.

/** @type {Map<string, Promise<HTMLImageElement | null>>} */
const kept = new Map();
function load(name) {
  const known = kept.get(name);
  if (known) return known;
  const image = new Image();
  image.src = `/assets/camera-games/${name}.webp`;
  // 받지 못한 그림은 잊어, 다음에 게임을 열 때 다시 받습니다.
  const ready = image.decode().then(() => image, () => { kept.delete(name); return null; });
  kept.set(name, ready);
  return ready;
}

/**
 * 입력: 그림 이름들.
 * 출력: 이름마다 그림. 받지 못한 그림은 null 이므로 부르는 쪽에서 도트 그림을 대신 쓴다.
 * 호출 예시: const { pepper } = await loadSoftArt(["pepper"]);
 * @param {string[]} names
 * @returns {Promise<Record<string, HTMLImageElement | null>>}
 */
export async function loadSoftArt(names) {
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await load(name)])));
}

/**
 * 그림을 부드럽게 줄여 그린다. 게임 캔버스는 도트에 맞춰져 있어 그릴 때만 바꾼다.
 * @param {CanvasRenderingContext2D} context
 * @param {CanvasImageSource} picture
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 */
export function drawSoft(context, picture, x, y, width, height) {
  context.save();
  context.imageSmoothingEnabled = !(picture instanceof HTMLCanvasElement);
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, x, y, width, height);
  context.restore();
}
