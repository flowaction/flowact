/** What the shop screens sell, with a drawing for each thing, so no picture has to load. */
export interface Good { readonly id: string; readonly name: string; readonly kind: string; readonly price: number; readonly stars: number; readonly left: number; readonly line: string }
export const GOODS: readonly Good[] = [
  { id: 'lamp', name: 'Desk lamp', kind: 'Light', price: 89, stars: 5, left: 14, line: 'M30 82h40M50 82V52L32 34M32 34l14-14 16 16-14 14z' },
  { id: 'chair', name: 'Oak chair', kind: 'Seats', price: 149, stars: 4, left: 6, line: 'M32 16v68M32 52h36M68 52v32M32 20h4c6 0 6 24 6 32M32 68h36' },
  { id: 'table', name: 'Round table', kind: 'Tables', price: 320, stars: 5, left: 3, line: 'M14 36h72M20 36c0 8 60 8 60 0M50 42v34M32 84l18-10 18 10' },
  { id: 'shelf', name: 'Tall shelf', kind: 'Storage', price: 210, stars: 4, left: 9, line: 'M30 14h40v72H30zM30 38h40M30 62h40M38 38V24M46 38V22M60 62V48M52 86V74' },
  { id: 'stool', name: 'Step stool', kind: 'Seats', price: 65, stars: 3, left: 22, line: 'M28 34h44M34 34l-8 50M66 34l8 50M30 62h40' },
  { id: 'sofa', name: 'Two-seat sofa', kind: 'Seats', price: 740, stars: 5, left: 2, line: 'M24 48V34c0-6 4-8 8-8h36c4 0 8 2 8 8v14M14 46c6-4 12 0 12 6v8h48v-8c0-6 6-10 12-6v28H14zM22 74v8M78 74v8M50 26v34' },
  { id: 'pendant', name: 'Paper pendant', kind: 'Light', price: 54, stars: 4, left: 31, line: 'M50 10v18M50 28a24 24 0 1 0 0 48 24 24 0 1 0 0-48M30 42h40M26 52h48M30 62h40' },
  { id: 'chest', name: 'Linen chest', kind: 'Storage', price: 265, stars: 4, left: 5, line: 'M18 34h64v42H18zM18 48h64M18 34l6-12h52l6 12M46 44h8v8h-8zM24 76v8M76 76v8' },
  { id: 'bench', name: 'Hall bench', kind: 'Seats', price: 180, stars: 4, left: 8, line: 'M12 46h76v8H12zM20 54v30M80 54v30M20 70h60' },
];
export const KINDS = ['Light', 'Seats', 'Tables', 'Storage'] as const;
export const Drawing = ({ good }: { good: Good }) => <svg className="good" viewBox="0 0 100 100" aria-hidden="true"><path d={good.line} /></svg>;
export const euro = (sum: number): string => sum.toLocaleString('en-IE', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(sum) ? 0 : 2 });
