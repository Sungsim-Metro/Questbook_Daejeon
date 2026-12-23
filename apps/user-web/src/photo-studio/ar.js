// 폰을 돌려도 꿈돌이가 그 자리에 서 있게 하는 계산입니다.
//
// 아이폰 사파리는 WebXR 을 지원하지 않으므로, 어느 폰에나 있는 방향 센서로 카메라가 보는 방향을 구하고
// 바닥(카메라 아래 EYE_HEIGHT 미터)의 한 점에 캐릭터를 세웁니다. 걸어서 다가가는 거리는 알 수 없습니다.
// 세계 좌표는 카메라가 원점이고 z 가 위쪽인 미터 단위입니다.

// 서서 폰을 들었을 때 카메라의 높이(m)입니다.
export const EYE_HEIGHT = 1.4;
// 폰 기본 카메라를 세로로 들었을 때 긴 쪽 화각의 절반에 대한 탄젠트입니다. (약 67도)
const HALF_LONG = 0.66;
// 사진의 긴 쪽이 모두 보이는 화면 비율(가로/세로)입니다. 이보다 넓은 화면은 위아래가 잘립니다.
const SENSOR_ASPECT = 3 / 4;
const NEAREST = 0.8;
const FARTHEST = 9;

// 캐릭터 그림(128칸)에서 발바닥이 닿는 높이의 비율입니다.
export const FEET_RATIO = 114 / 128;

/**
 * 입력: 방향 센서의 alpha·beta·gamma(도), 화면 회전 각도(도).
 * 출력: { right, up, forward } 화면의 오른쪽·위쪽·카메라 방향을 나타내는 세계 좌표 벡터.
 * 역할: 센서 값을 화면 기준의 방향으로 바꾼다. (W3C DeviceOrientation 의 Z-X'-Y'' 회전)
 * 호출 예시: getCameraAxes(0, 90, 0) // 폰을 똑바로 세워 북쪽을 볼 때
 */
export function getCameraAxes(alpha, beta, gamma, screenAngle = 0) {
  const [a, b, g, s] = [alpha, beta, gamma, screenAngle].map((degree) => (degree * Math.PI) / 180);
  const [cA, sA, cB, sB, cG, sG] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
  const deviceX = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG];
  const deviceY = [-cB * sA, cA * cB, sB];
  const deviceZ = [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG];
  const mix = (x, y) => deviceX.map((value, i) => value * x + deviceY[i] * y);
  return {
    right: mix(Math.cos(s), -Math.sin(s)),
    up: mix(Math.sin(s), Math.cos(s)),
    forward: deviceZ.map((value) => -value),
  };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// 화면 세로 절반에 해당하는 탄젠트입니다.
const getHalfHeight = (aspect) => (aspect > SENSOR_ASPECT ? (HALF_LONG * SENSOR_ASPECT) / aspect : HALF_LONG);

/**
 * 입력: 세계 좌표의 점, 카메라 방향, 화면 비율(가로/세로).
 * 출력: 화면 위의 { x, y }(0~1)와 카메라 앞쪽 거리 depth. 카메라 뒤에 있으면 depth 가 0 이하다.
 * 역할: 세계의 점이 화면 어디에 보이는지 구한다.
 * 호출 예시: project([0, 3, -1.4], axes, 0.75)
 */
export function project(point, axes, aspect) {
  const depth = dot(point, axes.forward);
  const half = getHalfHeight(aspect);
  const reach = Math.max(Math.abs(depth), 0.05) * half;
  return { x: 0.5 + dot(point, axes.right) / reach / aspect / 2, y: 0.5 - dot(point, axes.up) / reach / 2, depth };
}

/**
 * 입력: 화면 위의 점(0~1), 카메라 방향, 화면 비율.
 * 출력: 그 점이 가리키는 바닥의 세계 좌표.
 * 역할: 누른 곳에 캐릭터를 세운다. 하늘이나 먼 곳을 누르면 그 방향의 가장 먼 바닥에 세운다.
 * 호출 예시: findFloor(0.5, 0.8, axes, 0.75)
 */
export function findFloor(x, y, axes, aspect) {
  const half = getHalfHeight(aspect);
  const ray = axes.forward.map((value, i) =>
    value + axes.right[i] * (x - 0.5) * 2 * half * aspect + axes.up[i] * (0.5 - y) * 2 * half);
  const flat = Math.hypot(ray[0], ray[1]) || 0.001;
  const distance = ray[2] < 0 ? (EYE_HEIGHT / -ray[2]) * flat : FARTHEST;
  const clamped = Math.min(FARTHEST, Math.max(NEAREST, distance));
  return [(ray[0] / flat) * clamped, (ray[1] / flat) * clamped, -EYE_HEIGHT];
}

/**
 * 입력: 바닥의 점, 캐릭터 키(m), 카메라 방향, 화면 비율.
 * 출력: 사진 편집기가 쓰는 { x, y, size, rotation, shadow } 와 거리 depth. 카메라 뒤에 있으면 null.
 * 역할: 세계에 서 있는 캐릭터를 화면의 위치·크기·기울기로 옮긴다. 찍은 뒤에도 그대로 편집할 수 있다.
 * 호출 예시: standAt([0, 3, -1.4], 0.9, axes, 0.75)
 */
export function standAt(point, height, axes, aspect) {
  const feet = project(point, axes, aspect);
  if (feet.depth < 0.2) return null;
  const head = project([point[0], point[1], point[2] + height], axes, aspect);
  // 가로를 1로 둔 길이로 바꿔 기울기와 크기를 구합니다.
  const dx = head.x - feet.x;
  const dy = (head.y - feet.y) / aspect;
  const size = Math.hypot(dx, dy) / FEET_RATIO;
  const rotation = Math.atan2(dx, -dy);
  const toCenter = size * (FEET_RATIO - 0.5);
  return {
    x: feet.x + Math.sin(rotation) * toCenter,
    y: feet.y - Math.cos(rotation) * toCenter * aspect,
    size,
    rotation,
    // 위에서 내려다볼수록 바닥 그림자가 동그래집니다.
    shadow: Math.min(0.6, EYE_HEIGHT / Math.hypot(...point)),
    depth: feet.depth,
  };
}

/** 화면 밖의 점이 왼쪽(-1)과 오른쪽(1) 중 어디로 돌면 보이는지, 이미 보이면 0을 돌려줍니다. */
export function getTurn(point, axes, aspect) {
  const { x, depth } = project(point, axes, aspect);
  if (depth > 0 && x > 0 && x < 1) return 0;
  return dot(point, axes.right) < 0 ? -1 : 1;
}

/**
 * 입력: 방향이 바뀔 때마다 카메라 방향을 받을 함수.
 * 출력: 센서를 쓸 수 있으면 멈추는 함수, 없거나 거절되면 null 인 Promise.
 * 역할: 방향 센서를 켠다. 아이폰은 버튼을 누른 순간에만 권한을 물을 수 있어 누름 처리 안에서 불러야 한다.
 * 호출 예시: const stop = await watchOrientation((axes) => { latest = axes; })
 */
export async function watchOrientation(onChange) {
  const Sensor = window.DeviceOrientationEvent;
  if (!Sensor) return null;
  if (Sensor.requestPermission) {
    const answer = await Sensor.requestPermission().catch(() => "denied");
    if (answer !== "granted") return null;
  }
  return new Promise((resolve) => {
    const stop = () => window.removeEventListener("deviceorientation", listen);
    // 센서가 없는 기기도 이벤트 이름은 갖고 있으므로, 실제 값이 오는지 잠시 기다려 봅니다.
    const timeout = window.setTimeout(() => { stop(); resolve(null); }, 1500);
    function listen({ alpha, beta, gamma }) {
      if (beta === null || gamma === null) return;
      window.clearTimeout(timeout);
      onChange(getCameraAxes(alpha || 0, beta, gamma, window.screen.orientation?.angle ?? window.orientation ?? 0));
      resolve(stop);
    }
    window.addEventListener("deviceorientation", listen);
  });
}
