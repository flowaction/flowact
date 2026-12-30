# Presets

A preset sets the color, corners, font, density, and control style of every component on a page. It writes `--fs-*` CSS variables on one element, so nothing is rebuilt. How to apply one, change one, or make your own is in the [`flowact/theme`](../packages/theme/README.md) README.

- 30 presets, each in light, dark, dim, black, or following the system.
- Four control styles, four densities, a high-contrast option, two color-vision options, and settings for print and presentation.
- `node packages/theme/tools/check-theme.mjs` checks contrast and color-vision separation in 720 combinations of these.

[All 30 presets](#all-30-presets) · [Options](#options) · [Control styles](#control-styles) · [Try them](#try-them)

Pictures by component are in the [component gallery](gallery.md). `node tools/theme-screenshots.mjs` takes the pictures on this page.

## All 30 presets

Each screen holds a Gantt, a Kanban board, a Scheduler, a Grid, a Timeline, charts, an org chart, and controls.

### default

| light | dark |
| --- | --- |
| ![default light](screenshots/presets/default-light.png) | ![default dark](screenshots/presets/default-dark.png) |

### accessible

| light | dark |
| --- | --- |
| ![accessible light](screenshots/presets/accessible-light.png) | ![accessible dark](screenshots/presets/accessible-dark.png) |

### brand-seed

| light | dark |
| --- | --- |
| ![brand-seed light](screenshots/presets/brand-seed-light.png) | ![brand-seed dark](screenshots/presets/brand-seed-dark.png) |

### classic

| light | dark |
| --- | --- |
| ![classic light](screenshots/presets/classic-light.png) | ![classic dark](screenshots/presets/classic-dark.png) |

### color-safe

| light | dark |
| --- | --- |
| ![color-safe light](screenshots/presets/color-safe-light.png) | ![color-safe dark](screenshots/presets/color-safe-dark.png) |

### color-safe-tritan

| light | dark |
| --- | --- |
| ![color-safe-tritan light](screenshots/presets/color-safe-tritan-light.png) | ![color-safe-tritan dark](screenshots/presets/color-safe-tritan-dark.png) |

### dense

| light | dark |
| --- | --- |
| ![dense light](screenshots/presets/dense-light.png) | ![dense dark](screenshots/presets/dense-dark.png) |

### dim

| light | dark |
| --- | --- |
| ![dim light](screenshots/presets/dim-light.png) | ![dim dark](screenshots/presets/dim-dark.png) |

### frost

| light | dark |
| --- | --- |
| ![frost light](screenshots/presets/frost-light.png) | ![frost dark](screenshots/presets/frost-dark.png) |

### graphite

| light | dark |
| --- | --- |
| ![graphite light](screenshots/presets/graphite-light.png) | ![graphite dark](screenshots/presets/graphite-dark.png) |

### high-contrast

| light | dark |
| --- | --- |
| ![high-contrast light](screenshots/presets/high-contrast-light.png) | ![high-contrast dark](screenshots/presets/high-contrast-dark.png) |

### korean

| light | dark |
| --- | --- |
| ![korean light](screenshots/presets/korean-light.png) | ![korean dark](screenshots/presets/korean-dark.png) |

### midnight

| light | dark |
| --- | --- |
| ![midnight light](screenshots/presets/midnight-light.png) | ![midnight dark](screenshots/presets/midnight-dark.png) |

### minimal

| light | dark |
| --- | --- |
| ![minimal light](screenshots/presets/minimal-light.png) | ![minimal dark](screenshots/presets/minimal-dark.png) |

### nature

| light | dark |
| --- | --- |
| ![nature light](screenshots/presets/nature-light.png) | ![nature dark](screenshots/presets/nature-dark.png) |

### nocturne

| light | dark |
| --- | --- |
| ![nocturne light](screenshots/presets/nocturne-light.png) | ![nocturne dark](screenshots/presets/nocturne-dark.png) |

### ocean

| light | dark |
| --- | --- |
| ![ocean light](screenshots/presets/ocean-light.png) | ![ocean dark](screenshots/presets/ocean-dark.png) |

### paper

| light | dark |
| --- | --- |
| ![paper light](screenshots/presets/paper-light.png) | ![paper dark](screenshots/presets/paper-dark.png) |

### pastel

| light | dark |
| --- | --- |
| ![pastel light](screenshots/presets/pastel-light.png) | ![pastel dark](screenshots/presets/pastel-dark.png) |

### plum

| light | dark |
| --- | --- |
| ![plum light](screenshots/presets/plum-light.png) | ![plum dark](screenshots/presets/plum-dark.png) |

### presentation

| light | dark |
| --- | --- |
| ![presentation light](screenshots/presets/presentation-light.png) | ![presentation dark](screenshots/presets/presentation-dark.png) |

### print

| light | dark |
| --- | --- |
| ![print light](screenshots/presets/print-light.png) | ![print dark](screenshots/presets/print-dark.png) |

### retro

| light | dark |
| --- | --- |
| ![retro light](screenshots/presets/retro-light.png) | ![retro dark](screenshots/presets/retro-dark.png) |

### sand

| light | dark |
| --- | --- |
| ![sand light](screenshots/presets/sand-light.png) | ![sand dark](screenshots/presets/sand-dark.png) |

### soft

| light | dark |
| --- | --- |
| ![soft light](screenshots/presets/soft-light.png) | ![soft dark](screenshots/presets/soft-dark.png) |

### sunset

| light | dark |
| --- | --- |
| ![sunset light](screenshots/presets/sunset-light.png) | ![sunset dark](screenshots/presets/sunset-dark.png) |

### symmetric

| light | dark |
| --- | --- |
| ![symmetric light](screenshots/presets/symmetric-light.png) | ![symmetric dark](screenshots/presets/symmetric-dark.png) |

### terminal

| light | dark |
| --- | --- |
| ![terminal light](screenshots/presets/terminal-light.png) | ![terminal dark](screenshots/presets/terminal-dark.png) |

### touch

| light | dark |
| --- | --- |
| ![touch light](screenshots/presets/touch-light.png) | ![touch dark](screenshots/presets/touch-dark.png) |

### wireframe

| light | dark |
| --- | --- |
| ![wireframe light](screenshots/presets/wireframe-light.png) | ![wireframe dark](screenshots/presets/wireframe-dark.png) |

## Options

Any preset takes these. The pictures show the `default` preset, and `dense` for the last one.

| High contrast | Red-green color vision |
| --- | --- |
| ![default in high contrast](screenshots/presets/default-high-contrast.png) | ![default with status and chart colors for red-green color vision](screenshots/presets/default-red-green.png) |

| Blue-yellow color vision | Compact density |
| --- | --- |
| ![default with status and chart colors for blue-yellow color vision](screenshots/presets/default-blue-yellow.png) | ![dense in compact density](screenshots/presets/dense-compact.png) |

## Control styles

A preset picks one of four control styles, and an app can pick another. The style sets height, corners, borders, focus ring, hover, and icon stroke of every button, field, menu, tab, and calendar.

| Style | Look |
| --- | --- |
| `clean` | Thin borders, a light shadow, a focus ring outside the control. The default |
| `tonal` | Filled containers, pill buttons, underlined fields, round days, a check on the chosen item |
| `crisp` | Small corners, 1px strokes, underlined tabs, a double focus line |
| `soft` | No borders, raised surfaces, sunken fields, a sliding selection, a dot under today |

![Time editor, Kanban cards, and a Scheduler day in the four control styles](screenshots/presets/ui-styles.png)

![The same screen in the graphite preset, dark](screenshots/presets/ui-styles-dark.png)

Icons follow the preset (Lucide lines, Tabler bold lines, or Tabler filled) and can be replaced.

## Try them

`pnpm --filter @flowact/demo exec vite` serves the demo. Any of its component pages takes `?theme=<preset>&mode=dark`.

- `theme-gallery.html` shows the colors of all presets, every sample in one preset, or one sample in every preset.
- `theme-editor.html` builds a preset, checks its contrast, and gives it back as a code, CSS, or TypeScript.
- `ui-kit.html` shows every control and state per style.

| Colors of the presets | Diagrams in `plum` |
| --- | --- |
| ![Light and dark colors of the 30 presets](screenshots/presets/gallery.png) | ![PERT network, flowchart, org chart, and mind map in the plum preset](screenshots/presets/gallery-graphs.png) |

| Charts in `ocean` | One Gantt in every preset |
| --- | --- |
| ![Every chart sample in the ocean preset](screenshots/presets/gallery-charts.png) | ![One Gantt drawn in 30 presets](screenshots/presets/gallery-sample.png) |

![Theme editor with its axes, contrast report, and output](screenshots/presets/editor.png)
