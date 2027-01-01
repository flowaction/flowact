<script lang="ts">
  import type { PromptInputProps } from '@flowact/ui';
  import { adoptPrompt, attachmentView, fitRows, INNER_BUTTON, INPUT_CLASS, keepFocus, mountClip, mountClose, mountSend, pressBox, pressSend, promptBlocked, promptChanged, promptFile, promptSend, promptWords, sendPrompt } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { createFileInputController, FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger } from '@ui-sdk/svelte/file-input';
  import { createInputController, Textarea } from '@ui-sdk/svelte/textarea';
  import { untrack, type Snippet } from 'svelte';
  import type { HTMLTextareaAttributes } from 'svelte/elements';
  import AttachmentBody from './AttachmentBody.svelte';
  import { given } from './given.ts';

  // Children are controls of the app, in the row of the send button. The class goes to the box, the rest to the text field.
  let { label, value = $bindable(), defaultValue, onChange, onSubmit, busy, onStop, submitOn, placeholder, name, disabled, minRows, maxRows, attach, files = $bindable(), defaultFiles, onFilesChange, accept, maxFiles, maxSize, onReject, fileStatus, messages: said, class: extra, children, ...rest }: PromptInputProps & { children?: Snippet; class?: string } & Omit<HTMLTextareaAttributes, 'value' | 'class' | 'children' | 'rows'> = $props();
  const messages = $derived.by(useMessages('promptInput', () => said));
  const text = createInputController();
  const picked = createFileInputController();
  let typed = $state.raw(untrack(() => defaultValue ?? ''));
  let held = $state.raw<readonly File[]>(untrack(() => defaultFiles ?? []));
  let sending = $state(false);
  const wait = (on: boolean) => void (sending = on);
  const words = $derived(promptWords(messages));
  const own = $derived({ busy, disabled, onSubmit, onStop, messages, fileStatus });
  const send = $derived(promptSend(own, promptBlocked(own, value ?? typed, files ?? held, sending)));
</script>

<FileInput
  class="fs-prompt-root"
  controller={picked}
  multiple
  disabled={disabled === true || attach !== true}
  {...given({ defaultValue: defaultFiles, accept, maxFiles, maxSize })}
  bind:value={() => files as File[], () => {}}
  onValueChange={(next: File[]) => {
    held = next;
    files = next;
    onFilesChange?.(next);
  }}
  onReject={(rejected) => onReject?.(rejected)}
  announcement={(change) => promptChanged(change, messages)}
>
  <FileInputDropzone class={['fs-field fs-prompt', extra].filter(Boolean).join(' ')} onclick={(event: MouseEvent) => pressBox(event, text)} {@attach adoptPrompt}>
    <FileInputList class="fs-prompt-files" aria-label={words.files}>
      <FileInputItem>
        {#snippet render({ props, state })}
          {@const { preview, ...file } = promptFile(state.file, own)}
          {@const view = attachmentView(file)}
          <div {...props} {...view.attrs} class={view.class}>
            <AttachmentBody {...file} {preview} />
            <span class="fs-attach-end">
              <FileInputItemRemove class="fs-btn" {...INNER_BUTTON} aria-label={view.remove}><span class="fs-select-chev" {@attach mountClose}></span></FileInputItemRemove>
            </span>
          </div>
        {/snippet}
      </FileInputItem>
    </FileInputList>
    <Textarea
      {...rest as object}
      aria-label={label}
      bind:value={() => value as string, () => {}}
      {...given({ defaultValue, placeholder, name, enterkeyhint: submitOn === 'mod+enter' ? undefined : 'send' })}
      disabled={disabled === true}
      autoResize
      controller={text}
      onValueChange={(next: string) => {
        typed = next;
        value = next;
        onChange?.(next);
      }}
      submitShortcut={submitOn ?? 'enter'}
      onSubmit={() => sendPrompt(text, picked, own, wait)}
      rows={1}
      class={`${INPUT_CLASS.bare} fs-prompt-text`}
      {@attach (el: HTMLElement) => fitRows(el, given({ minRows, maxRows }))}
    />
    <div class="fs-prompt-bar">
      {#if attach}
        <FileInputTrigger class="fs-btn" data-variant="ghost" data-size="sm" data-icon="" aria-label={words.attach}><span class="fs-select-chev" {@attach mountClip}></span></FileInputTrigger>
      {/if}
      {@render children?.()}
      <button {...send.attrs} class="fs-btn fs-prompt-send" onmousedown={keepFocus} onclick={(event) => pressSend(event, text, picked, own, wait)}><span class={send.mark} {@attach mountSend}></span></button>
    </div>
  </FileInputDropzone>
</FileInput>
