import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Column,
  Columns,
  Field,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Text,
  Textarea,
} from '@flowact/ui-angular';

const FIRST =
  'Lena Voss, lena@example.com\nTomas Berg; tomas@example\nMei Tanaka\tmei@example.com\nMei Tanaka, mei@example.com';
/** One line is a name and an address, with a comma, a semicolon, or a tab between. */
function read(text: string) {
  const seen = new Set<string>();
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', mail = ''] = line.split(/[,;\t]/).map((part) => part.trim());
      const wrong = !/^\S+@\S+\.\S+$/.test(mail)
        ? 'No address'
        : seen.has(mail)
          ? 'Twice'
          : undefined;
      seen.add(mail);
      return { name, mail, wrong };
    });
}

/** Paste lines from a mail or a sheet, and see what becomes of each before it is added. */
@Component({
  selector: 'app-paste-import',
  imports: [
    Badge,
    Button,
    Column,
    Columns,
    Field,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Text,
    Textarea,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 2 }" [gap]="5">
      <div fsColumn>
        <fs-field
          label="Paste people here"
          description="A name and an address on each line"
        >
          <textarea
            fsTextarea
            rows="8"
            [value]="text()"
            (valueChange)="text.set($event); added.set(0)"
          ></textarea>
        </fs-field>
      </div>
      <div fsColumn>
        <div fsStack [gap]="3">
          <p fsText role="status" weight="medium">
            {{
              added()
                ? '' + added() + ' added'
                : '' + good() + ' of ' + rows().length + ' can be added'
            }}
          </p>
          <ul fsItemList divided aria-label="What was read">
            @for (row of rows(); track $index; let i = $index) {
              <li>
                <div fsItem size="sm">
                  <div fsItemContent>
                    <div fsItemTitle>{{ row.name }}</div>
                    <p fsItemDescription>{{ row.mail || 'Nothing after the name' }}</p>
                  </div>
                  @if (row.wrong) {
                    <div fsItemActions>
                      <span fsBadge size="sm" tone="warning">{{ row.wrong }}</span>
                    </div>
                  }
                </div>
              </li>
            }
          </ul>
          <div fsStack direction="row" justify="end">
            <button fsButton variant="primary" [disabled]="!good()" (press)="add()">
              Add {{ good() }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PasteImport {
  protected readonly text = signal(FIRST);
  protected readonly added = signal(0);
  protected readonly rows = computed(() => read(this.text()));
  protected readonly good = computed(
    () => this.rows().filter(({ wrong }) => !wrong).length
  );
  protected readonly add = () => {
    const goodBefore = this.good();
    this.text.set('');
    this.added.set(goodBefore);
  };
}
