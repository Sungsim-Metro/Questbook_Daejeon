// @ts-check
// 사진 위의 손가락 움직임을 옮기기·크기·기울기로 바꿉니다. 마우스와 펜도 같은 길을 씁니다.

/**
 * 입력: 무대 요소와 콜백들.
 *   onStart(point)            첫 손가락이 닿음. 끌 대상을 정한다.
 *   onDrag(point, start)      한 손가락으로 끄는 중. 점은 무대 크기에 대한 비율(0~1)이다.
 *   onPinch({ scale, turn })  두 손가락. 시작할 때에 대한 배율과 돌린 각도(라디안)
 *   onPinchStart()            두 번째 손가락이 닿음
 *   onEnd(isTap, point)       모두 뗌. 거의 움직이지 않았으면 isTap 이 true
 * 출력: 없음.
 * 역할: 손가락 수가 바뀌어도 그림이 튀지 않게 한 동작씩 나눠 알려준다. 세 번째 손가락은 무시한다.
 * 호출 예시: watchGestures(stage, { onStart, onDrag, onPinchStart, onPinch, onEnd })
 */
export function watchGestures(stage, { onStart, onDrag, onPinchStart, onPinch, onEnd }) {
  const pointers = new Map();
  let start = null;
  let pinch = null;
  let hasMoved = false;

  const toPoint = (event) => {
    const box = stage.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height, width: box.width };
  };
  const measure = () => {
    const [a, b] = [...pointers.values()];
    return { length: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY), angle: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) };
  };

  stage.addEventListener("pointerdown", (event) => {
    if (pointers.size >= 2 || event.button > 0) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
    if (pointers.size === 1) {
      start = toPoint(event);
      hasMoved = false;
      onStart(start);
    } else {
      pinch = measure();
      hasMoved = true;
      onPinchStart();
    }
  });

  stage.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, event);
    if (pinch) {
      const now = measure();
      if (pinch.length > 0) onPinch({ scale: now.length / pinch.length, turn: now.angle - pinch.angle });
      return;
    }
    // 두 손가락 중 하나만 뗀 뒤 남은 손가락은 무시해 그림이 튀지 않게 합니다.
    if (!start) return;
    const point = toPoint(event);
    if (!hasMoved && Math.hypot(point.x - start.x, point.y - start.y) * start.width < 5) return;
    hasMoved = true;
    onDrag(point, start);
  });

  const release = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pinch) {
      pinch = null;
      start = null;
    }
    if (pointers.size === 0) onEnd(!hasMoved && event.type === "pointerup", toPoint(event));
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
}
