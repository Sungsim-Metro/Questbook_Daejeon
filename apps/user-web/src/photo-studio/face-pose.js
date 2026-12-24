// @ts-check
// 얼굴에서 찾은 점으로 필터를 붙일 자리를 구합니다. 화면과 무관한 계산만 둡니다.

/**
 * @typedef {{ x: number, y: number }} Point
 * @typedef {{ size: number, angle: number, turn: number, isOpen: boolean, spots: Record<string, Point> }} Pose
 */

// MediaPipe 얼굴 그물의 점 번호입니다. 왼쪽과 오른쪽은 화면에서 보이는 쪽입니다.
const POINTS = { head: 10, chin: 152, nose: 4, lipTop: 13, lipBottom: 14, leftEar: 234, rightEar: 454, leftEye: 33, rightEye: 263, leftEyeInner: 133, rightEyeInner: 362, leftCheek: 205, rightCheek: 425 };
const OPPOSITE = { leftEar: "rightEar", rightEar: "leftEar", leftEye: "rightEye", rightEye: "leftEye", leftEyeInner: "rightEyeInner", rightEyeInner: "leftEyeInner", leftCheek: "rightCheek", rightCheek: "leftCheek" };
// 정면 얼굴은 이마에서 턱까지가 너비의 1.25배쯤입니다. 고개를 돌려 너비가 줄어도 필터가 작아지지 않게 합니다.
const HEIGHT_TO_WIDTH = 0.8;
// 입술 사이가 얼굴 너비의 이만큼 벌어지면 입을 벌린 것으로 봅니다.
const OPEN_MOUTH = 0.1;

const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * 입력: 얼굴 하나의 점 목록(0~1), 원본 { width, height }, 화면 가로/세로 비율, 좌우 반전 여부.
 * 출력: 화면에 맞춘 얼굴 자리. 자리는 화면 너비와 높이에 대한 비율, size 는 화면 너비에 대한 얼굴 너비다.
 * 역할: 원본에서 화면에 보이는 가운데만 잘라 낸 자리로 옮기고, 얼굴의 크기와 기울기를 구한다.
 * 호출 예시: getPose(landmarks, { width: 1920, height: 1440 }, 0.75, true)
 */
export function getPose(landmarks, { width, height }, aspect, isMirrored) {
  const shownWidth = Math.min(width, height * aspect);
  const shownHeight = shownWidth / aspect;
  /** @param {string} name */
  const at = (name) => {
    const point = landmarks[POINTS[isMirrored ? OPPOSITE[name] || name : name]];
    const x = (point.x * width - (width - shownWidth) / 2) / shownWidth;
    return { x: isMirrored ? 1 - x : x, y: (point.y * height - (height - shownHeight) / 2) / shownHeight };
  };
  // 가로와 세로를 같은 단위(화면 너비)로 재는 거리입니다.
  const measure = (a, b) => Math.hypot(b.x - a.x, (b.y - a.y) / aspect);
  const spots = {
    head: at("head"), nose: at("nose"), eyes: middle(at("leftEye"), at("rightEye")), mouth: middle(at("lipTop"), at("lipBottom")),
    leftEar: at("leftEar"), rightEar: at("rightEar"), leftCheek: at("leftCheek"), rightCheek: at("rightCheek"), leftEye: middle(at("leftEye"), at("leftEyeInner")),
    center: middle(at("head"), at("chin")),
  };
  const across = measure(spots.leftEar, spots.rightEar);
  const size = Math.max(across, measure(spots.head, at("chin")) * HEIGHT_TO_WIDTH);
  const [left, right] = [at("leftEye"), at("rightEye")];
  return {
    size,
    angle: Math.atan2((right.y - left.y) / aspect, right.x - left.x),
    // 정면이면 1, 옆을 볼수록 작아집니다. 안경처럼 얼굴에 붙는 것을 그만큼 좁힙니다.
    turn: Math.min(1, across / size),
    isOpen: measure(at("lipTop"), at("lipBottom")) > size * OPEN_MOUTH,
    spots,
  };
}

/**
 * 입력: 바로 앞 얼굴 자리(없으면 undefined), 새 얼굴 자리.
 * 출력: 둘을 섞은 얼굴 자리.
 * 역할: 가만히 있을 때의 떨림을 줄인다. 빨리 움직이면 새 자리를 그대로 따라가 늦지 않게 한다.
 * 호출 예시: poses = found.map((pose, i) => settle(poses[i], pose))
 * @param {Pose | undefined} before
 * @param {Pose} next
 * @returns {Pose}
 */
export function settle(before, next) {
  if (!before) return next;
  const moved = Math.hypot(next.spots.nose.x - before.spots.nose.x, next.spots.nose.y - before.spots.nose.y) / next.size;
  const share = Math.min(1, 0.35 + moved * 8);
  if (share === 1) return next;
  const mix = (a, b) => a + (b - a) * share;
  return {
    size: mix(before.size, next.size),
    // 고개가 완전히 뒤집히는 경계에서 거꾸로 돌지 않게 합니다.
    angle: Math.abs(next.angle - before.angle) > Math.PI ? next.angle : mix(before.angle, next.angle),
    turn: mix(before.turn, next.turn),
    isOpen: next.isOpen,
    spots: Object.fromEntries(Object.entries(next.spots).map(([name, spot]) => [name, { x: mix(before.spots[name].x, spot.x), y: mix(before.spots[name].y, spot.y) }])),
  };
}
