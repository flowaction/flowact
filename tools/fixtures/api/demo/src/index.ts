export type { Thing } from './model.ts';
export { LIMIT, makeThing as createThing } from './model.ts';
export type Shape = 'circle' | 'square';
export function area(shape: Shape, size: number): number {
  return shape === 'circle' ? Math.PI * size * size : size * size;
}
