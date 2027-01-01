# flowact/ui-css

The CSS text of the control primitives the components share (buttons, inputs, menus, choice controls, surfaces, tabs, calendars, time lists, badges), a default token set, and `adoptStyle`. No runtime dependencies. Framework-neutral, and the CSS is plain strings, so no bundler setup is needed.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/ui-css`.

| soft light | graphite dark |
| --- | --- |
| ![Controls in context, soft light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/controls-in-context-soft-light.png) | ![Controls in context, graphite dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/controls-in-context-graphite-dark.png) |

| ocean light | plum dark |
| --- | --- |
| ![Controls in context, ocean light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/controls-in-context-ocean-light.png) | ![Controls in context, plum dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/controls-in-context-plum-dark.png) |

More samples and presets are in the [Controls gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#controls).

```ts
import { BASE_CSS, FIELD_CSS, CALENDAR_CSS, TOKENS_CSS, adoptStyle } from 'flowact/ui-css';

adoptStyle(document.documentElement, TOKENS_CSS); // defaults for a page without a theme. Once per document
for (const css of [BASE_CSS, FIELD_CSS, CALENDAR_CSS]) adoptStyle(host, css);
```

## There is no CSS file

`flowact/ui-css` holds TypeScript only, and an app has nothing to import from it for the look. When a component mounts, it `adoptStyle`s the rules into its own root, the document or a shadow root. Every component of the suite does that, so an app imports no CSS and needs no bundler setup. An app that renders on a server can import `flowact/ui.css`, the rules of the basic UI as one file, so the page is styled before any script runs. To choose the colors and the sizes, call `applyPreset` of `flowact/theme` once on the document; a preset wins over the `TOKENS_CSS` defaults.

## API

| Name | What it does |
|---|---|
| `BASE_CSS` | Icon size and stroke width, the state layer, the spinning icon, separators (`.fs-sep`, `.fs-vsep`), `forced-colors` rules, the button `.fs-btn` and the group `.fs-group`. Every other set is used together with this one |
| `FIELD_CSS` | `.fs-form-item`, `.fs-label`, `.fs-help`, the input group `.fs-field` (addons, separators), the select trigger `.fs-select` and its `.fs-select-root` box |
| `MENU_CSS` | `.fs-menu` and `.fs-item` for menus, listboxes, and comboboxes |
| `CHOICE_CSS` | `.fs-choice`, `.fs-check`, `.fs-radio`, `.fs-switch` |
| `SURFACE_CSS` | `.fs-card`, `.fs-pop`, `.fs-tooltip`, `.fs-dialog` and its top layer placement `.fs-dialog-layer` |
| `TABS_CSS` | the segmented control `.fs-seg`, `.fs-tabs`, `.fs-toolbar` |
| `CALENDAR_CSS` | `.fs-cal` and the day cell `.fs-day` (today, picked, range, outside the month, disabled, focus) |
| `TIMELIST_CSS` | `.fs-timelist`, `.fs-time` |
| `BADGE_CSS` | `.fs-badge`, `.fs-kbd`, `.fs-avatar`, the empty state `.fs-empty` |
| `TOKENS_CSS` | The default token set on `:where(:root)`. Equal to the light `default` preset of `flowact/theme` with the `clean` interface style. Its specificity is 0, so the values of `applyPreset` win. It sets no font token, so the page font is inherited |
| `adoptStyle(el, css)` | Adds `css` to the root node of `el` (a shadow root or the document) as a constructed `CSSStyleSheet`, once per root and text. Works under a strict CSP (`style-src 'self'`) |

ARIA attributes (`aria-pressed`, `aria-checked`, `aria-selected`, `aria-current`, `aria-invalid`, `aria-busy`, `disabled`) set the state, and `.is-hover`, `.is-press`, and `.is-focus` are taken as well for static pictures. The interface styles (`clean`, `tonal`, `crisp`, `soft`) change only token values; the CSS text is one. A chosen part has a line beside its tint, `--fs-selected-bar` thick and in `--fs-selection-line`, and a checkbox or radio with an error a second ring, `--fs-check-invalid-width` thick, so neither is told by color alone. `0px` turns a mark off. The `resolvePreset` of `flowact/theme` produces the tokens from the `ui` axis of a preset.

When the primitive CSS is added inside a shadow root, add `TOKENS_CSS` to the document anyway, since it matches `:root`.

## Size

All sets bundled and minified are 6.4 KB gzip. `BASE_CSS` and `FIELD_CSS` alone are 2.4 KB gzip.

## Attribution

The control measures of `TOKENS_CSS` (`src/tokens.ts`) (button heights 24/32/36/40, horizontal padding, corner ratio, the 3px focus halo, the 32px calendar cell, the 3px inner padding of the tab list) are the `clean` interface style values of `flowact/theme`, taken from shadcn/ui tag `shadcn@4.24.1` (MIT, Copyright (c) 2023 shadcn). Only the numbers were taken, not code or class strings. Colors and shadows are our own values. The `LICENSE.md` text follows.

```text
MIT License

Copyright (c) 2023 shadcn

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
