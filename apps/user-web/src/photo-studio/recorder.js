// @ts-check
// 동영상 녹화입니다. 화면에 보이는 캔버스를 그대로 담으며, 찍은 영상은 기기 밖으로 보내지 않습니다.

/** 한 번에 찍을 수 있는 길이(초)입니다. */
export const MAX_CLIP_SECONDS = 30;
const CLIP_WIDTH = 720;
const FRAME_RATE = 30;
// 폭 720px에는 이만큼이면 또렷합니다. 30초가 10MB 안쪽이라 메신저로 보내기 쉽습니다.
const BITS_PER_SECOND = 2500000;

// 앨범과 메신저에서 잘 열리는 mp4 를 먼저 씁니다. mp4 로 녹화하지 못하는 브라우저는 webm 으로 저장합니다.
const TYPES = [
  "video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4;codecs=avc1.42E01F", "video/mp4",
  "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm",
];

/** 이 브라우저가 녹화할 수 있는 형식을 돌려준다. 녹화할 수 없으면 빈 글이다. */
export function getClipType() {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return "";
  return TYPES.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

/** 동영상 크기입니다. 영상 압축은 짝수 크기만 받습니다. */
export const getClipSize = (aspect) => ({ width: CLIP_WIDTH, height: Math.round(CLIP_WIDTH / aspect / 2) * 2 });

/** 초를 "0:07" 처럼 바꾼다. */
export const formatSeconds = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/**
 * 입력: 없음.
 * 출력: 마이크 스트림 Promise. 권한이 없으면 null.
 * 역할: 동영상에 넣을 소리를 연다. 카메라와 따로 물어, 거절해도 소리 없이 찍을 수 있게 한다.
 * 호출 예시: const mic = await openMicrophone()
 */
export async function openMicrophone() {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return null;
  }
}

/**
 * 입력: 매 순간 새로 그려지는 캔버스, 마이크 스트림(없으면 null).
 * 출력: { stop } . stop() 은 완성된 동영상 Blob 을 담은 Promise 를 돌려준다.
 * 역할: 캔버스와 소리를 동영상 하나로 녹화한다.
 * 호출 예시: const clip = startClip(canvas, mic); const blob = await clip.stop();
 */
export function startClip(canvas, mic) {
  const type = getClipType();
  const stream = canvas.captureStream(FRAME_RATE);
  mic?.getAudioTracks().forEach((track) => stream.addTrack(track.clone()));
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITS_PER_SECOND });
  const parts = [];
  recorder.addEventListener("dataavailable", ({ data }) => { if (data.size > 0) parts.push(data); });
  const finished = new Promise((resolve, reject) => {
    recorder.addEventListener("stop", () => {
      stream.getTracks().forEach((track) => track.stop());
      // 공유창은 코덱 이름이 붙은 형식을 받지 않습니다.
      if (parts.length > 0) resolve(new Blob(parts, { type: type.split(";")[0] }));
      else reject(new Error("clip-empty"));
    }, { once: true });
  });
  // 기다리는 곳이 없을 때 생긴 실패가 오류로 남지 않게 합니다. stop() 을 부른 쪽은 그대로 실패를 받습니다.
  finished.catch(() => {});
  recorder.start(1000);
  return {
    stop() {
      if (recorder.state !== "inactive") recorder.stop();
      return finished;
    },
  };
}
