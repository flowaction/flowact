<!-- What you can do with an answer: copy it, ask for another, and say what was wrong. -->
<script lang="ts">
  import {
    Bubble,
    Button,
    Card,
    CardContent,
    CheckboxGroup,
    CopyButton,
    Message,
    MessageActions,
    MessageContent,
    MessageFooter,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const TEXTS = [
    'Move the lights to Monday. The glass is done on Thursday, and Friday stays free for a check.',
    'Keep the lights on Friday and let Ines start in the west bay, where the glass goes in first.',
  ];
  const WHY = ['Not true', 'Too long', 'Did not answer it'].map((value) => ({
    value,
    label: value,
  }));

  let at = $state(0);
  let said = $state<'good' | 'bad' | 'told'>();
  let why = $state.raw<readonly string[]>([]);
  const turn = (next: number) => {
    at = next;
    said = undefined;
    why = [];
  };
</script>

<Stack gap={4} style="max-inline-size: 600px; margin-inline: auto">
  <Message side="end">
    <MessageContent>
      <Bubble variant="primary">When should the lights go in?</Bubble>
    </MessageContent>
  </Message>
  <Message side="start">
    <MessageContent>
      <Bubble>{TEXTS[at]}</Bubble>
      <MessageFooter>
        <MessageActions style="flex-wrap: wrap">
          <CopyButton value={TEXTS[at]!} size="xs" />
          <Button size="xs" variant="ghost" onPress={() => turn(1 - at)}>
            Another answer
          </Button>
          <Text size="sm" tone="muted">{at + 1} of 2</Text>
          <Stack direction="row" gap={1}>
            <Button
              size="xs"
              variant={said === 'good' ? 'secondary' : 'ghost'}
              aria-pressed={said === 'good'}
              onPress={() => {
                said = said === 'good' ? undefined : 'good';
              }}
            >
              Good
            </Button>
            <Button
              size="xs"
              variant={said === 'bad' ? 'secondary' : 'ghost'}
              aria-pressed={said === 'bad'}
              onPress={() => {
                said = said === 'bad' ? undefined : 'bad';
              }}
            >
              Not good
            </Button>
          </Stack>
        </MessageActions>
      </MessageFooter>
    </MessageContent>
  </Message>
  {#if said === 'bad'}
    <Card>
      <CardContent>
        <Stack gap={3}>
          <CheckboxGroup
            label="What was wrong?"
            items={WHY}
            value={why}
            onChange={(next) => {
              why = next;
            }}
          />
          <Stack direction="row" gap={2} justify="end">
            <Button
              size="sm"
              variant="primary"
              disabled={!why.length}
              onPress={() => {
                said = 'told';
              }}
            >
              Send
            </Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  {/if}
  <Text role="status" size="sm" tone="muted">
    {said === 'told'
      ? 'Thank you. The next answers get better from this.'
      : said === 'good'
        ? 'Good to know.'
        : ''}
  </Text>
</Stack>
