import { createStore } from 'flowact/data';
import { Gantt } from 'flowact/svelte';
import { minuteFromCivil, WorkCalendar } from 'flowact/scheduling';
import { mount } from 'svelte';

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

const store = createStore<Task>({
  getId: (task) => task.id,
  records: [
    { id: 1, name: 'Draw the plan', start: at(2026, 3, 2), end: at(2026, 3, 6) },
    { id: 2, name: 'Build it', start: at(2026, 3, 9), end: at(2026, 3, 20) },
    { id: 3, name: 'Ship it', start: at(2026, 3, 23), end: at(2026, 3, 25) },
  ],
});

const target = document.getElementById('app') as HTMLElement;
target.style.height = '600px'; // the Gantt fills it

mount(Gantt, {
  target,
  props: {
    store,
    calendar,
    fields: { start: 'start', end: 'end', name: 'name' },
    columns: [{ id: 'name', header: 'Task', value: (task: Task) => task.name, width: 200 }],
  },
});
