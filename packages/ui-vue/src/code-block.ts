import type { CodeBlockMessages, CodeLines, CodeToken } from '@flowact/ui';
import { CODE_BLOCK_STYLE, codeView, fitCode } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, type PropType } from 'vue';
import { CopyButton } from './copy-button.ts';
import { ref, useStyle } from './item-icon.ts';

const lines = [Array, String] as PropType<CodeLines>;

/** The slot `actions` holds buttons of the app beside the one that copies. */
export const CodeBlock = /* @__PURE__ */ defineComponent({
  name: 'FsCodeBlock',
  props: {
    code: { type: String, required: true },
    title: String,
    language: String,
    tokens: Array as PropType<readonly (readonly CodeToken[])[]>,
    html: String,
    lineNumbers: Boolean,
    startLine: Number,
    highlight: lines,
    added: lines,
    removed: lines,
    wrap: Boolean,
    maxRows: Number,
    size: String as PropType<'sm' | 'md'>,
    tone: String as PropType<'danger'>,
    copy: { type: Boolean, default: true },
    messages: Object as PropType<Partial<CodeBlockMessages>>,
  },
  setup(asked, { slots }) {
    const props = useInLanguage('codeBlock', asked);
    useStyle(CODE_BLOCK_STYLE);
    return () => {
      const view = codeView(props);
      const extra = slots['actions']?.();
      const end = props.copy || extra ? h('span', { class: ['fs-codeblock-end', !view.head && 'is-floating'] }, [extra, props.copy ? h(CopyButton, { value: props.code, size: 'xs', ...(props.messages && { messages: props.messages }) }) : null]) : null;
      return h('div', { class: 'fs-codeblock', ...view.root }, [
        view.head
          ? h('div', { class: 'fs-codeblock-head', key: 'head' }, [props.title === undefined ? null : h('span', { class: 'fs-codeblock-title' }, props.title), props.language === undefined ? null : h('span', { class: 'fs-codeblock-language' }, props.language), end])
          : null,
        h(
          'pre',
          { class: 'fs-codeblock-code', key: 'code', ...view.pre, ref: ref((el) => fitCode(el as HTMLElement | null, props.maxRows)) },
          h(
            'code',
            view.lines.map((line) => (line.html === undefined ? h('span', line.attrs, line.tokens.map((one) => (one.class || one.color ? h('span', { class: one.class, style: one.color ? { color: one.color } : undefined }, one.text) : one.text))) : h('span', { ...line.attrs, innerHTML: line.html }))),
          ),
        ),
        view.head ? null : end,
      ]);
    };
  },
});
