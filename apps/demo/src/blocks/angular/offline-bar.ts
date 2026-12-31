import { Component, computed, effect, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Stack,
  Switch,
} from '@flowact/ui-angular';

/** The connection is gone. Work goes on, and what waits is sent when it is back. */
@Component({
  selector: 'app-offline-bar',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Stack,
    Switch,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 600px; margin-inline: auto">
      <div
        fsAlert
        [tone]="!online() ? 'warning' : waiting() ? 'info' : 'success'"
        live="polite"
      >
        <div fsAlertTitle>
          {{
            !online() ? 'No connection' : waiting() ? 'Sending' : 'Everything is sent'
          }}
        </div>
        <div fsAlertDescription>
          {{
            online()
              ? '' + waiting() + ' still to go'
              : 'Go on working. ' +
                waiting() +
                ' ' +
                (waiting() === 1 ? 'note waits' : 'notes wait') +
                ' on this device.'
          }}
        </div>
      </div>
      <fs-switch label="Connected" [(checked)]="online" />
      <form fsForm [onSubmit]="submit">
        <div fsStack direction="row" [gap]="2" align="end">
          <div style="flex: 1">
            <fs-field label="Note" required>
              <input fsInput autocomplete="off" [(value)]="text" />
            </fs-field>
          </div>
          <button fsButton type="submit">Add</button>
        </div>
      </form>
      <ul fsItemList divided aria-label="Notes">
        @for (row of notes(); track $index; let i = $index) {
          <li>
            <div fsItem size="sm">
              <div fsItemContent>
                <div fsItemTitle>{{ row.text }}</div>
              </div>
              <div fsItemActions>
                <span fsBadge size="sm" [tone]="row.sent ? 'success' : 'warning'">
                  {{ row.sent ? 'Sent' : 'Waits' }}
                </span>
              </div>
            </div>
          </li>
        }
      </ul>
    </div>
  `,
})
export class OfflineBar {
  protected readonly online = signal(false);
  protected readonly notes = signal<readonly { text: string; sent: boolean }[]>([
    { text: 'Three frames are out', sent: true },
    { text: 'The fourth is stuck', sent: false },
  ]);
  protected readonly text = signal('');
  protected readonly waiting = computed(
    () => this.notes().filter(({ sent }) => !sent).length
  );
  protected readonly submit = () => {
    this.notes.set([...this.notes(), { text: this.text(), sent: false }]);
    this.text.set('');
  };

  constructor() {
    // Stands in for your queue: with a connection, one note goes out after the other.
    effect((onCleanup) => {
      this.notes();
      if (!this.online() || !this.waiting()) return;
      const timer = setTimeout(() => {
        this.notes.update((all) => {
          const at = all.findIndex(({ sent }) => !sent);
          return all.map((one, i) => (i === at ? { ...one, sent: true } : one));
        });
      }, 600);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
