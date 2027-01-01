import { Combobox, Field, FieldSet, Input } from '@flowact/ui-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { countries, type CountryCode, leavePhone, movePhone, type Phone, startPhone, typePhone } from './phone.ts';
import './phone.css';

interface Props {
  label: string;
  /** The form sends the E.164 number under it. */
  name: string;
  /** The country of a number without `+`. */
  country: CountryCode;
  /** An E.164 number. */
  value?: string;
  preferred?: readonly CountryCode[];
  required?: boolean;
  disabled?: boolean;
  onChange?: (number: string) => void;
}

export function PhoneNumber({ label, name, country, value = '', preferred, required = false, disabled = false, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState(() => startPhone(value, country));
  const first = useRef(phone);
  const items = useMemo(() => countries({ ...(preferred && { preferred }) }), [preferred]);
  const input = () => box.current!.querySelector<HTMLInputElement>('input[type=tel]')!;
  const take = (next: Phone) => {
    setPhone(next);
    if (next.value !== phone.value) onChange?.(next.value);
  };
  useEffect(() => {
    const form = box.current!.closest('form');
    const reset = () => setPhone(first.current);
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, []);
  return (
    <FieldSet legend={label} disabled={disabled}>
      <div className="phone" ref={box}>
        <Field label="Country"><Combobox items={items} value={phone.country} onChange={(next) => take(movePhone(input(), phone, next))} /></Field>
        <Field label="Number" required={required}><Input type="tel" autoComplete="tel" dir="ltr" value={phone.text} onChange={() => take(typePhone(input(), phone))} onBlur={() => take(leavePhone(input(), phone))} /></Field>
        <input type="hidden" name={name} value={phone.value} disabled={disabled} />
      </div>
    </FieldSet>
  );
}
