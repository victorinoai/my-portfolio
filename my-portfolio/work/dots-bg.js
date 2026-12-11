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
uniform vec2 res, m; uniform float t, dpr, mStr;
float field(vec2 p){
  float v = sin(p.x*2.2 + 1.4*sin(p.y*1.7 + t*.23) + t*.17);
  v += .75*sin(p.y*2.9 - p.x*1.3 + 1.1*sin(p.x*1.9 - t*.19) - t*.13);
  v += .35*sin((p.x*1.2 + p.y)*4.2 + t*.31);
  return v;
}
void main(){
  vec2 q = gl_FragCoord.xy / res.y;
  vec2 warp = .06*vec2(sin(q.y*2.4 + t*.21), cos(q.x*2.1 - t*.18));
  float S = 7.0*dpr;
  vec2 g = gl_FragCoord.xy + warp*res.y;
  // mouse: pull the lookup toward the cursor so the dots slide outward, out of its way
  vec2 dm = gl_FragCoord.xy - m;
  float R = 165.*dpr, dd = length(dm);
  float push = mStr*58.*dpr*exp(-dd*dd/(R*R));
  // each pixel shows the dot that sat 'push' closer to the cursor: dots slide outward without folding over
  float dd2 = dd - push;
  g += (dd > .001 ? dm/dd : vec2(0.))*(max(dd2, 0.) - dd);
  float lift = mStr*smoothstep(8.*dpr, -14.*dpr, dd2);     // an open gap right under the cursor
  float row = floor(g.y/S);
  g.x += mod(row, 2.)*.5*S;
  vec2 id = floor(g/S), f = fract(g/S) - .5;
  vec2 c0 = (id + .5)*S/res.y;
  float h = fract(sin(dot(id, vec2(12.9898, 78.233)))*43758.5453);
  vec3 col = vec3(0.);
  for (int c = 0; c < 3; c++) {
    float v = field(c0*1.05 + vec2(float(c)*.035, float(c)*.02));
    float b = smoothstep(-.9, 1.5, v);
    float r = .13 + .25*b;
    float dt = smoothstep(r + .02, r - .16, length(f));
    col[c] = dt*(.12 + .78*b);
  }
  vec3 tint = h < .33 ? vec3(1.3, .85, .95) : h < .66 ? vec3(.85, 1.25, .9) : vec3(.95, .9, 1.35);
  col *= mix(vec3(1.), tint, .5);
  float rim = mStr*exp(-pow(dd - R*.95, 2.)/(R*R*.09));   // dots bunch up at the edge of the gap
  col *= (1. - .8*lift)*(1. + .5*rim);
  vec2 u = gl_FragCoord.xy/res - .5;
  col *= smoothstep(1.0, .3, length(u*vec2(1.1, 1.25)));
  gl_FragColor = vec4(col*${(opt.gain || 1).toFixed(2)} + vec3(${(opt.base || .075).toFixed(3)}), 1.);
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
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t = opt.t0 || 0, last = performance.now(), raf = 0;
  // mouse, eased so the dots glide rather than snap
  const ms = {x: -1e4, y: -1e4, tx: -1e4, ty: -1e4, s: 0, ts: 0, moved: 0}; let dpr = 1;
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    ms.tx = e.clientX*dpr; ms.ty = (innerHeight - e.clientY)*dpr; ms.ts = 1; ms.moved = performance.now();
    if (ms.x < -1e3) { ms.x = ms.tx; ms.y = ms.ty; }
  }, {passive: true});
  document.documentElement.addEventListener('mouseleave', () => { ms.ts = 0; });
  addEventListener('blur', () => { ms.ts = 0; });
  const draw = () => {
    ms.x += (ms.tx - ms.x)*.18; ms.y += (ms.ty - ms.y)*.18; ms.s += (ms.ts - ms.s)*.08;
    gl.uniform2f(uM, ms.x, ms.y); gl.uniform1f(uMS, ms.s);
    gl.uniform1f(uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2); dpr = d;
    cv.width = Math.round(innerWidth*d); cv.height = Math.round(innerHeight*d);
    gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uRes, cv.width, cv.height); gl.uniform1f(uD, d); draw();
  }
  size(); addEventListener('resize', size);
  if (still) return;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const busy = now - ms.moved < 1500 || Math.abs(ms.s - ms.ts) > .01;   // full speed while the mouse is moving
    if (now - last < (busy ? 15 : 33)) return;    // otherwise ~30 fps is plenty for slow folds
    t += Math.min(now - last, 100)/1000; last = now; draw();
  }
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
}
