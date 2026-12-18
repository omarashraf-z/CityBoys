/**
 * Downtown Cairo details for the flat building fronts (the Gigs facade, gigs-facade.js, and
 * the floors above the shopfront, storefront.js), matching the City Boys building in the
 * hero (skyline.js): arched windows with a keystone, cornices between floors, balconies
 * with railings, AC units beside the windows and laundry lines with clothes.
 *
 * Every function returns SVG path data, so a whole facade can be drawn in a few <path>s.
 * Colours are set in style.css (.s__facade__*), so the fronts follow the contrast toggle.
 */

const r1 = v => Math.round(v * 10) / 10;

/** How high the top of a window arches, for a window w wide. */
export const rise = w => w * 0.2;

/** A window with an arched (segmental) top: x, y = top left of the opening; w × h overall. */
export function arch(x, y, w, h) {
  const r = rise(w), R = (w * w / 4 + r * r) / (2 * r);
  return `M${r1(x)} ${r1(y + h)}V${r1(y + r)}A${r1(R)} ${r1(R)} 0 0 1 ${r1(x + w)} ${r1(y + r)}V${r1(y + h)}Z`;
}

/** The two bits of wall in the top corners of a rectangle, outside the arch (to cover a square window's corners). */
export function archCorners(x, y, w) {
  const r = rise(w), R = (w * w / 4 + r * r) / (2 * r);
  return `M${r1(x - 0.5)} ${r1(y - 0.5)}H${r1(x + w + 0.5)}V${r1(y + r)}H${r1(x + w)}A${r1(R)} ${r1(R)} 0 0 0 ${r1(x)} ${r1(y + r)}H${r1(x - 0.5)}Z`;
}

/** The keystone at the top of an arch. */
export function keystone(x, y, w) {
  const k = w * 0.07;
  return `M${r1(x + w / 2 - k)} ${r1(y - k * 0.9)}h${r1(k * 2)}l${r1(-k * 0.35)} ${r1(k * 2.1)}h${r1(-k * 1.3)}Z`;
}

/** A cornice: a slim ledge with a lighter top edge, from x0 to x1 at y. */
export function cornice(x0, x1, y, t) {
  return `M${r1(x0)} ${r1(y)}h${r1(x1 - x0)}v${r1(t)}h${r1(x0 - x1)}Z`;
}

/**
 * A balcony in front of the bottom of a window: the slab and the railing's box (filled with
 * the wall colour, so it hides the bottom of the window), and the railing's bars.
 */
export function balcony(x, y, w, h, fh) {
  const bx = x - w * 0.14, bw = w * 1.28;
  const railH = fh * 0.17, slab = Math.max(2, fh * 0.045);
  const top = y + h - railH;
  const box = `M${r1(bx)} ${r1(top)}h${r1(bw)}v${r1(railH + slab)}h${r1(-bw)}Z`;
  let bars = `M${r1(bx)} ${r1(top)}h${r1(bw)}M${r1(bx)} ${r1(y + h)}h${r1(bw)}`;
  const n = Math.max(5, Math.round(bw / 7));
  for (let k = 1; k < n; k++) bars += `M${r1(bx + (bw * k) / n)} ${r1(top)}v${r1(railH)}`;
  return { box, bars };
}

/** An AC unit hanging on the wall: the box and its grille lines. */
export function acUnit(x, y, w, h) {
  let grille = '';
  for (let k = 1; k < 4; k++) grille += `M${r1(x + w * 0.14)} ${r1(y + (h * k) / 4)}h${r1(w * 0.72)}`;
  return { box: `M${r1(x)} ${r1(y)}h${r1(w)}v${r1(h)}h${r1(-w)}Z`, grille: grille + `M${r1(x + w * 0.5)} ${r1(y + h)}v${r1(h * 0.5)}` };
}

/**
 * A laundry line from ax to bx at y, sagging, with clothes on it. Returns the line and the
 * clothes grouped by colour name (orange, golden, dust, burnt), for one path each.
 */
export function laundry(ax, bx, y, size, pick) {
  const sag = size * 0.5;
  const line = `M${r1(ax)} ${r1(y)}Q${r1((ax + bx) / 2)} ${r1(y + sag * 2)} ${r1(bx)} ${r1(y)}`;
  const clothes = { orange: '', golden: '', dust: '', burnt: '' };
  const names = Object.keys(clothes);
  const n = Math.max(2, Math.min(4, Math.round((bx - ax) / (size * 1.6))));
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    const cx = ax + (bx - ax) * t, cy = y + sag * 2 * 2 * t * (1 - t);
    const cw = size * 0.8, ch = size * 0.95;
    const color = names[Math.floor(pick(k) * names.length)];
    clothes[color] += pick(k + 7) < 0.5
      ? `M${r1(cx - cw / 2)} ${r1(cy)}h${r1(cw)}l${r1(cw * 0.25)} ${r1(ch * 0.25)}l${r1(-cw * 0.43)} ${r1(ch * 0.1)}v${r1(ch * 0.65)}h${r1(-cw * 0.64)}v${r1(-ch * 0.65)}l${r1(-cw * 0.43)} ${r1(-ch * 0.1)}Z`
      : `M${r1(cx - cw * 0.35)} ${r1(cy)}h${r1(cw * 0.7)}v${r1(ch * 0.8)}h${r1(-cw * 0.7)}Z`;
  }
  return { line, clothes };
}
