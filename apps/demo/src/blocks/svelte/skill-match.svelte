<!-- Who can do this job: the people in order of what they know and when they are free. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Tag,
    Text,
  } from '@flowact/ui-svelte';

  const NEEDS = ['Glass', 'Heights', 'Crane'];
  const PEOPLE = [
    { name: 'Kenji Arai', knows: ['Glass', 'Heights', 'Crane'], free: 24 },
    { name: 'Ola Berg', knows: ['Heights', 'Crane', 'Wood'], free: 40 },
    { name: 'Lena Voss', knows: ['Glass', 'Heights'], free: 32 },
    { name: 'Ines Moreau', knows: ['Heights', 'Cables'], free: 40 },
  ];
  const HOURS = 24;

  let needs = $state.raw<readonly string[]>(NEEDS);
  let chosen = $state<string>();
  const fit = (one: (typeof PEOPLE)[number]) =>
    needs.filter((need) => one.knows.includes(need)).length * 2 +
    Math.min(one.free / HOURS, 1);
  const order = $derived([...PEOPLE].sort((a, b) => fit(b) - fit(a)));
</script>

<Stack gap={4} style="max-inline-size: 640px; margin-inline: auto">
  <Stack direction="row" gap={2} align="center" wrap>
    <Text weight="medium">Set the roof glass, {HOURS} hours. Needs</Text>
    {#each NEEDS as need (need)}
      <Tag
        label={need}
        selectable
        selected={needs.includes(need)}
        onChange={(on) => {
          needs = on ? [...needs, need] : needs.filter((one) => one !== need);
        }}
      />
    {/each}
  </Stack>
  <ItemList divided>
    {#each order as one, i (one.name)}
      {@const missing = needs.filter((need) => !one.knows.includes(need))}
      <li>
        <Item style="flex-wrap: wrap">
          <ItemMedia><Avatar name={one.name} decorative /></ItemMedia>
          <ItemContent style="flex: 1 1 200px">
            <ItemTitle>
              {one.name}{#if i === 0}
                <Badge size="sm" tone="success">Best fit</Badge>
              {/if}
            </ItemTitle>
            <ItemDescription>
              {missing.length
                ? `Does not know ${missing.join(' or ').toLowerCase()}`
                : 'Knows all of it'}, {one.free < HOURS
                ? `only ${one.free} hours free`
                : `${one.free} hours free`}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              size="sm"
              variant={chosen === one.name ? 'primary' : 'outline'}
              aria-pressed={chosen === one.name}
              aria-label={`${chosen === one.name ? 'Chosen' : 'Choose'}: ${one.name}`}
              onPress={() => {
                chosen = chosen === one.name ? undefined : one.name;
              }}
            >
              {chosen === one.name ? 'Chosen' : 'Choose'}
            </Button>
          </ItemActions>
        </Item>
      </li>
    {/each}
  </ItemList>
</Stack>
