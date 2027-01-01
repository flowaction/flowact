'use client';

import { useMessages } from '@flowact/react/language';
import type { CodeBlockProps } from '@flowact/ui';
import { CODE_BLOCK_STYLE, codeView, fitCode } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, type ReactNode, useRef } from 'react';
import { takesRef, useLayoutEffect } from './compat.ts';
import { CopyButton } from './copy-button.tsx';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'div'>, keyof CodeBlockProps | 'children'> & { [data: `data-${string}`]: unknown };

/** `actions` are buttons of the app beside the one that copies. */
export const CodeBlock = /* @__PURE__ */ takesRef(function CodeBlock({ code, title, language, tokens, html, lineNumbers, startLine, highlight, added, removed, wrap, maxRows, size, tone, copy, messages: said, actions, className, ref, ...rest }: CodeBlockProps & { actions?: ReactNode } & Native) {
  const messages = useMessages('codeBlock', said);
  const view = codeView({ code, title, language, tokens, html, lineNumbers, startLine, highlight, added, removed, wrap, maxRows, size, tone, messages });
  const { tabindex: _, ...pre } = view.pre;
  const box = useRef<HTMLPreElement>(null);
  useLayoutEffect(() => fitCode(box.current, maxRows), [maxRows]);
  const end = (copy !== false || actions) && (
    <span className={view.head ? 'fs-codeblock-end' : 'fs-codeblock-end is-floating'}>
      {actions}
      {copy !== false && <CopyButton value={code} size="xs" {...(messages && { messages })} />}
    </span>
  );
  return (
    <div {...rest} {...view.root} className={className ? `fs-codeblock ${className}` : 'fs-codeblock'} ref={useAdopt(CODE_BLOCK_STYLE, ref as never)}>
      {view.head && (
        <div className="fs-codeblock-head">
          {title !== undefined && <span className="fs-codeblock-title">{title}</span>}
          {language !== undefined && <span className="fs-codeblock-language">{language}</span>}
          {end}
        </div>
      )}
      <pre {...pre} className="fs-codeblock-code" tabIndex={0} ref={box}>
        <code>
          {view.lines.map(({ attrs, tokens: pieces, html: markup }, index) => {
            const { class: cls, ...line } = attrs;
            return markup === undefined ? (
              <span key={index} {...line} className={cls as string}>
                {pieces.map((one, n) =>
                  one.class || one.color ? (
                    <span key={n} className={one.class} style={one.color ? { color: one.color } : undefined}>
                      {one.text}
                    </span>
                  ) : (
                    one.text
                  ),
                )}
              </span>
            ) : (
              <span key={index} {...line} className={cls as string} dangerouslySetInnerHTML={{ __html: markup }} />
            );
          })}
        </code>
      </pre>
      {!view.head && end}
    </div>
  );
});
