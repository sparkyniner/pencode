# Pen code

![Drawing a pen code and reading it with a phone](docs/demo.gif)

**A code you draw with a pen, and a phone camera reads.** It holds five or eight characters, or a random ID, with
error correction. You need no printer and no app to install, and no internet: the reader runs in the phone's browser.

**[Try the app](https://sparkyniner.github.io/pencode/)** · [How it works](#how-it-works) · [Specification](SPEC.md) · [Library](#use-the-library) · [Demo video (MP4)](docs/demo.mp4)

## Why

QR codes need a printer or a screen. Handwriting needs a person to read it. A pen code needs only a pen, a marker,
a pencil or chalk, and it works on paper, cardboard, wood or a wall. A phone reads it reliably. If a drawing has a
mistake, the check strokes either repair it or the reader refuses it rather than guess. A wrong read is rare
(see [Status and limits](#status-and-limits)), and none has happened in the tests.

It is useful:

- for labels where there is no printer: boxes, bins, freezer lids, repair tickets;
- for samples in the field: bags, stakes and crates labelled with a marker;
- in classrooms, to teach binary and error correction with something students can draw and check;
- in games, puzzles, escape rooms and street art.

## How it works

![The four kinds of stroke](docs/kinds.svg)

You draw one straight line, then strokes across it. Each stroke is one of four kinds and carries two bits, so four
strokes make one byte.

![Anatomy of the code for HELLO](docs/anatomy.svg)

- **Two strokes across at the start, one at the end.** These tell the reader which way round the code is, so it also
  reads upside down.
- **Groups of four strokes, with a gap between groups.** Each group holds one byte. A group with a missing or extra
  stroke is flagged as unreadable and does not throw off the groups after it.
- **Check groups.** The short code has 5 data groups and 3 check groups (35 strokes). The long code has 8 data groups
  and 4 check groups (51 strokes). The check groups use Reed-Solomon error correction: one misdrawn group is
  repaired, and anything worse is refused rather than guessed.

Drawn by hand, the code for HELLO looks like this:

![HELLO drawn by hand](docs/handdrawn.svg)

The exact format, with a worked example, is in [SPEC.md](SPEC.md).

## The app

Open [index.html](index.html) on a phone, over https. Once loaded it works offline, and it can be added to the home
screen. It has three tabs:

- **Make:** type up to 5 or 8 characters, or press Random ID, and copy the guide with a pen.
  - **Check my drawing** points the camera at your copy and colours each group: green if it is right, red if it differs
    from the guide, orange if it is unclear.
  - **Show large** fills the screen with the code, so you can lay thin paper on top and trace it.
- **Scan:** reads any pen code. A code is accepted when two camera frames agree.
- **Test:** timed trials with other people. The app gives someone a code they have not seen, times how long they take
  to draw it, checks whether it reads, and exports the results as CSV.

Nothing is sent anywhere. Reading happens on the device.

## Use the library

`dist/pencode.js` is a single file, about 34 KB, with no dependencies. It works as a script tag (`window.PenCode`)
and with `require` or a bundler.

```html
<script src="dist/pencode.js"></script>
<script>
  const code = PenCode.encode(PenCode.fromText('HELLO', 5));   // 8 bytes: 5 data + 3 check
  PenCode.draw(canvas.getContext('2d'), code, 600);             // draw a guide to copy, 600 px wide

  const r = PenCode.read(ctx.getImageData(0, 0, w, h));         // read a camera frame
  if (r.ok) console.log(PenCode.describe(r.data));              // { text: 'HELLO' }
  else console.log(r.reason);                                   // why it could not be read
</script>
```

| Function | What it does |
|---|---|
| `fromText(text, 5 or 8)` | Turns text into data bytes, padded with spaces. |
| `encode(data)` | Turns 5 or 8 data bytes into the full code with its check bytes. |
| `draw(ctx, code, width, options)` | Draws a guide on a canvas. `options`: `ink`, `dim`, `labels`, and per-group `colors`. |
| `read(imageData, options)` | Reads a code from a picture. On success it returns `ok`, `data`, `fixed` and `erased` (the groups that were repaired), `reversed`, and the positions found. On failure it returns `ok: false` with `stage` and `reason`. `options.chalk` also looks for light strokes on a dark surface. |
| `describe(data)` | Gives `{ text }` if the bytes are printable, otherwise `{ hex }`. |
| `geometry(code, hand)` | Gives the strokes as polylines. With `hand`, they wobble the way a hand would; the tests and the demo use this. |

## Run it yourself

```bash
npm start
```

This serves the app at `http://localhost:8091`. For a phone, run `tools/make-cert.sh` once; the app is then also at
`https://<your computer's address>:8454` on the same Wi-Fi. Accept the certificate warning: phones only allow the
camera on https pages. To host it, turn on GitHub Pages for this repository (root folder). Pages uses https, so the
camera works there.

After changing a file the app uses, bump `V` in `sw.js` so phones fetch the new version.

## Tests

```bash
npm test
```

The test draws codes the way a hand would: shaky lines, slanted strokes of uneven length and spacing. It turns them
into camera-like pictures with tilt, uneven light, blur, noise, ruled paper, table edges and shadows, then reads them
back. It fails if any picture is read as the wrong data.

Results, out of 48 pictures per scene (`node tests/test-pencode.js . 48`):

| Scene | Read correctly |
|---|---|
| Neat; hand-drawn; careless hand; long size; small in frame; any angle | 48 (any angle, long size: 45) |
| Quick, rough drawing: no extra gap at start and end, uneven ticks, strokes in pieces (both sizes) | 48 |
| Ruled or squared paper; table edges; sharp shadow; pencil; camera tilted | 48 |
| Chalk on a dark surface | 47 |
| One stroke of the wrong kind; one left out; one stray extra | 48, 48, 48 |
| Marker (1.5× pen width) | 48 |
| Fat marker, strokes nearly touching | 44. The app asks the person to draw bigger. |
| Dots instead of short ticks | 40 |
| Two groups wrong; random strokes; no code at all | refused 48 of 48, as they should be |

No picture has been read as the wrong data. Reading takes about 35–180 ms per frame in a laptop browser, longest
when no code is in view.

## Status and limits

- **Early.** It works on synthetic tests and on a real phone with pen on paper. It has not yet been tested with many
  people, phones and surfaces; the Test tab exists to collect that evidence.
- **Small.** It holds 5 or 8 bytes: an ID or a short word, not a link or a message. To attach more, use the code as a
  key into something else.
- **The short code is for low stakes.** If someone draws two groups wrong, there is about a 1 in 8,000 chance it reads
  as a different valid code. For the long code that chance is about 1 in 1.4 million. Use the long size when a wrong
  read would matter.
- **It's public.** Anyone with the app can read a pen code, and anyone can copy or erase one. Don't use it to mark
  people or their homes.

## Prior work

The four kinds of stroke are the alphabet of postal four-state barcodes (Royal Mail, Australia Post, USPS), drawn
here by hand. Strokes along a stem line go back to Ogham script. Hand-drawn markers that a camera reads have been
explored before, for example in d-touch and Artcodes, Claycode, and 1980s patents on hand-encoded barcodes. What this
project adds is a code anyone can draw quickly without artistic skill. It carries a real ID, uses error correction
that refuses instead of guessing, and comes with a browser reader that checks your drawing group by group as you make
it.

## Contributing

The most useful contribution is data: run the Test tab with a few people and share the CSV (remove names first).
Issues and pull requests are welcome. A wrong read is the worst bug: a change must keep `WRONG 0` in `npm test`.

## License

MIT. See [LICENSE](LICENSE).
