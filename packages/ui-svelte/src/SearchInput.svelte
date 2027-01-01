<script lang="ts">
  import type { SearchInputProps } from '@flowact/ui';
  import { mountSearch, SEARCH_MESSAGES, searcher } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { onDestroy } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Input from './Input.svelte';
  import InputClear from './InputClear.svelte';
  import InputGroup from './InputGroup.svelte';
  import { InputGroupAddon, Spinner } from './parts.ts';

  let { value = $bindable(), onSearch, delay, loading, clearable, messages: said, size, class: extra, onChange, onkeydown, ...rest }: SearchInputProps & { onChange?: (value: string) => void } & Omit<HTMLInputAttributes, keyof SearchInputProps | 'onchange'> = $props();
  const messages = $derived.by(useMessages('search', () => said));
  const search = searcher(() => ({ onSearch, delay, clearable }));
  onDestroy(search.stop);
</script>

<InputGroup {...size ? { size } : {}} class={extra}>
  <InputGroupAddon>{#if loading}<Spinner size="sm" label={messages?.loading ?? SEARCH_MESSAGES.loading} />{:else}<span class="fs-icon fs-icon-slot" {@attach mountSearch}></span>{/if}</InputGroupAddon>
  <Input
    title={messages?.search ?? SEARCH_MESSAGES.search}
    {...rest as object}
    bind:value={() => value as string, (next) => (value = next)}
    type="search"
    onChange={(next) => {
      onChange?.(next);
      search.changed(next);
    }}
    onkeydown={(event) => {
      onkeydown?.(event);
      search.key(event);
    }}
  />
  {#if clearable !== false}<InputClear messages={{ clear: messages?.clear ?? SEARCH_MESSAGES.clear }} />{/if}
</InputGroup>
