<!-- Svelte wrapper over the framework-free duration editor. Binding, `onChange`, and recreation as in `TimeEditor`. -->
<script lang="ts">
  import { createDurationEditor, type DurationEditor as DurationEngine, type DurationEditorOptions } from '@flowact/time-editor';
  import { byValue, editorHost } from './TimeEditor.svelte';
  import { CREATE, type DurationEditorProps } from './time-editor.ts';

  let { value = $bindable(), ...props }: DurationEditorProps = $props();
  const editor = editorHost<DurationEditorOptions['value'], DurationEngine>(
    () => value,
    (v) => {
      value = v;
      props.onChange?.(v);
    },
    () => CREATE.duration.map((k) => (props as Record<string, unknown>)[k]),
    (host, v, onChange) => createDurationEditor(host, { ...(props as DurationEditorOptions), value: v, onChange }),
    byValue,
  );

  export function engine(): DurationEngine | null {
    return editor.engine();
  }
</script>

<span {@attach editor.attach}></span>
