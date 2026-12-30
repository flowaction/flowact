<!--
  Svelte wrapper over the framework-free time range editor, with the range as one bindable `value` in place of the core
  options' `start` and `end`. Binding, `onChange`, and recreation as in `TimeEditor`.
-->
<script lang="ts">
  import { createRangeEditor, type TimeRange, type TimeRangeEditor as RangeEngine } from '@flowact/time-editor';
  import { byValue, editorHost } from './TimeEditor.svelte';
  import { defined } from './options.ts';
  import { CREATE, type TimeRangeEditorProps } from './time-editor.ts';

  let { value = $bindable(), ...props }: TimeRangeEditorProps = $props();
  const editor = editorHost<TimeRange, RangeEngine>(
    () => value,
    (v) => {
      value = v;
      props.onChange?.(v);
    },
    () => CREATE.range.map((k) => props[k]),
    (host, v, onChange) => createRangeEditor(host, { ...defined(props, CREATE.range), ...v, onChange }),
    byValue,
  );

  export function engine(): RangeEngine | null {
    return editor.engine();
  }
</script>

<span {@attach editor.attach}></span>
