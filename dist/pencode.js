/*! Pen code 0.1.0 · a code you draw with a pen and a phone camera reads · MIT licence · see SPEC.md */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PenCode = factory();
})(typeof self !== 'undefined' ? self : this, function () {
// rs.js — Reed-Solomon over GF(2^8), prim poly 0x11d. encode(msg, nsym) / decode(codeword, nsym).
const RS = (() => {
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  const div = (a, b) => { if (b === 0) throw new Error('div0'); return a === 0 ? 0 : EXP[(LOG[a] + 255 - LOG[b]) % 255]; };
  const pow = (a, n) => EXP[(LOG[a] * n) % 255];
  const inv = a => EXP[255 - LOG[a]];
  const polyMul = (p, q) => { const r = new Uint8Array(p.length + q.length - 1); for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) r[i + j] ^= mul(p[i], q[j]); return r; };
  const polyEval = (p, xv) => { let y = p[0]; for (let i = 1; i < p.length; i++) y = mul(y, xv) ^ p[i]; return y; };
  const gen = nsym => { let g = new Uint8Array([1]); for (let i = 0; i < nsym; i++) g = polyMul(g, new Uint8Array([1, pow(2, i)])); return g; };

  function encode(msg, nsym) {
    const g = gen(nsym), out = new Uint8Array(msg.length + nsym); out.set(msg);
    for (let i = 0; i < msg.length; i++) { const c = out[i]; if (c !== 0) for (let j = 1; j < g.length; j++) out[i + j] ^= mul(g[j], c); }
    out.set(msg); return out;
  }

  function syndromes(cw, nsym) { const s = new Uint8Array(nsym + 1); for (let i = 0; i < nsym; i++) s[i + 1] = polyEval(cw, pow(2, i)); return s; }

  // Berlekamp–Massey → error locator
  function errLocator(synd, nsym) {
    let errLoc = new Uint8Array([1]), oldLoc = new Uint8Array([1]);
    for (let i = 0; i < nsym; i++) {
      let delta = synd[i + 1];
      for (let j = 1; j < errLoc.length; j++) delta ^= mul(errLoc[errLoc.length - 1 - j], synd[i + 1 - j]);
      oldLoc = new Uint8Array([...oldLoc, 0]);
      if (delta !== 0) {
        if (oldLoc.length > errLoc.length) {
          let newLoc = oldLoc.map(v => mul(v, delta));
          oldLoc = errLoc.map(v => mul(v, inv(delta)));
          errLoc = newLoc;
        }
        const scaled = oldLoc.map(v => mul(v, delta));
        const n = Math.max(errLoc.length, scaled.length), r = new Uint8Array(n);
        for (let k = 0; k < n; k++) r[n - 1 - k] = (errLoc[errLoc.length - 1 - k] || 0) ^ (scaled[scaled.length - 1 - k] || 0);
        errLoc = r;
      }
    }
    while (errLoc.length && errLoc[0] === 0) errLoc = errLoc.slice(1);
    return errLoc;
  }

  // Errors-and-erasures decoder. `erasures` = array positions the receiver already distrusts.
  // Corrects e unknown errors plus s erasures when 2e + s <= nsym. Returns the message or null.
  // Polynomials here are lowest degree first. Position p of an n-byte codeword has locator X = α^(n-1-p).
  function decode(cw, nsym, erasures = []) {
    const out = Uint8Array.from(cw), n = cw.length, s = erasures.length;
    if (s > nsym) return null;
    const S = new Uint8Array(nsym); let clean = true;
    for (let j = 0; j < nsym; j++) { S[j] = polyEval(out, pow(2, j)); if (S[j]) clean = false; }
    if (clean) return out.slice(0, n - nsym);
    const mulLow = (p, q, max) => { const r = new Uint8Array(Math.min(max, p.length + q.length - 1)); for (let i = 0; i < p.length; i++) if (p[i]) for (let j = 0; j < q.length && i + j < r.length; j++) r[i + j] ^= mul(p[i], q[j]); return r; };
    let gamma = new Uint8Array([1]);                                   // erasure locator Γ(x) = Π (1 - X x)
    for (const p of erasures) gamma = mulLow(gamma, new Uint8Array([1, pow(2, n - 1 - p)]), nsym + 1);
    const T = mulLow(S, gamma, nsym);                                  // modified syndromes
    // Berlekamp–Massey on T[s..nsym-1] → error locator Λ
    const N = nsym - s; let C = [1], B = [1], L = 0, m = 1, bb = 1;
    for (let k = 0; k < N; k++) {
      let d = T[k + s] || 0; for (let i = 1; i <= L; i++) if (C[i]) d ^= mul(C[i], T[k + s - i] || 0);
      if (d === 0) { m++; continue; }
      const coef = div(d, bb), Cn = C.slice(); while (Cn.length < B.length + m) Cn.push(0);
      for (let i = 0; i < B.length; i++) Cn[i + m] ^= mul(coef, B[i]);
      if (2 * L <= k) { B = C; bb = d; L = k + 1 - L; m = 1; } else m++;
      C = Cn;
    }
    if (2 * L > N) return null;
    const psi = mulLow(Uint8Array.from(C), gamma, nsym + 2);           // errata locator Ψ = ΛΓ
    let deg = psi.length - 1; while (deg > 0 && psi[deg] === 0) deg--;
    if (deg !== L + s) return null;
    const evalLow = (p, x) => { let y = 0; for (let i = p.length - 1; i >= 0; i--) y = mul(y, x) ^ p[i]; return y; };
    const pos = []; for (let p = 0; p < n; p++) if (evalLow(psi, inv(pow(2, n - 1 - p))) === 0) pos.push(p);
    if (pos.length !== deg) return null;
    const omega = mulLow(S, psi, nsym);                                // evaluator Ω = SΨ mod x^nsym
    const dpsi = new Uint8Array(Math.max(1, psi.length - 1)); for (let i = 1; i < psi.length; i += 2) dpsi[i - 1] = psi[i];   // formal derivative
    for (const p of pos) {
      const X = pow(2, n - 1 - p), Xi = inv(X), den = evalLow(dpsi, Xi); if (den === 0) return null;
      out[p] ^= mul(X, div(evalLow(omega, Xi), den));
    }
    for (let j = 0; j < nsym; j++) if (polyEval(out, pow(2, j)) !== 0) return null;
    return out.slice(0, n - nsym);
  }

  return { encode, decode };
})();

// pencode.js — a code people draw with a pen and a camera reads: marks along one line.
// Encoder, guide drawing and camera reader. Needs rs.js (Reed-Solomon). The format is described in SPEC.md.
//
// THE CODE
//   Draw a straight line (the stem). Along it, draw marks. A mark is one of four kinds and carries 2 bits:
//     short   a short tick through the line                     00
//     up      a long stroke from the line upward                01
//     down    a long stroke from the line downward              10
//     across  a long stroke through the line, both ways         11
//   Four marks, then a clear gap (two and a half steps): one byte, highest bits first. A group with the wrong
//   number of marks is known to be unreadable; it cannot shift the groups after it.
//   The line starts with two "across" strokes and ends with one, each set apart by a gap. That gives the reading
//   direction: seen upside down the pair is at the other end, and the reader turns the line round.
//   Sizes:  8 groups = 5 data bytes + 3 check bytes (35 strokes)  ·  12 groups = 8 data bytes + 4 check bytes (51).
//   Check bytes are Reed-Solomon over GF(256). The reader accepts a line only if one check byte is left unspent:
//   8 groups: one misdrawn group, or up to two unreadable ones. 12 groups: one misdrawn plus one unreadable, or
//   up to three unreadable. Anything worse is refused, not guessed.
//
// THE READER (read)
//   grey → ink (darker than its surroundings, solid areas dropped) → the strongest straight lines (Hough) → for
//   each candidate: follow the stem, straighten it, remove it; what is left attached to it are the marks → how
//   far each reaches above and below gives its kind → gaps give the groups → the check bytes decide. A line that
//   is not a code (a paper edge, a ruled line, an underline) fails and the next one is tried.
const PenCode = (() => {
  const RSC = typeof RS !== 'undefined' ? RS : require('./rs.js');
  const SHORT = 0, UP = 1, DOWN = 2, ACROSS = 3;
  const SIZES = { 5: { data: 5, check: 3, groups: 8 }, 8: { data: 8, check: 4, groups: 12 } };       // by data bytes
  const BY_GROUPS = { 8: SIZES[5], 12: SIZES[8] };
  // Proportions, in units of the drawing. Marks 12 apart, 30 between groups, long strokes 30 from the line,
  // short ticks 8. Relative to the second start stroke: group g starts at 30 + 66·g; the end stroke is 30 past
  // the last mark.
  const U = { pitch: 12, gap: 30, long: 30, short: 8, pen: 2.4 };
  const GP = 3 * U.pitch + U.gap, HALF = 1.5 * U.pitch;

  // ---------- codec ----------
  function encode(data) { const s = SIZES[data.length]; if (!s) throw new Error('a code holds 5 or 8 bytes'); return RSC.encode(Uint8Array.from(data), s.check); }
  const kindsOf = b => [(b >> 6) & 3, (b >> 4) & 3, (b >> 2) & 3, b & 3];
  const byteOf = k => (k[0] << 6) | (k[1] << 4) | (k[2] << 2) | k[3];
  // groups: one byte per group, or -1 where the group could not be read. spare: check bytes that must stay unspent
  // (1 for a reading taken as drawn; the reader asks for 2 when it has guessed, e.g. set unsure groups aside)
  function decodeGroups(gs, spare = 1) {
    const s = BY_GROUPS[gs.length]; if (!s) return null;
    const erased = [], cw = Uint8Array.from(gs.map((g, i) => g < 0 ? (erased.push(i), 0) : g));
    if (erased.length > s.check - spare) return null;
    let msg; try { msg = RSC.decode(cw, s.check, erased); } catch (_) { return null; }
    if (!msg) return null;
    const good = RSC.encode(msg, s.check), fixed = [];
    for (let i = 0; i < cw.length; i++) if (!erased.includes(i) && good[i] !== cw[i]) fixed.push(i);
    if (2 * fixed.length + erased.length > s.check - spare) return null;       // keep check bytes unspent
    return { data: Uint8Array.from(msg), cw: good, fixed, erased };
  }
  // what a code's bytes mean to a person: text if it is all printable, otherwise hex
  function describe(data) {
    const printable = Array.from(data).every(b => b >= 32 && b < 127);
    return printable ? { text: String.fromCharCode(...data).replace(/ +$/, '') } : { hex: Array.from(data, b => b.toString(16).padStart(2, '0')).join('') };
  }
  function fromText(t, size = 5) { const out = new Uint8Array(size).fill(32); for (let i = 0; i < Math.min(size, t.length); i++) out[i] = t.charCodeAt(i) & 127; return out; }

  // ---------- geometry ----------
  // The strokes of a code as polylines in drawing units (y grows downward), for a test's own rasteriser.
  // hand (optional): { rand: () => [0,1), level: 1 } — strokes are then placed, slanted, sized and bent as a hand
  // would; level scales how careless. o.mutate(marks) may change the list of marks before they are drawn.
  function layout(cw) {
    const marks = [{ x: 0, kind: ACROSS, group: -1 }, { x: U.pitch, kind: ACROSS, group: -1 }];
    for (let g = 0; g < cw.length; g++) { const k = kindsOf(cw[g]); for (let s = 0; s < 4; s++) marks.push({ x: U.pitch + U.gap + g * GP + s * U.pitch, kind: k[s], group: g, slot: s }); }
    marks.push({ x: U.pitch + U.gap + (cw.length - 1) * GP + 3 * U.pitch + U.gap, kind: ACROSS, group: -2 });
    return marks;
  }
  function geometry(cw, hand = null, o = {}) {
    const r = hand ? hand.rand : () => 0.5, lv = hand ? hand.level || 1 : 0, j = a => (r() * 2 - 1) * a * lv;
    let marks = layout(cw); if (o.mutate) marks = o.mutate(marks) || marks;
    const xEnd = Math.max(...marks.map(m => m.x)), x0 = -14, x1 = xEnd + 14, lines = [];
    const amp = j(2.5), ph = r() * 6.28, lam = 180 + r() * 260, bow = j(5), mid = (x0 + x1) / 2, half = (x1 - x0) / 2;
    const stemY = x => amp * Math.sin(ph + x / lam * 6.28) + bow * (((x - mid) / half) ** 2 - 0.4);
    const stem = []; for (let x = x0; x <= x1 + 0.01; x += 6) stem.push([x, stemY(x)]);
    lines.push({ pts: stem, w: U.pen * (1 + j(0.25)), stem: true });
    // o.sloppy: drawn quickly and roughly, as people really do. The start pair and the end stroke sit no further from
    // the groups than the groups from each other, long strokes vary more in length, short ticks are uneven and often
    // longer on one side, and now and then the far half of a stroke is drawn as a separate piece that misses the line.
    const sl = !!o.sloppy, shift = {};                              // a whole group drawn a little early or late
    for (const m of marks) {
      if (!(m.group in shift)) shift[m.group] = m.group === -1 ? (sl ? U.gap * (0.45 + 0.3 * r()) : 0) : m.group === -2 ? (sl ? -U.gap * (0.45 + 0.3 * r()) : 0) : j(sl ? 5 : 3);
      const xx = m.x + shift[m.group] + j(sl ? 2.5 : 2), slant = j(sl ? 0.3 : 0.24), len = () => U.long * (sl ? 0.7 + 0.45 * r() : 1 + j(0.25)), w = U.pen * (1 + j(0.3)), sy = stemY(xx);
      let a, b;                                                     // how far it reaches above and below the line
      if (m.kind === ACROSS) { a = len(); b = len(); }
      else if (m.kind === UP) { a = len(); b = lv ? (-2 + r() * 5) * lv : 0; }      // < 0: stops short of the line; > 0: overshoots
      else if (m.kind === DOWN) { b = len(); a = lv ? (-2 + r() * 5) * lv : 0; }
      else if (sl) { const big = U.short * (1 + 0.6 * r()), small = U.short * (0.25 + 0.7 * r()); [a, b] = r() < 0.5 ? [big, small] : [small, big]; }
      else { a = U.short * (1 + j(0.3)); b = U.short * (1 + j(0.3)); }
      const top = [xx + Math.sin(slant) * a, sy - Math.cos(slant) * a], bot = [xx - Math.sin(slant) * b, sy + Math.cos(slant) * b], bend = j(1.5);
      if (m.kind === SHORT && o.dots) lines.push({ pts: [[xx - 0.5, sy], [xx + 0.5, sy]], w: 7.5 * (1 + j(0.2)) });      // a fat dot instead of a tick
      else if (sl && m.kind === ACROSS && r() < 0.3) {              // the lower half as its own piece, starting a little below the line
        const g = 2.5 + 3 * r(), from = [xx - Math.sin(slant) * g + j(1.5), sy + Math.cos(slant) * g];
        lines.push({ pts: [top, [xx, sy]], w }); lines.push({ pts: [from, bot], w });
      }
      else lines.push({ pts: [top, [(top[0] + bot[0]) / 2 + bend, (top[1] + bot[1]) / 2], bot], w });
    }
    return { lines, marks, x0, x1, top: -U.long * 1.35, bottom: U.long * 1.35 };
  }

  // Draw a code on a canvas as a guide to copy. On a narrow canvas it wraps onto several rows: on paper the rows
  // are still ONE line. o: { ink, dim, colors: per-group colour, labels: per-group text }. Returns the height used.
  function guideLayout(G, width) {
    const rows = Math.max(1, Math.ceil(G / Math.max(2, Math.floor((width / 0.82 - 100) / GP)))), per = Math.ceil(G / rows);
    const s = Math.min(1.5, width / (100 + per * GP)), rowH = (2 * U.long + 44) * s;
    const top = rows > 1 ? 12 * s : 0;
    return { rows, per, s, rowH, top, height: Math.ceil(top + rows * rowH) };
  }
  function draw(ctx, cw, width, o = {}) {
    const ink = o.ink || '#111', dim = o.dim || '#888', G = cw.length, { rows, per, s, rowH, top, height } = guideLayout(G, width);
    ctx.lineCap = 'round'; ctx.font = Math.round(Math.max(11, 11 * s)) + 'px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center';
    const line = (x1, y1, x2, y2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1 * s, y1); ctx.lineTo(x2 * s, y2); ctx.stroke(); };
    for (let row = 0; row < rows; row++) {
      const y = top + row * rowH + (U.long + 8) * s, n = Math.min(per, G - row * per), first = row === 0, last = row === rows - 1, xg = 56, xe = xg + n * GP;
      line(8, y, last ? xe + 14 : xe + 6, y, 2 * s, dim);
      if (!last) {                                    // the line runs on: an arrow and a note, so the next row is not missed
        const ax = xe + 6, cont = o.cont || '#8250df';
        line(ax - 7, y - 5 * s, ax, y, 2 * s, cont); line(ax - 7, y + 5 * s, ax, y, 2 * s, cont);
        ctx.save(); ctx.fillStyle = cont; ctx.textAlign = 'right'; ctx.font = 'bold ' + Math.round(Math.max(11, 11 * s)) + 'px system-ui, sans-serif';
        ctx.fillText('keep going on the same line ↓', ax * s, y - (U.long + 2) * s); ctx.restore();
      }
      const m = (x, kind, col) => { const a = kind === SHORT ? U.short : kind === DOWN ? 0 : U.long, b = kind === SHORT ? U.short : kind === UP ? 0 : U.long; line(x, y - a * s, x, y + b * s, U.pen * s * 1.1, col); };
      ctx.fillStyle = dim;
      if (first) { m(14, ACROSS, dim); m(14 + U.pitch, ACROSS, dim); ctx.fillText('start', 20 * s, y + (U.long + 18) * s); }
      else { ctx.save(); ctx.fillStyle = o.cont || '#8250df'; ctx.textAlign = 'left'; ctx.font = 'bold ' + Math.round(Math.max(11, 11 * s)) + 'px system-ui, sans-serif'; ctx.fillText('↳ same line', 8 * s, y - (U.long + 2) * s); ctx.restore(); }
      for (let i = 0; i < n; i++) { const g = row * per + i, k = kindsOf(cw[g]), col = o.colors && o.colors[g] || ink;
        for (let q = 0; q < 4; q++) m(xg + i * GP + q * U.pitch, k[q], col);
        ctx.fillStyle = o.colors && o.colors[g] || dim; ctx.fillText(o.labels ? o.labels[g] : String(g + 1), (xg + i * GP + HALF) * s, y + (U.long + 18) * s); }
      ctx.fillStyle = dim;
      if (last) { m(xe, ACROSS, dim); ctx.fillText('end', xe * s, y + (U.long + 18) * s); }
    }
    return height;
  }

  // ---------- reader ----------
  const median = a => { if (!a.length) return 0; const s = Array.from(a).sort((x, y) => x - y); return s[s.length >> 1]; };
  // img: ImageData-like { width, height, data (RGBA) } or { width, height, gray (Uint8Array) }.
  function toGray(img, maxDim) {
    const W = img.width, H = img.height, k = Math.max(1, Math.ceil(Math.max(W, H) / maxDim)), w = Math.floor(W / k), h = Math.floor(H / k), g = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0;
      for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) { const i = (y * k + dy) * W + x * k + dx; s += img.gray ? img.gray[i] : (img.data[i * 4] * 77 + img.data[i * 4 + 1] * 150 + img.data[i * 4 + 2] * 29) >> 8; }
      g[y * w + x] = s / (k * k); }
    return { w, h, g, k };
  }
  // ink = clearly darker than the average around it (lighter, for chalk on a dark surface); then anything thick in
  // both directions (a shadow, the band along a paper edge, a filled shape) is dropped: a pen line is thin one way
  function inkMask(g, w, h, invert) {
    const W1 = w + 1, I = new Float64Array(W1 * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
    const r = Math.max(8, Math.round(Math.max(w, h) / 64)), m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const mean = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((y1 - y0) * (x1 - x0)), v = g[y * w + x];
        if (invert ? (v > mean * 1.25 && v - mean > 12) : (v < mean * 0.8 && mean - v > 10)) m[y * w + x] = 1; } }
    const T = Math.max(8, Math.round(Math.max(w, h) / 80)), wide = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { let e = x; while (e < w && m[y * w + e]) e++; if (e - x > T) for (let q = x; q < e; q++) wide[y * w + q] = 1; x = e; }
    let n = 0;
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (m[y * w + x]) { let e = y; while (e < h && m[e * w + x]) e++; if (e - y > T) for (let q = y; q < e; q++) if (wide[q * w + x]) wide[q * w + x] = 2; y = e; }
    for (let i = 0; i < m.length; i++) { if (wide[i] === 2) m[i] = 0; else if (m[i]) n++; }
    return { m, n };
  }
  // strongest straight lines among the ink: [{ theta, rho, votes }], rho = x·cos + y·sin
  function hough(m, w, h, K) {
    const pts = []; for (let i = 0; i < m.length; i++) if (m[i]) pts.push(i);
    if (pts.length < 60) return [];
    const stride = Math.max(1, Math.floor(pts.length / 9000)), NT = 180, D = Math.ceil(Math.hypot(w, h)), NR = D + 1, acc = new Uint16Array(NT * NR);
    const cs = new Float32Array(NT), sn = new Float32Array(NT); for (let t = 0; t < NT; t++) { cs[t] = Math.cos(t * Math.PI / NT); sn[t] = Math.sin(t * Math.PI / NT); }
    for (let p = 0; p < pts.length; p += stride) { const x = pts[p] % w, y = (pts[p] - x) / w; for (let t = 0; t < NT; t++) acc[t * NR + ((x * cs[t] + y * sn[t] + D) >> 1)]++; }
    const cand = []; for (let t = 0; t < NT; t++) for (let r = 1; r < NR - 1; r++) { const v = acc[t * NR + r]; if (v >= 14) cand.push([v + ((acc[t * NR + r - 1] + acc[t * NR + r + 1]) >> 1), t, r]); }
    cand.sort((a, b) => b[0] - a[0]);
    const out = [];
    for (const [s, t, r] of cand) {
      if (out.length >= K) break;
      const rho = r * 2 - D + 1, near = out.some(o => { let dt = Math.abs(o.t - t), dr = Math.abs(o.rho - rho); if (dt > NT / 2) { dt = NT - dt; dr = Math.abs(o.rho + rho); } return dt <= 4 && dr <= 16; });
      if (!near) out.push({ t, theta: t * Math.PI / NT, rho, votes: s * stride });
    }
    return out;
  }

  // Candidate stems from shape rather than votes. A drawn code is one long, thin connected shape (the strokes touch
  // the stem), while busy surroundings (printed patterns, fabric, hair, wood grain) give many collinear bits that can
  // outvote a real stem in the Hough transform. Each connected piece of ink that is long and thin for its length is
  // fitted on its own; the thinnest come first.
  function shapeLines(m, w, h, minExt, K) {
    const lab = new Uint8Array(w * h), stack = [], found = [];
    for (let p0 = 0; p0 < m.length; p0++) { if (!m[p0] || lab[p0]) continue;
      const px = []; stack.push(p0); lab[p0] = 1;
      while (stack.length) { const p = stack.pop(), x = p % w, y = (p - x) / w; px.push(p);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy * w + xx; if (m[q] && !lab[q]) { lab[q] = 1; stack.push(q); } } }
      if (px.length < 60) continue;
      let sx = 0, sy = 0; for (const p of px) { sx += p % w; sy += (p - p % w) / w; } const mx = sx / px.length, my = sy / px.length;
      let cxx = 0, cyy = 0, cxy = 0; for (const p of px) { const x = p % w - mx, y = (p - p % w) / w - my; cxx += x * x; cyy += y * y; cxy += x * y; }
      const th = 0.5 * Math.atan2(2 * cxy, cxx - cyy), ca = Math.cos(th), sa = Math.sin(th);
      let lo = Infinity, hi = -Infinity, s2 = 0; for (const p of px) { const x = p % w - mx, y = (p - p % w) / w - my, a = x * ca + y * sa, b = -x * sa + y * ca; if (a < lo) lo = a; if (a > hi) hi = a; s2 += b * b; }
      const ext = hi - lo; if (ext < minExt) continue;
      found.push({ px, thin: Math.sqrt(s2 / px.length) / ext });
    }
    found.sort((a, b) => a.thin - b.thin);
    const out = [], one = new Uint8Array(w * h);
    for (const f of found.slice(0, K)) { for (const p of f.px) one[p] = 1; for (const c of hough(one, w, h, 2)) out.push(c); for (const p of f.px) one[p] = 0; }
    return out;
  }

  // marks: [{ u, up, dn }] in order along the line (pixels). Gives each a kind: which sides are long.
  // Hands are loose about lengths: short ticks drawn half as long as the long strokes, or on one side only, and long
  // strokes that fall short. The split point between short and long adapts to the drawing but stays between 0.42 and
  // 0.7 of a typical long stroke. Each mark also gets a margin: how clearly its sides are short or long (log distance
  // from the split point). Marks near the split, and lopsided ticks with a real piece on both sides that are not long,
  // are unsure; the decoder may later treat their groups as unknown rather than trust the guess.
  function classify(marks) {
    const ex = [], sides = []; for (const k of marks) { if (k.up > 0) { ex.push(Math.log(k.up)); sides.push(k.up); } if (k.dn > 0) { ex.push(Math.log(k.dn)); sides.push(k.dn); } }
    if (!ex.length) { for (const k of marks) { k.kind = SHORT; k.margin = 0; } return; }
    let lo = Math.min(...ex), hi = Math.max(...ex);
    for (let it = 0; it < 10; it++) { const mid = (lo + hi) / 2; let sl = 0, nl = 0, sh = 0, nh = 0; for (const x of ex) { if (x < mid) { sl += x; nl++; } else { sh += x; nh++; } } if (nl) lo = sl / nl; if (nh) hi = sh / nh; }
    sides.sort((a, b) => a - b); const L = sides[Math.floor(sides.length * 0.7)];      // a typical long stroke: most sides are long ones
    const adapt = hi - lo > 0.64 ? Math.exp((lo + hi) / 2) : Math.exp(hi) * 0.5;     // two clear lengths, or only long ones
    const thr = Math.min(0.7 * L, Math.max(0.42 * L, adapt)), lt = Math.log(thr);
    for (const k of marks) { const a = k.up > thr, b = k.dn > thr; k.kind = a && b ? ACROSS : a ? UP : b ? DOWN : SHORT;
      const m = s => s > 0 ? Math.abs(Math.log(s) - lt) : 9; let margin = Math.min(m(k.up), m(k.dn));
      const small = Math.min(k.up, k.dn), big = Math.max(k.up, k.dn);
      if (small >= 0.25 * L && big < 0.85 * L && k.kind !== ACROSS) margin = Math.min(margin, 0.1);   // lopsided tick: short or long is a guess
      k.margin = margin; }
  }
  // Marks → groups. Returns { tries: [{ groups: [byte | -1], members: [[mark, …]], reversed, by }] } or { fail: reason }.
  // Two ways, in this order. By count: a line with exactly the right number of marks is cut into fours, whatever
  // the spacing. By gaps: otherwise the gaps between groups place each cluster of marks on the grid of groups, so a
  // missing or extra mark spoils only its own group.
  function parse(marks0) {
    const n = marks0.length;
    if (n < 20) return { fail: 'only ' + n + ' marks on the line' };
    classify(marks0);
    const flip = [SHORT, DOWN, UP, ACROSS];
    const view = rev => rev ? marks0.slice().reverse().map(k => ({ u: -k.u, kind: flip[k.kind], src: k })) : marks0.map(k => ({ u: k.u, kind: k.kind, src: k }));
    // soft: per group, how sure its marks are (the smallest margin), so the least sure groups can be set aside
    const pack = (members, rev, by, padded = 0) => ({ groups: members.map(ms => ms.length === 4 ? byteOf(ms.map(k => k.kind)) : -1), soft: members.map(ms => ms.length === 4 ? Math.min(...ms.map(k => k.src.margin)) : 0), members: members.map(ms => ms.map(k => k.src)), reversed: rev, by, padded });
    const longish = k => k.kind !== SHORT;                 // start and end strokes carry no data: a long stroke on either side will do
    const byGaps = (marks) => {
      const gaps = []; for (let i = 1; i < marks.length; i++) gaps.push(marks[i].u - marks[i - 1].u);
      // the usual distance between marks near gap i: the middle one of the nearby gaps that are plain steps inside
      // a group. Most gaps on the whole line are such steps, so their median says roughly how big one is; gaps
      // between groups, double steps (a missing mark) and half steps (a stray mark) fall outside and are set aside.
      const all = median(gaps), step = i => { const near = gaps.slice(Math.max(0, i - 7), i + 8).filter(g => g > 0.55 * all && g < 1.6 * all); return near.length >= 3 ? median(near) : all; };
      const cl = [[marks[0]]];
      for (let i = 1; i < marks.length; i++) { if (gaps[i - 1] > 1.75 * step(i - 1)) cl.push([]); cl[cl.length - 1].push(marks[i]); }
      // people often leave no gap after the start pair or before the end stroke: split those off their group
      if (cl[0].length > 2) cl.splice(1, 0, cl[0].splice(2));
      if (cl[cl.length - 1].length > 1) { const lc = cl[cl.length - 1]; cl.splice(cl.length - 1, 0, lc.splice(0, lc.length - 1)); }
      const first = cl[0], last = cl[cl.length - 1];
      if (cl.length < 4 || first.length !== 2 || last.length !== 1 || !first.every(longish) || !longish(last[0])) return null;
      // pixels per drawing unit near a mark: from the usual step there
      const at = new Map(); marks.forEach((k, i) => at.set(k, i)); const scaleAt = k => step(Math.min(gaps.length - 1, at.get(k))) / U.pitch;
      // place every cluster on the grid of groups, measuring from the last group that was complete
      const members = []; let ancU = first[1].u, ancX = 0;
      const put = (g, ms) => { while (members.length < g) members.push([]); if (members.length === g) members.push(ms); else members[members.length - 1] = members[members.length - 1].concat(ms); };
      for (let c = 1; c < cl.length - 1; c++) {
        const ms = cl[c], k = ms.length, sc = scaleAt(ms[0]), x = u => ancX + (u - ancU) / sc;
        if (k >= 7) {                                                                  // a gap between groups was not left: split evenly
          const q = Math.round(k / 4), g0 = Math.max(members.length, Math.round((x(ms[0].u) - U.gap) / GP));
          for (let i = 0; i < q; i++) put(g0 + i, k === 4 * q ? ms.slice(i * 4, i * 4 + 4) : i ? [] : ms);
          if (k === 4 * q) { const l4 = ms.slice(-4); ancU = (l4[0].u + l4[3].u) / 2; ancX = U.gap + HALF + (g0 + q - 1) * GP; }
          continue;
        }
        const mid = (ms[0].u + ms[k - 1].u) / 2, g = Math.max(0, Math.round((x(mid) - U.gap - HALF) / GP));
        put(g, ms);
        if (k === 4 && g === members.length - 1) { ancU = mid; ancX = U.gap + HALF + g * GP; }
      }
      const G = Math.round((ancX + (last[0].u - ancU) / scaleAt(last[0]) - U.gap) / GP);     // where the end stroke says the groups stop
      while (members.length < G) members.push([]);
      if (BY_GROUPS[members.length]) return { members, padded: 0 };
      // groups missing at the end (the end stroke drawn too early, or the last row of a wrapped guide left out):
      // they count as unreadable groups, which the check strokes may fill in. More than that is refused.
      const want = members.length < 8 ? 8 : members.length < 12 ? 12 : 0, missing = want - members.length;
      if (want && missing <= BY_GROUPS[want].check - 1) return { members: members.concat(Array.from({ length: missing }, () => [])), padded: missing, count: members.length };
      return { count: members.length, members };
    };
    const pairFirst = marks0[1].u - marks0[0].u < marks0[n - 1].u - marks0[n - 2].u, tries = []; let count = 0, partial = null;
    if (n === 35 || n === 51) { const rev = !pairFirst, m = view(rev);
      if (longish(m[0]) && longish(m[1]) && longish(m[n - 1])) { const members = []; for (let i = 2; i < n - 1; i += 4) members.push(m.slice(i, i + 4)); tries.push(pack(members, rev, 'count')); } }
    for (const rev of [!pairFirst, pairFirst]) { const r = byGaps(view(rev)); if (!r) continue;
      if (r.members && BY_GROUPS[r.members.length]) tries.push(pack(r.members, rev, 'gaps', r.padded));
      if (r.count && !count) { count = r.count; partial = pack(r.members.slice(0, r.count), rev, 'gaps'); } }
    const tooFew = count && count < 8 ? ' (if the guide had more than one row, every row goes on the same line)' : '';
    return tries.length ? { tries, partial, count } : { fail: count ? count + ' groups found; a code has 8 or 12' + tooFew : 'no start and end strokes: two long strokes at the start, one at the end', partial };
  }

  // Follow one candidate line and try to read it as a code.
  function tryLine(m, w, h, cand, o) {
    const c = Math.cos(cand.theta), s = Math.sin(cand.theta), rho = cand.rho;
    const at = (u, v) => { const x = Math.round((rho + v) * c - u * s), y = Math.round((rho + v) * s + u * c); return x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x] : 0; };
    let uMin = Infinity, uMax = -Infinity;
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) { const u = -x * s + y * c; uMin = Math.min(uMin, u); uMax = Math.max(uMax, u); }
    uMin = Math.floor(uMin); uMax = Math.ceil(uMax);
    const N = uMax - uMin + 1, cap = Math.max(6, Math.max(w, h) / 70), none = reason => ({ ok: false, stage: 'line', reason, nMarks: 0 });
    // 1. Where the Hough line runs through ink: the longest stretch gives a place to start and the line's thickness.
    const runAt = (u, v0, W) => { let hit = null; for (let d = 0; d <= W && hit === null; d++) { if (at(u, v0 + d)) hit = v0 + d; else if (d && at(u, v0 - d)) hit = v0 - d; }
      if (hit === null) return null; let a = hit, b = hit; while (hit - a < 40 && at(u, a - 1)) a--; while (b - hit < 40 && at(u, b + 1)) b++; return [a, b]; };
    const seedHit = new Uint8Array(N), seedRun = new Float32Array(N), seedMid = new Float32Array(N), lens = [];
    for (let i = 0; i < N; i++) { const r = runAt(uMin + i, 0, 8); if (r) { seedHit[i] = 1; seedRun[i] = r[1] - r[0] + 1; seedMid[i] = (r[0] + r[1]) / 2; if (seedRun[i] < 40) lens.push(seedRun[i]); } }
    let sa = 0, sb = -1; { let a = -1, gap = 0; for (let i = 0; i <= N; i++) { if (i < N && seedHit[i]) { if (a < 0) a = i; gap = 0; } else if (a >= 0 && (++gap > 14 || i === N)) { const b = i - gap; if (b - a > sb - sa) { sa = a; sb = b; } a = -1; gap = 0; } } }
    if (sb - sa < o.minLen / 3 || lens.length < 40) return none('no long thin line');
    lens.sort((a, b) => a - b); const thick = lens[Math.floor(lens.length * 0.35)], lim = Math.min(cap, Math.max(4, 1.8 * thick + 2));
    if (thick > cap) return none('no long thin line');
    // 2. Follow the stem both ways from the middle of that stretch. A hand-drawn line wanders: the next position is
    //    predicted from a straight fit to the last stretch of it, and only places where the ink is thin (the stem
    //    alone, not a mark crossing it) steer the prediction.
    let seed = -1; for (let d = 0; d < (sb - sa) / 2 && seed < 0; d++) for (const i of [((sa + sb) >> 1) + d, ((sa + sb) >> 1) - d]) if (seedHit[i] && seedRun[i] <= lim) { seed = i; break; }
    if (seed < 0) return none('no long thin line');
    const cen = new Float32Array(N).fill(NaN), est = new Float32Array(N).fill(NaN), runLen = new Float32Array(N), W = Math.max(4, Math.round(1.5 * thick) + 2);
    const walk = dir => { const hist = [[seed, seedMid[seed]]]; let gap = 0, last = seed;
      for (let i = seed + dir; i >= 0 && i < N; i += dir) {
        let v = hist[hist.length - 1][1];
        if (hist.length >= 10) { let sx = 0, sy = 0, sxx = 0, sxy = 0; const n = hist.length; for (const [x, y] of hist) { sx += x; sy += y; sxx += x * x; sxy += x * y; } const den = n * sxx - sx * sx, b = den ? (n * sxy - sx * sy) / den : 0; v = (sy - b * sx) / n + b * i; }
        est[i] = v; const r = runAt(uMin + i, Math.round(v), W);
        if (!r) { if (++gap > 14) break; continue; }
        gap = 0; last = i;
        if (r[1] - r[0] + 1 <= lim) { cen[i] = (r[0] + r[1]) / 2; runLen[i] = r[1] - r[0] + 1; hist.push([i, cen[i]]); if (hist.length > 36) hist.shift(); }
      }
      return last; };
    cen[seed] = est[seed] = seedMid[seed]; runLen[seed] = seedRun[seed];
    const ia = walk(-1), ib = walk(1);
    if (ib - ia < o.minLen) return none('no long thin line');
    const Lu = ib - ia + 1, t0 = Math.max(1, median(Array.from(runLen.subarray(ia, ib + 1)).filter(x => x > 0)));
    // the stem's centre at every step: a running median of the thin places, the prediction where there are none
    const vc = new Float32Array(Lu);
    for (let i = 0; i < Lu; i++) { const res = []; for (let k = Math.max(ia, ia + i - 9); k <= Math.min(ib, ia + i + 9); k++) if (!isNaN(cen[k])) res.push(cen[k]); vc[i] = res.length >= 3 ? median(res) : est[ia + i]; }
    // the straightened strip around the stem, with the stem itself removed
    const Hs = Math.min(220, Math.round(0.16 * Lu) + 10), SH = 2 * Hs + 1, S = new Uint8Array(Lu * SH), hb = Math.ceil(t0 / 2) + 1;
    for (let i = 0; i < Lu; i++) { const u = uMin + ia + i, v0 = Math.round(vc[i]); for (let d = -Hs; d <= Hs; d++) if (Math.abs(d) > hb && at(u, v0 + d)) S[(d + Hs) * Lu + i] = 1; }
    // Strokes drawn lightly or with a lifted pen come out in pieces, or stop just short of the line. Small gaps along
    // a stroke (and between it and the line) are bridged, column by column, but only when what lies beyond the gap
    // is a real stroke reaching well away from the line, never for a stray speck near it. Only on a second look
    // (o.bridge), because with a fat pen it can join a short tick to the stroke beside it.
    if (o.bridge) { const G = Math.round(Math.min(0.03 * Lu, Math.max(2 * t0 + 2, 0.018 * Lu))), inkAt = (i, d) => { const row = (d + Hs) * Lu; return S[row + i] || (i > 0 && S[row + i - 1]) || (i < Lu - 1 && S[row + i + 1]); };
      for (const side of [-1, 1]) for (let i = 0; i < Lu; i++) {
        let cur = hb; const gaps = [];
        for (let d = hb + 1; d <= Hs; d++) { if (inkAt(i, side * d)) { if (d - cur - 1 > 0) gaps.push([cur + 1, d - 1]); cur = d; } else if (d - cur > G) break; }
        // bridge only if the whole reaches 1.5 gaps from the line, the part beyond the last gap is itself a piece of
        // stroke, and each gap is empty in the columns beside it too: beside a slanted stroke every column shows a
        // "gap" under the stroke, which must not be filled
        const clear = ([a, b]) => { for (let j = Math.max(0, i - 2); j <= Math.min(Lu - 1, i + 2); j++) for (let d = a; d <= b; d++) if (S[(side * d + Hs) * Lu + j]) return false; return true; };
        if (gaps.length && cur - hb >= 1.5 * G && cur - gaps[gaps.length - 1][1] >= 0.5 * G && gaps.every(clear)) for (const [a, b] of gaps) for (let d = a; d <= b; d++) S[(side * d + Hs) * Lu + i] = 1;
      } }
    // what is attached to the stem: connected blobs that begin within a few pixels of it
    const lab = new Uint8Array(Lu * SH), roots = [], reach = Math.max(3, Math.round(1.5 * t0)), stack = [];
    for (const side of [-1, 1]) for (let near = hb + 1; near <= hb + 1 + reach; near++) for (let i = 0; i < Lu; i++) {
      const p0 = (side * near + Hs) * Lu + i; if (!S[p0] || lab[p0]) continue;
      const px = []; stack.push(p0); lab[p0] = 1;
      while (stack.length) { const p = stack.pop(), x = p % Lu, y = (p - x) / Lu; px.push(p);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= Lu || yy >= SH || (yy - Hs) * side <= 0) continue; const q = yy * Lu + xx; if (S[q] && !lab[q]) { lab[q] = 1; stack.push(q); } } }
      // where it meets the stem: runs of columns in its rows nearest the stem. One blob can be several marks that touch higher up.
      const cols = new Set(); for (const p of px) { const x = p % Lu; if (Math.abs((p - x) / Lu - Hs) <= near + 1) cols.add(x); }
      const xs = [...cols].sort((a, b) => a - b), runs = []; for (const x of xs) { const r = runs[runs.length - 1]; if (r && x - r[1] <= 2) r[1] = x; else runs.push([x, x]); }
      const good = runs.filter(r => r[1] - r[0] <= 6 * t0 + 6);                       // a very wide contact is another line, not a mark
      for (let k = 0; k < good.length; k++) {
        const lo = k ? (good[k - 1][1] + good[k][0]) / 2 : -Infinity, hi = k < good.length - 1 ? (good[k][1] + good[k + 1][0]) / 2 : Infinity; let ext = 0;
        for (const p of px) { const x = p % Lu; if (x < lo || x > hi) continue; const d = Math.abs((p - x) / Lu - Hs); if (d > ext) ext = d; }
        roots.push({ u: (good[k][0] + good[k][1]) / 2, side, ext, wid: good[k][1] - good[k][0] + 1 });
      }
    }
    const minExt = hb + Math.max(2, 0.8 * t0), DW = 1.5;
    // along the line as followed here, 'up' (the reader's left hand side turned to the top) is the side where v grows
    const up = roots.filter(r => r.side > 0 && r.ext >= minExt).sort((a, b) => a.u - b.u), dn = roots.filter(r => r.side < 0 && r.ext >= minExt).sort((a, b) => a.u - b.u);
    // Roots close together along the line are one mark: its two halves, plus any specks and overshoots. A slanted
    // stroke meets the line at slightly different places above and below, more so when one half is a separate piece,
    // so a mark may spread over about a third of the usual spacing between strokes on one side. A mark holds at most
    // one real stroke piece per side: a second one there begins the next mark. Specks never decide where a mark is.
    const sideStep = list => { const g = []; for (let i = 1; i < list.length; i++) g.push(list[i].u - list[i - 1].u); return g.length >= 4 ? median(g) : Infinity; };
    const ss = Math.min(sideStep(up), sideStep(dn)), tol = Math.max(4, 1.6 * t0, isFinite(ss) ? 0.35 * ss : 0), marks = [];
    { const all = up.concat(dn).sort((a, b) => a.u - b.u), ex = all.map(r => r.ext).sort((a, b) => a - b), L0 = ex.length ? ex[Math.floor(ex.length * 0.7)] : 0, real = r => r.ext >= 0.15 * L0;
      let cur = null;
      const close = () => { if (!cur) return; const rs = cur.rs.filter(real), at = rs.length ? rs : cur.rs; let up = 0, dn = 0; for (const r of cur.rs) { if (r.side > 0) up = Math.max(up, r.ext); else dn = Math.max(dn, r.ext); }
        marks.push({ u: at.reduce((s, r) => s + r.u, 0) / at.length, up, dn }); cur = null; };
      for (const r of all) {
        if (cur && Math.abs(r.u - cur.c) <= tol && !(real(r) && cur.rs.some(q => real(q) && q.side === r.side))) { cur.rs.push(r); if (real(r) && !cur.hasReal) { cur.hasReal = true; cur.c = r.u; } continue; }
        close(); cur = { rs: [r], c: r.u, hasReal: real(r) };
      }
      close(); }
    // a dot: too short to be a stroke, but a bulge on both sides of the stem, much wider than the stem is thick
    const dotLike = r => r.ext < minExt && r.ext >= hb + 1.5 && r.wid >= DW * t0;
    const dup = roots.filter(r => r.side > 0 && dotLike(r)), ddn = roots.filter(r => r.side < 0 && dotLike(r));
    for (const a of dup) { const b = ddn.find(b => Math.abs(b.u - a.u) <= Math.max(3, 0.5 * a.wid)); if (b && !marks.some(k => Math.abs(k.u - a.u) < a.wid)) marks.push({ u: (a.u + b.u) / 2, up: a.ext, dn: b.ext, dot: true }); }
    marks.sort((a, b) => a.u - b.u);
    // a tiny bump right beside a stroke (a hook where the pen ran along the line, a blot) is part of that stroke
    { const ext = []; for (const k of marks) { if (k.up > 0) ext.push(k.up); if (k.dn > 0) ext.push(k.dn); } ext.sort((a, b) => a - b);
      const L0 = ext.length ? ext[Math.floor(ext.length * 0.7)] : 0, tiny = k => Math.max(k.up, k.dn) < 0.15 * L0;
      for (let i = marks.length - 1; i >= 0; i--) { const k = marks[i]; if (!tiny(k) || k.dot) continue;
        const nb = [marks[i - 1], marks[i + 1]].filter(q => q && !tiny(q) && Math.abs(q.u - k.u) <= tol);
        if (nb.length) marks.splice(i, 1); } }
    const toImage =(i, d) => { const q = Math.max(0, Math.min(Lu - 1, Math.round(i))), u = uMin + ia + i, v = vc[q] + d; return [(rho + v) * c - u * s, (rho + v) * s + u * c]; };
    // how far apart the strokes are for how thick the pen is: below about 3, neighbouring strokes run together
    const steps = []; for (let i = 1; i < marks.length; i++) steps.push(marks[i].u - marks[i - 1].u);
    const room = marks.length > 4 ? median(steps) / t0 : 0;
    const info = { line: [toImage(0, 0), toImage(Lu - 1, 0)], nMarks: marks.length, votes: cand.votes, room };
    const p = parse(marks);
    info.marks = marks.map(k => ({ at: toImage(k.u, 0), top: toImage(k.u, k.up), bottom: toImage(k.u, -k.dn), kind: k.kind }));
    info.nLong = marks.filter(k => k.kind !== SHORT).length;
    const spansOf = t => t.members.map(ms => ms.length ? [toImage(ms[0].u, 0), toImage(ms[ms.length - 1].u, 0)] : null);
    if (p.partial) info.partial = { groups: p.partial.groups, reversed: p.partial.reversed, spans: spansOf(p.partial) };
    if (p.fail) return { ok: false, stage: 'marks', reason: p.fail, ...info };
    const shape = t => ({ raw: t.groups, reversed: t.reversed, by: t.by, padded: t.padded, spans: spansOf(t) });
    // Read as drawn first. If that does not add up, set aside the least sure groups one at a time (a stroke whose
    // length could be read either way) and let the check strokes fill them in. Every attempt after the first is a
    // guess, and so are groups assumed missing at the end: those must leave two check strokes unspent instead of one.
    // With one spare, a random line of strokes passes about 1 time in 256 when two groups are filled in; with two
    // spare, about 1 in 65,000 per attempt.
    const attempt = t => { const first = t.padded ? 2 : 1, d0 = decodeGroups(t.groups, first); if (d0) return d0;
      const chk = BY_GROUPS[t.groups.length].check, gs = t.groups.slice(); let er = gs.filter(g => g < 0).length;
      const unsure = gs.map((g, i) => [i, t.soft[i]]).filter(([i, s]) => gs[i] >= 0 && s < 0.25).sort((a, b) => a[1] - b[1]);
      for (const [i] of unsure) { if (er >= chk - 2) break; gs[i] = -1; er++; const d = decodeGroups(gs, 2); if (d) return d; }
      return null; };
    for (const t of p.tries) { const d = attempt(t); if (d) return { ok: true, ...d, ...info, ...shape(t) }; }
    const pad = p.tries.find(t => t.padded);
    const reason = pad && p.tries.every(t => t.padded) ? p.count + ' groups found; a code has 8 or 12' + (p.count < 8 ? ' (if the guide had more than one row, every row goes on the same line)' : '') : 'the marks do not add up: more than the check strokes can repair';
    return { ok: false, stage: 'check', reason, ...info, ...shape(p.tries[0]) };
  }

  // Read a code from a picture. Returns { ok: true, data, cw, fixed, erased, raw, line, marks, spans } with positions
  // in the picture's own pixels, or { ok: false, stage, reason } with the most promising line found, if any.
  // o: { maxDim: 1280, lines: 14, chalk: false (also look for light marks on a dark surface) }
  function read(img, o = {}) {
    const { w, h, g, k } = toGray(img, o.maxDim || 1280), opts = { minLen: Math.round(Math.max(w, h) * 0.3), ...o };
    // when nothing reads, report the line most like a code: one with groups, then the most long strokes (texture
    // such as fabric or wood grain gives many marks, but mostly short ones)
    const groupsOk = r => { const gs = r.partial ? r.partial.groups : r.raw || [], good = gs.filter(b => b >= 0).length; return Math.max(0, good - 2 * (gs.length - good)); };
    const rank = r => r.ok ? 1e9 : 1e5 * groupsOk(r) + (r.stage === 'check' ? 1e4 : 0) + 100 * (r.nLong || 0) + (r.nMarks || 0);
    let best = { ok: false, stage: 'ink', reason: 'no line in view', nMarks: -1 };
    for (const invert of o.chalk ? [false, true] : [false]) {
      const { m, n } = inkMask(g, w, h, invert); if (n < 60) continue;
      const cands = shapeLines(m, w, h, opts.minLen / 2, 6), nShape = cands.length;
      for (const c of hough(m, w, h, o.lines || 14)) if (!cands.some(d => Math.abs(d.t - c.t) <= 2 && Math.abs(d.rho - c.rho) <= 6)) cands.push(c);
      const tried = [];
      for (const cand of cands) { const r = tryLine(m, w, h, cand, opts); tried.push([rank(r), cand]); if (rank(r) > rank(best)) best = r; if (r.ok) break; }
      // nothing read: look again, with small gaps along each stroke filled in, at the long thin pieces of ink (the
      // likeliest code lines) and at the three lines that came closest
      const again = cands.slice(0, nShape); for (const [, c] of tried.slice().sort((a, b) => b[0] - a[0]).slice(0, 3)) if (!again.includes(c)) again.push(c);
      if (!best.ok) for (const cand of again) { const r = tryLine(m, w, h, cand, { ...opts, bridge: true }); if (rank(r) > rank(best)) best = r; if (r.ok) break; }
      if (best.ok) break;
    }
    const sc = p => p && [p[0] * k + (k - 1) / 2, p[1] * k + (k - 1) / 2];
    if (best.line) best.line = best.line.map(sc);
    if (best.marks) best.marks = best.marks.map(q => ({ kind: q.kind, at: sc(q.at), top: sc(q.top), bottom: sc(q.bottom) }));
    if (best.spans) best.spans = best.spans.map(sp => sp && sp.map(sc));
    if (best.partial) best.partial.spans = best.partial.spans.map(sp => sp && sp.map(sc));
    return best;
  }

  return { SHORT, UP, DOWN, ACROSS, SIZES, U, GP, encode, kindsOf, byteOf, decodeGroups, describe, fromText, layout, geometry, guideLayout, draw, read, parse, _parts: { toGray, inkMask, hough } };
})();

PenCode.version = "0.1.0";
return PenCode;
});
