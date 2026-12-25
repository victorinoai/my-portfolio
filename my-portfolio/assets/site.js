/* VICTO main site. No libraries. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var EMAIL = 'victorino.rhv@gmail.com';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  var hover = matchMedia('(hover: hover) and (pointer: fine)');
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var paused = reduce.matches; // one switch for every looping motion on the page
  var root = document.documentElement;
  // weak devices get a lighter page: one video at a time, half-rate orbit, no glass
  var lite = saveData || (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 2;
  function goLite() { lite = true; root.classList.add('lite'); }
  if (lite) goLite();
  root.classList.toggle('still', paused);

  /* ---------- nav ---------- */
  var nav = $('.nav'), menuBtn = $('.menu-btn'), lastY = scrollY;
  function setMenu(open) { nav.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', String(open)); }
  menuBtn.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
  $('.nav-links').addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
  });
  document.addEventListener('click', function (e) { if (nav.classList.contains('open') && !nav.contains(e.target)) setMenu(false); });

  /* ---------- muted loops ---------- */
  function canLoop() { return !paused && !saveData; }
  function playLoop(box, src) {
    if (!canLoop()) return;
    var v = $('video', box);
    if (!v) {
      v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
      v.setAttribute('muted', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
      v.style.opacity = 0;
      v.addEventListener('playing', function () { v.style.opacity = 1; });
      v.src = src;
      var img = $('img', box);
      img.insertAdjacentElement('afterend', v);
    }
    if (lite) $$('video').forEach(function (o) { if (o !== v) { delete o.dataset.on; o.pause(); } });
    v.dataset.on = '1';
    var p = v.play(); if (p) p.catch(function () {});
  }
  function stopLoop(box) { var v = $('video', box); if (v) { delete v.dataset.on; v.pause(); } }

  /* ---------- orbit ---------- */
  var stage = $('#stage'), orbs = $$('.orb'), n = orbs.length, hero = $('.hero');
  var angle = 0, vel = 0, target = null, front = -1, W = 0, H = 0, R = 0, ow = 0, small = false;
  var visible = true, dragging = false, raf = 0, last = 0, intro = reduce.matches ? 1 : 0, scrollK = 0;
  var filmOf = orbs.map(function (o) { return document.getElementById('film-' + o.dataset.film); });
  var CX = 0.71;
  function copyRight() { // where the hero text really ends, so the orbit never crosses it
    var r = document.createRange(), m = 0;
    $$('.hero-headline span, .hero-sub').forEach(function (el) { r.selectNodeContents(el); m = Math.max(m, r.getBoundingClientRect().right); });
    return m;
  }
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight; small = innerWidth < 900;
    ow = small ? Math.min(W * 0.15, H * 0.15) : Math.min(W * 0.075, H * 0.125);
    R = small ? Math.min(W * 0.46, H * 0.62) : Math.min(W * 0.29, H * 0.48, W * CX - copyRight() - ow * 0.6);
    if (!small) ow = Math.min(ow, R * 0.37);
    stage.style.setProperty('--ow', ow + 'px');
    draw();
  }
  function draw() {
    var cx = W * (small ? 0.5 : CX), cy = H * (small ? 0.72 : 0.665); // the ring circles his waist, so his chest and shoulders stay clear
    var tilt = -0.1, best = -2, bi = 0, ease = 1 - Math.pow(1 - intro, 4), rad = R * (1.7 - 0.7 * ease);
    for (var i = 0; i < n; i++) {
      var a = angle + i / n * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      var x = s * rad, y = c * rad * 0.16 + x * tilt;
      var sc = 0.86 + c * 0.32, o = orbs[i];
      if (c > best) { best = c; bi = i; }
      o.style.transform = 'translate3d(' + (cx + x - ow / 2).toFixed(1) + 'px,' + (cy + y - ow * 0.889 - scrollK * c * 60).toFixed(1) + 'px,0) scale(' + sc.toFixed(3) + ') perspective(700px) rotateY(' + (s * 38).toFixed(1) + 'deg) rotateZ(' + (tilt * 14).toFixed(1) + 'deg)';
      o.style.zIndex = c > 0 ? 51 + Math.round(c * 40) : 10 + Math.round((c + 1) * 30);
      o.style.setProperty('--shade', (Math.max(0, 0.3 - c * 0.38)).toFixed(2));
      o.style.opacity = Math.min(1, Math.max(0, ease * 1.6 - i / n * 0.6)).toFixed(2);
    }
    if (bi !== front) { if (orbs[front]) orbs[front].classList.remove('front'); front = bi; orbs[bi].classList.add('front'); onFront(); }
  }
  function onFront() {
    var f = filmOf[front]; if (!f) return;
    $('#deck-title').textContent = $('.film-title', f).textContent;
    $('#deck-type').textContent = $('.film-type', f).textContent.split(' · ')[0];
    orbLoops();
  }
  function orbLoops() {
    var reach = small || lite ? 0 : 1;
    orbs.forEach(function (o, i) {
      var d = Math.min((i - front + n) % n, (front - i + n) % n), src = filmOf[i] && $('.film-poster', filmOf[i]).dataset.loop;
      if (src && d <= reach && visible && intro === 1 && !document.hidden) playLoop(o, src); else stopLoop(o);
    });
  }
  function tick(t) {
    raf = 0;
    if (lite && !dragging && intro === 1 && t - last < 30) { wake(); return; }
    if (!lite && last && intro === 1) { // a device that keeps missing frames switches itself to the light page
      slow = t - last > 34 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 40) { goLite(); orbLoops(); }
    }
    var dt = Math.min(50, t - last || 16) / 1000; last = t;
    if (intro < 1) { intro = Math.min(1, intro + dt / 1.9); if (intro === 1) orbLoops(); }
    if (target !== null) {
      var d = target - angle; angle += d * Math.min(1, dt * 6);
      if (Math.abs(d) < 0.002 || reduce.matches) { angle = target; target = null; hold = t + 3500; }
    } else if (!dragging) {
      angle += vel * dt; vel *= Math.pow(0.04, dt);
      if (Math.abs(vel) < 0.01) vel = 0;
      if (!paused && t > hold) angle -= dt * 0.11;
    }
    draw(); wake();
  }
  var hold = 0, slow = 0, at = 0;
  function wake() {
    if (raf || !visible || document.hidden || (th && th.open)) return;
    if (!paused || dragging || target !== null || vel || intro < 1) raf = requestAnimationFrame(tick);
  }
  function step(dir) {
    var slot = Math.PI * 2 / n, base = target !== null ? target : angle;
    target = Math.round((base - dir * slot) / slot) * slot; vel = 0;
    if (reduce.matches) { angle = target; target = null; draw(); } else wake();
  }
  var sx = 0, sa = 0, px = 0, pt = 0, moved = 0;
  stage.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    dragging = true; target = null; vel = 0; moved = 0; sx = px = e.clientX; sa = angle; pt = e.timeStamp;
    stage.classList.add('drag'); stage.setPointerCapture(e.pointerId); wake();
  });
  stage.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - sx, k = 1 / R; moved = Math.max(moved, Math.abs(dx));
    angle = sa + dx * k;
    var dt = (e.timeStamp - pt) / 1000; if (dt > 0.008) { vel = Math.max(-7, Math.min(7, (e.clientX - px) * k / dt)); px = e.clientX; pt = e.timeStamp; }
  });
  function drop(e) {
    if (!dragging) return;
    dragging = false; stage.classList.remove('drag');
    if (e.timeStamp - pt > 90 || reduce.matches) vel = 0;
    hold = performance.now() + 1200; wake();
    if (e.type === 'pointerup' && moved < 6) { // a click, not a drag: open the ad under the pointer
      var hit = null, z = 50;
      orbs.forEach(function (o, i) {
        var r = o.getBoundingClientRect();
        if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom && +o.style.zIndex > z) { z = +o.style.zIndex; hit = i; }
      });
      if (hit !== null) openFilm(filmOf[hit], $('[data-deck=play]'));
    }
  }
  stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
  $('#deck').addEventListener('click', function (e) {
    var b = e.target.closest('[data-deck]'); if (!b) return;
    var k = b.dataset.deck;
    if (k === 'prev') step(-1); else if (k === 'next') step(1);
    else if (k === 'play') openFilm(filmOf[front], b);
    else setPaused(!paused);
  });
  var toggles = $$('.motion-toggle');
  function markToggles() { toggles.forEach(function (b) { b.setAttribute('aria-pressed', String(paused)); b.setAttribute('aria-label', paused ? 'Play motion' : 'Pause motion'); }); }
  function setPaused(p) {
    paused = p; root.classList.toggle('still', p); document.dispatchEvent(new CustomEvent('victo-motion', { detail: p })); markToggles();
    if (p) $$('video').forEach(function (v) { v.pause(); });
    else { orbLoops(); $$('[data-inview]').forEach(startInView); showStep(at); }
    wake();
  }
  $('.look-pause').addEventListener('click', function () { setPaused(!paused); });
  markToggles();
  reduce.addEventListener('change', function () { setPaused(reduce.matches); });
  new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (n && front >= 0) orbLoops(); wake(); }).observe(hero);
  document.addEventListener('visibilitychange', function () { if (front >= 0) orbLoops(); last = 0; wake(); });
  new ResizeObserver(measure).observe(stage);
  measure(); wake();
  if (document.fonts) document.fonts.ready.then(measure);

  /* ---------- scroll: nav state, about text ---------- */
  var lit = $('.lit'), words = [], litN = -1, queued = false;
  if (!reduce.matches) {
    lit.innerHTML = lit.textContent.trim().split(/\s+/).map(function (w) { return '<span>' + w + '</span>'; }).join(' ');
    words = $$('span', lit);
  }
  function onScroll() {
    queued = false;
    var y = scrollY, dy = y - lastY;
    nav.classList.toggle('solid', y > 40);
    if (Math.abs(dy) > 6) { nav.classList.toggle('away', dy > 0 && y > 500 && !nav.classList.contains('open')); lastY = y; }
    if (reduce.matches) return;
    if (visible) scrollK = Math.min(1, y / (H || 1));
    if (!words.length) return;
    var r = lit.getBoundingClientRect(), vh = innerHeight;
    if (r.top > vh || (r.bottom < 0 && litN === words.length)) return;
    var k = Math.round(words.length * Math.max(0, Math.min(1, (vh * 0.88 - r.top) / (vh * 0.4))));
    if (k !== litN) { litN = k; words.forEach(function (w, i) { w.classList.toggle('lit-on', i < k); }); }
  }
  addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---------- wall: filters, show more, hover motion ---------- */
  var films = $$('.film'), filters = $$('.filter'), more = $('#more'), wall = $('#wall');
  var current = 'all', expanded = false, paddles = $$('[data-shelf]');
  function applyFilter() {
    var shown = 0;
    films.forEach(function (f) { f.hidden = current !== 'all' && f.dataset.cat.split(' ').indexOf(current) < 0; if (!f.hidden) shown++; });
    wall.classList.toggle('grid', expanded);
    more.textContent = expanded ? 'Show less' : 'Show all ' + shown + ' videos';
    more.setAttribute('aria-expanded', String(expanded));
    edges();
    return shown;
  }
  function edges() {
    var x = wall.scrollLeft, end = wall.scrollWidth - wall.clientWidth;
    paddles[0].disabled = x < 8; paddles[1].disabled = x > end - 8;
    $('#paddles').style.visibility = expanded || end < 8 ? 'hidden' : '';
  }
  var edgeQ = 0;
  wall.addEventListener('scroll', function () { if (!edgeQ) edgeQ = setTimeout(function () { edgeQ = 0; edges(); }, 120); }, { passive: true });
  paddles.forEach(function (b) { b.addEventListener('click', function () { wall.scrollBy({ left: +b.dataset.shelf * wall.clientWidth * 0.75, behavior: reduce.matches ? 'auto' : 'smooth' }); }); });
  function setFilter(cat, quiet) {
    current = cat; var btn;
    filters.forEach(function (b) { var on = b.dataset.category === cat; b.setAttribute('aria-pressed', String(on)); if (on) btn = b; });
    $('#filter-desc').textContent = btn.dataset.desc;
    var c = applyFilter(); wall.scrollLeft = 0;
    if (!quiet) $('#filter-status').textContent = 'Showing ' + c + ' videos in ' + btn.firstChild.textContent.trim() + '.';
    if (!quiet && !reduce.matches && wall.animate) films.filter(function (f) { return !f.hidden; }).slice(0, 14).forEach(function (f, i) {
      f.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 28, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    });
  }
  filters.forEach(function (b) { b.addEventListener('click', function () { setFilter(b.dataset.category); }); });
  more.addEventListener('click', function () {
    expanded = !expanded; applyFilter();
    if (!expanded) $('#work').scrollIntoView({ behavior: 'auto' });
  });
  setFilter('all', true);
  addEventListener('resize', edges);
  $$('.film-poster img').forEach(function (img) { img.addEventListener('error', function () { img.style.display = 'none'; }); });

  function startInView(el) { playLoop(el, loopSrc(el)); }
  function loopSrc(el) { return el.dataset.loop || $('[data-loop]', el).dataset.loop; }
  var loopBoxes = $$('.film-poster[data-loop]');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) { e.target.dataset.inview = '1'; startInView(e.target); }
      else { delete e.target.dataset.inview; stopLoop(e.target); }
    });
  }, { threshold: 0.75 });
  if (hover.matches) loopBoxes.forEach(function (b) {
    b.addEventListener('pointerenter', function () { playLoop(b, b.dataset.loop); });
    b.addEventListener('pointerleave', function () { stopLoop(b); });
    b.addEventListener('focus', function () { playLoop(b, b.dataset.loop); });
    b.addEventListener('blur', function () { stopLoop(b); });
  });
  else loopBoxes.forEach(function (b) { io.observe(b); });

  /* ---------- reveals, counters, service graphics ---------- */
  function count(el) {
    var to = +el.dataset.count, t0 = 0;
    if (reduce.matches) return;
    requestAnimationFrame(function f(t) { t0 = t0 || t; var k = Math.min(1, (t - t0) / 1100); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); });
  }
  var seen = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (!e.isIntersecting) return; seen.unobserve(e.target); e.target.classList.add('in'); $$('[data-count]', e.target).forEach(count); });
  }, { rootMargin: '0px 0px -8% 0px' });
  $$('.rise').forEach(function (el) { seen.observe(el); });
  var live = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('live', e.isIntersecting); }); }, { threshold: 0.2 });
  $$('.svc,.free-grid').forEach(function (el) { live.observe(el); });
  var svcIO = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) { e.target.dataset.inview = '1'; startInView(e.target); } else { delete e.target.dataset.inview; stopLoop(e.target); }
    });
  }, { threshold: 0.4 });
  $$('.svc-img').forEach(function (b) { svcIO.observe(b); });

  /* ---------- process: four steps, one picture ---------- */
  var look = $('#look'), stepEls = $$('.step'), scs = $$('.sc'), fin = $('.final'), lookOn = false, touched = false;
  function showStep(i) {
    at = i;
    stepEls.forEach(function (s, k) { s.classList.toggle('on', k === i); $('button', s).setAttribute('aria-expanded', String(k === i)); });
    scs.forEach(function (s, k) { s.classList.toggle('on', k === i); });
    look.classList.toggle('run', lookOn && !touched && !reduce.matches);
    if (i === 3 && lookOn) playLoop(fin, fin.dataset.loop); else stopLoop(fin);
  }
  $('.steps').addEventListener('click', function (e) { var b = e.target.closest('[data-step]'); if (b) { touched = true; showStep(+b.dataset.step); } });
  $('.steps').addEventListener('animationend', function (e) { if (e.animationName === 'fill' && !touched) showStep((at + 1) % 4); });
  new IntersectionObserver(function (es) { lookOn = es[0].isIntersecting; showStep(at); }, { threshold: 0.35 }).observe(look);

  /* ---------- theatre ---------- */
  var th = $('#theatre'), screenEl = $('#th-screen'), now = null, opener = null;
  function load(f) {
    now = f; var a = $('.film-poster', f), title = $('.film-title', f).textContent;
    var fr = document.createElement('iframe');
    fr.src = 'https://player.vimeo.com/video/' + a.dataset.vimeo + '?autoplay=1&autopause=1&playsinline=1&dnt=1&title=0&byline=0&portrait=0';
    fr.title = title; fr.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media'; fr.allowFullscreen = true;
    fr.referrerPolicy = 'strict-origin-when-cross-origin';
    screenEl.style.setProperty('--ar', f.style.getPropertyValue('--ar'));
    screenEl.replaceChildren(fr);
    $('#th-title').textContent = title;
    $('#th-type').textContent = $('.film-type', f).textContent;
    $('#th-info').innerHTML = $('.film-info', f).innerHTML;
    $('#th-link').href = a.href; $('.th-side').scrollTop = 0;
  }
  function openFilm(f, from) {
    if (!f) return;
    if (!th.showModal) { open($('.film-poster', f).href, '_blank', 'noopener'); return; }
    opener = from; $$('video').forEach(function (v) { v.pause(); });
    load(f); if (!th.open) th.showModal();
    document.documentElement.style.overflow = 'hidden';
  }
  function move(d) {
    var list = films.filter(function (f) { return !f.hidden; }), i = list.indexOf(now);
    load(list[((i < 0 ? 0 : i + d) + list.length) % list.length]);
  }
  wall.addEventListener('click', function (e) {
    var a = e.target.closest('.film-poster');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); openFilm(a.closest('.film'), a);
  });
  th.addEventListener('click', function (e) {
    var b = e.target.closest('[data-th]');
    if (e.target === th) return th.close();
    if (!b) return;
    if (b.dataset.th === 'prev') move(-1); else if (b.dataset.th === 'next') move(1);
    else { if (b.dataset.th === 'cta') opener = null; th.close(); }
  });
  th.addEventListener('close', function () {
    screenEl.replaceChildren(); document.documentElement.style.overflow = '';
    if (opener) opener.focus({ preventScroll: true });
    last = 0; wake(); if (visible) orbLoops(); $$('[data-inview]').forEach(startInView); showStep(at);
  });

  /* old deep links: #category-vsl and #film-murad still work */
  function fromHash() {
    var id = location.hash.slice(1), el;
    if (/^category-/.test(id)) {
      var c = id.slice(9);
      if (filters.some(function (b) { return b.dataset.category === c; })) { setFilter(c); $('#work').scrollIntoView(); }
    } else if (/^(ecommerce-|dtc-)?film-/.test(id) && (el = document.getElementById(id.replace(/^(ecommerce|dtc)-/, '')))) {
      setFilter('all', true); el.scrollIntoView({ block: 'center', inline: 'center' });
    }
  }
  addEventListener('hashchange', fromHash); if (location.hash) fromHash();

  /* ---------- request form: no backend, builds a pre-filled email ---------- */
  var form = $('#test-form'), status = $('#test-status');
  var MSG = { link: 'Add your product page or website, starting with https://', brand: 'Add your brand or business name.' };
  form.noValidate = true;
  function check(el) {
    var bad = !el.checkValidity(); if (!MSG[el.name]) return true;
    el.setAttribute('aria-invalid', String(bad)); $('#e-' + el.name).textContent = bad ? MSG[el.name] : '';
    return !bad;
  }
  $('#f-link').addEventListener('blur', function () { // "brand.com" is a fine answer, so complete it
    var v = this.value.trim(); if (v && !/^[a-z]+:\/\//i.test(v) && v.indexOf('.') > 0) this.value = 'https://' + v;
  });
  form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') check(e.target); });
  function build() { // checks the form, then returns the email, or null if something is missing
    $('#f-link').dispatchEvent(new Event('blur'));
    var bad = $$('input', form).filter(function (el) { return !check(el); });
    if (bad.length) { bad[0].focus(); return null; }
    var v = function (k) { return form.elements[k].value.trim(); };
    return {
      subject: 'Ad request: ' + v('brand'),
      body: 'Brand: ' + v('brand') + '\nWebsite: ' + v('link') + (v('notes') ? '\n\nNotes:\n' + v('notes') : '')
    };
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); var m = build(); if (!m) return;
    status.textContent = 'Opening your email app. Press send there to finish. Nothing opened? Use Copy request.';
    location.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body);
  });
  $('#gmail-request').addEventListener('click', function () {
    var m = build(); if (!m) return;
    status.textContent = 'Gmail opens in a new tab. Press send there to finish.';
    open('https://mail.google.com/mail/?view=cm&fs=1&to=' + EMAIL + '&su=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body), '_blank', 'noopener');
  });
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return Promise.reject();
  }
  $('#copy-request').addEventListener('click', function () {
    var m = build(); if (!m) return;
    copy('To: ' + EMAIL + '\nSubject: ' + m.subject + '\n\n' + m.body).then(function () { status.textContent = 'Copied. Paste it into an email to ' + EMAIL + ' and press send.'; },
      function () { status.textContent = 'Copying is blocked in this browser. Please email ' + EMAIL + ' with your product page.'; });
  });
  var ce = $('#copy-email');
  ce.addEventListener('click', function () {
    copy(EMAIL).then(function () { ce.textContent = 'Email address copied'; }, function () { ce.textContent = EMAIL; });
  });
}());
