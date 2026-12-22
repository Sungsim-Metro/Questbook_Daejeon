// 미니 게임의 규칙을 화면 없이 검사합니다. 실행: node --test apps/user-web/tests/test_minigames.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createMoleRound, ROUND_MS } from "../src/minigames/mole.js";
import { GAME_STRINGS_EN, GAME_STRINGS_JA, GAME_STRINGS_ZH } from "../src/minigames/strings.js";
import { createTashuRide } from "../src/minigames/tashu.js";

// 변수 의미: 매번 같은 순서로 나오는 0~1 난수입니다.
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const FRAME = 1000 / 60;

test("두더지 한 판은 시간이 다 되면 끝나고 네 종류가 모두 나온다", () => {
  const round = createMoleRound(seeded(7));
  const seen = new Set();
  let elapsed = 0;
  while (!round.over) {
    round.update(FRAME);
    elapsed += FRAME;
    round.holes.forEach((item) => item && seen.add(item.kind));
  }
  assert.ok(Math.abs(elapsed - ROUND_MS) < FRAME * 2);
  assert.deepEqual([...seen].sort(), ["friend", "gold", "helmet", "mole"]);
  assert.deepEqual(round.hit(0), { result: "miss", points: 0 });
});

test("안전모는 두 번 때려야 하고 친구를 때리면 점수가 0 아래로 내려가지 않는다", () => {
  const round = createMoleRound(seeded(1));
  const put = (kind) => { round.holes[0] = { kind, age: 200, stay: 900, hitAt: null, cracked: false }; };
  put("helmet");
  assert.equal(round.hit(0).result, "crack");
  assert.equal(round.hit(0).points, 30);
  // 이미 맞은 두더지는 점수를 또 주지 않습니다.
  assert.equal(round.hit(0).points, 0);
  put("friend");
  assert.equal(round.hit(0).points, -20);
  assert.equal(round.combo, 0);
  put("friend");
  assert.equal(round.hit(0).points, -10);
  assert.equal(round.score, 0);
});

test("타슈는 어떤 배치에서도 빈 길을 따라가면 부딪히지 않는다", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const ride = createTashuRide(seeded(seed));
    let frame = 0;
    while (ride.distance < 4000 && !ride.over) {
      const isObstacle = (item) => !["bread", "heart"].includes(item.kind);
      const next = Math.min(...ride.items.filter((item) => isObstacle(item) && !item.passed).map((item) => item.at));
      const blocked = ride.items.filter((item) => isObstacle(item) && item.at === next).map((item) => item.lane);
      // 사람처럼 0.3초에 한 번만 조작합니다.
      if (frame % 18 === 0 && blocked.includes(ride.lane)) {
        const open = [0, 1, 2].filter((lane) => !blocked.includes(lane)).sort((a, b) => Math.abs(a - ride.lane) - Math.abs(b - ride.lane))[0];
        ride.steer(Math.sign(open - ride.lane));
      }
      ride.update(FRAME);
      frame += 1;
    }
    assert.equal(ride.hearts, 3, `seed ${seed} ${Math.floor(ride.distance)}m`);
  }
});

test("타슈는 세 번 부딪히면 끝나고 길 밖으로 나가지 않는다", () => {
  const ride = createTashuRide(seeded(3));
  ride.steer(-1);
  ride.steer(-1);
  assert.equal(ride.lane, 0);
  let hurt = 0;
  for (let i = 0; i < 60 * 300 && !ride.over; i += 1) {
    ride.update(FRAME);
    hurt += ride.events.splice(0).filter((event) => event === "hurt" || event === "splash").length;
  }
  assert.ok(ride.over);
  assert.equal(ride.hearts, 0);
  assert.ok(hurt >= 3);
});

test("미니 게임 문구는 세 언어에 모두 있다", () => {
  const keys = Object.keys(GAME_STRINGS_EN).sort();
  assert.deepEqual(Object.keys(GAME_STRINGS_JA).sort(), keys);
  assert.deepEqual(Object.keys(GAME_STRINGS_ZH).sort(), keys);
});
