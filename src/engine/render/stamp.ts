// Formato Stamp: perforación en los cuatro lados.
import { roundRect, type PathSink } from './path';

/** Pasos por lado: max(8, round(lado / 2,2 módulos)). */
function holesFor(side: number, mod: number): number {
  return Math.max(8, Math.round(side / (mod * 2.2)));
}

export interface StampHoles {
  stepX: number;
  stepY: number;
  countX: number;
  countY: number;
  radius: number;
}

/** Cada lado reparte sus huecos de esquina a esquina; el radio es común (0,3 × el paso menor). */
export function stampHoles(width: number, height: number, mod: number): StampHoles {
  const countX = holesFor(width, mod);
  const countY = holesFor(height, mod);
  const stepX = width / countX;
  const stepY = height / countY;
  return { countX, countY, stepX, stepY, radius: Math.min(stepX, stepY) * 0.3 };
}

export function traceHoles(s: PathSink, width: number, height: number, mod: number): void {
  const { countX, countY, stepX, stepY, radius } = stampHoles(width, height, mod);
  const hole = (x: number, y: number) =>
    roundRect(s, x - radius, y - radius, radius * 2, radius * 2, radius);
  for (let k = 0; k <= countX; k++) {
    hole(k * stepX, 0);
    hole(k * stepX, height);
  }
  for (let k = 1; k < countY; k++) {
    hole(0, k * stepY);
    hole(width, k * stepY);
  }
}
