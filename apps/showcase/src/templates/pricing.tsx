/** Three offers side by side, by month or by year, and the questions people ask before they pick. */
import { Accordion, AccordionItem, Badge, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Heading, Slider, Stack, Text, toast, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';
import { euro } from './goods.tsx';

const PLANS = [
  { name: 'Workshop', text: 'For one team and its first plans', price: 9, has: ['Five projects', 'Files up to 1 GB', 'Answers by mail'] },
  { name: 'Site', text: 'For a crew that shares its people', price: 19, has: ['Projects without a limit', 'Files up to 50 GB', 'Load of every team', 'Answers on the same day'] },
  { name: 'Company', text: 'For many sites under one roof', price: 34, has: ['Everything in Site', 'Your own sign-in', 'A history of every change', 'A person who knows you'] },
];
const TIMES = [{ value: 'month', label: 'By month' }, { value: 'year', label: 'By year' }];

export function Pricing() {
  const [time, setTime] = useState('month');
  const [people, setPeople] = useState(12);
  const fits = people <= 5 ? 'Workshop' : people <= 40 ? 'Site' : 'Company';
  return (
    <div className="room pricing">
      <header><Heading as="h1" size={1}>Pay for the people who plan</Heading><Text size="lg" tone="muted">Everyone else reads for free.</Text>
        <ToggleGroup label="Pay" variant="segmented" items={TIMES} value={[time]} onChange={([next]) => next && setTime(next)} emptiable={false} />
        <div className="pricing-people"><Slider aria-label="People who plan" min={1} max={80} value={people} onChange={setPeople} /><Text>{people === 1 ? '1 person' : `${people} people`}</Text></div>
      </header>
      <ul className="offers">
        {PLANS.map(({ name, text, price, has }) => {
          const one = time === 'year' ? price * 0.8 : price;
          return (
            <li key={name}><Card data-fits={name === fits || undefined}>
              <CardHeader><CardTitle>{name}</CardTitle><CardDescription>{text}</CardDescription></CardHeader>
              <CardContent>
                <Stack direction="row" gap={2} align="baseline"><Heading as="h2" size={1}>{euro(Math.round(one * people))}</Heading><Text tone="muted">a month</Text></Stack>
                <ul>{has.map((line) => <li key={line}>{line}</li>)}</ul>
              </CardContent>
              <CardFooter><Button variant={name === fits ? 'primary' : 'outline'} onPress={() => void toast(`${name} for ${people}. This is an example, nothing is bought.`)}>Take {name}</Button>{name === fits && <Badge tone="success">Fits {people}</Badge>}</CardFooter>
            </Card></li>
          );
        })}
      </ul>
      <section aria-label="Questions"><Accordion><AccordionItem value="stop" label="Can I stop?">Any day. The month you paid for stays yours.</AccordionItem><AccordionItem value="move" label="Can I move to another offer?">Yes, and the days you have left are counted.</AccordionItem></Accordion></section>
    </div>
  );
}
