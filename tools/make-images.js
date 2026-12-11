// Draws the diagrams in docs/ as SVG from the library itself, so they always match the code format.
// Run: node tools/make-images.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), P = require(path.join(root, 'pencode.js'));
const INK = '#15181c', DIM = '#8d9096', PAPER = '#fffdf8', ACC = '#2457c5', GOOD = '#1a7f37', FONT = 'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif', MONO = 'ui-monospace, Menlo, Consolas, monospace';
const f = n => +n.toFixed(2);
const line = (x1, y1, x2, y2, col, w) => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
const text = (x, y, s, o = {}) => `<text x="${f(x)}" y="${f(y)}" font-family="${o.mono ? MONO : FONT}" font-size="${o.size || 13}" fill="${o.fill || DIM}" text-anchor="${o.anchor || 'middle'}"${o.weight ? ` font-weight="${o.weight}"` : ''}>${s}</text>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="12" fill="${PAPER}"/>${body}</svg>\n`;
const mark = (x, y, kind, s, col, w) => { const a = kind === P.SHORT ? P.U.short : kind === P.DOWN ? 0 : P.U.long, b = kind === P.SHORT ? P.U.short : kind === P.UP ? 0 : P.U.long; return line(x, y - a * s, x, y + b * s, col, w); };

// 1. the four kinds of mark
{
  const W = 640, H = 150, cell = W / 4, y = 62, s = 1.25, kinds = [['short tick', P.SHORT, '00'], ['long up', P.UP, '01'], ['long down', P.DOWN, '10'], ['long across', P.ACROSS, '11']];
  let b = '';
  kinds.forEach(([name, k, bits], i) => {
    const x0 = i * cell + 26, x1 = (i + 1) * cell - 26, x = (x0 + x1) / 2;
    b += line(x0, y, x1, y, DIM, 2.5) + mark(x, y, k, s, INK, 4);
    b += text(x, 128, name, { size: 15, fill: INK, weight: 600 }) + text(x, 146, bits, { mono: true, size: 13 });
  });
  fs.writeFileSync(path.join(root, 'docs', 'kinds.svg'), svg(W, H + 8, b));
}

// 2. anatomy of a whole code: HELLO
{
  const data = P.fromText('HELLO', 5), cw = P.encode(data), L = P.layout(cw), s = 1.55, ox = 40, y = 96, W = Math.ceil(ox * 2 + (L[L.length - 1].x + 14) * s), H = 250;
  const X = u => ox + u * s, labels = Array.from(cw, (v, i) => i < 5 ? String.fromCharCode(v) : 'check');
  let b = line(X(-14), y, X(L[L.length - 1].x + 14), y, DIM, 2.5);
  // brackets over groups
  for (let g = 0; g < cw.length; g++) {
    const ms = L.filter(m => m.group === g), a = X(ms[0].x) - 6, c = X(ms[3].x) + 6, top = 28, col = g < 5 ? ACC : GOOD;
    b += `<path d="M${f(a)} ${top + 8}V${top}H${f(c)}V${top + 8}" fill="none" stroke="${col}" stroke-width="1.5"/>`;
    b += text((a + c) / 2, top - 6, labels[g], { mono: g < 5, size: g < 5 ? 15 : 12, fill: col, weight: 600 });
    b += text((a + c) / 2, 176, cw[g].toString(16).toUpperCase().padStart(2, '0'), { mono: true, size: 12 });
  }
  for (const m of L) b += mark(X(m.x), y, m.kind, s, m.group < 0 ? DIM : INK, 3.6);
  b += text(X(6), 176, 'start', { size: 12 }) + text(X(L[L.length - 1].x), 176, 'end', { size: 12 });
  // step and gap dimensions under group 1
  const g1 = L.filter(m => m.group === 0), g2 = L.filter(m => m.group === 1), dy = 200;
  const dim = (x1, x2, label) => line(x1, dy, x2, dy, DIM, 1) + line(x1, dy - 4, x1, dy + 4, DIM, 1) + line(x2, dy - 4, x2, dy + 4, DIM, 1) + text((x1 + x2) / 2, dy + 18, label, { size: 12 });
  b += dim(X(g1[0].x), X(g1[1].x), 'step') + dim(X(g1[3].x), X(g2[0].x), 'gap ≈ 2.5 steps');
  b += text(ox, 240, 'Start: two strokes across · 5 groups of data · 3 check groups · end: one stroke across', { anchor: 'start', size: 13 }).replace('>Start', '>Start');
  fs.writeFileSync(path.join(root, 'docs', 'anatomy.svg'), svg(W, H + 10, b));
}

// 3. the same code as a hand would draw it
{
  let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cw = P.encode(P.fromText('HELLO', 5)), g = P.geometry(cw, { rand, level: 1.1 }), s = 1.45, ox = 30 - g.x0 * s, oy = 70, W = Math.ceil((g.x1 - g.x0) * s + 60), H = 140;
  let b = '';
  for (const ln of g.lines) b += `<polyline points="${ln.pts.map(p => f(ox + p[0] * s) + ',' + f(oy + p[1] * s)).join(' ')}" fill="none" stroke="#1d2a44" stroke-width="${f(ln.w * s)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  fs.writeFileSync(path.join(root, 'docs', 'handdrawn.svg'), svg(W, H, b));
}
console.log('docs/kinds.svg, docs/anatomy.svg, docs/handdrawn.svg');
