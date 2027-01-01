import { connectControl, Prose, Toggle, Toolbar, type ConnectedControl } from '@flowact/ui-angular';
import { type AfterViewInit, Component, ElementRef, inject, input, type OnDestroy, output, signal, viewChild } from '@angular/core';
import { createRichText, TOOLS, type RichText as Editor, type ToolName } from './rich-text.ts';
import './rich-text.css';

@Component({
  selector: 'app-rich-text',
  imports: [Prose, Toggle, Toolbar],
  template: `
    <div fsProse><div #text></div></div>
    <div fsToolbar label="Text format" variant="plain" [disabled]="disabled()">
      @for (tool of tools; track tool.name) {
        <fs-toggle size="sm" [label]="tool.label" [pressed]="pressed().includes(tool.name)" (pressedChange)="editor?.press(tool.name)">
          <svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="tool.icon" /></svg>
        </fs-toggle>
      }
    </div>`,
  host: { class: 'fs-field rich-text' },
})
export class RichText implements AfterViewInit, OnDestroy {
  /** The HTML it starts with. */
  readonly value = input<unknown>('');
  /** A Grid gives it to its cell editor, and takes each new text from `change`. Without it the editor belongs to the Field around it. */
  readonly column = input<unknown>();
  readonly change = output<string>();
  protected readonly tools = TOOLS;
  protected readonly pressed = signal<readonly ToolName[]>([]);
  protected readonly disabled = signal(false);
  protected editor: Editor | undefined;
  private field: ConnectedControl | undefined;
  private readonly box = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly text = viewChild.required<ElementRef<HTMLElement>>('text');

  ngAfterViewInit(): void {
    const made = createRichText({
      el: this.box,
      text: this.text().nativeElement,
      value: String(this.value() ?? ''),
      onChange: (html) => (this.column() ? this.change.emit(html) : this.field?.changed()),
      onPressed: (now) => this.pressed.set(now),
    });
    this.editor = made;
    if (!this.column()) this.field = connectControl({ ...made, setDisabled: (off) => (made.setDisabled(off), this.disabled.set(off)) });
  }

  ngOnDestroy(): void {
    this.field?.destroy();
    this.editor?.destroy();
  }
}
