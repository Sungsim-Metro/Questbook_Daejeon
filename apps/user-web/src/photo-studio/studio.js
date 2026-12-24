// 꿈돌이와 사진 찍기 화면입니다. 촬영 → 편집 → 저장이 한 화면에서 이어집니다. (명세 §10 S11)
//
//   camera.js 카메라와 앨범 · ar.js 방향 센서 · gestures.js 손가락
//   document.js 편집 상태와 되돌리기 · render.js 그리기 · filters.js / frames.js / items.js 재료
//   face-tracker.js 얼굴 찾기 · face-pose.js 얼굴 자리 계산 · face-filters.js 얼굴 필터 그림
//   recorder.js 동영상 녹화 · panels.js 편집 도구의 단추와 슬라이더
import { PHOTO_EMOTIONS } from "../ggumdori-sprite.js";
import { EYE_HEIGHT, findFloor, getTurn, standAt, watchOrientation } from "./ar.js";
import { createIcon } from "./camera-icons.js";
import { closeCamera, grabFrame, MAX_PHOTO_CAST, openCamera, readPhoto } from "./camera.js";
import {
  BOOTH_LAYOUTS, clamp, createDocument, createHistory, createId, getAspect, getBoothLayout, getCellAspect, getCellRects, MAX_ITEMS, patchItem, placeInCell, RATIOS,
  SIZE_LIMITS, snap,
} from "./document.js";
import { drawFaceFilter, getFaceFilter, loadFaceFilter } from "./face-filters.js";
import { getPose, settle } from "./face-pose.js";
import { openFaceTracker } from "./face-tracker.js";
import { watchGestures } from "./gestures.js";
import { canChangeEmotion, drawCharacter, drawItem, getBox, loadCharacter, loadFonts, toDateValue } from "./items.js";
import { BOOTH_REFS, clearBoothSheets } from "./booth.js";
import { createFrameLayer, getFrame, paintLayer } from "./frames.js";
import { button, createFacePicker, createFramePicker, createPanel, createToolTabs, element, emotionRow, iconButton, TOOLS } from "./panels.js";
import { formatSeconds, getClipSize, getClipType, MAX_CLIP_SECONDS, openMicrophone, startClip } from "./recorder.js";
import { FILTERS } from "./filters.js";
import { createRenderer, exportPhoto } from "./render.js";

const TIMERS = [0, 3, 5, 10];
// 모드 다이얼에 놓인 순서입니다. 고른 방식이 다이얼 맨 위로 돌아옵니다.
const SHOOT_MODES = [{ id: "single", label: "사진", icon: "photo" }, { id: "booth", label: "포토부스", icon: "booth" }, { id: "video", label: "동영상", icon: "video" }];
const DIAL_STEP = 360 / SHOOT_MODES.length;
// 짧은 동영상은 폰 화면을 꽉 채우는 세로가 기본입니다.
const VIDEO_RATIO = "9:16";
// 포토부스는 컷마다 포즈를 바꿀 시간이 필요해 타이머를 꺼 두어도 이만큼 셉니다.
const CUT_SECONDS = 3;
const CUT_EMOTIONS = ["happy", "wink", "surprised", "love", "cheer", "cool"];
// AR 에 세우는 꿈돌이의 키(m)와 처음 세우는 거리(m)입니다.
const AR_HEIGHT = 0.9;
const AR_DISTANCE = 2.4;
// 사진에 올린 것 하나를 다루는 도구들입니다.
const ITEM_TOOLS = ["move", "emotion", "sticker", "text", "date"];
// 얼굴을 찾는 데 걸린 시간의 이만큼을 쉬고 다시 찾습니다. 느린 폰에서도 화면과 단추가 끊기지 않습니다.
const FACE_REST = 1.6;
// 얼굴이 이만큼(ms) 보이지 않으면 알려 줍니다.
const FACE_WAIT_MS = 1500;
const HANDLE = 15;
const ROTATION_SNAP = 0.06;
const POSITION_SNAP = 0.014;

const wait = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms); });

/**
 * 입력:
 *   root            화면을 그릴 요소(#photo-sheet)
 *   getCharacter    꿈돌이 식별자를 { name, ref } 로 바꾸는 함수. 아직 얻지 못했으면 null
 *   setImageSource  이미지 요소에 대체 경로까지 달아 주는 함수
 *   openPicker      꿈돌이 더하기 시트를 여는 함수
 *   message         번역 함수
 *   isMotionReduced 움직임을 줄여야 하는지 알려 주는 함수
 * 출력: { open, close, requestClose, isOpen, addCharacters, getRoom }.
 * 역할: 촬영과 편집 화면 전체를 맡는다. 앱의 나머지는 이 함수들만 쓴다.
 * 호출 예시: const studio = createPhotoStudio({ root, getCharacter, ... }); studio.open(["ggumdori_bread_1"])
 */
export function createPhotoStudio({ root, getCharacter, setImageSource, openPicker, message, isMotionReduced }) {
  let session = null;

  // ── 상태 ──

  function open(ids) {
    const cast = ids.filter(getCharacter).slice(0, MAX_PHOTO_CAST);
    if (cast.length === 0) return;
    close();
    session = {
      mode: "camera",
      // loading | on | denied
      camera: "loading",
      stream: null,
      facing: "environment",
      ratio: "3:4",
      // 사진과 동영상은 비율을 따로 기억합니다. 지금 쓰지 않는 쪽의 비율입니다.
      otherRatio: VIDEO_RATIO,
      layout: "single",
      // 포토부스에서 마지막으로 고른 틀과, 지금 찍을 컷의 순서입니다.
      boothLayout: BOOTH_LAYOUTS[0].id,
      cut: 0,
      isVideo: false,
      hasSound: true,
      mic: null,
      // 녹화 중이면 { clip, canvas, startedAt } 입니다.
      recording: null,
      // 찍은 동영상 { blob, url, takenAt, isSaved } 입니다.
      clip: null,
      // 한 장과 포토부스는 프레임을 따로 기억합니다. otherFrame 은 지금 쓰지 않는 쪽의 프레임입니다.
      frame: "none",
      otherFrame: "booth-family",
      frameGroup: "booth",
      // 촬영 화면에서 표정 대신 프레임을 고르는 중인지입니다.
      isFraming: false,
      // 얼굴 필터입니다. tracker 는 얼굴을 찾는 도구이고 필터를 처음 고를 때 받습니다. poses 는 지금 화면의 얼굴 자리입니다.
      face: "none",
      isMasking: false,
      tracker: null,
      poses: [],
      nextFaceAt: 0,
      lastFaceAt: 0,
      getFrameLayer: createFrameLayer(),
      timer: 0,
      hasGrid: false,
      // 켜져 있으면 { stop, axes, spots: Map(id → { point, height }) } 입니다.
      ar: null,
      cast: standInRow(cast),
      selectedId: "",
      // 촬영 중이면 { left, cut } 입니다.
      countdown: null,
      isCancelled: false,
      shots: [],
      history: null,
      // 손을 떼기 전까지의 임시 편집 상태입니다. 떼면 history 에 쌓습니다.
      draft: null,
      tool: "move",
      savedDoc: null,
      // 저장하지 않은 사진을 두고 하려던 일(close 또는 retake)입니다. 묻는 동안만 값이 있습니다.
      leaving: null,
      status: "",
      returnFocus: document.activeElement,
      frameRequest: 0,
      render: createRenderer(),
    };
    session.selectedId = session.cast[0].id;
    document.body.dataset.photoSheetOpen = "true";
    root.hidden = false;
    const current = session;
    void Promise.all([loadFonts(), ...current.cast.map((item) => item.ref).concat(BOOTH_REFS).map((ref) => loadCharacter(ref, setImageSource))]).then(() => {
      if (session !== current) return;
      clearBoothSheets();
      build();
    });
    build();
    root.querySelector("#photo-sheet-title")?.focus({ preventScroll: true });
    void startCamera();
    tick();
  }

  function close() {
    if (!session) return;
    const { returnFocus } = session;
    window.cancelAnimationFrame(session.frameRequest);
    session.observer?.disconnect();
    stopCamera();
    stopAr();
    dropClip();
    void session.tracker?.then((tracker) => tracker.close()).catch(() => {});
    session = null;
    root.hidden = true;
    root.replaceChildren();
    delete document.body.dataset.photoSheetOpen;
    if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
  }

  // 저장하지 않은 편집이 있으면 한 번 묻고 떠납니다.
  function leave(next) {
    const isUnsaved = session.mode === "edit" ? session.history.current !== session.savedDoc : session.mode === "clip" && !session.clip.isSaved;
    if (isUnsaved && !session.leaving) {
      session.leaving = next;
      build();
      root.querySelector("[data-studio-stay]")?.focus();
      return;
    }
    next();
  }

  const requestClose = () => {
    if (!session) return;
    // 녹화 중에 닫으려 하면 찍은 데까지 먼저 보여 줍니다.
    if (session.recording) void stopRecording();
    else leave(close);
  };

  function standInRow(ids) {
    return ids.map((id, index) => createCharacter(id, {
      size: ids.length > 1 ? 0.42 : 0.55,
      x: ids.length > 1 ? 0.2 + (0.6 * index) / (ids.length - 1) : 0.5,
    }));
  }

  // 발이 무대 아래쪽에 닿게 세웁니다.
  function createCharacter(ggumdoriId, { size, x }) {
    const { ref, name } = getCharacter(ggumdoriId);
    const aspect = session ? getStageAspect() : 3 / 4;
    return {
      id: createId(), type: "character", ggumdoriId, ref, name, emotion: "idle", isEmotionPicked: false,
      x, y: 0.97 - size * 0.39 * aspect, size, rotation: 0, flip: false,
    };
  }

  const getDoc = () => session.draft || session.history?.current;
  const getItems = () => (session.mode === "edit" ? getDoc().items : session.cast);
  const getSelected = () => getItems().find((item) => item.id === session.selectedId) || null;
  const getStageAspect = () => {
    if (session.mode === "edit") return getAspect(getDoc());
    return getCellAspect(session);
  };
  const isBooth = () => session.layout !== "single";
  // 포토부스 프레임으로 찍는 중이면 고른 꿈돌이는 무대가 아니라 프레임 속에 서 있습니다.
  const isInFrame = () => session.mode === "camera" && isBooth() && Boolean(getFrame(session.frame).booth);
  const getHeroes = () => (isBooth() ? session.cast.map((item) => item.ref) : []);
  const countCast = () => (session ? getItems().filter((item) => item.type === "character").length : 0);
  // 포토부스 사진에는 같은 꿈돌이가 컷마다 들어 있으므로 편집할 때의 제한은 전체 개수로만 둡니다.
  const getRoom = () => {
    if (!session) return MAX_PHOTO_CAST;
    const isMany = session.mode === "edit" && getBoothLayout(getDoc().layout);
    return Math.max(0, isMany ? Math.min(MAX_PHOTO_CAST, MAX_ITEMS - getItems().length) : MAX_PHOTO_CAST - countCast());
  };

  function setStatus(text) {
    session.status = text;
    const line = root.querySelector(".studio-status");
    if (line) line.textContent = text;
  }

  /** 편집 상태를 바꾼다. isFinal 이 아니면 되돌리기 기록에는 쌓지 않는다. */
  function change(doc, isFinal = true) {
    if (isFinal) {
      session.history.commit(doc);
      session.draft = null;
    } else {
      session.draft = doc;
    }
    session.status = "";
    drawEdit();
    syncEditControls();
  }

  // 촬영 화면에서는 무대의 꿈돌이를, 편집 화면에서는 편집 상태를 바꿉니다.
  function patchSelected(patch, isFinal = true) {
    if (session.mode === "edit") {
      change(patchItem(getDoc(), session.selectedId, patch), isFinal);
    } else {
      session.cast = session.cast.map((item) => (item.id === session.selectedId ? { ...item, ...patch } : item));
    }
  }

  function selectItem(id) {
    if (session.selectedId === id) return;
    session.selectedId = id;
    if (session.mode === "edit") {
      drawEdit();
      session.tool = getToolFor(getSelected()?.type);
    }
    buildControls();
  }

  // 고른 것을 다루는 도구를 바로 보여 줍니다. 프레임이나 필터를 고르던 중이면 그 도구에 머뭅니다.
  function getToolFor(type) {
    if (!type || !ITEM_TOOLS.includes(session.tool)) return session.tool;
    if (type === "text" || type === "date") return type;
    return type === "character" && session.tool === "emotion" ? "emotion" : "move";
  }

  function addItem(item) {
    if (getItems().length >= MAX_ITEMS) {
      setStatus("사진에 더 올릴 수 없어요. 몇 개를 지우고 다시 해 보세요.");
      return;
    }
    const added = { x: 0.5, y: 0.5, rotation: 0, flip: false, ...item, id: createId() };
    change({ ...getDoc(), items: [...getDoc().items, added] });
    session.selectedId = added.id;
    drawEdit();
    buildControls();
  }

  function removeItem(id) {
    if (session.mode === "edit") {
      change({ ...getDoc(), items: getDoc().items.filter((item) => item.id !== id) });
      if (session.selectedId === id) session.selectedId = "";
      drawEdit();
    } else {
      if (session.cast.length <= 1) return;
      session.cast = session.cast.filter((item) => item.id !== id);
      session.ar?.spots.delete(id);
      if (session.selectedId === id) session.selectedId = session.cast[session.cast.length - 1].id;
    }
    buildControls();
  }

  async function addCharacters(ids) {
    if (!session) return;
    const current = session;
    const added = ids.filter(getCharacter).slice(0, getRoom())
      .map((id, index) => createCharacter(id, { size: 0.42, x: Math.min(0.8, 0.35 + index * 0.15) }));
    if (added.length === 0) return;
    await Promise.all(added.map((item) => loadCharacter(item.ref, setImageSource)));
    if (session !== current) return;
    if (session.mode === "edit") {
      change({ ...getDoc(), items: [...getDoc().items, ...added] });
    } else {
      session.cast = [...session.cast, ...added];
      if (session.ar) placeInView();
    }
    session.selectedId = added[added.length - 1].id;
    drawEdit();
    buildControls();
  }

  // ── 카메라 ──

  async function startCamera() {
    const current = session;
    stopCamera();
    session.camera = "loading";
    try {
      const stream = await openCamera(session.facing);
      // 기다리는 사이 화면을 닫았거나 편집으로 넘어갔으면 바로 끕니다.
      if (session !== current || session.mode !== "camera") {
        closeCamera(stream);
        return;
      }
      closeCamera(session.stream);
      session.stream = stream;
      session.camera = "on";
    } catch {
      if (session !== current || session.mode !== "camera") return;
      session.camera = "denied";
      stopAr();
    }
    build();
  }

  function stopCamera() {
    closeCamera(session?.stream);
    if (session) session.stream = null;
  }

  function flipCamera() {
    session.facing = session.facing === "user" ? "environment" : "user";
    stopAr();
    void startCamera();
  }

  // ── 얼굴 필터 ──

  // 얼굴을 찾는 도구를 한 번만 받는다. 받지 못하면 다음에 고를 때 다시 받는다.
  function loadTracker() {
    if (!session.tracker) {
      const current = session;
      setStatus("얼굴 필터를 준비하는 중이에요. 처음 한 번만 7MB쯤 받아요.");
      session.tracker = openFaceTracker();
      session.tracker.then((tracker) => { current.readyTracker = tracker; }, () => { current.tracker = null; });
    }
    return session.tracker;
  }

  // 가운데 선 꿈돌이가 얼굴을 가리지 않게 왼쪽 아래로 비켜 세운다. 이미 옮긴 꿈돌이와 바닥에 세운 꿈돌이는 그대로 둔다.
  function stepAside() {
    const [item, ...others] = session.cast;
    if (others.length > 0 || session.ar || item.x !== 0.5 || item.size !== 0.55) return;
    const { x, y, size } = createCharacter(item.ggumdoriId, { size: 0.34, x: 0.17 });
    session.cast = [{ ...item, x, y, size }];
  }

  async function pickFace(id) {
    const current = session;
    if (session.mode === "edit") {
      change({ ...getDoc(), face: id });
    } else {
      session.face = id;
      session.poses = [];
      if (id !== "none") stepAside();
      setStatus("");
    }
    buildControls();
    if (id === "none") return;
    try {
      const art = loadFaceFilter(id);
      // 얼굴을 찾는 동안 그림을 받지 못해도 아래에서 한 번만 알립니다.
      art.catch(() => {});
      if (session.mode === "edit") {
        await findFaces();
        await art;
        if (session === current) drawEdit();
        return;
      }
      const tracker = await loadTracker();
      await art;
      if (session !== current || session.mode !== "camera") return;
      await tracker.watch();
      if (session !== current || session.mode !== "camera") return;
      session.lastFaceAt = performance.now();
      setStatus(getFaceFilter(session.face).hint || "");
    } catch {
      if (session === current) setStatus("얼굴 필터를 불러오지 못했어요. 연결을 확인하고 다시 골라 주세요.");
    }
  }

  // 아직 얼굴을 찾지 않은 컷에서 얼굴을 찾아 채운다. 앨범에서 고른 사진과, 필터 없이 찍은 사진이 그렇다.
  async function findFaces() {
    const current = session;
    const { shots } = session;
    const { faces } = getDoc();
    const isHere = () => session === current && session.shots === shots;
    if (faces.includes(null)) {
      const tracker = await loadTracker();
      if (!isHere()) return;
      setStatus("얼굴을 찾는 중이에요…");
      for (const [i, shot] of shots.entries()) {
        if (faces[i]) continue;
        const found = await tracker.find(shot);
        if (!isHere()) return;
        faces[i] = found.map((points) => getPose(points, shot, shot.width / shot.height, false));
      }
      drawEdit();
    }
    setStatus(faces.some((poses) => poses.length > 0) ? "" : "얼굴을 찾지 못했어요. 얼굴이 크게 나온 사진에서 써 보세요.");
  }

  /** 지금 카메라 화면에서 얼굴 자리를 찾는다. 도구가 준비되지 않았으면 null 이다. */
  function lookForFaces(video) {
    if (!session.readyTracker || !video?.videoWidth) return null;
    const size = { width: video.videoWidth, height: video.videoHeight };
    return session.readyTracker.track(video).map((points) => getPose(points, size, getStageAspect(), session.facing === "user"));
  }

  function followFaces() {
    const now = performance.now();
    const hint = root.querySelector(".studio-seek");
    const isOn = session.face !== "none" && Boolean(session.readyTracker);
    if (isOn && now >= session.nextFaceAt) {
      const found = lookForFaces(root.querySelector(".studio-video")) || [];
      session.poses = found.map((pose, i) => settle(session.poses[i], pose));
      const done = performance.now();
      session.nextFaceAt = done + (done - now) * FACE_REST;
      if (found.length > 0) session.lastFaceAt = done;
    }
    if (hint) hint.hidden = !isOn || Boolean(session.ar) || now - session.lastFaceAt < FACE_WAIT_MS;
  }

  // ── AR ──

  async function toggleAr() {
    if (session.ar) {
      stopAr();
      session.cast = standInRow(session.cast.map((item) => item.ggumdoriId))
        .map((item, i) => ({ ...item, id: session.cast[i].id, emotion: session.cast[i].emotion, isEmotionPicked: session.cast[i].isEmotionPicked }));
      setStatus("");
      build();
      return;
    }
    const current = session;
    let axes = null;
    const stop = await watchOrientation((next) => {
      axes = next;
      if (session === current && session.ar) session.ar.axes = next;
    });
    if (session !== current || session.mode !== "camera" || session.ar) {
      stop?.();
      return;
    }
    if (!stop) {
      setStatus("방향 센서를 쓸 수 없어 AR을 켜지 못했어요. 폰에서 동작 접근을 허용했는지 확인해 주세요.");
      return;
    }
    session.ar = { stop, axes, spots: new Map() };
    placeInView();
    build();
    setStatus("꿈돌이를 바닥에 세웠어요. 폰을 돌려도 그 자리에 있어요. 바닥을 누르면 그리로 옮겨요.");
  }

  function stopAr() {
    session?.ar?.stop();
    if (session) session.ar = null;
  }

  // 자리가 없는 꿈돌이를 지금 보는 방향의 바닥에 나란히 세웁니다.
  function placeInView() {
    const { axes, spots } = session.ar;
    const waiting = session.cast.filter((item) => !spots.has(item.id));
    // 폰을 바닥으로 숙이면 앞쪽은 화면 위쪽이 가리키는 방향입니다.
    const heading = Math.hypot(axes.forward[0], axes.forward[1]) > 0.3 ? axes.forward : axes.up;
    const length = Math.hypot(heading[0], heading[1]) || 1;
    const [fx, fy] = [heading[0] / length, heading[1] / length];
    waiting.forEach((item, index) => {
      const side = (index - (waiting.length - 1) / 2) * 0.6;
      const far = AR_DISTANCE + (spots.size > index ? 0.5 : 0);
      spots.set(item.id, { point: [fx * far + fy * side, fy * far - fx * side, -EYE_HEIGHT], height: AR_HEIGHT });
    });
  }

  // 센서가 알려 준 방향에 맞춰 꿈돌이들의 화면 자리를 다시 구합니다. 먼 꿈돌이부터 그립니다.
  function followWorld() {
    const { axes, spots } = session.ar;
    const aspect = getStageAspect();
    session.cast = session.cast
      .map((item) => {
        const spot = spots.get(item.id);
        const seen = standAt(spot.point, spot.height, axes, aspect);
        return seen ? { ...item, ...seen } : { ...item, depth: -1 };
      })
      .sort((a, b) => b.depth - a.depth);
    const hint = root.querySelector(".studio-turn");
    if (!hint) return;
    const turns = session.cast.map((item) => getTurn(spots.get(item.id).point, axes, aspect));
    const turn = turns.every(Boolean) ? turns[turns.length - 1] : 0;
    hint.hidden = !turn;
    if (hint.dataset.turn !== String(turn)) {
      hint.dataset.turn = String(turn);
      hint.textContent = turn < 0 ? "꿈돌이는 왼쪽에 있어요" : "꿈돌이는 오른쪽에 있어요";
    }
  }

  // ── 동영상 ──

  function dropClip() {
    if (!session) return;
    if (session.recording) void session.recording.clip.stop().catch(() => {});
    session.recording = null;
    if (session.clip) URL.revokeObjectURL(session.clip.url);
    session.clip = null;
    closeCamera(session.mic);
    session.mic = null;
  }

  async function record() {
    if (session.recording) {
      void stopRecording();
      return;
    }
    if (session.countdown) {
      session.isCancelled = true;
      return;
    }
    const current = session;
    const video = root.querySelector(".studio-video");
    if (!video?.videoWidth) {
      setStatus("카메라를 켜는 중이에요. 잠시 뒤 다시 눌러 주세요.");
      return;
    }
    // 준비하는 동안 다시 누르면 취소되도록 세는 중으로 표시합니다.
    session.isCancelled = false;
    session.countdown = { left: 0, cut: 0 };
    syncCountdown();
    if (session.hasSound && !session.mic) {
      const mic = await openMicrophone();
      if (session !== current) {
        closeCamera(mic);
        return;
      }
      session.mic = mic;
      session.hasSound = Boolean(mic);
      // 아이폰은 마이크를 켜는 순간 카메라 화면을 멈출 때가 있습니다.
      void video.play().catch(() => {});
    }
    const isReady = !session.isCancelled && await countDown(session.timer, 0);
    if (session !== current) return;
    session.countdown = null;
    if (!isReady || !session.stream) {
      buildControls();
      return;
    }
    const canvas = element("canvas", "studio-live");
    Object.assign(canvas, getClipSize(getStageAspect()));
    video.after(canvas);
    try {
      drawLive(canvas, video);
      session.recording = { clip: startClip(canvas, session.hasSound ? session.mic : null), canvas, startedAt: performance.now() };
    } catch {
      canvas.remove();
      setStatus("동영상을 찍지 못했어요. 다시 눌러 주세요.");
    }
    if (session.recording) setStatus(session.hasSound ? "" : "소리 없이 찍고 있어요.");
    buildControls();
    syncRecording();
  }

  async function stopRecording() {
    const current = session;
    const { recording } = session;
    if (!recording) return;
    session.recording = null;
    try {
      const blob = await recording.clip.stop();
      if (session !== current) return;
      stopCamera();
      stopAr();
      dropClip();
      Object.assign(session, { mode: "clip", status: "", clip: { blob, url: URL.createObjectURL(blob), takenAt: new Date(), isSaved: false } });
      build();
    } catch {
      if (session !== current) return;
      recording.canvas.remove();
      buildControls();
      syncRecording();
      setStatus("동영상을 찍지 못했어요. 다시 눌러 주세요.");
    }
  }

  // 카메라, 프레임, 꿈돌이를 한 장에 모아 그립니다. 이 캔버스가 그대로 동영상이 됩니다.
  function drawLive(canvas, video) {
    const context = canvas.getContext("2d");
    const { width, height } = canvas;
    const sw = Math.min(video.videoWidth, (video.videoHeight * width) / height);
    const sh = (sw * height) / width;
    context.save();
    if (session.facing === "user") {
      context.translate(width, 0);
      context.scale(-1, 1);
    }
    context.imageSmoothingEnabled = true;
    context.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2, sw, sh, 0, 0, width, height);
    context.restore();
    drawCast(context);
  }

  function syncRecording() {
    const badge = root.querySelector(".studio-record-time");
    if (!badge) return;
    const { recording } = session;
    badge.hidden = !recording;
    const panel = root.querySelector(".studio");
    // 녹화하는 동안 매번 불리므로 시작하거나 끝날 때만 단추를 잠그고 풉니다.
    if (panel.classList.contains("is-recording") !== Boolean(recording)) {
      panel.classList.toggle("is-recording", Boolean(recording));
      lockControls();
    }
    root.querySelector(".studio-controls").classList.toggle("is-recording", Boolean(recording));
    if (recording) badge.textContent = `${formatSeconds((performance.now() - recording.startedAt) / 1000)} / ${formatSeconds(MAX_CLIP_SECONDS)}`;
  }

  // 화면을 끄거나 다른 앱으로 가면 그리기가 멈추므로, 거기까지를 동영상으로 남깁니다.
  // 찍고 있지 않으면 카메라를 놓아 배터리를 아끼고, 돌아오면 다시 켭니다.
  document.addEventListener("visibilitychange", () => {
    if (!session) return;
    if (document.hidden) {
      if (session.recording) void stopRecording();
      else if (session.countdown) session.isCancelled = true;
      if (!session.recording && session.mode === "camera" && !session.countdown) stopCamera();
    } else if (session.mode === "camera" && session.camera === "on" && !session.stream) {
      void startCamera();
    }
  });

  // ── 촬영 ──

  async function countDown(seconds, cut) {
    for (let left = seconds; left > 0; left -= 1) {
      session.countdown = { left, cut };
      syncCountdown();
      await wait(1000);
      if (!session || session.isCancelled) return false;
    }
    return true;
  }

  async function shoot() {
    if (session.countdown) {
      session.isCancelled = true;
      return;
    }
    const current = session;
    const total = getCellRects(session).length;
    const isMany = total > 1;
    const video = root.querySelector(".studio-video");
    if (!video?.videoWidth) {
      setStatus("카메라를 켜는 중이에요. 잠시 뒤 다시 눌러 주세요.");
      return;
    }
    session.isCancelled = false;
    const originalCast = session.cast;
    const shots = [];
    const faces = [];
    const groups = [];
    for (let cut = 0; cut < total; cut += 1) {
      session.cut = cut;
      if (isMany) {
        session.cast = session.cast.map((item) => (item.isEmotionPicked ? item : { ...item, emotion: CUT_EMOTIONS[cut] }));
      }
      const seconds = isMany ? Math.max(CUT_SECONDS, session.timer) : session.timer;
      const isReady = await countDown(seconds, isMany ? cut + 1 : 0);
      if (session !== current) return;
      // 사진에 담는 바로 그 순간의 얼굴 자리를 다시 찾습니다.
      const poses = isReady && session.stream && session.face !== "none" ? lookForFaces(video) : null;
      const shot = isReady && session.stream ? grabFrame(video, getStageAspect(), session.facing === "user") : null;
      if (!shot) {
        Object.assign(session, { countdown: null, cast: originalCast, cut: 0 });
        syncCountdown();
        return;
      }
      shots.push(shot);
      faces.push(poses);
      groups.push(isInFrame() ? [] : session.cast.filter((item) => item.depth !== -1));
      flash();
    }
    session.cut = 0;
    session.countdown = null;
    startEdit(shots, groups, new Date(), faces);
    if (!isMany) flash();
  }

  // 셔터막이 닫혔다 열리는 모습입니다. 사진에는 찍히지 않습니다.
  function flash() {
    const stage = root.querySelector(".studio-stage");
    if (!stage || isMotionReduced()) return;
    const shutter = element("div", "studio-blades");
    shutter.append(element("i"), element("i"));
    stage.append(shutter);
    const ends = [...shutter.children].map((blade, i) => blade.animate(
      [{ transform: "none" }, { transform: "none", offset: 0.25 }, { transform: `translateY(${i ? 101 : -101}%)` }],
      { duration: 420, easing: "steps(9)", fill: "forwards" },
    ).finished);
    void Promise.allSettled(ends).then(() => shutter.remove());
  }

  async function usePhotos(files) {
    if (files.length === 0) return;
    const current = session;
    const total = getCellRects(session).length;
    try {
      // 큰 사진을 한꺼번에 풀면 메모리가 적은 폰에서 화면이 꺼집니다. 한 장씩 차례로 줄입니다.
      const picked = [];
      for (const file of files.slice(0, total)) {
        // 한 장이 열리지 않아도 나머지로 꾸밀 수 있게 합니다.
        const photo = await readPhoto(file).catch(() => null);
        if (session !== current) return;
        if (photo) picked.push(photo);
      }
      if (picked.length === 0) throw new Error("unreadable-photos");
      // 컷보다 적게 고르면 고른 사진을 차례로 되풀이합니다.
      const shots = Array.from({ length: total }, (_, i) => picked[i % picked.length]);
      const groups = shots.map((_, cut) => (isInFrame() ? [] : session.cast.map((item) =>
        (total > 1 && !item.isEmotionPicked ? { ...item, emotion: CUT_EMOTIONS[cut] } : item))));
      startEdit(shots, groups, new Date(files[0].lastModified || Date.now()));
      const skipped = Math.min(files.length, total) - picked.length;
      if (skipped > 0) setStatus(message("사진 {count}장은 열 수 없어 빼고 만들었어요.", { count: skipped }));
    } catch {
      if (session === current) setStatus("이 사진은 열 수 없어요. 다른 사진을 골라 주세요.");
    }
  }

  // ── 편집 ──

  function startEdit(shots, groups, takenAt, faces) {
    const { layout, ratio } = session;
    const doc = { ...createDocument({ layout, ratio, items: [], date: toDateValue(takenAt) }), frame: session.frame, heroes: getHeroes(), face: session.face };
    if (faces) doc.faces = faces;
    const cells = getCellRects(doc);
    doc.items = groups.flatMap((group, i) => group.map(({ depth, ...item }) => ({
      ...placeInCell(item, cells[i]), id: createId(),
    })));
    stopCamera();
    stopAr();
    Object.assign(session, {
      mode: "edit", shots, history: createHistory(doc), draft: null, tool: "move", savedDoc: null, leaving: null,
      selectedId: layout === "single" ? doc.items[doc.items.length - 1]?.id || "" : "", status: "", render: createRenderer(),
    });
    build();
    if (doc.face !== "none" && doc.faces.includes(null)) void pickFace(doc.face);
  }

  function retake() {
    dropClip();
    Object.assign(session, { mode: "camera", shots: [], history: null, draft: null, status: "", leaving: null });
    session.cast = standInRow(session.cast.map((item) => item.ggumdoriId))
      .map((item, i) => ({ ...item, emotion: session.cast[i].isEmotionPicked ? session.cast[i].emotion : "idle", isEmotionPicked: session.cast[i].isEmotionPicked }));
    session.selectedId = session.cast[0].id;
    build();
    if (session.face !== "none") void pickFace(session.face);
    if (!session.frameRequest) tick();
    void startCamera();
  }

  // 파일을 공유하거나 저장하고, 알려 줄 말을 돌려줍니다. 공유창을 그냥 닫은 것은 실패가 아니며 빈 글입니다.
  async function deliver(file, isSharing, texts) {
    if (isSharing && navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: message("모험가의 수첩") });
      } catch (error) {
        if (error?.name === "AbortError") return "";
        throw error;
      }
      return "공유했어요.";
    }
    const url = URL.createObjectURL(file);
    const link = element("a");
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    return isSharing ? texts.fallback : texts.saved;
  }

  async function finishClip(isSharing) {
    const current = session;
    const { clip } = session;
    const extension = clip.blob.type === "video/mp4" ? "mp4" : "webm";
    const file = new File([clip.blob], `questbook-${toDateValue(clip.takenAt).replace(/\D/g, "")}.${extension}`, { type: clip.blob.type });
    try {
      const done = await deliver(file, isSharing, {
        saved: "동영상을 저장했어요.", fallback: "이 브라우저는 바로 공유할 수 없어 동영상을 저장했어요.",
      });
      if (session !== current) return;
      if (done) clip.isSaved = true;
      setStatus(done);
    } catch {
      if (session === current) setStatus("동영상을 내보내지 못했어요. 다시 눌러 주세요.");
    }
  }

  async function finish(isSharing) {
    const current = session;
    const doc = getDoc();
    setStatus("사진을 만드는 중이에요…");
    try {
      const blob = await exportPhoto(doc, session.shots, getAspect(doc));
      if (session !== current) return;
      const file = new File([blob], `questbook-${doc.date.replace(/\D/g, "")}.jpg`, { type: "image/jpeg" });
      const done = await deliver(file, isSharing, {
        saved: "사진을 저장했어요.", fallback: "이 브라우저는 바로 공유할 수 없어 사진을 저장했어요.",
      });
      if (session !== current) return;
      if (done) session.savedDoc = doc;
      setStatus(done);
    } catch (error) {
      if (session !== current) return;
      // 아이폰은 사진을 만드는 사이 누른 효과가 끝나면 공유창을 막습니다. 사진은 만들어졌으므로 다시 누르게 합니다.
      setStatus(error?.name === "NotAllowedError"
        ? "사진이 준비됐어요. 공유를 한 번 더 눌러 주세요."
        : "사진을 만들지 못했어요. 다시 눌러 주세요.");
    }
  }

  // ── 무대 그리기 ──

  function sizeStage() {
    const area = root.querySelector(".studio-area");
    const stage = root.querySelector(".studio-stage");
    if (!area || !stage) return;
    const aspect = getStageAspect();
    const width = Math.min(area.clientWidth, area.clientHeight * aspect);
    stage.style.inlineSize = `${Math.floor(width)}px`;
    stage.style.blockSize = `${Math.floor(width / aspect)}px`;
    const canvas = stage.querySelector("canvas:not(.studio-live)");
    if (!canvas) return;
    // 저장본은 따로 크게 그리므로 미리보기는 화면 점 수의 두 배까지만 씁니다.
    const density = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(Math.floor(width) * density);
    canvas.height = Math.round(Math.floor(width / aspect) * density);
    drawEdit();
  }

  function drawEdit() {
    const canvas = root.querySelector(".studio-stage canvas");
    if (session?.mode !== "edit" || !canvas?.width) return;
    const context = canvas.getContext("2d");
    session.render(context, getDoc(), session.shots);
    drawActiveCell(context);
    drawSelection(context);
  }

  // 포토부스 사진에서 확대하고 옮길 컷이 어느 것인지 보여 줍니다.
  function drawActiveCell(context) {
    if (!getBoothLayout(getDoc().layout) || session.tool !== "move" || getSelected()) return;
    const { width, height } = context.canvas;
    const cell = getCellRects(getDoc())[session.cell || 0];
    context.strokeStyle = "#ff7fa3";
    context.lineWidth = width * 0.008;
    context.strokeRect(cell.x * width, cell.y * height, cell.w * width, cell.h * height);
  }

  function drawSelection(context) {
    const item = getSelected();
    if (!item || session.ar || session.countdown || isInFrame()) return;
    const { width, height } = context.canvas;
    const unit = width / root.querySelector(".studio-stage").clientWidth;
    const box = getBox(item);
    const [w, h] = [box.width * width, box.height * width];
    context.save();
    if (session.guide?.x) drawGuide(context, width / 2, 0, width / 2, height, unit);
    if (session.guide?.y) drawGuide(context, 0, height / 2, width, height / 2, unit);
    context.translate(item.x * width, item.y * height);
    context.rotate(item.rotation);
    context.lineWidth = unit * 2;
    context.strokeStyle = "#3f3358";
    context.strokeRect(-w / 2, -h / 2, w, h);
    context.setLineDash([unit * 6, unit * 5]);
    context.strokeStyle = "#ffffff";
    context.strokeRect(-w / 2, -h / 2, w, h);
    context.setLineDash([]);
    getHandles(item).forEach(({ kind, x, y }) => {
      const r = HANDLE * unit;
      const [cx, cy] = [x * w, y * h];
      context.fillStyle = kind === "remove" ? "#ff7fa3" : "#ffffff";
      context.strokeStyle = "#3f3358";
      context.beginPath();
      context.arc(cx, cy, r, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.beginPath();
      const a = r * 0.36;
      if (kind === "remove") {
        context.moveTo(cx - a, cy - a); context.lineTo(cx + a, cy + a);
        context.moveTo(cx + a, cy - a); context.lineTo(cx - a, cy + a);
      } else {
        // 대각선 양쪽 화살표: 끌어서 크기와 기울기를 함께 바꿉니다.
        context.moveTo(cx - a, cy + a); context.lineTo(cx + a, cy - a);
        context.moveTo(cx - a, cy - a * 0.2); context.lineTo(cx - a, cy + a); context.lineTo(cx + a * 0.2, cy + a);
        context.moveTo(cx + a, cy + a * 0.2); context.lineTo(cx + a, cy - a); context.lineTo(cx - a * 0.2, cy - a);
      }
      context.stroke();
    });
    context.restore();
  }

  function drawGuide(context, x1, y1, x2, y2, unit) {
    context.strokeStyle = "#ff7fa3";
    context.lineWidth = unit * 1.5;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }

  // 발이 사진 아래에 닿아도 가려지지 않게 두 손잡이를 모두 위쪽에 둡니다.
  // 촬영 화면에서는 마지막 한 명을 뺄 수 없으므로 지우기 단추도 두지 않습니다.
  const getHandles = () => [
    { kind: "resize", x: 0.5, y: -0.5 },
    ...(session.mode === "edit" || session.cast.length > 1 ? [{ kind: "remove", x: -0.5, y: -0.5 }] : []),
  ];

  // 촬영 중에는 카메라 위에 꿈돌이만 계속 다시 그립니다.
  function tick() {
    if (!session) return;
    // 편집하는 동안에는 고칠 때만 그리므로 돌지 않습니다. 다시 찍으러 가면 retake()가 잇습니다.
    session.frameRequest = session.mode === "camera" ? window.requestAnimationFrame(tick) : 0;
    const canvas = root.querySelector(".studio-stage canvas:not(.studio-live)");
    if (session.mode !== "camera" || !canvas?.width) return;
    if (session.ar) followWorld();
    followFaces();
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (session.recording) {
      // 녹화 중에는 동영상에 담기는 그림을 그대로 보여 줍니다.
      const { canvas: live, startedAt } = session.recording;
      drawLive(live, root.querySelector(".studio-video"));
      syncRecording();
      if (performance.now() - startedAt >= MAX_CLIP_SECONDS * 1000) void stopRecording();
      return;
    }
    drawCast(context);
    drawSelection(context);
  }

  // 포토부스 프레임은 지금 찍는 컷만 크게 보여 주어, 캐릭터 옆에 맞춰 설 수 있게 합니다.
  // 다른 프레임은 여러 컷을 다 찍은 뒤에 두르므로 포토부스에서는 촬영 중에 보여 주지 않습니다.
  function drawCast(context) {
    const { width, height } = context.canvas;
    // 얼굴 필터는 사진의 일부라 프레임과 꿈돌이보다 먼저 그립니다.
    drawFaceFilter(context, session.face, session.poses, width, height, isMotionReduced() ? undefined : performance.now());
    const frame = getFrame(session.frame);
    const size = [width, height, frame, [{ x: 0, y: 0, w: width, h: height }], { layout: session.layout, heroes: getHeroes() }];
    if (isInFrame()) {
      paintLayer(context, session.getFrameLayer(...size), getCellRects(session)[session.cut]);
      return;
    }
    if (!isBooth() && (frame.booth || frame.colors)) paintLayer(context, session.getFrameLayer(...size));
    const time = isMotionReduced() ? undefined : performance.now();
    session.cast.forEach((item) => {
      if (item.depth !== -1) drawItem(context, item, width, height, time);
    });
  }

  // ── 손가락 ──

  // 화면의 점을 그림 한가운데가 원점이고 기울기를 푼 좌표로 바꿉니다. 단위는 사진 너비입니다.
  function toLocal(point, item) {
    const dx = point.x - item.x;
    const dy = (point.y - item.y) / getStageAspect();
    const [cos, sin] = [Math.cos(-item.rotation), Math.sin(-item.rotation)];
    return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
  }

  function findHandle(point) {
    const item = getSelected();
    if (!item || session.ar || session.recording || isInFrame()) return "";
    const local = toLocal(point, item);
    const box = getBox(item);
    const reach = 22 / point.width;
    return getHandles().find(({ x, y }) => Math.hypot(local.x - x * box.width, local.y - y * box.height) < reach)?.kind || "";
  }

  function findItem(point) {
    if (isInFrame()) return undefined;
    // 작은 글자와 스티커도 손가락으로 집을 수 있게 둘레를 조금 넓힙니다.
    const slack = 8 / point.width;
    return [...getItems()].reverse().find((item) => {
      if (item.depth === -1) return false;
      const local = toLocal(point, item);
      const box = getBox(item);
      return Math.abs(local.x) < box.width / 2 + slack && Math.abs(local.y) < box.height / 2 + slack;
    });
  }

  function attachGestures(stage) {
    // { kind: "item" | "resize" | "remove" | "photo" | "floor", ... } 지금 손가락이 하는 일입니다.
    let action = null;
    let pinch = null;

    const moveOnFloor = (point) => {
      const spot = session.ar.spots.get(session.selectedId);
      if (spot) spot.point = findFloor(point.x, point.y, session.ar.axes, getStageAspect());
    };
    const getLimits = (item) => SIZE_LIMITS[item.type];
    const findCell = (point) => Math.max(0, getCellRects(getDoc())
      .findIndex((cell) => point.x >= cell.x && point.x <= cell.x + cell.w && point.y >= cell.y && point.y <= cell.y + cell.h));

    watchGestures(stage, {
      onStart(point) {
        if (session.countdown) return;
        const handle = findHandle(point);
        if (handle) {
          action = { kind: handle, item: getSelected() };
          return;
        }
        const item = findItem(point);
        if (item) {
          selectItem(item.id);
          action = { kind: session.ar ? "floor" : "item", item };
        } else if (session.mode === "edit") {
          const index = findCell(point);
          session.cell = index;
          action = { kind: "photo", index, view: getDoc().cells[index] };
        } else {
          action = { kind: session.ar ? "floor" : "none" };
        }
      },
      onDrag(point, start) {
        if (!action) return;
        if (action.kind === "floor") moveOnFloor(point);
        if (action.kind === "item") {
          const x = snap(clamp(action.item.x + point.x - start.x, 0, 1), 0.5, POSITION_SNAP);
          const y = snap(clamp(action.item.y + point.y - start.y, 0, 1), 0.5, POSITION_SNAP);
          session.guide = { x: x === 0.5, y: y === 0.5 };
          patchSelected({ x, y }, false);
        }
        if (action.kind === "resize") {
          const { item } = action;
          const aspect = getStageAspect();
          const measure = (p) => ({ length: Math.hypot(p.x - item.x, (p.y - item.y) / aspect), angle: Math.atan2((p.y - item.y) / aspect, p.x - item.x) });
          const [from, to] = [measure(start), measure(point)];
          const [least, most] = getLimits(item);
          patchSelected({
            size: clamp((item.size * to.length) / Math.max(from.length, 0.01), least, most),
            rotation: snap(item.rotation + to.angle - from.angle, 0, ROTATION_SNAP),
          }, false);
        }
        if (action.kind === "photo") {
          const { index, view } = action;
          const cell = getCellRects(getDoc())[index];
          const shot = session.shots[index];
          // 손가락이 지나간 만큼 사진이 따라오도록, 남는 폭에 대한 비율로 바꿉니다.
          const aspect = (cell.w * getStageAspect()) / cell.h;
          const cropWidth = Math.min(shot.width, shot.height * aspect) / view.zoom;
          const spareX = (shot.width - cropWidth) / 2;
          const spareY = (shot.height - cropWidth / aspect) / 2;
          const move = (value, delta, spare) => (spare > 1 ? clamp(value - delta / spare, -1, 1) : 0);
          changeCell(index, {
            panX: move(view.panX, ((point.x - start.x) / cell.w) * cropWidth, spareX),
            panY: move(view.panY, ((point.y - start.y) / cell.h) * (cropWidth / aspect), spareY),
          }, false);
        }
      },
      onPinchStart() {
        const item = getSelected();
        if (session.ar) pinch = { spot: session.ar.spots.get(session.selectedId), height: session.ar.spots.get(session.selectedId)?.height };
        else if (item && action?.kind !== "photo") pinch = { item: { ...item } };
        else if (session.mode === "edit") pinch = { index: session.cell || 0, view: getDoc().cells[session.cell || 0] };
        else pinch = null;
      },
      onPinch({ scale, turn }) {
        if (!pinch) return;
        if (pinch.spot) {
          pinch.spot.height = clamp(pinch.height * scale, 0.2, 4);
        } else if (pinch.item) {
          const [least, most] = getLimits(pinch.item);
          patchSelected({ size: clamp(pinch.item.size * scale, least, most), rotation: snap(pinch.item.rotation + turn, 0, ROTATION_SNAP) }, false);
        } else {
          changeCell(pinch.index, { zoom: clamp(pinch.view.zoom * scale, 1, 4) }, false);
        }
      },
      onEnd(isTap, point) {
        const done = action;
        const hadGuide = session?.guide;
        action = null;
        pinch = null;
        if (!session || !done) return;
        session.guide = null;
        if (isTap && done.kind === "remove") removeItem(done.item.id);
        if (isTap && done.kind === "floor" && !done.item) moveOnFloor(point);
        if (isTap && done.kind === "photo") {
          session.selectedId = "";
          drawEdit();
          buildControls();
        }
        if (session.draft) change(session.draft);
        else if (hadGuide) drawEdit();
      },
    });
  }

  function changeCell(index, patch, isFinal = true) {
    const doc = getDoc();
    change({ ...doc, cells: doc.cells.map((cell, i) => (i === index ? { ...cell, ...patch } : cell)) }, isFinal);
  }

  // ── 화면 ──

  function build() {
    if (!session) return;
    const isEdit = session.mode === "edit";
    const isClip = session.mode === "clip";
    const panel = element("section", "studio");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "photo-sheet-title");
    panel.dataset.mode = session.mode;

    const head = element("header", "studio-head");
    const title = element("h2", "px-sr-only", isEdit ? "사진 꾸미기" : isClip ? "찍은 동영상" : "꿈돌이와 사진 찍기");
    title.id = "photo-sheet-title";
    title.tabIndex = -1;
    const brand = element("span", "studio-brand", "QUESTBOOK");
    brand.setAttribute("aria-hidden", "true");
    head.append(iconButton("close", "촬영 닫기", requestClose, "studio-key"), title, brand);
    if (isEdit) {
      const undo = iconButton("undo", "되돌리기", () => step("undo"), "studio-key");
      undo.dataset.history = "canUndo";
      const redo = iconButton("redo", "다시 하기", () => step("redo"), "studio-key");
      redo.dataset.history = "canRedo";
      head.append(undo, redo);
    } else {
      head.append(element("span", "studio-lamp"));
    }

    // 액정입니다. 위쪽 줄에 지금 설정을, 아래쪽 줄에 안내를 보여 줍니다.
    const screen = element("div", "studio-screen");
    const display = element("p", "studio-display");
    const area = element("div", "studio-area");
    const stage = element("div", "studio-stage");
    if (isClip) {
      const player = element("video", "studio-clip");
      player.src = session.clip.url;
      player.controls = true;
      player.loop = true;
      player.playsInline = true;
      player.setAttribute("aria-label", "찍은 동영상");
      stage.append(player);
    }
    if (session.mode === "camera" && session.stream) {
      const video = element("video", "studio-video");
      video.autoplay = true;
      video.playsInline = true;
      video.muted = true;
      video.srcObject = session.stream;
      video.classList.toggle("is-mirrored", session.facing === "user");
      stage.append(video);
      void video.play().catch(() => {});
    }
    if (!isClip) {
      const canvas = element("canvas");
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", isEdit ? "편집 중인 사진" : "촬영 미리보기");
      stage.append(canvas);
      attachGestures(stage);
    }
    if (session.mode === "camera") {
      if (session.camera !== "on") {
        stage.append(element("p", "studio-notice", session.camera === "loading"
          ? "카메라를 켜는 중이에요…"
          : "카메라를 쓸 수 없어요. 브라우저 설정에서 카메라를 허용하거나, 아래에서 사진을 골라 꾸며 보세요."));
      }
      if (session.camera === "on" && !session.ar) stage.append(element("div", "studio-focus"));
      if (session.hasGrid) stage.append(element("div", "studio-grid"));
      const count = element("div", "studio-count");
      count.hidden = true;
      count.setAttribute("aria-live", "assertive");
      const turn = element("p", "studio-turn");
      turn.hidden = true;
      const time = element("p", "studio-record-time");
      time.hidden = true;
      const seek = element("p", "studio-turn studio-seek", "얼굴이 보이게 화면을 맞춰 주세요");
      seek.hidden = true;
      stage.append(count, turn, seek, time);
    }
    area.append(stage);

    const status = element("p", "studio-status", session.status);
    status.setAttribute("role", "status");
    screen.append(display, area, status);
    panel.append(head, screen, element("div", "studio-controls"));
    if (session.leaving) panel.append(createCloseQuestion());
    root.replaceChildren(panel);
    buildControls();
    sizeStage();
    session.observer?.disconnect();
    session.observer = new ResizeObserver(sizeStage);
    session.observer.observe(area);
  }

  function createCloseQuestion() {
    const box = element("div", "studio-ask");
    const card = element("div", "studio-ask__card");
    const isClip = session.mode === "clip";
    const stay = button(isClip ? "동영상으로 돌아가기" : "계속 꾸미기", () => { session.leaving = null; build(); }, "px-button px-button--primary");
    stay.dataset.studioStay = "";
    card.append(
      element("p", "", isClip ? "아직 저장하지 않은 동영상이에요. 이대로 나가면 사라져요." : "아직 저장하지 않은 사진이에요. 이대로 나가면 사라져요."),
      stay,
      button("저장하지 않고 나가기", session.leaving, "px-button px-button--ghost"),
    );
    box.append(card);
    return box;
  }

  function step(direction) {
    session.history[direction]();
    session.draft = null;
    if (!getSelected()) session.selectedId = "";
    drawEdit();
    buildControls();
  }

  function buildControls() {
    const box = root.querySelector(".studio-controls");
    if (!box) return;
    // 가로로 넘겨 보던 목록은 다시 그려도 보던 자리를 지킵니다.
    const scrolls = [...box.querySelectorAll("[data-scroll]")].map((row) => [row.dataset.scroll, row.scrollLeft]);
    const focused = document.activeElement?.closest?.(".studio-controls") ? document.activeElement.dataset.key : "";
    const createControls = { edit: createEditControls, clip: createClipControls, camera: createCameraControls }[session.mode];
    box.replaceChildren(...createControls());
    scrolls.forEach(([name, left]) => {
      const row = box.querySelector(`[data-scroll="${name}"]`);
      if (row) row.scrollLeft = left;
    });
    if (focused) box.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
    syncDisplay();
    syncEditControls();
    syncCountdown();
    syncRecording();
    lockControls();
  }

  // 액정 위쪽 줄: 촬영 방식, 비율, 타이머, 남은 컷과 지금 고른 것의 이름입니다.
  function syncDisplay() {
    const line = root.querySelector(".studio-display");
    if (!line) return;
    const put = (className, text = "") => { const node = element("span", className, text); line.append(node); return node; };
    line.replaceChildren();
    const icon = { edit: "gallery", clip: "video", camera: SHOOT_MODES.find(({ id }) => id === getShootMode()).icon }[session.mode];
    put("studio-display__icon").append(createIcon(icon));
    if (session.mode === "clip") return;
    const doc = session.mode === "edit" ? getDoc() : null;
    if (!doc) {
      if (isBooth()) {
        const cuts = put("studio-display__cuts");
        cuts.append(...getCellRects(session).map((_, i) => element("i", i < session.cut ? "is-taken" : "")));
      } else {
        put("", session.ratio);
      }
      if (session.timer) put("", `${session.timer}s`);
    }
    const frame = getFrame(doc ? doc.frame : session.frame);
    const selected = getSelected();
    const emotion = PHOTO_EMOTIONS.find(({ id }) => id === selected?.emotion);
    const names = { frame: frame.label, filter: FILTERS.find(({ id }) => id === doc?.filter)?.label, emotion: emotion?.label, face: getFaceFilter(doc ? doc.face : session.face).label };
    const tool = doc ? session.tool : session.isMasking ? "face" : session.isFraming || isInFrame() ? "frame" : "emotion";
    put("studio-display__name", names[tool] || (doc ? TOOLS.find(({ id }) => id === tool).label : ""));
  }

  function pickEmotion(emotion) {
    patchSelected({ emotion, isEmotionPicked: true });
    drawEdit();
    buildControls();
  }

  function createCameraControls() {
    const options = element("div", "studio-row studio-options");
    options.dataset.scroll = "options";
    // 값이 바뀌는 단추에는 그림 옆에 값(3:4, 3s)만 짧게 붙입니다.
    const chip = (icon, label, isOn, onClick, key, value = "") => {
      const item = icon ? iconButton(icon, label, onClick, "studio-key") : button("", onClick, "studio-key");
      if (!icon) item.setAttribute("aria-label", label);
      if (value) item.append(element("span", "studio-key__value", value));
      item.dataset.key = key;
      if (isOn !== null) item.setAttribute("aria-pressed", String(isOn));
      return item;
    };
    const set = (patch) => { Object.assign(session, { status: "", ...patch }); build(); };
    const ar = chip("ar", "AR", Boolean(session.ar), toggleAr, "ar");
    ar.disabled = session.camera !== "on" || session.facing === "user" || isInFrame();
    if (isBooth()) {
      BOOTH_LAYOUTS.forEach(({ id, label }) => options.append(chip(id, label, id === session.layout, () => set({ layout: id, boothLayout: id }), `layout-${id}`)));
    } else {
      options.append(ar);
    }
    options.append(chip("frame", "프레임", session.isFraming, () => { session.isFraming = !session.isFraming; session.isMasking = false; buildControls(); }, "frame"));
    if (!isBooth()) {
      const next = RATIOS[(RATIOS.findIndex((item) => item.id === session.ratio) + 1) % RATIOS.length].id;
      options.append(chip("", message("비율 {ratio}", { ratio: session.ratio }), null, () => set({ ratio: next }), "ratio", session.ratio));
    }
    const nextTimer = TIMERS[(TIMERS.indexOf(session.timer) + 1) % TIMERS.length];
    options.append(
      chip("timer", session.timer ? message("타이머 {seconds}초", { seconds: session.timer }) : "타이머 끔", null, () => set({ timer: nextTimer }), "timer", session.timer ? `${session.timer}s` : ""),
      chip("grid", "격자", session.hasGrid, () => set({ hasGrid: !session.hasGrid }), "grid"),
      chip("face", "얼굴 필터", session.isMasking, () => { session.isMasking = !session.isMasking; session.isFraming = false; buildControls(); }, "face"),
    );
    if (session.isVideo) options.append(chip(session.hasSound ? "sound" : "mute", session.hasSound ? "소리 켬" : "소리 끔", session.hasSound, () => set({ hasSound: !session.hasSound }), "sound"));
    if (isBooth()) options.append(ar);

    const main = element("div", "studio-shutter-row");
    const pick = element("label", "studio-key studio-key--round");
    pick.title = "사진 고르기";
    const input = element("input", "px-sr-only");
    input.type = "file";
    input.accept = "image/*";
    input.setAttribute("aria-label", "사진 고르기");
    input.multiple = isBooth();
    input.addEventListener("change", () => usePhotos([...input.files]));
    pick.append(createIcon("gallery"), input);
    // 동영상에는 앨범에서 고를 것이 없습니다.
    if (session.isVideo) pick.style.visibility = "hidden";
    const shutter = button("", session.isVideo ? record : shoot, "studio-shutter");
    shutter.classList.toggle("studio-shutter--video", session.isVideo);
    shutter.dataset.key = "shutter";
    shutter.disabled = session.camera !== "on";
    const flip = iconButton("flip", "앞뒤 전환", flipCamera, "studio-key studio-key--round");
    flip.dataset.key = "flip-camera";
    flip.disabled = session.camera !== "on";
    const side = element("div", "studio-side");
    side.append(flip, pick);
    main.append(createDial(), shutter, side);
    const choices = session.isMasking ? [createFacePicker(session.face, pickFace)] : session.isFraming ? [createFramePicker({
      selected: session.frame, group: session.frameGroup, layout: session.layout, heroes: getHeroes(), onGroup: changeFrameGroup, onPick: pickFrame,
    })] : [createFigureRow()];
    return [options, ...choices, main];
  }

  const getShootMode = () => (session.isVideo ? "video" : isBooth() ? "booth" : "single");

  // 모드 다이얼입니다. 고른 그림이 위쪽 표시에 오도록 가까운 쪽으로 돌아갑니다.
  function createDial() {
    const mode = getShootMode();
    const target = -SHOOT_MODES.findIndex(({ id }) => id === mode) * DIAL_STEP;
    const from = session.dialAngle ?? target;
    const to = from + ((((target - from) % 360) + 540) % 360) - 180;
    session.dialAngle = to;
    const dial = element("div", "studio-dial");
    dial.setAttribute("role", "group");
    dial.setAttribute("aria-label", "촬영 방식");
    const wheel = element("div", "studio-dial__wheel");
    wheel.style.rotate = `${to}deg`;
    const timing = { duration: 320, easing: "steps(8)" };
    const isTurning = from !== to && !isMotionReduced();
    SHOOT_MODES.forEach(({ id, label, icon }, i) => {
      const item = iconButton(icon, label, () => changeShootMode(id), "studio-mode");
      item.dataset.key = `mode-${id}`;
      item.setAttribute("aria-pressed", String(id === mode));
      item.style.setProperty("--angle", `${i * DIAL_STEP}deg`);
      // 다이얼이 돌아도 그림은 바로 서 있습니다.
      const upright = (angle) => `${-angle - i * DIAL_STEP}deg`;
      item.firstChild.style.rotate = upright(to);
      if (isTurning) item.firstChild.animate([{ rotate: upright(from) }, { rotate: upright(to) }], timing);
      wheel.append(item);
    });
    if (isTurning) wheel.animate([{ rotate: `${from}deg` }, { rotate: `${to}deg` }], timing);
    dial.append(wheel);
    return dial;
  }

  function changeShootMode(id) {
    const isVideo = id === "video";
    if (isVideo && !getClipType()) {
      setStatus("이 브라우저에서는 동영상을 찍을 수 없어요. 브라우저를 최신으로 바꿔 보세요.");
      return;
    }
    if (isVideo !== session.isVideo) [session.ratio, session.otherRatio] = [session.otherRatio, session.ratio];
    if (!isVideo) {
      closeCamera(session.mic);
      session.mic = null;
    }
    const wasBooth = isBooth();
    Object.assign(session, { isVideo, layout: id === "booth" ? session.boothLayout : "single", status: "" });
    if (wasBooth !== isBooth()) {
      [session.frame, session.otherFrame] = [session.otherFrame, session.frame];
      session.isFraming = isBooth();
      session.isMasking = false;
      session.frameGroup = getFrame(session.frame).group || "booth";
    }
    guideBooth();
    build();
  }

  // 포토부스 프레임에서는 꿈돌이가 프레임 안에 서므로 바닥에 세우는 AR 을 끕니다.
  function guideBooth() {
    if (!isInFrame()) return;
    stopAr();
    session.status = "캐릭터 옆에 서 보세요. 컷마다 3초를 세고 찍어요.";
  }

  function changeFrameGroup(group) {
    session.frameGroup = group;
    buildControls();
  }

  // 촬영 전에 고른 프레임입니다. 한 장과 동영상에서는 표정도 프레임을 따라갑니다.
  function pickFrame({ id, emotion }) {
    session.frame = id;
    if (emotion && !isBooth()) {
      session.cast = session.cast.map((item) => (item.isEmotionPicked ? item : { ...item, emotion }));
    }
    setStatus(isBooth() && id !== "none" ? "이 프레임은 다 찍은 뒤 사진에 둘러요." : "");
    guideBooth();
    setStatus(session.status);
    buildControls();
  }

  function createClipControls() {
    const actions = element("div", "studio-actions");
    actions.append(
      iconButton("retake", "다시 찍기", () => leave(retake), "studio-key"),
      iconButton("share", "공유", () => finishClip(true), "studio-key"),
      iconButton("save", "저장", () => finishClip(false), "studio-key studio-key--main"),
    );
    return [actions];
  }

  function createCastRow() {
    const row = element("div", "studio-row");
    row.dataset.scroll = "cast";
    getItems().filter((item) => item.type === "character").sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true })).forEach((item) => {
      const chip = button("", () => selectItem(item.id), "studio-face");
      chip.setAttribute("aria-label", item.name);
      chip.title = item.name;
      const canvas = element("canvas");
      canvas.width = 96;
      canvas.height = 96;
      drawCharacter(canvas.getContext("2d"), { ...item, emotion: "idle" }, -14, -8, 124);
      chip.append(canvas);
      chip.dataset.key = item.id;
      chip.setAttribute("aria-pressed", String(item.id === session.selectedId));
      row.append(chip);
    });
    if (getRoom() > 0) {
      const add = iconButton("add", "꿈돌이 더하기", openPicker, "studio-face studio-face--add");
      add.dataset.key = "add-cast";
      row.append(add);
    }
    return row;
  }

  // 액정을 크게 쓰도록 꿈돌이와 표정을 한 줄에 둡니다.
  function createFigureRow() {
    const row = createCastRow();
    row.classList.add("studio-figures");
    row.append(element("span", "studio-divider"));
    const choices = isInFrame() ? element("p", "studio-hint", "여기서 고른 꿈돌이가 프레임 곳곳에 나와요.") : createEmotions();
    if (choices.classList.contains("studio-row")) row.append(...choices.children);
    else row.append(choices);
    return row;
  }

  function createEmotions() {
    const item = getSelected();
    if (item?.type !== "character") return element("p", "studio-hint", "표정을 바꿀 꿈돌이를 골라 주세요.");
    if (!canChangeEmotion(item.ref)) return element("p", "studio-hint", "이 꿈돌이는 아직 표정을 바꿀 수 없어요.");
    return emotionRow(PHOTO_EMOTIONS, item, pickEmotion);
  }

  function createEditControls() {
    const panel = createPanel(session.tool, {
      doc: getDoc(), item: getSelected(), cell: session.cell || 0, message,
      change, changeCell, patchSelected, addItem, removeItem, rebuild: buildControls,
      castRow: createCastRow, emotions: createEmotions, pickFace, frameGroup: session.frameGroup, changeFrameGroup,
    });
    const tabs = createToolTabs(session.tool, (tool) => { session.tool = tool; drawEdit(); buildControls(); });
    const actions = element("div", "studio-actions");
    actions.append(
      iconButton("retake", "다시 찍기", () => leave(retake), "studio-key"),
      iconButton("share", "공유", () => finish(true), "studio-key"),
      iconButton("save", "저장", () => finish(false), "studio-key studio-key--main"),
    );
    return [panel, tabs, actions];
  }

  function syncEditControls() {
    if (session.mode !== "edit") return;
    root.querySelectorAll("[data-history]").forEach((item) => { item.disabled = !session.history[item.dataset.history]; });
    // 손가락으로 바꾼 크기와 기울기를 슬라이더에도 보여 줍니다.
    root.querySelectorAll("input[data-read]").forEach((input) => {
      if (document.activeElement === input && input.matches(":active")) return;
      const value = readSlider(input.dataset.read);
      if (value !== null) input.value = String(value);
    });
    const line = root.querySelector(".studio-status");
    if (line) line.textContent = session.status;
  }

  function readSlider(name) {
    const item = getSelected();
    if (name === "size" && item) return Math.round(item.size * 1000);
    if (name === "rotation" && item) return Math.round((item.rotation * 180) / Math.PI);
    if (name === "zoom") return Math.round(getDoc().cells[session.cell || 0].zoom * 100);
    return null;
  }

  // 셀 동안에는 셔터(멈추기)만, 녹화하는 동안에는 셔터와 표정·프레임만 누를 수 있습니다.
  function lockControls() {
    if (session.mode !== "camera") return;
    const isCounting = Boolean(session.countdown);
    const isBusy = isCounting || Boolean(session.recording);
    root.querySelectorAll(".studio-options, .studio-dial, .studio-side, .studio-face--add").forEach((node) => { node.inert = isBusy; });
    root.querySelectorAll(".studio-controls > :not(.studio-options, .studio-shutter-row)").forEach((node) => { node.inert = isCounting; });
  }

  function syncCountdown() {
    const count = root.querySelector(".studio-count");
    if (!count) return;
    const { countdown } = session;
    count.hidden = !countdown;
    root.querySelector(".studio-controls").classList.toggle("is-counting", Boolean(countdown));
    lockControls();
    syncDisplay();
    const label = session.isVideo ? "동영상 찍기" : "촬영";
    root.querySelector(".studio-shutter")?.setAttribute("aria-label", countdown || session.recording ? "촬영 멈추기" : label);
    if (!countdown) return;
    count.replaceChildren(element("strong", "", countdown.left ? String(countdown.left) : ""));
    if (countdown.cut) count.append(element("span", "", `${countdown.cut} / ${getCellRects(session).length}`));
  }

  return { open, close, requestClose, isOpen: () => Boolean(session), addCharacters, getRoom };
}
