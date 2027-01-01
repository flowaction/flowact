/** Two languages side by side, Angular. */
import { Gantt, Grid, Language, Scheduler } from '@flowact/angular';
import { DatePicker, Dialog, Pagination, Select, Trigger } from '@flowact/ui-angular';
import { Component, input, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { english, ko, korean, mountPage, type Side } from './languages-setup.ts';

@Component({
  selector: 'fs-languages-views',
  imports: [DatePicker, Dialog, Gantt, Grid, Pagination, Scheduler, Select, Trigger],
  template: `@let s = side();
    <fs-select [items]="s.items" [aria]="{ 'aria-label': s.words.status }" clearable />
    <fs-date-picker defaultValue="2027-01-13" [aria]="{ 'aria-label': s.words.due }" />
    <button type="button" class="demo-btn" [fsTrigger]="dialog">{{ s.words.show }}</button>
    <fs-dialog #dialog [title]="s.words.dialog"><fs-pagination [total]="90" [pageSize]="10" /></fs-dialog>
    <div style="height:260px;width:100%"><fs-grid [source]="s.grid.source" [columns]="s.grid.columns" [label]="s.grid.label" /></div>
    <div style="height:260px;width:100%"><fs-gantt [store]="s.gantt.store" [fields]="s.gantt.fields" [calendar]="s.gantt.calendar" [columns]="s.gantt.columns" [gridWidth]="160" [label]="s.gantt.label" [scheduler]="s.gantt.scheduler" /></div>
    <div style="height:420px;width:100%"><fs-scheduler [store]="s.scheduler.store" [fields]="s.scheduler.fields" [writer]="s.scheduler.writer" [title]="s.scheduler.title" [create]="s.scheduler.create" [label]="s.scheduler.label" view="week" [date]="s.scheduler.date" /></div>`,
})
class ViewsComponent {
  readonly side = input.required<Side>();
}

@Component({
  selector: 'fs-languages',
  imports: [Language, Select, ViewsComponent],
  template: `<main class="ui-basics">
    <div fsLanguage [pack]="ko" id="ko"><fs-languages-views [side]="korean" /></div>
    <section id="en"><fs-languages-views [side]="english" /></section>
    <div [pack]="ko" fsLanguage><fs-select id="own" [items]="korean.items" [messages]="own" [aria]="{ 'aria-label': korean.words.status }" /></div>
  </main>`,
})
class PageComponent {
  protected readonly ko = ko;
  protected readonly korean = korean;
  protected readonly english = english;
  protected readonly own = { placeholder: '상태 선택' };
}

const app = await createApplication({ providers: [provideZonelessChangeDetection()] });
app.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => app.destroy() });
