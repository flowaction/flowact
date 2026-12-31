/** The first minutes in an app: four small steps, each checked before the next. */
import { Avatar, Button, Card, CardContent, ColorPicker, DataList, DataListItem, DataListLabel, DataListValue, Field, FieldGroup, Heading, Input, RadioGroup, Stack, Stepper, TagsInput, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const STEPS = [{ value: 'you', label: 'You' }, { value: 'team', label: 'Team' }, { value: 'look', label: 'Look' }, { value: 'done', label: 'Ready' }];
const WORK = [{ value: 'build', label: 'Building', description: 'Sites, crews, and deliveries' }, { value: 'make', label: 'Making', description: 'Machines, orders, and shifts' }, { value: 'write', label: 'Writing', description: 'Drafts, editors, and print days' }];

export function Onboarding() {
  const [at, setAt] = useState(0);
  const [name, setName] = useState('');
  const [team, setTeam] = useState('Greenhouse');
  const [work, setWork] = useState('build');
  const [mates, setMates] = useState<readonly string[]>(['hana@example.com']);
  const [color, setColor] = useState<string | null>('#1740c8');
  const [asked, setAsked] = useState(false);
  const wrong = asked && ((at === 0 && !name.trim() && 'Write your name, so your team knows you.') || (at === 1 && !team.trim() && 'Give the team a name.')) || undefined;
  const next = () => {
    if ((at === 0 && !name.trim()) || (at === 1 && !team.trim())) return setAsked(true);
    setAsked(false);
    if (at < 3) setAt(at + 1);
    else toast.success(`Welcome, ${name}`);
  };
  return (
    <div className="room middle">
      <div className="wizard">
        <Stepper label="Steps" items={STEPS} value={STEPS[at]!.value} clickable={false} />
        <Card><CardContent>
          {at === 0 && <><Heading as="h1" size={2}>Who are you?</Heading><Stack direction="row" gap={4} align="center"><Avatar name={name || '?'} size="lg" decorative /><Field label="Your name" error={wrong} className="grow"><Input value={name} onChange={setName} placeholder="Ruth Okafor" autoComplete="off" /></Field></Stack><RadioGroup label="What do you plan?" variant="card" items={WORK} value={work} onChange={setWork} /></>}
          {at === 1 && <><Heading as="h1" size={2}>Who is with you?</Heading><FieldGroup><Field label="Name of the team" error={wrong}><Input value={team} onChange={setTeam} autoComplete="off" /></Field><Field label="Invite by mail" description="Press Enter after each address."><TagsInput value={mates} onChange={setMates} /></Field></FieldGroup></>}
          {at === 2 && <><Heading as="h1" size={2}>Pick your color</Heading><Text tone="muted">Buttons and bars take it. You can change it any day.</Text><ColorPicker aria-label="Color" inline value={color} onChange={setColor} /></>}
          {at === 3 && <><Heading as="h1" size={2}>That is all, {name}</Heading><DataList divided>{[['Team', team], ['Plans', WORK.find((one) => one.value === work)!.label], ['Invited', mates.length ? mates.join(', ') : 'Nobody yet'], ['Color', color ?? 'As it comes']].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem>)}</DataList></>}
          <Stack direction="row" justify="between" gap={2}><Button variant="ghost" disabled={at === 0} onPress={() => (setAsked(false), setAt(at - 1))}>Back</Button><Button variant="primary" onPress={next}>{at < 3 ? 'Next' : 'Open the first plan'}</Button></Stack>
        </CardContent></Card>
      </div>
    </div>
  );
}
