import type { CodeView } from './useCodeView';

/** Uso a partir del cual se avisa. */
const LOW = 0.8;

export type CapacityLevel = 'ok' | 'low' | 'full';

/** 'full' solo si `encode` lo dice, o si `measure` lo prevé y `encode` aún no ha contestado. */
export function capacityLevel({
  usage,
  noFit,
  phase,
  pending,
}: Pick<CodeView, 'usage' | 'noFit' | 'phase' | 'pending'>): CapacityLevel {
  if (!usage) return 'ok';
  const over = usage.used > usage.max;
  if (pending ? over : noFit?.reason === 'tooLong' || (over && phase !== 'ready')) return 'full';
  return usage.used >= usage.max * LOW ? 'low' : 'ok';
}
