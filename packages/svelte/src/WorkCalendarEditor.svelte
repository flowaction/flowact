<!-- Svelte wrapper over the framework-free work calendar editor. Binding, `onChange`, and recreation as in `TimeEditor`, but a new calendar with the same hours, names and ranges keeps the editor. -->
<script lang="ts">
  import { createWorkCalendarEditor, type WorkCalendarEditor as WorkCalendarEngine, type WorkCalendarEditorOptions } from '@flowact/time-editor';
  import { byCalendar, editorHost } from './TimeEditor.svelte';
  import { defined } from './options.ts';
  import { CREATE, type WorkCalendarEditorProps } from './time-editor.ts';

  let { value = $bindable(), ...props }: WorkCalendarEditorProps = $props();
  const editor = editorHost<WorkCalendarEditorOptions['value'], WorkCalendarEngine>(
    () => value,
    (v) => {
      value = v;
      props.onChange?.(v);
    },
    () => CREATE.workCalendar.map((k) => props[k]),
    (host, v, onChange) => createWorkCalendarEditor(host, { ...defined(props, CREATE.workCalendar), value: v, onChange }),
    byCalendar,
  );

  export function engine(): WorkCalendarEngine | null {
    return editor.engine();
  }
</script>

<div {@attach editor.attach}></div>
