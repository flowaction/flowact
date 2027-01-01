import type { OpenChangeDetails, TourMessages, TourStep } from '@flowact/ui';
import { mountTour, TOUR_CLASS as CLASS, tourStays, tourView } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, onUpdated, type PropType, ref as box } from 'vue';
import { Button } from './button.ts';
import { openProps } from './dialog.ts';
import { Held } from './held.ts';
import { Popover } from './popover.ts';

/** Leads through a screen, one part at a time. */
export const Tour = defineComponent({
  name: 'FsTour',
  inheritAttrs: false,
  props: { ...openProps, steps: { type: Array as PropType<readonly TourStep[]>, required: true }, step: Number, defaultStep: { type: Number, default: 0 }, messages: Object as PropType<Partial<TourMessages>> },
  emits: { 'update:open': (_open: boolean) => true, 'update:step': (_step: number) => true, finish: () => true },
  setup(asked, { emit, attrs }) {
    const props = useInLanguage('tour', asked);
    const ownOpen = box(props.defaultOpen ?? false);
    const ownStep = box(props.defaultStep);
    const view = () => tourView(props.steps, props.step ?? ownStep.value, props.messages);
    let handle: ReturnType<typeof mountTour> | undefined;
    const mount = (el: HTMLElement) => {
      handle = mountTour(el);
      handle.update(view().step);
      return () => {
        handle?.stop();
        handle = undefined;
        // Opened again, it starts over.
        ownStep.value = props.defaultStep;
      };
    };
    onUpdated(() => handle?.update(view().step));
    const go = (next: number) => {
      ownStep.value = next;
      emit('update:step', next);
    };
    const change = (next: boolean) => {
      ownOpen.value = next;
      emit('update:open', next);
    };
    return () => {
      const { at, step, words, first, last, progress, anchor } = view();
      const next = () => {
        if (!last) return go(at + 1);
        emit('finish');
        change(false);
      };
      return h(
        Popover,
        {
          ...attrs,
          class: [CLASS.root, attrs['class']],
          modal: true,
          closeButton: true,
          title: step?.title ?? '',
          description: step?.description,
          side: step?.side,
          align: step?.align,
          anchor,
          sideOffset: 12,
          messages: words,
          open: (props.open ?? ownOpen.value) && props.steps.length > 0,
          'onUpdate:open': (open: boolean, details: OpenChangeDetails) => void (tourStays(open, details) || change(open)),
        } as never,
        () =>
          h('div', { class: CLASS.foot }, [
            h(Held, { key: 'said', tag: 'span', mount }),
            h('span', { key: 'progress', class: CLASS.progress }, progress),
            first ? null : h(Button, { key: 'back', size: 'sm', onPress: () => go(at - 1) }, () => words.previous),
            h(Button, { key: 'next', size: 'sm', variant: 'primary', onPress: next }, () => (last ? words.done : words.next)),
          ]),
      );
    };
  },
});
