<!-- Where you are, what the page is about, and what you can do here. -->
<script lang="ts">
  import {
    Badge,
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbList,
    Button,
    DropdownMenu,
    Heading,
    Link,
    Stack,
    Tabs,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const TABS = [
    { value: 'plan', label: 'Plan' },
    { value: 'files', label: 'Files', count: 5 },
    { value: 'people', label: 'People', count: 4 },
  ];
  const MORE = [
    { value: 'Copied', label: 'Make a copy' },
    { value: 'Exported', label: 'Export' },
    { type: 'separator' as const },
    { value: 'Archived', label: 'Archive', tone: 'danger' as const },
  ];

  let tab = $state('plan');
</script>

<Stack gap={4}>
  <Breadcrumb>
    <BreadcrumbList>
      <BreadcrumbItem><Link href="#projects">Projects</Link></BreadcrumbItem>
      <BreadcrumbItem><Link href="#lisbon">Lisbon</Link></BreadcrumbItem>
      <BreadcrumbItem>
        <span aria-current="page">Greenhouse retrofit</span>
      </BreadcrumbItem>
    </BreadcrumbList>
  </Breadcrumb>
  <Stack direction="row" gap={3} justify="between" align="center" wrap>
    <Stack gap={1}>
      <Stack direction="row" gap={2} align="center" wrap>
        <Heading as="h3" size={1}>Greenhouse retrofit</Heading>
        <Badge tone="success">On time</Badge>
      </Stack>
      <Text tone="muted">New glass and heating by February 5</Text>
    </Stack>
    <Stack direction="row" gap={2}>
      <DropdownMenu align="end" items={MORE} onSelect={(done) => void toast(done)}>
        {#snippet trigger(props)}
          <Button {...props}>More</Button>
        {/snippet}
      </DropdownMenu>
      <Button variant="primary" onPress={() => void toast.success('Link copied')}>
        Share
      </Button>
    </Stack>
  </Stack>
  <Tabs
    label="Project"
    items={TABS}
    value={tab}
    onChange={(next: string) => {
      tab = next;
    }}
    variant="underline"
  />
</Stack>
