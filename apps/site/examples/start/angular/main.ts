import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { createStore } from 'flowact/data';
import { Gantt } from 'flowact/angular/gantt';
import { minuteFromCivil, WorkCalendar } from 'flowact/scheduling';

interface Task {
  readonly id: number;
  readonly name: string;
  readonly start: number;
  readonly end: number;
}

const at = (year: number, month: number, day: number): number => minuteFromCivil({ year, month, day });

// Monday to Friday, 9 to 17. The bars and every duration are measured in these hours.
const workday = [[9 * 60, 17 * 60]] as const;
const calendar = new WorkCalendar({ week: [[], workday, workday, workday, workday, workday, []] });

@Component({
  selector: 'app-root',
  imports: [Gantt],
  template: `<div style="height: 600px"><fs-gantt [store]="store" [calendar]="calendar" [fields]="fields" [columns]="columns" /></div>`,
})
class App {
  readonly store = createStore<Task>({
    getId: (task) => task.id,
    records: [
      { id: 1, name: 'Draw the plan', start: at(2026, 3, 2), end: at(2026, 3, 6) },
      { id: 2, name: 'Build it', start: at(2026, 3, 9), end: at(2026, 3, 20) },
      { id: 3, name: 'Ship it', start: at(2026, 3, 23), end: at(2026, 3, 25) },
    ],
  });
  readonly calendar = calendar;
  readonly fields = { start: 'start', end: 'end', name: 'name' } as const;
  readonly columns = [{ id: 'name', header: 'Task', value: (task: Task) => task.name, width: 200 }];
}

void bootstrapApplication(App);
