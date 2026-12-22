// 지도 위의 내 캐릭터가 실제로 걷는 위치를 따라가게 합니다.
//
// 좌표는 이 기기의 지도 표시에만 쓰고 서버로 보내거나 저장하지 않습니다. (명세 §12)
// 홈 지도가 보일 때만 위치를 받고, 화면을 떠나면 멈춥니다.

// 이보다 정확하지 않은 좌표는 엉뚱한 곳으로 뛰지 않도록 버립니다. (미터)
const MAX_ACCURACY = 80;
// 이보다 멀리 바뀌면 걷지 않고 바로 옮깁니다. 지하철을 탔거나 위치를 새로 잡은 경우입니다. (미터)
const JUMP_DISTANCE = 300;

/**
 * 입력: 위도·경도 두 쌍.
 * 출력: 두 좌표 사이의 거리(미터).
 * 역할: 걸을지 말지를 정할 짧은 거리를 평면으로 어림한다.
 * 호출 예시: const meters = getStepDistance({ lat: 36.35, lng: 127.38 }, { lat: 36.351, lng: 127.38 })
 */
export function getStepDistance(from, to) {
  const north = (to.lat - from.lat) * 111320;
  const east = (to.lng - from.lng) * 111320 * Math.cos((from.lat * Math.PI) / 180);
  return Math.hypot(north, east);
}

/**
 * 입력: 지금 캐릭터 위치, 새로 받은 좌표({ lat, lng, accuracy }).
 * 출력: { kind: "stay" | "walk" | "jump", seconds }.
 * 역할: GPS 떨림은 무시하고, 실제로 움직인 만큼만 걷게 한다.
 * 호출 예시: const step = planStep(current, { lat, lng, accuracy: 12 })
 */
export function planStep(from, to) {
  const accuracy = Number.isFinite(to.accuracy) ? to.accuracy : 999;
  if (accuracy > MAX_ACCURACY) return { kind: "stay", seconds: 0 };
  const distance = getStepDistance(from, to);
  // 가만히 서 있어도 좌표는 정확도의 절반쯤 흔들립니다.
  if (distance < Math.max(5, accuracy / 2)) return { kind: "stay", seconds: 0 };
  if (distance > JUMP_DISTANCE) return { kind: "jump", seconds: 0 };
  return { kind: "walk", seconds: Math.min(4, Math.max(1, distance / 14)) };
}

/**
 * 입력: getPosition(지금 캐릭터 위치), onMove(좌표·걷는 중 여부·방향), isStill(모션 줄이기 여부).
 * 출력: setActive(켜기·끄기)를 가진 조작 객체.
 * 역할: 위치 변화를 받아 캐릭터를 한 걸음씩 옮긴다.
 * 호출 예시: const walker = createLocationWalker({ getPosition, onMove, isStill }); walker.setActive(true);
 */
export function createLocationWalker({ getPosition, onMove, isStill }) {
  let watchId = null;
  let request = 0;

  function stop() {
    if (request) window.cancelAnimationFrame(request);
    request = 0;
  }

  function walk(from, to, seconds) {
    stop();
    const startedAt = performance.now();
    // 동쪽이면 1, 서쪽이면 -1 입니다.
    const facing = to.lng < from.lng ? -1 : 1;
    const step = (now) => {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / (seconds * 1000)));
      request = progress < 1 ? window.requestAnimationFrame(step) : 0;
      onMove({
        lat: from.lat + (to.lat - from.lat) * progress,
        lng: from.lng + (to.lng - from.lng) * progress,
        isWalking: progress < 1,
        facing,
      });
    };
    request = window.requestAnimationFrame(step);
  }

  function receive({ coords }) {
    const from = getPosition();
    const to = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
    const { kind, seconds } = planStep(from, to);
    if (kind === "stay") return;
    if (kind === "walk" && !isStill()) {
      walk(from, to, seconds);
    } else {
      stop();
      onMove({ lat: to.lat, lng: to.lng, isWalking: false, facing: 1 });
    }
  }

  return {
    setActive(isActive) {
      if (!navigator.geolocation?.watchPosition || isActive === (watchId !== null)) return;
      if (isActive) {
        // 잠깐 못 받는 동안에는 마지막 자리에 서 있으면 되므로 오류는 알리지 않습니다.
        watchId = navigator.geolocation.watchPosition(receive, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
      } else {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
        stop();
      }
    },
  };
}
