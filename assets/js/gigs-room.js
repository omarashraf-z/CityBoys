/**
 * Gigs section: the round gallery room behind the window.
 *
 * Scrolling zooms through the facade's main window (assets/js/work.js, gigs-facade.js)
 * into this room: a small 3D scene drawn on a canvas in the site's line-art style. The
 * room is a cylinder. You walk in to its centre, then keep scrolling to turn a full
 * 360°, past furniture all the way round, and the gigs hang on the curved wall as framed
 * prints. The print in front of you gets a spotlight, comes towards you and shows its
 * name; click it to open the project. At the end you are facing the way you came in and
 * walk back out through the window.
 *
 * The wall is split into 12 slices of 30°. Slice 0 (straight ahead as you enter) has the
 * sofa and the neon sign, slice 6 (behind you) is the window you came in through, and
 * the other ten hold the prints, in the order of the <a-work> elements in index.html.
 *
 * Units are metres; the room's centre is x = 0, z = 0 and "north" (ahead as you enter)
 * is -z. Colours come from the site's variables, so the room follows the contrast toggle.
 */

const CONFIG = {
  room: { radius: 4.6, height: 3.4, wainscot: 0.95 },
  slots: 12,               // slices of the wall
  printSlots: [1, 2, 3, 4, 5, 7, 8, 9, 10, 11], // which slices hold the prints, in order
  eye: 1.5,                // camera height
  start: 4.25,             // camera distance from the centre at the window
  pitch: -0.04,            // look slightly down
  print: { height: 1.7, maxWidth: 1.9, y: 1.98, forward: 0.95, forwardMobile: 1.55 },
  turnFrom: 0.21,          // share of the section's scroll before the camera starts turning…
  turnTo: 0.71,            // …and when it has turned a full circle
  dwell: 0.72,             // 0 = turn evenly, towards 1 = pause longer at each slice
  smooth: 0.12,            // camera smoothing per frame (60 fps)
  textureHeight: 720,      // photos are scaled down to this many pixels high
  maxDpr: 2,
};

const TAU = Math.PI * 2;
const SLOT = TAU / CONFIG.slots;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgba = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function parseColor(str, fallback) {
  str = (str || '').trim();
  let m = str.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length < 6) h = h.split('').map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  }
  m = str.match(/^rgba?\(([^)]+)\)$/i);
  if (m) return m[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(parseFloat);
  return fallback;
}

// ── scene building ─────────────────────────────────────────────────────────────
// Every surface is a polygon {pts, fill, layer, n?, emit?, decals?}. Layer 0 = room shell,
// 1 = things flat on a wall or the floor (drawn in order), 2 = furniture (depth-sorted).
// n is the outward normal for back-face culling; polygons without n are two-sided.
// Decals are details drawn right after the polygon they sit on (a screen, a sound hole).
//
// Furniture is written in the frame of one slice of the wall: the wall is at z ≈ -R,
// +z points into the room and +x to the right; setRot() turns it into place.

function buildScene() {
  const P = [];
  const L = [];      // line segments {a, b, stroke}
  const lights = []; // glow points {p, r, a}
  const { radius: R, height: HT, wainscot: WS } = CONFIG.room;
  const BACK = -(R - 0.3); // back edge of furniture that stands against the wall

  let rc = 1, rs = 0;
  const setRot = a => { rc = Math.cos(a); rs = Math.sin(a); };
  const tr = p => [p[0] * rc - p[2] * rs, p[1], p[0] * rs + p[2] * rc];

  const quad = (pts, o) => { const p = { ...o, pts: pts.map(tr), n: o.n && tr(o.n) }; P.push(p); return p; };
  const decal = (parent, pts, o) => (parent.decals ||= []).push({ ...o, pts: pts.map(tr) });
  const line = (a, b, stroke = 's2') => L.push({ a: tr(a), b: tr(b), stroke });
  const light = (p, r, a) => lights.push({ p: tr(p), r, a });

  const box = (x0, x1, y0, y1, z0, z1, o = {}) => {
    const f = o.fill || 'f2';
    const top = o.top || 'f3';
    const v = (x, y, z) => [x, y, z];
    const faces = {};
    faces.top = quad([v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)], { fill: top, n: [0, 1, 0], layer: 2, emit: o.emitTop });
    if (y0 > 0.001) quad([v(x0, y0, z1), v(x1, y0, z1), v(x1, y0, z0), v(x0, y0, z0)], { fill: f, n: [0, -1, 0], layer: 2 });
    faces.front = quad([v(x0, y0, z1), v(x0, y1, z1), v(x1, y1, z1), v(x1, y0, z1)], { fill: o.front || f, n: [0, 0, 1], layer: 2, emit: o.emitFront });
    quad([v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0), v(x0, y0, z0)], { fill: o.back || f, n: [0, 0, -1], layer: 2 });
    faces.east = quad([v(x1, y0, z1), v(x1, y1, z1), v(x1, y1, z0), v(x1, y0, z0)], { fill: o.side || f, n: [1, 0, 0], layer: 2 });
    faces.west = quad([v(x0, y0, z0), v(x0, y1, z0), v(x0, y1, z1), v(x0, y0, z1)], { fill: o.side || f, n: [-1, 0, 0], layer: 2 });
    return faces;
  };
  // vertical prism (n sides) for round things: pots, lamp shades, mugs, legs
  const cyl = (cx, cz, y0, y1, r0, r1 = r0, o = {}) => {
    const n = o.sides || 10;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, am = (a0 + a1) / 2;
      quad([
        [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0],
        [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1],
        [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1],
        [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0],
      ], { fill: o.fill || 'f2', n: [Math.cos(am), (r0 - r1) / Math.max(0.01, y1 - y0), Math.sin(am)], layer: 2, emit: o.emit, noStroke: true });
    }
    const ring = r => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * TAU) * r, 0, cz + Math.sin((i / n) * TAU) * r]);
    quad(ring(r1).map(p => [p[0], y1, p[2]]), { fill: o.top || 'f3', n: [0, 1, 0], layer: 2, emit: o.emitTop });
    if (o.bottom) quad(ring(r0).map(p => [p[0], y0, p[2]]).reverse(), { fill: o.top || 'f3', n: [0, -1, 0], layer: 2, emit: o.emit });
  };
  // a flat disc standing upright, facing +z (film reels, speaker cones)
  const disc = (cx, cy, z, r, n = 16) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * TAU) * r, cy + Math.sin((i / n) * TAU) * r, z]);
  const legs = (x0, x1, z0, z1, h, s = 0.04, fill = 'f1') => {
    for (const x of [x0, x1 - s]) for (const z of [z0, z1 - s]) box(x, x + s, 0, h, z, z + s, { fill });
  };

  // ── shell: round wall, floor, ceiling ──
  const SEG = 72;
  const wallPt = (a, r, y) => [Math.sin(a) * r, y, -Math.cos(a) * r];
  setRot(0);
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * TAU, a1 = ((i + 1) / SEG) * TAU, am = (a0 + a1) / 2;
    const n = [-Math.sin(am), 0, Math.cos(am)];
    quad([wallPt(a0, R, 0), wallPt(a0, R, WS), wallPt(a1, R, WS), wallPt(a1, R, 0)], { fill: 'wallLow', n, layer: 0, noStroke: true });
    quad([wallPt(a0, R, WS), wallPt(a0, R, HT), wallPt(a1, R, HT), wallPt(a1, R, WS)], { fill: 'wall', n, layer: 0, noStroke: true });
    // skirting, chair rail and cornice
    line(wallPt(a0, R - 0.01, 0.1), wallPt(a1, R - 0.01, 0.1), 's1');
    line(wallPt(a0, R - 0.01, WS), wallPt(a1, R - 0.01, WS), 's1');
    line(wallPt(a0, R - 0.01, HT - 0.14), wallPt(a1, R - 0.01, HT - 0.14), 's1');
    // spotlight track on the ceiling
    line(wallPt(a0, 3.5, HT - 0.01), wallPt(a1, 3.5, HT - 0.01), 's1');
  }
  const ring = (r, y) => Array.from({ length: SEG }, (_, i) => wallPt((i / SEG) * TAU, r, y));
  quad(ring(R, 0), { fill: 'floor', n: [0, 1, 0], layer: 0 });
  quad(ring(R, HT).reverse(), { fill: 'ceiling', n: [0, -1, 0], layer: 0 });
  // floorboards
  for (let x = -R + 0.3; x < R; x += 0.3) {
    const z = Math.sqrt(R * R - x * x);
    line([x, 0.002, -z], [x, 0.002, z], 's0');
  }
  // panel seams between the slices, above the chair rail
  for (let k = 0; k < CONFIG.slots; k++) {
    const a = (k + 0.5) * SLOT;
    line(wallPt(a, R - 0.01, WS), wallPt(a, R - 0.01, HT - 0.14), 's0');
  }
  // round rug in the middle, where you stand
  quad(ring(2.3, 0.004), { fill: 'rug', layer: 1 });
  quad(ring(2.05, 0.006), { fill: 'rugIn', layer: 1 });
  quad(ring(0.9, 0.008), { fill: 'rug', layer: 1 });

  // ── reusable pieces ──
  const floorLamp = (x, z) => {
    cyl(x, z, 0, 0.03, 0.2, 0.2, { fill: 'f2' });
    box(x - 0.02, x + 0.02, 0.03, 1.5, z - 0.02, z + 0.02, { fill: 'f3' });
    cyl(x, z, 1.45, 1.78, 0.32, 0.2, { fill: 'lit', emit: true, sides: 12 });
    light([x, 1.6, z], 1.6, 0.5);
  };
  const plant = (x, z, potH, leaves, reach, height, potR = 0.22) => {
    cyl(x, z, 0, potH, potR * 0.8, potR, { fill: 'f2', top: 'soil', sides: 10 });
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * TAU + 0.3;
      const len = 0.7 + (i % 3) * 0.15;
      const base = [x, potH - 0.02, z];
      const tip = [x + Math.cos(a) * reach * len, potH + height * len * (0.85 + (i % 2) * 0.3), z + Math.sin(a) * reach * len];
      const side = [-Math.sin(a) * 0.13, 0, Math.cos(a) * 0.13];
      const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2 + 0.05, (base[2] + tip[2]) / 2];
      quad([base, add(mid, side), tip, add(mid, side, -1)], { fill: i % 2 ? 'leaf' : 'leaf2', layer: 2 });
    }
  };
  // snake plant: upright blades
  const snakePlant = (x, z) => {
    cyl(x, z, 0, 0.42, 0.16, 0.19, { fill: 'f3', top: 'soil', sides: 10 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const bx = x + Math.cos(a) * 0.08, bz = z + Math.sin(a) * 0.08;
      const h = 0.75 + ((i * 5) % 4) * 0.12;
      const lean = [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12];
      const w = [-Math.sin(a) * 0.05, 0, Math.cos(a) * 0.05];
      const mid = [bx + lean[0], 0.4 + h * 0.6, bz + lean[2]];
      quad([add([bx, 0.4, bz], w, -1), add(mid, w, -1.2), [bx + lean[0] * 1.4, 0.4 + h, bz + lean[2] * 1.4], add(mid, w, 1.2), add([bx, 0.4, bz], w)], { fill: i % 2 ? 'leaf' : 'leaf2', layer: 2 });
    }
  };
  const books = ['f4', 'accent', 'f3', 'paper', 'f4', 'inkSoft', 'accent', 'f3'];
  // a row of books standing on a shelf, spines facing +z
  const bookRow = (x0, x1, y, z0, z1, seed, maxH = 0.32) => {
    let x = x0, k = seed;
    while (x < x1 - 0.06) {
      const t = 0.035 + ((k * 7) % 5) * 0.012;
      const h = Math.min(maxH, 0.22 + ((k * 11) % 4) * 0.03);
      if ((k * 13) % 9 !== 0) box(x, x + t, y, y + h, z0, z0 + (z1 - z0) * (0.75 + ((k * 3) % 3) * 0.1), { fill: books[k % books.length], top: 'f4' });
      x += t + 0.005;
      k++;
    }
  };

  // ── slice 0, ahead as you enter: sofa, coffee table, neon sign ──
  setRot(0);
  {
    const z0 = BACK + 0.05;
    box(-1.3, 1.3, 0.12, 0.45, z0, z0 + 1.0, { fill: 'f2' });
    box(-1.3, 1.3, 0.45, 1.0, z0, z0 + 0.3, { fill: 'f2' });
    box(-1.55, -1.3, 0.12, 0.72, z0, z0 + 1.05, { fill: 'f1' });
    box(1.3, 1.55, 0.12, 0.72, z0, z0 + 1.05, { fill: 'f1' });
    box(-1.25, -0.02, 0.45, 0.58, z0 + 0.33, z0 + 0.95, { fill: 'f3', top: 'f4' });
    box(0.02, 1.25, 0.45, 0.58, z0 + 0.33, z0 + 0.95, { fill: 'f3', top: 'f4' });
    box(-1.2, -0.05, 0.58, 0.95, z0 + 0.3, z0 + 0.5, { fill: 'f3' });
    box(0.05, 1.2, 0.58, 0.95, z0 + 0.3, z0 + 0.5, { fill: 'f3' });
    box(-1.0, -0.66, 0.58, 0.88, z0 + 0.5, z0 + 0.64, { fill: 'accent' });
    box(0.7, 1.02, 0.58, 0.84, z0 + 0.5, z0 + 0.62, { fill: 'paper' });
    for (const x of [-1.5, 1.45]) for (const z of [z0 + 0.05, z0 + 0.95]) box(x, x + 0.05, 0, 0.12, z, z + 0.05, { fill: 'f1' });
    // coffee table with books, a mug and a vase
    box(-0.75, 0.75, 0.36, 0.42, -2.75, -2.05, { fill: 'f2', top: 'f4' });
    legs(-0.72, 0.72, -2.72, -2.08, 0.36);
    box(-0.5, -0.1, 0.42, 0.46, -2.55, -2.25, { fill: 'f3', top: 'accent' });
    box(-0.45, -0.15, 0.46, 0.49, -2.5, -2.3, { fill: 'f2', top: 'f4' });
    cyl(0.3, -2.3, 0.42, 0.52, 0.05, 0.05, { fill: 'f4', sides: 8 });
    cyl(0.5, -2.55, 0.42, 0.66, 0.05, 0.08, { fill: 'paper', top: 'f2', sides: 10 });
    line([0.5, 0.66, -2.55], [0.42, 0.95, -2.6], 's2');
    line([0.5, 0.66, -2.55], [0.6, 0.9, -2.5], 's2');
    // pendant lights over the table
    for (const x of [-0.4, 0.4]) {
      box(x - 0.006, x + 0.006, 2.62, HT, -2.41, -2.39, { fill: 's2c' });
      cyl(x, -2.4, 2.42, 2.62, 0.2, 0.06, { fill: 'lit', emit: true, sides: 12 });
      light([x, 2.45, -2.4], 1.2, 0.45);
    }
  }
  const sign = { center: tr([0, 2.35, -(R - 0.3)]), right: tr([1, 0, 0]), normal: tr([0, 0, 1]), width: 2.6, height: 0.42, text: 'CITY BOYS' };

  // between slices 0 and 1: floor lamp; between 11 and 0: a big plant
  setRot(0.5 * SLOT); floorLamp(0, BACK + 0.15);
  setRot(-0.5 * SLOT); plant(0, BACK + 0.15, 0.5, 11, 0.5, 1.05, 0.26);

  // ── slice 1: credenza with a turntable and a speaker ──
  setRot(1 * SLOT);
  {
    const z0 = BACK, z1 = BACK + 0.45;
    const c = box(-0.95, 0.95, 0.15, 0.7, z0, z1, { fill: 'f2', top: 'f4' });
    for (const x of [-0.32, 0.32]) decal(c.front, [[x - 0.01, 0.2, z1 + 0.002], [x - 0.01, 0.65, z1 + 0.002], [x + 0.01, 0.65, z1 + 0.002], [x + 0.01, 0.2, z1 + 0.002]], { fill: 'f1' });
    legs(-0.92, 0.92, z0 + 0.03, z1 - 0.03, 0.15);
    box(-0.7, -0.15, 0.7, 0.78, z0 + 0.05, z0 + 0.4, { fill: 'f1', top: 'f3' });
    cyl(-0.44, z0 + 0.22, 0.78, 0.8, 0.15, 0.15, { fill: 'ink', top: 'ink', sides: 16 });
    cyl(-0.44, z0 + 0.22, 0.8, 0.81, 0.05, 0.05, { fill: 'accent', top: 'accent', sides: 10 });
    line([-0.2, 0.82, z0 + 0.1], [-0.36, 0.82, z0 + 0.26], 's2');
    const sp = box(0.3, 0.62, 0.7, 1.08, z0 + 0.06, z0 + 0.36, { fill: 'f1', top: 'f3' });
    decal(sp.front, disc(0.46, 0.83, z0 + 0.362, 0.09), { fill: 'ink' });
    decal(sp.front, disc(0.46, 0.99, z0 + 0.362, 0.035, 10), { fill: 'ink' });
    // records leaning against the front
    for (let i = 0; i < 3; i++) {
      const x = -0.8 + i * 0.03, z = z1 - i * 0.015;
      quad([[x, 0, z + 0.12], [x, 0.31, z + 0.04], [x + 0.31, 0.31, z + 0.04], [x + 0.31, 0, z + 0.12]], { fill: ['accent', 'f4', 'paper'][i], layer: 2, n: [0, 0.25, 1] });
    }
  }
  setRot(1.5 * SLOT); snakePlant(0, BACK + 0.12);

  // ── slice 2: desk with a laptop, a lamp and a chair ──
  setRot(2 * SLOT);
  {
    const z0 = BACK, z1 = BACK + 0.65;
    box(-0.8, 0.8, 0.72, 0.76, z0, z1, { fill: 'f2', top: 'f4' });
    for (const x of [-0.77, 0.73]) box(x, x + 0.04, 0, 0.72, z0 + 0.03, z1 - 0.03, { fill: 'f1' });
    box(-0.2, 0.2, 0.76, 0.78, z0 + 0.26, z0 + 0.52, { fill: 'f3', top: 'f4' });
    const scr = quad([[-0.2, 0.78, z0 + 0.26], [-0.2, 1.03, z0 + 0.19], [0.2, 1.03, z0 + 0.19], [0.2, 0.78, z0 + 0.26]], { fill: 'f1', layer: 2, n: [0, 0.27, 0.96] });
    decal(scr, [[-0.18, 0.8, z0 + 0.262], [-0.18, 1.01, z0 + 0.202], [0.18, 1.01, z0 + 0.202], [0.18, 0.8, z0 + 0.262]], { fill: 'screen' });
    light([0, 0.92, z0 + 0.3], 0.9, 0.3);
    // desk lamp
    cyl(0.55, z0 + 0.2, 0.76, 0.79, 0.08, 0.08, { fill: 'f3' });
    line([0.55, 0.79, z0 + 0.2], [0.5, 1.0, z0 + 0.25], 's2');
    line([0.5, 1.0, z0 + 0.25], [0.42, 0.98, z0 + 0.33], 's2');
    cyl(0.42, z0 + 0.33, 0.9, 0.99, 0.09, 0.03, { fill: 'lit', emit: true, sides: 10 });
    light([0.42, 0.9, z0 + 0.33], 0.7, 0.35);
    // chair, its back towards you
    const cz0 = z1 + 0.05, cz1 = z1 + 0.5;
    box(-0.22, 0.22, 0.42, 0.48, cz0, cz1, { fill: 'f3', top: 'f4' });
    box(-0.22, 0.22, 0.48, 0.98, cz1 - 0.05, cz1, { fill: 'f3' });
    box(-0.02, 0.02, 0.05, 0.42, cz0 + 0.2, cz0 + 0.24, { fill: 'f1' });
    cyl(0, cz0 + 0.22, 0, 0.05, 0.25, 0.22, { fill: 'f1', sides: 5 });
  }
  // softbox on a stand, lighting the room
  setRot(2.5 * SLOT);
  box(-0.22, -0.18, 0, 1.6, BACK + 0.2, BACK + 0.24, { fill: 'f1' });
  box(-0.5, 0.1, 1.55, 2.2, BACK + 0.05, BACK + 0.4, { fill: 'f1', front: 'lit', emitFront: true });
  light([-0.2, 1.88, BACK + 0.5], 1.8, 0.4);

  // ── slice 3: low bookshelf with books, records and a camera ──
  setRot(3 * SLOT);
  {
    const z0 = BACK, z1 = BACK + 0.36, x0 = -0.85, x1 = 0.85;
    quad([[x0, 0, z0 + 0.01], [x0, 0.92, z0 + 0.01], [x1, 0.92, z0 + 0.01], [x1, 0, z0 + 0.01]], { fill: 'f1', layer: 2, n: [0, 0, 1] });
    box(x0, x0 + 0.03, 0, 0.92, z0, z1, { fill: 'f2' });
    box(x1 - 0.03, x1, 0, 0.92, z0, z1, { fill: 'f2' });
    for (const y of [0, 0.44, 0.89]) box(x0, x1, y, y + 0.03, z0, z1, { fill: 'f2', top: 'f3' });
    bookRow(x0 + 0.05, 0.25, 0.03, z0 + 0.03, z1, 2, 0.38);
    for (let i = 0; i < 5; i++) box(0.3 + i * 0.03, 0.32 + i * 0.03, 0.03, 0.35, z0 + 0.02, z1 - 0.02, { fill: i % 2 ? 'ink' : 'f4', top: 'f3' });
    bookRow(x0 + 0.05, 0.1, 0.47, z0 + 0.03, z1, 9, 0.38);
    plant(0.45, z0 + 0.18, 0.62, 7, 0.22, 0.22, 0.1);
    // a film camera on top
    box(-0.55, -0.25, 0.92, 1.1, z0 + 0.08, z0 + 0.24, { fill: 'f1', top: 'f3' });
    cyl(-0.4, z0 + 0.28, 0.95, 1.05, 0.05, 0.05, { fill: 'lens', sides: 10 });
  }
  setRot(3.5 * SLOT); plant(0, BACK + 0.2, 0.36, 8, 0.3, 0.35, 0.2);

  // ── slice 4: bench with magazines, a skateboard against the wall ──
  setRot(4 * SLOT);
  {
    const z0 = BACK + 0.05, z1 = BACK + 0.45;
    box(-0.85, 0.4, 0.4, 0.46, z0, z1, { fill: 'f3', top: 'f4' });
    for (const x of [-0.8, 0.31]) box(x, x + 0.04, 0, 0.4, z0 + 0.03, z1 - 0.03, { fill: 'f1' });
    for (let i = 0; i < 4; i++) {
      const c = ['paper', 'accent', 'f4', 'paper'][i];
      box(-0.65 + i * 0.01, -0.3 + i * 0.01, 0.46 + i * 0.018, 0.476 + i * 0.018, z0 + 0.07, z0 + 0.33, { fill: c, top: c });
    }
    box(-0.1, 0.28, 0.46, 0.72, z0 + 0.08, z0 + 0.34, { fill: 'f1', top: 'f2' }); // camera bag
    box(-0.02, 0.2, 0.72, 0.75, z0 + 0.2, z0 + 0.22, { fill: 'f1' });
    // skateboard leaning on the wall
    const sx = 0.68, by = 0.04, bz = BACK + 0.32, ty = 0.86, tz = BACK + 0.04;
    const along = (y, dx, bulge) => { const t = (y - by) / (ty - by); return [sx + dx, y, bz + (tz - bz) * t + bulge]; };
    const deck = [];
    for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * Math.PI; deck.push(along(ty - 0.1 - Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0.005)); }
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; deck.push(along(by + 0.1 - Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0.005)); }
    const d = quad(deck, { fill: 'f4', layer: 2, n: [0, 0.32, 0.95] });
    decal(d, [along(0.42, -0.06, 0.008), along(0.56, -0.06, 0.008), along(0.56, 0.06, 0.008), along(0.42, 0.06, 0.008)], { fill: 'accent' });
  }
  // film camera on a tripod, between the prints, pointing into the room
  setRot(4.5 * SLOT);
  {
    const tc = [0, BACK + 0.45];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      const foot = [tc[0] + Math.cos(a) * 0.42, 0, tc[1] + Math.sin(a) * 0.42];
      const s = [-Math.sin(a) * 0.02, 0, Math.cos(a) * 0.02];
      quad([add(foot, s, -1), [tc[0] - s[0], 1.22, tc[1] - s[2]], [tc[0] + s[0], 1.22, tc[1] + s[2]], add(foot, s)], { fill: 'f1', layer: 2 });
    }
    box(tc[0] - 0.12, tc[0] + 0.12, 1.22, 1.47, tc[1] - 0.18, tc[1] + 0.18, { fill: 'f1', top: 'f3' });
    box(tc[0] - 0.05, tc[0] + 0.05, 1.47, 1.57, tc[1] - 0.1, tc[1] + 0.06, { fill: 'f2' });
    cyl(tc[0] + 0.14, tc[1] - 0.05, 1.47, 1.62, 0.1, 0.1, { fill: 'f2', sides: 12 }); // film magazine
    // lens along +z
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * TAU, a1 = ((i + 1) / 10) * TAU, r = 0.085, y = 1.345;
      quad([
        [tc[0] + Math.cos(a0) * r, y + Math.sin(a0) * r, tc[1] + 0.18],
        [tc[0] + Math.cos(a0) * r * 1.15, y + Math.sin(a0) * r * 1.15, tc[1] + 0.42],
        [tc[0] + Math.cos(a1) * r * 1.15, y + Math.sin(a1) * r * 1.15, tc[1] + 0.42],
        [tc[0] + Math.cos(a1) * r, y + Math.sin(a1) * r, tc[1] + 0.18],
      ], { fill: 'f2', layer: 2, n: [Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2), 0], noStroke: true });
    }
    quad(disc(tc[0], 1.345, tc[1] + 0.42, 0.098, 10), { fill: 'lens', layer: 2, n: [0, 0, 1] });
  }

  // ── slice 5: armchair and a side table ──
  setRot(5 * SLOT);
  {
    const z0 = BACK + 0.05, z1 = BACK + 1.0, x0 = -0.75, x1 = 0.2;
    box(x0, x1, 0.15, 0.45, z0, z1, { fill: 'f2' });
    box(x0, x1, 0.45, 1.05, z0, z0 + 0.25, { fill: 'f2' });
    box(x0 - 0.15, x0, 0.15, 0.7, z0, z1, { fill: 'f1' });
    box(x1, x1 + 0.15, 0.15, 0.7, z0, z1, { fill: 'f1' });
    box(x0 + 0.05, x1 - 0.05, 0.45, 0.55, z0 + 0.28, z1 - 0.03, { fill: 'f3', top: 'f4' });
    box(x0 + 0.25, x1 - 0.25, 0.55, 0.82, z0 + 0.25, z0 + 0.38, { fill: 'accent' });
    cyl(0.75, BACK + 0.45, 0, 0.55, 0.05, 0.05, { fill: 'f1', sides: 8 });
    cyl(0.75, BACK + 0.45, 0.55, 0.59, 0.28, 0.28, { fill: 'f2', top: 'f4', sides: 14 });
    cyl(0.7, BACK + 0.4, 0.59, 0.72, 0.07, 0.05, { fill: 'f4', sides: 8 });
  }
  setRot(5.5 * SLOT); plant(0, BACK + 0.2, 0.7, 9, 0.5, 0.95, 0.24);

  // ── slice 6, behind you: the window you came in through ──
  setRot(6 * SLOT);
  {
    const z = -(R - 0.07), w = 0.72, y0 = 0.55, y1 = 3.0;
    const flat = (pts, fill, dz) => quad(pts.map(([x, y]) => [x, y, z + dz]), { fill, layer: 1, n: [0, 0, 1] });
    const rect = (x0, y0r, x1, y1r) => [[x0, y0r], [x0, y1r], [x1, y1r], [x1, y0r]];
    flat(rect(-w - 0.1, y0 - 0.1, w + 0.1, y1 + 0.1), 'f3', 0);
    flat(rect(-w, y0, w, y1), 'sky', 0.005);
    quad(disc(0.36, 2.55, z + 0.008, 0.12, 14), { fill: 'paper', layer: 1, n: [0, 0, 1] }); // moon
    flat([[-w, y0], [-w, 1.3], [-0.5, 1.3], [-0.5, 1.7], [-0.25, 1.7], [-0.25, 1.15], [0.02, 1.15], [0.02, 1.95], [0.3, 1.95], [0.3, 1.4], [w, 1.4], [w, y0]], 'city', 0.01);
    for (const [x, y] of [[-0.6, 1.1], [-0.4, 1.45], [-0.15, 0.95], [0.1, 1.7], [0.1, 1.45], [0.2, 1.2], [0.45, 1.15], [0.6, 0.85], [-0.6, 0.75]]) flat(rect(x, y, x + 0.06, y + 0.08), 'lit', 0.012);
    // frame bars
    flat(rect(-0.02, y0, 0.02, y1), 'f3', 0.015);
    for (const y of [1.15, 1.8, 2.4]) flat(rect(-w, y - 0.02, w, y + 0.02), 'f3', 0.015);
    box(-w - 0.18, w + 0.18, 0.46, 0.55, z, z + 0.22, { fill: 'f3', top: 'f4' }); // sill
    cyl(-0.45, z + 0.12, 0.55, 0.7, 0.06, 0.08, { fill: 'f2', top: 'soil', sides: 8 });
    plant(0.45, z + 0.12, 0.7, 6, 0.12, 0.16, 0.07);
  }
  setRot(6.5 * SLOT); floorLamp(0, BACK + 0.2);

  // ── slice 7: console with a vintage TV ──
  setRot(7 * SLOT);
  {
    const z0 = BACK, z1 = BACK + 0.42;
    box(-0.7, 0.7, 0.14, 0.55, z0, z1, { fill: 'f2', top: 'f4' });
    legs(-0.68, 0.68, z0 + 0.03, z1 - 0.03, 0.14);
    const tv = box(-0.3, 0.3, 0.55, 1.0, z0 + 0.03, z1, { fill: 'f1', top: 'f2' });
    decal(tv.front, [[-0.25, 0.6, z1 + 0.002], [-0.25, 0.95, z1 + 0.002], [0.13, 0.95, z1 + 0.002], [0.13, 0.6, z1 + 0.002]], { fill: 'screen' });
    decal(tv.front, disc(0.21, 0.88, z1 + 0.002, 0.025, 8), { fill: 'f3' });
    decal(tv.front, disc(0.21, 0.78, z1 + 0.002, 0.025, 8), { fill: 'f3' });
    light([-0.06, 0.78, z1 + 0.1], 0.9, 0.35);
    line([-0.02, 1.0, z0 + 0.2], [-0.18, 1.12, z0 + 0.22], 's2');
    line([0.02, 1.0, z0 + 0.2], [0.2, 1.11, z0 + 0.2], 's2');
    for (let i = 0; i < 3; i++) box(0.38, 0.6, 0.55 + i * 0.03, 0.575 + i * 0.03, z0 + 0.08, z0 + 0.32, { fill: 'f1', top: ['accent', 'f4', 'paper'][i] });
  }
  // tall bookshelf
  setRot(7.5 * SLOT);
  {
    const z0 = BACK, z1 = BACK + 0.35, x0 = -0.4, x1 = 0.4;
    quad([[x0, 0, z0 + 0.01], [x0, 2.4, z0 + 0.01], [x1, 2.4, z0 + 0.01], [x1, 0, z0 + 0.01]], { fill: 'f1', layer: 2, n: [0, 0, 1] });
    box(x0, x0 + 0.04, 0, 2.4, z0, z1, { fill: 'f2' });
    box(x1 - 0.04, x1, 0, 2.4, z0, z1, { fill: 'f2' });
    for (let s = 0; s < 5; s++) {
      const y = 0.08 + s * 0.48;
      box(x0, x1, y - 0.03, y, z0, z1, { fill: 'f2', top: 'f3' });
      bookRow(x0 + 0.06, x1 - 0.04, y, z0 + 0.03, z1, s * 4, 0.36);
    }
    box(x0, x1, 2.37, 2.4, z0, z1, { fill: 'f2', top: 'f3' });
  }

  // ── slice 8: sideboard with a clapperboard and film reels ──
  setRot(8 * SLOT);
  {
    const z0 = BACK, z1 = BACK + 0.42;
    const sb = box(-0.85, 0.85, 0.16, 0.66, z0, z1, { fill: 'f2', top: 'f4' });
    for (const x of [-0.28, 0.28]) decal(sb.front, [[x - 0.01, 0.2, z1 + 0.002], [x - 0.01, 0.62, z1 + 0.002], [x + 0.01, 0.62, z1 + 0.002], [x + 0.01, 0.2, z1 + 0.002]], { fill: 'f1' });
    legs(-0.82, 0.82, z0 + 0.03, z1 - 0.03, 0.16);
    // clapperboard, leaning back against the wall
    const lean = y => z0 + 0.28 - (y - 0.66) * 0.276;
    const on = (x, y, dz = 0.002) => [x, y, lean(y) + dz];
    const cb = quad([on(-0.65, 0.66, 0), on(-0.65, 0.95, 0), on(-0.25, 0.95, 0), on(-0.25, 0.66, 0)], { fill: 'ink', layer: 2, n: [0, 0.27, 0.96] });
    for (let i = 0; i < 3; i++) { const y = 0.71 + i * 0.07; decal(cb, [on(-0.6, y), on(-0.6, y + 0.012), on(-0.3, y + 0.012), on(-0.3, y)], { fill: 'paper' }); }
    const arm = quad([on(-0.66, 0.96, 0), on(-0.66, 1.03, 0), on(-0.24, 1.08, 0), on(-0.24, 1.01, 0)], { fill: 'paper', layer: 2, n: [0, 0.27, 0.96] });
    for (let i = 0; i < 4; i++) { const x = -0.62 + i * 0.1, y = 0.965 + i * 0.012; decal(arm, [on(x, y), on(x + 0.04, y), on(x + 0.06, y + 0.06), on(x + 0.02, y + 0.06)], { fill: 'ink' }); }
    // two film reels standing up
    for (const [x, r] of [[0.25, 0.2], [0.58, 0.15]]) {
      const reel = quad(disc(x, 0.66 + r, z0 + 0.22, r, 18), { fill: 'f4', layer: 2, n: [0, 0, 1] });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; decal(reel, disc(x + Math.cos(a) * r * 0.5, 0.66 + r + Math.sin(a) * r * 0.5, z0 + 0.221, r * 0.22, 8), { fill: 'f1' }); }
      decal(reel, disc(x, 0.66 + r, z0 + 0.221, r * 0.1, 8), { fill: 'f1' });
    }
  }
  setRot(8.5 * SLOT); plant(0, BACK + 0.15, 0.5, 11, 0.5, 1.0, 0.25);

  // ── slice 9: guitar on a stand next to an amp ──
  setRot(9 * SLOT);
  {
    const z0 = BACK + 0.05;
    const amp = box(0.15, 0.75, 0, 0.55, z0, z0 + 0.32, { fill: 'f1', top: 'f2' });
    decal(amp.front, [[0.2, 0.05, z0 + 0.322], [0.2, 0.42, z0 + 0.322], [0.7, 0.42, z0 + 0.322], [0.7, 0.05, z0 + 0.322]], { fill: 'f2' });
    decal(amp.front, disc(0.45, 0.235, z0 + 0.323, 0.14, 16), { fill: 'f1' });
    for (let i = 0; i < 4; i++) decal(amp.front, disc(0.25 + i * 0.07, 0.48, z0 + 0.322, 0.018, 6), { fill: 'f4' });
    // acoustic guitar, leaning back a little: outline from the bottom up the right side
    const half = [[0, 0.12], [0.14, 0.14], [0.21, 0.22], [0.23, 0.33], [0.2, 0.43], [0.14, 0.5], [0.13, 0.55], [0.16, 0.63], [0.15, 0.71], [0.1, 0.76], [0.03, 0.77]];
    const gx = -0.3, lean = 0.13, gz = z0 + 0.42;
    const gp = (x, y, dz = 0) => [gx + x, y, gz - y * lean + dz];
    const outline = [...half.map(([x, y]) => gp(x, y)), ...half.slice().reverse().map(([x, y]) => gp(-x, y))];
    const body = quad(outline, { fill: 'f4', layer: 2, n: [0, lean, 1] });
    decal(body, disc(0, 0, 0, 0.055, 12).map(([x, y]) => gp(x, y + 0.55, 0.002)), { fill: 'ink' });
    decal(body, [gp(-0.07, 0.24, 0.002), gp(-0.07, 0.27, 0.002), gp(0.07, 0.27, 0.002), gp(0.07, 0.24, 0.002)], { fill: 'f1' });
    const neck = quad([gp(-0.025, 0.77), gp(-0.022, 1.22), gp(0.022, 1.22), gp(0.025, 0.77)], { fill: 'f1', layer: 2, n: [0, lean, 1] });
    decal(neck, [gp(-0.003, 0.78, 0.003), gp(-0.003, 1.2, 0.003), gp(0.003, 1.2, 0.003), gp(0.003, 0.78, 0.003)], { fill: 'paper' });
    quad([gp(-0.04, 1.22), gp(-0.045, 1.36), gp(0.045, 1.36), gp(0.04, 1.22)], { fill: 'f2', layer: 2, n: [0, lean, 1] });
    // stand
    line([gx - 0.18, 0.0, gz + 0.12], [gx, 0.2, gz - 0.02], 's2');
    line([gx + 0.18, 0.0, gz + 0.12], [gx, 0.2, gz - 0.02], 's2');
  }
  setRot(9.5 * SLOT); cyl(0, BACK + 0.4, 0, 0.4, 0.3, 0.3, { fill: 'f3', top: 'accent', sides: 14 }); // pouf

  // ── slice 10: director's chair and a little table with film cans ──
  setRot(10 * SLOT);
  {
    const z0 = BACK + 0.2, z1 = BACK + 0.65, x0 = -0.55, x1 = -0.05;
    box(x0, x1, 0.45, 0.48, z0, z1, { fill: 'accent', top: 'accent' });
    box(x0, x1, 0.72, 0.92, z0 - 0.02, z0 + 0.01, { fill: 'accent' });
    for (const x of [x0 - 0.02, x1]) {
      box(x, x + 0.02, 0.45, 0.94, z0 - 0.02, z0, { fill: 'f1' });
      box(x, x + 0.02, 0.6, 0.62, z0, z1, { fill: 'f1' });
      quad([[x, 0, z0], [x, 0.45, z1], [x + 0.02, 0.45, z1], [x + 0.02, 0, z0]], { fill: 'f1', layer: 2 });
      quad([[x, 0, z1], [x, 0.45, z0], [x + 0.02, 0.45, z0], [x + 0.02, 0, z1]], { fill: 'f1', layer: 2 });
    }
    cyl(0.5, BACK + 0.35, 0, 0.5, 0.04, 0.04, { fill: 'f1', sides: 8 });
    cyl(0.5, BACK + 0.35, 0.5, 0.53, 0.25, 0.25, { fill: 'f2', top: 'f4', sides: 14 });
    for (let i = 0; i < 3; i++) cyl(0.48 + (i % 2) * 0.03, BACK + 0.35, 0.53 + i * 0.035, 0.56 + i * 0.035, 0.15, 0.15, { fill: 'f3', top: ['f4', 'accent', 'f4'][i], sides: 14 });
  }
  setRot(10.5 * SLOT); plant(0, BACK + 0.2, 0.42, 8, 0.3, 0.38, 0.18);

  // ── slice 11: low table with books and a sculpture ──
  setRot(11 * SLOT);
  {
    const z0 = BACK + 0.05, z1 = BACK + 0.5;
    box(-0.8, 0.8, 0.3, 0.36, z0, z1, { fill: 'f2', top: 'f4' });
    for (const x of [-0.75, 0.68]) box(x, x + 0.07, 0, 0.3, z0 + 0.05, z1 - 0.05, { fill: 'f1' });
    for (let i = 0; i < 4; i++) box(-0.6 + i * 0.015, -0.15 - i * 0.02, 0.36 + i * 0.05, 0.41 + i * 0.05, z0 + 0.08, z0 + 0.38 - i * 0.02, { fill: books[(i * 3) % books.length], top: 'f4' });
    cyl(0.4, z0 + 0.22, 0.36, 0.42, 0.11, 0.11, { fill: 'f2', top: 'f3', sides: 10 });
    cyl(0.4, z0 + 0.22, 0.42, 0.66, 0.035, 0.035, { fill: 'f3', sides: 8 });
    cyl(0.4, z0 + 0.22, 0.66, 0.86, 0.09, 0.07, { fill: 'paper', top: 'paper', sides: 12 });
    cyl(0.12, z0 + 0.25, 0.36, 0.43, 0.13, 0.17, { fill: 'f3', top: 'f1', sides: 12 }); // bowl
  }

  // ── the prints: one per slice in CONFIG.printSlots, with a spotlight above each ──
  const prints = CONFIG.printSlots.map(k => {
    const a = k * SLOT;
    setRot(a);
    cyl(0, -3.5, HT - 0.32, HT - 0.16, 0.06, 0.085, { fill: 'f1', top: 'f2', sides: 10 });
    box(-0.012, 0.012, HT - 0.16, HT, -3.512, -3.488, { fill: 'f1' });
    return {
      angle: a,
      center: tr([0, CONFIG.print.y, -(R - 0.17)]),
      right: tr([1, 0, 0]),
      normal: tr([0, 0, 1]),
      lamp: tr([0, HT - 0.32, -3.5]),
      w: CONFIG.print.height * (2 / 3),
      h: CONFIG.print.height,
      focus: 0,
    };
  });

  return { P, L, lights, sign, prints };
}

// ── renderer ──────────────────────────────────────────────────────────────────
class GigsRoom {
  constructor(section) {
    this.el = section;
    this.canvas = section.querySelector('.js-room');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.scene = section.querySelector('.js-scene');
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.world = buildScene();
    const works = [...section.querySelectorAll('.js-work')];
    this.world.prints.forEach((pr, i) => {
      pr.work = works[i];
      if (!pr.work) return;
      try { const d = JSON.parse(pr.work.dataset.project); pr.src = d.src; pr.caption = d.caption; } catch (e) { /* no project data */ }
    });
    this.world.prints = this.world.prints.filter(pr => pr.work);
    this.cam = { z: CONFIG.start, yaw: 0, set: false };
    this.state = 0;
    this.visible = false;
    this.hit = null;
    this.frame = this.frame.bind(this);
    this.readColors();
    this.resize();

    new ResizeObserver(() => this.resize()).observe(this.canvas);
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible) { this.loadPrints(); this.play(); }
    }).observe(section);
    new MutationObserver(() => { this.readColors(); this.draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => this.measure(), { passive: true });
    window.addEventListener('load', () => this.measure(), { once: true });
    section.addEventListener('click', e => this.onClick(e));
    section.addEventListener('pointermove', e => { this.el.style.cursor = this.hitTest(e) ? 'pointer' : ''; }, { passive: true });
  }

  /** Load each gig's photo once, scaled down, and fit its print to the photo's shape. */
  loadPrints() {
    if (this.loading) return;
    this.loading = true;
    for (const pr of this.world.prints) {
      if (!pr.src) continue;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const s = Math.min(1, CONFIG.textureHeight / img.naturalHeight);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * s));
        c.height = Math.max(1, Math.round(img.naturalHeight * s));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const aspect = img.naturalWidth / img.naturalHeight;
        pr.h = CONFIG.print.height;
        pr.w = pr.h * aspect;
        if (pr.w > CONFIG.print.maxWidth) { pr.w = CONFIG.print.maxWidth; pr.h = pr.w / aspect; }
        pr.tex = c;
        this.draw();
      };
      img.src = pr.src;
    }
  }

  readColors() {
    const cs = getComputedStyle(document.documentElement);
    const ink = parseColor(cs.getPropertyValue('--color-building'), [20, 20, 20]);
    const cream = parseColor(cs.getPropertyValue('--color-primary'), [255, 242, 237]);
    const light = parseColor(cs.getPropertyValue('--color-white'), [255, 240, 235]);
    const m = t => rgba(mix(ink, cream, t));
    this.colors = {
      floor: m(0.11), ceiling: m(0.035), wall: m(0.085), wallLow: m(0.065),
      rug: m(0.17), rugIn: m(0.13),
      f1: m(0.12), f2: m(0.17), f3: m(0.23), f4: m(0.32),
      accent: m(0.55), paper: m(0.78), ink: m(0.02), inkSoft: m(0.35), soil: m(0.06),
      leaf: m(0.2), leaf2: m(0.28), lens: m(0.45), sky: m(0.5), city: m(0.08), s2c: m(0.5),
      lit: rgba(light, 0.95), screen: rgba(mix(light, ink, 0.12)),
      s0: rgba(cream, 0.06), s1: rgba(cream, 0.16), s2: rgba(cream, 0.45),
      edge: rgba(cream, 0.42), edgeShell: rgba(cream, 0.2),
      glow: light, cream,
      neon: rgba(light),
      neonGlow: rgba(cream),
    };
  }

  measure() {
    const r = this.el.getBoundingClientRect();
    this.docTop = r.top + window.scrollY;
    this.height = this.el.offsetHeight;
  }

  resize() {
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    if (!W || !H) return;
    this.W = W;
    this.H = H;
    this.mobile = W <= 767;
    this.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr);
    this.canvas.width = Math.round(W * this.dpr);
    this.canvas.height = Math.round(H * this.dpr);
    this.f = Math.max(W * 0.6, H * 0.78); // focal length: ~80° wide on desktop
    this.measure();
    this.draw();
  }

  play() {
    if (!this.raf && this.visible) this.raf = requestAnimationFrame(this.frame);
  }

  frame() {
    this.raf = 0;
    if (!this.visible) return;
    this.update();
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  }

  /**
   * Camera from the section's scroll: walk in with the zoom, then turn a full circle,
   * easing into each slice of the wall so every print gets a moment in front of you.
   */
  update() {
    const vh = window.innerHeight;
    const start = this.docTop - vh * 0.25;
    const end = this.docTop + this.height - vh * 0.75;
    const p = clamp((window.scrollY - start) / Math.max(1, end - start), 0, 1);
    this.state = clamp(parseFloat(this.scene?.style.getPropertyValue('--state')) || 0, 0, 1);
    const u = clamp((p - CONFIG.turnFrom) / (CONFIG.turnTo - CONFIG.turnFrom), 0, 1);
    const s = u * CONFIG.slots, k = Math.floor(s), fr = s - k;
    const turn = (k + fr - (CONFIG.dwell * Math.sin(TAU * fr)) / TAU) * SLOT;
    const target = { z: lerp(CONFIG.start, 0, smooth(this.state)), yaw: turn };
    const kk = this.reduced.matches ? 1 : CONFIG.smooth;
    if (!this.cam.set) { Object.assign(this.cam, target, { set: true }); return; }
    this.cam.z += (target.z - this.cam.z) * kk;
    this.cam.yaw += (target.yaw - this.cam.yaw) * kk;
  }

  draw() {
    if (!this.W) return;
    const { ctx, W, H, dpr, f, colors: C } = this;
    const { yaw, z: cz } = this.cam;
    const cam = [0, CONFIG.eye, cz];
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const fwd = [sy, 0, -cy];
    const right = [cy, 0, sy];
    const cp = Math.cos(CONFIG.pitch), sp = Math.sin(CONFIG.pitch);
    const near = 0.05;

    const toView = p => {
      const dx = p[0] - cam[0], dy = p[1] - cam[1], dz = p[2] - cam[2];
      const vx = dx * right[0] + dz * right[2];
      const d = dx * fwd[0] + dz * fwd[2];
      return [vx, dy * cp - d * sp, dy * sp + d * cp];
    };
    const project = v => this.proj(v);
    const clip = vs => {
      const out = [];
      for (let i = 0; i < vs.length; i++) {
        const a = vs[i], b = vs[(i + 1) % vs.length];
        const ain = a[2] > near, bin = b[2] > near;
        if (ain) out.push(a);
        if (ain !== bin) {
          const t = (near - a[2]) / (b[2] - a[2]);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]);
        }
      }
      return out;
    };
    const facing = (n, c) => n[0] * (cam[0] - c[0]) + n[1] * (cam[1] - c[1]) + n[2] * (cam[2] - c[2]) > 0;
    const path = s => this.path(s);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = C.ceiling;
    ctx.fillRect(0, 0, W, H);
    ctx.lineJoin = 'round';

    const items = [];
    for (const poly of this.world.P) {
      if (poly.n && !facing(poly.n, poly.pts[0])) continue;
      const v = clip(poly.pts.map(toView));
      if (v.length < 3) continue;
      let depth = 0;
      for (const q of v) depth += q[2];
      items.push({ poly, layer: poly.layer, s: v.map(project), depth: depth / v.length });
    }

    // the prints: the one in the middle of your view lights up and comes towards you
    const inside = smooth(clamp((this.state - 0.55) / 0.45, 0, 1));
    const fwdOff = (this.mobile ? CONFIG.print.forwardMobile : CONFIG.print.forward) * inside;
    let best = null;
    for (const pr of this.world.prints) {
      const d = Math.abs(wrap(yaw - pr.angle));
      pr.focus = smooth(clamp(1 - d / (SLOT * 0.75), 0, 1)) * inside;
      if (!facing(pr.normal, pr.center)) continue;
      const c = add(pr.center, pr.normal, pr.focus * fwdOff);
      const corner = (sx, syy, pad) => add(add(c, pr.right, sx * (pr.w / 2 + pad)), [0, 1, 0], syy * (pr.h / 2 + pad));
      const quad3 = pad => [corner(-1, 1, pad), corner(1, 1, pad), corner(1, -1, pad), corner(-1, -1, pad)].map(toView);
      const outer = quad3(0.05), photo = quad3(0);
      if (outer.some(q => q[2] < 0.3)) continue;
      const item = { print: pr, layer: 2, depth: outer.reduce((a, q) => a + q[2], 0) / 4, outer: outer.map(project), photo, photoS: photo.map(project), center: project(toView(c)) };
      items.push(item);
      if (pr.focus > 0.55 && (!best || pr.focus > best.print.focus)) best = item;
    }
    items.sort((a, b) => a.layer - b.layer || (a.layer === 2 ? b.depth - a.depth : 0));

    const drawLines = () => {
      ctx.lineWidth = 1;
      for (const l of this.world.L) {
        let a = toView(l.a), b = toView(l.b);
        if (a[2] <= near && b[2] <= near) continue;
        if (a[2] <= near) { const t = (near - a[2]) / (b[2] - a[2]); a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]; }
        if (b[2] <= near) { const t = (near - b[2]) / (a[2] - b[2]); b = [b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t, near]; }
        const pa = project(a), pb = project(b);
        ctx.strokeStyle = C[l.stroke];
        ctx.beginPath();
        ctx.moveTo(pa[0], pa[1]);
        ctx.lineTo(pb[0], pb[1]);
        ctx.stroke();
      }
    };

    let linesDrawn = false;
    for (const it of items) {
      if (!linesDrawn && it.layer > 0) { drawLines(); linesDrawn = true; }
      if (it.print) { this.drawPrint(it); continue; }
      path(it.s);
      ctx.fillStyle = C[it.poly.fill] || it.poly.fill;
      ctx.fill();
      if (!it.poly.noStroke) {
        ctx.strokeStyle = it.layer === 0 ? C.edgeShell : C.edge;
        ctx.lineWidth = it.layer === 0 ? 1 : 0.8;
        ctx.stroke();
      }
      if (it.poly.decals) {
        for (const d of it.poly.decals) {
          const v = clip(d.pts.map(toView));
          if (v.length < 3) continue;
          path(v.map(project));
          ctx.fillStyle = C[d.fill] || d.fill;
          ctx.fill();
        }
      }
    }
    if (!linesDrawn) drawLines();

    this.drawSign(toView, project, cam, near);

    // soft glow around the lamps and screens, and the spotlights on the prints
    ctx.globalCompositeOperation = 'screen';
    const glow = (x, y, r, a) => {
      if (r < 1) return;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(C.glow, a));
      g.addColorStop(1, rgba(C.glow, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const lt of this.world.lights) {
      const v = toView(lt.p);
      if (v[2] <= 0.2) continue;
      const [x, y] = project(v);
      glow(x, y, ((f * lt.r) / v[2]) * 0.5, lt.a);
    }
    for (const it of items) {
      const pr = it.print;
      if (!pr || pr.focus < 0.01) continue;
      // a beam from the ceiling spot down onto the print
      const lv = toView(pr.lamp);
      if (lv[2] > 0.3) {
        const l = project(lv), [tl, tr, br, bl] = it.outer;
        const g = ctx.createLinearGradient(l[0], l[1], (bl[0] + br[0]) / 2, (bl[1] + br[1]) / 2);
        g.addColorStop(0, rgba(C.glow, 0.18 * pr.focus));
        g.addColorStop(1, rgba(C.glow, 0));
        ctx.fillStyle = g;
        const spread = (br[0] - bl[0]) * 0.18;
        path([[l[0] - 3, l[1]], [l[0] + 3, l[1]], [Math.max(tr[0], br[0]) + spread, br[1]], [Math.min(tl[0], bl[0]) - spread, bl[1]]]);
        ctx.fill();
      }
      glow(it.center[0], it.center[1], Math.abs(it.outer[2][1] - it.outer[1][1]) * 0.95, 0.16 * pr.focus);
    }
    ctx.globalCompositeOperation = 'source-over';

    // gentle vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    this.hit = best && this.state > 0.9 ? { quad: best.outer, print: best.print } : null;
    if (best) this.drawCaption(best);
  }

  proj(v) {
    return [this.W / 2 + (this.f * v[0]) / v[2], this.H / 2 - (this.f * v[1]) / v[2]];
  }

  path(s) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(s[0][0], s[0][1]);
    for (let i = 1; i < s.length; i++) ctx.lineTo(s[i][0], s[i][1]);
    ctx.closePath();
  }

  /** A framed print: dark frame, the photo mapped onto the wall in thin strips, dimmed unless lit. */
  drawPrint(it) {
    const { ctx, colors: C } = this;
    const pr = it.print;
    this.path(it.outer);
    ctx.fillStyle = C.ink;
    ctx.fill();
    ctx.strokeStyle = C.edge;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    const [tl, tr, br, bl] = it.photo;
    if (pr.tex) {
      // perspective-correct along the edges, mapped as two flat triangles per narrow strip
      const N = 12, tw = pr.tex.width, th = pr.tex.height;
      const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const top = [], bot = [];
      for (let i = 0; i <= N; i++) { top.push(this.proj(at(tl, tr, i / N))); bot.push(this.proj(at(bl, br, i / N))); }
      for (let i = 0; i < N; i++) {
        const u0 = (i / N) * tw, u1 = ((i + 1) / N) * tw;
        // widen each strip by a hair so neighbours overlap; the first triangle's mapping fills
        // the whole strip, then the second one is laid over its own half
        const ex = 0.7, a = [top[i][0] - ex, top[i][1]], b = [top[i + 1][0] + ex, top[i + 1][1]];
        const c = [bot[i][0] - ex, bot[i][1]], d = [bot[i + 1][0] + ex, bot[i + 1][1]];
        this.drawTri(pr.tex, [u0, 0], [u1, 0], [u0, th], top[i], top[i + 1], bot[i], [a, b, d, c]);
        this.drawTri(pr.tex, [u1, 0], [u1, th], [u0, th], top[i + 1], bot[i + 1], bot[i], [b, d, c]);
      }
    } else {
      this.path(it.photoS);
      ctx.fillStyle = C.f3;
      ctx.fill();
    }
    // the gallery is dim; only the print in front of you is fully lit
    const dim = 0.55 * (1 - pr.focus);
    if (dim > 0.005) {
      this.path(it.photoS);
      ctx.fillStyle = `rgba(0,0,0,${dim})`;
      ctx.fill();
    }
  }

  /** Map an image so source points s0 s1 s2 land on screen points d0 d1 d2, inside clip polygon. */
  drawTri(img, s0, s1, s2, d0, d1, d2, clip) {
    const { ctx, dpr } = this;
    const den = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]);
    if (!den) return;
    const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / den;
    const b = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / den;
    const c = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / den;
    const d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / den;
    const e = d0[0] - a * s0[0] - c * s0[1];
    const f = d0[1] - b * s0[0] - d * s0[1];
    ctx.save();
    this.path(clip);
    ctx.clip();
    ctx.setTransform(a * dpr, b * dpr, c * dpr, d * dpr, e * dpr, f * dpr);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  /** Number, name and a hint under the print in front of you. */
  drawCaption(it) {
    const { ctx, colors: C, W } = this;
    const pr = it.print;
    const a = clamp((pr.focus - 0.5) / 0.25, 0, 1) * clamp((this.state - 0.85) / 0.15, 0, 1);
    if (a <= 0) return;
    const b = it.outer;
    const x = (b[2][0] + b[3][0]) / 2;
    const y = Math.max(b[2][1], b[3][1]) + 16;
    const i = this.world.prints.indexOf(pr);
    const n = this.world.prints.length;
    const size = clamp(W * 0.026, 22, 40);
    const mono = '500 11px "Fraktion Mono", ui-monospace, monospace';
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = rgba(C.cream, 0.7);
    ctx.font = mono;
    ctx.fillText(`${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`, x, y);
    ctx.fillStyle = rgba(C.cream, 1);
    ctx.font = `700 ${size}px "Bigger Display", Impact, sans-serif`;
    ctx.fillText((pr.caption || '').toUpperCase(), x, y + 18);
    ctx.fillStyle = rgba(C.cream, 0.7);
    ctx.font = mono;
    ctx.fillText('VIEW PROJECT  \u2197', x, y + 26 + size);
    ctx.restore();
  }

  hitTest(e) {
    if (!this.hit) return null;
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const x = ((e.clientX - r.left) / r.width) * this.W;
    const y = ((e.clientY - r.top) / r.height) * this.H;
    const q = this.hit.quad;
    let inside = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      if ((q[i][1] > y) !== (q[j][1] > y) && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) inside = !inside;
    }
    return inside ? this.hit.print : null;
  }

  /** Clicking the lit print opens its project, through the same button the old cards used. */
  onClick(e) {
    const pr = this.hitTest(e);
    if (!pr) return;
    e.preventDefault();
    pr.work.querySelector('.js-project-button')?.click();
  }

  /** The neon "CITY BOYS" sign above the sofa, drawn with an affine fit to the wall. */
  drawSign(toView, project, cam, near) {
    const s = this.world.sign;
    const { ctx, colors: C } = this;
    const toCam = [cam[0] - s.center[0], cam[1] - s.center[1], cam[2] - s.center[2]];
    if (toCam[0] * s.normal[0] + toCam[1] * s.normal[1] + toCam[2] * s.normal[2] <= 0) return;
    const p0 = add(add(s.center, s.right, -s.width / 2), [0, 1, 0], -s.height / 2);
    const pu = add(p0, s.right, s.width);
    const pv = add(p0, [0, 1, 0], s.height);
    const v0 = toView(p0), vu = toView(pu), vv = toView(pv);
    if (v0[2] <= near * 4 || vu[2] <= near * 4 || vv[2] <= near * 4) return;
    const a = project(v0), b = project(vu), c = project(vv);
    const base = 100;
    ctx.save();
    ctx.setTransform(
      ((b[0] - a[0]) / base) * this.dpr, ((b[1] - a[1]) / base) * this.dpr,
      ((a[0] - c[0]) / (base * 0.16)) * this.dpr, ((a[1] - c[1]) / (base * 0.16)) * this.dpr,
      a[0] * this.dpr, a[1] * this.dpr,
    );
    ctx.font = `800 ${base * 0.16}px Syne, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 0.6;
    ctx.shadowColor = C.neonGlow;
    ctx.shadowBlur = 18 * this.dpr;
    ctx.strokeStyle = C.neon;
    const t = s.text.split('').join(String.fromCharCode(8202));
    const tw = ctx.measureText(t).width;
    ctx.translate((base - tw) / 2, 0);
    ctx.strokeText(t, 0, 0);
    ctx.shadowBlur = 6 * this.dpr;
    ctx.strokeText(t, 0, 0);
    ctx.restore();
  }
}

const section = document.querySelector('.s-work');
if (section) new GigsRoom(section);
