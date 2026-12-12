// Node test: the hand-drawn stroke code. Codes are drawn the way a hand would (shaky line, slanted strokes of
// uneven length and spacing), turned into a camera-like picture (angle, tilt, uneven light, blur, noise, paper
// with lines, table edges, shadows) and read back. Counted per scene: right / refused / WRONG. Wrong must be 0.
//   node tests/test-pencode.js [dir] [trials]   (dir defaults to the current folder)        SCENES=ruled,any picks scenes · DUMP=dir writes failing pictures as .pgm
const assert = require('assert'), dir = require('path').resolve(process.argv[2] || process.cwd()), TRIALS = +(process.argv[3] || 24);
const S = require(dir + '/pencode.js');
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// ---- codec ----
{ const r = rng(1);
  for (const size of [5, 8]) for (let t = 0; t < 300; t++) {
    const data = Uint8Array.from({ length: size }, () => Math.floor(r() * 256)), cw = S.encode(data), G = cw.length, chk = G - size;
    assert(eq(S.decodeGroups(Array.from(cw)).data, data));
    const one = Array.from(cw); one[Math.floor(r() * G)] ^= 1 + Math.floor(r() * 255); assert(eq(S.decodeGroups(one).data, data), 'one wrong group');
    const er = Array.from(cw), idx = [...Array(G).keys()].sort(() => r() - 0.5).slice(0, chk - 1); for (const i of idx) er[i] = -1; assert(eq(S.decodeGroups(er).data, data), 'unreadable groups');
    const two = Array.from(cw), [a, b] = [...Array(G).keys()].sort(() => r() - 0.5); two[a] ^= 1 + Math.floor(r() * 255); two[b] ^= 1 + Math.floor(r() * 255);
    const d2 = S.decodeGroups(two); assert(size === 8 ? true : d2 === null, 'two wrong groups must be refused'); if (d2) assert(eq(d2.data, data) || size === 8);
    const full = Array.from(cw), ix = [...Array(G).keys()].sort(() => r() - 0.5).slice(0, chk); for (const i of ix) full[i] = -1; assert(S.decodeGroups(full) === null, 'no spare check byte: refuse');
  }
  assert.deepStrictEqual(S.describe(S.fromText('ROOM7')), { text: 'ROOM7' }); assert.strictEqual(S.describe(Uint8Array.of(1, 2, 3, 4, 255)).hex, '01020304ff');
  console.log('codec: ok (one wrong group corrected, two refused, unreadable groups filled in up to one less than the check strokes)');
}

const { render, dump } = require('./render.js');

const pick = (r, a, b) => a + r() * (b - a), near = r => (r() < 0.5 ? 0 : Math.PI) + pick(r, -0.35, 0.35);
const base = r => ({ fill: pick(r, 0.72, 0.95), rot: near(r), cx: pick(r, 0.48, 0.52), cy: pick(r, 0.45, 0.55), blur: 1 + (r() < 0.4), noise: pick(r, 2, 6), ink: pick(r, 0.6, 0.9), paper: pick(r, 170, 235) });
const kindSwap = (r) => marks => { const data = marks.filter(m => m.group >= 0), m = data[Math.floor(r() * data.length)]; m.kind = (m.kind + 1 + Math.floor(r() * 3)) % 4; };
const scenes = {
  neat:      { say: 'neat drawing, straight on', hand: 0, o: r => ({ fill: 0.9, rot: 0, blur: 1, noise: 3 }) },
  hand:      { say: 'hand-drawn, within 20° of level or upside down', o: base },
  hand12:    { say: 'hand-drawn, long size (12 groups)', size: 8, o: base },
  careless:  { say: 'careless hand (1.6× the wobble)', hand: 1.6, o: base },
  tilt:      { say: 'camera tilted (far end up to 25% smaller)', o: r => ({ ...base(r), kx: pick(r, -0.28, 0.28), ky: pick(r, -0.28, 0.28) }) },
  small:     { say: 'small in the frame (45–60% of the width)', o: r => ({ ...base(r), fill: pick(r, 0.45, 0.6) }) },
  any:       { say: 'any angle, 8 groups', o: r => ({ ...base(r), rot: r() * 6.283, cx: 0.5, cy: 0.5 }) },
  any12:     { say: 'any angle, 12 groups', size: 8, o: r => ({ ...base(r), rot: r() * 6.283, cx: 0.5, cy: 0.5 }) },
  ruled:     { say: 'ruled paper, grey lines', o: r => ({ ...base(r), ruled: { gap: pick(r, 26, 34), dark: pick(r, 0.15, 0.3), off: r() } }) },
  ruledOn:   { say: 'ruled paper, stem drawn on a ruled line', o: r => ({ ...base(r), ruled: { gap: pick(r, 26, 34), dark: pick(r, 0.15, 0.3), off: 0 } }) },
  squared:   { say: 'squared paper, grey lines', o: r => ({ ...base(r), squared: { gap: pick(r, 18, 24), dark: pick(r, 0.12, 0.25), off: r() } }) },
  table:     { say: 'sheet on a dark table, edges in view', o: r => ({ ...base(r), fill: pick(r, 0.6, 0.8), table: pick(r, 40, 90) }) },
  shadow:    { say: 'sharp shadow across the code', o: r => ({ ...base(r), shadow: pick(r, 0.55, 0.75) }) },
  marker:    { say: 'marker (pen 1.5× as wide)', o: r => ({ ...base(r), pen: 1.5 }) },
  fat:       { say: 'fat marker, strokes nearly touching (2× as wide)', o: r => ({ ...base(r), pen: 2 }) },
  pencil:    { say: 'pencil (faint: 35–45% darker than paper)', o: r => ({ ...base(r), ink: pick(r, 0.35, 0.45) }) },
  chalk:     { say: 'light marks on a dark surface', read: { chalk: true }, o: r => ({ ...base(r), chalk: true }) },
  dots:      { say: 'fat dots in place of short ticks', geo: { dots: true }, o: base },
  sloppy:    { say: 'quick, rough drawing: no extra gap at start and end, uneven ticks, strokes in pieces', geo: { sloppy: true }, o: base },
  sloppy12:  { say: 'quick, rough drawing, long size (12 groups)', size: 8, geo: { sloppy: true }, o: base },
  wrong1:    { say: 'one mark drawn as the wrong kind', mut: r => kindSwap(r), o: base, expect: 'fixed' },
  missing:   { say: 'one mark left out', mut: r => marks => { const d = marks.filter(m => m.group >= 0); marks.splice(marks.indexOf(d[Math.floor(r() * d.length)]), 1); }, o: base, expect: 'erased' },
  extra:     { say: 'one stray extra mark inside a group', mut: r => marks => { const d = marks.filter(m => m.group >= 0 && m.slot < 3), m = d[Math.floor(r() * d.length)]; marks.splice(marks.indexOf(m) + 1, 0, { x: m.x + 6, kind: Math.floor(r() * 4), group: m.group }); }, o: base, expect: 'erased' },
  wrong2:    { say: 'two groups drawn wrong: must be refused', mut: r => marks => { const g1 = Math.floor(r() * 4), g2 = 4 + Math.floor(r() * 4); for (const g of [g1, g2]) { const d = marks.filter(m => m.group === g), m = d[Math.floor(r() * 4)]; m.kind = (m.kind + 1 + Math.floor(r() * 3)) % 4; } }, o: base, refuse: true },
  random:    { say: 'a line of random marks, not a code: must be refused', notCode: true, o: base, refuse: true },
  blank:     { say: 'nothing drawn: ruled paper, table edge, an underlined word', none: true, o: r => ({ ...base(r), ruled: { gap: 30, dark: 0.25, off: r() }, table: 60, fill: 0.7 }), refuse: true },
};
const want = process.env.SCENES ? process.env.SCENES.split(',') : Object.keys(scenes);
let wrongAll = 0; const table = [];
for (const name of want) {
  const sc = scenes[name], r = rng(1000 + name.length * 77 + name.charCodeAt(0)), size = sc.size || 5; let right = 0, refused = 0, wrong = 0, ms = 0, repaired = 0; const why = {};
  for (let t = 0; t < TRIALS; t++) {
    const data = Uint8Array.from({ length: size }, () => Math.floor(r() * 256));
    let cw = S.encode(data); if (sc.notCode) cw = Uint8Array.from({ length: 8 }, () => Math.floor(r() * 256));
    const hand = sc.hand === 0 ? null : { rand: r, level: sc.hand || 1 };
    let geo = S.geometry(cw, hand, { ...(sc.geo || {}), mutate: sc.mut ? sc.mut(r) : null });
    const o = sc.o(r);
    if (sc.none) { geo = { lines: [], x0: 0, x1: 600 }; o.extra = [{ w: 2.4, pts: [[60, 12], [420, 14]] }, ...[...Array(9).keys()].map(i => ({ w: 2.2, pts: [[80 + i * 34, 8], [86 + i * 34 + pick(r, -6, 6), -20 - r() * 14], [96 + i * 34, 4]] }))]; }
    const img = render(geo, r, o), t0 = Date.now(), res = S.read(img, sc.read || {}); ms += Date.now() - t0;
    if (res.ok && !sc.notCode && !sc.none && eq(res.data, data)) { right++; if (res.fixed.length || res.erased.length) repaired++; }
    else if (res.ok) { wrong++; dump(img, name + '-' + t + '-WRONG'); }
    else { refused++; why[res.reason] = (why[res.reason] || 0) + 1; if (!sc.refuse) dump(img, name + '-' + t); }
  }
  wrongAll += wrong;
  table.push({ name, say: sc.say, right, refused, wrong, ms: Math.round(ms / TRIALS), repaired, refuse: !!sc.refuse, why });
  const top = Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => v + '× ' + k).join(' · ');
  console.log(`${name.padEnd(9)} ${sc.say.padEnd(58)} right ${String(right).padStart(2)}/${TRIALS}  refused ${String(refused).padStart(2)}  WRONG ${wrong}  ${Math.round(ms / TRIALS)} ms${repaired ? '  (repaired ' + repaired + ')' : ''}${!sc.refuse && top ? '   ← ' + top : ''}`);
}
assert.strictEqual(wrongAll, 0, 'a picture was read as the wrong data');
if (!process.env.SCENES) {
  const need = { neat: 1, hand: 0.9, hand12: 0.85, tilt: 0.8, ruled: 0.8, table: 0.8, wrong1: 0.8, missing: 0.8, marker: 0.9, dots: 0.8, sloppy: 0.85, sloppy12: 0.85 };
  for (const row of table) { if (row.refuse) assert.strictEqual(row.right, 0, row.name); else if (need[row.name]) assert(row.right >= need[row.name] * TRIALS, row.name + ' reads too rarely: ' + row.right + '/' + TRIALS); }
  console.log('pen code tests passed');
}
