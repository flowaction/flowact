import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Button,
  DropdownMenu,
  type MenuEntry,
  Stack,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';

/** Your own name, how the app looks to you, and the way out. */
@Component({
  selector: 'app-user-menu',
  imports: [Avatar, Button, DropdownMenu, Stack, Text, Trigger],
  template: `
    <div fsStack direction="row" [gap]="3" align="center" justify="between">
      <p fsText weight="medium">Garden Works</p>
      <button fsButton variant="ghost" size="lg" [fsTrigger]="menu">
        <fs-avatar name="Hana Seo" size="sm" [status]="status()" decorative />
        Hana Seo
      </button>
      <fs-dropdown-menu
        #menu
        align="end"
        [items]="items()"
        (select)="toast($event.value)"
      />
    </div>
  `,
})
export class UserMenu {
  protected readonly toast = toast;
  protected readonly status = signal<'online' | 'away'>('online');
  protected readonly items = computed<readonly MenuEntry[]>(() => [
    {
      type: 'group',
      label: 'hana@garden.example',
      items: [
        { value: 'Profile', label: 'Profile' },
        { value: 'Settings', label: 'Settings', shortcut: 'mod+comma' },
      ],
    },
    { type: 'separator' },
    {
      type: 'checkbox',
      label: 'Show me as away',
      checked: this.status() === 'away',
      onCheckedChange: (away) => {
        this.status.set(away ? 'away' : 'online');
      },
    },
    { type: 'separator' },
    { value: 'Signed out', label: 'Sign out', tone: 'danger' },
  ]);
}
