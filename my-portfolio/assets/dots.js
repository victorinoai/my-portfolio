/* Halftone silk background, the same look as the VICTO Work start screen (trimmed copy of work/dots-bg.js).
   Draws only while its section is on screen, at most ~25 fps; still for reduced motion or when motion is paused. */
(function () {
  'use strict';
  var FS = [
    'precision highp float;uniform vec2 res,m;uniform vec3 lamp;uniform float t,mStr;',
    'float field(vec2 p){float v=sin(p.x*2.2+1.4*sin(p.y*1.7+t*.23)+t*.17);',
    'v+=.75*sin(p.y*2.9-p.x*1.3+1.1*sin(p.x*1.9-t*.19)-t*.13);v+=.35*sin((p.x*1.2+p.y)*4.2+t*.31);return v;}',
    'vec2 disp(vec2 p){vec2 d=p-m;return d*mStr*1.2*exp(-dot(d,d)/28900.);}',
    'void main(){vec2 px=gl_FragCoord.xy,q=px/res.y;float S=7.;',
    'vec2 src=px;if(mStr>.003&&dot(px-m,px-m)<260100.)for(int i=0;i<8;i++)src=px-disp(src);',
    'vec2 sh=.06*vec2(sin(q.y*2.4+t*.21),cos(q.x*2.1-t*.18))*res.y,g=src+sh;',
    'float row=floor(g.y/S),sx=mod(row,2.)*.5*S;g.x+=sx;vec2 id=floor(g/S);',
    'vec2 rest=(id+.5)*S-vec2(sx,0.)-sh,c0=(id+.5)*S/res.y;',
    'float h=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);',
    'vec2 ctr=mStr>.003?rest+disp(rest):rest,f=(px-ctr)/S;vec3 col=vec3(0.);',
    'vec2 lq=(rest-lamp.xy)/max(lamp.z,1.);float lr=dot(lq,lq),L=lamp.z>0.?exp(-lr*1.1-lr*lr*.5):0.;',
    'for(int c=0;c<3;c++){float b=smoothstep(-.9,1.5,field(c0*1.05+vec2(float(c)*.035,float(c)*.02)));b=mix(b,1.,L*.88);float r=.13+.25*b+.07*L;',
    'float d=smoothstep(r+.02,r-.16,length(f))*(.12+.78*b);if(c==0)col.r=d;else if(c==1)col.g=d;else col.b=d;}',
    'vec3 tint=h<.33?vec3(1.3,.85,.95):h<.66?vec3(.85,1.25,.9):vec3(.95,.9,1.35);',
    'vec2 u=px/res-.5;float vig=smoothstep(1.,.3,length(u*vec2(1.1,1.25)));',
    'gl_FragColor=vec4(col*mix(vec3(1.),tint,.5)*max(vig*.5,L*1.05)+vec3(.3,.3,.32)*L*L,1.);}'].join('\n');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  var weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  function start(cv, seed) {
    var gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['res', 'm', 't', 'mStr', 'lamp'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    var t = seed, last = 0, raf = 0, on = false, paused = reduce.matches;
    var ms = { x: 0, y: 0, tx: 0, ty: 0, s: 0, ts: 0 };
    function draw() {
      ms.x += (ms.tx - ms.x) * .18; ms.y += (ms.ty - ms.y) * .18; ms.s += (ms.ts - ms.s) * .08;
      gl.uniform2f(U.m, ms.x, ms.y); gl.uniform1f(U.mStr, ms.s); gl.uniform1f(U.t, t); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function size() {
      cv.width = Math.max(1, cv.clientWidth); cv.height = Math.max(1, cv.clientHeight);
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.res, cv.width, cv.height);
      if (seed === 6) { // first screen: a soft light behind Reb, so his outline reads on black
        var st = document.getElementById('stage'), small = innerWidth < 900, h = small ? st.clientHeight : cv.height;
        gl.uniform3f(U.lamp, cv.width * (small ? .5 : .7), cv.height - h * (small ? .46 : .42), h * (small ? .5 : .52));
      }
      draw();
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (now - last < (weak ? 66 : 40)) return;
      if (document.querySelector('dialog[open]')) { last = now; return; }
      t += Math.min(now - last, 100) / 1000; last = now; draw();
    }
    function run() { cancelAnimationFrame(raf); if (on && !paused && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    new IntersectionObserver(function (e) { on = e[0].isIntersecting; run(); }).observe(cv);
    new ResizeObserver(size).observe(cv);
    document.addEventListener('visibilitychange', run);
    document.addEventListener('victo-motion', function (e) { paused = e.detail; run(); });
    var box = cv.parentElement;
    function aim(e) {
      var r = cv.getBoundingClientRect(); ms.tx = e.clientX - r.left; ms.ty = r.bottom - e.clientY;
      if (!ms.ts && ms.s < .02) { ms.x = ms.tx; ms.y = ms.ty; } ms.ts = 1;
    }
    box.addEventListener('pointermove', aim, { passive: true });
    ['pointerleave', 'pointerup', 'pointercancel'].forEach(function (n) { box.addEventListener(n, function (e) { if (n === 'pointerleave' || e.pointerType !== 'mouse') ms.ts = 0; }, { passive: true }); });
  }
  Array.prototype.forEach.call(document.querySelectorAll('canvas.dots'), function (c, i) { start(c, 6 + i * 11); });
}());
