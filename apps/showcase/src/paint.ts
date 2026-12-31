import { codeToTokens, createCssVariablesTheme, type BundledLanguage } from 'shiki';
import type { CodeToken } from '@flowact/ui-react';

export interface Painted { readonly code: string; readonly tokens: readonly (readonly CodeToken[])[] }

/** The colors are variables of site.css, so code follows the look of the page. */
const theme = createCssVariablesTheme({ name: 'site', variablePrefix: '--code-' });
/** A name for each color keeps the answer small. Punctuation keeps the color of the text. */
const kindOf = (color = '') => /^var\(--code-token-(?!punctuation)([\w-]+)\)$/.exec(color)?.[1];

/** The code with a kind for each piece. It runs when the site is built, so no highlighter goes to the reader. */
export async function paint(source: string, lang: BundledLanguage): Promise<Painted> {
  const code = source.trimEnd();
  const { tokens } = await codeToTokens(code, { lang, theme });
  return {
    code,
    tokens: tokens.map((line) => {
      const out: { text: string; class?: string }[] = [];
      for (const { content, color } of line) {
        const kind = content.trim() ? kindOf(color) : out.at(-1)?.class?.slice(5);
        const last = out.at(-1);
        if (last && last.class === (kind && `code-${kind}`)) last.text += content;
        else out.push({ text: content, ...(kind && { class: `code-${kind}` }) });
      }
      return out;
    }),
  };
}
