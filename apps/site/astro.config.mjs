import { readFileSync } from 'node:fs';
import starlight from '@astrojs/starlight';
import { defineConfig, passthroughImageService } from 'astro/config';
import { base, href, npm, origin, repository } from './site.config.mjs';

// tools/content.mjs writes it from the package READMEs before every build.
const reference = JSON.parse(readFileSync(new URL('.generated/sidebar.json', import.meta.url), 'utf8'));

export default defineConfig({
  site: origin,
  base,
  // No picture is resized or re-encoded, so the site needs no build-time image service.
  image: { service: passthroughImageService() },
  integrations: [
    starlight({
      title: 'flowact',
      description: 'Views that show and edit the time data of many projects, in React, Vue, Svelte, and Angular.',
      components: {
        MarkdownContent: './src/components/Content.astro',
        Header: './src/components/Header.astro',
        Footer: './src/components/Footer.astro',
        ThemeSelect: './src/components/ThemeSelect.astro',
      },
      // The showcase's share picture. tools/content.mjs copies it, so the two sites share one.
      head: [
        { tag: 'meta', attrs: { property: 'og:image', content: `${origin}${href('/img/og.jpg')}` } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'A Gantt with the tasks of two projects.' } },
      ],
      customCss: ['@fontsource-variable/outfit/wght.css', './.generated/tokens.css', './src/styles/site.css'],
      social: [
        { icon: 'github', label: 'Source', href: repository },
        { icon: 'npm', label: 'npm', href: npm },
      ],
      // Search reads a Pagefind index built into the site. No request leaves the reader's browser.
      // A page that is about a word stands above a long one that repeats it.
      pagefind: { ranking: { termSaturation: 2, termFrequency: 0.1 } },
      lastUpdated: false,
      expressiveCode: {
        styleOverrides: { borderRadius: 'var(--fs-radius)', borderColor: 'var(--fs-border)', frames: { shadowColor: 'transparent' } },
      },
      sidebar: [
        { label: 'Get started', link: '/start/' },
        { label: 'Live demo', link: '/demo/' },
        {
          label: 'Guides',
          // In the order a reader meets them: what a date means, where the data comes from, what goes around the views, how it looks, who can
          // use it, how to arrive from another library, and what the licence and the version promise.
          items: [
            { label: 'Dates and time zones', link: '/guides/dates/' },
            { label: 'Connecting server data', link: '/guides/server-data/' },
            { label: 'Basic UI', link: '/guides/basic-ui/' },
            { label: 'Adding a block', link: '/guides/blocks/' },
            { label: 'With a coding agent', link: '/guides/coding-agents/' },
            { label: 'Controls of other libraries', link: '/guides/outside-controls/' },
            { label: 'Streamed Markdown answers', link: '/guides/markdown/' },
            { label: 'PDF, signature, QR code, phone number', link: '/guides/documents/' },
            { label: 'A table that changes by words', link: '/guides/view-words/' },
            { label: 'Importing Excel and CSV files', link: '/guides/import-file/' },
            { label: 'Theming', link: '/guides/theming/' },
            { label: 'Languages', link: '/guides/languages/' },
            { label: 'Accessibility', link: '/guides/accessibility/' },
            { label: 'Using another UI kit', link: '/guides/kits/' },
            { label: 'Moving from another library', link: '/guides/migrating/' },
            { label: 'License and versions', link: '/guides/license/' },
            { label: 'Security and legal review', link: '/guides/approval/' },
          ],
        },
        ...reference,
      ],
    }),
  ],
});
