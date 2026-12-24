// 편집 도구마다 보여 주는 단추·슬라이더·입력칸입니다. 상태는 studio.js 가 갖고, 여기서는 바꿔 달라고 알리기만 합니다.
import { createIcon } from "./camera-icons.js";
import { ADJUSTMENTS, applyLook, FILTERS, getDots, getLook, NO_ADJUST } from "./filters.js";
import { listBoothWords } from "./booth.js";
import { drawFaceSample, FACE_FILTERS } from "./face-filters.js";
import { drawFrameSample, FRAME_GROUPS, FRAMES, getFrame } from "./frames.js";
import {
  DATE_STYLES, drawCharacter, drawItem, drawSticker, STICKERS, TEXT_COLORS, TEXT_STYLES,
} from "./items.js";
import { clamp, getBoothLayout, matchEmotion, reorderItem, SIZE_LIMITS } from "./document.js";

export const TOOLS = [
  { id: "move", label: "옮기기" }, { id: "emotion", label: "표정" }, { id: "frame", label: "프레임" }, { id: "sticker", label: "스티커" },
  { id: "text", label: "글자" }, { id: "date", label: "날짜" }, { id: "filter", label: "필터" }, { id: "adjust", label: "보정" },
  { id: "face", label: "얼굴 필터" },
];
const PHRASES = ["대전 여행 중", "꿈돌이랑 한 컷", "오늘의 기록", "또 올게, 대전!"];
const TEXT_MAX_LENGTH = 30;
const NUDGE = 0.01;

export function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function button(text, onClick, className = "studio-button") {
  const node = element("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

/** 그림만 보이는 단추입니다. 이름은 화면 읽기와 길게 눌렀을 때 나옵니다. */
export function iconButton(icon, label, onClick, className = "studio-button") {
  const node = button("", onClick, className);
  node.setAttribute("aria-label", label);
  node.title = label;
  node.append(createIcon(icon));
  return node;
}

/** 아래쪽 도구 탭입니다. */
export function createToolTabs(selected, onSelect) {
  const tabs = element("nav", "studio-row studio-tabs");
  tabs.dataset.scroll = "tabs";
  tabs.setAttribute("aria-label", "편집 도구");
  TOOLS.forEach(({ id, label }) => {
    const tab = iconButton(id, label, () => onSelect(id), "studio-tab");
    tab.dataset.key = `tool-${id}`;
    tab.setAttribute("aria-pressed", String(id === selected));
    tabs.append(tab);
  });
  return tabs;
}

// 그림과 이름이 있는 고르기 단추를 가로로 늘어놓습니다. paint(context, 칸 크기)가 그림을 그립니다.
function pickRow(name, options, selected, onPick, paint) {
  const row = element("div", "studio-row studio-picks");
  row.dataset.scroll = name;
  options.forEach((option) => {
    const pick = button("", () => onPick(option), "studio-pick");
    pick.dataset.key = `${name}-${option.id}`;
    if (selected !== null) pick.setAttribute("aria-pressed", String(option.id === selected));
    const canvas = element("canvas");
    canvas.width = 128;
    canvas.height = 128;
    canvas.setAttribute("aria-hidden", "true");
    paint(canvas.getContext("2d"), option, 128);
    // 그림으로 알 수 있으므로 이름은 화면에 쓰지 않습니다. 고른 것의 이름은 액정 위쪽에 나옵니다.
    pick.setAttribute("aria-label", option.label);
    pick.title = option.label;
    pick.append(canvas);
    row.append(pick);
  });
  return row;
}

/** 표정 고르기 줄입니다. 지금 고른 꿈돌이의 얼굴로 보여 줍니다. */
export function emotionRow(emotions, item, onPick) {
  return pickRow("emotions", emotions, item.emotion, ({ id }) => onPick(id), (context, { id }, size) => {
    // 얼굴이 잘 보이게 몸통까지만 크게 보여 줍니다.
    drawCharacter(context, { ...item, emotion: id }, -size * 0.24, -size * 0.2, size * 1.48);
  });
}

function slider({ label, min, max, value, read, onInput, onChange }) {
  const row = element("label", "studio-slider");
  const input = element("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.value = String(value);
  if (read) input.dataset.read = read;
  input.addEventListener("input", () => onInput(Number(input.value)));
  input.addEventListener("change", onChange);
  row.append(element("span", "", label), input);
  return row;
}

function nudgePad(onNudge) {
  const pad = element("div", "studio-nudge");
  [["왼쪽으로", "◀", -1, 0], ["위로", "▲", 0, -1], ["아래로", "▼", 0, 1], ["오른쪽으로", "▶", 1, 0]].forEach(([label, sign, x, y]) => {
    const key = button(sign, () => onNudge(x, y));
    key.dataset.key = `nudge-${x}${y}`;
    key.setAttribute("aria-label", label);
    pad.append(key);
  });
  return pad;
}

function movePanel({ doc, item, cell, change, changeCell, patchSelected, addItem, removeItem, rebuild }) {
  const box = element("div", "studio-panel");
  if (!item) {
    const view = doc.cells[cell];
    const reset = iconButton("retake", "처음대로", () => changeCell(cell, { zoom: 1, panX: 0, panY: 0 }));
    reset.dataset.key = "photo-reset";
    const row = element("div", "studio-line");
    row.append(nudgePad((x, y) => changeCell(cell, { panX: clamp(view.panX + x * 0.1, -1, 1), panY: clamp(view.panY + y * 0.1, -1, 1) })), reset);
    row.addEventListener("click", rebuild);
    let zoom = view.zoom;
    box.append(
      element("p", "studio-hint", "꿈돌이나 스티커를 끌어 옮겨 보세요. 빈 곳을 끌면 사진이 움직여요."),
      slider({
        label: "사진 확대", min: 100, max: 400, value: Math.round(zoom * 100), read: "zoom",
        onInput: (value) => { zoom = value / 100; changeCell(cell, { zoom }, false); },
        onChange: () => changeCell(cell, { zoom }),
      }),
      row,
    );
    return box;
  }
  const actions = element("div", "studio-row studio-line");
  actions.dataset.scroll = "actions";
  const add = (label, key, onClick) => {
    const node = iconButton(key, label, () => { onClick(); rebuild(); });
    node.dataset.key = key;
    actions.append(node);
  };
  if (item.type === "character" || item.type === "sticker") add("좌우 반전", "mirror", () => patchSelected({ flip: !item.flip }));
  add("앞으로", "front", () => change(reorderItem(doc, item.id, 1)));
  add("뒤로", "back", () => change(reorderItem(doc, item.id, -1)));
  add("복제", "copy", () => {
    addItem({ ...item, x: clamp(item.x + 0.06, 0, 1), y: clamp(item.y + 0.04, 0, 1) });
  });
  add("지우기", "trash", () => removeItem(item.id));
  const [least, most] = SIZE_LIMITS[item.type];
  let patch = {};
  const slide = (next) => { patch = next; patchSelected(next, false); };
  const settle = () => { patchSelected(patch); rebuild(); };
  box.append(
    actions,
    slider({ label: "크기", min: least * 1000, max: most * 1000, value: item.size * 1000, read: "size", onInput: (value) => slide({ size: value / 1000 }), onChange: settle }),
    slider({ label: "기울기", min: -180, max: 180, value: (item.rotation * 180) / Math.PI, read: "rotation", onInput: (value) => slide({ rotation: (value * Math.PI) / 180 }), onChange: settle }),
    nudgePad((x, y) => { patchSelected({ x: clamp(item.x + x * NUDGE, 0, 1), y: clamp(item.y + y * NUDGE, 0, 1) }); rebuild(); }),
  );
  return box;
}

/**
 * 입력: { selected 고른 프레임, group 보고 있는 갈래, layout 컷 틀, heroes 프레임에 나올 꿈돌이들, onGroup, onPick }.
 * 출력: 갈래 단추 줄과 프레임 그림 줄.
 * 역할: 촬영 화면과 편집 화면에서 같은 모양으로 프레임을 고르게 한다. 어느 갈래에서나 "없음"이 맨 앞에 있다.
 * 호출 예시: createFramePicker({ selected: "love", group: "mood", layout: "single", heroes: [], onGroup, onPick })
 */
export function createFramePicker({ selected, group, layout, heroes, onGroup, onPick }) {
  const box = element("div", "studio-frames");
  const groups = element("div", "studio-row");
  groups.dataset.scroll = "frame-groups";
  groups.setAttribute("aria-label", "프레임 갈래");
  groups.setAttribute("role", "group");
  FRAME_GROUPS.forEach(({ id, label }) => {
    const chip = button(label, () => onGroup(id), "studio-chip");
    chip.dataset.key = `frame-group-${id}`;
    chip.setAttribute("aria-pressed", String(id === group));
    groups.append(chip);
  });
  const frames = FRAMES.filter((frame) => !frame.group || frame.group === group);
  const row = pickRow(`frames-${group}`, frames, selected, onPick, (context, frame, size) => drawFrameSample(context, size, frame, { layout, heroes }));
  // 포토부스 프레임은 캐릭터가 보이도록 크게 보여 줍니다.
  row.classList.toggle("studio-picks--booth", group === "booth");
  box.append(groups, row);
  return box;
}

/** 얼굴 필터 고르기 줄입니다. 촬영 화면과 편집 화면에서 함께 씁니다. */
export const createFacePicker = (selected, onPick) =>
  pickRow("faces", FACE_FILTERS, selected, ({ id }) => onPick(id), (context, { id }, size) => drawFaceSample(context, id, size));

/**
 * 입력: 고른 포토부스 프레임(다른 프레임이면 비어 있음), 여러 컷인지 여부.
 * 출력: 사진에 찍히는 국문과 그 뜻을 적은 요소 목록. 국문 화면에서는 빈 목록.
 * 역할: 한글 장식은 그대로 두고, 외국어 화면에서만 무슨 뜻인지 알려 준다.
 * 호출 예시: box.append(...createWordMeanings(getFrame(doc.frame).booth, true))
 */
function createWordMeanings(theme, isMany) {
  if (!theme || document.documentElement.lang === "ko") {
    return [];
  }
  const box = element("p", "studio-hint studio-meanings");
  listBoothWords(theme, isMany).forEach((word) => {
    const korean = element("b", "", word);
    // 앞은 사진에 찍히는 글 그대로 두고, 뒤는 화면 언어로 옮겨집니다.
    korean.dataset.keepKorean = "true";
    korean.lang = "ko";
    const pair = element("span");
    pair.append(korean, " ", element("span", "", word));
    box.append(pair);
  });
  return [box];
}

function framePanel({ doc, change, rebuild, frameGroup, changeFrameGroup }) {
  // 여러 컷은 컷마다 다른 표정이 재미이므로 프레임이 표정을 하나로 맞추지 않습니다.
  const isMany = Boolean(getBoothLayout(doc.layout));
  const box = element("div", "studio-panel");
  box.append(
    createFramePicker({
      selected: doc.frame,
      group: frameGroup,
      layout: doc.layout,
      heroes: doc.heroes,
      onGroup: changeFrameGroup,
      onPick({ id, emotion }) {
        // 포토부스 프레임에는 고른 꿈돌이가 이미 서 있으므로, 사진 위에 겹쳐 세운 같은 꿈돌이는 거둡니다.
        const isStanding = isMany && getFrame(id).booth && !getFrame(doc.frame).booth;
        const items = isStanding ? doc.items.filter((item) => !doc.heroes.includes(item.ref)) : doc.items;
        const framed = { ...doc, frame: id, items };
        change(emotion && !isMany ? matchEmotion(framed, emotion) : framed);
        rebuild();
      },
    }),
    ...createWordMeanings(getFrame(doc.frame).booth, isMany),
    isMany || frameGroup !== "mood" ? "" : element("p", "studio-hint", "감정 프레임을 고르면 꿈돌이 표정도 함께 바뀌어요."),
  );
  return box;
}

function textPanel({ item, message, addItem, patchSelected, rebuild }) {
  const box = element("div", "studio-panel");
  const selected = item?.type === "text" ? item : null;
  const form = element("form", "studio-line");
  const input = element("input", "studio-input");
  input.type = "text";
  input.maxLength = TEXT_MAX_LENGTH;
  input.placeholder = "사진에 쓸 말을 적어 주세요";
  input.setAttribute("aria-label", "사진에 쓸 말");
  input.dataset.key = "text-input";
  input.value = selected?.text || "";
  const add = (text) => addItem({ type: "text", text, size: 0.07, y: 0.14, color: "#ffffff", style: "outline" });
  form.append(input);
  if (selected) {
    // 고른 글자는 쓰는 대로 사진에서 바뀝니다. 빈 글은 사진에서 사라져 보이므로 마지막 글을 남깁니다.
    let isTyping = false;
    input.addEventListener("input", () => { isTyping = true; if (input.value.trim()) patchSelected({ text: input.value }, false); });
    input.addEventListener("change", () => { if (isTyping && input.value.trim()) patchSelected({ text: input.value }); });
    form.addEventListener("submit", (event) => { event.preventDefault(); input.blur(); });
  } else {
    const submit = iconButton("add", "넣기", () => {});
    submit.type = "submit";
    form.append(submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (input.value.trim()) add(input.value.trim());
      else input.focus();
    });
  }
  box.append(form);
  if (!selected) {
    const phrases = element("div", "studio-row");
    phrases.dataset.scroll = "phrases";
    PHRASES.forEach((phrase) => phrases.append(button(phrase, () => add(message(phrase)), "studio-chip")));
    box.append(phrases);
    return box;
  }
  const colors = element("div", "studio-row studio-line");
  TEXT_COLORS.forEach((color, i) => {
    const swatch = button("", () => { patchSelected({ color }); rebuild(); }, "studio-swatch");
    swatch.dataset.key = `color-${i}`;
    swatch.style.backgroundColor = color;
    swatch.setAttribute("aria-label", message("글자 색 {number}", { number: i + 1 }));
    swatch.setAttribute("aria-pressed", String(color === selected.color));
    colors.append(swatch);
  });
  const styles = element("div", "studio-row studio-line");
  TEXT_STYLES.forEach(({ id, label }) => {
    const chip = button(label, () => { patchSelected({ style: id }); rebuild(); }, "studio-chip");
    chip.dataset.key = `text-${id}`;
    chip.setAttribute("aria-pressed", String(id === selected.style));
    styles.append(chip);
  });
  box.append(colors, styles);
  return box;
}

function datePanel({ doc, item, change, addItem, patchSelected, rebuild }) {
  const box = element("div", "studio-panel");
  // 날짜를 이미 넣었으면 하나를 고르지 않아도 그 날짜를 고칩니다.
  const selected = item?.type === "date" ? item : null;
  const value = selected?.value || doc.date;
  const places = {
    film: { size: 0.055, x: 0.74, y: 0.93 }, line: { size: 0.05, x: 0.5, y: 0.93 }, stamp: { size: 0.056, x: 0.8, y: 0.16 }, calendar: { size: 0.045, x: 0.17, y: 0.15 },
  };
  box.append(pickRow("dates", DATE_STYLES, selected?.style || "", ({ id }) => {
    if (selected) {
      patchSelected({ style: id });
      rebuild();
    } else {
      addItem({ type: "date", style: id, value, hasTime: false, ...places[id] });
    }
  }, (context, { id }, size) => {
    context.fillStyle = "#6f6684";
    context.fillRect(0, 0, size, size);
    const small = id === "film" || id === "line";
    drawItem(context, { type: "date", style: id, value, hasTime: false, x: 0.5, y: 0.5, size: small ? (id === "film" ? 0.17 : 0.1) : 0.17, rotation: 0 }, size, size);
  }));
  const row = element("div", "studio-line");
  const input = element("input", "studio-input");
  input.type = "datetime-local";
  input.value = value;
  input.setAttribute("aria-label", "사진에 넣을 날짜");
  input.dataset.key = "date-input";
  input.addEventListener("change", () => {
    if (!input.value) return;
    const next = input.value.slice(0, 16);
    // 포토부스 사진 아래에 찍히는 날짜도 같은 값을 씁니다.
    change({
      ...doc, date: next, items: doc.items.map((other) => (other.id === selected?.id ? { ...other, value: next } : other)),
    });
    rebuild();
  });
  row.append(input);
  if (selected) {
    const time = iconButton("timer", "시간도 표시", () => { patchSelected({ hasTime: !selected.hasTime }); rebuild(); }, "studio-chip");
    time.dataset.key = "date-time";
    time.setAttribute("aria-pressed", String(selected.hasTime));
    row.append(time);
  }
  box.append(row);
  return box;
}

// 필터 차이가 한눈에 보이는 작은 풍경입니다. 하늘·언덕·꽃·흰 구름이 모두 들어 있습니다.
function paintSample(context, { id }, size) {
  const dots = getDots(id, 100) ? 16 : size;
  const small = element("canvas");
  small.width = dots;
  small.height = dots;
  const c = small.getContext("2d");
  c.scale(dots / 64, dots / 64);
  const sky = c.createLinearGradient(0, 0, 0, 44);
  sky.addColorStop(0, "#6fb2ea");
  sky.addColorStop(1, "#f3dccb");
  [[sky, 0, 0, 64, 64], ["#fbfbfb", 9, 12, 20, 6], ["#fbfbfb", 14, 8, 10, 6], ["#5f9e63", 0, 42, 64, 22], ["#3f7a50", 0, 52, 64, 12], ["#8d6a55", 42, 24, 12, 24], ["#e2675f", 39, 20, 18, 6], ["#f2b24c", 14, 47, 6, 6]]
    .forEach(([color, x, y, w, h]) => { c.fillStyle = color; c.fillRect(x, y, w, h); });
  const look = getLook(id);
  if (look) {
    const image = c.getImageData(0, 0, dots, dots);
    applyLook(image.data, dots, dots, look);
    c.putImageData(image, 0, 0);
  }
  context.imageSmoothingEnabled = false;
  context.drawImage(small, 0, 0, size, size);
}

function filterPanel({ doc, change, rebuild }) {
  const box = element("div", "studio-panel");
  box.append(pickRow("filters", FILTERS, doc.filter, ({ id }) => { change({ ...doc, filter: id, strength: 100 }); rebuild(); }, paintSample));
  if (doc.filter !== "none") {
    let next = doc;
    box.append(slider({
      label: "필터 세기", min: 0, max: 100, value: doc.strength,
      onInput: (value) => { next = { ...doc, strength: value }; change(next, false); },
      onChange: () => { change(next); rebuild(); },
    }));
  }
  return box;
}

function adjustPanel({ doc, change, rebuild }) {
  const box = element("div", "studio-panel studio-panel--adjust");
  ADJUSTMENTS.forEach(({ id, label }) => {
    let next = doc;
    box.append(slider({
      label, min: -50, max: 50, value: doc.adjust[id],
      onInput: (value) => { next = { ...doc, adjust: { ...doc.adjust, [id]: value } }; change(next, false); },
      onChange: () => { change(next); rebuild(); },
    }));
  });
  const reset = iconButton("retake", "처음대로", () => { change({ ...doc, adjust: NO_ADJUST }); rebuild(); });
  reset.dataset.key = "adjust-reset";
  box.append(reset);
  return box;
}

const PANELS = {
  move: movePanel,
  frame: framePanel,
  text: textPanel,
  date: datePanel,
  filter: filterPanel,
  adjust: adjustPanel,
  face({ doc, pickFace }) {
    const box = element("div", "studio-panel");
    box.append(createFacePicker(doc.face, pickFace));
    return box;
  },
  emotion({ castRow, emotions }) {
    const box = element("div", "studio-panel");
    box.append(castRow(), emotions());
    return box;
  },
  sticker({ addItem }) {
    const box = element("div", "studio-panel");
    box.append(pickRow("stickers", STICKERS, null, ({ id }) => addItem({ type: "sticker", sticker: id, size: 0.22 }), (context, { id }, size) => {
      drawSticker(context, id, size * 0.08, size * 0.08, size * 0.84);
    }));
    return box;
  },
};

/**
 * 입력: 도구 이름, 편집 상태와 바꾸는 함수들.
 * 출력: 도구 화면 요소.
 * 역할: 고른 도구에 필요한 단추만 보여 준다.
 * 호출 예시: createPanel("frame", { doc, change, rebuild })
 */
export const createPanel = (tool, context) => PANELS[tool](context);
