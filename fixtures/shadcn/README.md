# shadcn/ui theme fixtures

Seven published `globals.css` themes, unedited, for testing that `shadcnPreset` reads the files people really use. The comment at the head of each file gives its origin, version, and license.

| File | What it is | Source | License |
|---|---|---|---|
| `default.css` | `neutral` of the current scaffold. `oklch()`, `@theme inline`, `@layer base`, chart and sidebar variables | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) `apps/v4/content/docs/theming.mdx`, tag `shadcn@4.24.1` (commit `a3ba5d44947e53034ac124f728e20b3b5b20e53f`, 2026-12-04) | MIT |
| `slate-hsl.css` | `slate` of the old scaffold. Three HSL values | [shadcn-ui/ui](https://github.com/shadcn-ui/ui), tag `shadcn@2.3.0` (commit `c8c4027b...`, 2025-01-28) | MIT |
| `docs-sidebar-hsl.css` | The theme of the shadcn documentation site itself at that time. Three HSL values and the old name `--sidebar-background` | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) `apps/www/styles/globals.css`, tag `shadcn@2.3.0` | MIT |
| `taxonomy.css` | A real app. Three HSL values, blank lines inside a block, `--radius` in `.dark` as well, no chart or sidebar variables | [shadcn-ui/taxonomy](https://github.com/shadcn-ui/taxonomy) `styles/globals.css` | MIT |
| `ai-chatbot.css` | A real app. Fractional alpha in `oklch()` (`/ 0.06`), outside tokens such as `--shadow-*` and `--ease-*` | [vercel/ai-chatbot](https://github.com/vercel/ai-chatbot) `app/globals.css` | Apache-2.0 |
| `doom-64.css` | A made theme. High saturation and `--radius: 0px`, with `--destructive-foreground`, which the current scaffold does not have | [tweakcn](https://tweakcn.com/) preset `doom-64` | Apache-2.0 (the presets are in the application repository, `utils/theme-presets.ts`) |
| `vintage-paper.css` | A made theme. A warm monochrome, with a background that is not white and a brand color of medium lightness | [tweakcn](https://tweakcn.com/) preset `vintage-paper` | Same as above |
