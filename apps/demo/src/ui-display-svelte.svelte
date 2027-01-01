<!-- UI kit display components, Svelte: the sections of ui-display-react.tsx. -->
<script lang="ts">
  import { Avatar, Button, Carousel, DataList, DataListItem, DataListLabel, DataListValue, EventTimeline, EventTimelineAside, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Icon, Image, Indicator, Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemHeader, ItemLink, ItemList, ItemMedia, ItemTitle, ProgressCircle, Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue, StepPanel, Stepper, Tag, TreeView, type TreeViewItem } from '@flowact/ui-svelte';
  import { change } from './ui-basics-setup.ts';
  import { BROKEN, EVENTS, FILES, FRENCH_SLIDES, fetchChildren, PAGES, PER_VIEW, PICTURE, REMOTE, SLIDES, STAR, STATES, STEPS, slideName, TAGS, withChildren } from './ui-display-setup.ts';

  let page = $state(1);
  let tags = $state<readonly string[]>(TAGS);
  let liked = $state(false);
  let picked = $state<readonly string[]>(['app']);
  let checked = $state<readonly string[]>(['button']);
  let remote = $state.raw<readonly TreeViewItem[]>(REMOTE);
  let current = $state('theme');
  let step = $state<string | null>('address');
</script>

<main class="ui-display">
  <section id="carousel">
    <h2>Carousel</h2>
    <Carousel label="Places" items={SLIDES} itemLabel={slideName} page={page} onPageChange={(next) => (change('page', String(next)), (page = next))}>{#snippet children(item)}<div class="ui-slide">{item}</div>{/snippet}</Carousel>
    <Carousel label="Several" items={SLIDES} perView={PER_VIEW} step="auto" gap={2} arrows="outside" loop id="several">{#snippet children(item)}<div class="ui-slide">{item}</div>{/snippet}</Carousel>
    <Carousel label="Slide show" items={SLIDES} autoplay loop interval={2000} dots={false}>{#snippet children(item)}<div class="ui-slide">{item}</div>{/snippet}</Carousel>
    <Carousel label="Centered" items={SLIDES} perView={2} align="center" defaultPage={2} arrows="none" drag={false} messages={FRENCH_SLIDES}>{#snippet children(item)}<div class="ui-slide">{item}</div>{/snippet}</Carousel>
    <Carousel label="Upright" items={SLIDES} orientation="vertical" class="ui-short">{#snippet children(item)}<div class="ui-slide">{item}</div>{/snippet}</Carousel>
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
      {#each ['Ada Lovelace', 'Alan Turing'] as name (name)}
        <li>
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
      {/each}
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
    <div class="ui-row">
      <Tag label="Plain" />
      <Tag label="Primary" tone="primary" />
      <Tag label="Success" tone="success" size="lg" icon={STAR} />
      <Tag label="Warning" tone="warning" variant="outline" size="sm" />
      <Tag label="Danger" tone="danger" variant="solid" />
    </div>
    <div class="ui-row">
      {#each tags as tag (tag)}
        <Tag label={tag} tone="info" removable onRemove={() => (change('remove', tag), (tags = tags.filter((one) => one !== tag)))} />
      {/each}
      <Tag label="Kept" removable disabled messages={{ remove: (label) => `Enlever ${label}` }} />
    </div>
    <div class="ui-row">
      <Tag label="Liked" selectable selected={liked} onChange={(next) => (change('liked', String(next)), (liked = next))} />
      <Tag label="Starred" selectable defaultSelected icon={STAR} />
      <Tag label="Locked" selectable disabled />
    </div>
  </section>

  <section id="image">
    <h2>Image</h2>
    <div class="ui-pictures">
      <Image src={PICTURE} alt="Hills" ratio="16/9" />
      <Image src={PICTURE} alt="Hills in a circle" ratio="1/1" shape="circle" loading="lazy" />
      <Image src={PICTURE} alt="Whole hills" ratio="1/1" fit="contain" shape="square" />
      <Image src={BROKEN} alt="Lost picture" ratio="16/9" />
      <Image src={BROKEN} alt="Second try" fallbackSrc={PICTURE} ratio="16/9" />
      <Image src={BROKEN} alt="Own words" ratio="16/9" >{#snippet placeholder()}<b>Wait</b>{/snippet}{#snippet fallback()}<b>No picture</b>{/snippet}</Image>
    </div>
  </section>

  <section id="indicator">
    <h2>Indicator</h2>
    <div class="ui-row">
      <Indicator label="3 unread messages" count={3}>
        <span class="ui-square"></span>
      </Indicator>
      <Indicator label="120 updates" count={120} tone="primary" position="top-start">
        <span class="ui-square"></span>
      </Indicator>
      <Indicator label="Ten or more" count={12} max={9} size="sm" tone="info" position="bottom-start">
        <span class="ui-square"></span>
      </Indicator>
      <Indicator label="Online" tone="success" shape="circle" position="bottom-end">
        <Avatar name="Ada Lovelace" size="lg" />
      </Indicator>
      <Indicator label="Nothing new" count={0} showZero tone="warning">
        <span class="ui-square"></span>
      </Indicator>
      <Indicator label="Never read" count={0}>
        <span class="ui-square"></span>
      </Indicator>
      <Indicator label="Never read either" visible={false}>
        <span class="ui-square"></span>
      </Indicator>
      <Indicator label="New feature" count="New">
        <span class="ui-square"></span>
      </Indicator>
    </div>
  </section>

  <section id="progress-circle">
    <h2>ProgressCircle</h2>
    <div class="ui-row">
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
    {#each ['horizontal', 'vertical'] as const as orientation (orientation)}
      <DataList orientation={orientation} divided={orientation === 'horizontal'} size={orientation === 'vertical' ? 'sm' : 'md'}>
        <DataListItem>
          <DataListLabel>Order</DataListLabel>
          <DataListValue>2041</DataListValue>
        </DataListItem>
        <DataListItem>
          <DataListLabel>Delivery address</DataListLabel>
          <DataListValue>12 Harbor Street</DataListValue>
        </DataListItem>
      </DataList>
    {/each}
  </section>

  <section id="stat">
    <h2>Stat</h2>
    <div class="ui-row">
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
      {#each EVENTS as event, index (event.title)}
        <EventTimelineItem tone={event.tone}>
          {#if index === 1}<EventTimelineMarker>!</EventTimelineMarker>{:else}<EventTimelineMarker />{/if}
          <EventTimelineContent>
            <EventTimelineTitle>{event.title}</EventTimelineTitle>
            <EventTimelineTime datetime={event.at}>{event.time}</EventTimelineTime>
            <EventTimelineDescription>{event.text}</EventTimelineDescription>
          </EventTimelineContent>
        </EventTimelineItem>
      {/each}
    </EventTimeline>
    {#each ['start', 'end', 'alternate'] as const as align (align)}
      <EventTimeline align={align} orientation={align === 'start' ? 'horizontal' : 'vertical'} aria-label={`Activity ${align}`}>
        {#each EVENTS as event (event.title)}
          <EventTimelineItem>
            <EventTimelineAside>
              <EventTimelineTime datetime={event.at}>{event.time}</EventTimelineTime>
            </EventTimelineAside>
            <EventTimelineMarker />
            <EventTimelineContent>
              <EventTimelineTitle>{event.title}</EventTimelineTitle>
            </EventTimelineContent>
          </EventTimelineItem>
        {/each}
      </EventTimeline>
    {/each}
  </section>

  <section id="tree">
    <h2>TreeView</h2>
    <TreeView label="Files" items={FILES} value={picked} defaultExpanded={['src']} onChange={(next) => (change('picked', next.join('+')), (picked = next))} lines />
    <TreeView label="Several files" items={FILES} selection="multiple" expandOnPress={false} defaultValue={['docs']} size="sm" onChange={(next) => change('several', next.join('+'))} />
    <TreeView label="Checked files" items={FILES} selection="none" checkable checked={checked} onCheckedChange={(next) => (change('checked', next.join('+')), (checked = next))} defaultExpanded={['src', 'parts']} />
    <TreeView label="Remote" items={remote} loadChildren={async (value) => { const children = await fetchChildren(value); remote = withChildren(remote as never, value, children); }} />
    <TreeView label="Pages" items={PAGES} selection="none" current={current} onAction={(value, event) => (event?.preventDefault(), change('go', value), (current = value))} />
    <TreeView label="Off" items={FILES} disabled />
  </section>

  <form id="tree-form" onsubmit={(event) => (event.preventDefault(), change('form', new URLSearchParams(new FormData(event.currentTarget) as never).toString()))}>
    <h2>TreeView in a form</h2>
    <TreeView label="Form files" name="files" items={FILES} selection="none" checkable checkStrategy="trunk" defaultChecked={['docs']} />
    <TreeView label="Form file" name="file" items={FILES} />
    <div class="ui-row">
      <Button type="submit">Send</Button>
      <Button type="reset">Reset</Button>
    </div>
  </form>

  <section id="stepper" class="ui-full">
    <h2>Stepper</h2>
    <Stepper label="Checkout" items={STEPS} value={step} onChange={(next) => (change('step', next), (step = next))} controls>
      {#each STEPS as one (one.value)}
        <StepPanel value={one.value}>
          {one.label} content
        </StepPanel>
      {/each}
    </Stepper>
    <Stepper label="Release" items={STATES} defaultValue="pack" linear={false} labelPlacement="bottom" />
    <Stepper label="Progress only" items={STEPS} defaultValue="gift" clickable={false} size="sm" />
    <Stepper label="Setup" items={STEPS} orientation="vertical" size="lg" loop={false} keepMounted controls messages={{ previous: 'Retour', next: 'Suite', optional: 'Au choix', completed: 'Fini' }}>
      {#each STEPS as one (one.value)}
        <StepPanel value={one.value}>
          <input aria-label={`${one.label} note`} />
        </StepPanel>
      {/each}
    </Stepper>
  </section>
</main>
