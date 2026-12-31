<!-- Goals of a month as rings, and what is still missing. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    ProgressCircle,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const GOALS = [
    { name: 'New customers', now: 34, goal: 40 },
    { name: 'Visits', now: 118, goal: 110 },
    { name: 'Offers sent', now: 21, goal: 50 },
  ];

  let goals = $state.raw(GOALS);
</script>

<Columns columns={{ base: 1, sm: 3 }} gap={3}>
  {#each goals as { name, now, goal } (name)}
    {@const share = Math.round((now / goal) * 100)}
    <Column>
      <Card>
        <CardContent>
          <Stack gap={3} align="center">
            <Text weight="medium">{name}</Text>
            <ProgressCircle
              label={name}
              size="lg"
              value={Math.min(now, goal)}
              max={goal}
              showValue
              formatValue={() => `${share}%`}
              tone={share >= 100 ? 'success' : share < 50 ? 'danger' : 'primary'}
            />
            <Text size="sm" tone="muted">
              {now >= goal ? `${now} of ${goal}, done` : `${goal - now} to go`}
            </Text>
            <Stack direction="row" gap={2}>
              <Button
                size="sm"
                aria-label={`Lower the goal of ${name}`}
                disabled={goal <= 10}
                onPress={() => {
                  goals = goals.map((one) =>
                    one.name === name ? { ...one, goal: goal - 10 } : one
                  );
                }}
              >
                Lower
              </Button>
              <Button
                size="sm"
                aria-label={`Raise the goal of ${name}`}
                onPress={() => {
                  goals = goals.map((one) =>
                    one.name === name ? { ...one, goal: goal + 10 } : one
                  );
                }}
              >
                Raise
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Column>
  {/each}
</Columns>
