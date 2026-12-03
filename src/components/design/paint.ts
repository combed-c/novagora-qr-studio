/** Cambios sobre un relleno sin perder los colores elegidos. */
import type { Paint } from '../../types';

export const DEFAULT_ANGLE = 45;

/** Color que edita el ColorField básico. */
export const mainColor = (paint: Paint): string => (paint.kind === 'solid' ? paint.color : paint.from);

export function withMainColor(paint: Paint, color: string): Paint {
  return paint.kind === 'solid' ? { kind: 'solid', color } : { ...paint, from: color };
}

/** Al pasar a degradado, el segundo color es el actual: nunca un color sorpresa. */
export function withKind(paint: Paint, kind: Paint['kind']): Paint {
  const from = mainColor(paint);
  if (kind === 'solid') return { kind, color: from };
  const to = paint.kind === 'solid' ? from : paint.to;
  return kind === 'linear' ? { kind, from, to, angle: DEFAULT_ANGLE } : { kind, from, to };
}
