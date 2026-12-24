// 미니 게임의 규칙을 화면 없이 검사합니다. 실행: node --test apps/user-web/tests/test_minigames.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { BREADS, createOven } from "../src/minigames/bakery.js";
import { createBreadRain } from "../src/minigames/bites.js";
import { COLUMNS, createBlockYard, ROWS } from "../src/minigames/blocks.js";
import { createFlight } from "../src/minigames/flight.js";
import { createJumpRope } from "../src/minigames/jump.js";
import { createMemoryDeck } from "../src/minigames/memory.js";
import { BOX, createMergeBox, RADII } from "../src/minigames/merge.js";
import { createNongak } from "../src/minigames/nongak.js";
import { findPad, layoutPads } from "../src/minigames/pads.js";
import { createPoseTour, findMoves, readFace } from "../src/minigames/poses.js";
import { QUIZ_BANK } from "../src/minigames/quiz-bank.js";
import { QUIZ_THEMES } from "../src/minigames/quiz-scenes.js";
import { createQuizRound } from "../src/minigames/quiz.js";
import { addWin, CHARACTER_COUNTS, countWins, hasWin, syncWins } from "../src/minigames/rewards.js";
import { createShellTable, ROUNDS } from "../src/minigames/shell.js";
import { createSpaRound, ROUND_MS } from "../src/minigames/spa.js";
import { GAME_STRINGS_EN, GAME_STRINGS_JA, GAME_STRINGS_ZH } from "../src/minigames/strings.js";
import { createTashuRide } from "../src/minigames/tashu.js";

// 변수 의미: 매번 같은 순서로 나오는 0~1 난수입니다.
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const FRAME = 1000 / 60;
const LEVELS = [0, 1, 2];

test("온천 인증샷은 시간이 다 되면 끝나고 네 종류가 모두 나온다", () => {
  LEVELS.forEach((level) => {
    const seen = new Set();
    for (let seed = 1; seed <= 4; seed += 1) {
      const round = createSpaRound(level, seeded(seed), 3);
      let elapsed = 0;
      while (!round.over) {
        round.update(FRAME);
        elapsed += FRAME;
        round.holes.forEach((item) => item && seen.add(item.kind));
      }
      assert.ok(Math.abs(elapsed - ROUND_MS) < FRAME * 2);
      assert.deepEqual(round.hit(0), { result: "miss", points: 0 });
    }
    assert.deepEqual([...seen].sort(), ["asleep", "duck", "friend", "towel"]);
  });
});

test("수건은 두 번 눌러야 하고 자는 친구를 깨워도 점수가 0 아래로 내려가지 않는다", () => {
  const round = createSpaRound(1, seeded(1));
  const put = (kind) => { round.holes[0] = { kind, age: 200, stay: 900, hitAt: null, bare: false, figure: 0 }; };
  put("towel");
  assert.equal(round.hit(0).result, "bare");
  assert.equal(round.hit(0).points, 30);
  // 이미 찍은 친구는 점수를 또 주지 않습니다.
  assert.equal(round.hit(0).points, 0);
  put("asleep");
  assert.equal(round.hit(0).points, -20);
  assert.equal(round.combo, 0);
  put("asleep");
  assert.equal(round.hit(0).points, -10);
  assert.equal(round.score, 0);
});

/** 사람처럼 0.3초에 한 번만 조작하며 빈 길을 따라 끝까지 달린다. */
function rideSafely(level, seed) {
  const ride = createTashuRide(level, seeded(seed));
  for (let frame = 0; !ride.over && frame < 60 * 400; frame += 1) {
    const obstacles = ride.items.filter((item) => !["bread", "heart"].includes(item.kind));
    const next = Math.min(...obstacles.filter((item) => !item.passed).map((item) => item.at));
    const blocked = obstacles.filter((item) => item.at === next).map((item) => item.lane);
    if (frame % 18 === 0 && blocked.includes(ride.lane)) {
      const open = [0, 1, 2].filter((lane) => !blocked.includes(lane)).sort((a, b) => Math.abs(a - ride.lane) - Math.abs(b - ride.lane))[0];
      ride.steer(Math.sign(open - ride.lane));
    }
    ride.update(FRAME);
  }
  return ride;
}

test("타슈는 어떤 배치에서도 빈 길을 따라가면 대전역에 도착한다", () => {
  LEVELS.forEach((level) => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const ride = rideSafely(level, seed);
      assert.ok(ride.isClear, `level ${level} seed ${seed} ${Math.floor(ride.distance)}m`);
      assert.equal(ride.hearts, 3);
      assert.equal(ride.stop, 6);
    }
  });
});

test("타슈는 세 번 부딪히면 끝나고 길 밖으로 나가지 않는다", () => {
  const ride = createTashuRide(2, seeded(3));
  ride.steer(-1);
  ride.steer(-1);
  assert.equal(ride.lane, 0);
  for (let i = 0; i < 60 * 300 && !ride.over; i += 1) ride.update(FRAME);
  assert.ok(ride.over);
  assert.equal(ride.hearts, 0);
  assert.equal(ride.isClear, false);
});

test("야바위는 섞은 뒤에도 호두과자 그릇을 따라갈 수 있고 열 판이면 끝난다", () => {
  LEVELS.forEach((level) => {
    const table = createShellTable(level, seeded(level + 1));
    for (let i = 0; i < 60 * 300 && !table.over; i += 1) {
      table.update(FRAME);
      assert.deepEqual([...table.order].sort(), [...Array(table.bowls).keys()]);
      if (table.phase === "choose") assert.equal(table.choose(table.order.indexOf(table.prize)), true);
      else assert.equal(table.choose(0), null);
    }
    assert.ok(table.over);
    assert.equal(table.found, ROUNDS);
  });
  const table = createShellTable(1, seeded(5));
  for (let i = 0; i < 60 * 300 && !table.over; i += 1) {
    table.update(FRAME);
    if (table.phase === "choose") table.choose((table.order.indexOf(table.prize) + 1) % table.bowls);
  }
  assert.equal(table.hearts, 0);
  assert.equal(table.round, 3);
});

test("기억 카드는 모든 그림이 두 장씩이고 짝을 다 맞추면 끝난다", () => {
  LEVELS.forEach((level) => {
    const deck = createMemoryDeck(level, seeded(level + 3));
    assert.equal(deck.flip(0), null);
    while (deck.peek > 0) deck.update(FRAME);
    const kinds = [...new Set(deck.cards.map((card) => card.kind))];
    assert.equal(kinds.length, deck.pairs);
    const wrong = deck.cards.findIndex((card) => card.kind !== deck.cards[0].kind);
    assert.equal(deck.flip(0), "open");
    assert.equal(deck.flip(0), null);
    assert.equal(deck.flip(wrong), "wrong");
    kinds.forEach((kind, i) => {
      const [a, b] = deck.cards.flatMap((card, k) => (card.kind === kind ? [k] : []));
      assert.equal(deck.flip(a), "open");
      assert.equal(deck.flip(b), i === kinds.length - 1 ? "clear" : "match");
    });
    assert.ok(deck.over);
  });
});

test("화물칸은 한 줄이 차면 비우고, 가만히 두면 꼭대기에서 끝난다", () => {
  const yard = createBlockYard(1, seeded(2));
  yard.grid[ROWS - 1] = Array(COLUMNS).fill(1);
  yard.drop();
  assert.equal(yard.lines, 1);
  assert.ok(yard.grid[ROWS - 1].some((cell) => cell < 0));
  LEVELS.forEach((level) => {
    const idle = createBlockYard(level, seeded(4));
    for (let i = 0; i < 60 * 600 && !idle.over; i += 1) idle.update(FRAME);
    assert.ok(idle.over);
    assert.equal(idle.isClear, false);
    assert.equal(idle.move(1), false);
  });
});

test("짐은 어떤 조작에도 칸 밖으로 나가거나 겹치지 않는다", () => {
  const random = seeded(9);
  const yard = createBlockYard(2, random);
  const moves = [() => yard.move(-1), () => yard.move(1), () => yard.turn(), () => yard.soft(), () => yard.drop()];
  for (let i = 0; i < 4000 && !yard.over; i += 1) {
    moves[Math.floor(random() * moves.length)]();
    if (yard.over) break;
    yard.getCells(yard.piece).forEach(([x, y]) => {
      assert.ok(x >= 0 && x < COLUMNS && y < ROWS);
      assert.ok(y < 0 || yard.grid[y][x] < 0);
    });
  }
});

test("같은 친구 둘이 닿으면 한 단계 큰 친구가 되고 상자를 벗어나지 않는다", () => {
  const same = createMergeBox(0, () => 0);
  same.drop(180);
  assert.equal(same.drop(180), false);
  for (let i = 0; i < 120; i += 1) same.update(FRAME);
  same.drop(180);
  for (let i = 0; i < 120; i += 1) same.update(FRAME);
  assert.deepEqual(same.balls.map((ball) => ball.kind), [1]);

  LEVELS.forEach((level) => {
    const random = seeded(level + 6);
    const box = createMergeBox(level, random);
    for (let i = 0; i < 60 * 400 && !box.over; i += 1) {
      if (i % 45 === 0) box.drop(random() * BOX.width);
      box.update(FRAME);
      box.balls.forEach((ball) => {
        assert.ok(Number.isFinite(ball.x) && Number.isFinite(ball.y) && ball.r === RADII[ball.kind]);
        assert.ok(ball.x >= ball.r - 1 && ball.x <= BOX.width - ball.r + 1 && ball.y <= BOX.height - ball.r + 1);
        // 합쳐질 때 밀린 공이 하늘로 튀어 오르면 그 자리에서 끝나 버립니다.
        assert.ok(ball.y > -ball.r - 40, `level ${level} y ${ball.y}`);
      });
    }
    assert.ok(box.over, `level ${level}`);
  });
});

test("빵은 한 번 밀 때 한 번만 합쳐지고, 움직이지 않으면 새 빵이 나오지 않는다", () => {
  const oven = createOven(1, seeded(1));
  oven.cells = [0, 0, 0, 0, 1, -1, 1, -1, ...Array(8).fill(-1)];
  oven.slide("left");
  assert.deepEqual(oven.cells.slice(0, 2), [1, 1]);
  assert.equal(oven.cells[4], 2);
  assert.equal(oven.score, 4 + 4 + 8);
  oven.cells = [0, 1, 0, 1, ...Array(12).fill(-1)];
  assert.equal(oven.slide("left"), null);
  oven.cells = [BREADS.length - 2, BREADS.length - 2, ...Array(14).fill(-1)];
  oven.slide("left");
  assert.ok(oven.isClear);
  LEVELS.forEach((level) => {
    const random = seeded(level + 2);
    const game = createOven(level, random);
    const burnt = game.cells.flatMap((kind, i) => (kind === -2 ? [i] : []));
    for (let i = 0; i < 20000 && !game.over; i += 1) game.slide(["left", "right", "up", "down"][Math.floor(random() * 4)]);
    assert.ok(game.over, `level ${level}`);
    // 탄 빵은 끝까지 제자리에 있습니다.
    assert.deepEqual(game.cells.flatMap((kind, i) => (kind === -2 ? [i] : [])), burnt);
  });
});

test("하늘 비행은 빈틈을 맞추면 스카이타워에 도착하고, 가만히 있으면 끝난다", () => {
  LEVELS.forEach((level) => {
    for (let seed = 1; seed <= 15; seed += 1) {
      const flight = createFlight(level, seeded(seed));
      for (let i = 0; i < 60 * 300 && !flight.over; i += 1) {
        const gate = flight.gates.find((item) => item.at - flight.distance > -0.075);
        if (flight.y > (gate ? gate.center : 0.45) + 0.045 && flight.speedY > -0.1) flight.flap();
        flight.update(FRAME);
      }
      assert.ok(flight.isClear, `level ${level} seed ${seed} ${flight.passed}`);
    }
    const idle = createFlight(level, seeded(1));
    for (let i = 0; i < 60 * 300 && !idle.over; i += 1) idle.update(FRAME);
    assert.equal(idle.hearts, 0);
    assert.equal(idle.isClear, false);
  });
});

test("미니 게임 문구는 세 언어에 모두 있다", () => {
  const keys = Object.keys(GAME_STRINGS_EN).sort();
  assert.deepEqual(Object.keys(GAME_STRINGS_JA).sort(), keys);
  assert.deepEqual(Object.keys(GAME_STRINGS_ZH).sort(), keys);
});

const PLAYERS = [1, 2, 3, 4];

test("퀴즈 문제는 네 언어 모두 보기 네 개와 풀이, 출처를 갖춘다", () => {
  QUIZ_BANK.forEach(([theme, hard, [source, url], texts]) => {
    assert.ok(QUIZ_THEMES[theme] && [1, 2, 3].includes(hard) && source && url.startsWith("https://"), theme);
    assert.deepEqual(Object.keys(texts).sort(), ["en", "ja", "ko", "zh"]);
    Object.values(texts).forEach(([question, choices, why]) => {
      assert.ok(question && why);
      assert.equal(new Set(choices).size, 4, question);
    });
  });
});

test("퀴즈는 열 주제에서 한 문제씩 내고, 세 번 틀리거나 시간이 다 되면 끝난다", () => {
  LEVELS.forEach((level) => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const round = createQuizRound(level, seeded(seed));
      assert.equal(new Set(round.questions.map(({ theme }) => theme)).size, 10);
      while (!round.over) {
        const { order } = round.questions[round.index];
        assert.equal(order.length, level === 0 ? 3 : 4);
        assert.equal(round.choose(order.indexOf(0)), true);
        assert.equal(round.choose(0), null);
        round.next();
      }
      assert.deepEqual([round.right, round.hearts], [10, 3]);
    }
    const late = createQuizRound(level, seeded(1));
    for (let i = 0; i < 3; i += 1) {
      late.update(60000);
      assert.equal(late.picked, -1);
      late.next();
    }
    assert.ok(late.over && late.right === 0 && late.score === 0);
  });
});

test("단체 줄넘기는 다 같이 때를 맞추면 성공하고, 한 명만 안 뛰어도 걸린다", () => {
  LEVELS.forEach((level) => PLAYERS.forEach((players) => {
    const play = (count) => {
      const rope = createJumpRope(level, players, seeded(players + level));
      for (let i = 0; i < 60 * 200 && !rope.over; i += 1) {
        if (rope.getLeft() <= rope.getAirTime() / 2 + 10) for (let k = 0; k < count; k += 1) rope.jump(k);
        rope.update(FRAME);
      }
      return rope;
    };
    const good = play(players);
    assert.ok(good.isClear && good.hearts === 3, `level ${level} players ${players}`);
    const bad = play(players - 1);
    assert.ok(bad.over && !bad.isClear && bad.count === 0);
  }));
});

test("농악 합주는 장단을 맞추면 끝까지 가고, 치지 않으면 흥이 떨어져 끝난다", () => {
  LEVELS.forEach((level) => PLAYERS.forEach((players) => {
    const band = createNongak(level, players, seeded(7));
    while (!band.over) {
      band.notes.forEach((note) => { if (note.state === "wait" && note.at <= band.time) assert.equal(band.hit(note.lane), "perfect"); });
      band.update(FRAME);
    }
    assert.ok(band.isClear && band.hits === band.notes.length && band.together > 0);
    const idle = createNongak(level, players, seeded(7));
    while (!idle.over) idle.update(FRAME);
    assert.ok(!idle.isClear && idle.score === 0);
  }));
});

test("발판은 화면 안에 있고 서로 겹치지 않는다", () => {
  [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 800, height: 600 }].forEach((size) => PLAYERS.forEach((count) => {
    const layout = layoutPads(count, size);
    layout.pads.forEach((pad, i) => {
      assert.ok(pad.x >= 0 && pad.x + pad.w <= size.width && pad.y + pad.h <= size.height);
      assert.equal(findPad(layout, pad.x + pad.w / 2, pad.y + pad.h / 2), i);
    });
  }));
});

test("상 난이도 퀴즈는 주제마다 어려운 문제를 세 개 넘게 두고 그 가운데서만 낸다", () => {
  Object.keys(QUIZ_THEMES).forEach((theme) => {
    assert.ok(QUIZ_BANK.filter(([name, hard]) => name === theme && hard === 3).length >= 3, theme);
  });
  const round = createQuizRound(2, seeded(3));
  round.questions.forEach(({ texts }) => assert.equal(QUIZ_BANK.find((row) => row[3] === texts)[1], 3));
});

test("온천 인증샷은 난이도마다 목표만큼 찍어야 이긴다", () => {
  LEVELS.forEach((level) => {
    const round = createSpaRound(level, seeded(2), 3);
    // 나온 지 0.35초가 지난 친구만 누르는, 사람과 비슷한 빠르기입니다.
    for (let frame = 0; !round.over; frame += 1) {
      const hole = round.holes.findIndex((item) => item && item.kind !== "asleep" && item.hitAt === null && item.age >= 350);
      if (frame % 12 === 0 && hole >= 0) round.hit(hole);
      round.update(FRAME);
    }
    assert.ok(round.isClear, `level ${level} ${round.caught}/${round.goal}`);
    const idle = createSpaRound(level, seeded(2), 3);
    while (!idle.over) idle.update(FRAME);
    assert.equal(idle.isClear, false);
  });
});

test("게임 뱃지는 난이도마다 한 번만 받고, 수가 차면 게임 꿈돌이를 알린다", async () => {
  const saved = new Map();
  globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  globalThis.document ??= new EventTarget();
  const tiers = [];
  ["quiz", "jump", "nongak", "tashu", "spa", "blocks", "merge"].forEach((game) => LEVELS.forEach((level) => {
    const { isNew, tier } = addWin(game, level);
    assert.ok(isNew);
    if (tier) tiers.push([tier, countWins()]);
  }));
  assert.deepEqual(tiers, CHARACTER_COUNTS.map((count, i) => [i + 1, count]));
  assert.deepEqual(addWin("quiz", 0), { isNew: false, tier: 0 });

  // 서버에 닿지 못하면 올릴 목록이 남고, 닿으면 서버의 기록으로 맞춥니다.
  await assert.rejects(syncWins(async () => { throw new Error("offline"); }));
  const calls = [];
  const send = async (wins) => { calls.push(wins.length); return { wins: [{ game: "quiz", level: 0 }], unlockedGgumdori: [{ id: "ggumdori_game_1" }] }; };
  assert.deepEqual(await syncWins(send), { unlocked: [{ id: "ggumdori_game_1" }], isChanged: true });
  assert.equal((await syncWins(send)).isChanged, false);
  assert.deepEqual(calls, [21, 0]);
  assert.ok(hasWin("quiz", 0) && !hasWin("quiz", 1));
});

/**
 * 입력: 난이도, 난수 씨앗, 사람처럼 움직이는지(false 면 입만 벌리고 가만히 있음).
 * 출력: 끝난 한 판.
 * 역할: 휴대폰에서처럼 0.12초마다 얼굴을 찾고, 1초에 창 너비만큼 움직이는 사람을 흉내 낸다.
 * 호출 예시: eatBreads(2, 1, true)
 */
function eatBreads(level, seed, isMoving) {
  const rain = createBreadRain(level, seeded(seed));
  const [tall, y] = [1.33, 0.9];
  let x = 0.5;
  let mouth = { x, y, reach: 0.11, isOpen: !isMoving };
  for (let frame = 0; !rain.over; frame += 1) {
    if (isMoving) {
      const left = (item) => (y - item.y) / item.speed;
      const target = rain.items.filter((item) => item.kind !== "pepper" && item.y < y + 0.05).sort((a, b) => left(a) - left(b))[0];
      if (target) x += Math.max(-1 / 60, Math.min(1 / 60, target.x - x));
      const isNear = (item, far) => Math.hypot(item.x - x, item.y - y) < far;
      if (frame % 7 === 0) mouth = { x, y, reach: 0.11, isOpen: Boolean(target && isNear(target, 0.17)) && !rain.items.some((item) => item.kind === "pepper" && isNear(item, 0.2)) };
    }
    rain.update(FRAME, [mouth], tall);
  }
  return rain;
}

test("빵 받아먹기는 따라다니면 이길 수 있고, 입만 벌리고 있으면 이기지 못한다", () => {
  LEVELS.forEach((level) => {
    const seeds = [...Array(20).keys()];
    const won = seeds.filter((seed) => eatBreads(level, seed + 1, true).isClear).length;
    assert.ok(won >= [18, 16, 8][level], `level ${level}: ${won}/20`);
    assert.equal(seeds.filter((seed) => eatBreads(level, seed + 1, false).isClear).length, 0, `level ${level}`);
  });
});

test("빵 받아먹기에서 고추를 세 번 먹으면 끝나고, 둘이 함께 먹을 수 있다", () => {
  const rain = createBreadRain(0, seeded(1));
  const put = (kind, x) => rain.items.push({ kind, art: kind, x, y: 0.5, speed: 1 });
  const mouths = [{ x: 0.3, y: 0.5, reach: 0.1, isOpen: true }, { x: 0.7, y: 0.5, reach: 0.1, isOpen: true }];
  put("bread", 0.3);
  put("cake", 0.7);
  rain.update(FRAME, mouths, 1.33);
  assert.deepEqual([rain.eaten, rain.score], [2, 10 + 51]);
  for (let i = 0; i < 3; i += 1) { put("pepper", 0.3); rain.update(FRAME, mouths, 1.33); }
  assert.ok(rain.over && !rain.isClear && rain.hearts === 0);
});

test("표정 여행은 동작을 버티면 넘어가고, 하지 않으면 세 번 만에 끝난다", () => {
  LEVELS.forEach((level) => {
    const tour = createPoseTour(level, seeded(level + 1));
    let last = null;
    while (!tour.over) {
      if (tour.moves !== last?.moves) { assert.notEqual(tour.stop, last?.stop); last = { stop: tour.stop, moves: tour.moves }; }
      // 0.9초 뒤에 따라 하는 사람입니다.
      tour.update(FRAME, new Set(tour.total - tour.left > 900 ? tour.moves : []));
    }
    assert.ok(tour.isClear && tour.hearts === 3 && tour.count === tour.goal);
    const idle = createPoseTour(level, seeded(3));
    while (!idle.over) idle.update(FRAME, new Set());
    assert.ok(!idle.isClear && idle.count === 0);
  });
});

test("얼굴 자리에서 고갯짓을 알아본다", () => {
  // 화면의 가로와 세로가 다르므로 세로 값은 창 비율(0.75)로 나눠 적습니다.
  const pose = ({ angle = 0, nod = 0.3, size = 0.4, isOpen = false } = {}) => ({
    size, angle, turn: 1, isOpen,
    spots: { eyes: { x: 0.5, y: 0.5 }, nose: { x: 0.5 - Math.sin(angle) * nod * size, y: 0.5 + Math.cos(angle) * nod * size * 0.75 } },
  });
  const read = (change) => readFace(pose(change), 0.75);
  const base = read();
  const moves = (change) => [...findMoves(read(change), base)];
  assert.deepEqual(moves({}), []);
  assert.deepEqual(moves({ angle: -0.35 }), ["left"]);
  assert.deepEqual(moves({ angle: 0.35 }), ["right"]);
  assert.deepEqual(moves({ nod: 0.2 }), ["up"]);
  assert.deepEqual(moves({ nod: 0.4 }), ["down"]);
  assert.deepEqual(moves({ size: 0.52 }), ["near"]);
  assert.deepEqual(moves({ angle: 0.35, isOpen: true }), ["open", "right"]);
});

test("카메라 게임이 부르는 폭신한 그림이 모두 있다", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const poses = read("../src/minigames/poses.js");
  const names = [
    ...[...poses.matchAll(/\bart: "(\w+)"/g)].map(([, name]) => name),
    ...["calm", "happy", "sad", "open"].map((mood) => `ggumdori-${mood}`),
    ...[...read("../src/minigames/bites.js").match(/BREADS = \[(.+)\]/)[1].matchAll(/"(\w+)"/g)].map(([, name]) => name),
    ...[...read("../src/minigames/index.js").matchAll(/"soft:([\w-]+)"/g)].map(([, name]) => name),
    "strawberry", "pepper", "basket",
  ];
  assert.ok(names.length > 20);
  names.forEach((name) => assert.ok(existsSync(new URL(`../public/assets/camera-games/${name}.webp`, import.meta.url)), name));
});
