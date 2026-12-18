/**
 * Building walls for the About section.
 *
 * The About card sits at the far end of a 3D corridor drawn by assets/js/about.js. This
 * draws that corridor's left and right walls as two tall building facades with windows,
 * as if the camera has zoomed from the hero skyline into the street between two towers.
 * It redraws each time about.js moves the corridor (the "gridupdate" event), so the walls
 * stay locked to the card while you scroll.
 *
 * The same towers continue upward into the hero: an overlay inside <a-skyline> shows the part
 * above the section, and skyline.js reveals it from the bottom as you scroll, so the towers
 * rise up the sides of the skyline and carry on, unbroken, into the About section.
 *
 * Colours come from the site's variables in assets/css/style.css (.s__walls rules), so the
 * walls follow the contrast toggle like the rest of the page.
 */

const CONFIG = {
  floorPx: 46,          // floor height at the near (screen) edge, desktop
  floorPxMobile: 30,    // …on phones
  bays: 8,              // window bays (pairs of windows) along each wall, desktop (near → far)
  baysMobile: 3,        // …on phones
  depth: 2.2,           // perspective strength: how much the windows shrink toward the card
  window: { side: 0.18, top: 0.24, bottom: 0.16 }, // window margins inside each cell
  lit: 0.2,             // share of lit windows
  seed: 11,
  dusk: 1.3,            // how far the dark reaches down from About's top, per pixel of the section still below the screen's top
};

const NS = 'http://www.w3.org/2000/svg';
const lerp = (a, b, t) => a + (b - a) * t;
const r1 = v => Math.round(v * 10) / 10;

/** Stable pseudo-random number in [0, 1) for a window, so the pattern never jumps. */
function hash(a, b, c, salt) {
  let h = (a * 374761393 + b * 668265263 + c * 1274126177 + salt * 1442695041 + CONFIG.seed * 2654435761) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

class AboutWalls {
  constructor(section) {
    this.el = section;
    const main = section.querySelector('.js-walls');
    if (!main) return;
    this.ext = document.querySelector('.js-walls-ext'); // optional overlay continuing the towers above
    this.layers = [main, this.ext].filter(Boolean).map((svg, n) => this.build(svg, n));
    this.measure();
    this.el.addEventListener('gridupdate', e => this.draw(e.detail));
    window.addEventListener('resize', () => this.measure(), { passive: true });
    window.addEventListener('load', () => this.measure(), { once: true });

    // coming from the hero, About rises out of the dark like Gigs does from About: its top edge
    // stays the building colour while it is on screen, and that dark band shrinks to nothing
    // as the section's top reaches the top of the screen
    this.dusk = section.querySelector('.js-about-dusk');
    if (this.dusk) {
      this.duskTick = this.duskTick.bind(this);
      new IntersectionObserver(([e]) => { this.duskOn = e.isIntersecting; if (this.duskOn) this.duskTick(); }, { rootMargin: '0px 0px 50% 0px' }).observe(section);
    }
  }

  duskTick() {
    if (!this.duskOn) return;
    const top = this.el.getBoundingClientRect().top;
    const ramp = Math.round(Math.max(0, top) * CONFIG.dusk + window.innerHeight * 0.02);
    if (ramp !== this.ramp) { this.ramp = ramp; this.dusk.style.setProperty('--ramp', ramp + 'px'); }
    requestAnimationFrame(this.duskTick);
  }

  build(svg, n) {
    const make = (tag, attrs, parent = svg) => {
      const n = document.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      parent.appendChild(n);
      return n;
    };
    const defs = make('defs', {});
    const root = make('g', {}); // shifted down in the overlay so both share section coordinates
    const grads = ['left', 'right'].map(side => {
      const g = make('linearGradient', { id: `about-walls-haze-${side}-${n}`, gradientUnits: 'userSpaceOnUse' }, defs);
      make('stop', { offset: '0', 'stop-opacity': '0' }, g);
      make('stop', { offset: '0.55', 'stop-opacity': '0.12' }, g);
      make('stop', { offset: '1', 'stop-opacity': '0.42' }, g);
      return g;
    });
    const paths = {
      end: make('path', { class: 's__walls__end' }, root),
      endLit: make('path', { class: 's__walls__end-lit' }, root),
      wall: make('path', { class: 's__walls__wall' }, root),
      dark: make('path', { class: 's__walls__win' }, root),
      lit1: make('path', { class: 's__walls__lit s__walls__lit--1' }, root),
      lit2: make('path', { class: 's__walls__lit s__walls__lit--2' }, root),
      lit3: make('path', { class: 's__walls__lit s__walls__lit--3' }, root),
      hot: make('path', { class: 's__walls__hot' }, root),
      // downtown Cairo details, like the City Boys building in the hero
      cornice: make('path', { class: 's__walls__cornice' }, root),
      ac: make('path', { class: 's__walls__ac' }, root),
      railBox: make('path', { class: 's__walls__wall' }, root),
      rail: make('path', { class: 's__walls__rail' }, root),
      hazeL: make('path', { fill: `url(#about-walls-haze-left-${n})` }, root),
      hazeR: make('path', { fill: `url(#about-walls-haze-right-${n})` }, root),
    };
    return { svg, root, grads, paths, isExt: n === 1 };
  }

  measure() {
    this.docTop = this.el.getBoundingClientRect().top + window.scrollY;
    // how far the towers continue above the section (the overlay's height)
    this.extH = this.ext ? this.ext.getBoundingClientRect().height : 0;
    if (this.last) this.draw(this.last);
  }

  /** @param b about.js's bounding: width, height, innerWidth, innerHeight, offsetY */
  draw(b) {
    this.last = b;
    const W = b.width;
    const H = b.height;
    const iw = b.innerWidth;
    const ih = b.innerHeight;
    if (!W || !H || !ih) return;
    const s = (W - iw) / 2;           // wall width at the card
    const i = (H - ih) / 2 + b.offsetY; // card top
    const mobile = window.innerWidth <= 767;
    const floors = Math.max(4, Math.round(H / (mobile ? CONFIG.floorPxMobile : CONFIG.floorPx)));
    const cols = (mobile ? CONFIG.baysMobile : CONFIG.bays) * 2;
    const k = Math.max(H / ih, 1) * CONFIG.depth;
    const f = t => (t * k) / (1 + t * (k - 1)); // perspective: equal steps in depth shrink toward the card
    const w = CONFIG.window;

    // only build the floors that are on screen (plus a margin)
    const viewTop = window.scrollY - this.docTop - 150;
    const viewBottom = viewTop + window.innerHeight + 300;

    const d = { end: '', endLit: '', wall: '', dark: '', lit1: '', lit2: '', lit3: '', hot: '', cornice: '', ac: '', railBox: '', rail: '', hazeL: '', hazeR: '' };

    for (let side = 0; side < 2; side++) {
      const nearX = side ? W : 0;
      const farX = side ? W - s : s;
      const X = t => nearX + (farX - nearX) * f(t);
      const Y = (t, v) => { const ny = v * H; return ny + (i + v * ih - ny) * f(t); };

      // the facades run the full height of the section, so no gap opens at the top or bottom
      const top = Math.min(-this.extH, i);
      const bottom = Math.max(H, i + ih);
      const poly = `M${r1(nearX)} ${r1(top)}L${r1(farX)} ${r1(top)}L${r1(farX)} ${r1(bottom)}L${r1(nearX)} ${r1(bottom)}Z`;
      d.wall += poly;
      d[side ? 'hazeR' : 'hazeL'] = poly;

      // floors follow the corridor's perspective; extend them past the card so the facade is full
      const jStart = Math.floor(Math.min(top / H, (top - i) / ih) * floors);
      const jEnd = Math.ceil(Math.max(bottom / H, (bottom - i) / ih) * floors);
      for (let j = jStart; j < jEnd; j++) {
        const v0 = j / floors;
        const v1 = (j + 1) / floors;
        const yMin = Math.min(Y(0, v0), Y(1, v0));
        const yMax = Math.max(Y(0, v1), Y(1, v1));
        if (yMax < viewTop || yMin > viewBottom) continue;

        d.cornice += `M${r1(X(0))} ${r1(Y(0, v0))}L${r1(X(1))} ${r1(Y(1, v0))}`;
        const va = v0 + w.top / floors;
        const vb = v1 - w.bottom / floors;
        const floorMood = hash(side, j, 0, 7);
        const p = CONFIG.lit * (floorMood < 0.12 ? 2.6 : lerp(0.35, 1.3, hash(side, j, 0, 8)));

        for (let c = 0; c < cols; c++) {
          const gap = c % 2 === 0 ? w.side * 1.6 : w.side; // pairs of windows per bay
          const ta = (c + gap) / cols;
          const tb = (c + 1 - (c % 2 === 0 ? w.side : w.side * 1.6)) / cols;
          const xa = X(ta);
          const xb = X(tb);
          // an arched window, the arch following the wall's perspective
          const sw = Math.abs(xb - xa);
          const hv = Math.abs(Y(ta, vb) - Y(ta, va)) / (vb - va) || 1;
          const rv = Math.min((sw * 0.4) / hv, (vb - va) * 0.5);
          const tm = (ta + tb) / 2, rt = (tb - ta) / 2;
          let q = `M${r1(xa)} ${r1(Y(ta, vb))}L${r1(xa)} ${r1(Y(ta, va + rv))}`;
          for (let k = 1; k < 6; k++) {
            const th = Math.PI - (k / 6) * Math.PI;
            const tt = tm + rt * Math.cos(th), vv = va + rv - rv * Math.sin(th);
            q += `L${r1(X(tt))} ${r1(Y(tt, vv))}`;
          }
          q += `L${r1(xb)} ${r1(Y(tb, va + rv))}L${r1(xb)} ${r1(Y(tb, vb))}Z`;
          // balconies on every other floor
          if (j % 2 === 1 && hash(side, j, c, 4) < 0.45) {
            const ra = ta - (tb - ta) * 0.18, rb = tb + (tb - ta) * 0.18;
            const vr = vb - (vb - va) * 0.24, vs = vb + (vb - va) * 0.06;
            d.railBox += `M${r1(X(ra))} ${r1(Y(ra, vr))}L${r1(X(rb))} ${r1(Y(rb, vr))}L${r1(X(rb))} ${r1(Y(rb, vs))}L${r1(X(ra))} ${r1(Y(ra, vs))}Z`;
            d.rail += `M${r1(X(ra))} ${r1(Y(ra, vr))}L${r1(X(rb))} ${r1(Y(rb, vr))}`;
            for (let k = 1; k < 6; k++) { const tk = ra + ((rb - ra) * k) / 6; d.rail += `M${r1(X(tk))} ${r1(Y(tk, vr))}L${r1(X(tk))} ${r1(Y(tk, vb))}`; }
          }
          // an AC unit in the gap after some pairs of windows
          if (c % 2 === 1 && c < cols - 1 && hash(side, j, c, 5) < 0.14) {
            const tn = (c + 1 + w.side * 1.6) / cols;
            const t0 = tb + (tn - tb) * 0.18, t1 = tb + (tn - tb) * 0.82;
            const v0a = va + (vb - va) * 0.42, v1a = va + (vb - va) * 0.72;
            d.ac += `M${r1(X(t0))} ${r1(Y(t0, v0a))}L${r1(X(t1))} ${r1(Y(t1, v0a))}L${r1(X(t1))} ${r1(Y(t1, v1a))}L${r1(X(t0))} ${r1(Y(t0, v1a))}Z`;
          }
          if (hash(side, j, c, 1) < p) {
            const tone = hash(side, j, c, 2);
            d[tone < 0.12 ? 'hot' : tone < 0.45 ? 'lit1' : tone < 0.75 ? 'lit2' : 'lit3'] += q;
          } else {
            d.dark += q;
          }
        }
      }

      for (const layer of this.layers) {
        const g = layer.grads[side];
        g.setAttribute('x1', nearX);
        g.setAttribute('x2', farX);
        g.setAttribute('y1', 0);
        g.setAttribute('y2', 0);
      }
    }

    // the building at the far end of the street, seen above and below the card (never behind
    // it, since the card is see-through). Its windows are anchored to the card so they move with it.
    {
      const top = Math.min(0, i);
      const bottom = Math.max(H, i + ih);
      const cw = mobile ? 10 : 14;
      const ch = mobile ? 13 : 18;
      const cols = Math.floor((W - 2 * s) / cw);
      const x0 = s + (W - 2 * s - cols * cw) / 2;
      for (const [ya, yb] of [[top, i], [i + ih, bottom]]) {
        if (yb - ya < 0.5) continue;
        d.end += `M${r1(s)} ${r1(ya)}L${r1(W - s)} ${r1(ya)}L${r1(W - s)} ${r1(yb)}L${r1(s)} ${r1(yb)}Z`;
        const ra = Math.floor((Math.max(ya, viewTop) - i) / ch);
        const rb = Math.ceil((Math.min(yb, viewBottom) - i) / ch);
        for (let row = ra; row < rb; row++) {
          const y = i + row * ch + ch * 0.25;
          if (y < ya || y + ch * 0.5 > yb) continue;
          for (let c = 0; c < cols; c++) {
            if (hash(5, row, c, 9) > 0.16) continue;
            d.endLit += `M${r1(x0 + c * cw + cw * 0.29)} ${r1(y)}h${r1(cw * 0.42)}v${r1(ch * 0.5)}h${r1(-cw * 0.42)}Z`;
          }
        }
      }
    }

    for (const layer of this.layers) {
      if (layer.isExt) {
        layer.root.setAttribute('transform', `translate(0 ${r1(this.extH)})`);
        d.end = d.endLit = ''; // the street's far end belongs to the About section only
      }
      for (const key in d) layer.paths[key].setAttribute('d', d[key]);
    }
  }
}

const section = document.querySelector('.s-about');
if (section) new AboutWalls(section);
