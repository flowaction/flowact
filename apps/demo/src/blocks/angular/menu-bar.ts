import { Component, computed, signal } from '@angular/core';
import { Menubar, Stack, Text, Textarea } from '@flowact/ui-angular';

const START = 'Order the glass.\nSet it in.';

/** The menus of an editor: every command by name, with its keys, its state, and what is not possible. */
@Component({
  selector: 'app-menu-bar',
  imports: [Menubar, Stack, Text, Textarea],
  template: `
    <div fsStack [gap]="3">
      <fs-menubar label="Note" [menus]="menus()" (select)="act($event.value)" />
      <textarea
        fsTextarea
        aria-label="Note"
        rows="6"
        [value]="text()"
        (valueChange)="change($event)"
        style="inline-size: 100%; margin-inline: auto"
        [style.max-inline-size]="wide() ? 'none' : 520"
        [style.font-size.px]="fontSizeOf()"
      ></textarea>
      <p fsText role="status" size="sm" tone="muted">
        {{ text() ? text().split('\\n').length : 0 }} lines
      </p>
    </div>
  `,
})
export class MenuBar {
  protected readonly text = signal(START);
  protected readonly past = signal<readonly string[]>([]);
  protected readonly wide = signal(false);
  protected readonly size = signal('14');
  protected readonly change = (next: string) => {
    this.past.set([...this.past(), this.text()]);
    this.text.set(next);
  };
  protected readonly act = (what: string) => {
    if (what === 'new') this.change('');
    if (what === 'undo') {
      this.text.set(this.past().at(-1)!);
      this.past.set(this.past().slice(0, -1));
    }
    if (what === 'date') this.change(`${this.text()}\nJanuary 19, 2027`);
    if (what === 'list')
      this.change(
        this.text()
          .split('\n')
          .map((line, i) => `${i + 1}. ${line}`)
          .join('\n')
      );
  };
  protected readonly menus = computed(() => [
    {
      label: 'File',
      items: [
        { value: 'new', label: 'New' },
        { value: 'print', label: 'Print', onSelect: () => print() },
      ],
    },
    {
      label: 'Edit',
      items: [{ value: 'undo', label: 'Undo', disabled: !this.past().length }],
    },
    {
      label: 'Insert',
      items: [
        { value: 'date', label: 'Today' },
        { value: 'list', label: 'Numbers before the lines', disabled: !this.text() },
      ],
    },
    {
      label: 'View',
      items: [
        {
          type: 'checkbox' as const,
          label: 'Wide lines',
          checked: this.wide(),
          onCheckedChange: (next: boolean) => {
            this.wide.set(next);
          },
        },
        { type: 'separator' as const },
        {
          type: 'radio' as const,
          value: this.size(),
          onChange: (next: string) => {
            this.size.set(next);
          },
          options: [
            { value: '14', label: 'Small letters' },
            { value: '18', label: 'Large letters' },
          ],
        },
      ],
    },
  ]);
  protected readonly fontSizeOf = computed(() => Number(this.size()));
}
