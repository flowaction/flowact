'use client';

import { useMessages } from '@flowact/react/language';
import type { AttachmentProps } from '@flowact/ui';
import { ATTACHMENT_STYLE, attachmentView, INNER_BUTTON, mountClose, mountFileIcon, mountPreview, type Loose, safeHref } from '@flowact/ui/internal';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'div'>, keyof AttachmentProps> & { [data: `data-${string}`]: unknown };

/** The picture or icon and the text of an attachment, here and in a PromptInput. */
export function AttachmentBody({ preview, onOpen, ...props }: Loose<AttachmentProps> & { preview?: File | undefined; onOpen?: (() => void) | undefined }) {
  const view = attachmentView(props);
  const { class: bar, ...track } = view.bar ?? {};
  return (
    <>
      <span className="fs-attach-media">{props.src ? <img src={props.src} alt="" /> : preview ? <img alt="" ref={mountPreview(preview)} /> : <span key={view.icon} className="fs-select-chev" ref={mountFileIcon(view.icon)} />}</span>
      <span className="fs-attach-text">
        {props.href !== undefined ? (
          <a className={view.name} href={safeHref(props.href)} title={props.name}>
            {props.name}
          </a>
        ) : onOpen ? (
          <button type="button" className={view.name} title={props.name} onClick={onOpen}>
            {props.name}
          </button>
        ) : (
          <span className={view.name} title={props.name}>
            {props.name}
          </span>
        )}
        {view.detail && <span className="fs-attach-detail">{view.detail}</span>}
        {view.bar && <progress {...track} className={bar as string} />}
      </span>
    </>
  );
}

/** Children are buttons of the app, before the one that removes it. */
export const Attachment = /* @__PURE__ */ takesRef(function Attachment({ name, detail, src, icon, state, progress, size, orientation, href, messages: said, onOpen, onRemove, className, children, ref, ...rest }: AttachmentProps & { /** Makes the whole card a button. */ onOpen?: () => void; /** Shows the button that takes it away. */ onRemove?: () => void; children?: ReactNode } & Native) {
  const messages = useMessages('attachment', said);
  const props = { name, detail, src, icon, state, progress, size, orientation, href, messages };
  const view = attachmentView(props);
  return (
    <div {...rest} {...view.attrs} className={className ? `${view.class} ${className}` : view.class} ref={useAdopt(ATTACHMENT_STYLE, ref as never)}>
      <AttachmentBody {...props} onOpen={onOpen} />
      {(children || onRemove) && (
        <span className="fs-attach-end">
          {children}
          {onRemove && (
            <button type="button" className="fs-btn" {...INNER_BUTTON} aria-label={view.remove} onClick={onRemove}>
              <span className="fs-select-chev" ref={mountClose} />
            </button>
          )}
        </span>
      )}
    </div>
  );
});
