import type { ButtonSize, PaginationMessages, PaginationProps } from '@flowact/ui';
import { adoptWith, goPage, mountNext, mountPrevious, PAGE_CLASS, pageCountOf, pageLook, PAGINATION_CSS, PAGINATION_MESSAGES, pressPages } from '@flowact/ui/internal';
import { useMessages } from '@flowact/vue/language';
import { Pagination as Root, PaginationEllipsis, PaginationFirst, PaginationItem, PaginationLast, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from '@ui-sdk/vue/pagination';
import { defineComponent, h, type Component, type PropType, type VNodeChild } from 'vue';
import { drawLink } from './menu.ts';

const adopt = adoptWith(PAGINATION_CSS);
const icon = (mount: (el: Element | null) => void) => h('span', { ref: (el: unknown) => mount(el as Element | null) });
const end = (mount: (el: Element | null) => void) => h('span', { class: 'fs-page-end' }, [icon(mount), icon(mount)]);
interface State {
  state: { page: number; items: readonly (number | string)[] };
}

export const Pagination = /* @__PURE__ */ defineComponent({
  name: 'FsPagination',
  props: {
    /** With `v-model:page`. Left out, the component keeps the page, from `defaultPage`. */
    page: { type: Number, default: undefined },
    defaultPage: Number,
    total: Number,
    pageSize: Number,
    pageCount: Number,
    siblings: { type: Number, default: 1 },
    boundaries: { type: Number, default: 1 },
    showEnds: Boolean,
    iconOnly: Boolean,
    getHref: Function as PropType<(page: number) => string>,
    /** A router's link, for every page that has an address. */
    linkAs: [Object, Function] as PropType<Component>,
    size: String as PropType<ButtonSize>,
    disabled: Boolean,
    messages: Object as PropType<Partial<PaginationMessages>>,
  },
  emits: { navigate: (_page: number, _event: Event) => true, 'update:page': (_page: number) => true },
  setup: (props, { emit }) => () => {
    const texts = { ...PAGINATION_MESSAGES, ...useMessages('pagination', props.messages) };
    const count = pageCountOf(props as PaginationProps);
    const step = (only: boolean, name: string) => ({ ...pageLook(props.size, only), class: only ? PAGE_CLASS : `${PAGE_CLASS} fs-page-step`, 'aria-label': name });
    const item = (key: string | number, child: () => unknown) => h(PaginationItem as never, { key }, child as never);
    const text = (words: string) => (props.iconOnly ? null : h('span', { class: 'fs-page-text' }, words));
    const go = (page: number, event: Event) => emit('navigate', page, event);
    // A step that leads nowhere has no address, and stays an `a`.
    const link = (part: unknown, attrs: object, inside: () => unknown): VNodeChild =>
      h(part as never, attrs, (props.getHref && props.linkAs ? { render: ({ props: given }: { props: { href?: string } }) => drawLink(given.href === undefined ? undefined : props.linkAs, given, inside) } : inside) as never);
    return h(
      Root as never,
      {
        'aria-label': texts.label,
        class: 'fs-pages',
        pageCount: count,
        siblings: props.siblings,
        boundaries: props.boundaries,
        disabled: props.disabled,
        ...(props.page !== undefined && { page: props.page }),
        ...(props.defaultPage !== undefined && { defaultPage: props.defaultPage }),
        ...(props.getHref && { getHref: props.getHref }),
        onPageChange: (page: number, { event }: { event?: Event | undefined }) => goPage(page, event, go),
        'onUpdate:page': (page: number) => emit('update:page', page),
      },
      {
        default: ({ state: { page } }: State) => [
          h(
            PaginationList as never,
            { class: 'fs-pages-list', onClick: (event: Event) => pressPages(event, page, go) },
            {
              default: ({ state: { items } }: State) => [
                props.showEnds ? item('first', () => link(PaginationFirst, step(true, texts.first), () => end(mountPrevious))) : null,
                item('previous', () => link(PaginationPrevious, step(props.iconOnly, texts.previous), () => [icon(mountPrevious), text(texts.previousText)])),
                ...items.map((one) =>
                  item(one, () =>
                    typeof one === 'number'
                      ? link(PaginationLink, { ...pageLook(props.size, false), class: PAGE_CLASS, page: one, 'aria-label': texts.page(one) }, () => String(one))
                      : h(PaginationEllipsis as never, { class: 'fs-page-gap' }, () => '…'),
                  ),
                ),
                item('next', () => link(PaginationNext, step(props.iconOnly, texts.next), () => [text(texts.nextText), icon(mountNext)])),
                props.showEnds ? item('last', () => link(PaginationLast, step(true, texts.last), () => end(mountNext))) : null,
              ],
            } as never,
          ),
          h('span', { class: 'fs-pages-status', role: 'status', ref: (el: unknown) => adopt(el as Element | null) }, texts.status(page, count)),
        ],
      } as never,
    );
  },
});
