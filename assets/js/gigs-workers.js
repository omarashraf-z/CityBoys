/**
 * The crew at work, seen through the Gigs building's windows (used by gigs-facade.js).
 *
 * The characters are the City Boys crew drawings, used exactly as drawn
 * (assets/images/crew/*.webp, cut out of the original artwork). Each window shows one of
 * them with the job around them, drawn as simple props in the brand palette
 * (style.css, --cb-*): a softbox for photography, a camera on a tripod for film, a
 * mannequin for styling, a tag on the wall for graffiti, an easel for design.
 * Each scene fits a 100 × 80 box (a window); the character is cut off at the sill.
 */

const CREW = 'assets/images/crew/';

/** A crew member, as drawn: x, y = top left; h = height in the box (taller than the window, so we see them waist-up). */
function person(file, x, y, h, aspect) {
  return `<image href="${CREW}${file}.webp" x="${x}" y="${y}" width="${Math.round(h * aspect * 10) / 10}" height="${h}" preserveAspectRatio="xMidYMin meet"/>`;
}

const SCENES = {
  /** Photography: the crew member with the camera, a softbox on a stand beside him. */
  photo() {
    let s = `<path class="w-l" d="M15 80V36M15 80l-7 0M15 80h7"/>`;
    s += `<path class="w-ink w-o" d="M3 14h24l-3 22H6Z"/><path class="w-dust" d="M7 17.5h16l-2.2 15.5H9.2Z"/>`;
    s += person('camera', 36, 3, 112, 0.541);
    return s;
  },

  /** Film: the crew member with the headphones, a video camera on a tripod. */
  film() {
    let s = person('headphones', 2, 2, 112, 0.48);
    s += `<path class="w-l" d="M77 47L66 80M77 47V80M77 47L88 80"/>`;
    s += `<rect class="w-ink w-o" x="63" y="33" width="27" height="14" rx="2.5"/>`;
    s += `<path class="w-smoke w-o" d="M89.5 35.5h4l4-2.5v14l-4-2.5h-4Z"/>`;
    s += `<rect class="w-ink w-o" x="61" y="35.5" width="4" height="6" rx="1.2"/>`;
    s += `<path class="w-ink" d="M67 33V29.5h12V33"/>`;
    s += `<circle class="w-orange" cx="69" cy="37.5" r="1.7"/><rect class="w-smoke" x="73" y="39" width="12" height="4.5" rx="1"/>`;
    return s;
  },

  /** Styling: the crew member with the curls, beside a mannequin wearing orange fabric. */
  styling() {
    let s = `<rect class="w-ink" x="79" y="58" width="2.6" height="24"/>`;
    s += `<rect class="w-dust w-o" x="77" y="21" width="6.6" height="8" rx="2"/><circle class="w-ink" cx="80.3" cy="21" r="2.6"/>`;
    s += `<path class="w-dust w-o" d="M69 30Q80 25 91.5 30L94 44Q87 50 89 60L71.5 60Q73.5 50 66.5 44Z"/>`;
    s += `<path class="w-orange w-o" d="M67.5 40Q80 46.5 93.5 38.5L95 59Q82 63.5 70 59Z"/>`;
    s += `<path class="w-l w-thin" d="M76 45q2 7 0 13M85 45q-1.5 7 .5 13"/>`;
    s += `<circle class="w-golden w-o w-thin" cx="75.5" cy="39.6" r="1.4"/><circle class="w-golden w-o w-thin" cx="86.3" cy="38.6" r="1.4"/>`;
    s += person('curls', 2, 3, 112, 0.522);
    return s;
  },

  /** Graffiti: a CB throw-up on the wall behind the crew member with the ball. */
  graffiti() {
    let s = `<g transform="translate(1 5) scale(0.84)">`;
    s += `<path class="w-orange w-o w-tag" d="M14 14C1 14 0 44 14 44H22V35H15C10 35 10 23 15 23H22V14Z"/>`;
    s += `<path class="w-orange w-o w-tag" fill-rule="evenodd" d="M25 14H37C46 14 46 27.5 39.5 29C46.5 30.5 46.5 44 37 44H25ZM31 20.5V25.5H35.5C38 25.5 38 20.5 35.5 20.5ZM31 32V37.5H36C38.5 37.5 38.5 32 36 32Z"/>`;
    s += `<path class="w-drip" d="M8 43v7M19 44v4M29 44v9M38.5 44v5"/>`;
    s += `<path class="w-l w-thin" d="M10 17l3-2M27 17l3-2"/></g>`;
    s += person('baller', 42, 4, 108, 0.573);
    return s;
  },

  /** Design: the crew member with the halo, beside an easel with a sketch on it. */
  design() {
    let s = person('halo', 0, 0, 118, 0.55);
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
