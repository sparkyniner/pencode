// app.js — the pen code app. Make a code and copy it by hand; check the drawing with the camera, group by group;
// read codes other people drew; run timed tests with other people and export the results.
// Everything happens on this phone: nothing is sent anywhere. The code and the reader are in pencode.js.
(() => {
  const S = PenCode, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const say = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
  const hex = a => Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  const same = (a, b) => a.length === b.length && Array.from(a).every((v, i) => v === b[i]);
  const shown = data => { const d = S.describe(data); return d.text ?? d.hex; };
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
  const PAPER = '#fffdf8', INK = '#15181c', DIM = '#8d9096', COL = { good: '#1a7f37', bad: '#cf222e', maybe: '#bc4c00' };
  const nums = (st, k) => (st || []).map((s, i) => s === k ? i + 1 : 0).filter(Boolean);
  const listOf = a => a.length === 1 ? 'group ' + a[0] : 'groups ' + a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const secs = ms => (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' s';
  const clock = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // ---------- tabs ----------
  let tab = 'make';
  function go(t) {
    tab = t;
    for (const el of document.querySelectorAll('.tab')) el.hidden = el.id !== 'tab-' + t;
    for (const a of document.querySelectorAll('nav a')) a.classList.toggle('on', a.dataset.tab === t);
    if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
    redraw();
  }
  document.querySelectorAll('nav a').forEach(a => a.onclick = e => { e.preventDefault(); go(a.dataset.tab); });

  // ---------- drawing a code as a guide ----------
  const labelsOf = code => Array.from(code.cw, (b, i) => i < code.data.length ? (code.isText ? (b === 32 ? '␣' : String.fromCharCode(b)) : b.toString(16).padStart(2, '0')) : 'chk');
  function drawGuide(c, code, status, width) {
    const w = Math.floor(width || c.clientWidth || (c.parentElement && c.parentElement.clientWidth) || 0);
    if (!code || !w) return;
    const dpr = window.devicePixelRatio || 1, h = S.guideLayout(code.cw.length, w).height + 8;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.height = h + 'px'; c.dataset.w = w;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.translate(0, 4);
    S.draw(g, code.cw, w, { ink: INK, dim: DIM, labels: labelsOf(code), colors: status && status.map(s => COL[s] || null) });
  }
  function drawLegend() {
    const c = $('legend'), w = Math.floor(c.clientWidth), h = 96, dpr = window.devicePixelRatio || 1; if (!w) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.height = h + 'px';
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    g.lineCap = 'round'; g.font = '13px system-ui, sans-serif'; g.textAlign = 'center';
    const kinds = [['short tick', S.SHORT], ['long up', S.UP], ['long down', S.DOWN], ['long across', S.ACROSS]], cell = w / 4, y = 42, L = 27, sh = 8;
    kinds.forEach(([name, k], i) => {
      const x0 = i * cell + 12, x1 = (i + 1) * cell - 12, x = (x0 + x1) / 2;
      g.strokeStyle = DIM; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
      const a = k === S.SHORT ? sh : k === S.DOWN ? 0 : L, b = k === S.SHORT ? sh : k === S.UP ? 0 : L;
      g.strokeStyle = INK; g.lineWidth = 3.2; g.beginPath(); g.moveTo(x, y - a); g.lineTo(x, y + b); g.stroke();
      g.fillStyle = '#4a4e55'; g.fillText(name, x, h - 6);
    });
  }
  // a guide too long for the screen wraps onto rows; on paper it is still one line, which is easy to miss
  function wrapNote() {
    const rows = made ? S.guideLayout(made.cw.length, Math.floor($('guide').clientWidth || 0)).rows : 1;
    $('wrapnote').hidden = rows < 2;
    if (rows > 1) $('wrapnote').innerHTML = '<span><b>One line, ' + rows + ' rows.</b> The guide is split to fit your screen. On paper, draw every row on the same line, one after another, and finish with the end stroke.</span>';
  }
  function redraw() {
    if (tab === 'make') { drawGuide($('guide'), made); drawLegend(); wrapNote(); }
    if (tab === 'scan' && target) drawGuide($('sguide'), target, status);
    if (tab === 'test' && trial) drawGuide($('tguide'), trial.code);
    if (!$('big').hidden) drawGuide($('bigc'), made, null, window.innerWidth - 16);
  }
  let lastW = 0; setInterval(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; redraw(); } }, 300);
  $('how').addEventListener('toggle', redraw);

  // ---------- make ----------
  let size = 5, made = null;
  function setMade(data, isText) {
    made = { data, cw: S.encode(data), isText }; redraw();
    const G = made.cw.length;
    $('desc').textContent = (3 + 4 * G) + ' strokes: 2 to start, ' + G + ' groups of 4 (' + data.length + ' for the ' + (isText ? 'text' : 'ID') + ', ' + (G - data.length) + ' check groups that repair a mistake), 1 to end.';
  }
  function fromInput() {
    const t = $('text').value;
    if (!t.length) { $('err').textContent = 'Type up to ' + size + ' characters, or press Random ID.'; return; }
    if (/[^\x20-\x7e]/.test(t)) { $('err').textContent = 'Use plain letters, digits and punctuation: no accents or emoji.'; return; }
    $('err').textContent = ''; $('text').placeholder = ''; setMade(S.fromText(t, size), true);
  }
  $('text').addEventListener('input', fromInput);
  $('size').onchange = () => { size = +$('size').value; $('text').maxLength = size; if (!made || made.isText) { $('text').value = $('text').value.slice(0, size); fromInput(); } else $('rand').onclick(); };
  $('rand').onclick = () => { $('text').value = ''; $('err').textContent = ''; const d = crypto.getRandomValues(new Uint8Array(size)); setMade(d, false); $('text').placeholder = 'ID ' + hex(d); };
  $('large').onclick = () => { $('big').hidden = false; redraw(); };
  $('big').onclick = () => { $('big').hidden = true; };
  $('check').onclick = () => { if (made) aim({ ...made, why: 'check' }); };

  // ---------- reading ----------
  const video = $('video'), view = $('view'), ctx = view.getContext('2d', { willReadFrequently: true });
  let running = false, hits = [], lastShown = '', pauseUntil = 0;
  let target = null, status = null;      // target: the code being checked or tested; status: per group, from the last look
  async function startCam() {
    if (running) return;
    try {
      $('cam').disabled = true;
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
      video.srcObject = stream; await video.play();
      running = true; $('cam').textContent = 'Camera on'; view.style.display = 'block'; loop();
    } catch (e) { say('status', 'Could not start the camera: ' + esc(e.message) + '. This page needs camera permission and an https address.'); $('cam').disabled = false; }
  }
  function loop() {
    if (!running) return;
    let wait = 250;
    try { if (tab === 'scan' && !document.hidden && Date.now() > pauseUntil && video.readyState >= 2 && video.videoWidth) { grab(); wait = 50; } }
    catch (e) { say('status', 'error: ' + esc(e.message)); }
    setTimeout(loop, wait);
  }
  function grab() {
    const W = video.videoWidth, H = video.videoHeight;
    if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
    ctx.drawImage(video, 0, 0, W, H);
    return look(ctx.getImageData(0, 0, W, H));
  }
  function look(img) {
    const t0 = performance.now(), r = S.read(img); r.ms = Math.round(performance.now() - t0);
    paint(r, img.width); report(r); return r;
  }
  // per group: good (read and right), bad (differs from the code being checked), maybe (unreadable, or repaired)
  function groupStatus(r) {
    if (!r.raw) return null;
    if (target) return r.raw.length === target.cw.length ? r.raw.map((b, i) => b < 0 ? 'maybe' : b === target.cw[i] ? 'good' : 'bad') : null;
    if (r.ok) return r.raw.map((b, i) => r.fixed.includes(i) || r.erased.includes(i) ? 'maybe' : 'good');
    return r.raw.map(b => b < 0 ? 'maybe' : null);
  }
  function paint(r, W) {
    const lw = Math.max(2, W / 360), seg = (a, b, col, w, alpha) => { ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.globalAlpha = 1; };
    if (r.line) seg(r.line[0], r.line[1], '#2f81f7', lw, 0.7);
    for (const m of r.marks || []) seg(m.top, m.bottom, '#2f81f7', lw * 0.8, 0.75);
    const st = groupStatus(r);
    (r.spans || []).forEach((sp, g) => { if (sp) seg(sp[0], sp[1], st && COL[st[g]] || '#8b949e', lw * 4.5, 0.55); });
  }
  function hint(r) {
    if (r.stage === 'ink' || r.stage === 'line') return 'Looking for a code… hold the drawing flat and let its line fill most of the picture.';
    if (r.room && r.room < 2.7) return 'Found a line, but the strokes are very close together for how thick they are. Draw the code bigger, or use a thinner pen.';
    if (r.partial && r.partial.groups.length < 8) return 'Found ' + r.partial.groups.length + ' groups of strokes, but a code has 8 or 12. Is part of it out of view? If the guide had more than one row, every row goes on the same line.';
    if (r.stage === 'marks') return 'Found a line: ' + esc(r.reason) + '.';
    return 'Found a line of strokes, but it does not add up yet. Hold steady; if it stays like this, a group may be drawn wrong.';
  }
  function report(r) {
    const st = groupStatus(r);
    if (target) {
      if (st && st.some(Boolean)) { status = st; drawGuide($('sguide'), target, status); if (trial) trial.sawBad ||= st.includes('bad'); }
      let msg;
      if (r.ok && same(r.data, target.data)) {
        const bad = nums(st, 'bad'), weak = nums(st, 'maybe'), fix = bad.concat(weak).sort((a, b) => a - b);
        if (target.why === 'trial') return trialRead(r, fix);
        msg = !fix.length ? '<b class="ok">Your drawing reads correctly ✓</b> You are done.' :
          'It reads ✓, but only because the check groups repaired ' + listOf(fix) + (bad.length ? ' (red: drawn differently from the guide)' : '') + (weak.length ? (bad.length ? ', ' : ' ') + '(orange: unclear)' : '') + '. Redraw ' + (fix.length > 1 ? 'them' : 'it') + ' so the code still reads after a smudge.';
      } else if (r.ok) {
        msg = 'This is a different code (' + esc(shown(r.data)) + '). Is the right drawing in view?';
        if (trial && !trial.wrong.includes(hex(r.data))) trial.wrong.push(hex(r.data));
      } else if (st) {
        const bad = nums(st, 'bad'), maybe = nums(st, 'maybe');
        msg = cap((bad.length ? listOf(bad) + ' differ' + (bad.length === 1 ? 's' : '') + ' from the guide (red): compare stroke by stroke. ' : '') +
              (maybe.length ? listOf(maybe) + ' could not be read (orange): check there are 4 strokes and a clear gap on each side.' : '')) || 'Hold steady…';
      } else if (r.partial && r.partial.groups.length < target.cw.length) {
        const gs = r.partial.groups, n = gs.length, G = target.cw.length;
        status = target.cw.map((b, i) => i < n ? (gs[i] < 0 ? 'maybe' : gs[i] === b ? 'good' : 'bad') : null); drawGuide($('sguide'), target, status);
        const bad = nums(status, 'bad');
        msg = '<b>Not finished: ' + n + ' of the ' + G + ' groups are drawn.</b> ' + (bad.length ? cap(listOf(bad)) + ' differ' + (bad.length === 1 ? 's' : '') + ' from the guide (red). ' : 'So far they match the guide. ') +
              'Keep going on the same line with group ' + (n + 1) + ', then the end stroke. If the guide had more than one row, every row belongs on this one line.';
      } else msg = hint(r);
      say('status', msg); return;
    }
    if (!r.ok) { say('status', hint(r)); return; }
    const key = hex(r.data), now = Date.now();
    hits = hits.filter(h => now - h.t < 3000); hits.push({ key, t: now });
    if (hits.filter(h => h.key === key).length < 2) { say('status', 'Found a code, confirming…'); return; }
    say('status', 'Read ✓ <span class="dim">(' + r.ms + ' ms)</span>'); showResult(r);
  }
  function showResult(r) {
    const d = S.describe(r.data), rep = r.fixed.length + r.erased.length;
    say('result', '<div class="result"><div><div class="code">' + esc(d.text ?? d.hex) + '</div><div class="dim small">' + (d.text != null ? 'text' : 'ID') + ' · ' + (r.cw.length === 8 ? 'short' : 'long') + ' code' +
      (rep ? ' · ' + rep + ' group' + (rep > 1 ? 's' : '') + ' repaired' : '') + (r.reversed ? ' · read upside down' : '') + '</div></div><button class="sec" id="copy">Copy</button></div>');
    const key = hex(r.data);
    if (key !== lastShown) { lastShown = key; remember(key); if (navigator.vibrate) navigator.vibrate(60); }
  }
  document.addEventListener('click', ev => {
    if (ev.target.id === 'copy' && lastShown) { const d = S.describe(Uint8Array.from(lastShown.match(/../g).map(h => parseInt(h, 16)))); navigator.clipboard && navigator.clipboard.writeText(d.text ?? d.hex).then(() => { ev.target.textContent = 'Copied'; }, () => {}); }
    if (ev.target.id === 'hclear') { localStorage.removeItem(HKEY); lastShown = ''; renderHistory(); }
  });

  // checking or testing against one code: the guide shows above the camera, coloured group by group
  function aim(t) {
    target = t; status = null; hits = [];
    $('banner').hidden = false; $('sguide').hidden = false;
    say('bannertext', (t.why === 'trial' ? 'Test: reading ' : 'Checking ') + '<b>' + esc(shown(t.data)) + '</b>');
    $('stop').textContent = t.why === 'trial' ? 'Could not read it' : 'Stop checking';
    say('result', ''); say('status', 'Point the camera at the drawing.');
    go('scan'); startCam();
  }
  function unaim() { target = null; status = null; $('banner').hidden = true; $('sguide').hidden = true; say('status', 'Reading any code.'); }
  $('stop').onclick = () => { if (target && target.why === 'trial') trialEnd(false); else unaim(); };
  $('cam').onclick = startCam;

  // ---------- history ----------
  const HKEY = 'pc.history';
  const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleDateString(); };
  function remember(key) { const list = store.get(HKEY, []).filter(x => x.hex !== key); list.unshift({ hex: key, when: Date.now() }); store.set(HKEY, list.slice(0, 50)); renderHistory(); }
  function renderHistory() {
    const list = store.get(HKEY, []);
    if (!list.length) { say('history', 'Codes you read appear here.'); return; }
    say('history', list.map(x => '<div class="item"><code>' + esc(shown(Uint8Array.from(x.hex.match(/../g).map(h => parseInt(h, 16))))) + '</code><span class="dim small">' + ago(x.when) + '</span></div>').join('') +
      '<div class="row" style="margin-top:8px"><button class="sec" id="hclear">Clear</button></div>');
  }

  // ---------- tests with other people ----------
  // A code the person has not seen: letters and digits that are hard to confuse, so a tester can also read it out.
  const TKEY = 'pc.tests', CHARS = 'ACDEFHJKLMNPRTUVWXY34679';
  let trial = null, tick = null;
  function deviceName() { const m = navigator.userAgent.match(/\(([^)]+)\)/); return (m ? m[1].split(';').slice(0, 3).join(';') : navigator.userAgent).replace(/\s+/g, ' ').trim().slice(0, 60); }
  $('tstart').onclick = () => {
    const n = +$('tsize').value, text = Array.from(crypto.getRandomValues(new Uint8Array(n)), b => CHARS[b % CHARS.length]).join(''), data = S.fromText(text, n);
    trial = { code: { data, cw: S.encode(data), isText: true }, text, start: Date.now(), drawn: 0, tester: $('tester').value.trim(), pen: $('pen').value, surface: $('surface').value, wrong: [], sawBad: false };
    $('trun').hidden = false; $('tstart').disabled = true; redraw();
    clearInterval(tick); tick = setInterval(() => { if (trial && !trial.drawn) $('timer').textContent = clock(Date.now() - trial.start); }, 250);
    $('trun').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('tdone').onclick = () => { if (!trial) return; trial.drawn = Date.now(); aim({ ...trial.code, why: 'trial' }); };
  $('tcancel').onclick = () => { trial = null; clearInterval(tick); $('trun').hidden = true; $('tstart').disabled = false; $('timer').textContent = '0:00'; };
  function trialRead(r, fix) {
    const t = trial; trialEnd(true, fix);
    say('tlast', '<b class="ok">Read ✓</b> ' + esc(t.text) + ': drawn in ' + secs(t.drawn - t.start) + ', read ' + secs(Date.now() - t.drawn) + ' after pressing Done' + (fix.length ? ' (' + listOf(fix) + ' repaired by the check groups)' : '') + '.');
    if (navigator.vibrate) navigator.vibrate(60); go('test');
  }
  function trialEnd(ok, fix = []) {
    const t = trial; if (!t) return unaim();
    const now = Date.now(), list = store.get(TKEY, []);
    list.push({ when: new Date(t.start).toISOString(), tester: t.tester, pen: t.pen, surface: t.surface, size: t.code.data.length, code: t.text,
      draw_s: +((t.drawn - t.start) / 1000).toFixed(1), read_s: ok ? +((now - t.drawn) / 1000).toFixed(1) : null, read: ok,
      repaired: fix.join(' '), fixed_drawing: t.sawBad, wrong_reads: t.wrong.length, device: deviceName() });
    store.set(TKEY, list);
    trial = null; clearInterval(tick); $('trun').hidden = true; $('tstart').disabled = false; $('timer').textContent = '0:00';
    unaim(); renderTests();
    if (!ok) { say('tlast', '<b class="no">Not read</b> ' + esc(t.text) + ': recorded.'); go('test'); }
  }
  function renderTests() {
    const list = store.get(TKEY, []);
    if (!list.length) { say('tsummary', 'No tests yet.'); say('ttable', ''); return; }
    const okd = list.filter(x => x.read), draw = median(list.map(x => x.draw_s)), read = median(okd.map(x => x.read_s)), wrong = list.reduce((s, x) => s + x.wrong_reads, 0);
    say('tsummary', '<div class="stats">' +
      '<div class="stat"><b>' + okd.length + '/' + list.length + '</b>read</div>' +
      '<div class="stat"><b>' + (draw == null ? '–' : draw.toFixed(0) + ' s') + '</b>typical drawing time</div>' +
      '<div class="stat"><b>' + (read == null ? '–' : read.toFixed(1) + ' s') + '</b>typical reading time</div>' +
      '<div class="stat"><b class="' + (wrong ? 'no' : '') + '">' + wrong + '</b>wrong reads</div></div>');
    say('ttable', '<tr><th>Code</th><th>Read</th><th>Draw</th><th>Scan</th><th>Who</th><th>Pen</th><th>Surface</th></tr>' + list.slice().reverse().map(x =>
      '<tr><td class="mono">' + esc(x.code) + '</td><td class="' + (x.read ? 'ok' : 'no') + '">' + (x.read ? '✓' + (x.repaired ? ' (fixed ' + esc(x.repaired) + ')' : '') : '✗') + (x.wrong_reads ? ' <span class="no">wrong ×' + x.wrong_reads + '</span>' : '') +
      '</td><td>' + x.draw_s + ' s</td><td>' + (x.read_s == null ? '–' : x.read_s + ' s') + '</td><td>' + esc(x.tester || '–') + '</td><td>' + esc(x.pen) + '</td><td>' + esc(x.surface) + '</td></tr>').join(''));
  }
  $('texport').onclick = () => {
    const list = store.get(TKEY, []); if (!list.length) return;
    const cols = ['when', 'tester', 'pen', 'surface', 'size', 'code', 'draw_s', 'read_s', 'read', 'repaired', 'fixed_drawing', 'wrong_reads', 'device'];
    const cell = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const csv = [cols.join(',')].concat(list.map(x => cols.map(c => cell(x[c])).join(','))).join('\n') + '\n';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'pen-code-tests.csv'; document.body.appendChild(a); a.click(); a.remove();
  };
  $('tclear').onclick = () => { if (confirm('Delete all test results on this phone?')) { localStorage.removeItem(TKEY); renderTests(); } };

  // ---------- a drawing made here, for trying the reader without a pen or a camera ----------
  function demo(o = {}) {
    const code = target || made; if (!code) return null;
    const W = 1280, H = 720, g = S.geometry(code.cw, { rand: Math.random, level: o.level ?? 1 }, { mutate: o.mutate }), len = g.x1 - g.x0;
    const rot = o.rot ?? ((Math.random() - 0.5) * 0.5 + (Math.random() < 0.3 ? Math.PI : 0)), s = 0.85 * Math.min(W / (len * Math.abs(Math.cos(rot)) + 84 * Math.abs(Math.sin(rot))), H / (len * Math.abs(Math.sin(rot)) + 84 * Math.abs(Math.cos(rot))));
    view.width = W; view.height = H; view.style.display = 'block';
    ctx.fillStyle = '#e4ddcf'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(rot); ctx.scale(s, s); ctx.translate(-(g.x0 + g.x1) / 2, 0);
    ctx.strokeStyle = '#1d2024'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const ln of g.lines) { ctx.lineWidth = ln.w * (o.pen || 1); ctx.beginPath(); ln.pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }
    ctx.restore();
    pauseUntil = Date.now() + 5000; hits = [];
    const r = look(ctx.getImageData(0, 0, W, H));
    if (!target && r.ok) { say('status', 'Read ✓ <span class="dim">(' + r.ms + ' ms, a drawing made here)</span>'); showResult(r); }
    return r;
  }
  $('demo').onclick = () => { if (tab !== 'scan') go('scan'); demo(); };

  // ---------- start ----------
  fromInput(); renderHistory(); renderTests();
  go(['make', 'scan', 'test'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'make');

  // test hooks: read a still picture as if it came from the camera, or a drawing made here
  window.__pc = {
    read: img => { view.width = img.width; view.height = img.height; view.style.display = 'block'; ctx.putImageData(img, 0, 0); pauseUntil = Date.now() + 5000; const r = look(img); return { ok: r.ok, reason: r.reason, data: r.data && hex(r.data), raw: r.raw, ms: r.ms }; },
    demo: o => { const r = demo(o); return r && { ok: r.ok, reason: r.reason, text: r.ok ? shown(r.data) : null, raw: r.raw, fixed: r.fixed, erased: r.erased, room: r.room, ms: r.ms }; },
    trial: () => trial, tests: () => store.get(TKEY, []),
  };
})();
