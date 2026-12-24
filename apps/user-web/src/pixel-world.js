// 상단 무대에서 움직이는 대전 픽셀 배경입니다. 엑스포다리, 한빛탑, 대전역 쌍둥이 빌딩, 국립중앙과학관이 이어집니다.
//
// - 그림은 scripts/pixel-scene 에서 만든 층(back·front·clouds) PNG 이고, 여기서는 움직이는 것만 그립니다.
// - 도트 한 칸은 CSS 2px 입니다. 화면 절반 크기의 작은 canvas 를 2배로 늘려 그려서 가볍습니다.
// - 시간대는 기기 시계를, 비·눈은 body[data-weather] 를 따릅니다.
// - 모션 줄이기에서는 한 장만 그리고, 앱이 가려지면 멈춥니다.

import { COVER_ATTRIBUTES, isSceneCovered } from "./scene-cover.js";

const SCALE = 2;
const SCENE_WIDTH = 400;
// 장면 원본에서 꿈돌이가 걷는 산책로의 높이(칸)입니다. 무대 높이가 달라도 이 줄이 바닥에 옵니다.
const PATH_ROW = 117;
const FRAME_MS = 1000 / 12;

// 화면마다 파노라마에서 보여 줄 왼쪽 끝 위치입니다. 탭을 옮기면 카메라가 이 사이를 훑습니다.
const CAMERA = { start: 30, home: 118, today: 145, games: 4, quests: 66, collection: 205, me: 170 };

const TIMES = {
  day: {
    sky: ["#7cc6f5", "#93d2f8", "#aee0fb", "#cdeefd"], grass: "#a9e2b4", blade: "#8dd2a0", tuft: "#c8f2c0",
    flowers: ["#fff0a0", "#ffb3cb", "#ffffff"], glint: "#e2f8ff", petal: "#ffb3cb",
  },
  sunset: {
    sky: ["#b89ae6", "#d3a8e8", "#f3b3d0", "#ffcfc0"], grass: "#bcd6a4", blade: "#a3c293", tuft: "#d6e6ae",
    flowers: ["#ffe3a0", "#ffa9b8", "#fff4e0"], glint: "#ffe0e6", petal: "#ffb0a8",
  },
  night: {
    sky: ["#3a3f80", "#474a8c", "#5c5ba4", "#7c72bd"], grass: "#5b8f98", blade: "#4c7d8b", tuft: "#74a9a8",
    flowers: ["#b9a8e8", "#ffc4dc", "#a8c8f0"], glint: "#a8b4ee", petal: "#ffe890",
  },
};

// 밤에 불이 켜졌다 꺼지는 건물입니다. scripts/pixel-scene/brief.mjs 의 [왼쪽, 위, 너비] 와 같습니다.
const BUILDINGS = [
  [3, 60, 11], [16, 53, 9], [27, 64, 12], [172, 60, 10], [184, 49, 9], [195, 62, 13], [210, 55, 10],
  [222, 64, 11], [235, 52, 9], [246, 60, 10], [314, 63, 11], [384, 58, 12],
];

const INK = { "#": "#5d4c80", w: "#ffffff", r: "#ff8fa3", b: "#7fb0ee", s: "#d3eefc", g: "#7fcf9a", y: "#ffe08a", o: "#ffc897", k: "#7a6d95", p: "#ffb3cb" };
const ART = {
  bus: ["bbbbbbbbbbbbbb", "bsswsswsswssbb", "bsswsswsswsssb", "wwwwwwwwwwwwwy", "bbbbbbbbbbbbbb", ".kk.......kk.."],
  bike: ["..o...", ".oo#..", ".gggg.", "k.gk.k", ".k..k."],
  train: [
    "..wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww..", ".wssswsswsswsswsswsswsswsswsswsswsswsssswww.",
    "wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  ],
  boat: ["..ww......", ".w#w......", "owww......", "..ww...ww.", "..wwwwwww.", "..wwwwwww.", "bbbbbbbbbb", ".bbbbbbbb."],
  balloon: ["..rrrr..", ".rrwwrr.", "rrwwwwrr", "rrwwwwrr", "rrwwwwrr", ".rrwwrr.", "..rrrr..", "...##...", "...kk...", "...kk..."],
  birdUp: ["#...#", ".#.#.", "..#.."],
  birdDown: [".....", "##.##", "..#.."],
};

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

const hash = (a, b) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function getTimeOfDay(date = new Date()) {
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour >= 6.5 && hour < 16.5) return "day";
  return (hour >= 16.5 && hour < 19.5) || (hour >= 5.5 && hour < 6.5) ? "sunset" : "night";
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// 문자 그림을 작은 canvas 로 한 번만 바꿔 둡니다.
const sprites = Object.fromEntries(Object.entries(ART).map(([name, rows]) => {
  const canvas = makeCanvas(rows[0].length, rows.length);
  const context = canvas.getContext("2d");
  rows.forEach((row, y) => [...row].forEach((key, x) => {
    if (key !== ".") {
      context.fillStyle = INK[key];
      context.fillRect(x, y, 1, 1);
    }
  }));
  return [name, canvas];
}));

function startWorld(canvas, stage) {
  const context = canvas.getContext("2d");
  const body = document.body;
  const systemMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let time = "";
  let layers = null;
  let sky = null;
  let meadow = null;
  let width = 0;
  let height = 0;
  // 장면을 위로 올린 칸 수입니다. 무대가 낮을수록 하늘이 잘리고 산책로는 그대로 보입니다.
  let sceneTop = 0;
  let camera = CAMERA.start;
  let lastFrame = 0;
  let request = 0;
  let isVisible = true;

  // 메모리가 2GB 이하인 휴대폰에서는 풍경을 멈춘 그림으로 둡니다. 크롬 계열만 알려 줍니다.
  const isSmallPhone = navigator.deviceMemory <= 2;
  // 배터리를 아끼는 설정이거나, 도감처럼 그림이 이미 많이 움직이는 화면에서도 멈춥니다.
  const isStill = () => isSmallPhone || systemMotion.matches || body.dataset.reducedMotion === "true"
    || body.dataset.saveBattery === "true" || body.dataset.activeView === "collection";
  const maxCamera = () => Math.max(0, SCENE_WIDTH - width);
  const targetCamera = () => {
    const view = document.querySelector("#consent-panel")?.hidden === false ? "start" : body.dataset.activeView;
    return Math.min(maxCamera(), CAMERA[view] ?? CAMERA.home);
  };

  // 하늘과 풀밭은 바뀌지 않으므로 크기나 시간대가 바뀔 때만 그립니다.
  function paintStill() {
    const colors = TIMES[time];
    sky = makeCanvas(width, 80);
    const s = sky.getContext("2d");
    for (let y = 0; y < 80; y += 1) {
      const step = Math.min(2.999, (y / 62) * 3);
      const index = Math.floor(step);
      for (let x = 0; x < width; x += 1) {
        s.fillStyle = colors.sky[index + (step - index > (BAYER[y % 4][x % 4] + 0.5) / 16 ? 1 : 0)];
        s.fillRect(x, y, 1, 1);
      }
    }

    const top = 120 + sceneTop;
    meadow = makeCanvas(SCENE_WIDTH, Math.max(1, height - top));
    const g = meadow.getContext("2d");
    g.fillStyle = colors.grass;
    g.fillRect(0, 0, SCENE_WIDTH, meadow.height);
    const count = (SCENE_WIDTH * meadow.height) / 46;
    for (let i = 0; i < count; i += 1) {
      const x = Math.floor(hash(i, 1) * SCENE_WIDTH);
      const y = Math.floor(hash(i, 2) * meadow.height);
      const kind = hash(i, 3);
      if (kind < 0.6) {
        g.fillStyle = colors.blade;
        g.fillRect(x, y, 2 + Math.floor(hash(i, 4) * 3), 1);
      } else if (kind < 0.92) {
        g.fillStyle = colors.tuft;
        g.fillRect(x, y, 1, 2);
        g.fillRect(x + 2, y, 1, 2);
        g.fillRect(x + 1, y + 1, 1, 1);
      } else {
        g.fillStyle = colors.flowers[i % 3];
        g.fillRect(x - 1, y, 3, 1);
        g.fillRect(x, y - 1, 1, 3);
        g.fillStyle = time === "night" ? "#d0c8f0" : "#ffd35c";
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  async function setTime(next) {
    if (time === next) return;
    time = next;
    const base = `/assets/scene/daejeon-${next}`;
    const [back, front, clouds] = await Promise.all(["back", "front", "clouds"].map((name) => loadImage(`${base}-${name}.png`)));
    if (time !== next) return;
    layers = { back, front, clouds };
    body.dataset.time = next;
    resize();
  }

  function resize() {
    const nextWidth = Math.ceil(stage.clientWidth / SCALE);
    const nextHeight = Math.ceil(stage.clientHeight / SCALE);
    if (!nextWidth || !nextHeight) return;
    width = nextWidth;
    height = nextHeight;
    sceneTop = height - PATH_ROW;
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${width * SCALE}px`;
    canvas.style.height = `${height * SCALE}px`;
    if (layers) {
      paintStill();
      draw(performance.now());
    }
  }

  function put(name, x, y) {
    context.drawImage(sprites[name], Math.round(x), Math.round(y));
  }

  function dot(color, x, y, w = 1, h = 1) {
    context.fillStyle = color;
    context.fillRect(Math.round(x), Math.round(y), w, h);
  }

  // 화면을 일정 간격으로 가로지르는 물체의 위치입니다. 쉬는 동안에는 null 입니다.
  function travel(t, start, end, seconds, rest, offset = 0) {
    const position = ((t / 1000 + offset) % (seconds + rest)) / seconds;
    return position > 1 ? null : start + (end - start) * position;
  }

  function drawSky(t, weather) {
    context.drawImage(sky, 0, 0);
    const isWet = weather === "rain" || weather === "snow";
    if (time === "night") {
      for (let i = 0; i < 46; i += 1) {
        if (hash(i, 7 + Math.floor(t / 700 + i)) > 0.16) {
          dot(i % 5 ? "#b8c8f0" : "#ffffff", hash(i, 5) * width, hash(i, 6) * 52);
        }
      }
      if (!isWet) {
        const meteor = travel(t, 0, 1, 0.7, 13);
        if (meteor !== null) {
          for (let i = 0; i < 9; i += 1) dot(i < 3 ? "#ffffff" : "#8c9cd8", width * 0.8 - meteor * 90 + i, 12 + meteor * 26 - i * 0.4);
        }
        // 달은 멀리 있어 카메라가 움직여도 조금만 밀립니다.
        const x = Math.round(width * 0.6 - camera * 0.05);
        context.fillStyle = "#f4ecc8";
        [[2, 0, 5], [1, 1, 7], [0, 2, 9], [0, 3, 9], [0, 4, 9], [0, 5, 9], [0, 6, 9], [1, 7, 7], [2, 8, 5]].forEach(([dx, dy, w]) => context.fillRect(x + dx, 16 + dy, w, 1));
        dot("#d8cca0", x + 5, 19, 2, 2);
        dot("#d8cca0", x + 2, 21, 1, 1);
      }
    } else if (!isWet) {
      const x = Math.round((time === "day" ? width * 0.62 : 236) - camera * (time === "day" ? 0.05 : 0.6));
      const y = time === "day" ? 14 : 24;
      const r = time === "day" ? 6 : 9;
      for (let dy = -r; dy <= r; dy += 1) {
        const half = Math.round(Math.sqrt(r * r - dy * dy));
        dot(time === "day" ? "#fff2a8" : "#ffe0a0", x - half, y + dy, half * 2 + 1);
      }
    }

    const drift = t / 1000;
    const count = weather === "cloud" || isWet ? 8 : 5;
    for (let i = 0; i < count; i += 1) {
      const speed = 1.6 + (i % 3) * 0.9;
      const span = width + 70;
      const x = (((hash(i, 11) * span + drift * speed - camera * (0.15 + (i % 3) * 0.08)) % span) + span) % span - 50;
      context.drawImage(layers.clouds, (i % 4) * 64, 0, 64, 20, Math.round(x), 8 + ((i * 11) % 27), 64, 20);
    }

    if (time !== "night" && !isWet) {
      const flock = travel(t, width + 10, -40, 26, 9);
      if (flock !== null) {
        for (let i = 0; i < 4; i += 1) {
          put(Math.floor(t / 260 + i) % 2 ? "birdUp" : "birdDown", flock + i * 8, 20 + (i % 2) * 5 + Math.sin(t / 900 + i) * 2);
        }
      }
      const balloon = travel(t, -14, width + 14, 95, 20, 30);
      if (balloon !== null) put("balloon", balloon, 15 + Math.sin(t / 2400) * 3);
    }
  }

  function drawCity(t) {
    const x = -Math.round(camera);
    context.drawImage(layers.back, x, sceneTop);

    // 강물은 한 줄씩 좌우로 밀어 물결을 만듭니다.
    for (let y = 91; y < 103; y += 1) {
      const shift = Math.round(Math.sin(t / 620 + y * 0.9) * (y > 96 ? 1.4 : 0.8));
      if (shift) context.drawImage(layers.back, 0, y, SCENE_WIDTH, 1, x + shift, y + sceneTop, SCENE_WIDTH, 1);
    }
    const colors = TIMES[time];
    for (let i = 0; i < 26; i += 1) {
      const step = Math.floor(t / 900 + i * 0.37);
      const glintX = hash(i, step) * SCENE_WIDTH;
      dot(colors.glint, glintX + x, 92 + sceneTop + Math.floor(hash(i, step + 9) * 10), 2 + (i % 3));
    }

    if (time === "night") {
      BUILDINGS.forEach(([left, top, w], b) => {
        for (let k = 0; k < 2; k += 1) {
          const tickAt = Math.floor(t / 3400 + b * 0.6 + k * 0.5);
          const column = Math.floor(hash(b * 7 + k, tickAt) * Math.floor((w - 3) / 3));
          const row = Math.floor(hash(b * 5 + k, tickAt + 3) * Math.floor((80 - top) / 4));
          dot(tickAt % 2 ? "#ffe6a8" : "#565a9e", left + 2 + column * 3 + x, top + 3 + row * 4 + sceneTop, 2, 2);
        }
      });
      [272, 290].forEach((left, i) => {
        for (let k = 0; k < 9; k += 1) {
          if (hash(k + i * 20, Math.floor(t / 5200 + k * 0.3)) > 0.35) {
            dot("#ffe0a0", left + (k % 2 ? 2 : 9) + x, 44 + k * 4 + sceneTop, 2, 1);
          }
        }
      });
    }
    // 한빛탑 꼭대기 항공등입니다.
    if (Math.floor(t / 900) % 2) dot("#ff6050", 151 + x, 36 + sceneTop, 3, 2);

    context.save();
    context.beginPath();
    context.rect(24 + x, 70 + sceneTop, 116, 16);
    context.clip();
    const bus = travel(t, 10, 142, 11, 6);
    if (bus !== null) put("bus", bus + x, 80 + sceneTop);
    const bike = travel(t, 142, 14, 17, 5, 8);
    if (bike !== null) put("bike", bike + x, 81 + sceneTop);
    context.restore();

    const train = travel(t, 164, SCENE_WIDTH + 4, 6, 15, 4);
    if (train !== null) {
      context.save();
      context.beginPath();
      context.rect(164 + x, 70 + sceneTop, SCENE_WIDTH, 30);
      context.clip();
      put("train", train + x, 85 + sceneTop);
      context.restore();
    }
    const boat = travel(t, -12, SCENE_WIDTH + 12, 70, 3, 22);
    if (boat !== null) put("boat", boat + x, 93 + sceneTop + (Math.floor(t / 700) % 2));

    context.drawImage(layers.front, x, 80 + sceneTop);
    context.drawImage(meadow, x, 120 + sceneTop);
  }

  function drawAir(t, weather) {
    if (weather === "rain") {
      context.fillStyle = "rgba(28, 40, 72, 0.22)";
      context.fillRect(0, 0, width, height);
      for (let i = 0; i < 70; i += 1) {
        const y = (hash(i, 21) * height + t * 0.19) % height;
        dot("#b8d8f0", (hash(i, 22) * width + width - y * 0.18) % width, y, 1, 4);
      }
    } else if (weather === "snow") {
      for (let i = 0; i < 70; i += 1) {
        const y = (hash(i, 23) * height + t * (0.012 + (i % 3) * 0.006)) % height;
        dot("#ffffff", (hash(i, 24) * width + Math.sin(t / 1400 + i) * 5 + width) % width, y, i % 4 ? 1 : 2, i % 4 ? 1 : 2);
      }
    } else if (time === "night") {
      for (let i = 0; i < 14; i += 1) {
        if (Math.sin(t / 620 + i * 1.7) > -0.1) {
          dot("#ffe890", hash(i, 31) * width + Math.sin(t / 2100 + i) * 9, height * (0.55 + hash(i, 32) * 0.4) + Math.cos(t / 1700 + i) * 6, i % 4 ? 1 : 2, i % 4 ? 1 : 2);
        }
      }
    } else {
      for (let i = 0; i < 16; i += 1) {
        const y = (hash(i, 33) * height + t * 0.009) % height;
        dot(TIMES[time].petal, (hash(i, 34) * width + t * 0.007 + Math.sin(t / 900 + i) * 6) % width, y, Math.floor(t / 400 + i) % 2 ? 2 : 1, 1);
      }
    }
  }

  function draw(now) {
    if (!layers || !width) return;
    const t = isStill() ? 4000 : now;
    const weather = body.dataset.weather || "";
    context.clearRect(0, 0, width, height);
    drawSky(t, weather);
    drawCity(t);
    drawAir(t, weather);
    // 풍경 그림보다 넓은 화면에서는 모자란 오른쪽을 거울처럼 뒤집어 이어 그립니다.
    if (width > SCENE_WIDTH) {
      const rest = Math.min(width - SCENE_WIDTH, SCENE_WIDTH);
      context.save();
      context.setTransform(-1, 0, 0, 1, SCENE_WIDTH + rest, 0);
      context.drawImage(canvas, SCENE_WIDTH - rest, 0, rest, height, 0, 0, rest, height);
      context.restore();
    }
  }

  function tick(now) {
    request = 0;
    const target = targetCamera();
    const isPanning = Math.abs(target - camera) > 0.5;
    // 카메라가 움직일 때만 매 화면마다 그리고, 평소에는 초당 12장만 그립니다.
    if (isPanning || now - lastFrame >= FRAME_MS - 4) {
      const elapsed = Math.min(60, now - lastFrame);
      camera = isPanning ? camera + (target - camera) * (1 - Math.exp(-elapsed / 170)) : target;
      lastFrame = now;
      draw(now);
    }
    schedule();
  }

  function schedule() {
    if (!request && isVisible && !document.hidden && !isStill() && !isSceneCovered()) {
      request = window.requestAnimationFrame(tick);
    }
  }

  function refresh() {
    if (isStill()) {
      camera = targetCamera();
      draw(0);
    }
    schedule();
  }

  new ResizeObserver(resize).observe(stage);
  // 아래로 내려 무대가 보이지 않으면 그리지 않습니다.
  new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    schedule();
  }).observe(stage);
  new MutationObserver(refresh).observe(body, {
    attributes: true, attributeFilter: ["data-active-view", "data-reduced-motion", "data-save-battery", "data-weather", ...COVER_ATTRIBUTES],
  });
  systemMotion.addEventListener("change", refresh);
  // 낮과 밤은 1분마다 확인합니다. 앱을 가린 동안에는 멈췄다가 돌아오면 바로 맞춥니다.
  const checkTime = () => void setTime(getTimeOfDay()).catch(() => {});
  let clock = window.setInterval(checkTime, 60000);
  document.addEventListener("visibilitychange", () => {
    window.clearInterval(clock);
    if (!document.hidden) {
      checkTime();
      clock = window.setInterval(checkTime, 60000);
    }
    schedule();
  });

  resize();
  // 그림을 못 받으면 canvas 가 비어 있고 아래의 종이색 바탕이 그대로 보입니다.
  setTime(getTimeOfDay()).then(refresh).catch(() => {});
}

const canvas = document.querySelector("#pixel-world");
const stage = document.querySelector("#app-stage");
if (canvas && stage) {
  startWorld(canvas, stage);
}
