<!-- The address decides how somebody signs in: by the door of the company, a link, or a password. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Field,
    Form,
    Input,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  /** Your server knows which company has a door of its own. */
  const DOORS: Readonly<Record<string, string>> = {
    'portoglass.example': 'Porto Glass',
    'city.example': 'City of Lisbon',
  };

  let email = $state('kenji@portoglass.example');
  let asked = $state(false);
  let way = $state<string>();
  const door = $derived(DOORS[email.split('@')[1]?.toLowerCase() ?? '']);
  const back = () => {
    asked = false;
    way = undefined;
  };
</script>

<Card style="max-inline-size: 400px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">Sign in</CardTitle>
    <CardDescription>
      {asked ? email : 'Start with your address at work.'}
    </CardDescription>
  </CardHeader>
  <CardContent>
    {#if !asked}
      <Form
        onSubmit={() => {
          asked = true;
        }}
      >
        <Stack gap={4}>
          <Field label="Email" required>
            <Input
              type="email"
              autocomplete="email"
              value={email}
              onChange={(next: string) => {
                email = next;
              }}
            />
          </Field>
          <Button type="submit" variant="primary">Next</Button>
        </Stack>
      </Form>
    {:else}
      <Stack gap={3}>
        {#if way}
          <Text role="status">{way}</Text>
        {:else if door}
          <Text>{door} signs its people in by itself.</Text>
          <Button
            variant="primary"
            onPress={() => {
              way = `On to the door of ${door}`;
            }}
          >
            Go on with {door}
          </Button>
        {:else}
          <Button
            variant="primary"
            onPress={() => {
              way = 'Look at your mail';
            }}
          >
            Send me a link
          </Button>
          <Button
            onPress={() => {
              way = 'Now your password';
            }}
          >
            Use my password
          </Button>
        {/if}
        <Button variant="ghost" onPress={back}>Another address</Button>
      </Stack>
    {/if}
  </CardContent>
</Card>
