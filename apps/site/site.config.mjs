// The values a host or a release changes, in one place. astro.config.mjs, the page components, and the build
// scripts under tools/ all read them here, so no second copy can drift.
//
// base: the path the site is served under. No host is chosen, so it comes from the environment and defaults to the
// root. Build another one with SITE_BASE=/flowact/ pnpm --filter @flowact/site build.
// packageName and onNpm: whether the install steps can be followed as they are. False shows a notice with them.

import kit from '../../packages/ui/package.json' with { type: 'json' };
import manifest from './package.json' with { type: 'json' };

export const base = process.env.SITE_BASE || '/';
/** Where this site is published. Canonical addresses, the sitemap, and the share picture start with it. */
export const origin = 'https://flowact-docs.vercel.app';
export const packageName = 'flowact';
export const onNpm = true;
/** Every package of the suite has the same version. */
export const version = kit.version;
/** The site that shows the components at work, apps/showcase. */
export const showcase = 'https://flowact.vercel.app';
/** Where the source is. It lives in the manifest, which is where a repository address belongs. */
export const repository = manifest.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');
export const npm = `https://www.npmjs.com/package/${packageName}`;
/** The top menu of the showcase, as apps/showcase/src/parts/head.tsx has it. Change both together. */
export const menu = [['/views', 'Gantt & grid'], ['/charts', 'Charts'], ['/components', 'Components'], ['/blocks', 'Blocks'], ['/screens', 'Templates'], ['/themes', 'Themes']];

/**
 * `path` under the site base. `path` starts with a slash. Not named `url`: MDX gives every page an export of
 * that name, and a page that imported one would not compile.
 */
export function href(path) {
  return `${base.replace(/\/$/, '')}${path}`;
}
