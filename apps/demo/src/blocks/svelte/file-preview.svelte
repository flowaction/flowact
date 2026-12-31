<!-- Files one after another, large, with what is known about each. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Carousel,
    Heading,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const FILES = [
    { name: 'Roof, east side', size: '2.4 MB', who: 'Hana Seo', hue: 210, pages: 3 },
    { name: 'West bay', size: '4.1 MB', who: 'Kenji Arai', hue: 150, pages: 1 },
    { name: 'Permit 4410', size: '0.8 MB', who: 'City of Lisbon', hue: 30, pages: 2 },
  ];

  let at = $state(1);
  let seen = $state.raw<readonly number[]>([]);
  const { name, size, who, pages } = $derived(FILES[at - 1]!);
</script>

<Stack gap={3} style="max-inline-size: 640px; margin-inline: auto">
  <Stack direction="row" gap={2} align="center" wrap>
    <Stack gap={0} style="margin-inline-end: auto">
      <Heading as="h3" size={4}>{name}</Heading>
      <Text size="sm" tone="muted">{size}, from {who}</Text>
    </Stack>
    {#if seen.includes(at)}
      <Badge tone="success">Checked</Badge>
    {/if}
    <Button size="sm" onPress={() => void toast(`${name} is on its way`)}>
      Download
    </Button>
    <Button
      size="sm"
      variant="primary"
      onPress={() => {
        seen = seen.includes(at) ? seen.filter((one) => one !== at) : [...seen, at];
      }}
    >
      {seen.includes(at) ? 'Look again' : 'It is right'}
    </Button>
  </Stack>
  <Carousel
    label="Files"
    items={FILES}
    itemLabel={(one) => one.name}
    page={at}
    onPageChange={(next: number) => {
      at = next;
    }}
    dots
  >
    {#snippet children(one)}
      <div
        role="img"
        aria-label={`Picture of ${one.name}`}
        style="display: grid; place-items: center; block-size: 260px; border-radius: 8px; background: linear-gradient(160deg, hsl({one.hue} 45% 78%), hsl({one.hue} 40% 52%))"
      >
        <svg
          width="120"
          height="120"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#fff"
          stroke-width="0.8"
          aria-hidden="true"
        >
          <path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6M5 9h14M12 4v10" />
        </svg>
      </div>
    {/snippet}
  </Carousel>
  <Text role="status" size="sm" tone="muted">
    File {at} of {FILES.length}, {pages}
    {pages === 1 ? 'page' : 'pages'}, {seen.length} checked
  </Text>
</Stack>
