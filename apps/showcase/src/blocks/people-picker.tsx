/** Choose several people by name or by team, and see who is chosen. */
import { Checkbox, SearchInput, Stack, Tag, Text } from '@flowact/ui-react';
import { useState } from 'react';

const PEOPLE = [{ name: 'Hana Seo', team: 'Office' }, { name: 'Clara Mendes', team: 'Office' }, { name: 'Kenji Arai', team: 'Glass' }, { name: 'Mei Tanaka', team: 'Glass' }, { name: 'Ola Berg', team: 'Wood' }, { name: 'Lena Voss', team: 'Wood' }];
const TEAMS = [...new Set(PEOPLE.map(({ team }) => team))];

export default function PeoplePicker() {
  const [chosen, setChosen] = useState<readonly string[]>(['Hana Seo', 'Kenji Arai']);
  const [word, setWord] = useState('');
  const shown = PEOPLE.filter(({ name, team }) => `${name} ${team}`.toLowerCase().includes(word.trim().toLowerCase()));
  const put = (names: readonly string[], on: boolean) => setChosen(on ? [...new Set([...chosen, ...names])] : chosen.filter((name) => !names.includes(name)));
  return (
    <Stack gap={4} style={{ maxInlineSize: 480, marginInline: 'auto' }}>
      <Stack direction="row" gap={2} wrap role="group" aria-label="Chosen" style={{ minBlockSize: 28 }}>{chosen.length ? chosen.map((name) => <Tag key={name} label={name} removable onRemove={() => put([name], false)} />) : <Text tone="muted">Nobody yet</Text>}</Stack>
      <SearchInput aria-label="Find people" placeholder="Name or team" value={word} onChange={setWord} />
      {TEAMS.map((team) => {
        const names = shown.filter((one) => one.team === team).map(({ name }) => name);
        const on = names.filter((name) => chosen.includes(name)).length;
        return names.length > 0 && <Stack key={team} gap={2}><Checkbox label={`${team}, ${on} of ${names.length}`} checked={on === names.length} indeterminate={on > 0 && on < names.length} onChange={(next) => put(names, next)} /><Stack gap={2} style={{ paddingInlineStart: 26 }}>{names.map((name) => <Stack key={name} direction="row" gap={2} align="center"><Checkbox label={name} checked={chosen.includes(name)} onChange={(next) => put([name], next)} /></Stack>)}</Stack></Stack>;
      })}
      {!shown.length && <Text role="status" tone="muted">Nobody has that name.</Text>}
    </Stack>
  );
}
