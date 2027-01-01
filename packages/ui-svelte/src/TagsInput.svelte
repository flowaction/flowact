<script lang="ts">
  import type { TagsInputProps } from '@flowact/ui';
  import { inputAttrs, mountTagsInput, TAGS_INPUT_CLASS, TAGS_INPUT_PROPS, type TagsHandle, type TagsInputState } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Input } from '@ui-sdk/svelte/input';
  import { onMount, tick } from 'svelte';
  import { given, ownValue } from './given.ts';

  // The class goes to the box, every other native attribute to the text input.
  let { value = $bindable(), class: extra, messages: said, ...props }: TagsInputProps & { onChange?: (value: string[]) => void; class?: string } & Record<string, unknown> = $props();
  const messages = $derived.by(useMessages('tagsInput', () => said));
  const mine = (name: string) => (TAGS_INPUT_PROPS as readonly string[]).includes(name);
  const native = $derived(Object.fromEntries(Object.entries(props).filter(([name]) => !mine(name))));
  let root: HTMLDivElement;
  let handle: TagsHandle | undefined;

  const own = ownValue(() => value);
  const state = (): TagsInputState => ({
    ...given({ ...Object.fromEntries(TAGS_INPUT_PROPS.map((name) => [name, props[name]])), messages, value: own.now() }),
    onChange: (next) => {
      own.wrote(next);
      value = next;
      props.onChange?.(next);
      // Also when the app keeps the old tags, so the field goes back to them.
      void tick().then(() => handle?.update(state()));
    },
  });
  onMount(() => {
    handle = mountTagsInput(root, state());
    return () => {
      handle?.destroy();
      handle = undefined;
    };
  });
  $effect(() => {
    const next = state();
    handle?.update(next);
  });
</script>

<div {...inputAttrs({ size: props.size })} class={[TAGS_INPUT_CLASS, extra]} bind:this={root}>
  <Input autocomplete="off" {...native} {...inputAttrs({ invalid: props.invalid })} {...given({ disabled: props.disabled, readOnly: props.readOnly })} placeholder={props.placeholder} data-draft="" class="fs-input" />
</div>
