import type { FileStatus, FileUploadMessages, RejectedFile } from '@flowact/ui';
import { checkFile, FILE_UPLOAD_CSS, FILE_UPLOAD_MESSAGES, fileKey, fileRow, INNER_BUTTON, mountClose, mountThumbnail, mountUpload, refusalText, splitControl, submitFilled, uploadButton, uploadNews } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { createFileInputController, relativePath } from '@ui-sdk/core/file-input';
import { FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger } from '@ui-sdk/vue/file-input';
import { defineComponent, h, shallowRef, type PropType } from 'vue';
import { flag, given, useMounted } from './given.ts';
import { ref, useStyle } from './item-icon.ts';
import { Progress } from './progress.ts';

const CSS = [FILE_UPLOAD_CSS];
const files = { type: Array as PropType<readonly File[]>, default: undefined };

/** `id` and `aria-*` go to the button, the rest to the element around it. Sending the files is the app's. */
export const FileUpload = /* @__PURE__ */ defineComponent({
  name: 'FsFileUpload',
  inheritAttrs: false,
  props: {
    modelValue: files,
    defaultValue: files,
    accept: [String, Array] as PropType<string | readonly string[]>,
    multiple: Boolean,
    maxFiles: Number,
    maxSize: Number,
    minSize: Number,
    validate: Function as PropType<(file: File) => string | undefined>,
    directory: Boolean,
    capture: String as PropType<'user' | 'environment'>,
    variant: { type: String as PropType<'dropzone' | 'button'>, default: 'dropzone' },
    list: { type: Boolean, default: true },
    preview: { type: Boolean, default: true },
    fileStatus: Function as PropType<(file: File) => FileStatus | undefined>,
    description: String,
    name: String,
    form: String,
    required: flag,
    disabled: flag,
    messages: Object as PropType<Partial<FileUploadMessages>>,
  },
  /** `reject` has the files that were left out, and why. */
  emits: { 'update:modelValue': (_value: File[]) => true, reject: (_rejected: readonly RejectedFile[]) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('fileUpload', asked);
    useStyle(CSS);
    useMounted(submitFilled);
    const controller = createFileInputController();
    const refused = shallowRef<readonly RejectedFile[]>([]);
    return () => {
      const { modelValue, defaultValue, accept, multiple, maxFiles, maxSize, minSize, validate, directory, capture, variant, list, preview, fileStatus, description, name, form, required, disabled, messages } = props;
      const words = { ...FILE_UPLOAD_MESSAGES, ...messages };
      const limits = given({ accept, maxFiles: multiple || directory ? maxFiles : 1, maxSize, minSize, messages });
      const { control, root } = splitControl(attrs);
      const { class: extra, ...rest } = root;
      const button = () => [h(FileInputTrigger as never, { ...uploadButton(given(control), words.browse), class: 'fs-btn' }, () => words.browse), description ? h('span', { class: 'fs-upload-hint' }, description) : null];
      const row = (file: File) => {
        const one = fileRow(file, given({ fileStatus, messages }));
        return [
          h('span', { key: fileKey(file), class: 'fs-upload-pic', ref: ref(mountThumbnail(file, preview)) }),
          h('span', { class: 'fs-upload-text' }, [
            h('span', { class: 'fs-upload-name' }, one.name),
            h('span', { class: 'fs-upload-size' }, one.note ? `${one.size} · ${one.note}` : one.size),
            one.progress !== undefined ? h(Progress, { label: one.progressName, hideLabel: true, size: 'sm', value: one.progress }) : null,
            one.error ? h('span', { class: 'fs-upload-error' }, one.error) : null,
          ]),
          h(FileInputItemRemove as never, { ...INNER_BUTTON, class: 'fs-btn', 'aria-label': one.remove }, () => h('span', { class: 'fs-select-chev', ref: ref(mountClose) })),
        ];
      };
      return h(
        FileInput as never,
        {
          ...rest,
          ...given({ modelValue, defaultValue, accept, multiple, maxFiles, maxSize, minSize, directory, capture, name, form, required, disabled }),
          controller,
          validate: checkFile(given({ validate, multiple, directory }), () => controller.getValue(), relativePath),
          announcement: (change: Parameters<typeof uploadNews>[0]) => uploadNews(change, limits),
          class: ['fs-upload', extra],
          'onUpdate:modelValue': (value: File[]) => ((refused.value = []), emit('update:modelValue', value)),
          onReject: (next: RejectedFile[]) => ((refused.value = next), emit('reject', next)),
        },
        () => [
          ...(variant === 'button' ? button() : [h(FileInputDropzone as never, { class: 'fs-upload-zone' }, () => [h('span', { class: 'fs-upload-mark', ref: ref(mountUpload) }), h('span', words.drop), ...button()])]),
          ...refused.value.map((one) => h('span', { key: fileKey(one.file), class: 'fs-upload-error' }, `${one.file.name}: ${refusalText(one, limits)}`)),
          list ? h(FileInputList as never, { class: 'fs-upload-list', 'aria-label': words.files }, () => h(FileInputItem as never, { class: 'fs-upload-file' }, { default: ({ state }: { state: { file: File } }) => row(state.file) } as never)) : null,
        ],
      );
    };
  },
});
