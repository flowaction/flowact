import { Component, computed, signal } from '@angular/core';
import { Checkbox, SearchInput, Stack, Tag, Text } from '@flowact/ui-angular';

const PEOPLE = [
  { name: 'Hana Seo', team: 'Office' },
  { name: 'Clara Mendes', team: 'Office' },
  { name: 'Kenji Arai', team: 'Glass' },
  { name: 'Mei Tanaka', team: 'Glass' },
  { name: 'Ola Berg', team: 'Wood' },
  { name: 'Lena Voss', team: 'Wood' },
];
const TEAMS = [...new Set(PEOPLE.map(({ team }) => team))];

/** Choose several people by name or by team, and see who is chosen. */
@Component({
  selector: 'app-people-picker',
  imports: [Checkbox, SearchInput, Stack, Tag, Text],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 480px; margin-inline: auto">
      <div
        fsStack
        direction="row"
        [gap]="2"
        wrap
        role="group"
        aria-label="Chosen"
        style="min-block-size: 28px"
      >
        @if (chosen().length) {
          @for (name of chosen(); track name) {
            <fs-tag [label]="name" removable (remove)="put([name], false)" />
          }
        } @else {
          <p fsText tone="muted">Nobody yet</p>
        }
      </div>
      <fs-search-input
        placeholder="Name or team"
        [(value)]="word"
        [aria]="{ 'aria-label': 'Find people' }"
      />
      @for (team of TEAMS; track team) {
        @let names = namesOf(team);
        @let on = names.filter((name) => chosen().includes(name)).length;
        @if (names.length > 0) {
          <div fsStack [gap]="2">
            <fs-checkbox
              label="{{ team }}, {{ on }} of {{ names.length }}"
              [checked]="on === names.length"
              [indeterminate]="on > 0 && on < names.length"
              (checkedChange)="put(names, $event)"
            />
            <div fsStack [gap]="2" style="padding-inline-start: 26px">
              @for (name of names; track name) {
                <div fsStack direction="row" [gap]="2" align="center">
                  <fs-checkbox
                    [label]="name"
                    [checked]="chosen().includes(name)"
                    (checkedChange)="put([name], $event)"
                  />
                </div>
              }
            </div>
          </div>
        }
      }
      @if (!shown().length) {
        <p fsText role="status" tone="muted">Nobody has that name.</p>
      }
    </div>
  `,
})
export class PeoplePicker {
  protected readonly TEAMS = TEAMS;
  protected readonly chosen = signal<readonly string[]>(['Hana Seo', 'Kenji Arai']);
  protected readonly word = signal('');
  protected readonly shown = computed(() =>
    PEOPLE.filter(({ name, team }) =>
      `${name} ${team}`.toLowerCase().includes(this.word().trim().toLowerCase())
    )
  );
  protected readonly put = (names: readonly string[], on: boolean) => {
    this.chosen.set(
      on
        ? [...new Set([...this.chosen(), ...names])]
        : this.chosen().filter((name) => !names.includes(name))
    );
  };
  protected readonly namesOf = (team: string) =>
    this.shown()
      .filter((one) => one.team === team)
      .map(({ name }) => name);
}
