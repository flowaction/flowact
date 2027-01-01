import { useMessages } from '@flowact/angular/in-language';
import type { AvatarGroupProps, AvatarItem, AvatarMessages, AvatarSize, AvatarStatus } from '@flowact/ui';
import { AVATAR_STYLE, adoptWith, avatarAttrs, avatarGroup, initialsOf } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input } from '@angular/core';
import { Avatar as AvatarRoot, AvatarFallback, AvatarImage } from '@ui-sdk/angular/avatar';
import { host } from './item-icon.ts';
import { adopts, drawAttrs, given } from './part.ts';

/** Content between the tags stands in for the initials, an icon for instance. */
@Component({
  selector: 'fs-avatar',
  imports: [AvatarRoot, AvatarFallback, AvatarImage],
  template: `<span uiAvatar class="fs-avatar-in">@if (src(); as from) {<img uiAvatarImage [src]="from" alt="" />}<ng-template uiAvatarFallback [delay]="delay()"><span><ng-content>{{ letters() }}</ng-content></span></ng-template></span>@if (status()) {<span class="fs-avatar-dot" [attr.data-status]="status()"></span>}`,
  host: { class: 'fs-avatar' },
})
export class Avatar {
  readonly name = input.required<string>();
  readonly src = input<string>();
  readonly initials = input<string>();
  readonly size = input<AvatarSize>();
  readonly status = input<AvatarStatus>();
  readonly decorative = input(false, { transform: booleanAttribute });
  readonly delay = input<number>();
  readonly messages = input<Partial<AvatarMessages>>();
  protected readonly told = useMessages('avatar', () => this.messages());
  protected readonly letters = computed(() => this.initials() ?? initialsOf(this.name()));

  constructor() {
    const element = drawAttrs(() => avatarAttrs({ name: this.name(), decorative: this.decorative(), ...given({ size: this.size(), status: this.status(), messages: this.told() }) }));
    adopts(element, adoptWith(...AVATAR_STYLE));
  }
}

@Component({
  selector: 'fs-avatar-group',
  imports: [Avatar],
  template: `@for (item of group().shown; track $index) {<fs-avatar [name]="item.name" [src]="item.src" [initials]="item.initials" [status]="item.status" [size]="size()" [messages]="told()" />}@if (group().rest > 0) {<span class="fs-avatar is-more" [attr.data-size]="size() === 'md' ? null : size()" role="img" [attr.aria-label]="group().more">+{{ group().rest }}</span>}`,
  host: { class: 'fs-avatars', role: 'group', '[attr.aria-label]': 'label()' },
})
export class AvatarGroup {
  readonly items = input.required<readonly AvatarItem[]>();
  readonly max = input<number>();
  readonly total = input<number>();
  readonly size = input<AvatarSize>();
  readonly label = input<string>();
  readonly messages = input<AvatarGroupProps['messages']>();
  protected readonly told = useMessages('avatarGroup', () => this.messages());
  protected readonly group = computed(() => avatarGroup({ items: this.items(), ...given({ max: this.max(), total: this.total(), messages: this.told() }) }));

  constructor() {
    const element = host();
    adopts(element, adoptWith(...AVATAR_STYLE));
  }
}
