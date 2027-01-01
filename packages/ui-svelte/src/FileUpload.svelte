<script lang="ts">
  import type { FileUploadProps, RejectedFile } from '@flowact/ui';
  import { adoptWith, checkFile, FILE_UPLOAD_CSS, FILE_UPLOAD_MESSAGES, fileKey, fileRow, INNER_BUTTON, mountClose, mountThumbnail, mountUpload, refusalText, splitControl, submitFilled, uploadButton, uploadNews } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { createFileInputController, relativePath } from '@ui-sdk/core/file-input';
  import { FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger } from '@ui-sdk/svelte/file-input';
  import type { HTMLAttributes } from 'svelte/elements';
  import { given } from './given.ts';
  import Progress from './Progress.svelte';

  // `id` and `aria-*` go to the button, the rest to the element around it. Sending the files is the app's.
  let { value = $bindable(), defaultValue, onChange, onReject, accept, multiple, maxFiles, maxSize, minSize, validate, directory, capture, variant = 'dropzone', list = true, preview = true, fileStatus, description, name, form, required, disabled, messages: said, class: extra, ...rest }: FileUploadProps & { onChange?: (value: File[]) => void; onReject?: (refused: RejectedFile[]) => void } & Omit<HTMLAttributes<HTMLDivElement>, keyof FileUploadProps | 'children'> = $props();
  const messages = $derived.by(useMessages('fileUpload', () => said));
  const controller = createFileInputController();
  let refused = $state.raw<readonly RejectedFile[]>([]);
  const words = $derived({ ...FILE_UPLOAD_MESSAGES, ...messages });
  const limits = $derived(given({ accept, maxFiles: multiple || directory ? maxFiles : 1, maxSize, minSize, messages }));
  const parts = $derived(splitControl(rest));
</script>

{#snippet button()}
  <FileInputTrigger {...uploadButton(given(parts.control), words.browse)} class="fs-btn">{words.browse}</FileInputTrigger>
  {#if description}<span class="fs-upload-hint">{description}</span>{/if}
{/snippet}

<FileInput
  {...parts.root}
  {...given({ defaultValue, accept, multiple, maxFiles, maxSize, minSize, directory, capture, name, form, required, disabled })}
  {controller}
  validate={checkFile(given({ validate, multiple, directory }), () => controller.getValue(), relativePath)}
  bind:value={() => value as File[], () => {}}
  announcement={(change: Parameters<typeof uploadNews>[0]) => uploadNews(change, limits)}
  onValueChange={(next: File[]) => ((refused = []), (value = next), onChange?.(next))}
  onReject={(next: RejectedFile[]) => ((refused = next), onReject?.(next))}
  class={['fs-upload', extra]}
  {@attach adoptWith(FILE_UPLOAD_CSS)}
  {@attach submitFilled}
>
  {#if variant === 'button'}
    {@render button()}
  {:else}
    <FileInputDropzone class="fs-upload-zone"><span class="fs-upload-mark" {@attach mountUpload}></span><span>{words.drop}</span>{@render button()}</FileInputDropzone>
  {/if}
  {#each refused as one (fileKey(one.file))}
    <span class="fs-upload-error">{one.file.name}: {refusalText(one, limits)}</span>
  {/each}
  {#if list}
    <FileInputList class="fs-upload-list" aria-label={words.files}>
      <FileInputItem class="fs-upload-file">
        {#snippet children({ file })}
          {@const row = fileRow(file, given({ fileStatus, messages }))}
          <span class="fs-upload-pic" {@attach mountThumbnail(file, preview)}></span>
          <span class="fs-upload-text">
            <span class="fs-upload-name">{row.name}</span>
            <span class="fs-upload-size">{row.note ? `${row.size} · ${row.note}` : row.size}</span>
            {#if row.progress !== undefined}<Progress label={row.progressName} hideLabel size="sm" value={row.progress} />{/if}
            {#if row.error}<span class="fs-upload-error">{row.error}</span>{/if}
          </span>
          <FileInputItemRemove {...INNER_BUTTON} class="fs-btn" aria-label={row.remove}><span class="fs-select-chev" {@attach mountClose}></span></FileInputItemRemove>
        {/snippet}
      </FileInputItem>
    </FileInputList>
  {/if}
</FileInput>
