import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Column,
  Columns,
  DropdownMenu,
  Empty,
  EmptyTitle,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  toast,
  TreeView,
  Trigger,
  type MenuEntry,
} from '@flowact/ui-angular';

const TREE = [
  {
    value: 'plans',
    label: 'Plans',
    children: [
      { value: 'roof', label: 'Roof' },
      { value: 'doors', label: 'Doors' },
    ],
  },
  {
    value: 'papers',
    label: 'Papers',
    children: [
      { value: 'offers', label: 'Offers' },
      { value: 'permits', label: 'Permits' },
    ],
  },
  { value: 'photos', label: 'Photos' },
];
const FOLDERS = TREE.flatMap((one) =>
  'children' in one && one.children ? one.children : [one]
);
const FILES = [
  { name: 'Roof, east side.pdf', size: '2.4 MB', in: 'roof' },
  { name: 'Roof, west side.pdf', size: '2.1 MB', in: 'roof' },
  { name: 'Offer Porto.pdf', size: '240 KB', in: 'offers' },
  { name: 'Permit 4410.pdf', size: '96 KB', in: 'permits' },
  { name: 'Before.jpg', size: '3.8 MB', in: 'photos' },
];

/** Folders on the side, the files of the chosen one beside them. Move a file by choosing where it goes. */
@Component({
  selector: 'app-folder-tree',
  imports: [
    Button,
    Column,
    Columns,
    DropdownMenu,
    Empty,
    EmptyTitle,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    TreeView,
    Trigger,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="5">
      <div fsColumn>
        <fs-tree-view
          label="Folders"
          [items]="TREE"
          [(expanded)]="open"
          expandOnPress
          [value]="[folder()]"
          (valueChange)="folders($event)"
        />
      </div>
      <div fsColumn [span]="{ base: 1, md: 2 }">
        <div fsStack [gap]="3">
          <h3 fsHeading [size]="3">{{ nameOf(folder()) }}</h3>
          @if (shown().length) {
            <ul fsItemList divided>
              @for (row of shown(); track row.name) {
                <li>
                  <div fsItem size="sm">
                    <div fsItemContent>
                      <div fsItemTitle>{{ row.name }}</div>
                      <p fsItemDescription>{{ row.size }}</p>
                    </div>
                    <div fsItemActions>
                      <button
                        fsButton
                        size="sm"
                        [attr.aria-label]="'Move ' + row.name"
                        [fsTrigger]="menu"
                      >
                        Move
                      </button>
                      <fs-dropdown-menu
                        #menu
                        align="end"
                        [items]="items()"
                        (select)="move(row.name, $event.value)"
                      />
                    </div>
                  </div>
                </li>
              }
            </ul>
          } @else {
            <div fsEmpty style="margin-inline: auto">
              <div fsEmptyTitle>No file in here</div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class FolderTree {
  protected readonly TREE = TREE;
  protected readonly open = signal<readonly string[]>(['plans', 'papers']);
  protected readonly folder = signal('roof');
  protected readonly files = signal(FILES);
  protected readonly nameOf = (id: string) =>
    FOLDERS.find(({ value }) => value === id)!.label;
  protected readonly shown = computed(() =>
    this.files().filter((one) => one.in === this.folder())
  );
  protected readonly move = (name: string, to: string) => {
    const filesBefore = this.files();
    this.files.set(
      filesBefore.map((one) => (one.name === name ? { ...one, in: to } : one))
    );
    toast(`${name} is in ${this.nameOf(to)}`, {
      action: {
        label: 'Undo',
        onPress: () => {
          this.files.set(filesBefore);
        },
      },
    });
  };
  protected readonly folders = ([next]: string[]) => {
    if (next && FOLDERS.some(({ value }) => value === next)) this.folder.set(next);
  };
  protected readonly items = computed<readonly MenuEntry[]>(() =>
    FOLDERS.filter(({ value }) => value !== this.folder()).map(({ value, label }) => ({
      value,
      label,
    }))
  );
}
