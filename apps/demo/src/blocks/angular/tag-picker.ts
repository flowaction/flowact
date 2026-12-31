import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Combobox,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  Stack,
  Tag,
  Text,
  type ListEntry,
} from '@flowact/ui-angular';

const TONES = ['success', 'warning', 'info', 'danger'] as const;
const TASKS = ['Install the glass', 'Connect the heating', 'Hang the lights'];

/** Choose the labels of a task, or write a new one and it is made. */
@Component({
  selector: 'app-tag-picker',
  imports: [
    Button,
    Combobox,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemTitle,
    Stack,
    Tag,
    Text,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 620px; margin-inline: auto">
      @for (name of TASKS; track name) {
        <div fsItem variant="outline" size="sm" style="flex-wrap: wrap">
          <div fsItemContent style="flex: 1 1 170px">
            <div fsItemTitle>{{ name }}</div>
            <div fsItemDescription>
              <div fsStack direction="row" [gap]="1" wrap>
                @if (on()[name]!.length) {
                  @for (tag of on()[name]!; track tag) {
                    @if (name === task()) {
                      <fs-tag
                        [label]="tag"
                        size="sm"
                        [tone]="toneOf(tag)"
                        removable
                        (remove)="put(mine().filter((one) => one !== tag))"
                      />
                    } @else {
                      <fs-tag [label]="tag" size="sm" [tone]="toneOf(tag)" />
                    }
                  }
                } @else {
                  No label yet
                }
              </div>
            </div>
          </div>
          <div fsItemActions>
            @if (name === task()) {
              <div style="inline-size: 200px">
                <fs-combobox
                  aria-label="Labels of {{ name }}"
                  size="sm"
                  placeholder="Find or make a label"
                  [items]="labelsOfItems()"
                  [value]="null"
                  (valueChange)="labelsOf($event)"
                  [onCreate]="create"
                />
              </div>
            } @else {
              <button
                fsButton
                size="sm"
                variant="ghost"
                (press)="task.set(name)"
                [attr.aria-label]="'Change the labels of ' + name"
              >
                Change
              </button>
            }
          </div>
        </div>
      }
      <p fsText tone="muted" size="sm">{{ tags().length }} labels in this project.</p>
    </div>
  `,
})
export class TagPicker {
  protected readonly TASKS = TASKS;
  protected readonly tags = signal<readonly string[]>([
    'Outside',
    'Needs a crane',
    'Paid',
    'Waits for parts',
  ]);
  protected readonly on = signal<Readonly<Record<string, readonly string[]>>>({
    [TASKS[0]!]: ['Outside', 'Needs a crane'],
    [TASKS[1]!]: ['Waits for parts'],
    [TASKS[2]!]: [],
  });
  protected readonly task = signal(TASKS[0]!);
  protected readonly toneOf = (tag: string) =>
    TONES[this.tags().indexOf(tag) % TONES.length]!;
  protected readonly put = (next: readonly string[]) => {
    this.on.set({ ...this.on(), [this.task()]: next });
  };
  protected readonly mine = computed(() => this.on()[this.task()]!);
  protected readonly labelsOfItems = computed<readonly ListEntry[]>(() =>
    this.tags()
      .filter((tag) => !this.mine().includes(tag))
      .map((tag) => ({ value: tag, label: tag }))
  );
  protected readonly labelsOf = (tag: string | null) =>
    tag && this.put([...this.mine(), tag]);
  protected readonly create = (tag: string) => {
    const mineBefore = this.mine();
    this.tags.set([...this.tags(), tag]);
    this.put([...mineBefore, tag]);
  };
}
