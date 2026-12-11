# Pen code — specification

Draft 0.1, 2026-12-11. Reference implementation: `pencode.js` (encoder and camera reader) with `rs.js` (error correction).

## 1. Purpose

A pen code is a machine-readable code that a person can draw by hand, from nothing, with a pen, marker, pencil or
chalk, in about a minute, and that a phone camera reads. It holds a short text or an ID: 5 or 8 bytes. It is meant for
places where a printer, a label or a sticker is not at hand.

It is not meant to hold much data. A pen code is an address or a label; what it refers to lives elsewhere.

## 2. What is drawn

A code is one straight line, the **stem**, with **marks** drawn across it. Every mark is one of four kinds and carries
two bits:

| Kind | Drawn as | Bits |
|---|---|---|
| short | a short tick through the stem, the same small length on both sides (a dot on the stem also counts) | `00` |
| up | a long stroke from the stem to one side only: the side that is up when the code is read the right way round | `01` |
| down | a long stroke from the stem to the other side only | `10` |
| across | a long stroke through the stem, long on both sides | `11` |

Marks are drawn roughly at right angles to the stem.

### 2.1 Order along the stem

1. **Start:** two `across` marks, one step apart.
2. **Groups:** each group is four marks, one step apart, and holds one byte. The first mark carries the two highest
   bits (7–6), the last mark the two lowest (1–0).
3. **End:** one `across` mark.

Between the start and the first group, between groups, and between the last group and the end there is a **gap** of
about 2.5 steps. A group therefore stands apart from its neighbours, so a group with a missing or an extra mark is
known to be unreadable instead of shifting every group after it.

The start pair is how a reader knows the direction: the end with two marks close together is the beginning. Seen from
the other side (upside down), the order of the marks reverses and `up` and `down` swap; a reader turns the line round.

### 2.2 Proportions

In units of the step **p** (the distance between marks in a group):

| Measure | Nominal | What the reference reader tolerates |
|---|---|---|
| step inside a group | 1 p | varies by about ±20 % |
| gap between groups | 2.5 p | at least about 2 p |
| long stroke, from the stem | 2.5 p | at least twice as long as a short tick |
| short tick, from the stem | 0.65 p each side | — |
| pen width | 0.2 p | up to about 0.3 p; thicker strokes run together, so draw the code bigger |
| stem extends past the first and last mark | about 1 p | — |

A hand-drawn stem may wobble and bow, and marks may slant by up to about 15°.

## 3. Sizes

| Size | Groups | Data bytes | Check bytes | Marks in all |
|---|---|---|---|---|
| short | 8 | 5 | 3 | 35 |
| long | 12 | 8 | 4 | 51 |

The data groups come first, then the check groups.

## 4. Error correction

The check bytes are Reed-Solomon over GF(2^8) with the primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D) and
α = 2, the field QR codes use. The generator polynomial for n check bytes is

    g(x) = (x − α^0)(x − α^1) … (x − α^(n−1))

The code is systematic: the codeword is the data bytes followed by the n check bytes, which are the remainder of
data(x) · x^n divided by g(x).

### 4.1 Rule for accepting a read (required)

A group whose mark count is not four is an **erasure**. A reader decodes with erasures and errors and accepts the code
only if

    2 × (groups corrected) + (groups erased) ≤ n − 1

so one check byte is always left unspent as a guard. In practice:

- short code: one misdrawn group, or up to two unreadable groups;
- long code: one misdrawn group and one unreadable group, or up to three unreadable groups.

Anything worse must be refused, not guessed. When a read is refused the reader says why, so the person can fix the
drawing.

### 4.2 How often a bad drawing is read as a different code

If a person misdraws two groups, the read is refused in most cases. The chance that it is instead accepted as a
different valid code is about 1 in 8,000 for the short size and about 1 in 1.4 million for the long size. Use the long
size for anything where a wrong read would matter.

## 5. Meaning of the data

- **Text:** if every byte is printable ASCII (0x20–0x7E), the data is shown as text, with trailing spaces removed.
  Shorter text is padded with spaces when the code is made.
- **ID:** otherwise the data is shown as hexadecimal: 10 hex digits for the short size, 16 for the long size.

Capacity: 2^40 (about 1.1 trillion) short codes and 2^64 (about 18 quintillion) long codes. As text, 95^5 (about 7.7
billion) short codes, or 36^5 (about 60 million) using only letters and digits.

## 6. Worked example: "HELLO" (short size)

Data `48 45 4C 4C 4F`, check bytes `23 F0 91`.

| Group | Byte | Bits | Marks |
|---|---|---|---|
| 1 `H` | 48 | 01 00 10 00 | up, short, down, short |
| 2 `E` | 45 | 01 00 01 01 | up, short, up, up |
| 3 `L` | 4C | 01 00 11 00 | up, short, across, short |
| 4 `L` | 4C | 01 00 11 00 | up, short, across, short |
| 5 `O` | 4F | 01 00 11 11 | up, short, across, across |
| 6 check | 23 | 00 10 00 11 | short, down, short, across |
| 7 check | F0 | 11 11 00 00 | across, across, short, short |
| 8 check | 91 | 10 01 00 01 | down, up, short, up |

Drawn: across, across · gap · group 1 · gap · … · group 8 · gap · across.

Long-size example: "PEN CODE" has the data `50 45 4E 20 43 4F 44 45` and the check bytes `80 74 54 D6`.

## 7. How the reference reader works

1. Grey image, at most 1280 pixels on the long side.
2. **Ink:** pixels clearly darker than the average around them (lighter, for chalk on a dark surface). Areas thick in
   both directions, such as shadows and filled shapes, are dropped, since a pen line is thin one way.
3. **Candidate stems:** the strongest straight lines in the ink (Hough transform), up to 14 of them.
4. **Follow the stem:** from the thinnest stretch outward, predicting each step from a straight fit to the last
   stretch, so a wobbly hand-drawn stem is followed and marks crossing it do not pull it off course.
5. **Find marks:** straighten a strip around the stem, remove the stem, and keep what is attached to it on each side.
   A mark above and a mark below at the same place that are each other's nearest are one mark. A wide, low bulge on
   both sides is a dot.
6. **Kinds:** the lengths split into two clusters, long and short; each side of each mark is long or not.
7. **Groups:** if the line has exactly 35 or 51 marks, cut it into fours. Otherwise use the gaps, placing each cluster
   of marks on the grid of groups, so a missing or extra mark spoils only its own group. Both reading directions are
   tried.
8. **Decide** with the error correction and the rule in 4.1. A line that is not a code (a paper edge, a ruled line,
   handwriting) fails here and the next candidate is tried.

It reads a 1280 × 720 frame in about 30–100 ms in a laptop browser; speed on phones has not been measured. A live reader should accept a code only when two
frames within a few seconds agree.

## 8. Test results so far

Synthetic hand-drawn pictures (`tests/test-pencode.js`; wobbly stems, slanted strokes of uneven length, camera tilt,
uneven light, blur, noise, ruled and squared paper, table edges, shadows): see the table in `README.md`. No picture has
been read as wrong data.

On a real phone: one person, one phone, a handful of drawings, all read. Nothing more has been measured yet. The Test tab
of the app exists to collect that evidence.

## 9. Open questions

- How long people take to draw a code from the guide, and how often they draw it right first time.
- How reading holds up across phones, surfaces, lighting and distances.
- A compact variant for small items (vials, tags), and a variant that can be added to later (a counter).
