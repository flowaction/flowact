/** UI kit display components, React. StrictMode, so a double mount shows. */
import {
  Avatar, Button, Carousel, DataList, DataListItem, DataListLabel, DataListValue, EventTimeline, EventTimelineAside, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle,
  Icon, Image, Indicator, Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemHeader, ItemLink, ItemList, ItemMedia, ItemTitle, ProgressCircle, Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue, StepPanel, Stepper, Tag, TreeView, type TreeViewItem,
} from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, mountPage } from './ui-basics-setup.ts';
import { BROKEN, EVENTS, FILES, FRENCH_SLIDES, fetchChildren, PAGES, PER_VIEW, PICTURE, REMOTE, SLIDES, STAR, STATES, STEPS, slideName, TAGS, withChildren } from './ui-display-setup.ts';

const slide = (item: string) => <div className="ui-slide">{item}</div>;

function Page() {
  const [page, setPage] = useState(1);
  const [tags, setTags] = useState<readonly string[]>(TAGS);
  const [liked, setLiked] = useState(false);
  const [picked, setPicked] = useState<readonly string[]>(['app']);
  const [checked, setChecked] = useState<readonly string[]>(['button']);
  const [remote, setRemote] = useState<readonly TreeViewItem[]>(REMOTE);
  const [current, setCurrent] = useState('theme');
  const [step, setStep] = useState<string | null>('address');

  return (
    <main className="ui-display">
      <section id="carousel">
        <h2>Carousel</h2>
        <Carousel label="Places" items={SLIDES} itemLabel={slideName} page={page} onPageChange={(next) => (change('page', String(next)), setPage(next))}>
          {slide}
        </Carousel>
        <Carousel label="Several" items={SLIDES} perView={PER_VIEW} step="auto" gap={2} arrows="outside" loop id="several">
          {slide}
        </Carousel>
        <Carousel label="Slide show" items={SLIDES} autoplay loop interval={2000} dots={false}>
          {slide}
        </Carousel>
        <Carousel label="Centered" items={SLIDES} perView={2} align="center" defaultPage={2} arrows="none" drag={false} messages={FRENCH_SLIDES}>
          {slide}
        </Carousel>
        <Carousel label="Upright" items={SLIDES} orientation="vertical" className="ui-short">
          {slide}
        </Carousel>
      </section>

      <section id="item">
        <h2>Item</h2>
        <Item variant="outline">
          <ItemHeader>Header</ItemHeader>
          <ItemMedia variant="icon">
            <Icon>
              <svg viewBox="0 0 24 24">
                <path d={STAR} />
              </svg>
            </Icon>
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Two-factor sign in</ItemTitle>
            <ItemDescription>Ask for a code on every new device.</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button size="sm" onPress={() => change('item', 'enable')}>
              Enable
            </Button>
          </ItemActions>
          <ItemFooter>Footer</ItemFooter>
        </Item>
        <Item variant="muted" size="sm">
          <ItemContent>
            <ItemTitle>Muted and small</ItemTitle>
          </ItemContent>
        </Item>
        <ItemList divided aria-label="People">
          {['Ada Lovelace', 'Alan Turing'].map((name) => (
            <li key={name}>
              <Item size="xs">
                <ItemMedia>
                  <Avatar name={name} decorative />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>
                    <ItemLink href="#people">{name}</ItemLink>
                  </ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Button size="xs" variant="ghost" onPress={() => change('invite', name)}>
                    Invite
                  </Button>
                </ItemActions>
              </Item>
            </li>
          ))}
        </ItemList>
        <ItemList aria-label="Pictures">
          <li>
            <Item variant="outline">
              <ItemMedia variant="image">
                <img src={PICTURE} alt="" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>With a picture</ItemTitle>
                <ItemDescription>In a plain list.</ItemDescription>
              </ItemContent>
            </Item>
          </li>
        </ItemList>
      </section>

      <section id="tag">
        <h2>Tag</h2>
        <div className="ui-row">
          <Tag label="Plain" />
          <Tag label="Primary" tone="primary" />
          <Tag label="Success" tone="success" size="lg" icon={STAR} />
          <Tag label="Warning" tone="warning" variant="outline" size="sm" />
          <Tag label="Danger" tone="danger" variant="solid" />
        </div>
        <div className="ui-row">
          {tags.map((tag) => (
            <Tag key={tag} label={tag} tone="info" removable onRemove={() => (change('remove', tag), setTags(tags.filter((one) => one !== tag)))} />
          ))}
          <Tag label="Kept" removable disabled messages={{ remove: (label) => `Enlever ${label}` }} />
        </div>
        <div className="ui-row">
          <Tag label="Liked" selectable selected={liked} onChange={(next) => (change('liked', String(next)), setLiked(next))} />
          <Tag label="Starred" selectable defaultSelected icon={STAR} />
          <Tag label="Locked" selectable disabled />
        </div>
      </section>

      <section id="image">
        <h2>Image</h2>
        <div className="ui-pictures">
          <Image src={PICTURE} alt="Hills" ratio="16/9" />
          <Image src={PICTURE} alt="Hills in a circle" ratio="1/1" shape="circle" loading="lazy" />
          <Image src={PICTURE} alt="Whole hills" ratio="1/1" fit="contain" shape="square" />
          <Image src={BROKEN} alt="Lost picture" ratio="16/9" />
          <Image src={BROKEN} alt="Second try" fallbackSrc={PICTURE} ratio="16/9" />
          <Image src={BROKEN} alt="Own words" ratio="16/9" placeholder={<b>Wait</b>} fallback={<b>No picture</b>} />
        </div>
      </section>

      <section id="indicator">
        <h2>Indicator</h2>
        <div className="ui-row">
          <Indicator label="3 unread messages" count={3}>
            <span className="ui-square" />
          </Indicator>
          <Indicator label="120 updates" count={120} tone="primary" position="top-start">
            <span className="ui-square" />
          </Indicator>
          <Indicator label="Ten or more" count={12} max={9} size="sm" tone="info" position="bottom-start">
            <span className="ui-square" />
          </Indicator>
          <Indicator label="Online" tone="success" shape="circle" position="bottom-end">
            <Avatar name="Ada Lovelace" size="lg" />
          </Indicator>
          <Indicator label="Nothing new" count={0} showZero tone="warning">
            <span className="ui-square" />
          </Indicator>
          <Indicator label="Never read" count={0}>
            <span className="ui-square" />
          </Indicator>
          <Indicator label="Never read either" visible={false}>
            <span className="ui-square" />
          </Indicator>
          <Indicator label="New feature" count="New">
            <span className="ui-square" />
          </Indicator>
        </div>
      </section>

      <section id="progress-circle">
        <h2>ProgressCircle</h2>
        <div className="ui-row">
          <ProgressCircle label="Upload" value={35} showValue />
          <ProgressCircle label="Disk" value={3} max={4} size="lg" tone="warning" showValue formatValue={(value, max) => `${value}/${max}`} />
          <ProgressCircle label="Score" value={92} size="xl" tone="success" thickness={6}>
            <span>A+</span>
          </ProgressCircle>
          <ProgressCircle label="Waiting" value={null} />
          <ProgressCircle label="Tiny" value={60} size="sm" tone="danger" />
          <ProgressCircle label="Own size" value={0} size={52} tone="info" />
        </div>
      </section>

      <section id="data-list">
        <h2>DataList</h2>
        {(['horizontal', 'vertical'] as const).map((orientation) => (
          <DataList key={orientation} orientation={orientation} divided={orientation === 'horizontal'} size={orientation === 'vertical' ? 'sm' : 'md'}>
            <DataListItem>
              <DataListLabel>Order</DataListLabel>
              <DataListValue>2041</DataListValue>
            </DataListItem>
            <DataListItem>
              <DataListLabel>Delivery address</DataListLabel>
              <DataListValue>12 Harbor Street</DataListValue>
            </DataListItem>
          </DataList>
        ))}
      </section>

      <section id="stat">
        <h2>Stat</h2>
        <div className="ui-row">
          <Stat>
            <StatLabel>Orders</StatLabel>
            <StatValue>1,204</StatValue>
            <StatChange direction="up" tone="success">
              +12%
            </StatChange>
            <StatDescription>Since last month</StatDescription>
          </Stat>
          <Stat size="lg">
            <StatLabel>Response time</StatLabel>
            <StatValue>
              84<StatUnit>ms</StatUnit>
            </StatValue>
            <StatChange direction="down" tone="danger">
              -4%
            </StatChange>
          </Stat>
          <Stat size="sm">
            <StatLabel>Open</StatLabel>
            <StatValue>7</StatValue>
          </Stat>
        </div>
      </section>

      <section id="event-timeline">
        <h2>EventTimeline</h2>
        <EventTimeline aria-label="Activity">
          {EVENTS.map((event, index) => (
            <EventTimelineItem key={event.title} tone={event.tone}>
              <EventTimelineMarker>{index === 1 ? '!' : undefined}</EventTimelineMarker>
              <EventTimelineContent>
                <EventTimelineTitle>{event.title}</EventTimelineTitle>
                <EventTimelineTime dateTime={event.at}>{event.time}</EventTimelineTime>
                <EventTimelineDescription>{event.text}</EventTimelineDescription>
              </EventTimelineContent>
            </EventTimelineItem>
          ))}
        </EventTimeline>
        {(['start', 'end', 'alternate'] as const).map((align) => (
          <EventTimeline key={align} align={align} orientation={align === 'start' ? 'horizontal' : 'vertical'} aria-label={`Activity ${align}`}>
            {EVENTS.map((event) => (
              <EventTimelineItem key={event.title}>
                <EventTimelineAside>
                  <EventTimelineTime dateTime={event.at}>{event.time}</EventTimelineTime>
                </EventTimelineAside>
                <EventTimelineMarker />
                <EventTimelineContent>
                  <EventTimelineTitle>{event.title}</EventTimelineTitle>
                </EventTimelineContent>
              </EventTimelineItem>
            ))}
          </EventTimeline>
        ))}
      </section>

      <section id="tree">
        <h2>TreeView</h2>
        <TreeView label="Files" items={FILES} value={picked} defaultExpanded={['src']} onChange={(next) => (change('picked', next.join('+')), setPicked(next))} lines />
        <TreeView label="Several files" items={FILES} selection="multiple" expandOnPress={false} defaultValue={['docs']} size="sm" onChange={(next) => change('several', next.join('+'))} />
        <TreeView label="Checked files" items={FILES} selection="none" checkable checked={checked} onCheckedChange={(next) => (change('checked', next.join('+')), setChecked(next))} defaultExpanded={['src', 'parts']} />
        <TreeView label="Remote" items={remote} loadChildren={async (value) => { const children = await fetchChildren(value); setRemote((now) => withChildren(now as never, value, children)); }} />
        <TreeView label="Pages" items={PAGES} selection="none" current={current} onAction={(value, event) => (event?.preventDefault(), change('go', value), setCurrent(value))} />
        <TreeView label="Off" items={FILES} disabled />
      </section>

      <form id="tree-form" onSubmit={(event) => (event.preventDefault(), change('form', new URLSearchParams(new FormData(event.currentTarget) as never).toString()))}>
        <h2>TreeView in a form</h2>
        <TreeView label="Form files" name="files" items={FILES} selection="none" checkable checkStrategy="trunk" defaultChecked={['docs']} />
        <TreeView label="Form file" name="file" items={FILES} />
        <div className="ui-row">
          <Button type="submit">Send</Button>
          <Button type="reset">Reset</Button>
        </div>
      </form>

      <section id="stepper" className="ui-full">
        <h2>Stepper</h2>
        <Stepper label="Checkout" items={STEPS} value={step} onChange={(next) => (change('step', next), setStep(next))} controls>
          {STEPS.map((one) => (
            <StepPanel key={one.value} value={one.value}>
              {one.label} content
            </StepPanel>
          ))}
        </Stepper>
        <Stepper label="Release" items={STATES} defaultValue="pack" linear={false} labelPlacement="bottom" />
        <Stepper label="Progress only" items={STEPS} defaultValue="gift" clickable={false} size="sm" />
        <Stepper label="Setup" items={STEPS} orientation="vertical" size="lg" loop={false} keepMounted controls messages={{ previous: 'Retour', next: 'Suite', optional: 'Au choix', completed: 'Fini' }}>
          {STEPS.map((one) => (
            <StepPanel key={one.value} value={one.value}>
              <input aria-label={`${one.label} note`} />
            </StepPanel>
          ))}
        </Stepper>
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
