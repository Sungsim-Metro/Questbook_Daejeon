// 화면 위쪽 산책로에 사는 캐릭터들입니다. 대표 한 명과 함께 걷는 친구 세 명까지 섭니다.
// 무대는 화면 맨 위에 늘 붙어 있습니다. 배경을 누르면 대표가 그 자리로 걷고 친구들이 따라옵니다.
// 캐릭터를 끌면 들려 다니고, 초점을 둔 채 방향키로도 움직입니다.
//
// 한 명의 걷기·말풍선·끌기는 companion-actor.js, 캐릭터마다 다른 말은 companion-lines.js 에 있습니다.
//
// app.js 는 이 파일을 직접 부르지 않고 이벤트만 보냅니다.
//   questbook:companion { ref, name }              대표 캐릭터가 바뀜
//   questbook:friends { friends, joinedId }        함께 걷는 친구 [{ id, ref, name }]. 방금 고른 친구는 인사합니다
//   questbook:emote { emotion, text, ref }         상황에 맞는 반응. ref 를 주면 그 그림의 캐릭터만 움직입니다
//   questbook:tips { tips }                        먼저 말을 걸 때 쓸 소식 [{ id, emotion, text, message }].
//                                                  말하기 직전에 questbook:need-tips 를 보내면 바로 돌아옵니다
//   questbook:dance                                다 같이 춤추기
// 캐릭터를 누르면 questbook:talk { ref, name, tip, line } 을 보내 대화를 엽니다. (companion-talk.js)
import { REACTIONS } from "./ggumdori-sprite.js";
import { createActor, lineUp, pickSpot, SPRITE_SIZE } from "./companion-actor.js";
import { getLines, getLineText, pickTalk, SHOW_LINE, SHOWS } from "./companion-lines.js";
import { formatMessage, SUPPORTED_UI_LANGUAGES, getLanguageMeta } from "./i18n/index.js";
import { toTraditional } from "./i18n/traditional.js";

// 혼자 거닐 때와 사용자가 부를 때의 빠르기(초당 px)입니다.
const STROLL_SPEED = 34;
const WALK_SPEED = 120;
// 방향키 한 번에 걷는 거리입니다.
const KEY_STEP = 36;
// 마주 보고 이야기할 때의 거리입니다.
const TALK_GAP = 84;
// 사용자가 옮겨 둔 자리에 이만큼 머문 뒤 다시 혼자 거닙니다.
const STAY_AFTER_MOVE = 20000;
const SLEEP_AFTER = 45000;
// 옆에서 이런 동작을 하면 다른 캐릭터도 따라 합니다.
const CATCHING = new Set(["dance", "twist", "sing", "cheer", "spin"]);
const GLAD = new Set(["happy", "love", "excited", "cheer"]);

// 같은 소식을 다시 꺼내기까지 기다리는 시간입니다.
const TIP_REPEAT_AFTER = 30 * 60 * 1000;

// 소식을 건넨 뒤 이 안에 누르면 그 소식에 답한 것으로 봅니다.
const TIP_ANSWER_WITHIN = 12 * 1000;

// 지도를 만진 뒤 이만큼은 옆에서 움직이거나 말을 걸지 않습니다.
const QUIET_AFTER_MAP = 8 * 1000;

// 화면을 처음 열 때 한 번씩만 건네는 말입니다.
const GREETINGS = {
  home: ["wave", "저를 누르면 여행을 도와드릴게유!"],
  quests: ["surprised", "새 퀘스트가 있을까유?"],
  today: ["think", "오늘 갈 데를 적어 봐유"],
  games: ["excited", "한 판 하고 갈까유?"],
  collection: ["love", "친구들을 모아 봐유"],
  me: ["happy", "여기까지 잘 왔슈"],
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function startCompanions(stage) {
  const body = document.body;
  const systemMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const greeted = new Set();
  const leaderButton = stage.querySelector(".companion");
  const blankButton = leaderButton.cloneNode(true);

  // 맨 앞이 늘 대표입니다. [{ id, ref, tapCount, actor }]
  const cast = [];
  // 이야기나 춤처럼 여러 동작이 이어지는 장면입니다. 번호가 바뀌면 앞 장면의 남은 동작은 하지 않습니다.
  let scene = 0;
  let sceneTimers = [];
  let actTimer = 0;
  let showCount = 0;
  let lastTalk = null;
  // app.js 가 알려 준 소식과, 소식마다 마지막으로 말한 시각입니다.
  let tips = [];
  const toldAt = new Map();
  // 방금 소식을 말했으면 다음 차례에는 잡담을 합니다.
  let isTold = false;
  let lastTouch = performance.now();
  let lastMapTouch = -Infinity;

  // 설정에서 가만히 있게 했거나, 시트를 읽거나 지도를 보는 중이면 스스로 움직이지 않습니다.
  const isCalm = () => body.dataset.calmCompanion === "true"
    || performance.now() - lastMapTouch < QUIET_AFTER_MAP
    || Boolean(document.querySelector(".quest-sheet:not([hidden])"));
  const isStill = () => systemMotion.matches || body.dataset.reducedMotion === "true";
  const isAppOpen = () => document.querySelector("#app-views")?.hidden === false;
  // 앱이 문서에 적어 둔 언어로 말합니다.
  const getLanguage = () => SUPPORTED_UI_LANGUAGES
    .find((language) => getLanguageMeta(language).html === document.documentElement.lang) || "kor";
  const phrase = (korean, values = {}) => formatMessage(korean, values, getLanguage());
  const read = (line) => {
    const language = getLanguage();
    const text = getLineText(line, language);
    return language === "cht" ? toTraditional(text) : text;
  };
  const speak = (member, line) => member.actor.react(line[0], read(line));
  const isAsleep = () => performance.now() - lastTouch > SLEEP_AFTER;

  // 이어지던 이야기나 춤을 멈추고 새 동작으로 넘어갑니다.
  function endScene() {
    scene += 1;
    sceneTimers.forEach((timer) => window.clearTimeout(timer));
    sceneTimers = [];
  }
  const later = (wait, run) => sceneTimers.push(window.setTimeout(run, wait));

  function createMember(id, ref, button) {
    const member = { id, ref, tapCount: 0 };
    const others = () => cast.filter((item) => item !== member);
    member.actor = createActor(stage, button, {
      isStill,
      getOthers: () => others().map((item) => item.actor.getPosition()),
      onTap() {
        endScene();
        const { taps } = getLines(member.ref);
        const line = taps[member.tapCount % taps.length];
        member.tapCount += 1;
        cast.forEach((item) => item.actor.say(""));
        const canTalk = isAppOpen();
        member.actor.react(line[0], canTalk ? "" : read(line));
        if (CATCHING.has(line[0])) later(260, () => others().forEach((item) => item.actor.react(line[0])));
        // 마이페이지에서 진동을 껐으면 울리지 않습니다.
        if (body.dataset.vibration !== "false") navigator.vibrate?.(12);
        // 로그인하기 전에는 알려 줄 것이 없어 인사만 합니다.
        if (!canTalk) return;
        // 방금 건넨 소식이면 그 이야기부터 잇고, 한참 지났으면 새로 인사합니다.
        const tip = member.tip && Date.now() - toldAt.get(member.tip.id) < TIP_ANSWER_WITHIN ? member.tip : null;
        member.tip = null;
        document.dispatchEvent(new CustomEvent("questbook:talk", {
          detail: { ref: member.ref, name: member.name, tip, line: { emotion: line[0], text: read(line) } },
        }));
      },
      onLift() {
        endScene();
        others().forEach((item) => item.actor.react("surprised"));
      },
      onDrop() {
        member.actor.react("happy", phrase("여기가 좋구먼유!"));
        member.actor.rest(STAY_AFTER_MOVE);
      },
      onIdle: () => stroll(member),
    });
    button.addEventListener("keydown", (event) => {
      const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      endScene();
      lastTouch = performance.now();
      member.actor.stopWalking();
      member.actor.calm();
      member.actor.walkTo(member.actor.getPosition() + direction * KEY_STEP, WALK_SPEED, STAY_AFTER_MOVE);
    });
    return member;
  }

  // 혼자 거닐기. 오래 만지지 않으면 그 자리에서 좁니다.
  function stroll(member) {
    const { actor } = member;
    const wait = 2600 + Math.random() * 3600;
    if (document.hidden || isStill() || isCalm() || !actor.isFree()) {
      actor.rest(wait);
    } else if (isAsleep()) {
      actor.sprite.setBase("sleepy");
      actor.rest(2000);
    } else if (actor.getLimit() > 40) {
      const others = cast.filter((item) => item !== member).map((item) => item.actor.getPosition());
      actor.walkTo(pickSpot(actor.getLimit(), others), STROLL_SPEED, wait);
    } else {
      actor.sprite.setBase("idle");
      actor.rest(wait);
    }
  }

  // 대표가 x 로 가고 친구들이 양옆에 섭니다. 서로 엇갈리지 않게 왼쪽 친구부터 왼쪽 자리를 줍니다.
  function gather(x, onArrive) {
    const [leader, ...friends] = cast;
    const spots = lineUp(x, cast.length, leader.actor.getLimit());
    const walks = [[leader, spots.leader], ...friends
      .sort((a, b) => a.actor.getPosition() - b.actor.getPosition())
      .map((friend, index) => [friend, spots.friends[index]])];
    let waiting = walks.length;
    walks.forEach(([member, spot]) => {
      member.actor.calm();
      member.actor.walkTo(spot, WALK_SPEED, STAY_AFTER_MOVE, () => {
        waiting -= 1;
        if (waiting === 0) onArrive?.();
      });
    });
  }

  // 모여 서서 같은 동작을 차례로 함께 합니다.
  function dance() {
    endScene();
    lastTouch = performance.now();
    const show = SHOWS[showCount % SHOWS.length];
    showCount += 1;
    const mine = scene;
    gather(cast[0].actor.getLimit() / 2, () => {
      // 모이는 사이에 다른 일을 시켰으면 춤추지 않습니다.
      if (scene !== mine) return;
      let wait = 0;
      show.forEach((emotion, index) => {
        later(wait, () => cast.forEach((member, order) => {
          member.actor.react(emotion, index === 0 && order === 0 ? read(SHOW_LINE) : "");
        }));
        wait += REACTIONS[emotion];
      });
    });
  }

  // 둘이 다가가 한마디씩 주고받습니다.
  function talk() {
    const { from, to, first, reply } = pickTalk(cast.map((member) => member.ref), lastTalk);
    lastTalk = first;
    const speaker = cast[from];
    const listener = cast[to];
    listener.actor.holdFor(6000);
    const there = listener.actor.getPosition();
    // 설 수 있는 양옆 가운데 다른 친구와 덜 겹치는 쪽에 섭니다.
    const others = cast.filter((member) => member !== speaker && member !== listener).map((member) => member.actor.getPosition());
    const getRoom = (x) => (x < 0 || x > speaker.actor.getLimit() ? -1 : Math.min(TALK_GAP, ...others.map((other) => Math.abs(other - x))));
    const isLeft = getRoom(there - TALK_GAP) > getRoom(there + TALK_GAP);
    const mine = scene;
    speaker.actor.walkTo(there + (isLeft ? -TALK_GAP : TALK_GAP), WALK_SPEED / 2, 9000, () => {
      if (scene !== mine) return;
      speaker.actor.sprite.setFacing(isLeft ? 1 : -1);
      listener.actor.sprite.setFacing(isLeft ? -1 : 1);
      speak(speaker, first);
      const answerAt = Math.max(2000, REACTIONS[first[0]] - 400);
      listener.actor.holdFor(answerAt + 500);
      later(answerAt, () => {
        speaker.actor.say("");
        speak(listener, reply);
      });
    });
  }

  // 지금 도움이 될 소식을 하나 말합니다. 누르면 그 이야기로 대화를 이어 갑니다.
  function tell() {
    const now = Date.now();
    document.dispatchEvent(new CustomEvent("questbook:need-tips"));
    const tip = tips.find(({ id }) => now - (toldAt.get(id) ?? -Infinity) > TIP_REPEAT_AFTER);
    if (!tip) return false;
    toldAt.set(tip.id, now);
    cast.forEach((item) => { item.tip = null; });
    cast[0].tip = tip;
    cast[0].actor.react(tip.emotion, tip.text);
    // 말풍선은 곧 사라지므로 화면을 읽어 주는 프로그램에는 따로 알립니다.
    const announcer = document.querySelector("#app-announcer");
    if (announcer) announcer.textContent = tip.text;
    return true;
  }

  // 쓸모 있는 소식과 잡담을 번갈아 말합니다. 전할 소식이 없으면 잡담만 합니다. 앱을 만지지 않거나 대화 중이면 조용합니다.
  function act() {
    const isQuiet = Boolean(body.dataset.talkOpen) || document.hidden || isStill() || isCalm() || isAsleep() || !isAppOpen();
    if (!isQuiet && cast.every((member) => member.actor.isFree())) {
      endScene();
      isTold = !isTold && tell();
      if (isTold) {
        // 소식을 말했으면 이번에는 잡담을 하지 않습니다.
      } else if (cast.length > 1 && Math.random() < 0.55) {
        talk();
      } else {
        const member = pick(cast);
        speak(member, pick(getLines(member.ref).idle));
      }
    }
    // 앱을 가렸으면 예약하지 않고, 돌아왔을 때 다시 시작합니다.
    if (!document.hidden) actTimer = window.setTimeout(act, 12000 + Math.random() * 9000);
  }

  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(actTimer);
    if (!document.hidden) actTimer = window.setTimeout(act, 12000 + Math.random() * 9000);
  });

  function onViewChange() {
    endScene();
    cast.forEach(({ actor }, index) => {
      actor.settle();
      actor.sprite.setBase("idle");
      actor.rest(3200 + index * 900);
    });
    window.clearTimeout(actTimer);
    actTimer = window.setTimeout(act, 9000);

    const view = body.dataset.activeView;
    if (isAppOpen() && GREETINGS[view] && !greeted.has(view)) {
      greeted.add(view);
      const [emotion, korean] = GREETINGS[view];
      cast.forEach(({ actor }) => actor.say(""));
      cast[0].actor.react(emotion, phrase(korean));
    }
  }

  function setFigure(member, ref, name) {
    if (member.ref !== ref) member.tapCount = 0;
    member.ref = ref;
    member.name = name;
    member.actor.button.setAttribute("aria-label", phrase("{name}에게 물어보기", { name: phrase(name) }));
    return member.actor.setFigure(ref);
  }

  // 목록에서 빠진 친구를 보내고, 새 친구를 무대 끝에서 걸어 나오게 합니다.
  function setFriends(friends, joinedId) {
    const isSame = friends.length === cast.length - 1 && friends.every(({ id }) => cast.some((member) => member.id === id));
    if (!isSame) endScene();
    for (let index = cast.length - 1; index > 0; index -= 1) {
      if (!friends.some(({ id }) => id === cast[index].id)) cast.splice(index, 1)[0].actor.remove();
    }
    friends.forEach(({ id, ref, name }) => {
      let member = cast.find((item) => item.id === id);
      if (!member) {
        const button = blankButton.cloneNode(true);
        button.classList.add("companion--friend");
        stage.append(button);
        member = createMember(id, ref, button);
        cast.push(member);
        const limit = member.actor.getLimit();
        const others = cast.slice(0, -1).map((item) => item.actor.getPosition());
        const spot = pickSpot(limit, others);
        member.actor.sprite.setStill(isStill());
        member.actor.moveTo(spot < limit / 2 ? 0 : limit, 0);
        member.actor.walkTo(spot, WALK_SPEED, 6000, () => {
          if (id === joinedId) speak(member, getLines(ref).taps.find(([emotion]) => emotion === "wave") || getLines(ref).taps[0]);
        });
      }
      void setFigure(member, ref, name);
    });
  }

  // 배경의 빈 곳을 누르면 그 자리로 걸어갑니다. 버튼과 카드를 누른 것은 건드리지 않습니다.
  document.querySelector("#app-stage")?.addEventListener("click", (event) => {
    if (event.target.closest("button")) return;
    endScene();
    gather(event.clientX - stage.getBoundingClientRect().left - SPRITE_SIZE / 2);
  });

  window.addEventListener("resize", () => cast.forEach(({ actor }) => actor.settle()));

  // 손가락이나 커서가 있는 쪽을 바라봅니다.
  // 움직임은 화면 한 장에 여러 번 오므로 마지막 자리만 봅니다.
  let pointer = null;
  const look = (event) => {
    if (!pointer) {
      window.requestAnimationFrame(() => {
        const { x, y } = pointer;
        pointer = null;
        cast.forEach(({ actor }) => actor.sprite.lookAt(x, y));
      });
    }
    pointer = { x: event.clientX, y: event.clientY };
  };
  window.addEventListener("pointermove", look, { passive: true });
  window.addEventListener("pointerdown", (event) => {
    if (isAsleep()) cast.forEach(({ actor }) => actor.sprite.setBase("idle"));
    lastTouch = performance.now();
    if (event.target.closest?.(".home-map")) lastMapTouch = lastTouch;
    look(event);
  }, { passive: true });

  document.addEventListener("questbook:companion", (event) => void setFigure(cast[0], event.detail.ref, event.detail.name));
  document.addEventListener("questbook:friends", (event) => setFriends(event.detail.friends, event.detail.joinedId));
  document.addEventListener("questbook:dance", dance);
  document.addEventListener("questbook:tips", (event) => { tips = event.detail.tips; });
  document.addEventListener("questbook:emote", ({ detail: { emotion, text, ref } }) => {
    endScene();
    cast.forEach(({ actor }) => actor.say(""));
    lastTouch = performance.now();
    (cast.find((member) => ref && member.ref === ref) || cast[0]).actor.react(emotion, text);
    if (ref) return;
    if (GLAD.has(emotion)) later(300, () => cast.slice(1).forEach(({ actor }) => actor.react("cheer")));
  });

  const applyMotion = () => cast.forEach(({ actor }) => actor.sprite.setStill(isStill()));
  new MutationObserver((records) => {
    if (records.some((record) => record.attributeName === "data-active-view")) onViewChange();
    else applyMotion();
  }).observe(body, { attributes: true, attributeFilter: ["data-active-view", "data-reduced-motion"] });
  const views = document.querySelector("#app-views");
  if (views) new MutationObserver(onViewChange).observe(views, { attributes: true, attributeFilter: ["hidden"] });
  systemMotion.addEventListener("change", applyMotion);

  const leader = createMember("leader", "/assets/ggumdori/default-1.gif", leaderButton);
  cast.push(leader);
  void leader.actor.setFigure(leader.ref);
  applyMotion();
  leader.actor.moveTo(leader.actor.getLimit() / 2, 0);
  onViewChange();
}

const stage = document.querySelector("#companion-stage");
if (stage) {
  startCompanions(stage);
}
