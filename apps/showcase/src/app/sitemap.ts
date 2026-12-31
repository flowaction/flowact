import type { MetadataRoute } from 'next';
import { BLOCK_GROUPS } from '../blocks.ts';
import { partsOf } from '../index-of-parts.ts';
import { SITE } from '../name.ts';
import { SCREENS } from '../screens.ts';

export default (): MetadataRoute.Sitemap => [
  ...['', '/views', '/screens', '/blocks', '/charts', '/components', '/themes', '/create', '/open', '/scale'],
  ...Object.keys(SCREENS).map((name) => `/screens/${name}`),
  ...BLOCK_GROUPS.flatMap(({ id, blocks }) => [`/blocks/${id}`, ...Object.keys(blocks).map((block) => `/blocks/${id}/${block}`)]),
  ...partsOf().map(({ name }) => `/components/${name}`),
].map((path) => ({ url: SITE + path }));
