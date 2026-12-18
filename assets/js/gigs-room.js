/**
 * Gigs section: the room behind the window.
 *
 * Scrolling zooms through the facade's main window (assets/js/work.js) into this room, a
 * small 3D scene drawn on a canvas in the site's line-art style: dark surfaces with light
 * edges, lit lamps and screens. The camera starts at the window looking in, walks into
 * the room as you enter, then turns a full circle while your gigs fly past, and is back
 * at the window when you leave.
 *
 * Units are metres. The room is 9 × 9 m and 3.4 m high, centred on x = 0, z = 0; north is -z.
 * Colours come from the site's variables, so the room follows the contrast toggle.
 */

const CONFIG = {
  room: { half: 4.5, height: 3.4 },
  eye: 1.5,                // camera height
  start: 4.35,             // camera z at the window
  inside: 0.7,             // camera z once inside
  pitch: -0.06,            // look slightly down
  turnFrom: 0.12,          // share of the section's scroll before the camera starts turning…
  turnTo: 0.86,            // …and when it has turned a full circle
  smooth: 0.12,            // camera smoothing per frame (60 fps)
  maxDpr: 2,
};

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgba = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;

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
// Every surface is a polygon {pts, fill, stroke, layer, n?, emit?}. Layer 0 = room shell,
// 1 = things flat on a wall or the floor, 2 = furniture (depth-sorted). n is the outward
// normal for back-face culling; polygons without n are two-sided.

function buildScene() {
  const P = [];
  const L = []; // line segments {a, b, stroke}
  const lights = []; // glow points {p, r, a}
  const { half: R, height: HT } = CONFIG.room;

  const quad = (pts, o) => P.push({ pts, ...o });
  const box = (x0, x1, y0, y1, z0, z1, o = {}) => {
    const f = o.fill || 'f2';
    const top = o.top || 'f3';
    const v = (x, y, z) => [x, y, z];
    quad([v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)], { fill: top, n: [0, 1, 0], layer: 2, ...o.face, emit: o.emitTop });
    quad([v(x0, y0, z1), v(x1, y0, z1), v(x1, y0, z0), v(x0, y0, z0)], { fill: f, n: [0, -1, 0], layer: 2 });
    quad([v(x0, y0, z1), v(x0, y1, z1), v(x1, y1, z1), v(x1, y0, z1)], { fill: o.front || f, n: [0, 0, 1], layer: 2, emit: o.emitS });
    quad([v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0), v(x0, y0, z0)], { fill: o.back || f, n: [0, 0, -1], layer: 2, emit: o.emitN });
    quad([v(x1, y0, z1), v(x1, y1, z1), v(x1, y1, z0), v(x1, y0, z0)], { fill: o.east || f, n: [1, 0, 0], layer: 2, emit: o.emitE });
    quad([v(x0, y0, z0), v(x0, y1, z0), v(x0, y1, z1), v(x0, y0, z1)], { fill: o.west || f, n: [-1, 0, 0], layer: 2, emit: o.emitW });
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
  const line = (a, b, stroke = 's2') => L.push({ a, b, stroke });

  // ── shell ──
  quad([[-R, 0, -R], [R, 0, -R], [R, 0, R], [-R, 0, R]], { fill: 'floor', n: [0, 1, 0], layer: 0 });
  quad([[-R, HT, R], [R, HT, R], [R, HT, -R], [-R, HT, -R]], { fill: 'ceiling', n: [0, -1, 0], layer: 0 });
  quad([[-R, 0, -R], [-R, HT, -R], [R, HT, -R], [R, 0, -R]], { fill: 'wallNS', n: [0, 0, 1], layer: 0 });
  quad([[R, 0, R], [R, HT, R], [-R, HT, R], [-R, 0, R]], { fill: 'wallNS', n: [0, 0, -1], layer: 0 });
  quad([[R, 0, -R], [R, HT, -R], [R, HT, R], [R, 0, R]], { fill: 'wallEW', n: [-1, 0, 0], layer: 0 });
  quad([[-R, 0, R], [-R, HT, R], [-R, HT, -R], [-R, 0, -R]], { fill: 'wallEW', n: [1, 0, 0], layer: 0 });
  // floorboards and skirting
  for (let x = -R + 0.3; x < R; x += 0.3) line([x, 0.002, -R], [x, 0.002, R], 's0');
  for (const [a, b] of [[[-R, 0.1, -R + 0.01], [R, 0.1, -R + 0.01]], [[-R, 0.1, R - 0.01], [R, 0.1, R - 0.01]], [[-R + 0.01, 0.1, -R], [-R + 0.01, 0.1, R]], [[R - 0.01, 0.1, -R], [R - 0.01, 0.1, R]]]) line(a, b, 's1');
  // a cornice line near the ceiling
  for (const [a, b] of [[[-R, HT - 0.12, -R + 0.01], [R, HT - 0.12, -R + 0.01]], [[-R, HT - 0.12, R - 0.01], [R, HT - 0.12, R - 0.01]], [[-R + 0.01, HT - 0.12, -R], [-R + 0.01, HT - 0.12, R]], [[R - 0.01, HT - 0.12, -R], [R - 0.01, HT - 0.12, R]]]) line(a, b, 's1');

  // ── north wall: lounge ──
  // rug with a border
  quad([[-2.4, 0.004, -3.5], [2.4, 0.004, -3.5], [2.4, 0.004, -0.7], [-2.4, 0.004, -0.7]], { fill: 'rug', layer: 1 });
  quad([[-2.2, 0.006, -3.3], [2.2, 0.006, -3.3], [2.2, 0.006, -0.9], [-2.2, 0.006, -0.9]], { fill: 'rugIn', layer: 1 });
  // sofa
  box(-1.8, 1.8, 0.12, 0.45, -4.45, -3.45, { fill: 'f2' });
  box(-1.8, 1.8, 0.45, 1.0, -4.45, -4.15, { fill: 'f2' });
  box(-2.05, -1.8, 0.12, 0.72, -4.45, -3.4, { fill: 'f1' });
  box(1.8, 2.05, 0.12, 0.72, -4.45, -3.4, { fill: 'f1' });
  box(-1.75, -0.02, 0.45, 0.58, -4.12, -3.5, { fill: 'f3', top: 'f4' });
  box(0.02, 1.75, 0.45, 0.58, -4.12, -3.5, { fill: 'f3', top: 'f4' });
  box(-1.7, -0.05, 0.58, 0.95, -4.15, -3.95, { fill: 'f3' });
  box(0.05, 1.7, 0.58, 0.95, -4.15, -3.95, { fill: 'f3' });
  box(-1.35, -1.0, 0.58, 0.88, -3.95, -3.8, { fill: 'accent' }); // cushion
  for (const x of [-1.95, 1.9]) for (const z of [-4.4, -3.5]) box(x, x + 0.05, 0, 0.12, z, z + 0.05, { fill: 'f1' });
  // coffee table with books and a mug
  box(-0.8, 0.8, 0.36, 0.42, -2.75, -1.95, { fill: 'f2', top: 'f4' });
  for (const x of [-0.75, 0.7]) for (const z of [-2.7, -2.05]) box(x, x + 0.05, 0, 0.36, z, z + 0.05, { fill: 'f1' });
  box(-0.55, -0.15, 0.42, 0.46, -2.55, -2.25, { fill: 'f3', top: 'accent' });
  box(-0.5, -0.2, 0.46, 0.49, -2.5, -2.3, { fill: 'f2', top: 'f4' });
  cyl(0.35, -2.3, 0.42, 0.52, 0.05, 0.05, { fill: 'f4', sides: 8 });
  // floor lamp (lit)
  cyl(2.55, -3.95, 0, 0.03, 0.2, 0.2, { fill: 'f2' });
  box(2.53, 2.57, 0.03, 1.5, -3.97, -3.93, { fill: 'f3' });
  cyl(2.55, -3.95, 1.45, 1.78, 0.32, 0.2, { fill: 'lit', emit: true, sides: 12 });
  lights.push({ p: [2.55, 1.6, -3.95], r: 1.6, a: 0.5 });
  // plant in a pot
  cyl(-2.6, -3.95, 0, 0.5, 0.22, 0.28, { fill: 'f2', top: 'soil', sides: 10 });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + 0.3;
    const len = 0.55 + (i % 3) * 0.2;
    const base = [-2.6, 0.48, -3.95];
    const tip = [base[0] + Math.cos(a) * len * 0.55, base[1] + len * (0.9 + (i % 2) * 0.35), base[2] + Math.sin(a) * len * 0.55];
    const side = [-Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12];
    const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2 + 0.05, (base[2] + tip[2]) / 2];
    quad([base, [mid[0] + side[0], mid[1], mid[2] + side[2]], tip, [mid[0] - side[0], mid[1], mid[2] - side[2]]], { fill: i % 2 ? 'leaf' : 'leaf2', layer: 2 });
  }
  // three framed pictures over the sofa
  const frame = (cx, cy, w, h, art) => {
    const z = -R + 0.02;
    quad([[cx - w / 2, cy - h / 2, z], [cx - w / 2, cy + h / 2, z], [cx + w / 2, cy + h / 2, z], [cx + w / 2, cy - h / 2, z]], { fill: 'f3', layer: 1, n: [0, 0, 1] });
    const m = 0.07;
    quad([[cx - w / 2 + m, cy - h / 2 + m, z + 0.01], [cx - w / 2 + m, cy + h / 2 - m, z + 0.01], [cx + w / 2 - m, cy + h / 2 - m, z + 0.01], [cx + w / 2 - m, cy - h / 2 + m, z + 0.01]], { fill: 'paper', layer: 1, n: [0, 0, 1] });
    art(cx, cy, w - m * 2, h - m * 2, z + 0.02);
  };
  frame(-1.15, 1.85, 0.9, 1.15, (cx, cy, w, h, z) => {
    const pts = Array.from({ length: 14 }, (_, i) => [cx + Math.cos((i / 14) * TAU) * w * 0.28, cy + 0.1 + Math.sin((i / 14) * TAU) * w * 0.28, z]);
    quad(pts, { fill: 'ink', layer: 1, n: [0, 0, 1] });
    quad([[cx - w / 2, cy - h / 2, z], [cx - w / 2, cy - h * 0.15, z], [cx + w / 2, cy - h * 0.3, z], [cx + w / 2, cy - h / 2, z]], { fill: 'inkSoft', layer: 1, n: [0, 0, 1] });
  });
  frame(0.15, 2.0, 1.25, 0.8, (cx, cy, w, h, z) => {
    for (let i = 0; i < 5; i++) line([cx - w / 2 + 0.06, cy - h / 2 + 0.1 + i * 0.12, z], [cx + w / 2 - 0.06 - i * 0.1, cy - h / 2 + 0.1 + i * 0.12, z], 'inkLine');
  });
  frame(1.35, 1.75, 0.7, 0.95, (cx, cy, w, h, z) => {
    quad([[cx, cy + h * 0.35, z], [cx + w * 0.35, cy - h * 0.3, z], [cx - w * 0.35, cy - h * 0.3, z]], { fill: 'ink', layer: 1, n: [0, 0, 1] });
  });
  // pendant lights over the coffee table
  for (const x of [-0.45, 0.45]) {
    box(x - 0.006, x + 0.006, 2.62, HT, -2.36, -2.34, { fill: 's2c' });
    cyl(x, -2.35, 2.42, 2.62, 0.2, 0.06, { fill: 'lit', emit: true, sides: 12 });
    lights.push({ p: [x, 2.45, -2.35], r: 1.2, a: 0.45 });
  }

  // ── east wall: studio corner ──
  // bookshelf
  const bx0 = R - 0.4, bx1 = R - 0.02, bz0 = -3.6, bz1 = -1.6;
  box(bx0, bx1, 0, 2.5, bz0 - 0.04, bz0, { fill: 'f2' });
  box(bx0, bx1, 0, 2.5, bz1, bz1 + 0.04, { fill: 'f2' });
  quad([[R - 0.02, 0, bz0], [R - 0.02, 2.5, bz0], [R - 0.02, 2.5, bz1], [R - 0.02, 0, bz1]], { fill: 'f1', layer: 1, n: [-1, 0, 0] });
  const books = ['f4', 'accent', 'f3', 'paper', 'f4', 'inkSoft', 'accent', 'f3'];
  for (let s = 0; s < 5; s++) {
    const y = 0.1 + s * 0.5;
    box(bx0, bx1, y - 0.03, y, bz0, bz1, { fill: 'f2', top: 'f3' });
    let z = bz0 + 0.04;
    let k = s * 3;
    while (z < bz1 - 0.12) {
      const t = 0.04 + ((k * 7) % 5) * 0.015;
      const h = 0.28 + ((k * 11) % 4) * 0.035;
      if ((k * 13) % 9 !== 0) box(bx0 + 0.04, bx0 + 0.3, y, y + h, z, z + t, { fill: books[k % books.length], top: 'f4' });
      z += t + 0.006;
      k++;
    }
  }
  // desk with a monitor and a chair
  box(R - 0.8, R - 0.02, 0.72, 0.76, 0.1, 2.0, { fill: 'f2', top: 'f4' });
  for (const z of [0.15, 1.9]) box(R - 0.75, R - 0.05, 0, 0.72, z, z + 0.04, { fill: 'f1' });
  box(R - 0.3, R - 0.26, 0.76, 0.98, 1.0, 1.1, { fill: 'f3' });
  box(R - 0.36, R - 0.3, 0.98, 1.5, 0.55, 1.55, { fill: 'f1', west: 'screen', emitW: true });
  lights.push({ p: [R - 0.5, 1.25, 1.05], r: 1.1, a: 0.3 });
  box(R - 0.62, R - 0.45, 0.76, 0.78, 0.8, 1.3, { fill: 'f3', top: 'f4' }); // keyboard
  box(R - 1.35, R - 0.95, 0.42, 0.48, 0.85, 1.25, { fill: 'f3', top: 'f4' }); // chair seat
  box(R - 1.38, R - 1.33, 0.48, 1.05, 0.85, 1.25, { fill: 'f3' });
  box(R - 1.17, R - 1.13, 0.05, 0.42, 1.03, 1.07, { fill: 'f1' });
  // film camera on a tripod, pointing into the room
  const tc = [2.6, 3.0];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    const foot = [tc[0] + Math.cos(a) * 0.45, 0, tc[1] + Math.sin(a) * 0.45];
    const s = [-Math.sin(a) * 0.02, 0, Math.cos(a) * 0.02];
    quad([[foot[0] - s[0], 0, foot[2] - s[2]], [tc[0] - s[0], 1.25, tc[1] - s[2]], [tc[0] + s[0], 1.25, tc[1] + s[2]], [foot[0] + s[0], 0, foot[2] + s[2]]], { fill: 'f1', layer: 2 });
  }
  box(tc[0] - 0.18, tc[0] + 0.18, 1.25, 1.5, tc[1] - 0.12, tc[1] + 0.12, { fill: 'f1', top: 'f3' });
  box(tc[0] - 0.1, tc[0] + 0.06, 1.5, 1.6, tc[1] - 0.05, tc[1] + 0.05, { fill: 'f2' }); // handle
  // lens, along -x
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * TAU, a1 = ((i + 1) / 10) * TAU, r = 0.085;
    const y = 1.375, z = tc[1];
    quad([[tc[0] - 0.18, y + Math.cos(a0) * r, z + Math.sin(a0) * r], [tc[0] - 0.42, y + Math.cos(a0) * r * 1.15, z + Math.sin(a0) * r * 1.15], [tc[0] - 0.42, y + Math.cos(a1) * r * 1.15, z + Math.sin(a1) * r * 1.15], [tc[0] - 0.18, y + Math.cos(a1) * r, z + Math.sin(a1) * r]], { fill: 'f2', layer: 2, n: [0, Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)], noStroke: true });
  }
  quad(Array.from({ length: 10 }, (_, i) => [tc[0] - 0.42, 1.375 + Math.cos((i / 10) * TAU) * 0.098, tc[1] + Math.sin((i / 10) * TAU) * 0.098]), { fill: 'lens', layer: 2, n: [-1, 0, 0] });
  // studio softbox on a stand, facing into the room
  box(3.38, 3.42, 0, 1.6, 2.56, 2.6, { fill: 'f1' });
  box(3.1, 3.7, 1.55, 2.25, 2.4, 2.75, { fill: 'f1', back: 'lit', emitN: true });
  lights.push({ p: [3.4, 1.9, 2.3], r: 1.8, a: 0.4 });

  // ── south wall: the window we came in through ──
  {
    const z = R - 0.02;
    const w = 1.3, y0 = 0.35, y1 = 3.05, c = w / 2;
    const pillPts = [];
    for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; pillPts.push([Math.cos(a) * c, y1 - c - Math.sin(a) * c, z]); }
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pillPts.push([Math.cos(a) * c, y0 + c - Math.sin(a) * c, z]); }
    quad(pillPts.map(p => [p[0] * 1.12, (p[1] - 1.7) * 1.04 + 1.7, z - 0.005]), { fill: 'f3', layer: 1, n: [0, 0, -1] });
    quad(pillPts, { fill: 'sky', layer: 1, n: [0, 0, -1] });
    // the city outside: a band of rooftops
    const roofs = [[-0.65, 0.35], [-0.65, 1.25], [-0.45, 1.25], [-0.45, 1.6], [-0.2, 1.6], [-0.2, 1.1], [0.05, 1.1], [0.05, 1.85], [0.3, 1.85], [0.3, 1.35], [0.65, 1.35], [0.65, 0.35]];
    quad(roofs.map(([x, y]) => [x * 0.96, y, z - 0.01]), { fill: 'city', layer: 1, n: [0, 0, -1] });
    box(-0.85, 0.85, 0.28, 0.35, R - 0.18, R - 0.01, { fill: 'f3', top: 'f4' }); // sill
  }
  // an armchair and a side table in the south-west
  box(-3.4, -2.4, 0.15, 0.45, 2.9, 3.9, { fill: 'f2' });
  box(-3.4, -2.4, 0.45, 1.05, 3.65, 3.9, { fill: 'f2' });
  box(-3.55, -3.4, 0.15, 0.7, 2.9, 3.9, { fill: 'f1' });
  box(-2.4, -2.25, 0.15, 0.7, 2.9, 3.9, { fill: 'f1' });
  box(-3.35, -2.45, 0.45, 0.55, 2.95, 3.62, { fill: 'f3', top: 'f4' });
  cyl(-1.7, 3.5, 0, 0.55, 0.05, 0.05, { fill: 'f1', sides: 8 });
  cyl(-1.7, 3.5, 0.55, 0.59, 0.3, 0.3, { fill: 'f2', top: 'f4', sides: 14 });
  cyl(-1.75, 3.45, 0.59, 0.72, 0.07, 0.05, { fill: 'f4', sides: 8 });
  // tall plant in the south-west corner
  cyl(-3.8, 1.9, 0, 0.7, 0.2, 0.26, { fill: 'f2', top: 'soil', sides: 10 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const base = [-3.8, 0.68, 1.9];
    const tip = [base[0] + Math.cos(a) * 0.5, base[1] + 0.9 + (i % 3) * 0.3, base[2] + Math.sin(a) * 0.5];
    const side = [-Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15];
    const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2, (base[2] + tip[2]) / 2];
    quad([base, [mid[0] + side[0], mid[1], mid[2] + side[2]], tip, [mid[0] - side[0], mid[1], mid[2] - side[2]]], { fill: i % 2 ? 'leaf' : 'leaf2', layer: 2 });
  }

  // ── west wall: sideboard, record player, neon sign ──
  const sx0 = -R + 0.02, sx1 = -R + 0.5;
  box(sx0, sx1, 0.18, 0.85, -1.7, 1.2, { fill: 'f2', top: 'f4' });
  for (const z of [-1.65, 1.1]) box(sx1 - 0.08, sx1 - 0.04, 0, 0.18, z, z + 0.04, { fill: 'f1' });
  for (const z of [-0.75, 0.2]) line([sx1 + 0.002, 0.22, z], [sx1 + 0.002, 0.81, z], 's1');
  box(sx0 + 0.05, sx0 + 0.42, 0.85, 0.95, -0.95, -0.35, { fill: 'f1', top: 'f3' }); // turntable
  cyl(-R + 0.24, -0.65, 0.95, 0.97, 0.16, 0.16, { fill: 'ink', top: 'ink', sides: 16 });
  cyl(-R + 0.24, -0.65, 0.97, 0.98, 0.05, 0.05, { fill: 'accent', top: 'accent', sides: 10 });
  box(sx0 + 0.06, sx0 + 0.4, 0.85, 1.3, -1.6, -1.3, { fill: 'f1', top: 'f3', east: 'f2' }); // speakers
  box(sx0 + 0.06, sx0 + 0.4, 0.85, 1.3, 0.75, 1.05, { fill: 'f1', top: 'f3', east: 'f2' });
  // clapperboard
  box(sx0 + 0.15, sx0 + 0.35, 0.85, 0.87, 0.1, 0.5, { fill: 'paper', top: 'paper' });
  box(sx0 + 0.15, sx0 + 0.35, 0.87, 0.92, 0.1, 0.5, { fill: 'ink', top: 'ink' });

  return { P, L, lights, sign: { center: [-R + 0.03, 2.05, -0.2], width: 2.6, height: 0.42, normal: [1, 0, 0], text: 'CITY BOYS' } };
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
    this.cam = { z: CONFIG.start, yaw: 0, set: false };
    this.visible = false;
    this.frame = this.frame.bind(this);
    this.readColors();
    this.resize();

    new ResizeObserver(() => this.resize()).observe(this.canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.visible && this.play(); }).observe(section);
    new MutationObserver(() => { this.readColors(); this.draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => this.measure(), { passive: true });
    window.addEventListener('load', () => this.measure(), { once: true });
  }

  readColors() {
    const cs = getComputedStyle(document.documentElement);
    const ink = parseColor(cs.getPropertyValue('--color-building'), [20, 20, 20]);
    const cream = parseColor(cs.getPropertyValue('--color-primary'), [255, 242, 237]);
    const light = parseColor(cs.getPropertyValue('--color-white'), [255, 240, 235]);
    const m = t => rgba(mix(ink, cream, t));
    this.colors = {
      floor: m(0.11), ceiling: m(0.035), wallNS: m(0.085), wallEW: m(0.065),
      rug: m(0.17), rugIn: m(0.13),
      f1: m(0.12), f2: m(0.17), f3: m(0.23), f4: m(0.32),
      accent: m(0.55), paper: m(0.78), ink: m(0.02), inkSoft: m(0.35), soil: m(0.06),
      leaf: m(0.2), leaf2: m(0.28), lens: m(0.45), sky: m(0.5), city: m(0.08), s2c: m(0.5),
      lit: rgba(light, 0.95), screen: rgba(mix(light, ink, 0.12)),
      s0: rgba(cream, 0.06), s1: rgba(cream, 0.16), s2: rgba(cream, 0.45), inkLine: m(0.05),
      edge: rgba(cream, 0.42), edgeShell: rgba(cream, 0.2),
      glow: light,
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

  /** Camera from the section's scroll: walk in with the zoom, then turn a full circle. */
  update() {
    const vh = window.innerHeight;
    const start = this.docTop - vh * 0.25;
    const end = this.docTop + this.height - vh * 0.75;
    const p = clamp((window.scrollY - start) / Math.max(1, end - start), 0, 1);
    const state = clamp(parseFloat(this.scene?.style.getPropertyValue('--state')) || 0, 0, 1);
    const turn = smooth(clamp((p - CONFIG.turnFrom) / (CONFIG.turnTo - CONFIG.turnFrom), 0, 1));
    const target = { z: lerp(CONFIG.start, CONFIG.inside, smooth(state)), yaw: turn * TAU };
    const k = this.reduced.matches ? 1 : CONFIG.smooth;
    if (!this.cam.set) { Object.assign(this.cam, target, { set: true }); return; }
    this.cam.z += (target.z - this.cam.z) * k;
    this.cam.yaw += (target.yaw - this.cam.yaw) * k;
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
    const cx0 = W / 2, cy0 = H / 2;

    const toView = p => {
      const dx = p[0] - cam[0], dy = p[1] - cam[1], dz = p[2] - cam[2];
      const vx = dx * right[0] + dz * right[2];
      const d = dx * fwd[0] + dz * fwd[2];
      return [vx, dy * cp - d * sp, dy * sp + d * cp];
    };
    const project = v => [cx0 + (f * v[0]) / v[2], cy0 - (f * v[1]) / v[2]];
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

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = C.ceiling;
    ctx.fillRect(0, 0, W, H);
    ctx.lineJoin = 'round';

    const items = [];
    for (const poly of this.world.P) {
      if (poly.n) {
        const c = poly.pts[0];
        const dot = poly.n[0] * (cam[0] - c[0]) + poly.n[1] * (cam[1] - c[1]) + poly.n[2] * (cam[2] - c[2]);
        if (dot <= 0) continue;
      }
      const v = clip(poly.pts.map(toView));
      if (v.length < 3) continue;
      let depth = 0;
      for (const q of v) depth += q[2];
      items.push({ poly, s: v.map(project), depth: depth / v.length });
    }
    items.sort((a, b) => a.poly.layer - b.poly.layer || (a.poly.layer === 2 ? b.depth - a.depth : 0));

    const drawLines = () => {
      for (const l of this.world.L) {
        let a = toView(l.a), b = toView(l.b);
        if (a[2] <= near && b[2] <= near) continue;
        if (a[2] <= near) { const t = (near - a[2]) / (b[2] - a[2]); a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]; }
        if (b[2] <= near) { const t = (near - b[2]) / (a[2] - b[2]); b = [b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t, near]; }
        const pa = project(a), pb = project(b);
        ctx.strokeStyle = C[l.stroke];
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pa[0], pa[1]);
        ctx.lineTo(pb[0], pb[1]);
        ctx.stroke();
      }
    };

    let linesDrawn = false;
    for (const it of items) {
      if (!linesDrawn && it.poly.layer > 0) { drawLines(); linesDrawn = true; }
      if (!linesDrawn && it.poly.layer === 2) { drawLines(); linesDrawn = true; }
      ctx.beginPath();
      ctx.moveTo(it.s[0][0], it.s[0][1]);
      for (let i = 1; i < it.s.length; i++) ctx.lineTo(it.s[i][0], it.s[i][1]);
      ctx.closePath();
      ctx.fillStyle = C[it.poly.fill] || it.poly.fill;
      ctx.fill();
      if (!it.poly.noStroke) {
        ctx.strokeStyle = it.poly.layer === 0 ? C.edgeShell : C.edge;
        ctx.lineWidth = it.poly.layer === 0 ? 1 : 0.8;
        ctx.stroke();
      }
    }
    if (!linesDrawn) drawLines();

    this.drawSign(toView, project, cam, near);

    // soft glow around the lamps, screen and softbox
    ctx.globalCompositeOperation = 'screen';
    for (const lt of this.world.lights) {
      const v = toView(lt.p);
      if (v[2] <= 0.2) continue;
      const [x, y] = project(v);
      const r = (f * lt.r) / v[2] * 0.5;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(C.glow, lt.a));
      g.addColorStop(1, rgba(C.glow, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    // gentle vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  /** The neon "CITY BOYS" sign on the west wall, drawn with an affine fit to the wall. */
  drawSign(toView, project, cam, near) {
    const s = this.world.sign;
    const { ctx, colors: C } = this;
    const toCam = [cam[0] - s.center[0], cam[1] - s.center[1], cam[2] - s.center[2]];
    if (toCam[0] * s.normal[0] + toCam[1] * s.normal[1] + toCam[2] * s.normal[2] <= 0) return;
    const right = [0, 0, -1]; // along the west wall, as seen from inside the room
    const p0 = [s.center[0], s.center[1] - s.height / 2, s.center[2] + s.width / 2];
    const pu = [p0[0] + right[0] * s.width, p0[1], p0[2] + right[2] * s.width];
    const pv = [p0[0], p0[1] + s.height, p0[2]];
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
    ctx.fillStyle = 'rgba(0,0,0,0)';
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
