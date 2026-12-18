/**
 * The last section ("Let's Work"): the City Boys studio at street level.
 *
 * Coming down from the Gigs building you reach its ground floor: a shopfront with the
 * studio's sign, a striped awning, a display window with a neon "Let's Work" over a lit
 * studio, and a glass door. Clicking the door (or the email plate) swings it open and
 * opens the contact form (contact-form.js listens for "contact:open").
 *
 * This script draws the building's upper floors above the shop (in the same downtown Cairo
 * style as the Gigs facade, gigs-facade.js, and cairo-facade.js), turns the neon on when the section comes into view, and
 * opens the door. Everything else is markup in index.html and the .sf rules in style.css.
 */

import { E as emitter } from './emitter.js';
import { arch, archCorners, keystone, cornice, balcony, acUnit } from './cairo-facade.js';

const CONFIG = {
  cols: 8,           // window columns across the facade, desktop (matches the Gigs facade)
  colsMobile: 5,     // …on phones
  floors: 7,         // floors per screen height (matches the Gigs facade)
  window: { w: 0.58, wMobile: 0.78, h: 0.66, top: 0.17 }, // window size inside its cell (matches the Gigs facade)
  lit: 0.3,          // share of lit windows
  seed: 41,
  doorDelay: 450,    // ms between the door swinging open and the contact form opening
};

const NS = 'http://www.w3.org/2000/svg';
const r1 = v => Math.round(v * 10) / 10;
const rect = (x, y, w, h) => `M${r1(x)} ${r1(y)}h${r1(w)}v${r1(h)}h${r1(-w)}Z`;
const line = (x1, y1, x2, y2) => `M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}`;

function hash(a, b, salt) {
  let h = (a * 374761393 + b * 668265263 + salt * 1442695041 + CONFIG.seed * 2654435761) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

class Storefront {
  constructor(el) {
    this.el = el;
    this.svg = el.querySelector('.js-sf-floors');
    this.door = el.querySelector('.js-sf-door');
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    const names = ['band', 'glass', 'shine', 'lit', 'curtain', 'mullion', 'mullionLit', 'corner', 'cornice', 'acBox', 'acGrille', 'frame', 'keystone', 'sill', 'balconyBox', 'balconyBars'];
    this.paths = {};
    for (const n of names) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('class', `s__facade__${n.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}`);
      this.svg.appendChild(p);
      this.paths[n] = p;
    }

    new ResizeObserver(() => this.drawFloors()).observe(this.svg);
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting) this.el.classList.add('is-on');
    }, { threshold: 0.35 }).observe(el);

    this.door.addEventListener('click', e => this.open(e));
    el.querySelector('.js-sf-contact')?.addEventListener('click', e => this.open(e));
  }

  /** Rows of windows above the shop, cut off by the top of the section like the floors continue up. */
  drawFloors() {
    const W = this.svg.clientWidth;
    const H = this.svg.clientHeight;
    if (!W || !H) return;
    const mobile = window.innerWidth <= 767;
    const cols = mobile ? CONFIG.colsMobile : CONFIG.cols;
    const cw = W / cols;
    const fh = window.innerHeight / CONFIG.floors;
    const rows = Math.ceil(H / fh) + 1;
    const d = {};
    for (const k in this.paths) d[k] = '';
    for (let r = 0; r < rows; r++) {
      const fy = H - (r + 1) * fh; // count floors up from the shop
      d.band += line(0, fy + fh, W, fy + fh);
      d.cornice += cornice(0, W, fy + fh - Math.max(2, fh * 0.03) / 2, Math.max(2, fh * 0.03));
      for (let c = 0; c < cols; c++) {
        const w = cw * (mobile ? CONFIG.window.wMobile : CONFIG.window.w), h = fh * CONFIG.window.h;
        const x = c * cw + (cw - w) / 2, y = fy + fh * CONFIG.window.top;
        const tY = y + h * 0.34;
        if (hash(c, r, 1) < CONFIG.lit) {
          d.lit += rect(x, y, w, h);
          if (hash(c, r, 2) < 0.45) {
            const cwid = w * (0.18 + hash(c, r, 3) * 0.12);
            d.curtain += `M${r1(x)} ${r1(y)}h${r1(cwid)}q${r1(-cwid * 0.35)} ${r1(h * 0.55)} ${r1(cwid * 0.25)} ${r1(h)}h${r1(-cwid * 1.25)}Z`;
            d.curtain += `M${r1(x + w)} ${r1(y)}h${r1(-cwid)}q${r1(cwid * 0.35)} ${r1(h * 0.55)} ${r1(-cwid * 0.25)} ${r1(h)}h${r1(cwid * 1.25)}Z`;
          }
          d.mullionLit += line(x + w / 2, y, x + w / 2, y + h) + line(x, tY, x + w, tY);
        } else {
          d.glass += rect(x, y, w, h);
          if (hash(c, r, 6) < 0.6) d.shine += `M${r1(x + w * 0.15)} ${r1(y + h)}L${r1(x + w * 0.55)} ${r1(y)}h${r1(w * 0.16)}L${r1(x + w * 0.31)} ${r1(y + h)}Z`;
          d.mullion += line(x + w / 2, y, x + w / 2, y + h) + line(x, tY, x + w, tY);
        }
        // downtown Cairo, like the rest of the building: arched tops, balconies, AC units
        d.corner += archCorners(x, y, w);
        d.frame += arch(x, y, w, h);
        d.keystone += keystone(x, y, w);
        if (r % 2 === 0 && hash(c, r, 7) < 0.55) {
          const b = balcony(x, y, w, h, fh);
          d.balconyBox += b.box;
          d.balconyBars += b.bars;
        } else {
          d.sill += rect(x - w * 0.08, y + h, w * 1.16, Math.max(2, fh * 0.035));
        }
        const gap = cw - w, aw = Math.min(gap * 0.62, w * 0.32);
        if (hash(c, r, 8) < 0.2 && c < cols - 1) {
          const a = acUnit(x + w + gap * 0.14, y + h * 0.42, aw, aw * 0.62);
          d.acBox += a.box;
          d.acGrille += a.grille;
        }
      }
    }
    for (const k in d) this.paths[k].setAttribute('d', d[k]);
  }

  /** Swing the door open, then open the contact form; close the door again behind it. */
  open(e) {
    e.preventDefault();
    if (this.opening) return;
    this.opening = true;
    this.el.classList.add('is-open');
    const delay = this.reduced.matches ? 0 : CONFIG.doorDelay;
    setTimeout(() => emitter.emit('contact:open'), delay);
    setTimeout(() => { this.el.classList.remove('is-open'); this.opening = false; }, delay + 1400);
  }
}

const el = document.querySelector('.js-storefront');
if (el) new Storefront(el);
