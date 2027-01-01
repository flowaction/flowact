/** UI kit display components, Angular: the sections of ui-display-react.tsx. */
import { Avatar, Button, Carousel, CarouselSlide, DataList, DataListItem, DataListLabel, DataListValue, EventTimeline, EventTimelineAside, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Icon, Image, Indicator, Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemHeader, ItemLink, ItemList, ItemMedia, ItemTitle, ProgressCircle, Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue, StepPanel, Stepper, Tag, TreeView, type TreeViewItem } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal, type WritableSignal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, mountPage } from './ui-basics-setup.ts';
import { BROKEN, EVENTS, FILES, FRENCH_SLIDES, fetchChildren, PAGES, PER_VIEW, PICTURE, REMOTE, SLIDES, STAR, STATES, STEPS, slideName, TAGS, withChildren } from './ui-display-setup.ts';

@Component({
  selector: 'fs-ui-display',
  imports: [Avatar, Button, Carousel, CarouselSlide, DataList, DataListItem, DataListLabel, DataListValue, EventTimeline, EventTimelineAside, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Icon, Image, Indicator, Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemHeader, ItemLink, ItemList, ItemMedia, ItemTitle, ProgressCircle, Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue, StepPanel, Stepper, Tag, TreeView],
  template: `<main class="ui-display">
  <section id="carousel">
    <h2>Carousel</h2>
    <fs-carousel label="Places" [items]="SLIDES" [itemLabel]="slideName" [page]="page()" (pageChange)="set('page', page, $event)"><ng-template fsCarouselSlide let-item><div class="ui-slide">{{ item }}</div></ng-template></fs-carousel>
    <fs-carousel label="Several" [items]="SLIDES" [perView]="PER_VIEW" step="auto" [gap]="2" arrows="outside" loop [aria]="{ id: 'several' }"><ng-template fsCarouselSlide let-item><div class="ui-slide">{{ item }}</div></ng-template></fs-carousel>
    <fs-carousel label="Slide show" [items]="SLIDES" autoplay loop [interval]="2000" [dots]="false"><ng-template fsCarouselSlide let-item><div class="ui-slide">{{ item }}</div></ng-template></fs-carousel>
    <fs-carousel label="Centered" [items]="SLIDES" [perView]="2" align="center" [defaultPage]="2" arrows="none" [drag]="false" [messages]="FRENCH_SLIDES"><ng-template fsCarouselSlide let-item><div class="ui-slide">{{ item }}</div></ng-template></fs-carousel>
    <fs-carousel label="Upright" [items]="SLIDES" orientation="vertical" class="ui-short"><ng-template fsCarouselSlide let-item><div class="ui-slide">{{ item }}</div></ng-template></fs-carousel>
  </section>

  <section id="item">
    <h2>Item</h2>
    <div fsItem variant="outline">
      <div fsItemHeader>Header</div>
      <div fsItemMedia variant="icon">
        <span fsIcon>
          <svg viewBox="0 0 24 24">
            <path [attr.d]="STAR" />
          </svg>
        </span>
      </div>
      <div fsItemContent>
        <div fsItemTitle>Two-factor sign in</div>
        <p fsItemDescription>Ask for a code on every new device.</p>
      </div>
      <div fsItemActions>
        <button fsButton size="sm" (press)="note('item', 'enable')">
          Enable
        </button>
      </div>
      <div fsItemFooter>Footer</div>
    </div>
    <div fsItem variant="muted" size="sm">
      <div fsItemContent>
        <div fsItemTitle>Muted and small</div>
      </div>
    </div>
    <ul fsItemList divided aria-label="People">
      @for (name of ['Ada Lovelace', 'Alan Turing']; track name) {
        <li>
          <div fsItem size="xs">
            <div fsItemMedia>
              <fs-avatar [name]="name" decorative />
            </div>
            <div fsItemContent>
              <div fsItemTitle>
                <a fsItemLink href="#people">{{ name }}</a>
              </div>
            </div>
            <div fsItemActions>
              <button fsButton size="xs" variant="ghost" (press)="note('invite', name)">
                Invite
              </button>
            </div>
          </div>
        </li>
      }
    </ul>
    <ul fsItemList aria-label="Pictures">
      <li>
        <div fsItem variant="outline">
          <div fsItemMedia variant="image">
            <img [src]="PICTURE" alt="" />
          </div>
          <div fsItemContent>
            <div fsItemTitle>With a picture</div>
            <p fsItemDescription>In a plain list.</p>
          </div>
        </div>
      </li>
    </ul>
  </section>

  <section id="tag">
    <h2>Tag</h2>
    <div class="ui-row">
      <fs-tag label="Plain" />
      <fs-tag label="Primary" tone="primary" />
      <fs-tag label="Success" tone="success" size="lg" [icon]="STAR" />
      <fs-tag label="Warning" tone="warning" variant="outline" size="sm" />
      <fs-tag label="Danger" tone="danger" variant="solid" />
    </div>
    <div class="ui-row">
      @for (tag of tags(); track tag) {
        <fs-tag [label]="tag" tone="info" removable (remove)="take(tag)" />
      }
      <fs-tag label="Kept" removable disabled [messages]="FRENCH_TAG" />
    </div>
    <div class="ui-row">
      <fs-tag label="Liked" selectable [selected]="liked()" (selectedChange)="set('liked', liked, $event)" />
      <fs-tag label="Starred" selectable defaultSelected [icon]="STAR" />
      <fs-tag label="Locked" selectable disabled />
    </div>
  </section>

  <section id="image">
    <h2>Image</h2>
    <ng-template #wait><b>Wait</b></ng-template><ng-template #none><b>No picture</b></ng-template>
    <div class="ui-pictures">
      <fs-image [src]="PICTURE" alt="Hills" ratio="16/9" />
      <fs-image [src]="PICTURE" alt="Hills in a circle" ratio="1/1" shape="circle" loading="lazy" />
      <fs-image [src]="PICTURE" alt="Whole hills" ratio="1/1" fit="contain" shape="square" />
      <fs-image [src]="BROKEN" alt="Lost picture" ratio="16/9" />
      <fs-image [src]="BROKEN" alt="Second try" [fallbackSrc]="PICTURE" ratio="16/9" />
      <fs-image [src]="BROKEN" alt="Own words" ratio="16/9" [placeholder]="wait" [fallback]="none" />
    </div>
  </section>

  <section id="indicator">
    <h2>Indicator</h2>
    <div class="ui-row">
      <fs-indicator label="3 unread messages" [count]="3">
        <span class="ui-square"></span>
      </fs-indicator>
      <fs-indicator label="120 updates" [count]="120" tone="primary" position="top-start">
        <span class="ui-square"></span>
      </fs-indicator>
      <fs-indicator label="Ten or more" [count]="12" [max]="9" size="sm" tone="info" position="bottom-start">
        <span class="ui-square"></span>
      </fs-indicator>
      <fs-indicator label="Online" tone="success" shape="circle" position="bottom-end">
        <fs-avatar name="Ada Lovelace" size="lg" />
      </fs-indicator>
      <fs-indicator label="Nothing new" [count]="0" showZero tone="warning">
        <span class="ui-square"></span>
      </fs-indicator>
      <fs-indicator label="Never read" [count]="0">
        <span class="ui-square"></span>
      </fs-indicator>
      <fs-indicator label="Never read either" [visible]="false">
        <span class="ui-square"></span>
      </fs-indicator>
      <fs-indicator label="New feature" count="New">
        <span class="ui-square"></span>
      </fs-indicator>
    </div>
  </section>

  <section id="progress-circle">
    <h2>ProgressCircle</h2>
    <div class="ui-row">
      <fs-progress-circle label="Upload" [value]="35" showValue />
      <fs-progress-circle label="Disk" [value]="3" [max]="4" size="lg" tone="warning" showValue [formatValue]="ratio" />
      <fs-progress-circle label="Score" [value]="92" size="xl" tone="success" [thickness]="6">
        <span>A+</span>
      </fs-progress-circle>
      <fs-progress-circle label="Waiting" [value]="null" />
      <fs-progress-circle label="Tiny" [value]="60" size="sm" tone="danger" />
      <fs-progress-circle label="Own size" [value]="0" [size]="52" tone="info" />
    </div>
  </section>

  <section id="data-list">
    <h2>DataList</h2>
    @for (orientation of ORIENTATIONS; track orientation) {
      <dl fsDataList [orientation]="orientation" [divided]="orientation === 'horizontal'" [size]="orientation === 'vertical' ? 'sm' : 'md'">
        <div fsDataListItem>
          <dt fsDataListLabel>Order</dt>
          <dd fsDataListValue>2041</dd>
        </div>
        <div fsDataListItem>
          <dt fsDataListLabel>Delivery address</dt>
          <dd fsDataListValue>12 Harbor Street</dd>
        </div>
      </dl>
    }
  </section>

  <section id="stat">
    <h2>Stat</h2>
    <div class="ui-row">
      <dl fsStat>
        <dt fsStatLabel>Orders</dt>
        <dd fsStatValue>1,204</dd>
        <dd fsStatChange direction="up" tone="success">
          +12%
        </dd>
        <dd fsStatDescription>Since last month</dd>
      </dl>
      <dl fsStat size="lg">
        <dt fsStatLabel>Response time</dt>
        <dd fsStatValue>
          84<span fsStatUnit>ms</span>
        </dd>
        <dd fsStatChange direction="down" tone="danger">
          -4%
        </dd>
      </dl>
      <dl fsStat size="sm">
        <dt fsStatLabel>Open</dt>
        <dd fsStatValue>7</dd>
      </dl>
    </div>
  </section>

  <section id="event-timeline">
    <h2>EventTimeline</h2>
    <ol fsEventTimeline aria-label="Activity">
      @for (event of EVENTS; track event.title; let index = $index) {
        <li fsEventTimelineItem [tone]="event.tone">
          @if (index === 1) {<span fsEventTimelineMarker>!</span>} @else {<span fsEventTimelineMarker></span>}
          <div fsEventTimelineContent>
            <div fsEventTimelineTitle>{{ event.title }}</div>
            <time fsEventTimelineTime [attr.datetime]="event.at">{{ event.time }}</time>
            <p fsEventTimelineDescription>{{ event.text }}</p>
          </div>
        </li>
      }
    </ol>
    @for (align of ALIGNS; track align) {
      <ol fsEventTimeline [align]="align" [orientation]="align === 'start' ? 'horizontal' : 'vertical'" [attr.aria-label]="'Activity ' + align">
        @for (event of EVENTS; track event.title) {
          <li fsEventTimelineItem>
            <div fsEventTimelineAside>
              <time fsEventTimelineTime [attr.datetime]="event.at">{{ event.time }}</time>
            </div>
            <span fsEventTimelineMarker></span>
            <div fsEventTimelineContent>
              <div fsEventTimelineTitle>{{ event.title }}</div>
            </div>
          </li>
        }
      </ol>
    }
  </section>

  <section id="tree">
    <h2>TreeView</h2>
    <fs-tree-view label="Files" [items]="FILES" [value]="picked()" [defaultExpanded]="['src']" (valueChange)="set('picked', picked, $event)" lines />
    <fs-tree-view label="Several files" [items]="FILES" selection="multiple" [expandOnPress]="false" [defaultValue]="['docs']" size="sm" (valueChange)="note('several', $event.join('+'))" />
    <fs-tree-view label="Checked files" [items]="FILES" selection="none" checkable [checked]="checked()" (checkedChange)="set('checked', checked, $event)" [defaultExpanded]="['src', 'parts']" />
    <fs-tree-view label="Remote" [items]="remote()" [loadChildren]="load" />
    <fs-tree-view label="Pages" [items]="PAGES" selection="none" [current]="current()" (action)="go($event)" />
    <fs-tree-view label="Off" [items]="FILES" disabled />
  </section>

  <form id="tree-form" (submit)="send($event)">
    <h2>TreeView in a form</h2>
    <fs-tree-view label="Form files" name="files" [items]="FILES" selection="none" checkable checkStrategy="trunk" [defaultChecked]="['docs']" />
    <fs-tree-view label="Form file" name="file" [items]="FILES" />
    <div class="ui-row">
      <button fsButton type="submit">Send</button>
      <button fsButton type="reset">Reset</button>
    </div>
  </form>

  <section id="stepper" class="ui-full">
    <h2>Stepper</h2>
    <fs-stepper label="Checkout" [items]="STEPS" [value]="step()" (valueChange)="set('step', step, $event)" controls>
      @for (one of STEPS; track one.value) {
        <ng-template [fsStepPanel]="one.value">
          {{ one.label }} content
        </ng-template>
      }
    </fs-stepper>
    <fs-stepper label="Release" [items]="STATES" defaultValue="pack" [linear]="false" labelPlacement="bottom" />
    <fs-stepper label="Progress only" [items]="STEPS" defaultValue="gift" [clickable]="false" size="sm" />
    <fs-stepper label="Setup" [items]="STEPS" orientation="vertical" size="lg" [loop]="false" keepMounted controls [messages]="{ previous: 'Retour', next: 'Suite', optional: 'Au choix', completed: 'Fini' }">
      @for (one of STEPS; track one.value) {
        <ng-template [fsStepPanel]="one.value">
          <input [attr.aria-label]="one.label + ' note'" />
        </ng-template>
      }
    </fs-stepper>
  </section>
</main>`,
})
class PageComponent {
  protected readonly BROKEN = BROKEN;
  protected readonly EVENTS = EVENTS;
  protected readonly FILES = FILES;
  protected readonly FRENCH_SLIDES = FRENCH_SLIDES;
  protected readonly PAGES = PAGES;
  protected readonly PER_VIEW = PER_VIEW;
  protected readonly PICTURE = PICTURE;
  protected readonly SLIDES = SLIDES;
  protected readonly STAR = STAR;
  protected readonly STATES = STATES;
  protected readonly STEPS = STEPS;
  protected readonly slideName = slideName;
  protected readonly ORIENTATIONS = ['horizontal', 'vertical'] as const;
  protected readonly ALIGNS = ['start', 'end', 'alternate'] as const;
  protected readonly FRENCH_TAG = { remove: (label: string) => `Enlever ${label}` };
  protected readonly page = signal(1);
  protected readonly tags = signal<readonly string[]>(TAGS);
  protected readonly liked = signal(false);
  protected readonly picked = signal<readonly string[]>(['app']);
  protected readonly checked = signal<readonly string[]>(['button']);
  protected readonly remote = signal<readonly TreeViewItem[]>(REMOTE);
  protected readonly current = signal('theme');
  protected readonly step = signal<string | null>('address');
  protected readonly ratio = (value: number | null, max: number) => `${value}/${max}`;
  protected readonly note = change;
  protected readonly load = async (value: string) => {
    const children = await fetchChildren(value);
    this.remote.update((now) => withChildren(now as never, value, children));
  };

  set<T>(name: string, target: WritableSignal<T>, next: T): void {
    change(name, Array.isArray(next) ? next.join('+') : String(next));
    target.set(next);
  }

  take(tag: string): void {
    change('remove', tag);
    this.tags.update((tags) => tags.filter((one) => one !== tag));
  }

  go({ value, event }: { value: string; event: Event | undefined }): void {
    event?.preventDefault();
    this.set('go', this.current, value);
  }

  send(event: Event): void {
    event.preventDefault();
    change('form', new URLSearchParams(new FormData(event.currentTarget as HTMLFormElement) as never).toString());
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
