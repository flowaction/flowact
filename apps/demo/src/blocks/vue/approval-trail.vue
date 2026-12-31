<!-- Who has to say yes, in which order, and where it waits now. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EventTimeline,
  EventTimelineContent,
  EventTimelineDescription,
  EventTimelineItem,
  EventTimelineMarker,
  EventTimelineTitle,
  Field,
  Form,
  Input,
  Stack,
} from '@flowact/ui-vue';

interface Say {
  readonly who: string;
  readonly role: string;
  readonly said?: 'yes' | 'no';
  readonly when?: string;
  readonly why?: string;
}
const FIRST: readonly Say[] = [
  { who: 'Ola Berg', role: 'Asked for it', said: 'yes', when: 'Monday, 09:10' },
  { who: 'Hana Seo', role: 'Site lead', said: 'yes', when: 'Monday, 11:42' },
  { who: 'You', role: 'Costs' },
  { who: 'Clara Mendes', role: 'Customer' },
];

const list = shallowRef(FIRST);
const at = computed(() => list.value.findIndex(({ said }) => said !== 'yes'));
const here = computed(() => list.value[at.value]);
const stopped = computed(() => here.value?.said === 'no');
const say = (said: 'yes' | 'no', why?: string) => {
  list.value = list.value.map((one, i) =>
    i === at.value ? { ...one, said, when: 'Now', ...(why && { why }) } : one
  );
};
</script>

<template>
  <Card style="max-inline-size: 560px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">A crane for two days, €950</CardTitle>
      <CardDescription role="status">
        {{
          stopped
            ? 'Stopped'
            : here
              ? `Waits for ${here.who === 'You' ? 'you' : here.who}`
              : 'Everyone said yes'
        }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="4">
        <EventTimeline aria-label="Answers">
          <EventTimelineItem
            v-for="({ who, role, said, when, why }, i) in list"
            :key="who"
            :tone="
              said
                ? said === 'yes'
                  ? ('success' as const)
                  : ('danger' as const)
                : undefined
            "
          >
            <EventTimelineMarker />
            <EventTimelineContent>
              <EventTimelineTitle>{{ who }}</EventTimelineTitle>
              <EventTimelineDescription>
                {{ role
                }}{{
                  said
                    ? `, ${said === 'yes' ? 'yes' : 'no'}: ${when}`
                    : i === at
                      ? ', has it now'
                      : ', after that'
                }}{{ why ? `. ${why}` : '' }}
              </EventTimelineDescription>
            </EventTimelineContent>
          </EventTimelineItem>
        </EventTimeline>
        <Form
          v-if="here?.who === 'You' && !here.said"
          @submit="({ why }) => say('no', String(why))"
        >
          <Stack :gap="3">
            <Field
              label="Why not?"
              name="why"
              required
              description="Only when you say no"
            >
              <Input />
            </Field>
            <Stack direction="row" :gap="2" justify="end">
              <Button type="submit">Say no</Button>
              <Button variant="primary" @press="say('yes')">Say yes</Button>
            </Stack>
          </Stack>
        </Form>
        <Button v-else variant="ghost" @press="list = FIRST">
          Take my answer back
        </Button>
      </Stack>
    </CardContent>
  </Card>
</template>
