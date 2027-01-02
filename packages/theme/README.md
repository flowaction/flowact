# flowact/theme

Changes the color, shape, font, density, and time display of every flowact component with one preset. Tokens are `--fs-*` CSS variables, and the meaning of each axis is in the Axes section below. No runtime dependencies. The components have a default look without this package; when this package puts tokens on a page root, the components below it follow.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/theme`.

| ocean light | midnight dark |
| --- | --- |
| ![ocean light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/presets/ocean-light.png) | ![midnight dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/presets/midnight-dark.png) |

| sunset light | nocturne dark |
| --- | --- |
| ![sunset light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/presets/sunset-light.png) | ![nocturne dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/presets/nocturne-dark.png) |

| paper light | terminal dark |
| --- | --- |
| ![paper light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/presets/paper-light.png) | ![terminal dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/presets/terminal-dark.png) |

Whole screens in all 30 presets are in the [preset gallery](https://github.com/flowaction/flowact/blob/main/docs/presets.md), and pictures by component in the [component gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md).

```ts
import { applyPreset, definePreset } from 'flowact/theme';
import { soft } from 'flowact/theme/presets/soft';

const stop = applyPreset(document.getElementById('app')!, soft, { mode: 'system', density: 'compact' });
const mine = definePreset({ extends: soft, name: 'mine', accent: '#0f766e' });
```

## API

| Name | What it does |
|---|---|
| `definePreset(input)` | A preset with checked axis values. Given another preset object in `extends`, it spreads those values first and overrides them (`chart`, `time`, `modes`, and `display` merge key by key). An unknown axis or value, or a missing required axis (`name`, `gray`, `accent`, `style`, `font`), is `RangeError` |
| `resolvePreset(preset, display?)` | An object of token names and values. Every color is `#rrggbb` (`#rrggbbaa` with transparency). The same input gives the same values |
| `applyPreset(root, preset, display?)` | Sets the tokens on the root element with CSSOM `style.setProperty`. Works under a strict CSP (`style-src 'self'`). Sets `data-fs-mode`, `data-fs-preset`, and `color-scheme`, and dispatches an `fs-themechange` event. With `mode: 'system'` it follows the OS setting and sets the tokens again when it changes. Returns a function that removes them |
| `applyDisplay(root, display)` | Keeps the applied preset and changes only the display settings |
| `presetCss(preset, display?, selector?)` | The same tokens as CSS text. With `system`, the dark values go inside `prefers-color-scheme`. For files made at build time |
| `presetTokens(preset, display?)` | The same tokens in the [Design Tokens format](https://www.designtokens.org/tr/2025.10/format/) 2025.10, for a design tool. See [A token file](#a-token-file) |
| `encodePreset(preset, base?)`, `decodePreset(code, presets?)` | Turns axis values into one `fs2.` line and reads it back (`fs1.` codes are read too). For sharing and URLs |
| `checkPreset(preset, display?)` | Checks WCAG 2 contrast pairs and, for the color vision variants, color distance after the Machado 2009 simulation. The result has `ok`, `failures`, `exempt`, `vision` |
| `makeScale(seed, mode, contrast?, neutral?)` | A 12-step scale from an OKLCH seed |
| `contrast`, `ensureContrast`, `onColor`, `simulate`, `hexToOklch`, `oklchToHex`, `oklabDistance` | Color math helpers |

## Axes

The preset sets the brand axes, and the user sets the display axes. Display settings take precedence over the preset's `display`.

| Layer | Axis | Values |
|---|---|---|
| brand | `gray` | `neutral`, `cool`, `warm`, `steel`, `sand`, `sage`, `plum`, `olive` |
| brand | `accent` | 18 colors (`red` to `brown`) or a `#rrggbb` seed |
| brand | `style` | `standard`, `sharp`, `soft`, `flat`, `outline`, `elevated`, `dense`, `rounded`. A bundle of corners, borders, shadows, default density, selection, and surface |
| brand | `ui` | Interface style `clean` (default), `tonal`, `crisp`, `soft`. Tokens for control size, corners, variants, states, and motion. The primitive CSS rules are in `flowact/ui-css` |
| brand | `radius`, `font`, `numeric`, `surface`, `selection` | Corners `0` to `16` or `full`, 8 font stacks, `tabular` or `proportional`, `solid`, `layered`, or `translucent`, `fill`, `outline`, or `bar` |
| brand | `chart` | 10 categorical (`suite`, `vivid`, `muted`, `pastel`, `deep`, `safe`, `brewer-set2`, `brewer-dark2`, `glacier`, `candy`), 6 sequential, 4 diverging |
| brand | `time` | How non-working time, today (`line`, `band` over the whole day, or `none`), critical, baseline, slack, and progress are shown |
| display | `mode`, `contrast`, `vision` | `light`, `dark`, `dim`, `black`, `system`; `standard`, `high`; `default`, `red-green`, `blue-yellow` |
| display | `density`, `scale`, `textSize`, `motion`, `a11y`, `output` | 4 densities, size 90 to 110%, text 90 to 120%, 3 motion levels, 4 accessibility toggles (`patterns` is the one on by default), `screen`, `print`, `presentation` |

Contrast is met when the values are generated. Values set by hand (the editor palette) also get their lightness moved, as a last step, up to the minimum of each contrast pair. A sequential palette runs toward the color that stands out most against the background, so step 9 is always the high end. An item color is drawn as a line and a fill, so, like a chart color, its lightness moves until it reaches the part minimum against the page (3:1, 4.5:1 at high contrast) before the text on it is chosen. The state pattern (`a11y.patterns`, `--fs-status-pattern`) is on by default, so an over-allocated or over-limit cell is not told by its color alone. What is chosen carries a line too: `--fs-selected-bar` is its thickness, at the start edge of a row and under a tab, a pressed button, and the days of a range, and `--fs-selection-line` is its color: the primary of the preset, moved where needed to keep the part minimum on every fill it is drawn on. In a color vision variant, the state colors and the categorical palette switch to the values for that variant and the state pattern comes back on when it was turned off. The state colors and chart colors a preset sets by hand are not used then.

## Presets

Import them one at a time as `flowact/theme/presets/<name>`. `PRESETS` of `flowact/theme/presets` holds all 30 (for gallery and editing pages).

`default`, `classic`, `minimal`, `soft`, `dense`, `touch`, `graphite`, `paper`, `midnight`, `dim`, `nature`, `sunset`, `ocean`, `plum`, `sand`, `frost`, `pastel`, `nocturne`, `symmetric`, `retro`, `terminal`, `korean`, `accessible`, `high-contrast`, `color-safe`, `color-safe-tritan`, `print`, `presentation`, `wireframe`, `brand-seed`

The file name is the preset name, and the export name is camelCase (`highContrast` in `high-contrast.ts`, `defaultPreset` in `default.ts`).

## A theme from another kit

`shadcnPreset(css)` turns the text of a shadcn/ui `globals.css` into a preset: `:root` is the light set and `.dark` the dark one. Write both beside the app's own styles, and the app's dark class switches the views too.

```ts
import { presetCss, shadcnPreset } from 'flowact/theme';

const globals = ':root { --background: #fff; --foreground: #111; --primary: #2563eb } .dark { --background: #111; --foreground: #eee; --primary: #60a5fa }'; // your globals.css
const preset = shadcnPreset(globals);
const both = presetCss(preset, { mode: 'light' }, ':root') + presetCss(preset, { mode: 'dark' }, '.dark');
```

A value it cannot read throws a `RangeError` that names the variable. For any other kit, map its variables by hand with `definePreset({ modes })`; `readColor(value)` turns a CSS color into hex, also the `lab()` that some bundlers write for `oklch()`. The site guide "Using another UI kit" shows how.

## A token file

`presetTokens(preset, { mode })` gives the tokens of one mode in the Design Tokens format, the standard that design tools read. Write a file for each mode when you build:

```ts
import { presetTokens } from 'flowact/theme';
import { ocean } from 'flowact/theme/presets/ocean';

const light = JSON.stringify(presetTokens(ocean, { mode: 'light' }), null, 2); // ocean.light.tokens.json
const dark = JSON.stringify(presetTokens(ocean, { mode: 'dark' }), null, 2); // ocean.dark.tokens.json
```

All tokens are in the group `fs`, by their name without `--fs-`: `--fs-primary` is `fs.primary`. Colors, sizes, shadows, fonts, numbers, the duration, and the curve are in it, and a token that follows another one, such as the background of a card, refers to it. What the format has no type for is left out: keywords such as `dashed`, the striped patterns, percentages, lengths in `em`, and a length for each side.

## Icons

Import them one at a time as `flowact/theme/icons/<name>`. The `icons` field of a preset picks a set, and `applyPreset` changes the icons of the components under the root (components already attached redraw at once). A set's stroke width takes precedence over the `--fs-icon-stroke` the `ui` axis sets, and a preset without `icons` uses the `ui` axis value. The 32 names are `ICON_NAMES`.

| Set | Export | Stroke width | Drawn from | Built-in presets |
|---|---|---|---|---|
| `line` | `line` | 1.75 | Lucide | default (presets without `icons` and components without a theme) |
| `line-bold` | `lineBold` | 2.25 | Tabler outline | `terminal`, `touch` |
| `filled` | `filled` | 2 | Tabler filled, outline for names with no filled form | `soft`, `pastel` |
| `weight` | `weightLight`, `weight`, `weightBold` | none | Phosphor light, regular, bold (set names `weight-light`, `weight`, `weight-bold`) | none |
| `rounded` | `rounded` | none | Material Symbols rounded, weight 400 | none |
| `compact` | `compact` | none | Bootstrap Icons (16 grid) | none |

`weight`, `rounded`, and `compact` are filled outline drawings, so they keep their source grid (256, 960, 16) in the `<svg viewBox>` piece. The stroke width token does not change their shape. `icons/weight` holds the three weights, and the bundler drops the weights not used.

An icon value is SVG path data or an SVG piece of elements and attributes alone (no text and no entity). A component builds the piece tag by tag, so a page that enforces Trusted Types needs no policy for it.

```ts
import { definePreset } from 'flowact/theme';
import { lineBold } from 'flowact/theme/icons/line-bold';
import { soft } from 'flowact/theme/presets/soft';

const mine = definePreset({ extends: soft, name: 'mine', icons: lineBold });
createGrid(el, { ...options, icons: { 'more-vertical': 'M4 12h16M4 6h16M4 18h16' } }); // overrides one component only
```

## Attribution

The sources the values were taken from, with versions, are listed below. Each value file has a source line at its top.

- ColorBrewer color values (`brewer-set2`, `brewer-dark2`, `blues`, `greens`, `red-blue`, `purple-green`, `brown-teal`): Apache-2.0, Cynthia Brewer, Mark Harrower, The Pennsylvania State University. Read from `d3-scale-chromatic` 3.1.1 (ISC, Mike Bostock).
- viridis, magma, cividis values: matplotlib colormaps (CC0), read from `d3-scale-chromatic` 3.1.1.
- Color values of Nord develop@005e87ea `src/nord.scss` (MIT, Copyright (c) 2016-present Sven Greb), the Catppuccin palette (MIT, Copyright (c) 2021 Catppuccin), Dracula v1.2.5 (MIT, Zeno Rocha), Solarized (MIT, Copyright (c) 2011 Ethan Schoonover), and Gruvbox community (MIT, Copyright (c) 2018 Pavel Pertsev). The notices are in the root `NOTICE`.
- The Okabe-Ito color list and the Machado, Oliveira, and Fernandes 2009 color vision simulation matrices (the numbers of the paper).
- Interface style measures (`values/ui.ts`): shadcn/ui (MIT, Copyright (c) 2023 shadcn), `@material/web` (Apache-2.0), `@fluentui/tokens` (MIT, Copyright (c) Microsoft Corporation), `@radix-ui/themes` (MIT, Copyright (c) 2023 WorkOS). Only the numbers were taken, not code.
- Icon paths (`src/icons/`, and the `src/icons.ts` copies `tools/icons.mjs` writes into the component packages): Lucide `lucide-static` 1.94.0 (ISC, MIT for the icons that come from Feather), Tabler `@tabler/icons` 3.60.0 (MIT), Phosphor `@phosphor-icons/core` 2.1.1 (MIT), Bootstrap Icons `bootstrap-icons` 1.13.2 (MIT), Material Symbols `@material-symbols/svg-400` 0.51.0 (Apache-2.0, Google). The `LICENSE` texts of the tarballs follow. For Apache-2.0, the notice and the address of the license text are given.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

```text
MIT License

Copyright (c) 2020-2026 Paweł Kuna

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

```text
MIT License

Copyright (c) 2023 Phosphor Icons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

```text
The MIT License (MIT)

Copyright (c) 2019-2024 The Bootstrap Authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

```text
Material Symbols by Google (rounded icons in src/icons/rounded.ts), read from
@material-symbols/svg-400 0.51.0, whose LICENSE is the Apache License 2.0.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```
