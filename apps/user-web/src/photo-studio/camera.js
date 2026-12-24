// 카메라 켜기와 사진 받아 오기입니다. 찍거나 고른 사진은 기기 밖으로 보내지 않습니다.

// 저장본의 긴 변보다 큰 사진은 폰 메모리만 차지하므로 여기까지 줄여 둡니다.
const LONGEST = 1920;

/** 한 사진에 함께 세울 수 있는 꿈돌이 수입니다. */
export const MAX_PHOTO_CAST = 5;

function toCanvas(source, sx, sy, sw, sh, isMirrored) {
  const scale = Math.min(1, LONGEST / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const context = canvas.getContext("2d");
  if (isMirrored) {
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * 입력: "environment"(뒤) 또는 "user"(앞), 받을 크기(없으면 사진으로 저장할 만큼 크게).
 * 출력: 카메라 스트림 Promise. 권한이 없으면 실패한다.
 * 역할: 사진으로 저장할 만큼 큰 화면을 요청한다. 저장하지 않는 미니 게임은 작은 크기를 넘긴다.
 * 호출 예시: const stream = await openCamera("environment")
 */
export function openCamera(facing, size = null) {
  if (!navigator.mediaDevices?.getUserMedia) return Promise.reject(new Error("camera-unsupported"));
  return navigator.mediaDevices.getUserMedia({
    // 메모리가 적은 폰에서는 미리보기가 끊기고 뜨거워지지 않게 작게 받습니다. 크롬 계열만 알려 줍니다.
    video: size
      ? { facingMode: facing, width: { ideal: size.width }, height: { ideal: size.height } }
      : navigator.deviceMemory <= 4
      ? { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } }
      : { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } },
    audio: false,
  });
}

export const closeCamera = (stream) => stream?.getTracks().forEach((track) => track.stop());

/**
 * 입력: 재생 중인 video, 화면 비율, 좌우 반전 여부.
 * 출력: 화면에 보이던 만큼 잘라 낸 캔버스. 아직 영상이 없으면 null.
 * 역할: 셔터를 누른 순간을 사진으로 만든다.
 * 호출 예시: const shot = grabFrame(video, 0.75, false)
 */
export function grabFrame(video, aspect, isMirrored) {
  const { videoWidth: width, videoHeight: height } = video;
  if (!width || !height) return null;
  const sw = Math.min(width, height * aspect);
  const sh = sw / aspect;
  return toCanvas(video, (width - sw) / 2, (height - sh) / 2, sw, sh, isMirrored);
}

/**
 * 입력: 사용자가 고른 이미지 파일.
 * 출력: 사진 캔버스 Promise. 그림으로 읽을 수 없으면 실패한다.
 * 역할: 앨범 사진도 찍은 사진과 똑같이 편집할 수 있게 바꾼다. 자르기는 편집기에서 한다.
 * 호출 예시: const shot = await readPhoto(file)
 */
export async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return toCanvas(image, 0, 0, image.naturalWidth, image.naturalHeight, false);
  } finally {
    URL.revokeObjectURL(url);
  }
}
