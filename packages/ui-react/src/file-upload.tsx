'use client';

import { useMessages } from '@flowact/react/language';
import type { FileUploadProps, RejectedFile } from '@flowact/ui';
import { checkFile, FILE_UPLOAD_CSS, FILE_UPLOAD_MESSAGES, fileKey, fileRow, INNER_BUTTON, mountClose, mountThumbnail, mountUpload, refusalText, submitFilled, uploadButton, uploadNews } from '@flowact/ui/internal';
import { createFileInputController, relativePath } from '@ui-sdk/core/file-input';
import { FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger } from '@ui-sdk/react/file-input';
import { type ComponentPropsWithRef, useCallback, useState } from 'react';
import { takesRef } from './compat.ts';
import { given } from './given.ts';
import { useAdopt } from './part.tsx';
import { Progress } from './progress.tsx';

interface Changes {
  onChange?: (value: File[]) => void;
  /** The files that were left out, and why. */
  onReject?: (rejected: readonly RejectedFile[]) => void;
}
type Native = Omit<ComponentPropsWithRef<'div'>, keyof FileUploadProps | keyof Changes | 'children'>;
const CSS = [FILE_UPLOAD_CSS];

/** `id` and `aria-*` go to the button, the rest to the element around it. Sending the files is the app's. */
export const FileUpload = /* @__PURE__ */ takesRef(function FileUpload({ value, defaultValue, onChange, onReject, accept, multiple, maxFiles, maxSize, minSize, validate, directory, capture, variant = 'dropzone', list = true, preview = true, fileStatus, description, name, form, required, disabled, messages: said, className, id, ref, ...rest }: FileUploadProps & Changes & Native) {
  const messages = useMessages('fileUpload', said);
  const [controller] = useState(createFileInputController);
  const [refused, setRefused] = useState<readonly RejectedFile[]>([]);
  const words = { ...FILE_UPLOAD_MESSAGES, ...messages };
  const limits = given({ accept, maxFiles: multiple || directory ? maxFiles : 1, maxSize, minSize, messages });
  const adopt = useAdopt(CSS, ref as never);
  const hold = useCallback(
    (el: HTMLDivElement | null) => {
      const drop = adopt(el);
      const stop = el ? submitFilled(el) : undefined;
      return () => {
        stop?.();
        if (typeof drop === 'function') drop();
        else adopt(null);
      };
    },
    [adopt],
  );
  const aria = Object.fromEntries(Object.entries(rest).filter(([key]) => key.startsWith('aria-')));
  const root = Object.fromEntries(Object.entries(rest).filter(([key]) => !key.startsWith('aria-')));
  const button = (
    <FileInputTrigger {...given({ id })} {...uploadButton(aria, words.browse)} className="fs-btn">
      {words.browse}
    </FileInputTrigger>
  );
  return (
    <FileInput
      {...root}
      {...given({ value, defaultValue, accept, multiple, maxFiles, maxSize, minSize, directory, capture, name, form, required, disabled })}
      controller={controller}
      validate={checkFile(given({ validate, multiple, directory }), () => controller.getValue(), relativePath)}
      announcement={(change) => uploadNews(change, limits)}
      onValueChange={(next) => (setRefused([]), onChange?.(next))}
      onReject={(next) => (setRefused(next), onReject?.(next))}
      className={className ? `fs-upload ${className}` : 'fs-upload'}
      ref={hold}
    >
      {variant === 'button' ? (
        <>
          {button}
          {description && <span className="fs-upload-hint">{description}</span>}
        </>
      ) : (
        <FileInputDropzone className="fs-upload-zone">
          <span className="fs-upload-mark" ref={mountUpload} />
          <span>{words.drop}</span>
          {button}
          {description && <span className="fs-upload-hint">{description}</span>}
        </FileInputDropzone>
      )}
      {refused.map((one) => (
        <span key={fileKey(one.file)} className="fs-upload-error">{`${one.file.name}: ${refusalText(one, limits)}`}</span>
      ))}
      {list && (
        <FileInputList className="fs-upload-list" aria-label={words.files}>
          <FileInputItem className="fs-upload-file">
            {({ file }) => {
              const row = fileRow(file, given({ fileStatus, messages }));
              return (
                <>
                  <span key={fileKey(file)} className="fs-upload-pic" ref={mountThumbnail(file, preview)} />
                  <span className="fs-upload-text">
                    <span className="fs-upload-name">{row.name}</span>
                    <span className="fs-upload-size">{row.note ? `${row.size} · ${row.note}` : row.size}</span>
                    {row.progress !== undefined && <Progress label={row.progressName} hideLabel size="sm" value={row.progress} />}
                    {row.error && <span className="fs-upload-error">{row.error}</span>}
                  </span>
                  <FileInputItemRemove {...INNER_BUTTON} className="fs-btn" aria-label={row.remove}>
                    <span className="fs-select-chev" ref={mountClose} />
                  </FileInputItemRemove>
                </>
              );
            }}
          </FileInputItem>
        </FileInputList>
      )}
    </FileInput>
  );
});
