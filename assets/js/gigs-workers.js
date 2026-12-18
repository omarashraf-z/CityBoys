/**
 * The crew at work, seen through the Gigs building's windows (used by gigs-facade.js).
 *
 * The characters are the City Boys crew drawings, used exactly as drawn
 * (assets/images/crew/*.webp, cut out of the original artwork). Each window is a small
 * room: a floor, framed pictures on the wall, a bit of furniture, and the props of the
 * job around the character: a softbox and a paper backdrop for photography, a camera on a
 * tripod for film, a mannequin and a clothes rail for styling, a tag on the wall for
 * graffiti, an easel for design. Everything but the characters is drawn in the brand
 * palette (style.css, --cb-*).
 * Each scene fits a 100 × 80 box (a window); the character is cut off at the sill.
 */

const CREW = 'assets/images/crew/';

/** A crew member, as drawn: x, y = top left; h = height in the box (taller than the window, so we see them waist-up). */
function person(file, x, y, h, aspect) {
  return `<image href="${CREW}${file}.webp" x="${x}" y="${y}" width="${Math.round(h * aspect * 10) / 10}" height="${h}" preserveAspectRatio="xMidYMin meet"/>`;
}

// ── the room ──────────────────────────────────────────────────────────────────

/** The floor, with a skirting line where it meets the wall. */
const floor = () => `<rect class="w-floor" x="0" y="68" width="100" height="12"/><path class="w-l w-thin" d="M0 68H100"/>`;

/** A framed picture on the wall: dark frame, light mount, and a little piece of art. */
function frame(x, y, w, h, art) {
  const ix = x + 1.4, iy = y + 1.4, iw = w - 2.8, ih = h - 2.8;
  let s = `<rect class="w-ink" x="${x}" y="${y}" width="${w}" height="${h}" rx=".6"/>`;
  s += `<rect class="w-dust" x="${ix}" y="${iy}" width="${iw}" height="${ih}"/>`;
  const cx = ix + iw / 2, cy = iy + ih / 2;
  if (art === 'sun') {
    s += `<circle class="w-orange" cx="${cx}" cy="${iy + ih * 0.62}" r="${Math.min(iw, ih) * 0.3}"/>`;
    s += `<rect class="w-ink" x="${ix}" y="${iy + ih * 0.62}" width="${iw}" height="${ih * 0.38}"/>`;
  } else if (art === 'photo') {
    s += `<rect class="w-smoke" x="${ix + 0.8}" y="${iy + 0.8}" width="${iw - 1.6}" height="${ih - 1.6}"/>`;
    s += `<path class="w-ink" d="M${ix + 0.8} ${iy + ih - 0.8}L${ix + iw * 0.38} ${iy + ih * 0.42}L${ix + iw * 0.6} ${iy + ih * 0.66}L${ix + iw * 0.75} ${iy + ih * 0.52}L${ix + iw - 0.8} ${iy + ih - 0.8}Z"/>`;
    s += `<circle class="w-golden" cx="${ix + iw * 0.74}" cy="${iy + ih * 0.3}" r="${Math.min(iw, ih) * 0.1}"/>`;
  } else if (art === 'play') {
    s += `<circle class="w-orange" cx="${cx}" cy="${cy}" r="${Math.min(iw, ih) * 0.34}"/>`;
    const r = Math.min(iw, ih) * 0.16;
    s += `<path class="w-ink" d="M${cx - r * 0.6} ${cy - r}L${cx + r} ${cy}L${cx - r * 0.6} ${cy + r}Z"/>`;
  } else {
    s += `<rect class="w-orange" x="${ix + iw * 0.14}" y="${iy + ih * 0.18}" width="${iw * 0.42}" height="${ih * 0.5}"/>`;
    s += `<circle class="w-golden w-o w-thin" cx="${ix + iw * 0.68}" cy="${iy + ih * 0.62}" r="${Math.min(iw, ih) * 0.2}"/>`;
  }
  return s;
}

/** A potted plant standing on the floor at x (leaves in silhouette). */
function plant(x, size = 1) {
  const k = size;
  let s = `<path class="w-ink" d="M${x} ${80 - 11 * k}q${-7 * k} ${-6 * k} ${-6 * k} ${-16 * k}q${5 * k} ${4 * k} ${6 * k} ${16 * k}Zm0 0q${7 * k} ${-7 * k} ${5 * k} ${-17 * k}q${-5 * k} ${5 * k} ${-5 * k} ${17 * k}Zm0 0q${-1 * k} ${-10 * k} ${1 * k} ${-20 * k}q${2 * k} ${9 * k} ${-1 * k} ${20 * k}Z"/>`;
  s += `<path class="w-burnt w-o" d="M${x - 4.2 * k} ${80 - 11 * k}h${8.4 * k}l${-1.2 * k} ${10 * k}h${-6 * k}Z"/>`;
  return s;
}

// ── the rooms ─────────────────────────────────────────────────────────────────

const SCENES = {
  /** Photography: the crew member with the camera in front of a paper backdrop, a softbox beside him. */
  photo() {
    let s = floor();
    // paper backdrop on a roll, sweeping onto the floor
    s += `<path class="w-smoke w-faint" d="M35 5H97V74H43Q35 74 35 66Z"/>`;
    s += `<rect class="w-ink" x="33" y="2" width="66" height="3.4" rx="1.7"/>`;
    s += frame(2.5, 43, 10, 12, 'photo');
    // softbox on a stand
    s += `<path class="w-l" d="M15 77V36M15 77l-6 2.5M15 77l6 2.5"/>`;
    s += `<path class="w-ink w-o" d="M3 14h24l-3 22H6Z"/><path class="w-dust" d="M7 17.5h16l-2.2 15.5H9.2Z"/>`;
    // camera bag on the floor
    s += `<path class="w-l w-thin" d="M22 71q5-6 10 0"/><rect class="w-burnt w-o" x="20" y="71" width="14" height="8.5" rx="2"/><rect class="w-golden" x="25.5" y="73.5" width="3" height="1.6" rx=".5"/>`;
    s += person('camera', 36, 3, 112, 0.541);
    return s;
  },

  /** Film: the crew member with the headphones, a video camera on a tripod, a poster on the wall. */
  film() {
    let s = floor();
    s += frame(62, 4, 20, 21, 'play');
    s += frame(86, 6, 12, 11, 'sun');
    s += plant(95, 0.85);
    s += person('headphones', 2, 2, 112, 0.48);
    s += `<path class="w-l" d="M77 47L66 80M77 47V80M77 47L88 80"/>`;
    s += `<rect class="w-ink w-o" x="63" y="33" width="27" height="14" rx="2.5"/>`;
    s += `<path class="w-smoke w-o" d="M89.5 35.5h4l4-2.5v14l-4-2.5h-4Z"/>`;
    s += `<rect class="w-ink w-o" x="61" y="35.5" width="4" height="6" rx="1.2"/>`;
    s += `<path class="w-ink" d="M67 33V29.5h12V33"/>`;
    s += `<circle class="w-orange" cx="69" cy="37.5" r="1.7"/><rect class="w-smoke" x="73" y="39" width="12" height="4.5" rx="1"/>`;
    return s;
  },

  /** Styling: the crew member with the curls, a mannequin in orange fabric, a clothes rail behind it. */
  styling() {
    let s = floor();
    // clothes rail with a few garments on hangers
    s += `<path class="w-l" d="M60 8H99M62 8V68M97 8V68M58 68h6M95 68h5"/>`;
    for (const [x, cls] of [[64, 'dust'], [91, 'burnt'], [96.5, 'golden']]) {
      s += `<path class="w-l w-thin" d="M${x} 8v2.5l-4 3h8l-4-3"/>`;
      s += `<path class="w-${cls} w-o" d="M${x - 4.5} 13.5h9l1.5 22h-12Z"/>`;
    }
    // mannequin
    s += `<rect class="w-ink" x="79" y="58" width="2.6" height="22"/><path class="w-l" d="M80.3 79l-6 1M80.3 79l6 1"/>`;
    s += `<rect class="w-dust w-o" x="77" y="21" width="6.6" height="8" rx="2"/><circle class="w-ink" cx="80.3" cy="21" r="2.6"/>`;
    s += `<path class="w-dust w-o" d="M69 30Q80 25 91.5 30L94 44Q87 50 89 60L71.5 60Q73.5 50 66.5 44Z"/>`;
    s += `<path class="w-orange w-o w-fabric" d="M67.5 40Q80 46.5 93.5 38.5L95 59Q82 63.5 70 59Z"/>`;
    s += `<path class="w-l w-thin" d="M76 45q2 7 0 13M85 45q-1.5 7 .5 13"/>`;
    s += `<circle class="w-golden w-o w-thin" cx="75.5" cy="39.6" r="1.4"/><circle class="w-golden w-o w-thin" cx="86.3" cy="38.6" r="1.4"/>`;
    s += person('curls', 2, 3, 112, 0.522);
    return s;
  },

  /** Graffiti: a CB throw-up on the wall, spray cans and a boombox on the floor, and the crew member with the ball. */
  graffiti() {
    let s = floor();
    s += `<g transform="translate(1 5) scale(0.84)">`;
    s += `<path class="w-orange w-o w-tag w-onwall" d="M14 14C1 14 0 44 14 44H22V35H15C10 35 10 23 15 23H22V14Z"/>`;
    s += `<path class="w-orange w-o w-tag w-onwall" fill-rule="evenodd" d="M25 14H37C46 14 46 27.5 39.5 29C46.5 30.5 46.5 44 37 44H25ZM31 20.5V25.5H35.5C38 25.5 38 20.5 35.5 20.5ZM31 32V37.5H36C38.5 37.5 38.5 32 36 32Z"/>`;
    s += `<path class="w-drip w-onwall" d="M8 43v7M19 44v4M29 44v9M38.5 44v5"/>`;
    s += `<path class="w-l w-thin" d="M10 17l3-2M27 17l3-2"/></g>`;
    // spray cans
    for (const [x, cls, lean] of [[4, 'smoke', 0], [9.5, 'orange', 0], [15, 'golden', 8]]) {
      s += `<g transform="rotate(${lean} ${x + 2.2} 79)"><rect class="w-${cls} w-o" x="${x}" y="69" width="4.4" height="10.5" rx="1.2"/><rect class="w-ink" x="${x + 1}" y="67" width="2.4" height="2.4" rx=".6"/></g>`;
    }
    // boombox
    s += `<path class="w-l" d="M25 69v-3h12v3"/><rect class="w-ink w-o" x="22" y="69" width="18" height="10.5" rx="1.5"/>`;
    s += `<circle class="w-smoke" cx="26.5" cy="74.3" r="2.8"/><circle class="w-smoke" cx="35.5" cy="74.3" r="2.8"/><rect class="w-orange" x="30" y="71" width="2" height="1.5"/>`;
    s += person('baller', 42, 4, 108, 0.573);
    return s;
  },

  /** Design: the crew member with the halo, an easel with a sketch, framed pictures and a rug. */
  design() {
    let s = floor();
    s += frame(70, 3, 12, 15, 'block');
    s += frame(85, 5, 13, 11, 'sun');
    s += `<ellipse class="w-burnt" cx="70" cy="75.5" rx="30" ry="3.6"/><ellipse class="w-l w-thin" cx="70" cy="75.5" rx="25" ry="2.4"/>`; // rug
    s += person('halo', 0, 0, 118, 0.55);
    s += `<path class="w-l" d="M82 66L74 80M82 66L90 80M82 20V80"/>`;
    s += `<rect class="w-dust w-o" x="66" y="24" width="32" height="40" rx="1"/>`;
    s += `<rect class="w-orange" x="70" y="29" width="12" height="9"/><circle class="w-golden w-o w-thin" cx="90" cy="34" r="4.5"/>`;
    s += `<path class="w-l w-thin" d="M70 45h24M70 49.5h17M70 54h21M71 59l6-3 5 3 6-4"/>`;
    s += `<rect class="w-ink" x="64" y="62" width="36" height="3"/>`;
    return s;
  },
};

/** The jobs that have a scene, in the order they are placed in the windows. */
export const JOBS = Object.keys(SCENES);

/** SVG markup for one window's scene, in a 100 × 80 box. */
export function worker(job) {
  return SCENES[job] ? SCENES[job]() : '';
}
