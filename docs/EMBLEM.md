# The Cent Mira emblem

Three figures around the monogram, with the wordmark beneath. It is treated with the same care as
the wordmark: nothing is redrawn, stretched or reinterpreted.

## Where the artwork comes from

- **The three figures** were traced from the founder's photograph of the leather patch. The photo
  was squared up using the patch's engraved border, and each engraved line was followed along its
  centre, so the figures are single clean strokes at the patch's own line weight.
- **The monogram and wordmark** are the existing logo artwork in `frontend/public/brand/logo`,
  placed where they sit on the patch. The emblem shows the monogram as an outline, as engraved.
- **The pattern** follows the founder's own repeat (`pattern-green` / `pattern-cream` in the photo
  library): filled figures and monograms in rows.

The meaning of the figures belongs to the brand. The site never explains them; add wording only
when the founder supplies it.

## Files

`frontend/public/brand/emblem/`

| File | Use |
| --- | --- |
| `sprite.svg` | The figures, outlined monogram and wordmark as symbols. The components draw from this, so the art takes the page's colour and line weight. |
| `emblem.svg` | The complete mark as one file, for anywhere outside the app. |
| `figure-top.svg`, `figure-left.svg`, `figure-right.svg` | Each figure as line art. |
| `silhouette-top.svg`, `silhouette-left.svg`, `silhouette-right.svg` | Each figure filled, as in the founder's pattern. |
| `pattern.svg` | The repeat, used as a tinted background. |

The figures are named for their place in the emblem: `top`, `left`, `right`.
`frontend/src/components/emblem/geometry.ts` holds where each piece sits; it and the artwork were
generated together, so change them together.

## Components

`frontend/src/components/emblem/Emblem.tsx`, styled in `frontend/src/styles/emblem.css`.

| Component | What it is |
| --- | --- |
| `Figure` | One figure, line art. |
| `Silhouette` | One figure, filled. |
| `Sigil` | The outlined monogram. |
| `Emblem` | The complete mark. |
| `EmblemPatch` | The complete mark on its clay leather label. |
| `Watermark` | One large, quiet figure behind a section. |
| `EmblemPattern` | The repeat, as a section background. |
| `FigureRule` | A hairline divider with a figure at its centre. |

All are decorative and hidden from screen readers unless given a `label`. `draw` makes the lines
draw themselves once when scrolled into view; with reduced motion they simply appear.

Two CSS variables tune a placement: `color` tints the art, and `--emblem-line` sets the line weight
in the artwork's own units (`10px` is the weight on the patch; use more when the art is small, less
when it is very large).

## Where it appears

The rule is rhythm, not repetition: usually one figure at a time, the complete emblem rarely.

- **Header**: the outlined monogram beside the wordmark. **Mobile menu**: the emblem at the foot.
- **Home**: one figure in the hero, the three taking turns in the marquee, a second figure beside
  the story, a third pressed into the clay campaign band, the pattern behind the numbers, and the
  complete emblem drawn in at the closing statement.
- **Shop and collections**: a single figure beside the heading photograph, the three in a row on
  the collections index, one rising behind a collection's introduction, and a figure rule at the
  end of a listing.
- **Product**: the emblem beside the close-ups, and a figure rule before the related pieces.
- **Our story**: the emblem beside the headline, the patch with the three figures in a triptych,
  and the emblem at the closing call to action.
- **Footer**: the patch, and the pattern fading out behind the top of the footer.
- **Empty states**: one figure in the arch.
