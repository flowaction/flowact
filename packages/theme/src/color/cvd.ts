// Color vision deficiency simulation matrices at severity 1.0 from G. M. Machado, M. M. Oliveira, L. A. F. Fernandes,
// "A Physiologically-based Model for Simulation of Color Vision Deficiency", IEEE TVCG 15(6), 2009. Applied to
// linear-light sRGB. Attribution: package README, source notice section.
import { fromLinearRgb, linearRgb } from './oklch.ts';

export type Deficiency = 'protan' | 'deutan' | 'tritan';

const MATRIX: Record<Deficiency, readonly number[]> = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

/** How `hex` looks with the given deficiency, as `#rrggbb`. */
export function simulate(hex: string, kind: Deficiency): string {
  const [r, g, b] = linearRgb(hex);
  const m = MATRIX[kind];
  return fromLinearRgb([
    m[0]! * r + m[1]! * g + m[2]! * b,
    m[3]! * r + m[4]! * g + m[5]! * b,
    m[6]! * r + m[7]! * g + m[8]! * b,
  ]);
}
