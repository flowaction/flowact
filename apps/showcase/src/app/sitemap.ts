import type { MetadataRoute } from 'next';
import { partsOf } from '../index-of-parts.ts';
import { SITE } from '../name.ts';
import { SCREENS } from '../screens.ts';

export default (): MetadataRoute.Sitemap => [
  ...['', '/views', '/screens', '/blocks', '/charts', '/components', '/themes', '/create', '/open', '/scale'],
  ...Object.keys(SCREENS).map((name) => `/screens/${name}`),
  ...partsOf().map(({ name }) => `/components/${name}`),
].map((path) => ({ url: SITE + path }));
