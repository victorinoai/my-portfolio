/* Halftone silk background for VICTO Work.
   A staggered grid of soft dots; their size follows slow flowing folds, and each colour channel samples
   the folds slightly apart so the dots carry red / green / blue fringes. One WebGL fragment shader.
   Runs at most ~30 fps, pauses when the tab is hidden, and stays still for reduced motion. */
function startDots(cv, opt) {
  opt = opt || {};
  const gl = cv.getContext('webgl', {antialias: false, alpha: false, powerPreference: 'low-power'});
  if (!gl) { cv.style.background = 'radial-gradient(80% 70% at 60% 40%,#2c2c33,#0e0e10)'; return; }
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const fs = `precision highp float;
uniform vec2 res, m, org; uniform float t, dpr, mStr, dsp;
float field(vec2 p){
  float v = sin(p.x*2.2 + 1.4*sin(p.y*1.7 + t*.23) + t*.17);
  v += .75*sin(p.y*2.9 - p.x*1.3 + 1.1*sin(p.x*1.9 - t*.19) - t*.13);
  v += .35*sin((p.x*1.2 + p.y)*4.2 + t*.31);
  return v;
}
vec2 disp(vec2 p){
  // zero right at the cursor and growing outward, so the dots spread apart without leaving a hole
  vec2 d = p - m; float R = 170.*dpr;
  return d*mStr*1.2*exp(-dot(d, d)/(R*R));
}
// one layer of dots. k = how far the field has flown out from org, d = dispersal progress (0 = resting)
vec3 dots(vec2 px, float k, float d){
  vec2 q = px / res.y;
  vec2 warp = .06*vec2(sin(q.y*2.4 + t*.21), cos(q.x*2.1 - t*.18));
  float S = 7.0*dpr;
  // mouse: every dot slides outward from the cursor as a whole (keeps its size), then drifts back
  vec2 src = org + (px - org)/(1. + k);
  vec2 px0 = src;
  if (mStr > .003 && dot(px0 - m, px0 - m) < 9.*(170.*dpr)*(170.*dpr)) for (int i = 0; i < 8; i++) src = px0 - disp(src);   // only near the cursor: further out the push is zero   // which dot's resting spot lands on this pixel (skipped when the mouse is away)
  vec2 sh = warp*res.y;
  vec2 g = src + sh;
  float row = floor(g.y/S), sx = mod(row, 2.)*.5*S;
  g.x += sx;
  vec2 id = floor(g/S);
  vec2 rest = (id + .5)*S - vec2(sx, 0.) - sh;             // the dot's resting centre on screen
  vec2 c0 = (id + .5)*S/res.y;
  float h = fract(sin(dot(id, vec2(12.9898, 78.233)))*43758.5453);
  float h2 = fract(sin(dot(id, vec2(39.3468, 11.135)))*24634.6345);
  vec2 ctr = mStr > .003 ? rest + disp(rest) : rest;
  ctr = org + (ctr - org)*(1. + k) + (vec2(h, h2) - .5)*S*k*.9;     // fly outward, each dot a little off-line
  vec2 f = (px - ctr)/S;                                          // distance to where that dot has moved (keeps its size)
  float fade = (1. - smoothstep(.12 + h*.6, .36 + h*.62, d))*(1. + d*1.6);   // dots brighten as they fly, then wink out one by one
  vec3 col = vec3(0.);
  for (int c = 0; c < 3; c++) {
    float v = field(c0*1.05 + vec2(float(c)*.035, float(c)*.02));
    float b = smoothstep(-.9, 1.5, v);
    float r = .13 + .25*b;
    float dt = smoothstep(r + .02, r - .16, length(f));
    col[c] = dt*(.12 + .78*b);
  }
  vec3 tint = h < .33 ? vec3(1.3, .85, .95) : h < .66 ? vec3(.85, 1.25, .9) : vec3(.95, .9, 1.35);
  return col*mix(vec3(1.), tint, .5)*fade;
}
void main(){
  vec2 px = gl_FragCoord.xy;
  vec2 u = px/res - .5;
  float vig = smoothstep(1.0, .3, length(u*vec2(1.1, 1.25)));
  // content pages: the dots live on only in a frame along the screen edges; the middle, behind the content, is black
  float mn = min(res.x, res.y), de = min(min(px.x, res.x - px.x), min(px.y, res.y - px.y));
  float band = 1. - smoothstep(.04*mn, .2*mn, de);
  float k = dsp*1.1 + dsp*dsp*1.6;
  vec3 col = vec3(0.);
  if (dsp < .999) col += dots(px, k, dsp)*vig*(1. - band*dsp);      // the field flying out from the clicked dock icon
  if (dsp > .001 && band > .001) col += dots(px, 0., 0.)*band*dsp*.85;   // the edge frame that stays
  gl_FragColor = vec4(col*${(opt.gain || 1).toFixed(2)} + vec3(${(opt.base || .075).toFixed(3)})*(1. - dsp), 1.);
}`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(pr, 'res'), uT = gl.getUniformLocation(pr, 't'), uD = gl.getUniformLocation(pr, 'dpr');
  const uM = gl.getUniformLocation(pr, 'm'), uMS = gl.getUniformLocation(pr, 'mStr');
  const uDsp = gl.getUniformLocation(pr, 'dsp'), uOrg = gl.getUniformLocation(pr, 'org');
  let dsp = 0, lastD = performance.now();   // 0 = full field (start screen), 1 = only the edge frame (content pages)
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Lite mode for slow devices: few cores / little memory, or ?lite=1. Also switched on below if frames come in slow.
  const q = new URLSearchParams(location.search).get('lite');
  const touch = matchMedia('(pointer: coarse)').matches;
  // Low Power switch in the Control Center is remembered per device and beats the automatic choice
  let saved = null; try { saved = localStorage.getItem('vw-lite'); } catch (e) {}
  const pick = q ?? saved;
  let lite = pick === '1' || (pick !== '0' && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4));
  const setLite = (on, manual) => { lite = on; document.documentElement.classList.toggle('lite', on); if (cv.width) size();
    if (manual) { saved = on ? '1' : '0'; try { localStorage.setItem('vw-lite', saved); } catch (e) {} } };
  window.vwSetLite = setLite;
  // calmer on content pages: the dots sit behind glass panels there
  const inView = () => document.body.classList.contains('in-view');
  let scrolled = 0;
  addEventListener('scroll', () => { scrolled = performance.now(); }, {passive: true});
  let t = opt.t0 || 0, last = performance.now(), raf = 0, slow = 0;
  // mouse, eased so the dots glide rather than snap
  const ms = {x: -1e4, y: -1e4, tx: -1e4, ty: -1e4, s: 0, ts: 0, moved: 0}; let dpr = 1;
  // phones and iPads: a finger works like the mouse while it touches the screen; lifting it lets the dots drift back
  const aim = e => {
    ms.tx = e.clientX*dpr; ms.ty = (innerHeight - e.clientY)*dpr; ms.ts = 1; ms.moved = performance.now();
    const mn = Math.min(innerWidth, innerHeight); ms.edge = Math.min(e.clientX, innerWidth - e.clientX, e.clientY, innerHeight - e.clientY) < .22*mn;   // content pages show dots only near the edges
    if (ms.x < -1e3 || e.type === 'pointerdown') { ms.x = ms.tx; ms.y = ms.ty; }   // a new touch starts where the finger lands, not where the last one ended
  };
  addEventListener('pointermove', aim, {passive: true});
  addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') aim(e); }, {passive: true});
  const lift = e => { if (e.pointerType !== 'mouse') ms.ts = 0; };
  addEventListener('pointerup', lift, {passive: true}); addEventListener('pointercancel', lift, {passive: true});
  document.documentElement.addEventListener('mouseleave', () => { ms.ts = 0; });
  addEventListener('blur', () => { ms.ts = 0; });
  const draw = () => {
    ms.x += (ms.tx - ms.x)*.18; ms.y += (ms.ty - ms.y)*.18; ms.s += (ms.ts - ms.s)*.08;
    gl.uniform2f(uM, ms.x, ms.y); gl.uniform1f(uMS, ms.s);
    const e = dsp*dsp*(3 - 2*dsp), o = window.vwOrigin || {x: innerWidth/2, y: innerHeight - 50};
    gl.uniform1f(uDsp, e); gl.uniform2f(uOrg, o.x*dpr, (innerHeight - o.y)*dpr);
    gl.uniform1f(uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  function size() {
    // render resolution: dots are soft, so 1x (phones, lite) or up to 1.5x looks the same and costs far less
    const d = 1; dpr = d;   // the dots are soft: 1 canvas pixel per CSS pixel looks the same on every screen and costs up to 2.25x less
    cv.width = Math.round(innerWidth*d); cv.height = Math.round(innerHeight*d);
    gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uRes, cv.width, cv.height); gl.uniform1f(uD, d); draw();
  }
  setLite(lite); size(); addEventListener('resize', size);
  if (opt.dsp != null) { dsp = opt.dsp; draw(); return; }   // design preview: a fixed point of the dispersal
  if (still) {   // reduced motion: no flight, just switch between the full field and the edge frame
    addEventListener('hashchange', () => setTimeout(() => { dsp = inView() ? 1 : 0; draw(); }, 0));
    new MutationObserver(() => { const d = inView() ? 1 : 0; if (d !== dsp) { dsp = d; draw(); } }).observe(document.body, {attributes: true, attributeFilter: ['class']});
    return;
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    // opening a section: the middle flies out (~0.9 s) and an edge frame stays; back to the start screen: they flow back in (~1.1 s)
    const target = inView() ? 1 : 0;
    if (dsp !== target) {
      const step = Math.min(now - lastD, 50)/1000/(target ? .9 : 1.1);
      dsp = target ? Math.min(1, dsp + step) : Math.max(0, dsp - step);
      lastD = now; t += Math.min(now - last, 50)/1000; last = now; draw(); return;
    }
    lastD = now;
    if (now - scrolled < 150) { last = now; return; }          // let scrolling have the whole frame
    if (document.body.classList.contains('dock-hover') || document.querySelector('dialog[open]')) { last = now; return; }   // hold still while the dock animates or a window is open (its blur would redo every frame)
    const busy = (now - ms.moved < 1500 && (!inView() || ms.edge)) || Math.abs(ms.s - ms.ts) > .01;   // faster while the mouse moves over visible dots
    const behind = inView();
    if (lite && behind && !busy) { last = now; return; }      // lite: dots hold still behind content, move only with the mouse
    const gap = busy ? 33 : behind ? 66 : (lite ? 50 : 40);   // 30 fps with the mouse, ~25 on the start screen, ~15 behind content
    if (now - last < gap) return;
    const dt = now - last;
    if (!lite && pick !== '0' && saved !== '0') { slow = dt > gap + 40 ? slow + 1 : Math.max(0, slow - 1); if (slow > 25) setLite(true); }   // frames keep arriving late: go lite
    t += Math.min(dt, 100)/1000; last = now; draw();
  }
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
}
