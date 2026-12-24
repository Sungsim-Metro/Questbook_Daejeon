// 시작 안내의 예시 화면: 진짜 게임을 작게 띄우고, 게임의 demo() 가 스스로 조작하는 모습을 보여 줍니다.
import { oval } from "./art.js";

const SIZE = { width: 390, height: 640 };
const TOUCH_MS = 320;
// 설명을 읽는 데 방해되지 않게 두 판만 보여 주고 멈춥니다.
const DEMO_ROUNDS = 2;
// 작은 예시라 초당 30장이면 충분합니다.
const DEMO_FRAME_MS = 30;

/**
 * 입력: 예시로 돌릴 게임을 새로 만드는 함수, 움직임을 줄였는지.
 * 출력: 화면에 붙일 요소와 stop().
 * 역할: 두 판을 보여 주고 마지막 장면에서 멈춘다. 움직임을 줄인 기기에서는 몇 초 뒤의 한 장면만 보여 준다.
 * 호출 예시: const demo = startDemo(() => info.create({ ...options, isDemo: true }), false);
 */
export function startDemo(create, isStill) {
  const node = document.createElement("div");
  node.className = "minigame__demo";
  node.setAttribute("aria-hidden", "true");
  node.inert = true;
  const screen = document.createElement("div");
  screen.className = "minigame__demo-screen";
  const canvas = document.createElement("canvas");
  Object.assign(canvas, SIZE);
  screen.append(canvas);
  node.append(screen);
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;

  let play = null;
  let request = 0;
  let last = 0;
  let rest = 0;
  let isStopped = false;
  let round = 0;
  let touches = [];

  function step(ms) {
    if (play.isOver()) return false;
    const made = play.demo?.();
    // 한 번에 여러 곳을 누르는 게임은 자리를 여러 개 돌려줍니다.
    if (made) touches.push(...(Array.isArray(made[0]) ? made : [made]).map(([x, y]) => ({ x, y, age: 0 })));
    play.update(ms);
    touches.forEach((touch) => { touch.age += ms; });
    touches = touches.filter((touch) => touch.age < TOUCH_MS);
    return true;
  }

  function draw() {
    play.draw(context);
    touches.forEach(({ x, y, age }) => {
      const r = 20 + (age / TOUCH_MS) * 16;
      oval(context, "rgba(61, 43, 107, 0.55)", x, y, r, r);
      oval(context, "rgba(255, 255, 255, 0.9)", x, y, 17, 17);
    });
  }

  async function begin() {
    const next = await create();
    if (isStopped) return;
    play = next;
    touches = [];
    rest = 0;
    play.resize({ ...SIZE, top: 0 });
    screen.replaceChildren(canvas, ...(play.view ? [play.view] : []));
    if (isStill) {
      // 누르는 자리가 보이는 장면에서 멈춥니다.
      for (let i = 0; i < 400 && !(i > 150 && touches.length); i += 1) step(16);
      draw();
      return;
    }
    last = performance.now();
    request = window.requestAnimationFrame(tick);
  }

  function tick(now) {
    if (isStopped) return;
    if (now - last < DEMO_FRAME_MS) {
      request = window.requestAnimationFrame(tick);
      return;
    }
    const ms = Math.min(50, now - last);
    last = now;
    if (!step(ms)) rest += ms;
    draw();
    if (rest > 900) {
      round += 1;
      if (round < DEMO_ROUNDS) begin().catch(() => {});
    } else request = window.requestAnimationFrame(tick);
  }

  begin().catch(() => { node.hidden = true; });
  return {
    node,
    stop() {
      isStopped = true;
      window.cancelAnimationFrame(request);
    },
  };
}
