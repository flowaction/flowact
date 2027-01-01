<!-- Leads through a screen, one part at a time. -->
<script lang="ts">
  import type { OpenChangeDetails, TourProps } from '@flowact/ui';
  import { mountTour, TOUR_CLASS as CLASS, tourStays, tourView } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { untrack } from 'svelte';
  import Button from './Button.svelte';
  import Popover from './Popover.svelte';

  let { steps, step = $bindable(), defaultStep = 0, onStepChange, onFinish, messages: said, open = $bindable(), defaultOpen = false, onOpenChange, class: extra, ...rest }: TourProps & { class?: string } = $props();
  const messages = $derived.by(useMessages('tour', () => said));

  let ownOpen = $state(untrack(() => defaultOpen));
  let ownStep = $state(untrack(() => defaultStep));
  const view = $derived(tourView(steps, step ?? ownStep, messages));
  const look = $derived({ description: view.step?.description, side: view.step?.side, align: view.step?.align, anchor: view.anchor } as object);

  const go = (next: number) => {
    ownStep = next;
    if (step !== undefined) step = next;
    onStepChange?.(next);
  };
  const change = (next: boolean) => {
    ownOpen = next;
    if (open !== undefined) open = next;
    onOpenChange?.(next);
  };
  const forward = () => {
    if (!view.last) return go(view.at + 1);
    onFinish?.();
    change(false);
  };
  const lit = (el: HTMLElement) => {
    const handle = untrack(() => mountTour(el));
    $effect(() => handle.update(view.step));
    return () => {
      handle.stop();
      // Opened again, it starts over.
      ownStep = defaultStep;
    };
  };
</script>

<Popover {...rest} {...look} modal closeButton title={view.step?.title ?? ''} sideOffset={12} messages={view.words} class={[CLASS.root, extra].filter(Boolean).join(' ')} bind:open={() => (open ?? ownOpen) && steps.length > 0, () => {}} onOpenChange={(next: boolean, details: OpenChangeDetails) => void (tourStays(next, details) || change(next))}>
  <div class={CLASS.foot}>
    <span {@attach lit}></span>
    <span class={CLASS.progress}>{view.progress}</span>
    {#if !view.first}<Button size="sm" onPress={() => go(view.at - 1)}>{view.words.previous}</Button>{/if}
    <Button size="sm" variant="primary" onPress={forward}>{view.last ? view.words.done : view.words.next}</Button>
  </div>
</Popover>
