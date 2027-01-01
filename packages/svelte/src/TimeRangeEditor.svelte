<!--
  Svelte wrapper over the framework-free time range editor, with the range as one bindable `value` in place of the core
  options' `start` and `end`. Binding, `onChange`, and recreation as in `TimeEditor`.
-->
<script lang="ts">
  import { createRangeEditor, type TimeRange, type TimeRangeEditor as RangeEngine } from '@flowact/time-editor';
  import { byValue, editorHost } from './TimeEditor.svelte';
  import { useInLanguage } from './language.ts';
  import { defined } from './options.ts';
  import { CREATE, type TimeRangeEditorProps } from './time-editor.ts';

  let { value = $bindable(), ...props }: TimeRangeEditorProps = $props();
  const filled = useInLanguage('timeEditor', () => props);
  const editor = editorHost<TimeRange, RangeEngine>(
    () => value,
    (v) => {
      value = v;
      props.onChange?.(v);
    },
    () => CREATE.range.map((k) => filled[k]),
    (host, v, onChange) => createRangeEditor(host, { ...defined(filled, CREATE.range), ...v, onChange }),
    byValue,
  );

  export function engine(): RangeEngine | null {
    return editor.engine();
  }
</script>

<span {@attach editor.attach}></span>
