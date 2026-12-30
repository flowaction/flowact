/** UI kit choices, React. StrictMode, so a double mount shows. */
import { Accordion, AccordionItem, Avatar, AvatarGroup, Button, Checkbox, CheckboxGroup, Collapsible, RadioGroup, Switch, TabNav, TabPanel, Tabs, Toggle, ToggleGroup } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, mountPage } from './ui-basics-setup.ts';
import { ALIGN, COUNT_WORDS, DAYS, MANY_TABS, MOON, PAGES, PEOPLE, QUESTIONS, SPEEDS, SUN, TABS, VIEWS, WORDS } from './ui-choices-setup.ts';

const Icon = ({ d }: { d: string }) => (
  <svg className="fs-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);

function Page() {
  const [news, setNews] = useState(false);
  const [mixed, setMixed] = useState(true);
  const [days, setDays] = useState<readonly string[]>(['mon']);
  const [speed, setSpeed] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [saving, setSaving] = useState(false);
  const [starred, setStarred] = useState(false);
  const [view, setView] = useState<readonly string[]>(['week']);
  const [tab, setTab] = useState<string | null>('inbox');
  const [page, setPage] = useState<string | null>('home');
  const [open, setOpen] = useState<readonly string[]>(['ship']);
  const [shown, setShown] = useState(false);

  return (
    <main className="ui-choices">
      <section id="checkbox">
        <h2>Checkbox</h2>
        <Checkbox label="Newsletter" description="Once a month" checked={news} onChange={(next) => (change('news', String(next)), setNews(next))} />
        <Checkbox label="Some files" indeterminate={mixed} defaultChecked={false} onChange={(next) => (change('files', String(next)), setMixed(false))} />
        <Checkbox label="Managed by your team" defaultChecked readOnly />
        <Checkbox label="Always on" defaultChecked disabled />
        <Checkbox label="Small" size="sm" defaultChecked />
        <Checkbox label="Wrong" aria-invalid="true" />
        <Checkbox>
          I accept the <a href="#terms">terms</a>
        </Checkbox>
        <Checkbox aria-label="No text beside it" id="bare" className="bare" />
        <Checkbox variant="card" label="Card" description="The whole box presses it" defaultChecked />
      </section>

      <section id="checkbox-group">
        <h2>CheckboxGroup</h2>
        <CheckboxGroup label="Working days" description="Choose any" items={DAYS} selectAll value={days} onChange={(next) => (change('days', next.join('+')), setDays(next))} />
        <CheckboxGroup label="Days off" items={DAYS} disabled defaultValue={['tue']} />
        <CheckboxGroup label="French days" items={DAYS.slice(0, 2)} selectAll messages={WORDS} size="sm" readOnly defaultValue={['tue']} />
      </section>

      <section id="radio">
        <h2>RadioGroup</h2>
        <RadioGroup label="Shipping speed" items={SPEEDS} value={speed} onChange={(next) => (change('speed', next), setSpeed(next))} />
        <RadioGroup label="Across" items={DAYS} orientation="horizontal" defaultValue="tue" size="sm" />
        <RadioGroup label="Read only" items={DAYS} orientation="horizontal" defaultValue="mon" readOnly />
        <RadioGroup label="All off" items={DAYS} orientation="horizontal" defaultValue="mon" disabled />
        <RadioGroup aria-label="Speed cards" variant="card" items={SPEEDS} defaultValue="express" className="ui-wide" />
      </section>

      <section id="switch">
        <h2>Switch</h2>
        <Switch label="Dark mode" description="With icons of its own" icons={{ on: MOON, off: SUN }} checked={dark} onChange={(next) => (change('dark', String(next)), setDark(next))} />
        <Switch label="Marks" icons defaultChecked />
        <Switch label="Backups" loading={saving} defaultChecked={false} onChange={() => setSaving(true)} />
        <Switch label="Locked on" defaultChecked readOnly />
        <Switch label="Off for you" disabled />
        <Switch label="Small switch" size="sm" defaultChecked />
        <Switch aria-label="Bare switch" />
        <Switch variant="card" label="Card switch" description="The whole box presses it" icons />
      </section>

      <form id="form" onSubmit={(event) => (event.preventDefault(), change('form', new URLSearchParams(new FormData(event.currentTarget) as never).toString()))}>
        <h2>In a form</h2>
        <Checkbox label="Terms" name="terms" required />
        <CheckboxGroup label="Form days" name="days" items={DAYS} defaultValue={['mon']} />
        <RadioGroup label="Form speed" name="speed" items={SPEEDS} />
        <Switch label="Updates" name="updates" value="yes" defaultChecked />
        <Button type="submit">Send</Button>
        <Button type="reset">Reset</Button>
      </form>

      <section id="toggle">
        <h2>Toggle</h2>
        <Toggle label="Star" pressed={starred} onChange={(next) => (change('star', String(next)), setStarred(next))}>
          <Icon d={SUN} />
        </Toggle>
        <Toggle variant="outline" size="sm" defaultPressed>
          Bold
        </Toggle>
        <Toggle size="lg" disabled>
          Off
        </Toggle>
        <ToggleGroup label="View" items={VIEWS} value={view} emptiable={false} variant="segmented" onChange={(next) => (change('view', next.join('+')), setView(next))} />
        <ToggleGroup label="Alignment" items={ALIGN} iconOnly defaultValue={['start']} />
        <ToggleGroup label="Several" items={ALIGN} multiple spacing={2} size="sm" />
        <ToggleGroup label="Ghosts" items={VIEWS} variant="ghost" spacing={1} loop={false} />
        <ToggleGroup label="Down" items={VIEWS} orientation="vertical" />
        <ToggleGroup label="All off" items={VIEWS} disabled size="lg" />
      </section>

      <section id="tabs">
        <h2>Tabs</h2>
        <Tabs label="Mail" items={TABS} value={tab} onChange={(next) => (change('tab', next), setTab(next))} keepMounted>
          <TabPanel value="inbox">
            <input aria-label="Reply" placeholder="Stays when you leave" />
          </TabPanel>
          <TabPanel value="drafts">No drafts.</TabPanel>
          <TabPanel value="sent">Sent mail.</TabPanel>
        </Tabs>
        <Tabs label="Manual" items={TABS} activation="manual" variant="underline" loop={false}>
          {TABS.map((one) => (
            <TabPanel key={one.value} value={one.value}>{`${one.label} panel`}</TabPanel>
          ))}
        </Tabs>
        <Tabs label="Side" items={TABS} orientation="vertical" variant="underline" size="sm" defaultValue="drafts">
          {TABS.map((one) => (
            <TabPanel key={one.value} value={one.value}>{`${one.label} beside`}</TabPanel>
          ))}
        </Tabs>
        <div className="ui-narrow">
          <Tabs label="Weeks" items={MANY_TABS} variant="pill" defaultValue="w9">
            {MANY_TABS.map((one) => (
              <TabPanel key={one.value} value={one.value}>{`${one.label} plan`}</TabPanel>
            ))}
          </Tabs>
        </div>
        <TabNav label="Pages" items={PAGES} value={page} variant="underline" onNavigate={(next, event) => (event.preventDefault(), change('page', next), setPage(next))} />
      </section>

      <section id="accordion">
        <h2>Accordion</h2>
        <Accordion value={open} onChange={(next) => (change('open', next.join('+')), setOpen(next))} className="ui-wide">
          {QUESTIONS.map(({ text, ...one }) => (
            <AccordionItem key={one.value} {...one}>
              {text}
            </AccordionItem>
          ))}
        </Accordion>
        <Accordion multiple variant="box" headingLevel={4} icon="plus" iconPosition="start" defaultValue={['ship', 'return']} hiddenUntilFound>
          {QUESTIONS.map(({ text, ...one }) => (
            <AccordionItem key={one.value} {...one} label={`Box: ${one.label}`}>
              {text}
            </AccordionItem>
          ))}
        </Accordion>
        <Accordion variant="card" collapsible={false} keepMounted defaultValue={['ship']}>
          {QUESTIONS.map(({ text, ...one }) => (
            <AccordionItem key={one.value} {...one} label={`Card: ${one.label}`}>
              {text}
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <section id="collapsible">
        <h2>Collapsible</h2>
        <Collapsible label="Details" open={shown} onOpenChange={(next) => (change('details', String(next)), setShown(next))}>
          Two linen shirts.
        </Collapsible>
        <Collapsible label="Starts open" defaultOpen icon="plus" keepMounted>
          <input aria-label="Note" />
        </Collapsible>
        <Collapsible label="Cannot open" disabled iconPosition="start">
          Never seen.
        </Collapsible>
      </section>

      <section id="avatar">
        <h2>Avatar</h2>
        <div>
          {PEOPLE.map((one) => (
            <Avatar key={one.name} {...one} />
          ))}
        </div>
        <div>
          {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
            <Avatar key={size} name={`Size ${size}`} size={size} status="online" />
          ))}
          <Avatar name="Beside its name" decorative initials="BN" />
          <Avatar name="Sunny" delay={100}>
            <Icon d={SUN} />
          </Avatar>
        </div>
        <AvatarGroup label="Team" items={PEOPLE} max={3} />
        <AvatarGroup label="French team" items={PEOPLE} max={2} total={40} size="lg" messages={COUNT_WORDS} />
      </section>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
mountPage({ unmount: () => root.unmount() });
