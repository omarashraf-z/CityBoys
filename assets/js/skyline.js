/**
 * <a-skyline> — cinematic night-city skyline for the hero (replaces the old <a-waves> lines).
 *
 * Everything is procedural (no images). Two stacked canvases:
 *   .js-back   sky, stars, horizon glow, cursor glow, far + middle building layers
 *   .js-front  the nearest building layers, and the City Boys building in the middle: a
 *              downtown Cairo block with CITY BOYS in lit letters on its roof. Scrolling
 *              zooms into that building.
 * The "City Boys" heading (.js-title) is kept in the page for screen readers and search,
 * but hidden: the name is on the roof.
 *
 * The intro starts when hero.js dispatches "introstart" on this element, with a
 * fallback once the page's intro overlay (.js-intro) is gone.
 */

const CONFIG = {
  // ── Colours ─────────────────────────────────────────────────────────────────
  // The hero uses the site's own two-colour themes, read live from assets/css/style.css:
  //   contrasted theme → cream sky, ink buildings   (like the old wave lines)
  //   orange theme     → orange sky, ink buildings
  // The site's contrast toggle swaps --color-primary, and the hero follows.
  colors: {
    vars: {
      bg: '--color-primary',     // theme background (cream / orange) → sky, lit windows, scroll hint
      ink: '--color-building',   // neutral black #141414 → buildings (full black for the nearest layer), title, stars, antenna lights
      light: '--color-white',    // #fff0eb → horizon glow and cursor light
    },
    // only used if a variable above is missing
    fallback: { bg: '#fff2ed', ink: '#141414', light: '#fff0eb' },
    skyTopInk: 0.06,     // top of the sky: bg darkened this much toward ink
    horizonLift: 0.35,   // horizon: bg lightened this much toward `light`
    farInk: 0.2,         // farthest buildings = bg mixed this far toward ink (nearest = full ink)
    horizonGlow: 0.3,    // strength of the light glow along the horizon
  },

  // ── Layout ──────────────────────────────────────────────────────────────────
  layers: 5,           // depth layers of buildings, back → front
  frontLayers: 2,      // nearest layers drawn in front of the title
  windowLayers: 3,     // nearest layers that have windows
  centerDip: 0.7,      // how far the front layers dip in the centre to frame the title
  title: { vw: 7.5, maxPx: 54, top: 0.42 }, // size: 7.5vw capped at 54px; centre at 42% height
  stars: 16,           // twinkling ✦ stars for a 1440×500 hero (scales with area)
  windowLit: 0.16,     // share of windows that are lit
  flickerShare: 0.004, // share of windows that now and then flicker on/off
  haze: 0.3,           // street-level haze between layers

  // ── Motion ──────────────────────────────────────────────────────────────────
  parallax: 45,        // max px shift of the nearest layer
  parallaxY: 0.3,      // vertical parallax, as a fraction of horizontal
  lerp: 0.05,          // parallax smoothing per frame (at 60fps)
  light: {
    radius: 220,       // px radius of the cursor light
    follow: 0.12,      // how fast the light follows the cursor
    fade: 0.06,        // fade in/out speed when the cursor enters/leaves
    glow: 0.16,        // strength of the soft glow on sky and buildings
    windowBoost: 0.9,  // how much nearby windows brighten (scaled up for nearer layers)
  },
  intro: {
    duration: 1.4,     // seconds per building (easeOutExpo)
    layerStagger: 0.22,// delay between layers, back first
    waveSpread: 0.5,   // centre → edges delay within a layer
    jitter: 0.12,      // random extra delay per building
    titleDelay: 1.8,   // when the title fades/slides in
  },
  // the City Boys building in the middle: a downtown Cairo block with CITY BOYS in lit
  // letters on a steel frame on its roof (the whole skyline follows its style: arched windows,
  // cornices, balconies, mansard roofs, satellite dishes)
  landmark: {
    width: 0.19, min: 170, max: 320,     // building width: share of the hero's width, clamped (px)
    widthMobile: 0.4, minMobile: 130,    // …on phones
    top: 0.45, topMobile: 0.52,          // its cornice, as a share of the hero's height from the top
    cols: 4, colsMobile: 3,              // arched windows per floor
    lit: 0.45,                           // share of lit windows
    balconies: 0.7,                      // share of windows with a balcony, on every other floor
    ac: 0.22,                            // share of windows with an AC unit beside them
    sign: { width: 1.4, widthMobile: 1.6, text: 'CITY BOYS' }, // the rooftop letters: width in building widths
    orange: '#ff5411',                   // Street Orange: the letters
    laundry: ['#ff5411', '#ffbd10', '#f2eee6', '#72220c'], // clothes on the lines (brand palette)
    lightDelay: 0.05,                    // after the building has risen, the letters light up one by one…
    lightStep: 0.12,                     // …this many seconds apart
    fill: 1.15,                          // when scrolled away, the building is this many screens wide
    ease: 1.6,                           // >1: the dive starts gently, so the sign stays in view a little longer
  },
  scroll: {
    zoom: 2,           // extra scale of the nearest layer once the hero has scrolled away (1 + 2 = 3×)
    fadeBack: 0.9,     // how much the far layers fade into the sky while zooming in
  },
  maxDpr: 2,
  seed: 1337,          // same seed → same skyline every visit
};

// ── helpers ───────────────────────────────────────────────────────────────────
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgba = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
const BLACK = [0, 0, 0];
const TAU = Math.PI * 2;

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseColor(str) {
  str = (str || '').trim();
  let m = str.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length < 6) h = h.split('').map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  }
  m = str.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    if (p.length >= 3) return p.slice(0, 3);
  }
  return null;
}

/** Reads the site's colour variables and derives the whole hero palette from them. */
function readPalette() {
  const C = CONFIG.colors;
  const cs = getComputedStyle(document.documentElement);
  const base = {};
  for (const k in C.vars) base[k] = parseColor(cs.getPropertyValue(C.vars[k])) || parseColor(C.fallback[k]);
  const { bg, ink, light } = base;

  const n = CONFIG.layers;
  const buildings = Array.from({ length: n }, (_, i) => {
    const t = n > 1 ? i / (n - 1) : 1; // 0 = farthest (hazy, close to the sky), 1 = nearest (full ink)
    return mix(bg, ink, lerp(C.farInk, 1, Math.pow(t, 1.2)));
  });

  return {
    key: JSON.stringify(base),
    skyTop: mix(bg, ink, C.skyTopInk),
    skyHorizon: mix(bg, light, C.horizonLift),
    buildings,
    window: bg,          // lit windows read as cut-outs in the theme colour
    windowHot: light,    // brightest windows / cursor-lit windows
    glow: light,         // horizon glow + cursor light
    beacon: ink,         // antenna lights
    star: ink,
    text: ink,
    halo: bg,            // soft halo behind the title so it separates from the buildings
    scroll: bg,          // scroll hint sits over the ink front layer
  };
}

/**
 * Adds a window with a round top to the current path: x, y = top left, w × h including the arch.
 * Left open on purpose: fill() closes each shape anyway, and closePath() on a path holding
 * thousands of windows gets slower with every window added (it made the scroll zoom crawl).
 */
function archWin(ctx, x, y, w, h) {
  const r = w / 2;
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
}

// ── element ───────────────────────────────────────────────────────────────────
class Skyline extends HTMLElement {
  connectedCallback() {
    this.back = this.querySelector('.js-back');
    this.front = this.querySelector('.js-front');
    this.bctx = this.back.getContext('2d');
    this.fctx = this.front.getContext('2d');

    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.pointer = { x: 0, y: 0, cx: 0, cy: 0, inside: false, lastTouch: -1e9 };
    this.par = { x: 0, y: 0 };
    this.light = { x: 0, y: 0, i: 0, set: false };
    this.time = 0;
    this.scrollP = 0; // 0 = hero at rest, 1 = scrolled away
    this.zoomP = 0;
    this.started = false;
    this.introDone = false;
    this.titleIn = false;
    this.visible = true;
    this.W = 0;
    this.H = 0;
    this.raf = 0;

    this.style.setProperty('--skyline-title-size', `min(${CONFIG.title.vw}vw, ${CONFIG.title.maxPx}px)`);
    this.style.setProperty('--skyline-title-top', `${CONFIG.title.top * 100}%`);

    this.frame = this.frame.bind(this);
    this.onMouseMove = this.onMouseMove.bind(this);
    this.onMouseOut = this.onMouseOut.bind(this);
    this.onTouch = this.onTouch.bind(this);
    this.onTouchEnd = this.onTouchEnd.bind(this);
    this.onScroll = this.onScroll.bind(this);
    this.onVisibility = this.onVisibility.bind(this);
    this.onMotionPref = this.onMotionPref.bind(this);

    this.palette = readPalette();
    this.applyCssColors();
    this.resize();
    document.fonts?.load('900 40px "Inter Tight"').then(() => this.draw(), () => {});
    this.bindEvents();
    this.waitForIntro();
  }

  disconnectedCallback() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    clearTimeout(this.introTimer);
    clearTimeout(this.resizeTimer);
    this.ro?.disconnect();
    this.io?.disconnect();
    this.mo?.disconnect();
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mouseout', this.onMouseOut);
    window.removeEventListener('scroll', this.onScroll);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.reduced.removeEventListener?.('change', this.onMotionPref);
  }

  // ── setup ───────────────────────────────────────────────────────────────────
  bindEvents() {
    window.addEventListener('mousemove', this.onMouseMove, { passive: true });
    document.addEventListener('mouseout', this.onMouseOut);
    window.addEventListener('scroll', this.onScroll, { passive: true });
    this.addEventListener('touchstart', this.onTouch, { passive: true });
    this.addEventListener('touchmove', this.onTouch, { passive: true });
    this.addEventListener('touchend', this.onTouchEnd, { passive: true });
    this.addEventListener('touchcancel', this.onTouchEnd, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibility);
    this.reduced.addEventListener?.('change', this.onMotionPref);

    this.ro = new ResizeObserver(() => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => this.resize(), 120);
    });
    this.ro.observe(this);

    // pause when the hero is off-screen
    this.io = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.visible ? this.play() : this.stop();
    });
    this.io.observe(this);

    // the site's contrast toggle changes classes on <html>: follow the theme
    this.mo = new MutationObserver(() => {
      const p = readPalette();
      if (p.key === this.palette.key) return;
      this.palette = p;
      this.applyCssColors();
      this.bake();
      this.draw();
    });
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  }

  applyCssColors() {
    const p = this.palette;
    this.style.setProperty('--skyline-sky', rgba(p.skyTop));
    this.style.setProperty('--skyline-text', rgba(p.text));
    this.style.setProperty('--skyline-halo', rgba(p.halo, 0.9));
    this.style.setProperty('--skyline-scroll', rgba(p.scroll));
  }

  waitForIntro() {
    if (this.reduced.matches) return this.skipIntro();
    this.addEventListener('introstart', () => this.startIntro(), { once: true });
    // fallback: start once the page's intro overlay is gone and the hero is shown
    const check = () => {
      if (this.started) return;
      const hero = this.closest('.s-hero') || this;
      if (!document.querySelector('.js-intro') && getComputedStyle(hero).opacity !== '0') this.startIntro();
      else this.introTimer = setTimeout(check, 250);
    };
    this.introTimer = setTimeout(check, 1500);
  }

  startIntro() {
    if (this.started) return;
    clearTimeout(this.introTimer);
    this.started = true;
    this.time = 0;
    this.play();
  }

  skipIntro() {
    clearTimeout(this.introTimer);
    this.started = true;
    this.introDone = true;
    this.time = this.introEnd || 10;
    this.titleIn = true;
    this.classList.add('is-title-in', 'is-scroll-in');
    this.stop();
    this.draw();
  }

  onMotionPref() {
    if (this.reduced.matches) {
      this.par.x = this.par.y = 0;
      this.light.i = 0;
      this.skipIntro();
    } else {
      this.play();
    }
  }

  // ── geometry ────────────────────────────────────────────────────────────────
  resize() {
    const W = this.clientWidth;
    const H = this.clientHeight;
    if (!W || !H) return;
    this.W = W;
    this.H = H;
    this.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr);
    for (const c of [this.back, this.front]) {
      c.width = Math.round(W * this.dpr);
      c.height = Math.round(H * this.dpr);
    }
    this.docTop = this.getBoundingClientRect().top + window.scrollY;
    this.build();
    this.bake();
    this.draw();
  }

  /** Generates stars and buildings. Seeded, so the skyline is the same on every visit. */
  build() {
    const { W, H } = this;
    const rnd = mulberry32(CONFIG.seed);
    const n = CONFIG.layers;
    const s = clamp(W / 1440, 0.55, 1.25); // size scale
    this.scale = s;
    this.PAD = CONFIG.parallax + 24; // horizontal overscan so parallax never shows an edge
    this.PADY = Math.ceil(CONFIG.parallax * CONFIG.parallaxY + 24);
    this.lightR = CONFIG.light.radius * clamp(s, 0.7, 1.2);
    const { PAD, PADY } = this;
    const bottom = H + PADY;
    const dipWidth = Math.max(W * 0.24, 160);
    const I = CONFIG.intro;

    this.layers = [];
    this.introEnd = 0;

    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 1; // 0 = far, 1 = near
      const winIdx = i - (n - CONFIG.windowLayers);
      const layer = {
        t,
        depth: Math.pow((i + 1) / n, 1.6),
        front: i >= n - CONFIG.frontLayers,
        lightStrength: winIdx >= 0 ? Math.pow((winIdx + 1) / CONFIG.windowLayers, 1.2) : 0,
        buildings: [],
        flickers: [],
        win: null,
      };

      // window size for this layer
      const wt = CONFIG.windowLayers > 1 ? winIdx / (CONFIG.windowLayers - 1) : 1;
      const ww = lerp(2, 4.4, clamp(wt, 0, 1)) * Math.max(s, 0.75);
      const wh = ww * 1.7;   // tall arched windows, like downtown Cairo
      const cw = ww * 2.15;
      const ch = wh * 1.75;

      const wrnd = mulberry32(CONFIG.seed + 101 + i);
      const crnd = mulberry32(CONFIG.seed + 404 + i); // Cairo rooftop details
      let x = -PAD;
      while (x < W + PAD) {
        let w = Math.round(lerp(lerp(18, 60, t), lerp(48, 140, t), rnd()) * s);
        w = Math.min(w, Math.ceil(W + PAD - x));
        if (w < 4) break;
        const cx = x + w / 2;

        // height: random, occasional tower, front layers dip around the title
        const dip = 1 - CONFIG.centerDip * t * t * Math.exp(-Math.pow((cx - W / 2) / dipWidth, 2));
        let hf = lerp(lerp(0.34, 0.2, t), lerp(0.66, 0.6, t), Math.pow(rnd(), 1.3));
        if (rnd() < 0.07) hf *= 1.25;
        const h = Math.max(hf * dip * H, 12 * s);
        const top = Math.round(H - h);

        const b = { x0: x, x1: x + w, rects: [{ x, y: top, w, h: bottom - top }], grids: [], antenna: null };

        // stepped top
        let bx = x, bw = w, by = top;
        if (rnd() < lerp(0.3, 0.45, t) && h > 40 * s) {
          const steps = rnd() < 0.4 ? 2 : 1;
          for (let k = 0; k < steps; k++) {
            const nw = Math.max(4, Math.round(bw * lerp(0.5, 0.78, rnd())));
            const nh = Math.round(lerp(0.04, 0.1, rnd()) * H);
            const nx = Math.round(bx + (bw - nw) * (rnd() < 0.6 ? 0.5 : rnd()));
            const ny = by - nh;
            b.rects.push({ x: nx, y: ny, w: nw, h: nh + 1 });
            bx = nx; bw = nw; by = ny;
          }
        }

        // downtown Cairo rooftops: a mansard roof on some flat tops, satellite dishes on others
        if (i > 0 && b.rects.length === 1 && crnd() < 0.38 && w > 22 * s) {
          const mh = Math.round(clamp(w * 0.2, 5 * s, 24 * s));
          const inset = Math.round(w * 0.14);
          b.roof = { x, w, y: top, h: mh, inset };
          bx = x + inset; bw = w - inset * 2; by = top - mh;
        }
        if (i > 0 && crnd() < 0.28 && bw > 14 * s) {
          const r = lerp(2.2, 4.2, t) * Math.max(s, 0.8);
          b.dish = { x: Math.round(bx + bw * lerp(0.2, 0.8, crnd())), y: by - r * 0.9, r };
        }

        // antenna with a slow blinking light
        if (i > 0 && rnd() < (h > 0.42 * H ? 0.35 : 0.08)) {
          const aw = Math.max(1, Math.round(1.2 * s * lerp(0.8, 1.4, t)));
          const ah = Math.round(lerp(10, 38, rnd()) * s * lerp(0.7, 1.2, t));
          const ax = Math.round(bx + bw * lerp(0.3, 0.7, rnd()));
          b.antenna = {
            x: ax, y: by - ah, w: aw, h: ah + 1,
            r: lerp(0.9, 1.8, t) * Math.max(s, 0.8),
            period: lerp(2.4, 4.8, rnd()),
            phase: rnd() * TAU,
          };
          by -= ah;
        }

        // windows (nearer layers only)
        if (winIdx >= 0) {
          const bLit = rnd() < 0.25 ? rnd() * 0.3 : lerp(0.6, 1.6, rnd());
          for (const r of b.rects) {
            const cols = Math.floor((r.w - 2 * ww + (cw - ww)) / cw);
            if (cols < 1) continue;
            const gx = r.x + (r.w - (cols * cw - (cw - ww))) / 2;
            const gy = r.y + wh * 1.3;
            const rows = Math.floor((Math.min(r.y + r.h, bottom) - gy) / ch);
            if (rows < 1) continue;
            const state = new Uint8Array(cols * rows); // 0 dark, 1 lit, 2 flicker
            const alpha = new Float32Array(cols * rows);
            const hot = new Uint8Array(cols * rows);
            for (let k = 0; k < alpha.length; k++) {
              alpha[k] = lerp(0.5, 0.95, wrnd());
              hot[k] = wrnd() < 0.25 ? 1 : 0;
            }
            for (let row = 0; row < rows; row++) {
              const rowLit = rnd() < 0.15 ? 2.5 : lerp(0.5, 1.2, rnd());
              const p = CONFIG.windowLit * bLit * rowLit;
              for (let c = 0; c < cols; c++) {
                const v = rnd();
                state[row * cols + c] = v < p ? 1 : rnd() < CONFIG.flickerShare ? 2 : 0;
              }
            }
            b.grids.push({ x: gx, y: gy, cols, rows, cw, ch, ww, wh, state, alpha, hot });
          }
        }

        // intro: rise from below, back layers first, centre outwards
        b.top = by;
        b.drop = H - by + 6;
        b.delay = i * I.layerStagger + (Math.abs(cx - W / 2) / (W / 2)) * I.waveSpread + rnd() * I.jitter;
        this.introEnd = Math.max(this.introEnd, b.delay + I.duration);

        layer.buildings.push(b);
        x += w + (rnd() < 0.3 ? Math.round(rnd() * lerp(4, 18, t) * s) : 0);
      }

      // flicker candidates (drawn live, baked as dark)
      for (const b of layer.buildings) {
        for (const g of b.grids) {
          g.state.forEach((v, k) => {
            if (v !== 2) return;
            layer.flickers.push({
              x: g.x + (k % g.cols) * g.cw, y: g.y + Math.floor(k / g.cols) * g.ch, w: g.ww, h: g.wh,
              a: lerp(0.6, 0.95, rnd()), target: 0, vis: 0, flick: 0, ft: 0,
              timer: lerp(1, 30, rnd()),
            });
          });
        }
      }
      this.layers.push(layer);
    }

    this.buildLandmark(rnd);

    // stars
    const count = Math.min(220, Math.round((CONFIG.stars * W * H) / (1440 * 500)));
    this.stars = Array.from({ length: count }, () => ({
      x: rnd() * W,
      y: lerp(0.04, 0.5, Math.pow(rnd(), 1.4)) * H,
      r: lerp(2, 5.5, rnd() * rnd()) * Math.max(s, 0.8),
      a: lerp(0.45, 0.9, rnd()),
      sp: lerp(0.6, 2.2, rnd()),
      ph: rnd() * TAU,
    }));
  }

  /** The City Boys building: a downtown Cairo block in the middle of the skyline, letters on its roof. */
  buildLandmark(rnd) {
    const { W, H, PADY } = this;
    const L = CONFIG.landmark;
    const mobile = W <= 767;
    const w = Math.round(mobile ? Math.max(W * L.widthMobile, L.minMobile) : clamp(W * L.width, L.min, L.max));
    const x = Math.round(W / 2 - w / 2);
    const top = Math.round(H * (mobile ? L.topMobile : L.top));
    const cols = mobile ? L.colsMobile : L.cols;
    const r = mulberry32(CONFIG.seed + 777);

    // mansard roof with dormers, above the cornice
    const mh = w * 0.16;
    const mansard = { y: top - mh, h: mh, inset: w * 0.07 };
    const dormers = [];
    const nd = mobile ? 2 : 3;
    for (let i = 0; i < nd; i++) {
      const dw = w * 0.09;
      dormers.push({ x: x + w * (0.5 + (i - (nd - 1) / 2) * (mobile ? 0.3 : 0.26)) - dw / 2, y: top - mh * 0.72, w: dw, h: mh * 0.5, lit: r() < 0.5 });
    }

    // floors of arched windows, every other floor with balconies; AC units, dishes, laundry
    const fh = w * (mobile ? 0.26 : 0.21);
    const ww = w * (mobile ? 0.17 : 0.13);
    const wh = fh * 0.62;
    const gapX = (w - cols * ww) / (cols + 1);
    const y0 = top + w * 0.06;
    const floors = Math.ceil((H + PADY - y0) / fh);
    const wins = [], balconies = [], acs = [], lines = [], dishes = [];
    for (let f = 0; f < floors; f++) {
      const fy = y0 + f * fh;
      for (let c = 0; c < cols; c++) {
        const wx = x + gapX + c * (ww + gapX);
        const wy = fy + fh * 0.18;
        wins.push({ x: wx, y: wy, lit: r() < L.lit, hot: r() < 0.3, a: lerp(0.72, 0.95, r()) });
        if (f % 2 === 1 && r() < L.balconies) balconies.push({ x: wx - ww * 0.22, y: wy + wh, w: ww * 1.44, rail: fh * 0.17 });
        if (c < cols - 1 && r() < L.ac) acs.push({ x: wx + ww + gapX * 0.16, y: wy + wh * 0.5, w: Math.min(gapX * 0.68, ww * 0.5), h: ww * 0.34 });
      }
      // a laundry line between two windows on some floors, clothes in the brand colours
      if (f > 0 && f % 3 === 1) {
        const c = Math.floor(r() * (cols - 1));
        const ax = x + gapX + c * (ww + gapX) + ww, bx = ax + gapX;
        const ly = fy + fh * 0.18 + wh * 0.3;
        const clothes = [];
        for (let k = 0; k < 3; k++) clothes.push({ t: 0.2 + k * 0.3, c: L.laundry[Math.floor(r() * L.laundry.length)], tee: r() < 0.5 });
        lines.push({ ax: ax - ww * 0.9, bx: bx + ww * 0.9, y: ly, sag: fh * 0.08, clothes });
      }
    }
    // satellite dishes on the roof and on a couple of balconies
    dishes.push({ x: x + w * 0.1, y: mansard.y + mh * 0.3, s: ww * 0.32 }, { x: x + w * 0.9, y: mansard.y + mh * 0.38, s: ww * 0.28 });
    for (const b of balconies.slice(1, 3)) dishes.push({ x: b.x + b.w * 0.85, y: b.y - b.rail * 0.9, s: ww * 0.26 });

    // the rooftop letters: one dark panel per letter, on a steel frame
    const text = L.sign.text;
    const sw = w * (mobile ? L.sign.widthMobile : L.sign.width);
    const nLetters = text.replace(/ /g, '').length;
    const units = nLetters + (text.length - nLetters) * 0.6 + (text.length - 1) * 0.12;
    const pw = sw / units, ph = pw * 1.3, gap = pw * 0.12;
    const frameH = ph * 0.55;
    const sy = mansard.y - frameH - ph;
    const panels = [];
    let px = W / 2 - sw / 2, li = 0;
    for (const ch of text) {
      if (ch === ' ') { px += pw * 0.6 + gap; continue; }
      panels.push({ ch, x: px, y: sy, i: li++ });
      px += pw + gap;
    }

    const delay = (CONFIG.layers - 1) * CONFIG.intro.layerStagger + 0.12 + rnd() * 0.05;
    this.landmark = {
      x, w, top, fh, ww, wh, wins, balconies, acs, lines, dishes, mansard, dormers,
      sign: { x: W / 2 - sw / 2, y: sy, w: sw, pw, ph, frameH, panels },
      // rises with the front layer in the intro, then the letters light up one by one
      drop: H - sy + 8,
      delay,
      lightAt: delay + CONFIG.intro.duration * 0.7 + L.lightDelay,
    };
    this.introEnd = Math.max(this.introEnd, this.landmark.delay + CONFIG.intro.duration);
  }

  /** Pre-renders each window layer to an offscreen canvas, and builds the gradients. */
  bake() {
    if (!this.W) return;
    const { W, H, PAD, PADY, dpr, palette: p } = this;

    this.layers.forEach((layer, i) => {
      if (!layer.buildings.some(b => b.grids.length)) { layer.win = null; return; }
      const c = layer.win || document.createElement('canvas');
      c.width = Math.round((W + 2 * PAD) * dpr);
      c.height = Math.round((H + PADY) * dpr);
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, PAD * dpr, 0);
      ctx.clearRect(-PAD, 0, W + 2 * PAD, H + PADY);
      const dark = rgba(mix(p.buildings[i], p.window, 0.08));
      layer.darkWin = dark;
      layer.ledge = rgba(mix(p.buildings[i], p.window, 0.16));
      for (const b of layer.buildings) {
        for (const g of b.grids) {
          this.drawLedges(ctx, g, 0, 0, layer);
          for (let k = 0; k < g.state.length; k++) {
            const x = g.x + (k % g.cols) * g.cw;
            const y = g.y + Math.floor(k / g.cols) * g.ch;
            if (g.state[k] === 1) {
              ctx.fillStyle = rgba(g.hot[k] ? p.windowHot : p.window, g.alpha[k]);
            } else {
              ctx.fillStyle = dark;
            }
            ctx.beginPath();
            archWin(ctx, x, y, g.ww, g.wh);
            ctx.fill();
          }
        }
      }
      layer.win = c;
    });
    this.layers.forEach((layer, i) => { layer.color = rgba(p.buildings[i]); });

    const b = this.bctx;
    const f = this.fctx;
    const sky = b.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, rgba(p.skyTop));
    sky.addColorStop(0.55, rgba(mix(p.skyTop, p.skyHorizon, 0.35)));
    sky.addColorStop(1, rgba(p.skyHorizon));
    this.skyGrad = sky;

    const g = CONFIG.colors.horizonGlow;
    const glow = b.createLinearGradient(0, H, 0, H * 0.45);
    glow.addColorStop(0, rgba(p.glow, g));
    glow.addColorStop(1, rgba(p.glow, 0));
    this.glowGrad = glow;

    const rad = b.createRadialGradient(0, 0, 0, 0, 0, 1);
    rad.addColorStop(0, rgba(p.glow, g * 0.75));
    rad.addColorStop(1, rgba(p.glow, 0));
    this.glowRad = rad;

    const haze = (ctx) => {
      const gr = ctx.createLinearGradient(0, H, 0, H * 0.45);
      gr.addColorStop(0, rgba(p.skyHorizon, 1));
      gr.addColorStop(1, rgba(p.skyHorizon, 0));
      return gr;
    };
    this.hazeBack = haze(b);
    this.hazeFront = haze(f);
  }

  // ── input ───────────────────────────────────────────────────────────────────
  setPointer(cx, cy) {
    const r = this.getBoundingClientRect();
    const pt = this.pointer;
    pt.cx = cx;
    pt.cy = cy;
    pt.x = cx - r.left;
    pt.y = cy - r.top;
    pt.inside = pt.x >= 0 && pt.y >= 0 && pt.x <= r.width && pt.y <= r.height;
  }

  onMouseMove(e) {
    if (performance.now() - this.pointer.lastTouch < 800) return; // ignore emulated mouse after touch
    this.setPointer(e.clientX, e.clientY);
  }

  onMouseOut(e) {
    if (!e.relatedTarget) this.pointer.inside = false; // left the window
  }

  onScroll() {
    if (this.pointer.inside || this.pointer.cx) this.setPointer(this.pointer.cx, this.pointer.cy);
  }

  onTouch(e) {
    const t = e.touches[0];
    if (!t) return;
    this.pointer.lastTouch = performance.now();
    this.setPointer(t.clientX, t.clientY);
  }

  onTouchEnd() {
    this.pointer.lastTouch = performance.now();
    this.pointer.inside = false;
  }

  onVisibility() {
    document.hidden ? this.stop() : this.play();
  }

  // ── loop ────────────────────────────────────────────────────────────────────
  shouldRun() {
    return this.isConnected && this.started && this.visible && !document.hidden && !this.reduced.matches && this.W > 0;
  }

  play() {
    if (this.raf || !this.shouldRun()) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  frame(now) {
    this.raf = 0;
    if (!this.shouldRun()) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0;
    this.last = now;
    this.time += dt;
    this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  }

  update(dt) {
    const f60 = dt * 60;
    const k = x => 1 - Math.pow(1 - x, f60); // frame-rate independent lerp factor
    const { pointer: pt, par, light } = this;
    const active = this.introDone && pt.inside;

    // parallax
    const tx = active ? clamp((pt.x / this.W - 0.5) * 2, -1, 1) : 0;
    const ty = active ? clamp((pt.y / this.H - 0.5) * 2, -1, 1) : 0;
    par.x += (tx - par.x) * k(CONFIG.lerp);
    par.y += (ty - par.y) * k(CONFIG.lerp);

    // cursor light
    if (active) {
      if (!light.set) { light.x = pt.x; light.y = pt.y; light.set = true; }
      light.x += (pt.x - light.x) * k(CONFIG.light.follow);
      light.y += (pt.y - light.y) * k(CONFIG.light.follow);
    }
    light.i += ((active ? 1 : 0) - light.i) * k(CONFIG.light.fade);
    if (!active && light.i < 0.002) { light.i = 0; light.set = false; }

    // scroll: zoom into the city as the hero scrolls away
    const sp = this.reduced.matches ? 0 : clamp(window.scrollY / Math.max(1, this.docTop + this.H), 0, 1);
    if (sp !== this.scrollP) {
      this.scrollP = sp;
      // also drives the dark rising from the bottom as the hero leaves (.a-skyline__dusk in style.css)
      this.style.setProperty('--skyline-p', sp.toFixed(4));
    }
    this.zoomP = sp * sp * (3 - 2 * sp);

    // intro milestones
    if (!this.titleIn && this.time >= CONFIG.intro.titleDelay) {
      this.titleIn = true;
      this.classList.add('is-title-in');
    }
    if (!this.introDone && this.time >= this.introEnd) {
      this.introDone = true;
      this.classList.add('is-scroll-in');
    }

    // flickering windows
    if (this.introDone) {
      for (const layer of this.layers) {
        for (const w of layer.flickers) {
          w.timer -= dt;
          if (w.timer <= 0) {
            w.target = w.target ? 0 : 1;
            w.timer = w.target ? lerp(6, 20, Math.random()) : lerp(8, 40, Math.random());
            w.flick = lerp(0.35, 0.9, Math.random());
          }
          if (w.flick > 0) {
            w.flick -= dt;
            w.ft -= dt;
            if (w.ft <= 0) {
              w.ft = 0.04 + Math.random() * 0.09;
              w.vis = Math.random() < 0.55 ? w.target : 1 - w.target;
            }
            if (w.flick <= 0) w.vis = w.target;
          }
        }
      }
    }
  }

  rise(b) {
    if (this.introDone) return 0;
    const p = clamp((this.time - b.delay) / CONFIG.intro.duration, 0, 1);
    return (1 - easeOutExpo(p)) * b.drop;
  }

  // ── drawing ─────────────────────────────────────────────────────────────────
  draw() {
    if (!this.W || !this.layers) return;
    const { W, H, dpr, bctx: b, fctx: f, palette: p, light } = this;
    const T = this.time;

    for (const ctx of [b, f]) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    f.clearRect(0, 0, W, H);

    // sky + horizon glow
    b.fillStyle = this.skyGrad;
    b.fillRect(0, 0, W, H);
    b.fillStyle = this.glowGrad;
    b.fillRect(0, 0, W, H);
    b.save();
    b.translate(W / 2, H * 1.02);
    b.scale(Math.max(W * 0.55, H), H * 0.6);
    b.fillStyle = this.glowRad;
    b.fillRect(-1, -1, 2, 2);
    b.restore();

    // stars
    const starFade = (this.introDone ? 1 : clamp(T / 2, 0, 1)) * (1 - this.zoomP);
    if (starFade > 0) {
      const sx = -this.par.x * CONFIG.parallax * 0.04;
      const sy = -this.par.y * CONFIG.parallax * CONFIG.parallaxY * 0.04;
      b.fillStyle = rgba(p.star);
      const still = this.reduced.matches;
      for (const s of this.stars) {
        const tw = still ? 0.8 : 0.5 + 0.5 * Math.sin(T * s.sp + s.ph);
        const r = s.r * (0.45 + 0.55 * tw);
        const x = s.x + sx, y = s.y + sy, k = r * 0.18;
        b.globalAlpha = s.a * (0.5 + 0.5 * tw) * starFade;
        b.beginPath(); // 4-point star, like the ✦ in the site's title
        b.moveTo(x, y - r); b.lineTo(x + k, y - k); b.lineTo(x + r, y); b.lineTo(x + k, y + k);
        b.lineTo(x, y + r); b.lineTo(x - k, y + k); b.lineTo(x - r, y); b.lineTo(x - k, y - k);
        b.closePath();
        b.fill();
      }
      b.globalAlpha = 1;
    }

    // building layers, back → front. While the hero scrolls away the camera dives into the
    // city: every layer scales up from the bottom centre (nearer layers more), so the
    // buildings grow upward and spread out, and the far layers fade into the sky.
    const n = this.layers.length;
    const z = this.zoomP;
    let glowDone = false;
    this.layers.forEach((layer, i) => {
      const ctx = layer.front ? f : b;
      if (layer.front && !glowDone) { this.drawCursorGlow(b); glowDone = true; }
      const s = 1 + z * CONFIG.scroll.zoom * Math.pow(layer.depth, 1.1);
      const A = 1 - z * CONFIG.scroll.fadeBack * Math.pow(1 - layer.t, 0.8);
      if (A > 0.003) {
        ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (W / 2) * (1 - s), dpr * H * (1 - s));
        this.drawLayer(ctx, layer, s, A);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      if (i < n - 1 && CONFIG.haze > 0) {
        ctx.globalAlpha = CONFIG.haze * (1 - layer.t);
        ctx.globalCompositeOperation = layer.front ? 'source-atop' : 'source-over';
        ctx.fillStyle = layer.front ? this.hazeFront : this.hazeBack;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    });
    if (!glowDone) this.drawCursorGlow(b);

    // the City Boys building: scrolling dives into it until its facade fills the screen
    this.drawLandmark(f);

    // faint cursor light on the faces of the front buildings
    if (light.i > 0.01) {
      const r = this.lightR * 1.6;
      const g = f.createRadialGradient(light.x, light.y, 0, light.x, light.y, r);
      g.addColorStop(0, rgba(p.glow, CONFIG.light.glow * 0.9 * light.i));
      g.addColorStop(1, rgba(p.glow, 0));
      f.globalCompositeOperation = 'source-atop';
      f.fillStyle = g;
      f.fillRect(light.x - r, light.y - r, r * 2, r * 2);
      f.globalCompositeOperation = 'source-over';
    }
  }

  drawLandmark(ctx) {
    const m = this.landmark;
    if (!m) return;
    const { W, H, dpr, palette: p } = this;
    const L = CONFIG.landmark;
    const T = this.time;
    const still = this.reduced.matches;
    const r = this.rise(m);
    if (r >= m.drop) return;
    const z = this.zoomP;
    const s = 1 + Math.pow(z, L.ease) * Math.max(CONFIG.scroll.zoom, (W * L.fill) / m.w - 1);
    const ox = -this.par.x * CONFIG.parallax;
    const oy = -this.par.y * CONFIG.parallax * CONFIG.parallaxY + r;
    ctx.save();
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (W / 2) * (1 - s), dpr * H * (1 - s));
    ctx.translate(ox, oy);
    const inkC = p.buildings[p.buildings.length - 1];
    const ink = rgba(inkC);
    const line = rgba(p.window, 0.2);      // cornices, railings, edges catching the light
    const lineSoft = rgba(p.window, 0.1);
    const metal = rgba(mix(inkC, p.window, 0.2)); // AC units, dishes
    const dark = rgba(mix(inkC, p.window, 0.08));
    const bottom = H + this.PADY + 2;
    const { x, w, top } = m;
    const lw = Math.max(0.8, w * 0.005);

    // ── rooftop letters on their steel frame ──
    const S = m.sign;
    const frameTop = S.y + S.ph, frameBot = m.mansard.y + m.mansard.h * 0.3;
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1, S.pw * 0.07);
    ctx.beginPath();
    ctx.moveTo(S.x, frameTop); ctx.lineTo(S.x + S.w, frameTop);
    ctx.moveTo(S.x + S.pw * 0.5, frameBot); ctx.lineTo(S.x + S.w - S.pw * 0.5, frameBot);
    const posts = 5;
    for (let i = 0; i <= posts; i++) {
      const px = S.x + S.pw * 0.5 + ((S.w - S.pw) * i) / posts;
      ctx.moveTo(px, frameTop); ctx.lineTo(px, frameBot);
      if (i < posts) {
        const nx = S.x + S.pw * 0.5 + ((S.w - S.pw) * (i + 1)) / posts;
        ctx.moveTo(px, frameTop); ctx.lineTo(nx, frameBot);
        ctx.moveTo(nx, frameTop); ctx.lineTo(px, frameBot);
      }
    }
    ctx.stroke();
    // which letters are lit: one by one after the intro
    const litUpTo = still || this.introDone && T > m.lightAt + 3 ? 99 : Math.floor((T - m.lightAt) / L.lightStep);
    const orange = parseColor(L.orange);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const size = S.ph * 0.7;
    ctx.font = `900 ${size}px "Inter Tight", "Arial Black", sans-serif`;
    for (const pnl of S.panels) {
      const on = pnl.i <= litUpTo;
      // a faint orange glow behind a lit letter
      if (on) {
        const gx = pnl.x + S.pw / 2, gy = pnl.y + S.ph / 2, gr = S.ph * 0.9;
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
        g.addColorStop(0, rgba(orange, 0.16));
        g.addColorStop(1, rgba(orange, 0));
        ctx.fillStyle = g;
        ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      }
      ctx.fillStyle = ink;
      ctx.fillRect(pnl.x, pnl.y, S.pw, S.ph);
      ctx.strokeStyle = line;
      ctx.lineWidth = lw;
      ctx.strokeRect(pnl.x, pnl.y, S.pw, S.ph);
      ctx.fillStyle = on ? L.orange : rgba(mix(inkC, orange, 0.35));
      ctx.fillText(pnl.ch, pnl.x + S.pw / 2, pnl.y + S.ph / 2 + size * 0.36);
    }

    // ── mansard roof with dormers ──
    const M = m.mansard;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(x + M.inset, M.y); ctx.lineTo(x + w - M.inset, M.y);
    ctx.lineTo(x + w + w * 0.02, top); ctx.lineTo(x - w * 0.02, top);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = lineSoft;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let i = 1; i < 4; i++) { const yy = M.y + (M.h * i) / 4, k = i / 4; ctx.moveTo(x + M.inset * (1 - k) - w * 0.02 * k, yy); ctx.lineTo(x + w - M.inset * (1 - k) + w * 0.02 * k, yy); }
    ctx.stroke();
    for (const d of m.dormers) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(d.x - d.w * 0.25, d.y + d.h * 0.1); ctx.lineTo(d.x + d.w / 2, d.y - d.h * 0.45); ctx.lineTo(d.x + d.w * 1.25, d.y + d.h * 0.1);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = line; ctx.stroke();
      ctx.fillStyle = d.lit ? rgba(p.window, 0.85) : dark;
      this.archPath(ctx, d.x, d.y, d.w, d.h);
      ctx.fill();
    }

    // ── the facade ──
    ctx.fillStyle = ink;
    ctx.fillRect(x, top, w, bottom - top);
    // cornice with dentils, floor bands, pilasters
    ctx.fillStyle = ink;
    ctx.fillRect(x - w * 0.03, top - w * 0.012, w * 1.06, w * 0.04);
    ctx.strokeStyle = line;
    ctx.lineWidth = lw;
    ctx.strokeRect(x - w * 0.03, top - w * 0.012, w * 1.06, w * 0.04);
    ctx.beginPath();
    for (let dx = x - w * 0.02; dx < x + w * 1.02; dx += w * 0.025) { ctx.moveTo(dx, top + w * 0.028); ctx.lineTo(dx, top + w * 0.04); }
    ctx.moveTo(x + w * 0.035, top + w * 0.03); ctx.lineTo(x + w * 0.035, bottom);
    ctx.moveTo(x + w * 0.965, top + w * 0.03); ctx.lineTo(x + w * 0.965, bottom);
    for (let f = 1; ; f++) {
      const fy = top + w * 0.06 + f * m.fh - m.fh * 0.02;
      if (fy > bottom) break;
      ctx.moveTo(x + w * 0.035, fy); ctx.lineTo(x + w * 0.965, fy);
    }
    ctx.stroke();

    // arched windows with a keystone
    for (const wi of m.wins) {
      if (wi.y > bottom) break;
      ctx.fillStyle = wi.lit ? rgba(wi.hot ? p.windowHot : p.window, wi.a) : dark;
      this.archPath(ctx, wi.x, wi.y, m.ww, m.wh);
      ctx.fill();
      ctx.strokeStyle = line;
      ctx.lineWidth = lw;
      ctx.stroke();
      // window bars: a cross, the arch's centre line
      ctx.strokeStyle = wi.lit ? rgba(inkC, 0.45) : lineSoft;
      ctx.beginPath();
      ctx.moveTo(wi.x + m.ww / 2, wi.y + m.ww * 0.2); ctx.lineTo(wi.x + m.ww / 2, wi.y + m.wh);
      ctx.moveTo(wi.x, wi.y + m.ww / 2 + (m.wh - m.ww / 2) * 0.35); ctx.lineTo(wi.x + m.ww, wi.y + m.ww / 2 + (m.wh - m.ww / 2) * 0.35);
      ctx.stroke();
      ctx.fillStyle = line;
      ctx.fillRect(wi.x + m.ww * 0.42, wi.y - m.ww * 0.08, m.ww * 0.16, m.ww * 0.14);
    }

    // AC units beside some windows
    for (const a of m.acs) {
      if (a.y > bottom) break;
      ctx.fillStyle = metal;
      ctx.fillRect(a.x, a.y, a.w, a.h);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let k = 1; k < 4; k++) { const yy = a.y + (a.h * k) / 4; ctx.moveTo(a.x + a.w * 0.12, yy); ctx.lineTo(a.x + a.w * 0.88, yy); }
      ctx.stroke();
    }

    // laundry lines with clothes
    for (const l of m.lines) {
      if (l.y > bottom) break;
      ctx.strokeStyle = line;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(l.ax, l.y);
      ctx.quadraticCurveTo((l.ax + l.bx) / 2, l.y + l.sag * 2, l.bx, l.y);
      ctx.stroke();
      for (const c of l.clothes) {
        const cx = lerp(l.ax, l.bx, c.t);
        const cy = l.y + l.sag * 2 * 2 * c.t * (1 - c.t);
        const cw = m.ww * 0.4, chh = m.ww * 0.48;
        ctx.fillStyle = c.c;
        ctx.beginPath();
        if (c.tee) {
          ctx.moveTo(cx - cw / 2, cy); ctx.lineTo(cx + cw / 2, cy); ctx.lineTo(cx + cw * 0.75, cy + chh * 0.25);
          ctx.lineTo(cx + cw * 0.32, cy + chh * 0.35); ctx.lineTo(cx + cw * 0.32, cy + chh); ctx.lineTo(cx - cw * 0.32, cy + chh);
          ctx.lineTo(cx - cw * 0.32, cy + chh * 0.35); ctx.lineTo(cx - cw * 0.75, cy + chh * 0.25);
        } else {
          ctx.rect(cx - cw * 0.35, cy, cw * 0.7, chh * 0.8);
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // balconies: a slab and a railing in front of the window
    for (const b of m.balconies) {
      if (b.y > bottom) break;
      ctx.fillStyle = ink;
      ctx.fillRect(b.x, b.y - b.rail, b.w, b.rail + m.fh * 0.06);
      ctx.strokeStyle = line;
      ctx.lineWidth = lw;
      ctx.strokeRect(b.x, b.y - b.rail, b.w, b.rail + m.fh * 0.06);
      ctx.beginPath();
      const bars = Math.max(4, Math.round(b.w / (m.ww * 0.14)));
      for (let k = 1; k < bars; k++) { const bx = b.x + (b.w * k) / bars; ctx.moveTo(bx, b.y - b.rail); ctx.lineTo(bx, b.y); }
      ctx.stroke();
    }

    // satellite dishes
    for (const d of m.dishes) {
      if (d.y > bottom) continue;
      ctx.fillStyle = metal;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.s, d.s * 0.62, -0.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw * 1.4;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.s * 0.7, d.y - d.s * 0.45);
      ctx.moveTo(d.x, d.y + d.s * 0.4); ctx.lineTo(d.x, d.y + d.s * 1.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A window with a round top: x, y = top left of the opening, w × h including the arch. */
  archPath(ctx, x, y, w, h) {
    const rr = w / 2;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + rr);
    ctx.arc(x + rr, y + rr, rr, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  drawCursorGlow(ctx) {
    const { light, palette: p } = this;
    if (light.i <= 0.01) return;
    const r = this.lightR * 1.8;
    const g = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, r);
    g.addColorStop(0, rgba(p.glow, CONFIG.light.glow * light.i));
    g.addColorStop(0.5, rgba(p.glow, CONFIG.light.glow * 0.3 * light.i));
    g.addColorStop(1, rgba(p.glow, 0));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g;
    ctx.fillRect(light.x - r, light.y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Draws one layer in its own coordinates; the caller has applied the zoom transform (scale s). */
  drawLayer(ctx, layer, s = 1, A = 1) {
    const { dpr, PAD, H, PADY, palette: p, light } = this;
    const snap = s === 1 ? v => Math.round(v * dpr) / dpr : v => v;
    const ox = snap(-this.par.x * CONFIG.parallax * layer.depth);
    const oy = snap(-this.par.y * CONFIG.parallax * CONFIG.parallaxY * layer.depth);
    const done = this.introDone;
    ctx.globalAlpha = A;

    // silhouettes: one path per layer, so neighbouring buildings never show seams
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    for (const b of layer.buildings) {
      const r = done ? 0 : snap(this.rise(b));
      if (r >= b.drop) continue;
      for (const q of b.rects) ctx.rect(q.x + ox, q.y + oy + r, q.w, q.h);
      if (b.roof) {
        const m = b.roof, yy = m.y + oy + r + 0.5;
        ctx.moveTo(m.x + m.inset + ox, yy - m.h); ctx.lineTo(m.x + m.w - m.inset + ox, yy - m.h);
        ctx.lineTo(m.x + m.w + ox + 1, yy); ctx.lineTo(m.x + ox - 1, yy); ctx.closePath();
      }
      if (b.dish) {
        const dd = b.dish;
        ctx.moveTo(dd.x + ox + dd.r, dd.y + oy + r);
        ctx.ellipse(dd.x + ox, dd.y + oy + r, dd.r, dd.r * 0.6, -0.5, 0, TAU);
        ctx.rect(dd.x + ox - dd.r * 0.12, dd.y + oy + r, dd.r * 0.24, dd.r * 1.2);
      }
      if (b.antenna) ctx.rect(b.antenna.x + ox, b.antenna.y + oy + r, b.antenna.w, b.antenna.h);
    }
    ctx.fill();

    // windows
    if (layer.win) {
      const bottom = H + PADY;
      if (done && s > 1.0005) {
        this.drawWindowsVector(ctx, layer, ox, oy, s, A); // stays sharp while zoomed
      } else if (done) {
        ctx.drawImage(layer.win, ox - PAD, oy, layer.win.width / dpr, layer.win.height / dpr);
      } else {
        for (const b of layer.buildings) {
          if (!b.grids.length) continue;
          const r = snap(this.rise(b));
          if (r >= b.drop) continue;
          const sx = Math.max(0, (b.x0 + PAD) * dpr);
          const sw = Math.min(layer.win.width - sx, (b.x1 - b.x0) * dpr);
          const sy = Math.max(0, b.top * dpr);
          const sh = Math.min(layer.win.height - sy, (bottom - b.top) * dpr);
          if (sw <= 0 || sh <= 0) continue;
          ctx.drawImage(layer.win, sx, sy, sw, sh, sx / dpr - PAD + ox, sy / dpr + oy + r, sw / dpr, sh / dpr);
        }
      }

      // windows flickering on now and then
      if (done && layer.flickers.length) {
        ctx.fillStyle = rgba(p.window);
        for (const w of layer.flickers) {
          if (!w.vis) continue;
          ctx.globalAlpha = w.a * A;
          ctx.beginPath();
          archWin(ctx, w.x + ox, w.y + oy, w.w, w.h);
          ctx.fill();
        }
        ctx.globalAlpha = A;
      }

      // cursor light brightens nearby windows
      if (done && light.i > 0.01 && layer.lightStrength > 0) this.drawWindowLight(ctx, layer, ox, oy, s, A);
    }

    // antenna lights, slowly blinking
    const T = this.time;
    ctx.fillStyle = rgba(p.beacon);
    for (const b of layer.buildings) {
      const a = b.antenna;
      if (!a) continue;
      const vis = done ? 1 : 1 - this.rise(b) / b.drop;
      if (vis <= 0) continue;
      const blink = this.reduced.matches ? 0.6 : Math.pow(0.5 + 0.5 * Math.sin((T * TAU) / a.period + a.phase), 4);
      const x = a.x + a.w / 2 + ox;
      const y = a.y + oy + (done ? 0 : this.rise(b));
      ctx.globalAlpha = blink * vis * 0.15 * A;
      ctx.beginPath();
      ctx.arc(x, y, a.r * 3.2, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = blink * vis * A;
      ctx.beginPath();
      ctx.arc(x, y, a.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Visible window cells of a grid, in layer coordinates, for zoom scale s. */
  visibleCells(g, ox, oy, s) {
    const { W, H } = this;
    const xa = (0 - (W / 2) * (1 - s)) / s - ox;
    const xb = (W - (W / 2) * (1 - s)) / s - ox;
    const ya = (0 - H * (1 - s)) / s - oy;
    const yb = (H - H * (1 - s)) / s - oy;
    return {
      c0: Math.max(0, Math.floor((xa - g.x) / g.cw)),
      c1: Math.min(g.cols - 1, Math.floor((xb - g.x) / g.cw)),
      r0: Math.max(0, Math.floor((ya - g.y) / g.ch)),
      r1: Math.min(g.rows - 1, Math.floor((yb - g.y) / g.ch)),
    };
  }

  drawWindowsVector(ctx, layer, ox, oy, s, A) {
    const p = this.palette;
    const grids = [];
    for (const b of layer.buildings) for (const g of b.grids) grids.push(g);

    // cornices and balconies, then the dark windows in one path
    ctx.globalAlpha = A;
    for (const g of grids) this.drawLedges(ctx, g, ox, oy, layer);
    ctx.fillStyle = layer.darkWin;
    ctx.beginPath();
    for (const g of grids) {
      const { c0, c1, r0, r1 } = this.visibleCells(g, ox, oy, s);
      for (let row = r0; row <= r1; row++) {
        for (let c = c0; c <= c1; c++) {
          if (g.state[row * g.cols + c] !== 1) archWin(ctx, g.x + c * g.cw + ox, g.y + row * g.ch + oy, g.ww, g.wh);
        }
      }
    }
    ctx.fill();

    // lit windows
    const colors = [rgba(p.window), rgba(p.windowHot)];
    let current = -1;
    for (const g of grids) {
      const { c0, c1, r0, r1 } = this.visibleCells(g, ox, oy, s);
      for (let row = r0; row <= r1; row++) {
        for (let c = c0; c <= c1; c++) {
          const k = row * g.cols + c;
          if (g.state[k] !== 1) continue;
          if (g.hot[k] !== current) { current = g.hot[k]; ctx.fillStyle = colors[current]; }
          ctx.globalAlpha = g.alpha[k] * A;
          ctx.beginPath();
          archWin(ctx, g.x + c * g.cw + ox, g.y + row * g.ch + oy, g.ww, g.wh);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = A;
  }

  /** Downtown Cairo ledges on a window grid: a cornice under every other floor, balconies on the nearest layer. */
  drawLedges(ctx, g, ox, oy, layer) {
    const x0 = g.x - g.ww * 0.6 + ox, x1 = g.x + (g.cols - 1) * g.cw + g.ww * 1.6 + ox;
    const t = Math.max(0.8, g.ww * 0.16);
    ctx.fillStyle = layer.ledge;
    for (let row = 1; row < g.rows; row += 2) {
      const y = g.y + row * g.ch - (g.ch - g.wh) * 0.5 + oy;
      ctx.fillRect(x0, y, x1 - x0, t);
    }
    if (layer.t < 1) return;
    for (let row = 2; row < g.rows; row += 3) {
      for (let c = 0; c < g.cols; c++) {
        if (((c * 7 + row * 13 + g.cols) % 5) > 1) continue;
        const x = g.x + c * g.cw + ox, y = g.y + row * g.ch + oy;
        ctx.fillRect(x - g.ww * 0.25, y + g.wh * 0.72, g.ww * 1.5, t);
        ctx.fillRect(x - g.ww * 0.25, y + g.wh, g.ww * 1.5, t * 1.4);
      }
    }
  }

  drawWindowLight(ctx, layer, ox, oy, s = 1, A = 1) {
    const { light, palette: p, W, H } = this;
    const R = this.lightR / s;
    const lx = (light.x - (W / 2) * (1 - s)) / s - ox; // cursor in layer coordinates
    const ly = (light.y - H * (1 - s)) / s - oy;
    const strength = light.i * CONFIG.light.windowBoost * layer.lightStrength * A;
    ctx.fillStyle = rgba(p.windowHot);
    for (const b of layer.buildings) {
      if (b.x1 < lx - R || b.x0 > lx + R) continue;
      for (const g of b.grids) {
        const c0 = Math.max(0, Math.floor((lx - R - g.x) / g.cw));
        const c1 = Math.min(g.cols - 1, Math.floor((lx + R - g.x) / g.cw));
        const r0 = Math.max(0, Math.floor((ly - R - g.y) / g.ch));
        const r1 = Math.min(g.rows - 1, Math.floor((ly + R - g.y) / g.ch));
        for (let row = r0; row <= r1; row++) {
          const y = g.y + row * g.ch;
          const dy = y + g.wh / 2 - ly;
          for (let c = c0; c <= c1; c++) {
            const x = g.x + c * g.cw;
            const d = Math.hypot(x + g.ww / 2 - lx, dy);
            if (d >= R) continue;
            const fall = (1 - d / R) * (1 - d / R);
            const a = strength * fall * (g.state[row * g.cols + c] === 1 ? 0.9 : 0.5);
            if (a < 0.015) continue;
            ctx.globalAlpha = a;
            ctx.beginPath();
            archWin(ctx, x + ox, y + oy, g.ww, g.wh);
            ctx.fill();
          }
        }
      }
    }
    ctx.globalAlpha = A;
  }
}

customElements.define('a-skyline', Skyline);
