// 사진과 영상에서 얼굴의 자리를 찾습니다. 모두 기기 안에서 계산하며, 얼굴 사진과 찾은 자리는 밖으로 보내지 않습니다.
//
// 구글 MediaPipe 0.10.35 를 씁니다. 1.0 부터는 사용 통계를 구글로 보내므로, 판을 올리기 전에 그 부분을 꼭 확인해야 합니다.
// 모두 합쳐 7MB쯤이라 얼굴 필터를 처음 고를 때만 받고, 서비스워커가 담아 두어 다음부터는 다시 받지 않습니다.
const HOME = "/assets/face/0.10.35";
// 메모리가 적은 폰에서는 두 명까지만 찾습니다. 크롬 계열만 알려 줍니다.
const MAX_FACES = navigator.deviceMemory <= 4 ? 2 : 4;

/**
 * 입력: 없음.
 * 출력: { find, track, close } 를 담은 Promise. 받지 못했거나 쓸 수 없는 브라우저면 실패한다.
 *   find(그림)   사진 한 장에서 찾은 얼굴들의 점 목록 Promise
 *   track(영상)  지금 화면에서 찾은 얼굴들의 점 목록. 앞 화면에서 찾은 자리를 이어 가 빠르다.
 * 역할: 얼굴을 찾는 도구를 준비한다. 점의 자리는 그림 너비와 높이에 대한 비율(0~1)이다.
 * 호출 예시: const tracker = await openFaceTracker(); const faces = tracker.track(video);
 */
export async function openFaceTracker() {
  const { FaceLandmarker } = await import(`${HOME}/vision.mjs`);
  const landmarker = await FaceLandmarker.createFromOptions(
    { wasmLoaderPath: `${HOME}/runtime.mjs`, wasmBinaryPath: `${HOME}/runtime.wasm` },
    // 그래픽 장치로 계산하면 아이폰에서 결과가 어긋날 때가 있어 CPU 로 계산합니다.
    { baseOptions: { modelAssetPath: `${HOME}/face.task`, delegate: "CPU" }, runningMode: "VIDEO", numFaces: MAX_FACES },
  );
  let isStill = false;
  return {
    async find(picture) {
      if (!isStill) await landmarker.setOptions({ runningMode: "IMAGE" });
      isStill = true;
      return landmarker.detect(picture).faceLandmarks;
    },
    async watch() {
      if (isStill) await landmarker.setOptions({ runningMode: "VIDEO" });
      isStill = false;
    },
    track: (video) => (isStill ? [] : landmarker.detectForVideo(video, performance.now()).faceLandmarks),
    close: () => landmarker.close(),
  };
}
