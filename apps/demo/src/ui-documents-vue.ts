/** A phone number, a signature and a QR code, Vue. */
import { Button, Field, Form, Input, Link } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref } from 'vue';
// @ts-expect-error tsc does not read .vue files.
import PhoneNumber from './outside/PhoneNumber.vue';
import { qrImage, webAddress } from './outside/qr.ts';
// @ts-expect-error tsc does not read .vue files.
import SignatureBox from './outside/SignatureBox.vue';
import { mountPage } from './ui-basics-setup.ts';
import { ADDRESS, PREFERRED, sent } from './ui-documents-setup.ts';

const Page = defineComponent(() => {
  const off = ref(false);
  const text = ref(ADDRESS);
  return () => {
    const address = webAddress(text.value);
    const code = address && qrImage(address);
    return h('main', { class: 'ui-documents' }, [
      h('section', { id: 'receipt' }, [
        h('h2', 'Receipt of a delivery'),
        h(Form as never, { onSubmit: sent, 'aria-label': 'Receipt' }, () => [
          h(PhoneNumber, { label: 'Phone', name: 'phone', country: 'KR', preferred: PREFERRED, required: true, disabled: off.value }),
          h(Field, { label: 'Signature', name: 'signature', description: 'Draw in the box, or type your name under it.', required: true, disabled: off.value }, () => h(SignatureBox)),
          h(Button, { type: 'submit', variant: 'primary' }, () => 'Send'),
          h(Button, { type: 'reset' }, () => 'Reset'),
          h(Button, { onPress: () => (off.value = !off.value) }, () => 'Turn off'),
        ]),
      ]),
      h('section', { id: 'qr' }, [
        h('h2', 'A QR code'),
        h(Field, { label: 'Address', ...(!address && { error: 'Enter a full web address, such as https://example.com.' }) }, () => h(Input, { modelValue: text.value, 'onUpdate:modelValue': (next: string) => (text.value = next) })),
        address ? h('div', { class: 'qr' }, [code ? h('img', { src: code, alt: 'QR code of the address beside it' }) : null, h(Link, { href: address }, () => address)]) : null,
      ]),
    ]);
  };
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
