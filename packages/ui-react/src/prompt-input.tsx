'use client';

import { useMessages } from '@flowact/react/language';
import type { PromptInputProps } from '@flowact/ui';
import { adoptPrompt, attachmentView, fitRows, INNER_BUTTON, INPUT_CLASS, keepFocus, mountClip, mountClose, mountSend, pressBox, pressSend, PROMPT_INPUT_STYLE, promptBlocked, promptChanged, promptFile, promptSend, promptWords, sendPrompt } from '@flowact/ui/internal';
import { createFileInputController, FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger } from '@ui-sdk/react/file-input';
import { createInputController, Textarea } from '@ui-sdk/react/textarea';
import { type ComponentPropsWithRef, type ReactNode, type Ref, useCallback, useRef, useState } from 'react';
import { AttachmentBody } from './attachment.tsx';
import { takesRef, useLayoutEffect } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'textarea'>, keyof PromptInputProps | 'children' | 'rows'>;
const given = (props: object): object => Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));

/** Children are controls of the app, in the row of the send button. The class goes to the box, the rest to the text field. */
export const PromptInput = /* @__PURE__ */ takesRef(function PromptInput({ label, value, defaultValue, onChange, onSubmit, busy, onStop, submitOn, placeholder, name, disabled, minRows, maxRows, attach, files, defaultFiles, onFilesChange, accept, maxFiles, maxSize, onReject, fileStatus, messages: said, className, children, ref, ...rest }: PromptInputProps & { children?: ReactNode } & Native) {
  const messages = useMessages('promptInput', said);
  const [text] = useState(createInputController);
  const [picked] = useState(createFileInputController);
  const [typed, setTyped] = useState(defaultValue ?? '');
  const [held, setHeld] = useState<readonly File[]>(defaultFiles ?? []);
  const [sending, setSending] = useState(false);
  const words = promptWords(messages);
  const props = { busy, disabled, onSubmit, onStop, messages, fileStatus };
  const send = promptSend(props, promptBlocked(props, value ?? typed, files ?? held, sending));
  const field = useRef<HTMLTextAreaElement | null>(null);
  const outer = useAdopt(PROMPT_INPUT_STYLE, ref as never);
  const hold = useCallback(
    (el: HTMLTextAreaElement | null) => {
      field.current = el;
      return outer(el);
    },
    [outer],
  );
  useLayoutEffect(() => fitRows(field.current, given({ minRows, maxRows })), [minRows, maxRows]);
  return (
    <FileInput
      className="fs-prompt-root"
      controller={picked}
      multiple
      disabled={disabled === true || attach !== true}
      {...given({ value: files, defaultValue: defaultFiles, accept, maxFiles, maxSize })}
      onValueChange={(next) => {
        setHeld(next);
        onFilesChange?.(next);
      }}
      onReject={(rejected) => onReject?.(rejected)}
      announcement={(change) => promptChanged(change, messages)}
    >
      <FileInputDropzone className={className ? `fs-field fs-prompt ${className}` : 'fs-field fs-prompt'} ref={adoptPrompt} onClick={(event) => pressBox(event as never, text)}>
        <FileInputList className="fs-prompt-files" aria-label={words.files}>
          <FileInputItem render={(item, { file }) => <PromptFile item={item} file={file} fileStatus={fileStatus} messages={messages} />} />
        </FileInputList>
        <Textarea
          {...(rest as object)}
          aria-label={label}
          {...given({ value, defaultValue, placeholder, name })}
          disabled={disabled === true}
          autoResize
          controller={text}
          onValueChange={(next) => {
            setTyped(next);
            onChange?.(next);
          }}
          submitShortcut={submitOn ?? 'enter'}
          enterKeyHint={submitOn === 'mod+enter' ? undefined : 'send'}
          onSubmit={() => sendPrompt(text, picked, props, setSending)}
          rows={1}
          className={`${INPUT_CLASS.bare} fs-prompt-text`}
          ref={hold as Ref<HTMLTextAreaElement>}
        />
        <div className="fs-prompt-bar">
          {attach && (
            <FileInputTrigger className="fs-btn" data-variant="ghost" data-size="sm" data-icon aria-label={words.attach}>
              <span className="fs-select-chev" ref={mountClip} />
            </FileInputTrigger>
          )}
          {children}
          <button {...send.attrs} type="button" className="fs-btn fs-prompt-send" onMouseDown={keepFocus} onClick={(event) => pressSend(event.nativeEvent, text, picked, props, setSending)}>
            <span className={send.mark} ref={mountSend} />
          </button>
        </div>
      </FileInputDropzone>
    </FileInput>
  );
});

function PromptFile({ item, file, fileStatus, messages }: { item: object; file: File } & Pick<{ [K in keyof PromptInputProps]: PromptInputProps[K] | undefined }, 'fileStatus' | 'messages'>) {
  const { preview, ...props } = promptFile(file, { fileStatus, messages });
  const view = attachmentView(props);
  return (
    <div {...item} {...view.attrs} className={view.class}>
      <AttachmentBody {...props} preview={preview} />
      <span className="fs-attach-end">
        <FileInputItemRemove className="fs-btn" {...INNER_BUTTON} aria-label={view.remove}>
          <span className="fs-select-chev" ref={mountClose} />
        </FileInputItemRemove>
      </span>
    </div>
  );
}
