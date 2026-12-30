/**
 * Work calendar editor, vanilla: the work calendar editor pages' value (work-calendar-setup.ts) in the core editor.
 * Save reads the editor. `?host=dialog` puts it in a modal `<dialog>`, `?host=shadow` in a shadow root, and
 * `?disabled` in a disabled fieldset, the three hosts an app embeds it in.
 */
import { createWorkCalendarEditor, dateGrid } from '@flowact/time-editor';
import { changed, mountPage, options, retune, value, type WorkCalendarDemo } from './work-calendar-setup.ts';

const params = new URLSearchParams(location.search);
const root = document.getElementById('root') as HTMLElement;

/** Where the editor goes: the page's own element, or the host `?host=` and `?disabled` ask for. */
function hostIn(el: HTMLElement): HTMLElement {
  let host = el;
  if (params.has('disabled')) {
    const fieldset = document.createElement('fieldset');
    fieldset.disabled = true;
    host.append(fieldset);
    host = fieldset;
  }
  if (params.get('host') === 'dialog') {
    const dialog = document.createElement('dialog');
    dialog.id = 'host-dialog';
    host.append(dialog);
    dialog.showModal();
    host = dialog;
  }
  if (params.get('host') === 'shadow') {
    const box = document.createElement('div');
    host.append(box);
    host = box.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'));
  }
  return host;
}

performance.mark('fs:render-start');
const host = hostIn(root);
let editor = createWorkCalendarEditor(host, { ...options, value: value(), onChange: changed });
mountPage(() => editor.read());
performance.mark('fs:first-render');

const demo: Pick<WorkCalendarDemo, 'retune'> = {
  retune: (change) => {
    editor.destroy();
    editor = createWorkCalendarEditor(host, { ...retune(change), value: value(), onChange: changed });
    Object.assign(window, { editor });
  },
};
Object.assign(window, { demo, editor, createWorkCalendarEditor, dateGrid });
