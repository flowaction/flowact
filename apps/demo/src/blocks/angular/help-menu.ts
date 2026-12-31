import { Component, computed, signal } from '@angular/core';
import {
  Accordion,
  AccordionItem,
  Button,
  Field,
  Form,
  Popover,
  SearchInput,
  Stack,
  Text,
  Textarea,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const ANSWERS = [
  { title: 'Move a task', text: 'Drag its bar, or change its first day in the panel.' },
  { title: 'Undo a change', text: 'Press Ctrl and Z, or Undo over the plan.' },
  { title: 'Invite someone', text: 'People, then Invite. They get an email.' },
  { title: 'Print a plan', text: 'Export, then PDF. Choose the paper first.' },
];

/** Help where you are: an answer to look up, and a person when there is none. */
@Component({
  selector: 'app-help-menu',
  imports: [
    Accordion,
    AccordionItem,
    Button,
    Field,
    Form,
    Popover,
    SearchInput,
    Stack,
    Text,
    Textarea,
    Trigger,
  ],
  template: `
    <div fsStack direction="row" [gap]="3" align="center" justify="between">
      <p fsText weight="medium">Greenhouse retrofit</p>
      <button fsButton [fsTrigger]="popover">Help</button>
      <fs-popover #popover title="Help" align="end" (openChange)="help($event)">
        <div fsStack [gap]="3" style="inline-size: min(340px, 80vw)">
          @if (ask()) {
            <form fsForm [onSubmit]="submit(() => popover.close())">
              <div fsStack [gap]="3">
                <fs-field label="Your question" name="question" required>
                  <textarea fsTextarea rows="4" [defaultValue]="word()"></textarea>
                </fs-field>
                <div fsStack direction="row" [gap]="2" justify="end">
                  <button fsButton variant="ghost" (press)="ask.set(false)">
                    Back
                  </button>
                  <button fsButton type="submit" variant="primary">Send it</button>
                </div>
              </div>
            </form>
          } @else {
            <fs-search-input
              placeholder="What do you want to do?"
              [(value)]="word"
              [aria]="{ 'aria-label': 'Search the help' }"
            />
            @if (found().length) {
              <fs-accordion>
                @for (row of found(); track row.title) {
                  <ng-template fsAccordionItem [value]="row.title" [label]="row.title">
                    {{ row.text }}
                  </ng-template>
                }
              </fs-accordion>
            } @else {
              <p fsText tone="muted">No answer for that yet.</p>
            }
            <button fsButton (press)="ask.set(true)">Ask a person</button>
          }
        </div>
      </fs-popover>
    </div>
  `,
})
export class HelpMenu {
  protected readonly word = signal('');
  protected readonly ask = signal(false);
  protected readonly found = computed(() =>
    ANSWERS.filter(({ title, text }) =>
      `${title} ${text}`.toLowerCase().includes(this.word().trim().toLowerCase())
    )
  );
  protected readonly help = (open: boolean) => {
    if (!open) this.ask.set(false);
  };
  protected readonly submit = (close: () => void) => () => {
    (close(), void toast.success('We answer in an hour'));
  };
}
