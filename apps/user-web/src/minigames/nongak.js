// 웃다리농악 합주: 악기를 나눠 맡아 내려오는 장단에 맞춰 함께 두드리는 협동 게임입니다.
import { drawNumber, FAMILY_REFS, getSprite, loadFriend, makeCanvas, oval, rect } from "./art.js";
import { findPad, keyToPad, layoutPads, drawPad, PLAYER_COLORS } from "./pads.js";
import { QUIZ_THEMES } from "./quiz-scenes.js";

// 난이도별 빠르기(1분 박자 수), 박자 수, 내려오는 시간(ms), 박마다·반 박마다 나올 비율, 맞은 것으로 보는 시간 차(ms), 놓쳤을 때 줄어드는 흥입니다.
const LEVELS = [
  { bpm: 84, beats: 56, travel: 1900, beat: 0.6, half: 0, good: 180, miss: 0.06 },
  { bpm: 100, beats: 72, travel: 1600, beat: 0.8, half: 0.3, good: 180, miss: 0.06 },
  { bpm: 152, beats: 128, travel: 950, beat: 1, half: 0.75, good: 92, miss: 0.1 },
];
const PERFECT_MS = 85;
// 줄마다 맡는 악기입니다. 소리 이름은 sound.js 와 같습니다.
export const DRUMS = ["janggu", "buk", "kkwaeng", "jing"];
// 사람 수에 따른 악기 수입니다. 한두 명이면 두 손으로 나눠 칩니다.
const LANES = { 1: 2, 2: 4, 3: 3, 4: 4 };

/**
 * 입력: 난이도(0~2), 사람 수(1~4), 0~1 난수 함수.
 * 출력: 장단과 흥의 상태, update(ms)·hit(악기 번호).
 * 역할: 장단을 만들고 두드린 때를 판정한다. 흥이 바닥나면 끝나고, 끝까지 치면 성공이다.
 * 호출 예시: const band = createNongak(1, 2); band.hit(0); band.update(16);
 */
export function createNongak(level = 1, players = 1, random = Math.random) {
  const rule = LEVELS[level];
  const lanes = LANES[players];
  const beat = 60000 / rule.bpm;
  const notes = [];
  for (let i = 0; i < rule.beats; i += 1) {
    const at = 2200 + i * beat;
    // 네 박마다 다 함께 치고, 그 사이는 악기가 주고받습니다.
    if (i % 4 === 0) {
      for (let lane = 0; lane < lanes; lane += 1) notes.push({ at, lane, group: i, state: "wait" });
      continue;
    }
    if (random() < rule.beat) notes.push({ at, lane: Math.floor(random() * lanes), group: -1, state: "wait" });
    if (random() < rule.half && i % 4 !== 3) notes.push({ at: at + beat / 2, lane: Math.floor(random() * lanes), group: -1, state: "wait" });
  }
  const band = {
    lanes, beat, notes, travel: rule.travel, time: 0, end: notes[notes.length - 1].at + 900, joy: 0.55, score: 0, combo: 0, best: 0, hits: 0, together: 0,
    over: false, isClear: false, events: [],
  };

  /** 악기를 두드린다. 맞는 장단이 없으면 null, 있으면 "perfect"·"good" 을 돌려준다. */
  band.hit = (lane) => {
    if (band.over) return null;
    const near = notes.filter((note) => note.state === "wait" && note.lane === lane && Math.abs(note.at - band.time) <= rule.good)
      .sort((a, b) => Math.abs(a.at - band.time) - Math.abs(b.at - band.time))[0];
    if (!near) return null;
    const result = Math.abs(near.at - band.time) <= Math.min(PERFECT_MS, rule.good / 2) ? "perfect" : "good";
    near.state = "hit";
    band.hits += 1;
    band.combo += 1;
    band.best = Math.max(band.best, band.combo);
    const points = (result === "perfect" ? 10 : 6) + Math.min(10, Math.floor(band.combo / 10) * 2);
    band.score += points;
    band.joy = Math.min(1, band.joy + (result === "perfect" ? 0.03 : 0.015));
    band.events.push({ type: result, lane, points });
    if (near.group >= 0 && notes.every((note) => note.group !== near.group || note.state === "hit")) {
      band.together += 1;
      band.score += 5 * lanes;
      band.events.push({ type: "together", points: 5 * lanes });
    }
    return result;
  };
  band.update = (ms) => {
    if (band.over) return;
    band.time += ms;
    notes.forEach((note) => {
      if (note.state !== "wait" || band.time - note.at <= rule.good) return;
      note.state = "miss";
      band.combo = 0;
      band.joy = Math.max(0, band.joy - rule.miss);
      band.events.push({ type: "miss", lane: note.lane });
    });
    if (band.joy === 0) band.over = true;
    else if (band.time >= band.end) {
      band.over = true;
      band.isClear = true;
      band.score += Math.round(band.joy * 100);
      band.events.push({ type: "clear" });
    }
  };
  return band;
}

/** 농악 합주 화면을 만든다. */
export async function createNongakGame({ figure, motion, level, players, onEvent }) {
  const refs = [figure, ...FAMILY_REFS.filter((ref) => ref !== figure)].slice(0, 4);
  const friends = await Promise.all(refs.map((ref) => loadFriend(ref, ["happy", "sad"])));
  const band = createNongak(level, players);
  const drums = DRUMS.slice(0, band.lanes).map(getSprite);
  // 두 사람이 네 악기를 치면 왼쪽 둘과 오른쪽 둘로 나눕니다.
  const getOwner = (lane) => (players === 1 ? 0 : players === 2 ? Math.floor(lane / 2) : lane);
  const struck = Array(band.lanes).fill(-999);
  const mood = Array(band.lanes).fill(null);
  const effects = [];
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let yard = null;

  const getLayout = () => {
    // 악기 줄이 발판과 바로 이어지도록 넷이어도 한 줄로 놓습니다.
    const { width, height } = size;
    if (band.lanes < 4) return layoutPads(band.lanes, size);
    const w = Math.floor((width - 34) / 4);
    const h = Math.min(112, Math.round(height * 0.15));
    const top = height - 18 - h;
    return { top, pads: Array.from({ length: 4 }, (_, i) => ({ x: 8 + i * (w + 6), y: top, w, h })) };
  };
  const getStage = () => size.top + Math.max(120, Math.min(210, (size.height - size.top) * 0.27));

  function strike(lane) {
    if (lane < 0) return;
    struck[lane] = clock;
    onEvent(DRUMS[lane]);
    band.hit(lane);
  }

  return {
    update(ms) {
      clock += ms;
      band.update(ms);
      band.events.splice(0).forEach((event) => {
        if (event.type === "together") {
          effects.push({ type: "together", points: event.points, age: 0, life: 800 });
          if (band.together % 4 === 0) onEvent("", "얼쑤! 다 함께 맞았어요");
        } else if (event.type === "clear") {
          onEvent("stop", "얼쑤! 끝까지 해냈어요");
        } else {
          mood[event.lane] = { name: event.type === "miss" ? "sad" : "happy", until: clock + 500 };
          effects.push({ type: event.type, lane: event.lane, points: event.points, age: 0, life: 420 });
        }
      });
      effects.forEach((effect) => { effect.age += ms; });
      for (let i = effects.length - 1; i >= 0; i -= 1) if (effects[i].age >= effects[i].life) effects.splice(i, 1);
    },
    resize(next) { size = next; yard = null; },
    press(x, y) { strike(findPad(getLayout(), x, y)); },
    demo() {
      const lanes = [...new Set(band.notes.filter((note) => note.state === "wait" && note.at <= band.time + 10).map((note) => note.lane))];
      lanes.forEach(strike);
      const { pads } = getLayout();
      return lanes.length ? lanes.map((lane) => [pads[lane].x + pads[lane].w / 2, pads[lane].y + pads[lane].h / 2]) : null;
    },
    key(key) {
      const lane = keyToPad(key, band.lanes);
      strike(lane);
      return lane >= 0;
    },
    draw(context) {
      const { width, height, top } = size;
      const layout = getLayout();
      const stage = getStage();
      if (!yard) {
        // 고택 마당은 퀴즈의 전통 배경을 함께 씁니다.
        yard = makeCanvas(Math.ceil(width / 2), Math.ceil((height - top) / 2));
        QUIZ_THEMES.tradition.paint(yard.getContext("2d"), yard.width, yard.height, Math.round((stage - top - 22) / 2), Math.round(yard.width / 2));
      }
      context.drawImage(yard, 0, top, yard.width * 2, yard.height * 2);
      const pulse = motion.isStill ? 0 : Math.max(0, 1 - ((band.time % band.beat) / band.beat) * 3) * 6;
      const line = layout.top - 38;
      layout.pads.forEach((pad, lane) => {
        const colors = PLAYER_COLORS[getOwner(lane)];
        const x = pad.x + pad.w / 2;
        const feeling = mood[lane]?.until > clock ? mood[lane].name : "calm";
        rect(context, "rgba(93, 60, 88, 0.62)", pad.x, stage, pad.w, layout.top - stage);
        rect(context, "rgba(255, 255, 255, 0.12)", x - 1, stage, 2, line - stage);
        rect(context, colors[1], pad.x, stage, 3, layout.top - stage);
        rect(context, colors[1], pad.x + pad.w - 3, stage, 3, layout.top - stage);
        // 상모 끈을 돌리며 박자를 타는 연주자입니다.
        const y = stage - 96 - pulse;
        context.drawImage(friends[lane][feeling], Math.round(x - 48), Math.round(y), 96, 96);
        rect(context, "#3a3450", x - 15, y + 13, 30, 5);
        rect(context, "#3a3450", x - 9, y + 5, 18, 9);
        const turn = motion.isStill ? 1 : clock / 170 + lane;
        for (let i = 0; i < 14; i += 1) rect(context, "#ffffff", x + Math.cos(turn - i * 0.13) * i * 2.4, y + 4 - i * 0.4 + Math.sin(turn - i * 0.13) * i * 0.5, 3, 3);
        // 두드릴 자리
        const isDown = clock - struck[lane] < 130;
        rect(context, isDown ? "#ffffff" : colors[2], pad.x + 5, line - 4, pad.w - 10, 8);
        rect(context, colors[0], pad.x + 5, line + 4, pad.w - 10, 3);
      });

      // 다 함께 치는 장단은 줄로 이어 보여 줍니다.
      const toY = (at) => line - ((at - band.time) / band.travel) * (line - stage);
      const shown = band.notes.filter((note) => note.state === "wait" && note.at - band.time < band.travel);
      shown.filter((note) => note.group >= 0 && note.lane === 0).forEach((note) => {
        const last = layout.pads[band.lanes - 1];
        rect(context, "#ffe08a", layout.pads[0].x + 8, toY(note.at) - 3, last.x + last.w - layout.pads[0].x - 16, 6);
      });
      shown.forEach((note) => {
        const pad = layout.pads[note.lane];
        const y = toY(note.at);
        if (y < stage + 14) return;
        context.drawImage(drums[note.lane], Math.round(pad.x + pad.w / 2 - 24), Math.round(y - 24));
      });

      layout.pads.forEach((pad, lane) => {
        const isCue = level === 0 && shown.some((note) => note.lane === lane && Math.abs(note.at - band.time) < 120);
        drawPad(context, pad, PLAYER_COLORS[getOwner(lane)], { isDown: clock - struck[lane] < 130, isCue }, (x, y) => {
          const side = pad.h > 86 ? 72 : 48;
          context.drawImage(drums[lane], Math.round(x - side / 2), Math.round(y - side / 2), side, side);
        });
      });
      effects.forEach((effect) => {
        const rate = effect.age / effect.life;
        if (effect.type === "together") {
          drawNumber(context, `+${effect.points}`, width / 2, stage + 60 - (motion.isStill ? 0 : rate * 20), "#ffe08a", 6);
          return;
        }
        const pad = layout.pads[effect.lane];
        const x = pad.x + pad.w / 2;
        if (effect.type === "miss") {
          for (let i = -8; i <= 8; i += 2) [1, -1].forEach((side) => rect(context, "#ff9aa8", x + i - 2, line + i * side - 2, 5, 5));
          return;
        }
        const far = 22 + (motion.isStill ? 0 : rate * 26);
        for (let i = 0; i < 10; i += 1) rect(context, effect.type === "perfect" ? "#ffe08a" : "#ffffff", x + Math.cos((i / 10) * Math.PI * 2) * far - 2, line + Math.sin((i / 10) * Math.PI * 2) * far * 0.8 - 2, 5, 5);
      });
    },
    getHud: () => ({ score: band.score, progress: band.joy, step: `${Math.max(0, Math.ceil((band.end - band.time) / 1000))}s`, combo: band.combo }),
    isOver: () => band.over,
    getResult: () => ({ score: band.score, isClear: band.isClear, line: "장단 {total}개 가운데 {count}개를 맞혔어요", values: { count: band.hits, total: band.notes.length } }),
  };
}
