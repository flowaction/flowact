import { BUTTON_CSS } from './button.ts';
import { mountSvg } from './glyph.ts';
import { PROGRESS_CSS } from './progress.ts';
import { STORE_CSS } from './submit.ts';
import type { Attrs } from './types.ts';

/** Why a file was left out. Any other text is what `validate` said. */
export type FileRefusal = 'file-type' | 'file-too-large' | 'file-too-small' | 'too-many-files' | 'duplicate-file' | (string & {});
export interface RefusedFile {
  readonly file: File;
  readonly reasons: readonly FileRefusal[];
}

/** What the app knows of a file it is sending. */
export interface FileStatus {
  /** 0 to 100, or null while the end is unknown. Leave it out once the file is sent. */
  readonly progress?: number | null;
  readonly error?: string;
  readonly done?: boolean;
}

export interface FileUploadMessages {
  /** In the drop zone, above the button. */
  drop: string;
  browse: string;
  /** The name of the list. */
  files: string;
  remove: (name: string) => string;
  progress: (name: string) => string;
  done: string;
  size: (bytes: number) => string;
  /** The texts beside a file that was left out. */
  wrongType: (accept: string) => string;
  tooLarge: (max: string) => string;
  tooSmall: (min: string) => string;
  tooMany: (max: number) => string;
  duplicate: string;
  /** Read out after files were added. */
  added: (count: number) => string;
  removed: (name: string) => string;
}

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;
function fileSize(bytes: number): string {
  const at = Math.min(Math.floor(Math.log10(Math.max(bytes, 1)) / 3), UNITS.length - 1);
  return new Intl.NumberFormat('en', { style: 'unit', unit: UNITS[at] as string, unitDisplay: at ? 'short' : 'long', maximumFractionDigits: at ? 1 : 0 }).format(bytes / 1000 ** at);
}

export const FILE_UPLOAD_MESSAGES: FileUploadMessages = {
  drop: 'Drop files here or',
  browse: 'Choose files',
  files: 'Files',
  remove: (name) => `Remove ${name}`,
  progress: (name) => `Uploading ${name}`,
  done: 'Uploaded',
  size: fileSize,
  wrongType: (accept) => `This type is not accepted. Use ${accept}.`,
  tooLarge: (max) => `Larger than ${max}.`,
  tooSmall: (min) => `Smaller than ${min}.`,
  tooMany: (max) => `No more than ${max} ${max === 1 ? 'file' : 'files'}.`,
  duplicate: 'This file is already there.',
  added: (count) => `${count} ${count === 1 ? 'file' : 'files'} added.`,
  removed: (name) => `${name} removed.`,
};

export interface FileUploadProps {
  value?: readonly File[];
  /** A form reset comes back to these. */
  defaultValue?: readonly File[];
  /** Types and endings, `image/*` or `.pdf`, as a list or with commas between. */
  accept?: string | readonly string[];
  /** Without it a new file takes the place of the last one. */
  multiple?: boolean;
  /** The most files in all. */
  maxFiles?: number;
  /** Bytes for each file. */
  maxSize?: number;
  minSize?: number;
  /** A text says why the file is left out. */
  validate?: (file: File) => string | undefined;
  /** Takes a whole folder. */
  directory?: boolean;
  /** Opens the camera of a phone. */
  capture?: 'user' | 'environment';
  /** `button` leaves the drop zone out. */
  variant?: 'dropzone' | 'button';
  /** The files and their state below. True unless said. */
  list?: boolean;
  /** Small pictures of image files. True unless said. */
  preview?: boolean;
  /** How far the app is with sending each file. Sending is the app's. */
  statusOf?: (file: File) => FileStatus | undefined;
  /** A line under the button, such as the limits. */
  hint?: string;
  name?: string;
  form?: string;
  required?: boolean;
  disabled?: boolean;
  messages?: Partial<FileUploadMessages>;
}

const words = (messages: FileUploadProps['messages']): FileUploadMessages => ({ ...FILE_UPLOAD_MESSAGES, ...messages });
type Limits = Pick<FileUploadProps, 'accept' | 'maxFiles' | 'maxSize' | 'minSize' | 'messages'>;

/**
 * The app's own check, and then whether the file is there already, as far as a page can tell. `current` gives the files
 * there are, and `pathOf` where in a folder a file came from.
 */
export const checkFile =
  (props: Pick<FileUploadProps, 'validate' | 'multiple' | 'directory'>, current: () => readonly File[], pathOf: (file: File) => string) =>
  (file: File, { accepted }: { accepted: readonly File[] }): string | undefined => {
    const said = props.validate?.(file);
    // Alone, a new file takes the place of the last one.
    if (said || !(props.multiple || props.directory)) return said;
    return [...current(), ...accepted].some((one) => one.name === file.name && one.size === file.size && one.lastModified === file.lastModified && pathOf(one) === pathOf(file)) ? 'duplicate-file' : undefined;
  };

/** Why a file was left out, in the kit's words. */
export function refusalText(refused: RefusedFile, props: Limits): string {
  const say = words(props.messages);
  const text = (reason: string): string => {
    if (reason === 'file-type') return say.wrongType(typeof props.accept === 'string' ? props.accept : (props.accept ?? []).join(', '));
    if (reason === 'file-too-large') return say.tooLarge(say.size(props.maxSize ?? 0));
    if (reason === 'file-too-small') return say.tooSmall(say.size(props.minSize ?? 0));
    if (reason === 'duplicate-file') return say.duplicate;
    return reason === 'too-many-files' ? say.tooMany(props.maxFiles ?? 1) : reason;
  };
  return refused.reasons.map(text).join(' ');
}

/** What a screen reader hears after a change. */
export function uploadNews(change: { added: readonly File[]; removed: readonly File[]; rejected: readonly RefusedFile[]; reason: string }, props: Limits): string | null {
  if (change.reason === 'reset') return null;
  const say = words(props.messages);
  const said = [
    ...(change.added.length ? [say.added(change.added.length)] : change.removed.map((file) => say.removed(file.name))),
    ...change.rejected.map((one) => `${one.file.name}: ${refusalText(one, props)}`),
  ];
  return said.join(' ') || null;
}

export interface FileRow {
  readonly file: File;
  readonly name: string;
  readonly size: string;
  readonly remove: string;
  /** Undefined draws no bar. */
  readonly progress: number | null | undefined;
  readonly progressName: string;
  readonly error: string | undefined;
  /** Beside the size once the app is done with it. */
  readonly note: string | undefined;
}
export function fileRow(file: File, props: Pick<FileUploadProps, 'statusOf' | 'messages'>): FileRow {
  const say = words(props.messages);
  const status = props.statusOf?.(file);
  return {
    file,
    name: file.name,
    size: say.size(file.size),
    remove: say.remove(file.name),
    progress: status?.error || status?.done ? undefined : status?.progress,
    progressName: say.progress(file.name),
    error: status?.error,
    note: status?.done ? say.done : undefined,
  };
}

let serial = 0;
const keys = new WeakMap<File, string>();
/** Two files may share a name. */
export const fileKey = (file: File): string => keys.get(file) ?? (keys.set(file, `file-${++serial}`), keys.get(file) as string);

// Source: https://github.com/lucide-icons/lucide (upload, file; ISC)
export const mountUpload = mountSvg('M12 3v12M17 8l-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4');
const mountFile = mountSvg('M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4');

const previews = new WeakMap<File, (el: Element | null | undefined) => void>();
/** Fills an element with the picture of an image file, or with the icon of any other. One function per file, so a rerender does not load it again. */
export function mountThumbnail(file: File, pictures: boolean): (el: Element | null | undefined) => void {
  if (!pictures || !file.type.startsWith('image/')) return mountFile;
  let mount = previews.get(file);
  if (!mount)
    previews.set(
      file,
      (mount = (el) => {
        if (!el || el.firstElementChild) return;
        const img = el.ownerDocument.createElement('img');
        const url = URL.createObjectURL(file);
        img.alt = '';
        // The picture stays once it is drawn. The file it came from can go.
        img.onload = () => URL.revokeObjectURL(url);
        img.onerror = () => (URL.revokeObjectURL(url), mountFile(el));
        img.src = url;
        el.append(img);
      }),
    );
  return mount;
}

/** The attributes of the button. A name of its own goes before the words on it: who says what they see must find it. */
export function uploadButton<Own extends object>(own: Own, browse: string): Own & Attrs {
  const name = (own as { 'aria-label'?: string })['aria-label'];
  return { ...own, 'data-variant': 'outline', ...(name && { 'aria-label': `${name}, ${browse}` }) };
}

export const FILE_UPLOAD_CSS =
  BUTTON_CSS +
  PROGRESS_CSS +
  STORE_CSS +
  '.fs-upload{position:relative;display:grid;gap:8px;justify-items:start;min-width:0;width:100%;color:var(--fs-fg);font-size:var(--fs-control-font-size)}.fs-upload-hint{color:var(--fs-muted-fg);font-size:12px;line-height:1.35}' +
  '.fs-upload-zone{box-sizing:border-box;display:grid;justify-items:center;gap:8px;width:100%;padding:20px 16px;border:1px dashed var(--fs-border-strong);border-radius:var(--fs-radius-card);background:var(--fs-input);line-height:1.3;text-align:center;transition:border-color var(--fs-duration) var(--fs-ease),background-color var(--fs-duration) var(--fs-ease)}.fs-upload-mark{--fs-icon-size:20px;display:flex;color:var(--fs-muted-fg)}' +
  // `data-` attributes of the library: files over the zone, and whether they would be taken. ARIA has no word for either.
  '.fs-upload-zone[data-dragging]{border-style:solid;border-color:var(--fs-primary);background:var(--fs-selected-bg)}.fs-upload-zone[data-drag-reject]{border-color:var(--fs-danger);background:var(--fs-danger-subtle)}.fs-upload-zone[data-disabled]{opacity:.5}.fs-upload:has(.fs-btn[aria-invalid="true"]) > .fs-upload-zone{border-color:var(--fs-danger)}' +
  '.fs-upload-list{display:grid;gap:6px;width:100%;min-width:0;margin:0;padding:0;list-style:none}.fs-upload-list:empty{display:none}' +
  '.fs-upload-file{box-sizing:border-box;display:flex;align-items:center;gap:10px;min-width:0;padding:6px 8px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-field);background:var(--fs-card-bg);outline:none}.fs-upload-file:focus-visible{box-shadow:var(--fs-focus-ring)}.fs-upload-file.is-error{border-color:var(--fs-danger)}' +
  '.fs-upload-pic{display:flex;flex:none;align-items:center;justify-content:center;width:36px;height:36px;border-radius:var(--fs-radius-item);background:var(--fs-muted);color:var(--fs-muted-fg);overflow:hidden}.fs-upload-pic > img{width:100%;height:100%;object-fit:cover}' +
  '.fs-upload-text{flex:1;display:grid;gap:3px;min-width:0;line-height:1.3}.fs-upload-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fs-upload-size{color:var(--fs-muted-fg);font-size:12px;font-variant-numeric:tabular-nums}.fs-upload-error{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg));font-size:12px;overflow-wrap:anywhere}';
