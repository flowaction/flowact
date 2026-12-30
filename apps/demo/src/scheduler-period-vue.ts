/** Scheduler period mode, Vue: the vanilla period page's server and options through the Vue wrapper. */
import type { Scheduler as SchedulerEngine } from '@flowact/scheduler';
import { Scheduler } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { options, reconnect } from './scheduler-period-setup.ts';

const connection = shallowRef(options.connection);
const scheduler = ref<InstanceType<typeof Scheduler> | null>(null);

performance.mark('fs:render-start');
createApp({ setup: () => () => h(Scheduler, { ...options, connection: connection.value, ref: scheduler }) }).mount('#root');
performance.mark('fs:first-render');

const engine = (): SchedulerEngine | null | undefined => scheduler.value?.engine;
Object.defineProperty(window, 'scheduler', { get: engine, configurable: true });
Object.assign(window, { demo: { reconnect: () => void (connection.value = reconnect()) } });
