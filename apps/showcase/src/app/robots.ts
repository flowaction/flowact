import type { MetadataRoute } from 'next';
import { SITE } from '../name.ts';

/** The screens in frames and the code behind the Code buttons are parts of other pages. */
export default (): MetadataRoute.Robots => ({ rules: { userAgent: '*', disallow: ['/live/', '/source/'] }, sitemap: `${SITE}/sitemap.xml` });
