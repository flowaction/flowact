<script lang="ts">
  import type { InputGroupProps } from '@flowact/ui';
  import { adoptWith, INPUT_CLASS, INPUT_GROUP_CSS, inputAttrs } from '@flowact/ui/internal';
  import { InputGroup } from '@ui-sdk/svelte/input';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  const { size, children, class: extra, ...rest }: InputGroupProps & { children: Snippet } & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();
</script>

<InputGroup role="group" {...rest as object} {...inputAttrs({ size })} class={[INPUT_CLASS.group, extra]} {@attach adoptWith(INPUT_GROUP_CSS)}>{@render children()}</InputGroup>
