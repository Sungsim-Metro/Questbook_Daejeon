// 카메라로 하는 게임이 함께 쓰는 화면입니다. 카메라 창을 그리고 얼굴의 자리를 알려 줍니다.
// 얼굴은 기기 안에서만 찾습니다. 영상과 얼굴 자리를 저장하거나 보내지 않고, 게임을 닫으면 카메라도 끕니다.
import { closeCamera, openCamera } from "../photo-studio/camera.js";
import { drawFaceFilter, loadFaceFilter } from "../photo-studio/face-filters.js";
import { getPose, settle } from "../photo-studio/face-pose.js";
import { openFaceTracker } from "../photo-studio/face-tracker.js";
import { rect } from "./art.js";

const LINE = "#5d4c80";
// 얼굴을 찾는 동안에는 화면이 멈추므로, 걸린 시간의 이만큼은 쉬며 그림을 그립니다.
const REST_RATE = 1.6;
// 이만큼 얼굴이 보이지 않으면 게임 시간을 멈춥니다.
const LOST_MS = 700;
// 얼굴을 찾는 데는 작은 그림이면 넉넉합니다.
const LOOK_WIDTH = 480;
// 얼굴이 창 너비의 이보다 크면 움직일 자리가 없고, 이보다 작으면 입 모양을 알아보기 어렵습니다.
const FACE_SIZES = [0.13, 0.56];

/** 머리말 아래에 놓는 카메라 창의 자리이다. 폰을 세워 들었을 때 카메라가 보는 만큼(3:4)을 다 보여 준다. */
export function layoutWindow({ width, height, top }, foot = 150) {
  const w = Math.min(width - 16, 460);
  const h = Math.max(120, Math.min(Math.round(w * 4 / 3), height - top - 16 - foot));
  return { x: Math.round((width - w) / 2), y: top + 8, w, h };
}

/** 카메라 창의 도트 테두리이다. */
export function drawWindowFrame(context, { x, y, w, h }) {
  [[LINE, 6], ["#ffffff", 4], [LINE, 1]].forEach(([color, d]) => {
    const thick = d === 4 ? 3 : 2;
    rect(context, color, x - d, y - d, w + d * 2, thick);
    rect(context, color, x - d, y + h + d - thick, w + d * 2, thick);
    rect(context, color, x - d, y - d, thick, h + d * 2);
    rect(context, color, x + w + d - thick, y - d, thick, h + d * 2);
  });
}

/** 입이 닿는 자리이다. 벌리면 금빛으로 빛나고, 너무 오래 벌려 다물어야 할 때는 회색이다. */
export function drawMouthRing(context, x, y, r, state) {
  context.save();
  context.lineCap = "round";
  if (state === "ready") {
    const glow = context.createRadialGradient(x, y, r * 0.6, x, y, r * 1.35);
    glow.addColorStop(0, "rgba(255, 224, 138, 0)");
    glow.addColorStop(0.55, "rgba(255, 224, 138, 0.6)");
    glow.addColorStop(1, "rgba(255, 224, 138, 0)");
    context.fillStyle = glow;
    context.fillRect(x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8);
  }
  context.beginPath();
  context.arc(x, y, r, 0, Math.PI * 2);
  if (state !== "ready") context.setLineDash([1, 9]);
  [["rgba(93, 76, 128, 0.35)", 6], [{ ready: "#ffd35c", tired: "#a9a2bc", closed: "#ffffff" }[state], 3.5]].forEach(([color, wide]) => {
    context.strokeStyle = color;
    context.lineWidth = wide;
    context.stroke();
  });
  context.restore();
}

/**
 * 입력: 얼굴에 씌울 필터 이름(face-filters.js).
 * 출력: 카메라와 얼굴 자리를 다루는 객체.
 *   start()        카메라를 켜고 얼굴 찾는 도구를 받는다. 카메라를 못 쓰면 name 이 "camera" 인 오류로 실패한다.
 *   look(지금)     때가 되면 얼굴을 다시 찾아 poses 를 바꾼다. 새로 찾았으면 true.
 *   setWindow(창)  화면에 보이는 창의 자리. 얼굴 자리는 이 창에 대한 비율이다.
 *   draw(그림판, 시각)  거울처럼 좌우를 뒤집은 영상과 얼굴 필터를 창에 그린다.
 *   stop() · close()  카메라만 끄기 · 도구까지 비우기
 * 호출 예시: const cam = createFaceCam("band"); await cam.start(); cam.look(performance.now());
 */
export function createFaceCam(filter) {
  const video = document.createElement("video");
  Object.assign(video, { muted: true, playsInline: true });
  const shot = document.createElement("canvas");
  const shotContext = shot.getContext("2d", { willReadFrequently: true });
  let stream = null;
  let loading = null;
  let tracker = null;
  let isClosed = false;
  let turn = 0;
  let nextAt = 0;
  let seenAt = 0;
  let win = { x: 0, y: 0, w: 3, h: 4 };

  /** 영상에서 창에 보이는 가운데 부분이다. */
  function getCrop() {
    const { videoWidth, videoHeight } = video;
    const sw = Math.min(videoWidth, videoHeight * (win.w / win.h));
    const sh = sw / (win.w / win.h);
    return [(videoWidth - sw) / 2, (videoHeight - sh) / 2, sw, sh];
  }

  function loadTracker() {
    loading ||= openFaceTracker().then((opened) => {
      if (isClosed) opened.close();
      else tracker = opened;
    }, (error) => {
      loading = null;
      throw error;
    });
    return loading;
  }

  const cam = {
    poses: [],
    get isOn() { return Boolean(stream) && stream.getVideoTracks().every((track) => track.readyState === "live"); },
    async start() {
      if (cam.isOn && tracker) return;
      cam.stop();
      const mine = turn;
      try {
        const opened = await openCamera("user", { width: 960, height: 720 });
        // 기다리는 사이 게임을 닫았으면 바로 끕니다.
        if (mine !== turn || isClosed) { closeCamera(opened); return; }
        stream = opened;
        video.srcObject = stream;
        await video.play();
      } catch (error) {
        if (mine !== turn || isClosed) return;
        cam.stop();
        throw Object.assign(new Error("camera"), { name: "camera", cause: error });
      }
      // 필터 그림을 받지 못해도 게임은 할 수 있습니다.
      await Promise.all([loadTracker(), loadFaceFilter(filter).catch(() => {})]);
    },
    look(now) {
      if (!cam.isOn || !tracker || !video.videoWidth || now < nextAt) return false;
      const width = LOOK_WIDTH;
      const height = Math.round((LOOK_WIDTH * win.h) / win.w);
      if (shot.width !== width || shot.height !== height) Object.assign(shot, { width, height });
      const from = performance.now();
      shotContext.drawImage(video, ...getCrop(), 0, 0, width, height);
      const found = tracker.track(shot).map((points) => getPose(points, { width, height }, width / height, true));
      cam.poses = found.map((pose, i) => settle(cam.poses[i], pose));
      const done = performance.now();
      nextAt = done + (done - from) * REST_RATE;
      if (found.length) seenAt = done;
      return true;
    },
    setWindow(next) { win = next; },
    isLost: (now) => now - seenAt > LOST_MS,
    /** 얼굴을 다시 찾기 시작할 때 부른다. 멈췄던 동안의 자리는 잊는다. */
    forget() { cam.poses = []; seenAt = 0; },
    /** 게임을 시작하기 어려운 까닭이다. 괜찮으면 빈 글이다. */
    getProblem(now) {
      if (cam.isLost(now) || !cam.poses.length) return "얼굴이 보이게 화면을 맞춰 주세요";
      const size = Math.max(...cam.poses.map((pose) => pose.size));
      if (size > FACE_SIZES[1]) return "조금만 뒤로 가 주세요";
      return size < FACE_SIZES[0] ? "조금 더 가까이 와 주세요" : "";
    },
    draw(context, time) {
      const { x, y, w, h } = win;
      if (!cam.isOn || !video.videoWidth) return false;
      context.save();
      context.beginPath();
      context.rect(x, y, w, h);
      context.clip();
      context.save();
      context.translate(x + w, y);
      context.scale(-1, 1);
      context.imageSmoothingEnabled = true;
      context.drawImage(video, ...getCrop(), 0, 0, w, h);
      context.restore();
      context.translate(x, y);
      drawFaceFilter(context, filter, cam.poses, w, h, time);
      context.restore();
      return true;
    },
    stop() {
      turn += 1;
      closeCamera(stream);
      stream = null;
      video.srcObject = null;
      cam.poses = [];
    },
    close() {
      isClosed = true;
      cam.stop();
      tracker?.close();
      tracker = null;
    },
  };
  return cam;
}
