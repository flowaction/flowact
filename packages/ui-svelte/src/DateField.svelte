<!-- What DatePicker and Calendar share: sorts the props and keeps the editor in step with them. -->
<script lang="ts">
  import type { DateValue } from '@flowact/ui';
  import { DATE_PROPS, splitControl, type DateHandle, type DateState } from '@flowact/ui/internal';
  import { useInLanguage, type SetKey } from '@flowact/svelte/language';
  import { tick, untrack } from 'svelte';

  let { value = $bindable(), props, mount, cls, set }: { value?: DateValue | undefined; props: { class?: string } & Record<string, unknown>; mount: (root: HTMLElement, state: DateState) => DateHandle; cls: string; set: SetKey | (() => SetKey) } = $props();
  // The props object is the one rest object of the picker, which stays the same.
  const filled = untrack(() => useInLanguage(set, () => props));

  const own = new Set<string>([...DATE_PROPS, 'class']);
  const parts = $derived(splitControl(Object.fromEntries(Object.entries(props).filter(([name]) => !own.has(name)))));
  let handle: DateHandle | undefined;
  const state = (): DateState => {
    const given = Object.fromEntries(DATE_PROPS.flatMap((name) => (filled[name] === undefined ? [] : [[name, filled[name]]]))) as DateState;
    return {
      ...given,
      value,
      aria: parts.control,
      onChange: (next) => {
        value = next;
        given.onChange?.(next);
        // Also when `onChange` puts the old value back, which is no change of the prop.
        void tick().then(() => handle?.update(untrack(state)));
      },
    };
  };
  $effect(() => {
    const next = state();
    untrack(() => handle?.update(next));
  });
  const attach = (el: HTMLElement) =>
    untrack(() => {
      const made = (handle = mount(el, state()));
      return () => {
        made.destroy();
        handle = undefined;
      };
    });
</script>

<div {...parts.root} class={[cls, props.class]} {@attach attach}></div>
