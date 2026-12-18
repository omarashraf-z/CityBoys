/**
 * Gigs section: the building facade.
 *
 * The Gigs section opens on a full-screen panel with one tall window in the middle, and
 * scrolling zooms through that window (assets/js/work.js) into the room behind it
 * (gigs-room.js). This draws the panel as the front of a building: rows of big detailed
 * windows in the downtown Cairo style of the hero's City Boys building (arched tops with a
 * keystone, cornices, balconies, AC units, laundry lines; cairo-facade.js), some lit with
 * curtains, blinds or a lamp, and in some the crew at work (gigs-workers.js); and the main
 * window: a frame, a lintel, a sill and two glazed casements that swing open into the room
 * as you scroll in.
 *
 * work.js emits "maskupdate" with the panel and window geometry whenever it lays the
 * panel out, and this redraws from it. It also fades the facade in from the dark as the
 * section scrolls in, so it continues from the end of About (which fades to the same colour). Colours are CSS variables (.s__facade rules in
 * style.css), so the facade follows the contrast toggle.
 */

const CONFIG = {
  cols: 8,           // window columns across the facade, desktop
  colsMobile: 5,     // …on phones
  floors: 7,         // floors from top to bottom of the screen
  lit: 0.32,         // share of lit windows
  window: { w: 0.58, h: 0.66, top: 0.17 }, // window size and position inside its cell
  windowMobile: 0.78, // window width inside its cell on phones (the sides are narrow there)
  // the crew at work (gigs-workers.js): floor (0 = top), side of the main window (-1 left, 1 right)
  // and which window on that side, counted from the outer edge (clamped to what fits)
  jobs: [
    { job: 'photo', row: 1, side: -1, k: 1 },
    { job: 'styling', row: 1, side: 1, k: 1 },
    { job: 'film', row: 3, side: -1, k: 2 },
    { job: 'graffiti', row: 4, side: 1, k: 0 },
    { job: 'design', row: 5, side: -1, k: 0 },
  ],
  seed: 23,
  open: { from: 0.08, to: 0.5, angle: 1.75 }, // casements: when they open (share of the zoom in) and how far (radians)
  dusk: 1.3,       // how far the dark reaches down the facade, per pixel of the section's top still below the screen's top
};

import { worker } from './gigs-workers.js';
import { arch, archCorners, keystone, cornice, balcony, acUnit, laundry, rise } from './cairo-facade.js';

const NS = 'http://www.w3.org/2000/svg';
const r1 = v => Math.round(v * 10) / 10;

function hash(a, b, salt) {
  let h = (a * 374761393 + b * 668265263 + salt * 1442695041 + CONFIG.seed * 2654435761) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const rect = (x, y, w, h) => `M${r1(x)} ${r1(y)}h${r1(w)}v${r1(h)}h${r1(-w)}Z`;
const line = (x1, y1, x2, y2) => `M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}`;
const poly = pts => 'M' + pts.map(p => `${r1(p[0])} ${r1(p[1])}`).join('L') + 'Z';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);

class GigsFacade {
  constructor(section) {
    this.el = section;
    this.svg = section.querySelector('.js-mask-svg');
    if (!this.svg) return;
    // on top of the panel's outer layer (the wall); the inner layer, which moves a little
    // with the scroll, shows inside the opening as the window's deep frame
    const outer = this.svg.querySelector('.js-mask-path-outer');
    this.g = document.createElementNS(NS, 'g');
    this.g.setAttribute('class', 's__facade');
    outer.after(this.g);
    const names = ['band', 'glass', 'shine', 'lit', 'curtain', 'blind', 'lamp', 'mullion', 'mullionLit', 'corner', 'cornice', 'laundryLine', 'clothOrange', 'clothGolden', 'clothDust', 'clothBurnt', 'acBox', 'acGrille', 'frame', 'keystone', 'sill', 'balconyBox', 'balconyBars', 'mainSill', 'mainLintel', 'mainFrame', 'paneGlass', 'paneShine', 'paneBars', 'pane'];
    this.paths = {};
    for (const n of names) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('class', `s__facade__${n.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}`);
      this.g.appendChild(p);
      this.paths[n] = p;
    }
    // the crew sits in their lit windows, under the window frames
    this.workers = document.createElementNS(NS, 'g');
    this.workers.setAttribute('class', 's__workers');
    this.paths.lit.after(this.workers);
    this.scene = section.querySelector('.js-scene');
    this.dusk = section.querySelector('.js-dusk');
    this.open = -1;
    this.duskLevel = -1;
    section.addEventListener('maskupdate', e => this.draw(e.detail));
    // swing the casements open with the zoom (work.js sets --state on the scene)
    this.tick = this.tick.bind(this);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.tick(); }).observe(section);
  }

  tick() {
    if (!this.visible) return;
    // coming from About, the building rises out of the dark: the facade's top edge stays the
    // building's own colour, fading to clear further down, and that dark band shrinks to
    // nothing as the section's top reaches the top of the screen
    if (this.dusk) {
      const top = this.el.getBoundingClientRect().top;
      const ramp = Math.round(Math.max(0, top) * CONFIG.dusk + window.innerHeight * 0.02);
      if (ramp !== this.duskLevel) { this.duskLevel = ramp; this.dusk.style.setProperty('--ramp', ramp + 'px'); }
    }
    const state = clamp(parseFloat(this.scene?.style.getPropertyValue('--state')) || 0, 0, 1);
    // --state follows the zoom with a steep ease-in; its 4th root is roughly how far in you are
    const t = smooth(clamp((Math.pow(state, 0.25) - CONFIG.open.from) / (CONFIG.open.to - CONFIG.open.from), 0, 1));
    if (Math.abs(t - this.open) > 0.001) { this.open = t; this.drawPanes(); }
    requestAnimationFrame(this.tick);
  }

  /** The two casements, hinged at the sides of the opening, swinging inwards. */
  drawPanes() {
    const o = this.inner;
    if (!o) return;
    const angle = this.open * CONFIG.open.angle;
    const d = { pane: '', paneGlass: '', paneShine: '', paneBars: '' };
    const hw = o.w / 2;
    const stile = Math.max(3, Math.min(9, hw * 0.07));
    for (const side of [-1, 1]) {
      const hx = side < 0 ? o.x : o.x + o.w;     // hinge edge
      const w = hw * Math.cos(angle);             // the free edge comes towards the middle…
      const k = 1 - 0.22 * Math.sin(angle);       // …and shrinks as it moves away from you
      if (w < 0.5) continue;
      // a point on the pane: u from the hinge (0) to the free edge (1), v from top (0) to bottom (1)
      const at = (u, v) => {
        const x = hx - side * w * u;
        const inset = (o.h * (1 - k) / 2) * u;
        const y0 = o.y + inset, y1 = o.y + o.h - inset;
        return [x, y0 + (y1 - y0) * v];
      };
      const su = stile / Math.max(w, 1), sv = stile / o.h;
      const outer = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
      const glass = [at(su, sv), at(1 - su, sv), at(1 - su, 1 - sv), at(su, 1 - sv)];
      d.pane += poly(outer) + poly(glass.slice().reverse());
      d.paneGlass += poly(glass);
      d.paneShine += poly([at(0.15, 0.85), at(0.55, 0.1), at(0.72, 0.1), at(0.32, 0.85)]);
      for (const v of [0.27, 0.52, 0.77]) {
        const a = at(su, v), b = at(1 - su, v);
        d.paneBars += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
      }
    }
    for (const n in d) this.paths[n].setAttribute('d', d[n]);
  }

  /** @param m {width, height, outer: {x, y, w, h}, inset} from work.js */
  draw(m) {
    const W = m.width;
    const H = m.height;
    if (!W || !H) return;
    const o = m.outer;
    const mobile = window.innerWidth <= 767;
    const cols = mobile ? CONFIG.colsMobile : CONFIG.cols;
    const cw = W / cols;
    const fh = H / CONFIG.floors;
    const win = { ...CONFIG.window, w: mobile ? CONFIG.windowMobile : CONFIG.window.w };
    const d = {};
    for (const k in this.paths) d[k] = '';

    // keep clear of the main window
    const clear = { x0: o.x - cw * 0.12, x1: o.x + o.w + cw * 0.12, y0: o.y - fh * 0.45, y1: o.y + o.h + fh * 0.45 };
    const cellX = c => c * cw + (cw - cw * win.w) / 2;
    const free = c => cellX(c) + cw * win.w <= clear.x0 || cellX(c) >= clear.x1;

    // which windows the crew works in: on each side, the k-th free column from the outer edge
    const left = [], right = [];
    for (let c = 0; c < cols; c++) if (free(c)) (cellX(c) < o.x ? left : right).push(c);
    right.reverse();
    const jobAt = new Map();
    for (const j of CONFIG.jobs) {
      const list = j.side < 0 ? left : right;
      if (!list.length || j.row >= CONFIG.floors) continue;
      jobAt.set(`${list[Math.min(j.k, list.length - 1)]},${j.row}`, j.job);
    }
    let crew = '';

    const ct = Math.max(2, fh * 0.03); // cornice thickness
    for (let r = 0; r < CONFIG.floors; r++) {
      const fy = r * fh;
      // floor lines and cornices, stopping at the main window
      if (fy > clear.y0 && fy < clear.y1) {
        d.band += line(0, fy, clear.x0, fy) + line(clear.x1, fy, W, fy);
        d.cornice += cornice(0, clear.x0, fy - ct / 2, ct) + cornice(clear.x1, W, fy - ct / 2, ct);
      } else {
        d.band += line(0, fy, W, fy);
        d.cornice += cornice(0, W, fy - ct / 2, ct);
      }
      let lastLine = -9;
      for (let c = 0; c < cols; c++) {
        const w = cw * win.w;
        const h = fh * win.h;
        const x = c * cw + (cw - w) / 2;
        const y = fy + fh * win.top;
        if (x + w > clear.x0 && x < clear.x1 && y + h > clear.y0 && y < clear.y1) continue;

        const job = jobAt.get(`${c},${r}`);
        const lit = hash(c, r, 1) < CONFIG.lit;
        const tY = y + h * 0.34; // transom
        if (job) {
          // one of the crew at work, seen through a lit window
          d.lit += rect(x, y, w, h);
          crew += `<svg x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" viewBox="0 0 100 80" preserveAspectRatio="xMidYMax meet" overflow="hidden">${worker(job)}</svg>`;
        } else if (lit) {
          d.lit += rect(x, y, w, h);
          const kind = hash(c, r, 2);
          if (kind < 0.4) {
            // curtains drawn to the sides, gathered at the bottom
            const cwid = w * (0.18 + hash(c, r, 3) * 0.12);
            d.curtain += `M${r1(x)} ${r1(y)}h${r1(cwid)}q${r1(-cwid * 0.35)} ${r1(h * 0.55)} ${r1(cwid * 0.25)} ${r1(h)}h${r1(-cwid * 1.25)}Z`;
            d.curtain += `M${r1(x + w)} ${r1(y)}h${r1(-cwid)}q${r1(cwid * 0.35)} ${r1(h * 0.55)} ${r1(-cwid * 0.25)} ${r1(h)}h${r1(cwid * 1.25)}Z`;
          } else if (kind < 0.7) {
            // blinds, half down
            const down = h * (0.25 + hash(c, r, 4) * 0.45);
            for (let k = rise(w) * 0.7; k < down; k += 2.5) d.blind += line(x, y + k, x + w, y + k);
          } else {
            // a table lamp on the sill: shade + stem + base
            const lx = x + w * (0.25 + hash(c, r, 5) * 0.5);
            const by = y + h;
            const sw = w * 0.22;
            d.lamp += `M${r1(lx - sw * 0.35)} ${r1(by - h * 0.42)}h${r1(sw * 0.7)}l${r1(sw * 0.15)} ${r1(h * 0.16)}h${r1(-sw)}Z`;
            d.lamp += rect(lx - 0.6, by - h * 0.26, 1.2, h * 0.2);
            d.lamp += rect(lx - sw * 0.25, by - h * 0.07, sw * 0.5, h * 0.07);
          }
          d.mullionLit += line(x + w / 2, y, x + w / 2, y + h) + line(x, tY, x + w, tY);
        } else {
          d.glass += rect(x, y, w, h);
          // a soft reflection across the dark glass
          if (hash(c, r, 6) < 0.6) d.shine += `M${r1(x + w * 0.15)} ${r1(y + h)}L${r1(x + w * 0.55)} ${r1(y)}h${r1(w * 0.16)}L${r1(x + w * 0.31)} ${r1(y + h)}Z`;
          d.mullion += line(x + w / 2, y, x + w / 2, y + h) + line(x, tY, x + w, tY);
        }
        // downtown Cairo: an arched top with a keystone
        d.corner += archCorners(x, y, w);
        d.frame += arch(x, y, w, h);
        d.keystone += keystone(x, y, w);
        // a balcony on every other floor, or a sill
        if (!job && r % 2 === 1 && hash(c, r, 7) < 0.55) {
          const b = balcony(x, y, w, h, fh);
          d.balconyBox += b.box;
          d.balconyBars += b.bars;
        } else {
          d.sill += rect(x - w * 0.08, y + h, w * 1.16, Math.max(2, fh * 0.035));
        }
        // an AC unit on the wall beside some windows
        const gap = cw - w;
        const aw = Math.min(gap * 0.62, w * 0.32), ah = aw * 0.62;
        const ax = x + w + gap * 0.14, ay = y + h * 0.42;
        if (!job && hash(c, r, 8) < 0.2 && (ax + aw <= clear.x0 || ax >= clear.x1 || ay > clear.y1 || ay + ah < clear.y0)) {
          const a = acUnit(ax, ay, aw, ah);
          d.acBox += a.box;
          d.acGrille += a.grille;
        }
        // now and then a laundry line across to the next window
        const nx = (c + 1) * cw + (cw - w) / 2;
        if (r % 3 === 2 && c < cols - 1 && lastLine !== c - 1 && !job && !jobAt.get(`${c + 1},${r}`) && hash(c, r, 9) < 0.6
          && (nx + w <= clear.x0 || x >= clear.x1 || y > clear.y1 || y + h < clear.y0)) {
          const l = laundry(x + w * 0.8, nx + w * 0.2, y + h * 0.3, w * 0.13, k => hash(c, r, 20 + k));
          d.laundryLine += l.line;
          lastLine = c;
          d.clothOrange += l.clothes.orange;
          d.clothGolden += l.clothes.golden;
          d.clothDust += l.clothes.dust;
          d.clothBurnt += l.clothes.burnt;
        }
      }
    }

    this.workers.innerHTML = crew;

    // the main window: a bright edge around the opening, a lintel above and a sill below
    const t = m.inset;
    d.mainFrame = rect(o.x, o.y, o.w, o.h) + rect(o.x + t, o.y + t, o.w - t * 2, o.h - t * 2);
    d.mainLintel = rect(o.x - t * 1.6, o.y - t * 2.2, o.w + t * 3.2, Math.max(4, t * 0.9));
    d.mainSill = rect(o.x - t * 2.2, o.y + o.h + t * 0.6, o.w + t * 4.4, Math.max(4, t * 0.7));
    for (const k of ['paneGlass', 'paneShine', 'paneBars', 'pane']) delete d[k];

    for (const k in d) this.paths[k].setAttribute('d', d[k]);
    this.inner = { x: o.x + t, y: o.y + t, w: o.w - t * 2, h: o.h - t * 2 };
    this.drawPanes();
  }
}

const section = document.querySelector('.s-work');
if (section) new GigsFacade(section);
