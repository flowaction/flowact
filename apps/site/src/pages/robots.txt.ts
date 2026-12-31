import { href, origin } from '../../site.config.mjs';

/** The live examples are parts of other pages. */
export const GET = () => new Response(`User-agent: *\nDisallow: ${href('/examples/')}\nDisallow: ${href('/parts/')}\n\nSitemap: ${origin}${href('/sitemap-index.xml')}\n`);
