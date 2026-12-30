'use client';
/** Small cards of an everyday app, each made of the basic components and each one working. */
import { Avatar, Bubble, Button, Calendar, Field, Message, MessageAvatar, MessageContent, NumberInput, PromptInput, Rating, Slider, Stat, StatLabel, StatValue, Switch, TagsInput, Textarea, toast, ToggleGroup, type DateRange } from '@flowact/ui-react';
import { useState } from 'react';

const DAY = 86_400_000;
const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const nightsOf = (stay: DateRange | null) => (stay?.start && stay.end ? Math.round((Date.parse(stay.end) - Date.parse(stay.start)) / DAY) : 0);

export function Stay() {
  const [stay, setStay] = useState<DateRange | null>({ start: '2027-02-09', end: '2027-02-13' });
  const nights = nightsOf(stay);
  return (
    <>
      <Calendar aria-label="Nights of your stay" range={true} value={stay} onChange={(next: DateRange | null) => setStay(next)} weekStart={1} />
      <Button variant="primary" disabled={!nights} onPress={() => void toast.success(`${nights} nights are kept for you`)}>{nights ? `Book ${nights} ${nights === 1 ? 'night' : 'nights'} for ${euros.format(nights * 84)}` : 'Pick the last day'}</Button>
    </>
  );
}

export function Bill() {
  const [sum, setSum] = useState<number | null>(86);
  const [people, setPeople] = useState<number | null>(4);
  const [tip, setTip] = useState(10);
  return (
    <>
      <Field label="The bill, euros"><NumberInput value={sum} min={0} onChange={setSum} /></Field>
      <Field label="People"><NumberInput value={people} min={1} onChange={setPeople} /></Field>
      <Field label="Tip"><Slider value={tip} max={25} valueLabel="text" format={(value) => `${value}%`} onChange={(next) => setTip(Number(next))} /></Field>
      <Stat><StatLabel>Each one pays</StatLabel><StatValue>{euros.format(((sum ?? 0) * (1 + tip / 100)) / Math.max(1, people ?? 1))}</StatValue></Stat>
    </>
  );
}

const SCENES = [{ value: 'home', label: 'Home' }, { value: 'away', label: 'Away' }, { value: 'night', label: 'Night' }];
const ROOM: Record<string, { warm: number; light: boolean; music: boolean; blinds: boolean }> = {
  home: { warm: 21, light: true, music: true, blinds: false }, away: { warm: 16, light: false, music: false, blinds: true }, night: { warm: 18, light: false, music: false, blinds: true },
};
export function Room() {
  const [scene, setScene] = useState('home');
  const [room, setRoom] = useState(ROOM.home!);
  const pick = (next: string) => (setScene(next), setRoom(ROOM[next]!));
  return (
    <>
      <ToggleGroup label="Scene" items={SCENES} value={[scene]} onChange={([next]) => next && pick(next)} variant="segmented" emptiable={false} />
      <Field label="Warmth"><Slider value={room.warm} min={14} max={26} valueLabel="text" format={(value) => `${value} °C`} onChange={(warm) => setRoom({ ...room, warm: Number(warm) })} /></Field>
      <Switch label="Lights" checked={room.light} onChange={(light) => setRoom({ ...room, light })} />
      <Switch label="Music" checked={room.music} onChange={(music) => setRoom({ ...room, music })} />
      <Switch label="Blinds down" checked={room.blinds} onChange={(blinds) => setRoom({ ...room, blinds })} />
    </>
  );
}

const ANSWERS = ['Seven works. Shall I book the corner table?', 'Done. I also told them about the nuts.', 'See you there.'];
export function Chat() {
  const [lines, setLines] = useState([{ mine: false, text: 'Dinner on Friday, the four of us?' }, { mine: true, text: 'Yes, but not before seven.' }, { mine: false, text: ANSWERS[0]! }]);
  const send = (said: string) => {
    setLines((all) => [...all, { mine: true, text: said }]);
    setTimeout(() => setLines((all) => [...all, { mine: false, text: ANSWERS[1 + (all.filter((line) => !line.mine).length % 2)]! }]), 900);
  };
  return (
    <>
      <div className="card-chat" role="log" aria-label="Messages" tabIndex={0}>
        {lines.slice(-4).map((line, i) => (
          <Message key={lines.length - i} side={line.mine ? 'end' : 'start'}>
            {!line.mine && <MessageAvatar><Avatar name="Mina Kang" size="sm" /></MessageAvatar>}
            <MessageContent><Bubble>{line.text}</Bubble></MessageContent>
          </Message>
        ))}
      </div>
      <PromptInput label="Message" placeholder="Write to Mina" maxRows={3} onSubmit={({ text }) => send(text)} />
    </>
  );
}

export function Review() {
  const [stars, setStars] = useState<number | null>(4);
  return (
    <>
      <Rating aria-label="Stars" value={stars} onChange={setStars} />
      <Field label="What was good"><TagsInput defaultValue={['quiet', 'close to the sea']} /></Field>
      <Field label="Tell others" count><Textarea rows={3} maxLength={160} defaultValue="We woke up to boats." /></Field>
      <Button onPress={() => void toast.success(`Thank you for ${stars ?? 0} stars`)}>Send the review</Button>
    </>
  );
}
