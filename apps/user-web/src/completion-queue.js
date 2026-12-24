// @ts-check
// 장소에서 완료 인증을 눌렀지만 통신이 끊긴 때의 기록을 모아 두었다가, 연결되면 보내는 파일입니다. (명세 §13.2)
// 보상은 서버가 확인한 뒤에만 열고, 여기서는 그 자리에서 잰 위치와 시각만 남깁니다.

export const PENDING_COMPLETIONS_KEY = "questbook:user-web:pending-completions";

// 이보다 오래된 것은 보내지 않고 지웁니다.
const KEEP_MS = 24 * 60 * 60 * 1000;

/**
 * 입력: 저장소, 지금 시각(밀리초).
 * 출력: 보낼 기록 [{ instanceId, body, title, savedAt }].
 * 역할: 하루가 지난 것과 읽을 수 없는 것을 뺀다.
 * 호출 예시: readPendingCompletions(localStorage, Date.now())
 */
export function readPendingCompletions(storage, now) {
  try {
    const items = JSON.parse(storage.getItem(PENDING_COMPLETIONS_KEY)) || [];
    return items.filter((item) => item?.instanceId && item.body && now - item.savedAt < KEEP_MS);
  } catch {
    return [];
  }
}

/**
 * 입력: 저장소, 남길 기록 목록.
 * 출력: 저장했는지 여부.
 * 역할: 비었으면 이름까지 지운다.
 * 호출 예시: writePendingCompletions(localStorage, items)
 */
function writePendingCompletions(storage, items) {
  try {
    if (items.length === 0) {
      storage.removeItem(PENDING_COMPLETIONS_KEY);
    } else {
      storage.setItem(PENDING_COMPLETIONS_KEY, JSON.stringify(items));
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 입력: 저장소, { instanceId, body, title, isStamp }, 지금 시각.
 * 출력: 저장했는지 여부. 저장 공간이 막혔으면 false라 "보관했어요"라고 말하지 않게 한다.
 * 역할: 같은 퀘스트를 여러 번 눌러도 마지막 것 하나만 남긴다. 도장은 누른 곳이 저마다 다르므로 모두 남긴다.
 * 호출 예시: keepCompletion(localStorage, { instanceId, body, title }, Date.now())
 */
export function keepCompletion(storage, item, now) {
  const others = readPendingCompletions(storage, now).filter(({ instanceId }) => item.isStamp || instanceId !== item.instanceId);
  return writePendingCompletions(storage, [...others, { ...item, savedAt: now }]);
}

/**
 * 입력: 저장소, 지금 시각, 서버에 보내는 함수(기록) => 응답 Promise, 보낸 뒤 할 일(기록, 응답).
 * 출력: 끝나면 남은 기록 수.
 * 역할: 하나씩 차례로 보낸다. 다시 끊기면 남은 것을 그대로 두고, 서버가 답한 것은 결과와 상관없이 뺀다.
 * 호출 예시: await sendPendingCompletions({ storage: localStorage, now: Date.now(), send, onAnswer })
 */
export async function sendPendingCompletions({ storage, now, send, onAnswer }) {
  for (const item of readPendingCompletions(storage, now)) {
    let answer;
    try {
      answer = await send(item);
    } catch (error) {
      if (!error?.status || error.status >= 500 || error.status === 401) {
        break;
      }
      answer = { ok: false, reason: "rejected" };
    }
    writePendingCompletions(storage, readPendingCompletions(storage, now).filter(
      ({ instanceId, savedAt }) => instanceId !== item.instanceId || savedAt !== item.savedAt,
    ));
    onAnswer(item, answer);
  }
  return readPendingCompletions(storage, now).length;
}
