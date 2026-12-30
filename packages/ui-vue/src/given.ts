import { getCurrentInstance, onBeforeUnmount, onMounted, type PropType } from 'vue';

/** Leaves out what nobody set. The library tells an app that owns a value from one that does not by whether the prop is there. */
export const given = (props: object): Record<string, unknown> => Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));

/** Runs with the element of the component once it is on the page, and stops when it leaves. */
export function useMounted(mount: (el: HTMLElement) => () => void): void {
  const self = getCurrentInstance();
  let stop = () => {};
  onMounted(() => (stop = mount(self?.proxy?.$el as HTMLElement)));
  onBeforeUnmount(() => stop());
}

/** Vue turns a Boolean prop nobody passed into false. Undefined keeps "not said" apart from "off", so a Field can say it. */
export const flag = { type: Boolean as PropType<boolean | undefined>, default: undefined };
/** What every control that holds a value takes for a form. */
export const formProps = { name: String, form: String, disabled: flag, readOnly: flag };
