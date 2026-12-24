// 꿈돌이를 도트 단위로 움직이고 표정을 그리는 파일입니다.
//
// GIF 를 감정마다 만들지 않습니다. 눈을 지운 그림 한 장(assets/ggumdori/face)에
// 눈·입·자세·기호를 그때그때 그리므로, 모든 캐릭터가 같은 코드로 감정을 표현하고 누르는 즉시 반응합니다.
// 꿈돌이와 몸이 다른 꿈씨패밀리는 family-figures.js 의 자리표를 따릅니다.
import { FAMILY_FIGURES } from "./family-figures.js";
import { COVER_ATTRIBUTES, isSceneCovered } from "./scene-cover.js";

// 그림 한 변의 도트 수입니다.
const SIZE = 128;
// 머리와 몸이 만나는 줄입니다. 이 위쪽을 내리면 숨쉬기, 더 내리면 착지할 때의 눌림이 됩니다.
const NECK = 80;
// 발바닥이 닿는 줄입니다.
const FEET = 114;
// 두 눈·입·볼의 중심과 두 발의 [왼쪽 끝, 너비]입니다. 모든 도감 꿈돌이가 같은 자리를 씁니다.
const EYES = [[57, 62], [70, 62]];
const MOUTH = [64, 72];
const CHEEKS = [[45, 69], [82, 69]];
const SOLES = [[42, 22], [64, 22]];
// 한 장면을 그리는 간격입니다. 도트 그림은 초당 12장이면 충분합니다.
const FRAME_MS = 1000 / 12;
// 잠든 꿈돌이를 다시 그리는 간격입니다.
const SLEEP_FRAME_MS = 500;

// 색은 공식 꿈돌이 그림에서 골랐습니다. scripts/build_ggumdori_faces.py 의 색과 같습니다.
const SKIN = { base: "#ffc897", shade: "#ffae7d", line: "#94564c", blush: "#ff8a86" };
const GGUMDORI_FIGURE = { eyes: EYES, mouth: MOUTH, cheeks: CHEEKS, soles: SOLES, neck: NECK, skin: SKIN };
const COLORS = {
  "#": "#33262e", l: "#6d4d5c", w: "#ffffff", k: "#7a5672", r: "#ff7f9c", p: "#ffb3c4", m: "#b8505f", t: "#ff9aa8",
  b: "#8dbdf0", c: "#d3eaff", y: "#ffe58a", s: SKIN.base, h: SKIN.shade, g: "#8f7fd6", v: "#a99be6", n: SKIN.line,
};

// 공식 그림의 얼굴은 길쭉한 눈과 넓은 볼이 전부입니다. 표정도 이 두 가지를 크게 바꾸고 입은 작게 둡니다.
const EYE_ART = {
  open: [".###.", "#ww##", "#ww##", "#w###", "#####", "#####", "#####", "#####", "##ll#", "#lll#", ".###."],
  happy: ["..###..", ".#####.", "##...##", "#.....#"],
  closed: ["#.....#", "##...##", ".#####."],
  sparkle: [".#####.", "#ww####", "#www###", "#www##w", "#ww####", "#######", "####w##", "###www#", "#l##w##", "#lll###", ".#####."],
  wide: [".#####.", "#ww####", "#www###", "#ww####", "#######", "#######", "#######", "#####w#", "#lll###", ".#####."],
  sad: [".###.", "#ww##", "#ww##", "#####", "#####", "##w##", "#lww#", ".###."],
  glasses: ["###########", "#wwl#######", "#wl########", "#l#########", ".#########.", "..#######.."],
};

const MOUTH_ART = {
  smile: ["#...#", ".###."],
  cat: ["#..#..#", ".##.##."],
  laugh: ["#######", "#mmmmm#", "#mtttm#", ".#ttt#.", "..###.."],
  o: [".##.", "#mm#", "#mm#", ".##."],
  frown: [".###.", "#...#"],
  smirk: ["#....#", ".####."],
};

const BROW_ART = [["...nn", ".nn..", "n...."], ["nn...", "..nn.", "....n"]];
// 두 눈썹을 맞바꾸면 안쪽이 내려간 화난 눈썹이 됩니다.
const ANGRY_BROW_ART = [BROW_ART[1], BROW_ART[0]];

// 볼을 감싸는 손입니다. (s 살색, h 그늘, n 선)
const PAW_ART = ["...nnnnn...", ".nnsssssnn.", ".nsssssssn.", "nsssssssssn", "nsssssssssn", "nhsssssssnn", ".nhhsssshn.", "..nnhhhnn..", "....nnn...."];

// 캐릭터 둘레에 띄우는 기호입니다. 작은 화면에서도 읽히게 두 배로 그립니다.
const MARK_ART = {
  heart: [".kk.kk.", "krpkrrk", "kprrrrk", "krrrrrk", ".krrrk.", "..krk..", "...k..."],
  spark: ["...k...", "..kyk..", ".kyyyk.", "kyywyyk", ".kyyyk.", "..kyk..", "...k..."],
  note: ["..kkkkk", "..kgvgk", "..kgkgk", "kkkgkgk", "kggkggk", "kvgkvgk", ".kk.kk."],
  bang: [".kkk.", "krrrk", "krrrk", "krrrk", ".krk.", ".kkk.", "krrrk", ".kkk."],
  zzz: ["kkkkkkk", "kvvvvvk", "kkkkvvk", "..kvvk.", ".kvvk..", "kvvkkkk", "kvvvvvk", "kkkkkkk"],
  tear: ["..k..", ".kck.", "kcbbk", "kbbbk", ".kkk."],
  question: [".kkkkk.", "kyyyyyk", "kykkkyk", ".k.kyyk", "..kyyk.", "..kyk..", "...k...", "..kyk..", "...k..."],
  bulb: ["..kkk..", ".kyyyk.", "kywyyyk", "kwyyyyk", "kyyyyyk", ".kyyyk.", "..kkk..", "..kbk..", "..kkk.."],
  huff: ["..kk.kk..", "..krkrk..", "kkkrkrkkk", "krrrkrrrk", "kkkk.kkkk", "krrrkrrrk", "kkkrkrkkk", "..krkrk..", "..kk.kk.."],
};

const wave = (t, period) => Math.sin((t / period) * Math.PI * 2);
const cycle = (t, period) => (t % period) / period;

/**
 * 감정별 움직임입니다. t(ms)를 받아 그 순간의 눈·입·자세·기호를 돌려줍니다.
 *   squash 머리 눌림 · lift 높이 · lean 기울기 · step 발 들기(-1 왼발, 1 오른발) — 모두 도트 수
 *   blush 볼을 더 붉게 · paws 두 손으로 볼 감싸기 · brows 처진 눈썹("angry" 면 치켜올린 눈썹)
 *   eye 를 [왼쪽, 오른쪽]으로 적으면 두 눈을 다르게 그림
 *   hands 든 손의 자리 [왼손, 오른손] — [몸 가운데에서 바깥으로 나간 거리, 높이], 들지 않은 손은 null
 *   turn 좌우 폭(1 정면, 0 옆, -1 뒤집힘) — 빙글 도는 동작 · tall 키 늘림(1 그대로)
 */
const EMOTIONS = {
  idle: (t) => ({ eye: "open", squash: wave(t, 1700) > 0 ? 1 : 0 }),
  walk: (t) => {
    const phase = Math.floor(cycle(t, 600) * 4);
    // 발을 들 때 몸이 살짝 뜨고 디딜 때 눌려, 지도처럼 작게 그려도 걷는 것이 보입니다.
    return { eye: "open", step: [-1, 0, 1, 0][phase], lean: [-3, 0, 3, 0][phase], lift: phase % 2 ? 0 : 3, squash: phase % 2 ? 2 : 0 };
  },
  // 손에 들려 있는 동안 발을 버둥거립니다.
  held: (t) => ({
    eye: "wide", mouth: "o", lean: wave(t, 700) * 3, step: Math.floor(cycle(t, 360) * 2) ? 1 : -1,
  }),
  happy: (t) => {
    const hop = Math.abs(wave(t, 1000));
    return {
      eye: "happy", mouth: "laugh", blush: true, lift: hop * 8, squash: hop < 0.2 ? 3 : 0,
      marks: cycle(t, 1000) < 0.5 ? [["spark", 14, 42], ["spark", 114, 60]] : [["spark", 18, 64], ["spark", 112, 38]],
    };
  },
  love: (t) => ({
    eye: cycle(t, 2800) < 0.3 ? "sparkle" : "happy", mouth: "cat", blush: true, paws: true,
    lean: wave(t, 1400) * 3, squash: wave(t, 700) > 0 ? 1 : 0,
    marks: [["heart", 113, 66 - cycle(t, 1400) * 48], ["heart", 14, 66 - cycle(t + 700, 1400) * 48]],
  }),
  surprised: (t) => ({
    eye: "wide", mouth: "o", lift: t < 320 ? Math.sin((t / 320) * Math.PI) * 9 : 0, squash: t > 320 && t < 440 ? 3 : 0,
    marks: [["bang", 112, 28 - (t < 320 ? 4 : 0)]],
  }),
  sleepy: (t) => ({
    eye: "closed", mouth: wave(t, 2600) > 0.3 ? "o" : "", blush: true, squash: 1.5 + wave(t, 2600) * 1.4,
    marks: [["zzz", 98 + cycle(t, 2600) * 10, 46 - cycle(t, 2600) * 20], ["zzz", 98 + cycle(t + 1300, 2600) * 10, 46 - cycle(t + 1300, 2600) * 20]],
  }),
  sad: (t) => ({
    eye: "sad", mouth: "frown", brows: true, squash: 2 + (wave(t, 900) > 0 ? 1 : 0),
    marks: cycle(t, 1300) < 0.75 ? [["tear", 45, 72 + cycle(t, 1300) * 22]] : [],
  }),
  excited: (t) => {
    const swing = wave(t, 800);
    return {
      eye: "sparkle", mouth: "laugh", blush: true, lean: swing * 5, lift: Math.abs(swing) * 5, step: swing > 0.5 ? -1 : swing < -0.5 ? 1 : 0,
      marks: [["note", swing > 0 ? 13 : 113, 52 - cycle(t, 400) * 16]],
    };
  },
  wink: (t) => ({
    eye: ["open", "happy"], mouth: "laugh", blush: true, lean: 4 + wave(t, 1600) * 2, squash: wave(t, 800) > 0 ? 1 : 0,
    marks: [["spark", 114, 44 + wave(t, 800) * 3]],
  }),
  cool: (t) => ({
    eye: "glasses", mouth: "smirk", lean: wave(t, 2000) * 3, squash: wave(t, 1000) > 0 ? 1 : 0,
    marks: cycle(t, 2000) < 0.6 ? [["spark", 112, 36]] : [],
  }),
  angry: (t) => ({
    eye: "open", mouth: "frown", brows: "angry", blush: true, squash: wave(t, 500) > 0 ? 2 : 0,
    marks: [["huff", 108, 32 + wave(t, 500) * 2]],
  }),
  wave: (t) => ({
    eye: cycle(t, 1100) < 0.6 ? "open" : "happy", mouth: "laugh", blush: true, lean: -2, squash: wave(t, 700) > 0 ? 1 : 0,
    hands: [null, [39 + wave(t, 420) * 4, 64 - Math.abs(wave(t, 420)) * 2]],
  }),
  cheer: (t) => {
    const hop = Math.abs(wave(t, 800));
    return {
      eye: "happy", mouth: "laugh", blush: true, lift: hop * 10, squash: hop < 0.2 ? 3 : 0, hands: [[38, 62 - hop * 4], [38, 62 - hop * 4]],
      marks: [["spark", 12, 40 + hop * 6], ["spark", 116, 40 + hop * 6]],
    };
  },
  // 좌우로 몸을 흔들며 손을 번갈아 듭니다.
  dance: (t) => {
    const swing = wave(t, 960);
    const up = [38, 62];
    return {
      eye: "happy", mouth: "laugh", blush: true, lean: swing * 8, lift: Math.abs(wave(t, 480)) * 4, step: swing > 0.3 ? -1 : swing < -0.3 ? 1 : 0,
      hands: swing > 0 ? [null, up] : [up, null], marks: [["note", swing > 0 ? 13 : 115, 58 - cycle(t, 480) * 18]],
    };
  },
  // 허리를 빠르게 흔들며 낮아졌다 높아집니다.
  twist: (t) => ({
    eye: "sparkle", mouth: "cat", blush: true, lean: wave(t, 420) * 5, step: wave(t, 420) > 0 ? 1 : -1, squash: 2 + wave(t, 1680) * 3,
    marks: [["note", 13, 60 - cycle(t, 840) * 22], ["note", 115, 60 - cycle(t + 420, 840) * 22]],
  }),
  spin: (t) => ({
    eye: "happy", mouth: "laugh", blush: true, turn: Math.cos((t / 720) * Math.PI * 2), lift: 3 + Math.abs(wave(t, 720)) * 4,
    marks: [["spark", 16 + cycle(t, 720) * 96, 34], ["spark", 112 - cycle(t, 720) * 96, 92]],
  }),
  sing: (t) => ({
    eye: "happy", mouth: cycle(t, 600) < 0.5 ? "laugh" : "o", blush: true, lean: wave(t, 1800) * 4, squash: cycle(t, 600) < 0.5 ? 0 : 1,
    marks: [["note", 13 + wave(t, 1200) * 3, 66 - cycle(t, 1800) * 44], ["note", 115 + wave(t, 1200) * 3, 66 - cycle(t + 900, 1800) * 44]],
  }),
  // 갸웃거리다가 답이 떠오릅니다.
  think: (t) => (t < 1900
    ? { eye: "open", lean: 4 + wave(t, 1900) * 2, marks: [["question", 112, 34 + wave(t, 900) * 2]] }
    : { eye: "sparkle", mouth: "laugh", blush: true, lift: t < 2200 ? Math.sin(((t - 1900) / 300) * Math.PI) * 7 : 0, marks: [["bulb", 112, 30]] }),
  stretch: (t) => (t < 1500
    ? { eye: "closed", mouth: "o", tall: 1 + Math.sin((t / 1500) * Math.PI) * 0.1, hands: [[36, 62], [36, 62]] }
    : { eye: "happy", mouth: "smile", blush: true, squash: t < 1650 ? 3 : 0 }),
  // 눈을 감고 살짝 떠오릅니다.
  float: (t) => ({
    eye: "closed", mouth: "smile", blush: true, lift: Math.min(1, t / 500) * (8 + wave(t, 1800) * 3),
    marks: [["spark", 14, 54 + wave(t, 1800) * 10], ["spark", 114, 54 - wave(t, 1800) * 10]],
  }),
  // 물기를 털듯 온몸을 부르르 텁니다.
  shake: (t) => (t < 1000
    ? { eye: "closed", mouth: "cat", lean: Math.floor(cycle(t, 170) * 2) ? 5 : -5, marks: [["tear", 20, 60 - cycle(t, 340) * 20], ["tear", 108, 60 - cycle(t, 340) * 20]] }
    : { eye: "happy", mouth: "laugh", blush: true, squash: wave(t, 300) > 0 ? 1 : 0 }),
  giggle: (t) => ({
    eye: "happy", mouth: "cat", blush: true, paws: true, squash: Math.floor(cycle(t, 260) * 2) ? 2 : 0, lean: wave(t, 1300) * 2,
  }),
};

/**
 * 사진에서 고를 수 있는 표정과 이름입니다. at 은 멈춘 사진에 쓸 순간(ms)으로, 자세가 가장 잘 드러나는 때입니다.
 */
export const PHOTO_EMOTIONS = [
  { id: "idle", label: "기본", at: 0 },
  { id: "happy", label: "신나요", at: 250 },
  { id: "love", label: "설레요", at: 420 },
  { id: "excited", label: "흥겨워요", at: 210 },
  { id: "dance", label: "춤춰요", at: 240 },
  { id: "cheer", label: "만세", at: 200 },
  { id: "spin", label: "빙글빙글", at: 0 },
  { id: "wave", label: "인사해요", at: 105 },
  { id: "wink", label: "찡긋", at: 200 },
  { id: "cool", label: "멋져요", at: 100 },
  { id: "surprised", label: "놀랐어요", at: 160 },
  { id: "angry", label: "삐졌어요", at: 300 },
  { id: "sleepy", label: "졸려요", at: 900 },
  { id: "sad", label: "슬퍼요", at: 500 },
];

// 반응으로 재생하는 감정과 한 번 재생할 길이(ms)입니다.
export const REACTIONS = {
  happy: 2000, love: 2800, surprised: 1500, excited: 2400, sad: 2600, sleepy: 5200,
  wink: 2200, cool: 2600, angry: 2200, wave: 2300, cheer: 2400, dance: 3840, twist: 3360, spin: 2160, sing: 3600, think: 3400,
  stretch: 2300, float: 3800, shake: 1700, giggle: 2100,
};

/**
 * 입력: 꿈돌이 이미지 경로.
 * 출력: 표정을 그릴 바탕 그림 경로. 지원하지 않는 옛 그림이면 빈 문자열.
 * 역할: 도감 이미지 이름을 눈 없는 바탕 그림 이름으로 바꾼다.
 * 호출 예시: getFaceRef("/assets/ggumdori/bread_lv1_128.png")
 */
export function getFaceRef(ref) {
  const match = String(ref || "").match(/\/(default-1|[a-z]+_lv\d|family_[a-z]+(?:_[a-z]+)?)(?:_\d+)?\.(?:png|gif|svg)(?:\?.*)?$/i);
  return match ? `/assets/ggumdori/face/${match[1]}.png` : "";
}

const faceCache = new Map();

// 바탕 그림 경로에 맞는 눈·입·볼·발 자리와 살색입니다.
function getFigure(ref) {
  const name = ref.match(/([^/]+)\.png$/)?.[1];
  // 옷을 갈아입은 꿈씨패밀리(family_kkumsuni_bread)도 몸은 같습니다.
  const member = name?.match(/^family_[a-z]+/)?.[0];
  return { ...GGUMDORI_FIGURE, ...FAMILY_FIGURES[member || name] };
}

function loadFace(ref) {
  if (!faceCache.has(ref)) {
    faceCache.set(ref, new Promise((resolve, reject) => {
      const image = new Image();
      const figure = getFigure(ref);
      image.onload = () => resolve({ image, figure, hasMouth: hasFreeMouth(image, figure.mouth), hasArms: hasBareArms(image) });
      image.onerror = () => { faceCache.delete(ref); reject(new Error(ref)); };
      image.src = ref;
    }));
  }
  return faceCache.get(ref);
}

// 빵이나 수염처럼 입 자리에 다른 그림이 있는 꿈돌이는 입을 그리지 않습니다.
function hasFreeMouth(image, mouth) {
  const canvas = document.createElement("canvas");
  canvas.width = 10;
  canvas.height = 6;
  const context = canvas.getContext("2d");
  context.drawImage(image, mouth[0] - 5, mouth[1] - 3, 10, 6, 0, 0, 10, 6);
  const { data } = context.getImageData(0, 0, 10, 6);
  let same = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === data[0] && data[i + 1] === data[1] && data[i + 2] === data[2]) same += 1;
  }
  return same >= 54;
}

// 두 팔이 비어 있고 옷도 입지 않은 꿈돌이만 손을 볼로 올립니다. 소품을 들고 있으면 팔이 셋이 되기 때문입니다.
function hasBareArms(image) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  const at = (x, y) => [...context.getImageData(x, y, 1, 1).data];
  const skin = at(64, 78);
  const isSkin = ([r, g, b, a]) => a > 0 && Math.abs(r - skin[0]) + Math.abs(g - skin[1]) + Math.abs(b - skin[2]) < 90;
  return [[43, 90], [43, 95], [85, 90], [85, 95]].every(([x, y]) => isSkin(at(x, y)))
    && [[35, 92], [35, 98], [93, 92], [93, 98]].every(([x, y]) => at(x, y)[3] === 0);
}

// 팔을 몸 옆에서 지우고 두 손을 볼 아래에 그립니다.
function drawPaws(context, skin) {
  const colors = { ...COLORS, s: skin.base, h: skin.shade, n: skin.line };
  context.clearRect(34, 83, 17, 18);
  context.clearRect(78, 83, 17, 18);
  context.fillStyle = skin.line;
  context.fillRect(50, 83, 1, 17);
  context.fillRect(78, 83, 1, 17);
  drawArt(context, PAW_ART, 46, 76, 1, colors);
  drawArt(context, PAW_ART.map((row) => [...row].reverse().join("")), 82, 76, 1, colors);
}

// 든 팔을 그립니다. 원래 팔을 지우고 몸 뒤로 새 팔을 뻗으므로 머리나 볼을 가리지 않습니다.
function drawHands(context, hands, skin) {
  hands.forEach((hand, index) => {
    if (!hand) return;
    const side = index ? 1 : -1;
    context.clearRect(index ? 78 : 34, 83, 17, 18);
    context.fillStyle = skin.line;
    context.fillRect(index ? 78 : 50, 83, 1, 17);
    const from = [64 + side * 17, 88];
    const to = [64 + side * hand[0], hand[1]];
    context.save();
    context.globalCompositeOperation = "destination-over";
    [[skin.base, 4], [skin.line, 5]].forEach(([color, radius]) => {
      context.fillStyle = color;
      for (let i = 0; i <= 12; i += 1) {
        const x = Math.round(from[0] + ((to[0] - from[0]) * i) / 12);
        const y = Math.round(from[1] + ((to[1] - from[1]) * i) / 12);
        for (let dy = -radius; dy <= radius; dy += 1) {
          const half = Math.round(Math.sqrt(radius * radius - dy * dy));
          context.fillRect(x - half, y + dy, half * 2 + 1, 1);
        }
      }
    });
    context.restore();
  });
}

function drawArt(context, rows, centerX, centerY, scale = 1, colors = COLORS) {
  const left = Math.round(centerX - (rows[0].length * scale) / 2);
  const top = Math.round(centerY - (rows.length * scale) / 2);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] !== ".") {
        context.fillStyle = colors[row[x]];
        context.fillRect(left + x * scale, top + y * scale, scale, scale);
      }
    }
  });
}

// 얼굴을 작업판(paint)에 완성한 뒤 자세를 적용해 context 에 그립니다. 두 판 모두 SIZE x SIZE 입니다.
function paintPose(context, paint, face, pose, eye, facing, gaze) {
  const buffer = paint.canvas;
  const { eyes, mouth, cheeks, soles, neck, skin } = face.figure;
  paint.clearRect(0, 0, SIZE, SIZE);
  paint.drawImage(face.image, 0, 0);
  const look = eye === "open" || eye === "wide" ? gaze : [0, 0];
  eyes.forEach(([x, y], i) => drawArt(paint, EYE_ART[Array.isArray(eye) ? eye[i % 2] : eye], x + look[0] * facing, y + look[1]));
  if (eye === "glasses") {
    // 두 알 사이를 잇는 안경다리입니다.
    for (let i = 0; i + 1 < eyes.length; i += 2) {
      paint.fillStyle = COLORS["#"];
      paint.fillRect(eyes[i][0], eyes[i][1] - 3, eyes[i + 1][0] - eyes[i][0], 2);
    }
  }
  if (pose.blush) {
    cheeks.forEach(([x, y]) => {
      paint.fillStyle = skin.blush;
      paint.fillRect(x - 5, y - 2, 11, 5);
      paint.fillRect(x - 3, y - 3, 7, 7);
      paint.fillStyle = COLORS.p;
      paint.fillRect(x - 3, y - 2, 2, 1);
    });
  }
  if (pose.brows) eyes.forEach(([x, y], i) => drawArt(paint, (pose.brows === "angry" ? ANGRY_BROW_ART : BROW_ART)[i % 2], x + (i % 2 ? 1 : -1), y - 9));
  if (pose.mouth && face.hasMouth) drawArt(paint, MOUTH_ART[pose.mouth], ...mouth);

  if (pose.paws && face.hasArms) drawPaws(paint, skin);
  if (pose.hands && face.hasArms) drawHands(paint, pose.hands, skin);

  if (pose.step) {
    // 한쪽 발을 두 칸 듭니다.
    const [x, width] = soles[pose.step < 0 ? 0 : 1];
    const foot = paint.getImageData(x, 104, width, 14);
    paint.clearRect(x, 112, width, 6);
    paint.putImageData(foot, x, 102);
  }

  const squash = Math.round(pose.squash);
  const lift = Math.round(pose.lift);
  // 기울기가 같은 줄끼리 묶어 옮깁니다. 발바닥은 제자리에 둡니다.
  const shiftAt = (y) => Math.round(((FEET - y) / FEET) * pose.lean);
  const drawRows = (start, end, drop) => {
    let from = start;
    for (let y = start + 1; y <= end; y += 1) {
      if (y === end || shiftAt(y) !== shiftAt(from)) {
        context.drawImage(buffer, 0, from, SIZE, y - from, shiftAt(from), from + drop - lift, SIZE, y - from);
        from = y;
      }
    }
  };
  // 도는 중에도 옆모습이 선 하나로 사라지지 않게 조금 남깁니다.
  const width = Math.sign(pose.turn || 1) * Math.max(0.16, Math.abs(pose.turn)) * facing;
  context.save();
  context.imageSmoothingEnabled = false;
  context.translate(SIZE / 2, FEET);
  context.scale(width, pose.tall);
  context.translate(-SIZE / 2, -FEET);
  // 눌린 머리가 몸 위를 덮도록 몸을 먼저 그립니다.
  drawRows(neck, SIZE, 0);
  drawRows(0, neck, squash);
  context.restore();
  pose.marks.forEach(([name, x, y]) => drawArt(context, MARK_ART[name], x, y, 2));
}

const REST_POSE = { squash: 0, lift: 0, lean: 0, step: 0, turn: 1, tall: 1, mouth: "", marks: [] };

/**
 * 입력: 꿈돌이 이미지 경로.
 * 출력: 표정을 그릴 준비가 된 바탕 그림. 지원하지 않는 옛 그림이면 null.
 * 역할: 사진처럼 요소 없이 그림만 필요한 곳에서 바탕 그림을 미리 받는다.
 * 호출 예시: const face = await loadGgumdoriFace("/assets/ggumdori/bread_lv1_128.png")
 */
export function loadGgumdoriFace(ref) {
  const faceRef = getFaceRef(ref);
  return faceRef ? loadFace(faceRef).catch(() => null) : Promise.resolve(null);
}

/** 꿈돌이 둘레에 띄우는 기호(heart·spark·note·bang·zzz·tear·question·bulb·huff) 하나를 그린다. */
export function drawMark(context, name, x, y, scale) {
  drawArt(context, MARK_ART[name], x, y, scale);
}

let poseBuffer = null;

/**
 * 입력: 128x128 캔버스의 context, loadGgumdoriFace 결과, 감정 이름, 감정이 시작된 뒤 지난 시간(ms), 보는 방향.
 * 출력: 없음.
 * 역할: 한 순간의 표정과 자세를 그린다. 같은 값이면 늘 같은 그림이라 미리보기와 저장한 사진이 같다.
 * 호출 예시: drawGgumdoriPose(context, face, "happy", 250)
 */
export function drawGgumdoriPose(context, face, emotion, time, facing = 1) {
  if (!poseBuffer) {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    poseBuffer = canvas.getContext("2d");
  }
  const pose = { ...REST_POSE, ...(EMOTIONS[emotion] || EMOTIONS.idle)(time) };
  context.clearRect(0, 0, SIZE, SIZE);
  paintPose(context, poseBuffer, face, pose, pose.eye, facing, [0, 0]);
}

/**
 * 입력: 표시용 canvas, { hasOutline 이면 둘레에 흰 테를 두름 }.
 * 출력: 꿈돌이 조작 객체(setFigure·play·lookAt·setStill·destroy).
 * 역할: 한 마리의 표정과 자세를 시간에 맞춰 그린다. 화면에 안 보이면 멈춘다.
 * 호출 예시: const sprite = createGgumdoriSprite(canvas); sprite.play("happy");
 */
export function createGgumdoriSprite(canvas, { hasOutline = false } = {}) {
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  // 눈·입을 얹은 얼굴을 먼저 완성한 뒤 자세를 적용하는 작업판입니다.
  const buffer = document.createElement("canvas");
  buffer.width = SIZE;
  buffer.height = SIZE;
  // 발자리를 자주 읽으므로 화소를 메모리에 두게 합니다.
  const paint = buffer.getContext("2d", { willReadFrequently: true });
  // 지도 위에서 잘 보이게 두르는 흰 테입니다. CSS 그림자는 장면마다 다시 계산되어 느리므로 직접 그립니다.
  const outline = hasOutline ? buffer.cloneNode().getContext("2d") : null;

  function drawOutline() {
    outline.globalCompositeOperation = "copy";
    outline.drawImage(canvas, 0, 0);
    outline.globalCompositeOperation = "source-in";
    outline.fillStyle = "#ffffff";
    outline.fillRect(0, 0, SIZE, SIZE);
    context.globalCompositeOperation = "destination-over";
    [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]].forEach(([x, y]) => context.drawImage(outline.canvas, x, y));
    context.globalCompositeOperation = "source-over";
  }

  let face = null;
  let faceRef = "";
  let base = "idle";
  let reaction = "";
  let startedAt = 0;
  let endsAt = 0;
  let isStill = false;
  // 화면에 붙지 않은 그림은 관찰자가 알려 주지 않으므로, 보인다는 소식을 받은 뒤에 움직입니다.
  let isVisible = false;
  let isDestroyed = false;
  let nextBlink = 2000;
  let gaze = [0, 0];
  let facing = 1;
  let lastDraw = 0;
  let request = 0;
  let sleepTimer = 0;

  function draw(now) {
    context.clearRect(0, 0, SIZE, SIZE);
    if (!face) return;
    if (reaction && now >= endsAt) {
      reaction = "";
      startedAt = now;
    }
    const time = isStill ? 0 : now - startedAt;
    const pose = { ...REST_POSE, ...EMOTIONS[reaction || base](time) };
    if (isStill) Object.assign(pose, { squash: 0, lift: 0, lean: 0, step: 0, turn: 1, tall: 1 });

    let { eye } = pose;
    if (eye === "open" && !isStill) {
      if (now > nextBlink + 130) nextBlink = now + 1800 + Math.random() * 3200;
      else if (now > nextBlink) eye = "closed";
    }
    paintPose(context, paint, face, pose, eye, facing, gaze);
    if (outline) drawOutline();
  }

  function tick(now) {
    request = 0;
    if (now - lastDraw >= FRAME_MS - 4) {
      lastDraw = now;
      draw(now);
    }
    schedule();
  }

  function schedule() {
    window.clearTimeout(sleepTimer);
    if (!request && isVisible && !isDestroyed && !document.hidden && !isStill && face && !isSceneCovered()) {
      // 잠든 동안에는 천천히 숨만 쉬므로 1초에 두 장이면 충분합니다. 배터리를 아낍니다.
      if (base === "sleepy" && !reaction && performance.now() - lastDraw < SLEEP_FRAME_MS) {
        sleepTimer = window.setTimeout(schedule, SLEEP_FRAME_MS);
        return;
      }
      request = window.requestAnimationFrame(tick);
    }
  }

  // 멈춘 상태에서도 바뀐 표정은 한 장 그려 줍니다.
  function refresh() {
    if (isStill) draw(performance.now());
    schedule();
  }

  const observer = new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    schedule();
  });
  observer.observe(canvas);
  document.addEventListener("visibilitychange", schedule);
  const coverObserver = new MutationObserver(schedule);
  coverObserver.observe(document.body, { attributes: true, attributeFilter: COVER_ATTRIBUTES });

  return {
    /** 그릴 꿈돌이를 바꾼다. 지원하지 않는 그림이면 false 를 돌려준다. */
    async setFigure(ref) {
      const nextRef = getFaceRef(ref);
      if (nextRef && nextRef === faceRef && face) return true;
      faceRef = nextRef;
      if (!nextRef) {
        face = null;
        return false;
      }
      try {
        const loaded = await loadFace(nextRef);
        // 그림을 받는 사이 화면에서 뺐으면 다시 그리기 시작하지 않습니다.
        if (faceRef === nextRef && !isDestroyed) {
          face = loaded;
          refresh();
        }
        return true;
      } catch (error) {
        face = null;
        return false;
      }
    },
    /** 감정을 한 번 재생하고 기본 동작으로 돌아간다. */
    play(name) {
      if (!REACTIONS[name]) return;
      reaction = name;
      startedAt = performance.now();
      endsAt = startedAt + REACTIONS[name];
      refresh();
      if (isStill) {
        window.setTimeout(() => { reaction = ""; refresh(); }, REACTIONS[name]);
      }
    },
    /** 재생 중인 감정을 바로 끝낸다. */
    stop() {
      reaction = "";
      refresh();
    },
    /** 반응이 없을 때의 동작(idle·walk·sleepy·held)을 정한다. */
    setBase(name) {
      if (base === name) return;
      base = name;
      startedAt = performance.now();
      refresh();
    },
    /** 걷는 방향(1 오른쪽, -1 왼쪽)으로 몸을 돌린다. */
    setFacing(direction) {
      if (facing === direction) return;
      facing = direction;
      refresh();
    },
    /** 화면 좌표 쪽으로 눈을 돌린다. */
    lookAt(clientX, clientY) {
      const box = canvas.getBoundingClientRect();
      const dx = clientX - (box.left + box.width / 2);
      const dy = clientY - (box.top + box.height / 2);
      gaze = [Math.abs(dx) < 24 ? 0 : Math.sign(dx) * 2, Math.abs(dy) < 40 ? 0 : Math.sign(dy)];
    },
    /** 모션 줄이기에서 움직임을 멈춘다. */
    setStill(value) {
      isStill = value;
      refresh();
    },
    destroy() {
      isDestroyed = true;
      observer.disconnect();
      coverObserver.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      window.cancelAnimationFrame(request);
      window.clearTimeout(sleepTimer);
      face = null;
    },
  };
}
