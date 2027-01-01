import { COPY_BUTTON_MESSAGES, COPY_BUTTON_STYLE, type CopyButtonMessages } from './copy-button.ts';
import type { Attrs, Loose } from './types.ts';

/** A piece of a line, as any highlighter gives it: a class of the app's stylesheet, or a colour. */
export interface CodeToken {
  readonly text: string;
  readonly class?: string;
  readonly color?: string;
}
/** Line numbers as shown: `[2, 4, 5]`, or `'2,4-5'` as a Markdown fence writes them. */
export type CodeLines = readonly number[] | string;

/** Every word a code block puts into the accessibility tree by itself. */
export interface CodeBlockMessages extends CopyButtonMessages {
  /** The name of a block without a title. */
  code: string;
}
export const CODE_BLOCK_MESSAGES: CodeBlockMessages = { ...COPY_BUTTON_MESSAGES, code: 'Code' };

export interface CodeBlockProps {
  /** The code as text: what shows, and what the copy button copies. */
  code: string;
  /** A file name, or what the code is. */
  title?: string;
  /** A word at the end of the header, `TypeScript`. It highlights nothing. */
  language?: string;
  /** The code highlighted, one list of pieces per line. */
  tokens?: readonly (readonly CodeToken[])[];
  /** The code highlighted, as trusted markup. It goes in as it is, so never pass what a user wrote. A page that enforces Trusted Types takes `tokens`. */
  html?: string;
  lineNumbers?: boolean;
  /** The number of the first line. 1 unless said. */
  startLine?: number;
  /** Lines to call out. */
  highlight?: CodeLines;
  /** Lines of a diff. Each carries a sign beside its colour. */
  added?: CodeLines;
  removed?: CodeLines;
  /** Breaks long lines instead of scrolling. */
  wrap?: boolean;
  /** How many lines show before the block scrolls. */
  maxRows?: number;
  /** `sm` for the output of a step. */
  size?: 'sm' | 'md';
  tone?: 'danger';
  /** The copy button. True unless said. */
  copy?: boolean;
  messages?: Partial<CodeBlockMessages>;
}

export interface CodeLine {
  readonly attrs: Attrs;
  readonly tokens: readonly CodeToken[];
  readonly html: string | undefined;
}

const OWN_CSS =
  '.fs-codeblock{position:relative;box-sizing:border-box;width:100%;min-width:0;border:1px solid var(--fs-border);border-radius:var(--fs-radius-card);background:var(--fs-muted);color:var(--fs-fg);overflow:clip;--_px:14px}.fs-codeblock[data-size="sm"]{--_px:10px}' +
  '.fs-codeblock[data-tone="danger"]{border-color:var(--fs-danger);background:var(--fs-danger-subtle);color:var(--fs-on-danger-subtle)}' +
  '.fs-codeblock-head{display:flex;align-items:center;gap:8px;min-height:36px;padding-inline:var(--_px) 4px;border-block-end:1px solid var(--fs-border);font-size:12px}.fs-codeblock-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}.fs-codeblock-language{color:var(--fs-muted-fg)}.fs-codeblock[data-tone="danger"] .fs-codeblock-language{color:inherit}.fs-codeblock-end{display:inline-flex;align-items:center;gap:2px;margin-inline-start:auto}.fs-codeblock-end:empty{display:none}' +
  '.fs-codeblock-end.is-floating{position:absolute;z-index:1;inset-block-start:6px;inset-inline-end:6px;border-radius:var(--fs-radius-control);background:var(--fs-muted)}@media (hover:hover){.fs-codeblock:not(:hover,:focus-within) > .fs-codeblock-end.is-floating{opacity:0}}' +
  '.fs-codeblock-code{--_lh:20px;box-sizing:border-box;margin:0;padding:12px 0;overflow:auto;outline:none;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;line-height:var(--_lh);text-align:left;white-space:pre;tab-size:2}.fs-codeblock[data-size="sm"] > .fs-codeblock-code{--_lh:18px;padding-block:8px;font-size:12px}.fs-codeblock-code[data-rows]{max-height:calc(var(--_rows) * var(--_lh) + 12px)}' +
  '.fs-codeblock-code > code{display:block;width:max-content;min-width:100%;font:inherit}.fs-codeblock-code[data-wrap]{white-space:pre-wrap;overflow-wrap:anywhere}.fs-codeblock-code[data-wrap] > code{width:auto}.fs-codeblock-code:focus-visible{box-shadow:inset 0 0 0 2px var(--fs-ring)}' +
  // A drawn sign and number are not part of a selection, and `/ ""` keeps the number out of a screen reader.
  '.fs-line{position:relative;display:block;padding-inline:var(--_px);min-height:var(--_lh)}.fs-codeblock-code[data-signs] .fs-line{padding-inline-start:calc(var(--_px) + 2ch)}.fs-line[data-line]{padding-inline-start:calc(var(--_px) + var(--_w,2ch) + 2ch)}.fs-codeblock-code[data-signs] .fs-line[data-line]{padding-inline-start:calc(var(--_px) + var(--_w,2ch) + 4ch)}' +
  '.fs-line[data-line]::before{content:attr(data-line);content:attr(data-line) / "";position:absolute;inset-inline-start:var(--_px);width:var(--_w,2ch);color:var(--fs-muted-fg);text-align:end}' +
  [3, 4, 5, 6, 7].map((n) => `.fs-codeblock-code[data-digits="${n}"]{--_w:${n}ch}`).join('') +
  '.fs-line.is-marked{background:color-mix(in oklab,var(--fs-primary) 12%,transparent);box-shadow:inset 3px 0 var(--fs-primary)}.fs-line.is-added{background:color-mix(in oklab,var(--fs-success) 16%,transparent)}.fs-line.is-removed{background:color-mix(in oklab,var(--fs-danger) 14%,transparent)}' +
  '.fs-line:is(.is-added,.is-removed)::after{position:absolute;inset-block-start:0;inset-inline-start:var(--_px)}.fs-line[data-line]:is(.is-added,.is-removed)::after{inset-inline-start:calc(var(--_px) + var(--_w,2ch) + 2ch)}.fs-line.is-added::after{content:"+"}.fs-line.is-removed::after{content:"\\2212"}' +
  '@media (forced-colors:active){.fs-line.is-marked{border-inline-start:3px solid Highlight}}';
export const CODE_BLOCK_STYLE: readonly string[] = [...COPY_BUTTON_STYLE, OWN_CSS];

function lineSet(lines: CodeLines | undefined): ReadonlySet<number> {
  if (typeof lines !== 'string') return new Set(lines);
  const out = new Set<number>();
  for (const part of lines.split(',')) {
    const [from = NaN, to = from] = part.split('-').map(Number);
    for (let n = from; n <= to; n++) out.add(n);
  }
  return out;
}

/** Cuts markup into lines. An element open at a line break is closed there and opened again on the next line. */
function markupLines(html: string): string[] {
  const inner = html.replace(/^\s*<pre[^>]*>(?:<code[^>]*>)?|(?:<\/code>)?<\/pre>\s*$/g, '');
  const lines = [''];
  const open: string[] = [];
  const put = (text: string) => (lines[lines.length - 1] += text);
  for (const part of inner.split(/(<!--[^]*?-->|<[^>]+>|\r?\n)/)) {
    if (part.endsWith('\n')) {
      put([...open].reverse().map((tag) => `</${/^<([\w-]+)/.exec(tag)?.[1]}>`).join(''));
      lines.push(open.join(''));
    } else {
      if (part.startsWith('</')) open.pop();
      else if (/^<\w/.test(part) && !/\/>$|^<(area|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b/i.test(part)) open.push(part);
      put(part);
    }
  }
  return lines;
}

export interface CodeView {
  readonly root: Attrs;
  /** For the `pre`. */
  readonly pre: Attrs;
  /** Whether there is a header. Without one the buttons float. */
  readonly head: boolean;
  readonly lines: readonly CodeLine[];
}

/** What each framework package draws of a code block. */
export function codeView(props: Loose<CodeBlockProps>): CodeView {
  const code = (props.code ?? '').replace(/\r?\n$/, '');
  const first = props.startLine ?? 1;
  const marked = lineSet(props.highlight);
  const added = lineSet(props.added);
  const removed = lineSet(props.removed);
  const markup = props.html === undefined ? undefined : markupLines(props.html.replace(/\r?\n$/, ''));
  const plain = !markup && !props.tokens && !props.lineNumbers && marked.size + added.size + removed.size === 0;
  // Nothing to say about a single line: one piece of text, so output that streams in stays cheap.
  const pieces: readonly (readonly CodeToken[])[] = plain ? [[{ text: code }]] : markup ? markup.map(() => []) : (props.tokens ?? code.split(/\r?\n/).map((text) => [{ text }]));
  const last = pieces.length - 1;
  return {
    root: { 'data-size': props.size === 'sm' ? 'sm' : undefined, 'data-tone': props.tone },
    pre: {
      tabindex: '0',
      dir: 'ltr',
      role: 'group',
      'aria-label': props.title ?? props.messages?.code ?? CODE_BLOCK_MESSAGES.code,
      'data-wrap': props.wrap === true || undefined,
      'data-signs': added.size + removed.size > 0 || undefined,
      'data-digits': props.lineNumbers ? String(String(first + last).length) : undefined,
      'data-rows': props.maxRows === undefined ? undefined : String(props.maxRows),
    },
    head: props.title !== undefined || props.language !== undefined,
    lines: pieces.map((tokens, index) => {
      const number = first + index;
      const cls = ['fs-line', marked.has(number) && 'is-marked', added.has(number) && 'is-added', removed.has(number) && 'is-removed'].filter(Boolean).join(' ');
      const end = index < last ? '\n' : '';
      return {
        attrs: { class: cls, 'data-line': props.lineNumbers ? String(number) : undefined },
        tokens: markup || end === '' ? tokens : [...tokens, { text: end }],
        html: markup && (markup[index] as string) + end,
      };
    }),
  };
}

/** The rows a block shows before it scrolls, through CSSOM, which a strict CSP allows. */
export function fitCode(el: HTMLElement | null | undefined, rows: number | undefined): void {
  if (rows === undefined) el?.style.removeProperty('--_rows');
  else el?.style.setProperty('--_rows', String(rows));
}
