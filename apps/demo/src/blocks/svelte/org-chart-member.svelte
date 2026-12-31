<script lang="ts">
  import { Avatar, Button, Card, CardContent, Stack, Text } from '@flowact/ui-svelte';
  import Member from './org-chart-member.svelte';

  interface Person {
    readonly name: string;
    readonly role: string;
    readonly team?: readonly Person[];
  }
  const count = (one: Person): number =>
    (one.team ?? []).reduce((sum, each) => sum + 1 + count(each), 0);
  const has = (one: Person, word: string): boolean =>
    one.name.toLowerCase().includes(word) ||
    !!one.team?.some((each) => has(each, word));
  interface Look {
    readonly one: Person;
    readonly look: string;
    readonly shut: readonly string[];
    readonly onFold: (name: string) => void;
  }

  let { one, look, shut, onFold }: Look = $props();
  const open = $derived(
    look ? one.team?.some((each) => has(each, look)) : !shut.includes(one.name)
  );
  const hit = $derived(!!look && one.name.toLowerCase().includes(look));
</script>

<li style="display: grid; gap: 10px; justify-items: center; align-content: start">
  <Card style="inline-size: 168px; outline: {hit ? '2px solid var(--fs-primary)' : ''}">
    <CardContent>
      <Stack gap={2} align="center">
        <Avatar name={one.name} size="sm" decorative />
        <Stack gap={0} align="center">
          <Text weight="medium">{one.name}</Text>
          <Text size="sm" tone="muted">{one.role}</Text>
        </Stack>
        {#if one.team}
          <Button
            size="xs"
            variant="ghost"
            disabled={!!look}
            aria-expanded={!!open}
            aria-label={`${count(one)} ${count(one) === 1 ? 'person works' : 'people work'} for ${one.name}`}
            onPress={() => onFold(one.name)}
          >
            {count(one)}
            {count(one) === 1 ? 'person' : 'people'}
          </Button>
        {/if}
      </Stack>
    </CardContent>
  </Card>
  {#if one.team && open}
    <div style="inline-size: 1px; block-size: 12px; background: var(--fs-border)"></div>
    <ul
      style="display: flex; gap: 16px; margin: 0; padding: 14px 0 0; list-style: none; border-block-start: 1px solid var(--fs-border)"
    >
      {#each one.team as each (each.name)}
        <Member one={each} {look} {shut} {onFold} />
      {/each}
    </ul>
  {/if}
</li>
