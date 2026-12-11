// Turns the polylines of a drawn code into a camera-like grey picture, for the reader tests.
// o: W,H, fill (share of the long side the code covers), rot, cx,cy (0..1), kx,ky (camera tilt), paper, ink (0..1 darkness),
//    light (gradient strength), blur (passes), noise, pen (stroke width factor), ruled {gap, dark}, squared {gap, dark}, table, shadow, chalk
function render(geo, r, o) {
  const W = o.W || 1280, H = o.H || 720, len = geo.x1 - geo.x0, rot = o.rot || 0, co = Math.cos(rot), si = Math.sin(rot);
  const sc = o.fill * Math.min(W / (Math.abs(co) * len + Math.abs(si) * 84), H / (Math.abs(si) * len + Math.abs(co) * 84)), mid = (geo.x0 + geo.x1) / 2;
  const cx = (o.cx ?? 0.5) * W, cy = (o.cy ?? 0.5) * H, kx = o.kx || 0, ky = o.ky || 0;
  const tf = ([x, y]) => { const px = (x - mid) * sc, py = y * sc, qx = cx + px * co - py * si, qy = cy + px * si + py * co, d = 1 + kx * (qx - W / 2) / W + ky * (qy - H / 2) / H; return [W / 2 + (qx - W / 2) / d, H / 2 + (qy - H / 2) / d]; };
  const ink = new Float32Array(W * H);
  const seg = (a, b, w, v = 1) => { const hw = w / 2, x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - hw - 1)), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0]) + hw + 1)), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - hw - 1)), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1]) + hw + 1));
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { let t = ((x - a[0]) * dx + (y - a[1]) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy), c = Math.min(1, Math.max(0, hw + 0.5 - d)) * v; if (c > ink[y * W + x]) ink[y * W + x] = c; } };
  const far = (p, q, w, v) => seg(tf(p), tf(q), w, v);
  if (o.ruled || o.squared) { const q = o.ruled || o.squared, g = q.gap, off = q.off ?? 0.5; const R = 2000;
    for (let k = -40; k <= 40; k++) { far([-R, (k + off) * g], [R, (k + off) * g], Math.max(1, 0.5 * sc), q.dark); if (o.squared) far([mid + (k + 0.3) * g, -R], [mid + (k + 0.3) * g, R], Math.max(1, 0.5 * sc), q.dark); } }
  for (const extra of o.extra || []) for (let i = 1; i < extra.pts.length; i++) far(extra.pts[i - 1], extra.pts[i], Math.max(1, extra.w * sc), 1);
  for (const ln of geo.lines) { const pts = ln.pts.map(tf), w = Math.max(1, ln.w * sc * (o.pen || 1)); if (pts.length === 2 && Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) < 3) seg(pts[0], pts[1], w); else for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i], w); }
  const paper = o.paper ?? 215, dark = o.ink ?? 0.8, gx = (r() * 2 - 1) * (o.light ?? 0.3), gy = (r() * 2 - 1) * (o.light ?? 0.3);
  let f = new Float32Array(W * H);
  const tb = o.table ? { x0: W * (0.04 + r() * 0.05), x1: W * (0.96 - r() * 0.05), y0: H * (0.05 + r() * 0.06), y1: H * (0.95 - r() * 0.06), v: o.table } : null;
  const sh = o.shadow ? { a: r() * Math.PI, c: (r() - 0.5) * 200, v: o.shadow } : null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = o.chalk ? 55 + ink[i] * 150 * dark : paper * (1 - ink[i] * dark);
    if (tb && (x < tb.x0 || x > tb.x1 || y < tb.y0 || y > tb.y1)) v = tb.v;
    if (sh && (x - W / 2) * Math.cos(sh.a) + (y - H / 2) * Math.sin(sh.a) > sh.c) v *= sh.v;
    f[i] = v * (1 + gx * (x / W - 0.5) + gy * (y / H - 0.5)); }
  for (let p = 0; p < (o.blur ?? 1); p++) { const g = Float32Array.from(f); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; g[i] = (f[i] * 4 + (f[i - 1] + f[i + 1] + f[i - W] + f[i + W]) * 2 + f[i - W - 1] + f[i - W + 1] + f[i + W - 1] + f[i + W + 1]) / 16; } f = g; }
  const gray = new Uint8Array(W * H), ns = o.noise ?? 4;
  for (let i = 0; i < f.length; i++) { const n = (r() + r() + r() + r() - 2) * 1.73 * ns; gray[i] = Math.max(0, Math.min(255, Math.round(f[i] + n))); }
  return { width: W, height: H, gray };
}
function dump(img, name) { if (!process.env.DUMP) return; require('fs').writeFileSync(process.env.DUMP + '/' + name + '.pgm', Buffer.concat([Buffer.from(`P5\n${img.width} ${img.height}\n255\n`), Buffer.from(img.gray)])); }

module.exports = { render, dump };
