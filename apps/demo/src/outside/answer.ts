/** Draws a Markdown answer while it still comes in. Nothing here knows a framework or sends a request. */
import { marked } from 'marked';
import { safeNodes } from './safe-html.ts';

/** The names of the boxes that scroll by themselves. Replace them in another language. */
export const ANSWER_WORDS = { code: 'Code', table: 'Table' };

/**
 * The text without what is half there at its end: the head of a table until the line under it is in, and a link until
 * it is closed. An open code block needs nothing, since it goes on to the end.
 */
export function arrived(text: string): string {
  const fences = text.match(/^ {0,3}(?:```|~~~)/gm) ?? [];
  if (fences.length % 2 === 1) return text;
  // Limit: a table whose lines start with `|`, which is how models write them.
  const ended = text.endsWith('\n');
  const lines = (ended ? text.slice(0, -1) : text).split('\n');
  const rows = lines.length - 1 - lines.findLastIndex((line) => !line.startsWith('|'));
  if (rows === 1 || (rows === 2 && !ended)) return lines.slice(0, -rows).join('\n');
  return text.replace(/!?\[[^\]\n]*(?:\](?:\([^)\n]*)?)?$/, '');
}

/** Puts the answer in `el`. Call it with the whole text each time more of it came, and with `done` at the end. */
// Limit: reads the whole text again each time. Draw once per frame if answers grow past some ten thousand letters.
export function drawAnswer(el: HTMLElement, text: string, done: boolean): void {
  const nodes = safeNodes(marked.parse(done ? text : arrived(text), { async: false, gfm: true }));
  for (const wide of nodes.querySelectorAll('pre, table')) {
    const box = document.createElement('div');
    box.className = 'answer-wide';
    // So the arrow keys can scroll it.
    box.tabIndex = 0;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', wide.localName === 'pre' ? ANSWER_WORDS.code : ANSWER_WORDS.table);
    wide.replaceWith(box);
    box.append(wide);
  }
  // What is there already stays, and with it what the reader selected or scrolled.
  const next = [...nodes.childNodes];
  let same = 0;
  while (same < next.length && el.childNodes[same]?.isEqualNode(next[same]!)) same++;
  while (el.childNodes.length > same) el.lastChild!.remove();
  el.append(...next.slice(same));
}
