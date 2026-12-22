// @ts-check
import { createApp, setFrame, withUrlEnv, bakeScene, blockoutScene, buildPalette, registerPalette, hexToLinear,
  shapeOf, formOf, materialOf, paintSurface, rampFrom, massRecipe, stampSet, shapeRect, formFlat, starField, bakeReflection, mixHex, litRamp } from './engine/pixelcore.js';
const T = new URLSearchParams(location.search).get('when') || 'day';
// 화면에서 하늘·구름·앞쪽 나무를 따로 움직이려고 장면을 나눠 찍는다. all | plain | sky | cloud | bare
const PART = new URLSearchParams(location.search).get('part') || 'all';
const KEY = 0xff00ff;
const plan = await (await fetch(`./${T}.plan.json`)).json();
const C = { day:{ cloud:[0xb4d4ea,0xdcecf4,0xffffff], tree:[0x1f5a3c,0x4f9a4a,0xb4d860], blossom:[0xc05a78,0xf0a0b0,0xffe0e0] },
  sunset:{ cloud:[0xb8788c,0xe89c80,0xffdca0], tree:[0x3a4430,0x74803e,0xe0b858], blossom:[0xa04c5c,0xe08c7c,0xffd0a0] },
  night:{ cloud:[0x2c3868,0x3c4a80,0x5a6aa4], tree:[0x142c3c,0x2f5e58,0x6c9c8c], blossom:[0x4c3c6c,0x8a6c9c,0xc0a8d0] } }[T];
const [W, H] = plan.size;
setFrame(W, H);
const B = blockoutScene(plan, { view: [W, H], paint: { shapeOf, formOf, materialOf, paintSurface } });
const TREE = rampFrom(C.tree, 7), BLOS = rampFrom(C.blossom, 6), CLOUD = rampFrom(C.cloud, 4);
const key = hexToLinear(plan.light.key.color).map((c) => c * plan.light.key.intensity * 1.5);
const lit = (r) => litRamp(r, key, { steps: 6, from: 0, to: 1, fill: B.env.ambient.near, litClamp: 1 });
const WIN = T === 'night' ? [0xffd070, 0xffb050, 0x2a3458] : T === 'sunset' ? [0xffd898, 0x6c5c80, 0x7c6480] : [0x5c88a8, 0x7cacc8, 0x6c94b0];
registerPalette('plan', buildPalette({ colors: [...B.colors, ...CLOUD, ...WIN, 0xffffff, ...(['all', 'plain', 'bare'].includes(PART) ? [] : [KEY])], ramps: [TREE, BLOS, lit(TREE), lit(BLOS)] }));
const ENV = withUrlEnv(B.stack.apply({ ...B.env, palette: 'plan', bloom: { halo: 0 }, lights: { dither: 0.02 } }));
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const skyL = B.layerOf.sky, cityL = B.layerOf.city, playL = B.layerOf.play;
const after = (name, stage) => { const i = B.stages.findIndex((s) => s.name === name); B.stages.splice(i + 1, 0, stage); };
after('plan:sky', { name: 'clouds', paint(ctx) {
  const pb = ctx.layers[skyL]; const m = { unlit: true };
  const cover = () => { pb.brush({ z: 0.966, occ: 0, ...m }); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) pb.put(x, y, KEY); };
  if (PART === 'sky' || PART === 'cloud') cover();
  if (PART !== 'all' && PART !== 'cloud') return;
  if (T === 'night' && PART === 'all') starField(pb, 0, 0, W, 60, [0xffffff, 0xb8c8f0], { count: 46, seed: 5 });
  // 뭉게구름: 아래가 평평한 덩어리 몇 개를 크기와 윤곽을 달리해 놓는다
  const puff = massRecipe({ ramp: CLOUD, body: 1, size: [84, 34], shade: 0.34, lit: 0.4, tones: 1, lobes: 4, props: m });
  stampSet(pb, puff, [{ x: 22, y: 50 }, { x: 116, y: 44 }, { x: 206, y: 46 }, { x: 330, y: 42 }], { seed: 11, z: 0.965, detail: 1 });
} });
after('plan:city', { name: 'windows', paint(ctx) {
  const pb = ctx.layers[cityL];
  for (const s of plan.shapes.filter((s) => /^b\d/.test(s.id))) {
    const b = s.shape.box, x0 = Math.round(b[0] * W), y0 = Math.round(b[1] * H), w = Math.round(b[2] * W), h = Math.round(b[3] * H);
    for (let y = y0 + 3; y < y0 + h - 4; y += 4) for (let x = x0 + 2; x + 2 < x0 + w; x += 3) {
      const r = hash(x, y), on = r > (T === 'night' ? 0.45 : 0.5);
      pb.brush({ z: 0.62, occ: 0, emis: T === 'night' && on ? 110 : 0 });
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) pb.put(x + i, y + j, WIN[on ? (r > 0.8 ? 1 : 0) : 2]);
    }
    pb.brush({ emis: 0 });
  }
} });
after('plan:play', { name: 'nature', paint(ctx) {
  const pb = ctx.layers[playL];
  bakeReflection(pb, ctx.layers[cityL], { axis: 'y', line: 89, onMat: true, gap: 0.25, jitter: 1, tone: (c, u, r) => mixHex(u, c, r * 0.6) });
  bakeReflection(pb, pb, { axis: 'y', line: 89, onMat: true, gap: 0.3, jitter: 1, tone: (c, u, r) => mixHex(u, c, r) });
  const tree = massRecipe({ ramp: TREE, body: 3, size: [74, 66], shade: 0.34, lit: 0.26, lobes: 4 });
  const bush = massRecipe({ ramp: TREE, body: 3, size: [42, 28], shade: 0.32, lobes: 3 });
  const bl = massRecipe({ ramp: BLOS, body: 3, size: [58, 46], shade: 0.3, lit: 0.3, lobes: 4 });
  stampSet(pb, bush, [{ x: 166, y: 90 }, { x: 178, y: 90 }, { x: 137, y: 90 }, { x: 10, y: 90 }, { x: 20, y: 90 }, { x: 264, y: 90 }, { x: 314, y: 90 }, { x: 324, y: 90 }, { x: 380, y: 90 }], { seed: 3, z: 0.42 });
  if (PART !== 'bare') stampSet(pb, tree, [{ x: 8, y: 110 }, { x: 254, y: 110 }, { x: 232, y: 109 }, { x: 392, y: 110 }], { seed: 21, z: 0.36 });
  if (PART !== 'bare') stampSet(pb, bl, [{ x: 28, y: 110 }, { x: 212, y: 109 }, { x: 368, y: 109 }, { x: 326, y: 109 }], { seed: 8, z: 0.35 });
  const flowers = T === 'night' ? [0x9c8cc0, 0xb8b0d0] : [0xffe070, 0xff9c9c, 0xffffff];
  pb.brush({ z: 0.34, occ: 0 });
  for (let i = 0; i < 52; i++) { const x = Math.floor(hash(i, 3) * W), y = 106 + Math.floor(hash(i, 9) * 13); if (y > 110 && y < 118) continue; const c = flowers[i % flowers.length]; pb.put(x, y, c); pb.put(x + 1, y, c); }
} });
const LIGHTS = B.lamps.map((l, i) => ({ name: `lamp${i}`, ...l, color: hexToLinear(l.color), kind: 'point', soft: true, intensity: 0.5 }));
const scene = (app) => ({ camera: { x: 0, y: 0 },
  enter() { const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view: [W, H], size: B.size, seed: B.seed });
    app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('plan'); app.setLayers(baked); },
  render(r) { for (const l of LIGHTS) r.addLight(l); },
  inspect: () => ({ warnings: B.warnings }), boxes: () => [] });
const app = await createApp({ canvas: document.getElementById('view'), width: W, height: H, seed: B.seed, rendererOptions: { depth: B.stack.depth }, scenes: { main: scene }, initial: 'main' });
app.start();
