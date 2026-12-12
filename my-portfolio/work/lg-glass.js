// Liquid Glass for the floating control layer only (dock, Control Center, window buttons, dialogs, toast).
// Apple's rule: glass is for controls that float above content, never for the content itself.
// What makes it read as Liquid Glass (from Apple's "Meet Liquid Glass"):
//   1. lensing: the edge bends what is behind it (real SVG displacement on the backdrop, Chromium desktop only)
//   2. a light rim whose highlight moves with the pointer, and a softer catch on the far side
//   3. it lights up from inside where you press, and flexes a little
//   4. it appears by bending in, not by fading
// Elsewhere (Safari, Firefox, phones, Low Power) the same pieces get a frosted fallback with the rim and glow.
(function () {
  const root = document.documentElement, NS = 'http://www.w3.org/2000/svg';
  const lens = () => root.classList.contains('lg-lens') && !root.classList.contains('lite');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let svg = null, uid = 0;
  const items = new Map();   // element -> state

  function defs() {
    if (svg) return svg;
    svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    document.body.prepend(svg);
    return svg;
  }

  // Displacement map for a rounded rectangle: neutral grey inside, and within `bez` px of the rim it
  // pulls the sample inward along the edge normal, hardest right at the edge (a convex glass bezel).
  function mapURL(w, h, r, bez) {
    const s = Math.min(.5, 360 / Math.max(w, h));
    const W = Math.max(4, Math.round(w*s)), H = Math.max(4, Math.round(h*s)), R = Math.min(r*s, W/2, H/2), B = Math.max(2, bez*s);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const px = i + .5 - W/2, py = j + .5 - H/2;
      const qx = Math.abs(px) - (W/2 - R), qy = Math.abs(py) - (H/2 - R);
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      const inside = -(Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - R);   // px from the rim, inside
      let nx = 0, ny = 0;
      if (qx > 0 && qy > 0) { const L = Math.hypot(ox, oy) || 1; nx = ox/L*Math.sign(px); ny = oy/L*Math.sign(py); }
      else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
      const t = Math.min(Math.max(inside, 0)/B, 1), a = Math.pow(1 - t, 2.4);
      const k = (j*W + i)*4;
      d[k] = 128 - nx*a*127; d[k + 1] = 128; d[k + 2] = 128 - ny*a*127; d[k + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c.toDataURL();
  }

  // One filter per element, in its own pixel size: three slightly different bends for R, G and B
  // give the faint colour fringe real glass has at its edge.
  function build(st) {
    const id = 'lg' + (++uid), f = document.createElementNS(NS, 'filter');
    f.id = id;
    for (const [k, v] of Object.entries({x: 0, y: 0, width: 10, height: 10, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB'})) f.setAttribute(k, v);
    f.innerHTML =
      '<feImage x="0" y="0" width="10" height="10" preserveAspectRatio="none" result="m"/>' +
      ['r', 'g', 'b'].map((c, i) => `<feDisplacementMap in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="B" result="d${c}"/>` +
        `<feColorMatrix in="d${c}" type="matrix" values="${i === 0 ? 1 : 0} 0 0 0 0  0 ${i === 1 ? 1 : 0} 0 0 0  0 0 ${i === 2 ? 1 : 0} 0 0  0 0 0 1 0" result="c${c}"/>`).join('') +
      '<feComposite in="cr" in2="cg" operator="arithmetic" k2="1" k3="1" result="rg"/>' +
      '<feComposite in="rg" in2="cb" operator="arithmetic" k2="1" k3="1"/>';
    defs().appendChild(f);
    st.f = f; st.img = f.querySelector('feImage'); st.dm = [...f.querySelectorAll('feDisplacementMap')];
    st.el.style.setProperty('--lgf', `url(#${id})`);
  }
  function setBend(st, k) {   // k: 0 = flat, 1 = full lens
    st.k = k;
    st.dm.forEach((n, i) => n.setAttribute('scale', (st.o.scale*k*(1 + i*.025)).toFixed(2)));
  }
  function size(st) {
    const r = st.el.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
    if (!w || !h) return;
    for (const n of [st.f, st.img]) { n.setAttribute('width', w); n.setAttribute('height', h); }
    if (Math.abs(w - st.mw) < 3 && Math.abs(h - st.mh) < 3) return;   // small changes: the current map stretches fine
    clearTimeout(st.tm);
    st.tm = setTimeout(() => {   // a new map once the size settles (the dock grows while you hover it)
      const cs = getComputedStyle(st.el), rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w/2, h/2);
      const url = mapURL(w, h, rad, st.o.bez), put = () => { st.img.setAttribute('href', url); st.mw = w; st.mh = h; };
      if (!st.mw) return put();                  // first map: nothing to keep on screen meanwhile
      const im = new Image(); im.src = url;      // later maps: decode first so the glass never flashes flat
      (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(put);
    }, st.mw ? 140 : 0);
  }
  function bendIn(st) {   // appear by bending in
    if (still || !lens()) return setBend(st, 1);
    const t0 = performance.now();
    (function step(now) { const p = Math.min(1, (now - t0)/420); setBend(st, 1 - Math.pow(1 - p, 3)); if (p < 1) requestAnimationFrame(step); })(t0);
  }

  // while the dock magnifies (class lg-moving) its lens is off and the map waits until it settles: re-filtering every frame is what stuttered
  const ro = new ResizeObserver(es => es.forEach(e => { const st = items.get(e.target); if (st && lens() && !st.el.classList.contains('lg-moving')) size(st); }));
  const mo = new MutationObserver(ms => ms.forEach(m => {
    const st = items.get(m.target); if (!st) return;
    const shown = m.attributeName === 'open' ? m.target.open : !m.target.hidden;
    if (shown) { setBend(st, 0); requestAnimationFrame(() => bendIn(st)); }
  }));

  function prune() {   // controls that were redrawn (removed from the page) give back their filter
    items.forEach((st, el) => { if (!el.isConnected) { st.f.remove(); ro.unobserve(el); mo.disconnect(); clearTimeout(st.tm); items.delete(el); } });
    items.forEach((st, el) => mo.observe(el, {attributes: true, attributeFilter: ['hidden', 'open']}));
  }
  function add(el, o) {
    if (!el || items.has(el)) return;
    prune();
    const st = {el, o: Object.assign({scale: 40, bez: 16, kind: 'clear'}, o), mw: 0, mh: 0, k: 1};
    items.set(el, st);
    el.classList.add('lgx', 'lg-' + st.o.kind);
    if (st.o.rel) el.classList.add('lg-rel');
    if (st.o.rim === false) el.classList.add('lg-norim');   // the element already uses ::before for something else   // controls that are not positioned yet: the rim is placed inside them
    build(st); setBend(st, 1); ro.observe(el);
    if (lens()) size(st);
    mo.observe(el, {attributes: true, attributeFilter: ['hidden', 'open']});
    el.addEventListener('pointerdown', e => press(el, e), {passive: true});
  }

  // press: glow starts under the pointer and spreads; small controls also flex
  function press(el, e) {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--px', (e.clientX - r.left) + 'px'); el.style.setProperty('--py', (e.clientY - r.top) + 'px');
    el.classList.remove('lg-on'); void el.offsetWidth; el.classList.add('lg-on');
    const off = () => { el.classList.remove('lg-on'); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); };
    addEventListener('pointerup', off); addEventListener('pointercancel', off);
  }

  // moving light: the brightest point of the rim sits where a line from the centre toward the pointer meets the edge
  let mx = -1, my = -1, raf = 0;
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || root.classList.contains('lite') || document.body.classList.contains('dock-hover')) return;   // no layout reads while the dock animates
    mx = e.clientX; my = e.clientY;
    if (!raf) raf = requestAnimationFrame(light);
  }, {passive: true});
  function light() {
    raf = 0;
    items.forEach(st => {
      const el = st.el; if (!el.getClientRects().length) return;
      const r = el.getBoundingClientRect(), dx = mx - (r.left + r.width/2), dy = my - (r.top + r.height/2);
      const k = Math.max(Math.abs(dx)/(r.width/2), Math.abs(dy)/(r.height/2)) || 1;
      const lx = Math.round(r.width/2 + dx/k), ly = Math.round(r.height/2 + dy/k);
      if (lx === st.lx && ly === st.ly) return;
      st.lx = lx; st.ly = ly;
      el.style.setProperty('--lx', lx + 'px'); el.style.setProperty('--ly', ly + 'px');
    });
  }

  window.lgGlass = {add, refresh: () => items.forEach(st => { st.mw = 0; size(st); }), update: el => { const st = items.get(el); if (st && lens()) size(st); }};
  // Low Power can switch on later: the CSS drops the lens; switching back needs fresh maps
  new MutationObserver(() => { if (lens()) window.lgGlass.refresh(); }).observe(root, {attributes: true, attributeFilter: ['class']});
})();
