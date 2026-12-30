// What the open date grid of a host's time editor shows, for the Grid, Kanban and Scheduler editor tests.

/**
 * The date grid of the focused dialog: the calendar `locale` and `calendar` resolve to, its title and day numbers next to
 * Intl's, the weekdays its rows start on (0 is Sunday), and its column names next to Intl's from that weekday.
 */
export const shownGrid = (tab, locale, calendar) =>
  tab.evaluate(
    ([locale, calendar]) => {
      const DAY = 86_400_000;
      const f = (o) => new Intl.DateTimeFormat(locale, { ...o, ...(calendar && { calendar }), timeZone: 'UTC' });
      const dialog = document.activeElement.closest('[role=dialog]');
      const focus = Number(document.activeElement.dataset.day) * DAY;
      const cells = [...dialog.querySelectorAll('td[data-day]')];
      const days = cells.map((td) => Number(td.dataset.day) * DAY);
      const starts = [...new Set(cells.map((td, i) => (new Date(days[i]).getUTCDay() - (td.cellIndex - 1) + 7) % 7))];
      const columns = [...dialog.querySelectorAll('thead th[aria-label]')].map((th) => th.getAttribute('aria-label'));
      // 2026-03-01 is a Sunday.
      const weekday = (d) => f({ weekday: 'long' }).format(Date.UTC(2026, 2, 1 + d));
      return {
        calendar: f({}).resolvedOptions().calendar,
        text: [dialog.querySelector('h2').textContent, cells.map((td) => td.textContent)],
        intl: [f({ year: 'numeric', month: 'long' }).format(focus), days.map((t) => f({ day: 'numeric' }).formatToParts(t).find((p) => p.type === 'day').value)],
        starts,
        columns,
        weekdays: columns.map((_, i) => weekday((starts[0] + i) % 7)),
      };
    },
    [locale, calendar],
  );

/** The host settings of a fixture URL: `dateGrid` and the `locale`, `calendarSystem` and `weekStart` it gives. */
export const HOSTS = [
  { search: '?dateGrid', locale: 'en-US', calendar: 'gregory' },
  { search: '?dateGrid&locale=fa-IR&hourCycle=h11&calendarSystem=persian', locale: 'fa-IR', calendar: 'persian' },
  { search: '?dateGrid&locale=en-GB&hourCycle=h23&calendarSystem=hebrew', locale: 'en-GB', calendar: 'hebrew' },
];
