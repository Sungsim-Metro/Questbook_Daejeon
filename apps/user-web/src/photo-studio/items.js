// 사진 위에 올리는 꿈돌이·스티커·글자·날짜를 그립니다.
// 미리보기와 저장이 같은 함수를 쓰며, 모든 길이는 사진 너비에 비례합니다.
import { drawGgumdoriPose, drawMark, loadGgumdoriFace, PHOTO_EMOTIONS } from "../ggumdori-sprite.js";
import { getSprite } from "../minigames/art.js";

/** 고를 수 있는 스티커입니다. mark 는 꿈돌이 기호, sprite 는 미니 게임과 함께 쓰는 대전 그림입니다. */
export const STICKERS = [
  { id: "heart", label: "하트", mark: "heart" }, { id: "spark", label: "반짝", mark: "spark" },
  { id: "note", label: "음표", mark: "note" }, { id: "bang", label: "느낌표", mark: "bang" },
  { id: "tower", label: "한빛탑", sprite: "tower" }, { id: "soboro", label: "소보로빵", sprite: "soboro" },
  { id: "bridge", label: "엑스포다리", sprite: "bridge" }, { id: "bike", label: "타슈", sprite: "bike" },
  { id: "noodle", label: "칼국수", sprite: "noodle" }, { id: "dome", label: "국립중앙과학관", sprite: "dome" },
  { id: "station", label: "대전역", sprite: "station" }, { id: "spa", label: "유성온천", sprite: "spa" },
  { id: "forest", label: "장태산", sprite: "forest" }, { id: "lake", label: "대청호", sprite: "lake" },
  { id: "lion", label: "오월드", sprite: "lion" }, { id: "windmill", label: "대동하늘공원", sprite: "windmill" },
  { id: "croissant", label: "크루아상", sprite: "croissant" }, { id: "strawberry", label: "딸기 케이크", sprite: "strawberry" },
  { id: "cherry", label: "벚나무", sprite: "cherry" }, { id: "duck", label: "오리", sprite: "duck" },
  { id: "zzz", label: "쿨쿨", mark: "zzz" }, { id: "tear", label: "눈물", mark: "tear" }, { id: "huff", label: "버럭", mark: "huff" },
];

export const TEXT_COLORS = ["#ffffff", "#3f3358", "#ff7fa3", "#ffd84d", "#5aa9f0", "#4fb985"];
export const TEXT_STYLES = [
  { id: "outline", label: "테두리" }, { id: "bubble", label: "말풍선" }, { id: "plain", label: "글자만" },
];
export const DATE_STYLES = [
  { id: "film", label: "필름 날짜" }, { id: "line", label: "한 줄" }, { id: "stamp", label: "우체국 도장" }, { id: "calendar", label: "달력" },
];

const FONT = '"Galmuri11", "Noto Sans KR", sans-serif';
const DOT_SIZE = 128;
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

const pictures = new Map();
const poseCanvas = () => {
  const canvas = document.createElement("canvas");
  canvas.width = DOT_SIZE;
  canvas.height = DOT_SIZE;
  return canvas;
};
let sharedPose = null;

/**
 * 입력: 꿈돌이 이미지 경로, 표정을 그릴 수 없는 옛 그림을 받아 오는 함수.
 * 출력: 그릴 준비가 끝나는 Promise.
 * 역할: 꿈돌이 그림을 미리 받아 두어 그릴 때마다 기다리지 않게 한다.
 * 호출 예시: await loadCharacter(ref, setGgumdoriImageSource)
 */
export function loadCharacter(ref, setImageSource) {
  if (!pictures.has(ref)) {
    pictures.set(ref, { face: null, image: null, ready: null });
    const picture = pictures.get(ref);
    picture.ready = loadGgumdoriFace(ref).then((face) => {
      if (face) {
        picture.face = face;
        return undefined;
      }
      return new Promise((resolve) => {
        const image = new Image();
        image.addEventListener("load", () => { picture.image = image; resolve(); }, { once: true });
        setImageSource(image, ref);
      });
    });
  }
  return pictures.get(ref).ready;
}

/** 표정을 바꿀 수 있는 꿈돌이인지 알려준다. */
export const canChangeEmotion = (ref) => Boolean(pictures.get(ref)?.face);

/** 표정을 그릴 수 있는 캐릭터의 바탕 그림과 눈·목 자리입니다. 아직 받지 못했거나 옛 그림이면 null 입니다. */
export const getFace = (ref) => pictures.get(ref)?.face || null;

/** 캐릭터를 도트 한 칸이 1px 이 되게 그린다. 포토부스 프레임에 쓴다. */
export const drawPose = (context, ref, emotion, left, top, flip = false) =>
  drawCharacter(context, { ref, emotion, flip }, left, top, DOT_SIZE);

const getStillTime = (emotion) => PHOTO_EMOTIONS.find((item) => item.id === emotion)?.at || 0;

/** 표정 고르기 단추처럼 작은 칸에 꿈돌이 하나를 그린다. time 이 없으면 사진에 쓰는 순간을 그린다. */
export function drawCharacter(context, item, left, top, size, time = getStillTime(item.emotion)) {
  const picture = pictures.get(item.ref);
  if (!picture) return;
  context.imageSmoothingEnabled = false;
  if (picture.face) {
    sharedPose ||= poseCanvas().getContext("2d");
    drawGgumdoriPose(sharedPose, picture.face, item.emotion, time, item.flip ? -1 : 1);
    context.drawImage(sharedPose.canvas, left, top, size, size);
  } else if (picture.image) {
    context.save();
    if (item.flip) {
      context.translate(left * 2 + size, 0);
      context.scale(-1, 1);
    }
    context.drawImage(picture.image, left, top, size, size);
    context.restore();
  }
}

// 대전 명소 그림 한 변의 도트 수입니다. 음식 그림(48)과 달리 하늘까지 네모나게 칠해져 있습니다.
const PLACE_SIZE = 56;

function makeStamp(picture) {
  const [margin, hole] = [5, 4];
  const canvas = document.createElement("canvas");
  canvas.width = picture.width + margin * 2;
  canvas.height = canvas.width;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < canvas.width - hole; i += hole * 2) {
    context.clearRect(i, 0, hole, 2);
    context.clearRect(i, canvas.height - 2, hole, 2);
    context.clearRect(0, i, 2, hole);
    context.clearRect(canvas.width - 2, i, 2, hole);
  }
  context.drawImage(picture, margin, margin);
  return canvas;
}

function getStickerPicture(id) {
  const key = `sticker:${id}`;
  if (!pictures.has(key)) {
    const { mark, sprite } = STICKERS.find((item) => item.id === id) || STICKERS[0];
    let canvas;
    if (sprite) {
      canvas = getSprite(sprite);
      // 배경까지 그린 명소 그림은 우표 모양으로 두릅니다.
      if (canvas.width === PLACE_SIZE) canvas = makeStamp(canvas);
    } else {
      canvas = document.createElement("canvas");
      canvas.width = 22;
      canvas.height = 22;
      drawMark(canvas.getContext("2d"), mark, 11, 11, 2);
    }
    pictures.set(key, canvas);
  }
  return pictures.get(key);
}

/** 스티커 그림을 칸 안에 비율대로 그린다. */
export function drawSticker(context, id, left, top, size) {
  const picture = getStickerPicture(id);
  const scale = size / Math.max(picture.width, picture.height);
  const [width, height] = [picture.width * scale, picture.height * scale];
  context.imageSmoothingEnabled = false;
  context.drawImage(picture, left + (size - width) / 2, top + (size - height) / 2, width, height);
}

const setFont = (context, size, isBold = true) => {
  context.font = `${isBold ? 700 : 400} ${size}px ${FONT}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
};

const pad = (value) => String(value).padStart(2, "0");

/**
 * 입력: "YYYY-MM-DDTHH:mm" 날짜, 날짜 모양, 시간 표시 여부.
 * 출력: 사진에 찍을 글.
 * 역할: 모양에 맞는 표기로 바꾼다.
 * 호출 예시: formatDate("2026-12-23T09:30", "line", false) === "2026.12.23 WED"
 */
export function formatDate(value, style, hasTime) {
  const [day, time = ""] = value.split("T");
  const [year, month, date] = day.split("-");
  if (style === "film") return `'${year.slice(2)} ${month} ${date}${hasTime ? ` ${time}` : ""}`;
  const weekday = WEEKDAYS[new Date(Number(year), Number(month) - 1, Number(date)).getDay()];
  return `${year}.${month}.${date} ${hasTime ? time : weekday}`;
}

/** Date 를 날짜 입력칸과 같은 "YYYY-MM-DDTHH:mm" 으로 바꾼다. 기기의 시간대를 따른다. */
export const toDateValue = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

function drawTextLine(context, text, size, color, outline) {
  setFont(context, size);
  if (outline) {
    context.lineJoin = "round";
    context.lineWidth = size * 0.28;
    context.strokeStyle = outline;
    context.strokeText(text, 0, 0);
  }
  context.fillStyle = color;
  context.fillText(text, 0, 0);
}

// 밝은 글자에는 어두운 테두리를, 어두운 글자에는 흰 테두리를 둘러 어떤 사진에서도 읽히게 합니다.
const getOutline = (color) => (color === "#3f3358" ? "#ffffff" : "#3f3358");

function drawBubble(context, width, height, size) {
  const dot = size * 0.09;
  const [left, top] = [-width / 2, -height / 2];
  const layer = (color, grow) => {
    context.fillStyle = color;
    context.fillRect(left - grow + dot, top - grow, width + grow * 2 - dot * 2, height + grow * 2);
    context.fillRect(left - grow, top - grow + dot, width + grow * 2, height + grow * 2 - dot * 2);
    context.fillRect(-dot * 2 - grow, height / 2, dot * 3 + grow * 2, dot * 2 + grow);
  };
  layer("#5d4c80", dot);
  layer("#ffffff", 0);
}

function drawStamp(context, { value, hasTime }, box) {
  const [day, time] = value.split("T");
  const radius = box / 2;
  context.save();
  context.strokeStyle = "#c2405f";
  context.fillStyle = "#c2405f";
  // 우표 위에 찍은 도장처럼 어느 사진에서나 보이도록 옅은 바탕을 깝니다.
  context.globalAlpha = 0.78;
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = "#fff8f2";
  context.fill();
  context.globalAlpha = 1;
  context.fillStyle = "#c2405f";
  context.lineWidth = box * 0.03;
  [0.96, 0.62].forEach((ratio) => {
    context.beginPath();
    context.arc(0, 0, radius * ratio, 0, Math.PI * 2);
    context.stroke();
  });
  setFont(context, box * 0.105);
  // 바깥 고리를 따라 글자를 둘러 씁니다.
  const drawRing = (text, isTop) => [...text].forEach((letter, i) => {
    const angle = (i - (text.length - 1) / 2) * 0.27;
    context.save();
    context.rotate(isTop ? angle : -angle);
    context.fillText(letter, 0, radius * 0.79 * (isTop ? -1 : 1));
    context.restore();
  });
  drawRing("DAEJEON", true);
  drawRing("QUESTBOOK", false);
  const [year, month, date] = day.split("-");
  setFont(context, box * 0.17);
  context.fillText(`${month}.${date}`, 0, hasTime ? -box * 0.02 : box * 0.05);
  setFont(context, box * 0.09);
  context.fillText(year, 0, hasTime ? -box * 0.17 : -box * 0.11);
  if (hasTime) context.fillText(time, 0, box * 0.14);
  context.restore();
}

function drawCalendar(context, { value, hasTime }, box) {
  const [day, time] = value.split("T");
  const [year, month, date] = day.split("-");
  const dot = box / 32;
  const half = box / 2;
  const block = (color, x, y, w, h) => {
    context.fillStyle = color;
    context.fillRect(x * dot - half, y * dot - half, w * dot, h * dot);
  };
  block("#5d4c80", 1, 3, 30, 28);
  block("#5d4c80", 2, 2, 28, 30);
  block("#ffffff", 3, 4, 26, 26);
  block("#ff7fa3", 3, 4, 26, 8);
  block("#5d4c80", 8, 0, 3, 6);
  block("#5d4c80", 21, 0, 3, 6);
  setFont(context, dot * 5.4);
  context.fillStyle = "#ffffff";
  context.fillText(`${year}.${month}`, 0, dot * 8.4 - half);
  context.fillStyle = "#3f3358";
  setFont(context, dot * 12);
  context.fillText(String(Number(date)), 0, dot * 19 - half);
  setFont(context, dot * 4.2);
  context.fillText(hasTime ? time : formatDate(value, "line", false).split(" ")[1], 0, dot * 26.8 - half);
}

const isBoxDate = (item) => item.type === "date" && (item.style === "stamp" || item.style === "calendar");

let ruler = null;

/**
 * 입력: 사진에 올린 것 하나.
 * 출력: 사진 너비를 1로 둔 { width, height } 와, 그림보다 작게 잡은 눈에 보이는 상자.
 * 역할: 누른 곳에 무엇이 있는지 찾고 선택 테두리를 그릴 때 쓴다.
 * 호출 예시: getBox({ type: "sticker", size: 0.2 }) // { width: 0.2, height: 0.2 }
 */
export function getBox(item) {
  // 꿈돌이 그림은 둘레가 비어 있어 몸에 맞춰 좁힙니다.
  if (item.type === "character") return { width: item.size * 0.74, height: item.size * 0.9 };
  if (item.type === "sticker") return { width: item.size, height: item.size };
  if (isBoxDate(item)) return { width: item.size * 5, height: item.size * 5 };
  ruler ||= document.createElement("canvas").getContext("2d");
  setFont(ruler, 100);
  const width = ruler.measureText(getItemText(item)).width / 100;
  return { width: item.size * (width + 0.7), height: item.size * 1.7 };
}

const getItemText = (item) => (item.type === "date" ? formatDate(item.value, item.style, item.hasTime) : item.text);

/**
 * 입력: 캔버스 context, 그릴 것, 사진 너비·높이(px), 움직이는 미리보기의 시각(ms). 정지 사진이면 생략.
 * 출력: 없음.
 * 역할: 꿈돌이·스티커·글자·날짜 하나를 제자리에 크기와 기울기대로 그린다.
 * 호출 예시: drawItem(context, item, 1440, 1920)
 */
export function drawItem(context, item, width, height, time) {
  const size = item.size * width;
  context.save();
  context.translate(item.x * width, item.y * height);
  context.rotate(item.rotation || 0);
  if (item.type === "character") {
    if (item.shadow) {
      context.fillStyle = "rgba(40, 30, 60, 0.3)";
      context.beginPath();
      context.ellipse(0, size * 0.385, size * 0.27, size * 0.27 * item.shadow, 0, 0, Math.PI * 2);
      context.fill();
    }
    drawCharacter(context, item, -size / 2, -size / 2, size, time);
  } else if (item.type === "sticker") {
    if (item.flip) context.scale(-1, 1);
    drawSticker(context, item.sticker, -size / 2, -size / 2, size);
  } else if (item.type === "text") {
    if (item.style === "bubble") {
      const box = getBox(item);
      drawBubble(context, box.width * width, size * 1.5, size);
      drawTextLine(context, item.text, size, item.color === "#ffffff" ? "#3f3358" : item.color);
    } else {
      drawTextLine(context, item.text, size, item.color, item.style === "outline" ? getOutline(item.color) : "");
    }
  } else if (item.style === "stamp") {
    drawStamp(context, item, size * 5);
  } else if (item.style === "calendar") {
    drawCalendar(context, item, size * 5);
  } else if (item.style === "film") {
    // 필름 카메라의 주황색 날짜처럼 은은하게 번지게 합니다.
    context.shadowColor = "rgba(255, 90, 20, 0.9)";
    context.shadowBlur = size * 0.35;
    drawTextLine(context, getItemText(item), size, "#ffa24a");
  } else {
    drawTextLine(context, getItemText(item), size, "#ffffff", "#3f3358");
  }
  context.restore();
}

/** 도트 글꼴이 준비된 뒤 그리도록 미리 불러온다. 실패해도 기본 글꼴로 그린다. */
export const loadFonts = () => Promise.all([
  document.fonts?.load(`700 24px "Galmuri11"`, "가A1"),
]).catch(() => {});
