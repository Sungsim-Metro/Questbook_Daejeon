// @ts-check
// 얼굴에 씌우는 대전 필터입니다. 그림은 scripts/face-filter-art 에서 미리 그려 두고, 여기서는 붙일 자리와 움직임만 정합니다.
import { FACE_ART } from "./face-filter-sizes.js";

/** @typedef {import("./face-pose.js").Pose} Pose */
/**
 * spot 은 얼굴에서 붙일 곳, x·y 는 거기서 그림의 기준점까지의 거리입니다. 얼굴 너비를 200으로 봅니다.
 * isFlat 이면 고개를 돌린 만큼 좁아지고, isOpen 이면 입을 벌렸을 때만 나옵니다. move 는 화면에서만 보이는 움직임입니다.
 * @typedef {{ art: string, spot: string, x?: number, y?: number, scale?: number, angle?: number, flip?: boolean, isFlat?: boolean, isOpen?: boolean,
 *   move?: "sway" | "float" | "twinkle" | "rise", delay?: number }} Part
 */

const HOME = "/assets/face-filters";
const FACE_WIDTH = 200;

/** @returns {Part[]} */
const blush = (art, scale = 1) => [
  { art, spot: "leftCheek", x: -6, y: -14, scale }, { art, spot: "rightCheek", x: 6, y: -14, scale, flip: true },
];
/** @returns {Part[]} */
const twinkles = (...places) => places.map(([x, y, scale], i) => ({ art: "twinkle", spot: "center", x, y, scale, move: "twinkle", delay: i * 0.37 }));

/** @type {{ id: string, label: string, hint?: string, parts: Part[] }[]} */
export const FACE_FILTERS = [
  { id: "none", label: "없음", parts: [] },
  { id: "ggumdori", label: "꿈돌이", parts: [
    ...blush("blush-coral"), { art: "antenna-blue", spot: "center", y: -264, scale: 1.2, move: "sway" }, { art: "hood-ggumdori", spot: "center" }, ...twinkles([-168, -290, 0.9], [204, -96, 0.7]),
  ] },
  { id: "suni", label: "꿈순이", parts: [
    ...blush("blush-pink"), { art: "antenna-gold", spot: "center", x: 10, y: -264, scale: 1.2, flip: true, move: "sway" }, { art: "hood-ggumsuni", spot: "center" }, ...twinkles([176, -278, 0.8], [-204, -90, 0.7]),
  ] },
  { id: "mongmong", label: "몽몽", parts: [
    ...blush("blush-pink"), { art: "bunny-ear", spot: "center", x: -62, y: -236, angle: -11, move: "sway" }, { art: "bunny-ear", spot: "center", x: 62, y: -236, angle: 11, flip: true, move: "sway" },
    { art: "hood-mongmong", spot: "center" }, ...twinkles([-170, -290, 0.9], [200, -210, 0.7]),
  ] },
  { id: "band", label: "꿈돌이 머리띠", parts: [
    ...blush("blush-coral"), { art: "antenna-blue", spot: "center", y: -176, scale: 1.45, move: "sway" }, { art: "band-ggumdori", spot: "center" }, ...twinkles([-150, -110, 0.8], [152, -60, 0.65], [84, -262, 0.7]),
  ] },
  { id: "suni-band", label: "꿈순이 머리띠", parts: [
    ...blush("blush-pink"), { art: "antenna-gold", spot: "center", x: 14, y: -176, scale: 1.45, flip: true, move: "sway" }, { art: "band-ggumsuni", spot: "center" },
    { art: "heart", spot: "center", x: -158, y: -92, scale: 0.42, angle: -14, move: "float" }, { art: "heart", spot: "center", x: 156, y: -40, scale: 0.34, angle: 14, move: "float", delay: 0.5 },
  ] },
  { id: "doll", label: "머리 위 꿈돌이", parts: [
    ...blush("blush-coral"), { art: "doll-ggumdori", spot: "center", y: -172, scale: 1.05, move: "sway" },
    { art: "star-blue", spot: "center", x: -140, y: -176, scale: 0.7, angle: -14, move: "float" }, { art: "star-gold", spot: "center", x: 142, y: -196, scale: 0.6, angle: 12, move: "float", delay: 0.5 }, ...twinkles([112, -268, 0.7], [-118, -262, 0.6]),
  ] },
  { id: "couple", label: "꿈씨 짝꿍", parts: [
    ...blush("blush-pink"), { art: "doll-ggumdori", spot: "center", x: -62, y: -160, scale: 0.78, angle: -10 }, { art: "doll-ggumsuni", spot: "center", x: 62, y: -160, scale: 0.78, angle: 10 },
    { art: "heart", spot: "center", y: -292, scale: 0.62, move: "float" }, { art: "heart", spot: "center", x: 150, y: -66, scale: 0.34, angle: 14, move: "float", delay: 0.4 }, { art: "heart", spot: "center", x: -152, y: -80, scale: 0.3, angle: -14, move: "float", delay: 0.7 },
  ] },
  { id: "tower", label: "한빛탑 왕관", parts: [
    ...blush("blush-pink"), { art: "crown-tower", spot: "center", y: -146, scale: 0.95 }, ...twinkles([-128, -262, 0.9], [120, -282, 0.75], [-160, -60, 0.6], [162, -90, 0.7]),
  ] },
  { id: "bread", label: "소보로빵", hint: "입을 크게 벌려 보세요. 빵이 나와요.", parts: [
    ...blush("blush-coral"), { art: "bun-hat", spot: "center", y: -178, angle: -7 }, { art: "bun-small", spot: "center", x: -158, y: -76, scale: 0.72, angle: -14, move: "float" },
    { art: "bun-small", spot: "center", x: 160, y: -112, scale: 0.6, angle: 16, move: "float", delay: 0.5 }, ...twinkles([146, -224, 0.75], [-160, -214, 0.6]), { art: "bun-small", spot: "mouth", y: 8, scale: 0.95, isOpen: true },
  ] },
  { id: "spa", label: "유성온천", hint: "입을 크게 벌려 보세요. 달걀이 나와요.", parts: [
    ...blush("blush-coral", 1.15), { art: "steam", spot: "center", x: 20, y: -290, move: "rise" }, { art: "towel", spot: "center", y: -118 },
    { art: "bubble", spot: "center", x: -160, y: 34, scale: 1.1, move: "float" }, { art: "bubble", spot: "center", x: 162, y: -4, scale: 0.8, move: "float", delay: 0.4 }, { art: "bubble", spot: "center", x: 146, y: 78, scale: 0.55, move: "float", delay: 0.8 },
    { art: "egg", spot: "mouth", y: 14, scale: 0.95, isOpen: true },
  ] },
];

export const getFaceFilter = (id) => FACE_FILTERS.find((filter) => filter.id === id) || FACE_FILTERS[0];

/** @type {Map<string, { image: HTMLImageElement, ready: Promise<void>, isReady: boolean }>} */
const pictures = new Map();
function loadPicture(name) {
  const known = pictures.get(name);
  if (known) return known.ready;
  const image = new Image();
  image.src = `${HOME}/${name}.webp`;
  const picture = { image, isReady: false, ready: image.decode().then(() => { picture.isReady = true; }) };
  pictures.set(name, picture);
  // 받지 못한 그림은 잊어, 다음에 고를 때 다시 받습니다.
  picture.ready.catch(() => pictures.delete(name));
  return picture.ready;
}

/** 필터에 쓰는 그림을 모두 받는다. 하나라도 받지 못하면 실패한다. */
export const loadFaceFilter = (id) => Promise.all(getFaceFilter(id).parts.map(({ art }) => loadPicture(art)));
/** 필터의 그림이 모두 준비되었는지 알려 준다. */
export const isFaceFilterReady = (id) => getFaceFilter(id).parts.every(({ art }) => pictures.get(art)?.isReady);

/** 그 순간의 움직임입니다. time 이 없으면 사진에 남길 가만한 모습입니다. */
function getMotion(move, time, delay) {
  const rest = { dy: 0, turn: 0, grow: 1, alpha: 1 };
  if (!move || time === undefined) return rest;
  const wave = Math.sin((time / 1000 + delay * 2) * Math.PI);
  if (move === "sway") return { ...rest, turn: wave * 0.07 };
  if (move === "float") return { ...rest, dy: wave * 6, turn: wave * 0.05 };
  if (move === "rise") return { ...rest, dy: -wave * 7, alpha: 0.82 + wave * 0.18 };
  return { ...rest, grow: 0.8 + wave * 0.3, alpha: 0.75 + wave * 0.25 };
}

/**
 * 입력: 캔버스, 필터 이름, 얼굴 자리들, 얼굴 자리의 기준이 되는 너비와 높이, 지금 시각(ms). 사진에 남길 때는 시각을 넣지 않는다.
 * 출력: 없음. 그림을 아직 받지 못했으면 그리지 않는다.
 * 역할: 얼굴마다 필터를 그린다. 뒤에 있는 작은 얼굴부터 그려 앞사람의 필터가 가려지지 않게 한다.
 * 호출 예시: drawFaceFilter(context, "ggumdori", poses, canvas.width, canvas.height)
 * @param {CanvasRenderingContext2D} context
 * @param {string} id
 * @param {Pose[]} poses
 * @param {number} width
 * @param {number} height
 * @param {number} [time]
 */
export function drawFaceFilter(context, id, poses, width, height, time) {
  if (id === "none" || !isFaceFilterReady(id)) return;
  const { parts } = getFaceFilter(id);
  context.save();
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  [...poses].sort((a, b) => a.size - b.size).forEach((pose) => {
    const unit = (pose.size * width) / FACE_WIDTH;
    parts.forEach(({ art, spot, x = 0, y = 0, scale = 1, angle = 0, flip, isFlat, isOpen, move, delay = 0 }) => {
      if (isOpen && !pose.isOpen) return;
      const [left, top, w, h] = FACE_ART[art];
      const { dy, turn, grow, alpha } = getMotion(move, time, delay);
      const place = pose.spots[spot];
      context.save();
      context.globalAlpha = alpha;
      context.translate(place.x * width, place.y * height);
      context.rotate(pose.angle);
      context.scale(unit, unit);
      context.translate(x, y + dy);
      context.rotate((angle * Math.PI) / 180 + turn);
      context.scale((flip ? -1 : 1) * (isFlat ? pose.turn : 1) * scale * grow, scale * grow);
      context.drawImage(/** @type {{ image: HTMLImageElement }} */ (pictures.get(art)).image, left, top, w, h);
      context.restore();
    });
  });
  context.restore();
}

/** 고르기 단추에 필터를 쓴 얼굴을 그린다. 처음에는 작은 그림을 받은 뒤에 나타난다. */
export function drawFaceSample(context, id, size) {
  const name = `sample-${id}`;
  const draw = () => context.drawImage(/** @type {{ image: HTMLImageElement }} */ (pictures.get(name)).image, 0, 0, size, size);
  const ready = loadPicture(name);
  if (pictures.get(name)?.isReady) draw();
  else ready.then(draw, () => {});
}
