// The content the site build does not get by hand, written into folders git ignores so that the repository keeps
// one source for each of them. Runs before every build, and before `astro check`, which loads the config.
//
//   .generated/tokens.css      the product's own theme tokens, from @flowact/theme
//   src/content/docs/reference/  the reference pages, from the English package READMEs
//   .generated/sidebar.json    the components and the reference in the sidebar
//   public/img/                the pictures those READMEs use, so the pages fetch nothing from another host
//
// The live examples are a second step (examples.mjs), because they need the demo built and this one does not.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { presetCss } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { base, repository } from '../site.config.mjs';
import { generate } from './reference.mjs';

const site = new URL('..', import.meta.url).pathname;
const generated = join(site, '.generated');

const step = (name, run) => {
  const start = performance.now();
  const note = run();
  console.log(`${name}: ${note} in ${Math.round(performance.now() - start)} ms`);
};

mkdirSync(generated, { recursive: true });

// The site chrome wears the product's own default preset. Starlight's own variables are mapped onto these tokens in
// src/styles/site.css, so the site and the live examples inside it read as one design. Starlight sets data-theme
// before the first paint; the plain :root block is what a reader without JavaScript gets.
step('tokens', () => {
  const preset = PRESETS.find((p) => p.name === 'default');
  const css = [
    presetCss(preset, { mode: 'light' }, ':root'),
    presetCss(preset, { mode: 'light' }, ":root[data-theme='light']"),
    presetCss(preset, { mode: 'dark' }, ":root[data-theme='dark']"),
  ].join('\n');
  writeFileSync(join(generated, 'tokens.css'), `/* Written by tools/content.mjs from @flowact/theme. Do not edit. */\n${css}\n`);
  return `${preset.name} preset, ${Math.round(css.length / 1024)} kB`;
});

step('reference', () => {
  const { sidebar, pages, pictures } = generate({ out: join(site, 'src/content/docs/reference'), images: join(site, 'public/img'), base, repository });
  writeFileSync(join(generated, 'sidebar.json'), `${JSON.stringify(sidebar, null, 2)}\n`);
  return `${pages} pages, ${pictures} pictures`;
});

// The pictures the home page shows, shot by tools/readme-showcase.mjs with the rest of the repository's, so the
// site has no camera of its own and they keep the path they have in the repository, as the reference pictures do.
// After the reference step, which empties the picture folder before it fills it.
step('home pictures', () => {
  const from = join(site, '../../docs/screenshots');
  const to = join(site, 'public/img/docs/screenshots');
  cpSync(join(from, 'home'), join(to, 'home'), { recursive: true });
  for (const mode of ['light', 'dark']) cpSync(join(from, `showcase-${mode}.png`), join(to, `showcase-${mode}.png`));
  cpSync(join(site, '../showcase/public/og.jpg'), join(site, 'public/img/og.jpg'));
  return 'the showcase, the views, and the share picture';
});
