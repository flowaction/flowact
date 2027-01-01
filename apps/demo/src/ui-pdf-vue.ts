/** A PDF in the page, Vue. */
import { createApp, h } from 'vue';
// @ts-expect-error tsc does not read .vue files.
import PdfViewer from './outside/PdfViewer.vue';
import { mountPage } from './ui-basics-setup.ts';
import { plan, worker } from './ui-pdf-setup.ts';

const app = createApp({ render: () => h('main', { class: 'ui-pdf' }, h(PdfViewer, { label: 'Delivery plan', src: plan, worker, fileName: 'delivery-plan.pdf' })) });
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
