# Pen code: project brief for AI assistants

## What it is
A machine-readable code that a person draws by hand with a pen, marker, pencil or chalk, and a phone camera reads
in the browser, offline. It holds 5 or 8 bytes: short text or a random ID. Use it where there is no printer or sticker.
Plain JavaScript with no dependencies and no build step for the app. Status: early. It works on synthetic test
pictures and on one real phone; it has not yet been tested with many people.

## The code (full detail in SPEC.md)
- One straight line (the stem) with marks across it. Each mark has one of four kinds, 2 bits each:
  short tick `00`, long up `01`, long down `10`, long across `11` (the same alphabet as postal four-state barcodes).
- Start: two `across` marks. Then groups of 4 marks (1 byte each, highest bits first), with a gap of about 2.5 steps
  between groups. End: one `across` mark. The start pair gives the reading direction.
- Short size: 8 groups = 5 data + 3 check bytes (35 marks). Long size: 12 groups = 8 data + 4 check bytes (51 marks).
- Check bytes: Reed-Solomon over GF(256), polynomial 0x11D, generator roots α^0…α^(n−1), data first.
- A read is accepted only if `2 × corrected + erased ≤ check − 1`: one check byte always stays unspent. A group
  without exactly 4 marks is an erasure. Anything worse is refused, never guessed.
- Data that is all printable ASCII is shown as text; anything else is shown as hex.

## Files
- `pencode.js`: the library (global `PenCode`, or `require`): `encode`, `fromText`, `describe`, `decodeGroups`,
  `layout`, `geometry` (hand-like polylines), `guideLayout`, `draw` (guide on a canvas), and `read(imageData)`.
  `read` returns `{ ok, data, cw, raw, fixed, erased, reversed, line, marks, spans, room }`, or
  `{ ok: false, stage, reason }`.
- `rs.js`: Reed-Solomon `encode(msg, nsym)` and `decode(codeword, nsym, erasures)`.
- `dist/pencode.js`: both in one UMD file, built by `npm run build` (tools/build.js).
- `index.html`, `app.js`: the app with three tabs:
  - Make: a guide to copy, plus a camera check that colours each group green, red or orange.
  - Scan: read any code.
  - Test: timed trials with people, exported as CSV.
- `sw.js`: offline cache. Bump `V` whenever any served file changes.
- `manifest.json`, `icon.svg`: install to the home screen.
- `tests/test-pencode.js`: the reader on synthetic hand-drawn pictures in 26 scenes. `tests/render.js` makes the
  pictures. The test fails on any wrong read, or when a scene drops below its minimum read rate.
- `tools/`:
  - `serve.js`: dev server, HTTP plus HTTPS for phones.
  - `make-cert.sh`: self-signed certificate for `serve.js`.
  - `build.js`: builds `dist/pencode.js`.
  - `make-images.js`: diagrams in `docs/`.
  - `demo/`: makes the demo GIF and video.

## How the reader works
1. Grey image → ink mask (local contrast; areas thick in both directions dropped).
2. Candidate stems: long thin pieces of ink first (shapeLines), then Hough lines.
3. Follow the stem with a rolling straight fit → a straightened strip with the stem removed.
4. Blobs attached above and below → roots. Roots close together along the line form one mark (at most one real
   piece per side; specks never decide where a mark is); a tiny bump beside a stroke is merged into it; wide low
   bulges count as dots.
5. Kinds from the split between short and long lengths, clamped to 0.42–0.7 of a typical long stroke. Each mark gets
   a margin (how clearly it is short or long); lopsided short ticks get a low margin.
6. Grouping: by count when there are exactly 35 or 51 marks, otherwise by gaps. Start and end may be any long mark
   and may run into the groups. Both reading directions are tried.
7. Reed-Solomon with the guard rule. If that fails, the least sure groups are set aside one at a time, and any
   reading that guesses (set-aside groups, or groups assumed missing at the end) must leave TWO check bytes unspent.
8. Nothing read: the long thin pieces and the three best lines get a second look with small gaps along each stroke
   bridged (a lifted pen, a stroke half that misses the line). Not on the first look: it joins fat-pen strokes.
9. Best failure is reported with `partial` groups, which the app uses for "6 of 12 groups drawn, keep going".

## Commands
- `npm test`: about 3 minutes. `SCENES=hand,dots node tests/test-pencode.js . 24` runs some scenes only.
- `npm start`: http://localhost:8091, and https://<LAN IP>:8454 for phones (run `tools/make-cert.sh` first).
- `npm run build`, `npm run images`.
- In the page: `__pc.demo({ rot, level, pen, mutate })` draws a hand-like code and reads it; `__pc.read(imageData)`
  reads a still picture. Use these where there is no camera.

## Rules for changes
- A wrong read is the worst failure: a refusal is acceptable, a wrong answer is not. Keep `WRONG 0` in the tests.
- Keep the library dependency-free and runnable in a browser page offline.
- Everything happens on the device: no network calls, no analytics.
- Do not change the code format without updating SPEC.md and bumping its draft number.
- Known weak spots: strokes thicker than about 0.3 of the step (the app tells people to draw bigger); dots drawn in
  place of short ticks; reading speed on phones not yet measured.
- People copy only the first row of a wrapped guide. The app now says "one line, N rows" above the guide and
  draws "keep going on the same line" arrows; keep that.
- The first real photo (red pen on an envelope, shirt pattern around it) is what the `sloppy` scenes imitate.
