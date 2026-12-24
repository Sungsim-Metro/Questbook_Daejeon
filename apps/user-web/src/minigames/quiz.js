// 대전 퀴즈: 열 가지 주제에서 한 문제씩, 열 문제를 푸는 객관식 게임입니다.
import { drawNumber, loadFriend, oval, rect } from "./art.js";
import { toTraditional } from "../i18n/traditional.js";
import { QUIZ_BANK } from "./quiz-bank.js";
import { paintQuizScene, QUIZ_THEMES } from "./quiz-scenes.js";

// 난이도별로 내는 문제의 난이도, 보기 수, 한 문제의 시간(초), 이기는 데 필요한 정답 수입니다.
const LEVELS = [
  { pool: [1, 2], choices: 3, seconds: 30, pass: 6 },
  { pool: [1, 2, 3], choices: 4, seconds: 22, pass: 7 },
  { pool: [3], choices: 4, seconds: 9, pass: 9 },
];

/**
 * 입력: 난이도(0~2), 0~1 난수 함수, 시간을 잴지 여부.
 * 출력: 한 판의 상태와 update(ms)·choose(보기 번호)·next().
 * 역할: 주제마다 한 문제를 골라 보기를 섞고 답을 판정한다. 답을 본 뒤에는 시간이 멈춘다.
 *       시간을 재지 않으면 빨리 맞힌 점수도 없다.
 * 호출 예시: const round = createQuizRound(1); round.choose(0); round.next();
 */
export function createQuizRound(level = 1, random = Math.random, isTimed = true) {
  const rule = LEVELS[level];
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const questions = shuffle(Object.keys(QUIZ_THEMES)).map((theme) => {
    const pool = QUIZ_BANK.filter(([name, hard]) => name === theme && rule.pool.includes(hard));
    const [, , source, texts] = pool[Math.floor(random() * pool.length)];
    // 정답(0번)은 꼭 넣고 나머지를 골라 섞습니다.
    const order = shuffle([0, ...shuffle([1, 2, 3]).slice(0, rule.choices - 1)]);
    return { theme, source, texts, order };
  });
  const total = rule.seconds * 1000;
  const round = { questions, index: 0, pass: rule.pass, total, left: total, picked: null, isRight: false, gain: 0, right: 0, streak: 0, hearts: 3, score: 0, over: false };

  /** 보기를 고른다. 이미 답했으면 null, 아니면 맞았는지를 돌려준다. 시간이 다 되면 -1 로 부른다. */
  round.choose = (slot) => {
    if (round.over || round.picked !== null) return null;
    round.picked = slot;
    round.isRight = questions[round.index].order[slot] === 0;
    if (round.isRight) {
      round.gain = 20 + (isTimed ? Math.ceil((round.left / total) * 10) : 0) + round.streak * 3;
      round.score += round.gain;
      round.streak += 1;
      round.right += 1;
    } else {
      round.gain = 0;
      round.streak = 0;
      round.hearts -= 1;
    }
    return round.isRight;
  };
  round.next = () => {
    if (round.picked === null || round.over) return;
    if (round.hearts === 0 || round.index === questions.length - 1) {
      round.over = true;
      return;
    }
    Object.assign(round, { index: round.index + 1, left: total, picked: null });
  };
  round.update = (ms) => {
    if (!isTimed || round.over || round.picked !== null) return;
    round.left = Math.max(0, round.left - ms);
    if (round.left === 0) round.choose(-1);
  };
  return round;
}

/**
 * 입력: 문제의 언어별 글 { ko, en, ja, zh }, 문서 언어("ko", "en", "ja", "zh-Hans", "zh-Hant").
 * 출력: [문제, 보기 목록, 풀이].
 * 역할: 번체 글은 따로 없으므로 간체 글을 번체로 바꿔 쓴다.
 * 호출 예시: const [question, choices, why] = readQuizTexts(texts, "zh-Hant")
 */
export function readQuizTexts(texts, language) {
  const words = texts[language.slice(0, 2)] || texts.ko;
  return language === "zh-Hant" ? words.map((part) => (Array.isArray(part) ? part.map(toTraditional) : toTraditional(part))) : words;
}

const node = (tag, className, text = "") => {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = text;
  return made;
};

/** 퀴즈 화면을 만든다. 글은 읽기 쉽게 캔버스가 아닌 화면 요소(view)로 놓는다. */
export async function createQuizGame({ figure, motion, level, isTimed, onEvent, t, language, isDemo }) {
  const friend = await loadFriend(figure, ["happy", "sad", "surprised"]);
  const round = createQuizRound(level, Math.random, isTimed || isDemo);
  const view = node("div", "minigame-quiz");
  let size = { width: 390, height: 800, top: 64 };
  let clock = 0;
  let sinceAnswer = 0;
  let scene = null;
  let sceneOf = "";

  // 문제 카드 위쪽에 캐릭터가 서는 자리입니다. 작은 화면에서는 낮게 잡습니다.
  const getStage = () => Math.max(120, Math.min(290, (size.height - size.top) * 0.32));

  function answer(slot) {
    const isRight = round.choose(slot);
    if (isRight === null) return;
    sinceAnswer = 0;
    onEvent(isRight ? "gold" : "hurt");
    render();
  }

  function next() {
    round.next();
    if (!round.over) { onEvent("tick"); render(); focusQuestion(); }
  }

  // 새 문제가 나오면 문제부터 읽고 바로 아래 보기로 이어 갈 수 있게 합니다.
  function focusQuestion() {
    if (!isDemo) view.querySelector(".minigame-quiz__question").focus({ preventScroll: true });
  }

  function render() {
    const { theme, texts, order, source } = round.questions[round.index];
    const [question, choices, why] = readQuizTexts(texts, language);
    const isDone = round.picked !== null;
    const card = node("section", "minigame-quiz__card");
    card.style.setProperty("--quiz-color", QUIZ_THEMES[theme].color);
    const head = node("header", "minigame-quiz__head");
    head.append(node("strong", "", t(QUIZ_THEMES[theme].title)));
    if (theme === "now") head.append(node("span", "", t("2026년 12월 기준")));
    const list = node("div", "minigame-quiz__choices");
    order.forEach((choice, slot) => {
      // 답을 본 뒤에는 고른 보기와 정답만 남겨 풀이 자리를 냅니다.
      if (isDone && choice !== 0 && slot !== round.picked) return;
      const button = node("button", "minigame-quiz__choice", choices[choice]);
      button.type = "button";
      button.dataset.key = slot + 1;
      button.disabled = isDone;
      if (isDone) button.dataset.state = choice === 0 ? "right" : "wrong";
      button.addEventListener("click", () => answer(slot));
      list.append(button);
    });
    const heading = node("h2", "minigame-quiz__question", question);
    heading.tabIndex = -1;
    card.append(head, heading, list);
    if (isDone) {
      const note = node("div", "minigame-quiz__note");
      note.setAttribute("role", "status");
      const title = round.isRight ? "정답이에요!" : round.picked === -1 ? "시간이 다 됐어요" : "아쉬워요!";
      const more = node("small", "", `${t("출처")}: ${t(source[0])}`);
      note.append(node("strong", "", t(title)), node("p", "", why), more);
      const go = node("button", "primary-action", t(round.hearts === 0 || round.index === round.questions.length - 1 ? "결과 보기" : "다음 문제"));
      go.type = "button";
      go.addEventListener("click", next);
      card.append(note, go);
    }
    view.replaceChildren(card);
    if (isDone && !isDemo) view.querySelector(".primary-action").focus({ preventScroll: true });
    // 작은 화면에서도 답을 고르면 다음 버튼이, 새 문제에서는 문제가 보이게 합니다.
    if (view.parentElement) view.parentElement.scrollTop = isDone ? view.scrollHeight : 0;
  }

  render();
  return {
    view,
    focus: focusQuestion,
    update(ms) {
      clock += ms;
      sinceAnswer += ms;
      const wasOpen = round.picked === null;
      round.update(ms);
      if (wasOpen && round.picked !== null) {
        sinceAnswer = 0;
        onEvent("hurt");
        render();
      }
    },
    resize(next_) {
      size = next_;
      sceneOf = "";
      view.style.setProperty("--quiz-top", `${Math.round(size.top + getStage() + 6)}px`);
    },
    press() {},
    demo() {
      if (round.picked === null && round.total - round.left > 1500) answer(round.questions[round.index].order.indexOf(0));
      else if (round.picked !== null && sinceAnswer > 1800) next();
      return null;
    },
    key(key) {
      if (/^[1-4]$/.test(key)) {
        if (Number(key) <= round.questions[round.index].order.length) answer(Number(key) - 1);
        return true;
      }
      return false;
    },
    draw(context) {
      const { width, height, top } = size;
      const { theme } = round.questions[round.index];
      const stage = getStage();
      if (sceneOf !== theme) {
        scene = paintQuizScene(theme, width, height - top, stage - 16);
        sceneOf = theme;
      }
      context.drawImage(scene, 0, top, scene.width * 2, scene.height * 2);
      const isDone = round.picked !== null;
      const mood = !isDone ? (round.left < round.total * 0.3 ? "surprised" : "calm") : round.isRight ? "happy" : "sad";
      const hop = motion.isStill ? 0 : isDone && round.isRight ? Math.abs(Math.sin(sinceAnswer / 130)) * 16 * Math.max(0, 1 - sinceAnswer / 1300) : Math.floor(clock / 500) % 2;
      const y = top + stage - 10;
      oval(context, "rgba(74, 58, 112, 0.3)", width / 2, y - 4, 34, 6);
      context.drawImage(friend[mood], Math.round(width / 2 - 64), Math.round(y - 122 - hop));
      if (isDone && round.isRight && sinceAnswer < 1300) {
        drawNumber(context, `+${round.gain}`, width / 2 + 84, y - 70 - (motion.isStill ? 0 : Math.min(18, sinceAnswer / 30)), "#ffe08a", 4);
        if (!motion.isStill) {
          for (let i = 0; i < 14; i += 1) {
            const far = Math.min(1, sinceAnswer / 700) * (60 + (i % 4) * 22);
            const angle = (i / 14) * Math.PI * 2;
            rect(context, ["#ff8fa3", "#ffe08a", "#8fdda4", "#8cc4f0"][i % 4], width / 2 + Math.cos(angle) * far * 1.3, y - 60 + Math.sin(angle) * far * 0.6 + (sinceAnswer / 1300) ** 2 * 50, 6, 6);
          }
        }
      }
    },
    getHud: () => ({
      score: round.score, hearts: round.hearts, step: `${round.index + 1}/${round.questions.length}`,
      // 남은 시간은 막대로 보이고, 화면을 읽어 주는 프로그램에는 절반과 5초가 남았을 때 말합니다.
      ...(isTimed && { progress: round.left / round.total, turnLeft: round.picked === null ? Math.ceil(round.left / 1000) : 0, turnTotal: round.total / 1000 }),
    }),
    isOver: () => round.over,
    getResult: () => ({ score: round.score, isClear: round.right >= round.pass, line: "{total}문제 가운데 {count}문제를 맞혔어요", values: { count: round.right, total: round.questions.length } }),
  };
}
