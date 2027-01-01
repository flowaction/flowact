<!-- An answer with a number at every claim. The number opens the place it comes from. -->
<script lang="ts">
  import {
    Badge,
    Bubble,
    Button,
    Card,
    CardContent,
    CopyButton,
    Item,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Message,
    MessageContent,
    Popover,
    Stack,
    Text,
    toast,
    ToggleGroup,
  } from '@flowact/ui-svelte';

  const SOURCES = [
    {
      title: 'Offer Porto.pdf, page 2',
      text: 'Delivery on Monday is possible for a further 180 euros.',
    },
    { title: 'Plan, Install the glass', text: 'January 21 to January 28, Kenji Arai.' },
    { title: 'Crane booking 118', text: 'Thursday, 08:00 to 13:00.' },
  ];
  const ANSWER: readonly (readonly [string, number])[] = [
    ['Yes. Porto can send the glass on Monday for 180 euros more', 0],
    ['Kenji is free from January 21, so the work can start two days earlier', 1],
    ['The crane is only booked for Thursday, and someone has to move it', 2],
  ];
  const HELPED = [
    { value: 'yes', label: 'It helped' },
    { value: 'no', label: 'It did not' },
  ];

  let helped = $state.raw<readonly string[]>([]);
</script>

<Card style="max-inline-size: 620px; margin-inline: auto">
  <CardContent>
    <Stack gap={4}>
      <Message side="end">
        <MessageContent>
          <Bubble variant="primary">Can we start with the glass earlier?</Bubble>
        </MessageContent>
      </Message>
      <Text as="div" style="line-height: 1.8">
        {#each ANSWER as [text, i] (i)}
          <span>
            {text}{' '}<Popover title={SOURCES[i]!.title} arrow>
              {#snippet trigger(props)}
                <Button
                  size="xs"
                  variant="outline"
                  aria-label={`${i + 1}, source: ${SOURCES[i]!.title}`}
                  {...props}
                >
                  {i + 1}
                </Button>
              {/snippet}
              <Text style="max-inline-size: 260px">{SOURCES[i]!.text}</Text>
            </Popover>.{' '}
          </span>
        {/each}
      </Text>
      <ItemList divided aria-label="Sources">
        {#each SOURCES as { title, text }, i (title)}
          <li>
            <Item size="xs">
              <ItemMedia><Badge size="sm">{i + 1}</Badge></ItemMedia>
              <ItemContent>
                <ItemTitle>{title}</ItemTitle>
                <ItemDescription>{text}</ItemDescription>
              </ItemContent>
            </Item>
          </li>
        {/each}
      </ItemList>
      <Stack direction="row" gap={2} align="center" wrap>
        <ToggleGroup
          label="Did it help?"
          size="sm"
          items={HELPED}
          value={helped}
          onChange={(next) => {
            helped = next;
            next.length && toast('Thank you. It makes the next answer better.');
          }}
          variant="outline"
        />
        <CopyButton
          size="sm"
          showLabel
          value={ANSWER.map(([text, i]) => `${text} [${i + 1}].`).join(' ')}
        />
      </Stack>
    </Stack>
  </CardContent>
</Card>
