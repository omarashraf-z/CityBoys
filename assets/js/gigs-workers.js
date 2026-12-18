/**
 * The crew at work, seen through the Gigs building's windows (used by gigs-facade.js).
 *
 * Each worker is a small vector scene drawn waist-up in a 100 × 80 box (a window), in the
 * style of the City Boys characters: big round heads, huge black eyes with a white glint,
 * thick dark outlines and flat colour, using only the brand palette (style.css, --cb-*).
 * One job per window: photography, styling, film, make-up, design, graffiti, direction.
 */

const n = v => Math.round(v * 10) / 10;

/** Head with the big eyes; skin is a palette name (burnt, dust, golden). */
function head(cx, cy, r, skin, look = 0) {
  const ex = r * 0.42, ey = cy + r * 0.08, rx = r * 0.31, ry = r * 0.4;
  const lx = look * rx * 0.25; // glance left (-1) or right (1)
  let s = `<circle class="w-${skin} w-o" cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"/>`;
  for (const side of [-1, 1]) {
    const x = cx + side * ex;
    s += `<ellipse class="w-ink" cx="${n(x + lx)}" cy="${n(ey)}" rx="${n(rx)}" ry="${n(ry)}"/>`;
    s += `<circle class="w-dust" cx="${n(x + lx - rx * 0.32)}" cy="${n(ey - ry * 0.38)}" r="${n(r * 0.09)}"/>`;
  }
  s += `<path class="w-l w-thin" d="M${n(cx + lx * 0.5)} ${n(cy + r * 0.5)}l${n(-r * 0.06)} ${n(r * 0.1)}"/>`;
  s += `<path class="w-l w-thin" d="M${n(cx - r * 0.12 + lx * 0.5)} ${n(cy + r * 0.74)}q${n(r * 0.12)} ${n(r * 0.07)} ${n(r * 0.24)} 0"/>`;
  return s;
}

/** Neck and shoulders down to the window sill. */
function torso(cx, top, w, shirt, skin) {
  let s = `<rect class="w-${skin} w-o" x="${n(cx - 2.6)}" y="${n(top - 6)}" width="5.2" height="8"/>`;
  s += `<path class="w-${shirt} w-o" d="M${n(cx - w * 0.3)} ${n(top)}C${n(cx - w * 0.5)} ${n(top + 1.5)} ${n(cx - w * 0.58)} ${n(top + 8)} ${n(cx - w * 0.62)} 82L${n(cx + w * 0.62)} 82C${n(cx + w * 0.58)} ${n(top + 8)} ${n(cx + w * 0.5)} ${n(top + 1.5)} ${n(cx + w * 0.3)} ${n(top)}Z"/>`;
  return s;
}

/** An outlined arm through the given points, ending in a hand. */
function arm(pts, skin, sleeve) {
  const d = 'M' + pts.map(p => `${n(p[0])} ${n(p[1])}`).join('L');
  let s = `<path class="w-arm-o" d="${d}"/><path class="w-arm w-arm-${skin}" d="${d}"/>`;
  if (sleeve) {
    const [a, b] = pts;
    const m = [a[0] + (b[0] - a[0]) * 0.45, a[1] + (b[1] - a[1]) * 0.45];
    s += `<path class="w-arm-o w-sleeve-o" d="M${n(a[0])} ${n(a[1])}L${n(m[0])} ${n(m[1])}"/><path class="w-arm w-sleeve w-arm-${sleeve}" d="M${n(a[0])} ${n(a[1])}L${n(m[0])} ${n(m[1])}"/>`;
  }
  const h = pts[pts.length - 1];
  s += `<circle class="w-${skin} w-o" cx="${n(h[0])}" cy="${n(h[1])}" r="3.1"/>`;
  return s;
}

const WORKERS = {
  /** Photography: camera up, flash going off. */
  photo() {
    let s = torso(46, 51, 34, 'orange', 'burnt');
    s += head(46, 32, 15.5, 'burnt');
    // curly hair
    s += `<path class="w-ink" d="M30.5 33C29 22 37 16 46 16C55 16 63 22 61.5 33C59 26 53 23.5 46 23.5C39 23.5 33 26 30.5 33Z"/>`;
    for (const [x, y, r] of [[31, 25, 4.6], [35, 19.5, 5], [41.5, 16, 5.2], [49, 15.5, 5.2], [55.5, 18.5, 5], [60.5, 24, 4.6]]) s += `<circle class="w-ink" cx="${x}" cy="${y}" r="${r}"/>`;
    // hands on the camera, then the camera
    s += arm([[31, 58], [29, 66], [31, 63]], 'burnt', 'orange');
    s += arm([[61, 58], [64, 66], [61, 63]], 'burnt', 'orange');
    s += `<rect class="w-ink" x="40" y="49.5" width="12" height="6" rx="1.5"/>`;
    s += `<rect class="w-ink w-o" x="30.5" y="53.5" width="31" height="19" rx="3"/>`;
    s += `<rect class="w-golden w-o" x="33" y="50" width="6.5" height="4.5" rx="1"/>`;
    s += `<circle class="w-smoke w-o" cx="46" cy="63" r="7.6"/><circle class="w-ink" cx="46" cy="63" r="4.6"/><circle class="w-dust" cx="44.4" cy="61.4" r="1.3"/>`;
    s += `<rect class="w-dust" x="54" y="56" width="4.5" height="2.2" rx="1"/>`;
    // flash burst
    s += `<path class="w-l w-burst" d="M36 47.5l-1.5-5M32 48.5l-4.5-3M40 47.5l1-5M30.5 51.5l-5-.5"/>`;
    return s;
  },

  /** Styling: pinning fabric on a mannequin, tape measure round the neck. */
  styling() {
    // mannequin
    let s = `<rect class="w-ink" x="73" y="58" width="2.6" height="24"/>`;
    s += `<rect class="w-dust w-o" x="71" y="22" width="6.6" height="8" rx="2"/><circle class="w-ink" cx="74.3" cy="22" r="2.6"/>`;
    s += `<path class="w-dust w-o" d="M63 31Q74 26 85.5 31L88 45Q81 51 83 61L65.5 61Q67.5 51 60.5 45Z"/>`;
    s += `<path class="w-orange w-o" d="M61.5 41Q74 47.5 87.5 39.5L89 60Q76 64.5 64 60Z"/>`;
    s += `<path class="w-l w-thin" d="M70 46q2 7 0 13M79 46q-1.5 7 .5 13"/>`;
    s += `<path class="w-l w-thin" d="M66 44l3-3M83 43l-2.5-3"/><circle class="w-golden w-o w-thin" cx="69.5" cy="40.6" r="1.4"/><circle class="w-golden w-o w-thin" cx="80.3" cy="39.6" r="1.4"/>`;
    // stylist
    s += torso(32, 52, 30, 'smoke', 'dust');
    s += head(32, 33, 15, 'dust', 1);
    s += `<circle class="w-ink" cx="32" cy="15.5" r="5.6"/>`;
    s += `<path class="w-ink" d="M17 33C16 21 24 17.5 32 17.5C40 17.5 48 21 47 33C44.5 26 39 24 32 24C25 24 19.5 26 17 33Z"/>`;
    // tape measure
    s += `<path class="w-tape" d="M24.5 51Q22 62 23 80M40 51Q42 62 41.5 80"/>`;
    s += arm([[43, 57], [53, 55], [62.5, 47.5]], 'dust', 'smoke');
    s += `<path class="w-l" d="M63 47l3.5-4.5"/><circle class="w-golden w-o w-thin" cx="67" cy="42" r="1.5"/>`;
    return s;
  },

  /** Film: the camera on the shoulder, headphones on. */
  film() {
    let s = torso(40, 52, 32, 'smoke', 'golden');
    s += head(40, 33, 15, 'golden', 1);
    s += `<path class="w-ink" d="M25.5 31C25 20 32 17 40 17C49 17 55 21 54.5 30C51 25 47 24 42 24.5C36 23 30 25 25.5 31Z"/>`;
    s += `<path class="w-ink" d="M33 18l-3-4 6 2.5M44 17l2-4.5 1.5 5"/>`;
    // headphones
    s += `<path class="w-phones" d="M24.5 31A15.5 15.5 0 0 1 55.5 31"/>`;
    s += `<rect class="w-orange w-o" x="21" y="29" width="6.5" height="11" rx="2.5"/>`;
    // the camera on the right shoulder, and the hand under it
    s += arm([[53, 58], [59, 60], [64, 50]], 'golden', 'smoke');
    s += `<path class="w-ink" d="M58 27h18l3-4h6v6"/>`;
    s += `<rect class="w-ink w-o" x="53" y="29" width="34" height="17" rx="3"/>`;
    s += `<rect class="w-ink w-o" x="50.5" y="32" width="5" height="7" rx="1.5"/>`;
    s += `<path class="w-smoke w-o" d="M86 31.5h5l4.5-2.5v18l-4.5-2.5h-5Z"/>`;
    s += `<circle class="w-orange" cx="61" cy="33" r="1.9"/>`;
    s += `<rect class="w-smoke" x="66" y="35.5" width="14" height="6" rx="1"/>`;
    s += `<path class="w-dust w-thin-fill" d="M68 37.5h6M68 39.5h9"/>`;
    return s;
  },

  /** Make-up: brush up, lit mirror at the side. */
  makeup() {
    // mirror with bulbs, and the table
    let s = `<rect class="w-ink w-o" x="3" y="12" width="31" height="44" rx="4"/>`;
    s += `<rect class="w-smoke" x="7.5" y="16.5" width="22" height="35" rx="2"/>`;
    s += `<path class="w-dust w-shine" d="M11 47L24 19.5h3.5L14.5 47Z"/>`;
    for (const [x, y] of [[5.5, 18], [5.5, 28], [5.5, 38], [5.5, 48], [31.5, 18], [31.5, 28], [31.5, 38], [31.5, 48], [13, 14], [24, 14]]) s += `<circle class="w-golden w-o w-thin" cx="${x}" cy="${y}" r="2"/>`;
    s += `<rect class="w-burnt w-o" x="-2" y="64" width="46" height="18"/>`;
    s += `<rect class="w-orange w-o" x="6" y="57" width="4" height="7" rx="1"/><rect class="w-ink" x="6" y="55" width="4" height="3"/>`;
    s += `<rect class="w-dust w-o" x="15" y="60" width="14" height="4" rx="1"/><circle class="w-orange" cx="19" cy="62" r="1.1"/><circle class="w-burnt" cx="23" cy="62" r="1.1"/><circle class="w-golden" cx="27" cy="62" r="1.1"/>`;
    // the make-up artist, in a leopard headscarf
    s += torso(65, 52, 30, 'dust', 'burnt');
    s += head(65, 33, 15, 'burnt', -1);
    s += `<path class="w-orange w-o" d="M49.5 34C48 20 57 16 65 16C74 16 82 20.5 81 32L80.5 36C77 26.5 71 23.5 65 23.5C58 23.5 52 27 49.5 36Z"/>`;
    for (const [x, y] of [[55, 22], [61, 19], [68, 18.5], [74.5, 21.5], [78.5, 27], [53, 28], [70, 22.5]]) s += `<ellipse class="w-ink" cx="${x}" cy="${y}" rx="1.4" ry="1.1"/>`;
    s += `<path class="w-orange w-o" d="M80 30q6 1 6.5 6l-5 .5q-1-3-2.5-3.5Z"/>`;
    s += arm([[55, 59], [46, 54], [41, 45]], 'burnt', 'dust');
    s += `<path class="w-l w-brush" d="M41 45L35.5 35.5"/><ellipse class="w-burnt w-o" cx="34.6" cy="33.6" rx="1.9" ry="3" transform="rotate(-30 34.6 33.6)"/>`;
    return s;
  },

  /** Design: sketching at a drafting desk, halo on. */
  design() {
    let s = '';
    // spiky hair behind the head
    s += `<path class="w-golden w-o" d="M33 8L37.5 17L47 11.5L46 21.5L55 22.5L48.5 30L54 37L44 36L33 41L22 36L12 37L17.5 30L11 22.5L20 21.5L19 11.5L28.5 17Z"/>`;
    s += torso(33, 52, 30, 'ink', 'dust');
    s += `<path class="w-dust" d="M30 64l3-6 3 6Z"/>`;
    s += head(33, 33, 14.5, 'dust', 1);
    s += `<ellipse class="w-halo" cx="33" cy="7.5" rx="11" ry="3"/>`;
    // drafting board with the sketch
    s += `<path class="w-dust w-o" d="M52 62L95 62L89 40L59 40Z"/>`;
    s += `<rect class="w-orange" x="63" y="45" width="10" height="7"/><circle class="w-golden w-o w-thin" cx="81" cy="49" r="4"/>`;
    s += `<path class="w-l w-thin" d="M61.5 56h21M62 59h14M75 44.5l8 0"/>`;
    // desk and lamp
    s += `<rect class="w-smoke w-o" x="-2" y="62" width="104" height="20"/>`;
    s += `<path class="w-l" d="M95 62V40l-6-8"/><path class="w-orange w-o" d="M84 28l9-4 3 6-7.5 6Z"/>`;
    s += arm([[44, 58], [55, 59], [64.5, 52.5]], 'dust');
    s += `<path class="w-l" d="M64.5 52.5l4.5-6"/>`;
    return s;
  },

  /** Graffiti: spraying a throw-up on the wall. */
  graffiti() {
    // the throw-up: bubble C and B with drips
    let s = `<path class="w-orange w-o w-tag" d="M16 15C3 15 2 45 16 45H24V36H17C12 36 12 24 17 24H24V15Z"/>`;
    s += `<path class="w-orange w-o w-tag" fill-rule="evenodd" d="M27 15H39C48 15 48 28.5 41.5 30C48.5 31.5 48.5 45 39 45H27ZM33 21.5V26.5H37.5C40 26.5 40 21.5 37.5 21.5ZM33 33V38.5H38C40.5 38.5 40.5 33 38 33Z"/>`;
    s += `<path class="w-drip" d="M10 44v7M21 45v4M31 45v9M40.5 45v5"/>`;
    s += `<path class="w-l w-thin" d="M12 18l3-2M29 18l3-2"/>`;
    // the artist, cap on backwards
    s += torso(68, 52, 30, 'dust', 'burnt');
    s += head(68, 33, 15, 'burnt', -1);
    s += `<path class="w-orange w-o" d="M53 31C52 20 60 16.5 68 16.5C77 16.5 84 21 83 31C79 27 74 25.5 68 25.5C61 25.5 56 27 53 31Z"/>`;
    s += `<path class="w-orange w-o" d="M80 24l9 2.5-1.5 4.5-8.5-1.5Z"/>`;
    s += arm([[58, 59], [51, 50], [48.5, 39]], 'burnt', 'dust');
    s += `<rect class="w-smoke w-o" x="43" y="27" width="7.5" height="13" rx="2" transform="rotate(-12 46.7 33.5)"/>`;
    s += `<rect class="w-ink" x="44" y="24" width="4" height="3.5" rx="1" transform="rotate(-12 46 25.7)"/>`;
    for (const [x, y, r] of [[39.5, 26], [37, 23], [35.5, 27.5], [33.5, 24.5], [38.5, 21]]) s += `<circle class="w-orange" cx="${x}" cy="${y}" r="${r > 0 ? 0.9 : 0}"/>`;
    return s;
  },

  /** Direction: clapperboard in one hand, calling it with the other. */
  direct() {
    let s = torso(52, 52, 32, 'ink', 'golden');
    s += `<path class="w-orange w-o" d="M44 52l8 9 8-9-3 15h-10Z"/>`;
    s += head(52, 33, 15, 'golden', -1);
    s += `<path class="w-ink" d="M36.5 27C36 18 44 14.5 52 15C61 15.5 68 19.5 67 27C61 22.5 43 22.5 36.5 27Z"/><circle class="w-ink" cx="52" cy="14" r="2"/>`;
    // calling "action" with the right arm
    s += arm([[63, 57], [72, 47], [77, 38]], 'golden', 'ink');
    // the clapperboard
    s += `<rect class="w-ink w-o" x="10" y="45" width="27" height="20" rx="1.5"/>`;
    s += `<path class="w-dust w-thin-fill" d="M13 52h21M13 56h15M13 60h18"/>`;
    s += `<path class="w-dust w-o" d="M10 44L36 38.5L35 34L9 39.5Z"/>`;
    s += `<path class="w-ink" d="M14 43.2L18.5 37.8L23 37L18.5 42.3ZM23 41.4L27.5 36L32 35L27.5 40.5Z"/>`;
    s += arm([[42, 58], [38, 62], [36.5, 56.5]], 'golden', 'ink');
    return s;
  },
};

/** The jobs, in the order they are placed in the windows. */
export const JOBS = ['photo', 'styling', 'film', 'direct', 'makeup', 'graffiti', 'design'];

/** SVG markup for one worker, in a 100 × 80 box. */
export function worker(job) {
  return WORKERS[job] ? WORKERS[job]() : '';
}
