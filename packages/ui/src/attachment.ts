import { SHIMMER_CSS } from './chat.ts';
import { ICON_PATHS } from './glyph.ts';
import { icon } from './icons.ts';
import { PROGRESS_CSS } from './progress.ts';
import { adoptWith } from './style.ts';
import type { Attrs, Loose } from './types.ts';

/** `idle` waits to be sent, `processing` has arrived and is being read. */
export type AttachmentState = 'idle' | 'uploading' | 'processing' | 'done' | 'error';
export type AttachmentSize = 'xs' | 'sm' | 'md';

/** What the app knows of a file it is sending. */
export interface FileStatus {
  /** `uploading` unless said, once there is a `progress`. */
  readonly state?: AttachmentState;
  /** 0 to 100, or null while the end is unknown. */
  readonly progress?: number | null;
  /** What stands beside or under the name, such as why it failed. */
  readonly detail?: string;
}
export function fileStateOf(status: FileStatus | undefined): AttachmentState | undefined {
  // Types let a union with a `progress` through, and a failed upload would look like a waiting one.
  if (status && ('error' in status || 'done' in status)) throw new RangeError("fileStatus: use { state: 'error', detail } for error and { state: 'done' } for done.");
  return status?.state ?? (status?.progress === undefined ? undefined : 'uploading');
}

/** Why a file was left out. Any other text is what the app's own check said. */
export type FileRejectionReason = 'file-type' | 'file-too-large' | 'file-too-small' | 'too-many-files' | 'duplicate-file' | (string & {});
export interface RejectedFile {
  readonly file: File;
  readonly reasons: readonly FileRejectionReason[];
}

/** Every word an attachment puts on screen or into the accessibility tree by itself. */
export interface AttachmentMessages {
  /** `percent` is there once `progress` is. */
  uploading: (percent: number | undefined) => string;
  processing: string;
  /** Without a `detail` that says why. */
  error: string;
  remove: (name: string) => string;
}
export const ATTACHMENT_MESSAGES: AttachmentMessages = {
  uploading: (percent) => (percent === undefined ? 'Uploading' : `Uploading, ${percent}%`),
  processing: 'Processing',
  error: 'Failed',
  remove: (name) => `Remove ${name}`,
};

export interface AttachmentProps {
  /** The file's name. */
  name: string;
  /** What stands under the name: a type, a size, or why it failed. */
  detail?: string;
  /** A picture of it. Without one a file icon shows. */
  src?: string;
  /** Another icon: SVG path data on a 24 x 24 box, or trusted SVG markup. */
  icon?: string;
  /** `done` unless said. */
  state?: AttachmentState;
  /** How far the upload is, 0 to 100. */
  progress?: number;
  size?: AttachmentSize;
  /** `vertical` puts a large picture above the name. */
  orientation?: 'horizontal' | 'vertical';
  /** Makes the whole card a link. */
  href?: string;
  messages?: Partial<AttachmentMessages>;
}

export const ATTACHMENT_CSS =
  '.fs-attach{--_m:40px;position:relative;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:240px;max-width:100%;min-width:0;padding:7px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-card);background:var(--fs-card-bg,var(--fs-bg));color:var(--fs-fg);font-size:13px;line-height:1.35;text-align:start}' +
  '.fs-attach[data-size="sm"]{--_m:32px;gap:8px;width:200px;padding:5px;font-size:12px}.fs-attach[data-size="xs"]{--_m:22px;gap:6px;width:auto;max-width:200px;padding:3px;border-radius:var(--fs-radius-control);font-size:12px}' +
  '.fs-attach-media{display:flex;flex:none;align-items:center;justify-content:center;width:var(--_m);height:var(--_m);border-radius:calc(var(--fs-radius-card) - 5px);background:var(--fs-muted);color:var(--fs-muted-fg);overflow:hidden}.fs-attach[data-size="xs"] .fs-attach-media{border-radius:var(--fs-radius-item)}.fs-attach-media > img{width:100%;height:100%;object-fit:cover}' +
  '.fs-attach-text{display:grid;flex:1;min-width:0}.fs-attach-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fs-attach-detail{overflow-wrap:anywhere}.fs-attach-name{padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:500;text-align:start;text-decoration:none}.fs-attach-detail{color:var(--fs-muted-fg);font-size:12px;font-variant-numeric:tabular-nums}.fs-attach[data-size="xs"] .fs-attach-detail{position:absolute;width:1px;height:1px;clip-path:inset(50%)}' +
  // The name is the link or the button, and its press area is the card.
  '.fs-attach-name:is(a,button){cursor:pointer;outline:none}.fs-attach-name:is(a,button)::after{content:"";position:absolute;inset:0;border-radius:var(--fs-radius-card)}.fs-attach-name:is(a,button):hover{text-decoration:underline}.fs-attach-name:focus-visible::after{box-shadow:var(--fs-focus-ring)}' +
  '.fs-attach-end{position:relative;z-index:1;display:inline-flex;flex:none;align-items:center}.fs-attach-end:empty{display:none}.fs-attach progress{margin-block-start:4px}' +
  '.fs-attach.is-error{border-color:var(--fs-danger)}.fs-attach.is-error :is(.fs-attach-detail,.fs-attach-media){color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}.fs-attach.is-waiting{border-style:dashed}' +
  '.fs-attach[data-orientation="vertical"]{flex-direction:column;align-items:stretch;width:160px}.fs-attach[data-orientation="vertical"][data-size="sm"]{width:120px}.fs-attach[data-orientation="vertical"][data-size="xs"]{width:88px}.fs-attach[data-orientation="vertical"] .fs-attach-media{width:auto;height:auto;aspect-ratio:4/3}.fs-attach[data-orientation="vertical"] .fs-attach-text{flex:none}' +
  '.fs-attach[data-orientation="vertical"] .fs-attach-end{position:absolute;inset-block-start:8px;inset-inline-end:8px;border-radius:var(--fs-radius-control);background:var(--fs-card-bg,var(--fs-bg))}' +
  '.fs-attachments{display:flex;gap:8px;min-width:0;max-width:100%;padding:3px;margin:-3px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:thin}.fs-attachments > *{flex:none;scroll-snap-align:start;scroll-margin-inline:3px}.fs-attachments[data-wrap]{flex-wrap:wrap;overflow:visible}';

export const ATTACHMENT_STYLE: readonly string[] = [PROGRESS_CSS, SHIMMER_CSS, ATTACHMENT_CSS];

export interface AttachmentView {
  readonly class: string;
  readonly attrs: Attrs;
  readonly name: string;
  readonly detail: string;
  /** For the native `progress` element, while a file goes up. */
  readonly bar: Attrs | undefined;
  readonly icon: string;
  readonly remove: string;
}

/** What each framework package draws of an attachment. */
export function attachmentView(props: Loose<AttachmentProps>): AttachmentView {
  const words = { ...ATTACHMENT_MESSAGES, ...props.messages };
  const state = props.state ?? 'done';
  const busy = state === 'uploading' || state === 'processing';
  const percent = props.progress === undefined ? undefined : Math.round(Math.min(Math.max(props.progress, 0), 100));
  const name = props.name ?? '';
  return {
    class: ['fs-attach', state === 'error' && 'is-error', state === 'idle' && 'is-waiting'].filter(Boolean).join(' '),
    attrs: { 'data-size': props.size === 'md' ? undefined : props.size, 'data-orientation': props.orientation === 'vertical' ? 'vertical' : undefined },
    name: busy ? 'fs-attach-name fs-shimmer' : 'fs-attach-name',
    detail: state === 'uploading' ? words.uploading(percent) : state === 'processing' ? words.processing : (props.detail ?? (state === 'error' ? words.error : '')),
    // The line under the name says the same, so the bar is not read a second time.
    bar: state === 'uploading' ? { max: '100', value: percent === undefined ? undefined : String(percent), class: 'fs-progress-bar', 'data-size': 'sm', 'aria-hidden': 'true' } : undefined,
    icon: props.icon ?? (state === 'error' ? 'alert' : ICON_PATHS.file),
    remove: words.remove(name),
  };
}

const drawn = new Map<string, (el: Element | null | undefined) => void>();
/** The icon where a picture would be. */
export function mountFileIcon(source: string): (el: Element | null | undefined) => void {
  let mount = drawn.get(source);
  if (!mount)
    drawn.set(
      source,
      (mount = (el) => {
        if (el) el.replaceChildren(source === 'alert' ? icon(el, 'alert') : icon(el, 'check', { check: source }));
      }),
    );
  return mount;
}

export const adoptAttachment: (el: Element | null | undefined) => void = adoptWith(...ATTACHMENT_STYLE);

/** "PDF, 1.2 MB". */
export function fileDetail(file: { readonly name: string; readonly size: number }): string {
  const dot = file.name.lastIndexOf('.');
  // 999,999 bytes round to 1 MB, not to 1000 KB.
  const step = file.size < 1000 ? 0 : file.size < 999_500 ? 1 : file.size < 999_950_000 ? 2 : 3;
  const size = `${Number((file.size / 1000 ** step).toFixed(step > 1 ? 1 : 0))} ${['B', 'KB', 'MB', 'GB'][step]}`;
  return dot > 0 ? `${file.name.slice(dot + 1).toUpperCase()}, ${size}` : size;
}

const previews = new WeakMap<File, (el: Element | null | undefined) => void>();
/** Shows a picked picture in an `img`. The address is given back once the picture is drawn, so nothing has to be cleaned up. */
export function mountPreview(file: File): (el: Element | null | undefined) => void {
  let mount = previews.get(file);
  if (!mount)
    previews.set(
      file,
      (mount = (el) => {
        const img = el as HTMLImageElement | null | undefined;
        if (!img || img.src) return;
        const url = URL.createObjectURL(file);
        img.onload = img.onerror = () => URL.revokeObjectURL(url);
        img.src = url;
      }),
    );
  return mount;
}
