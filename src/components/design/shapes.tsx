/** Casillas de forma: nombre y dibujo de 24 px. */
import type { ReactNode } from 'react';
import type { EyeCenterShape, EyeFrameShape, ModuleShape } from '../../types';
import type { Tile } from '../ui/TileGroup';

const icon = (children: ReactNode): ReactNode => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
    {children}
  </svg>
);

/** Tres módulos en «L»: dos arriba y uno abajo a la izquierda. */
const CELLS: readonly [number, number][] = [
  [3, 3],
  [12, 3],
  [3, 12],
];
const each = (draw: (x: number, y: number) => ReactNode) => icon(CELLS.map(([x, y]) => draw(x, y)));

export const MODULE_TILES: readonly Tile<ModuleShape>[] = [
  { value: 'square', label: 'Cuadrado', icon: icon(<path d="M3 3h18v9h-9v9H3z" />) },
  {
    value: 'rounded',
    label: 'Redondeado',
    icon: each((x, y) => <rect key={`${x}-${y}`} x={x + 0.5} y={y + 0.5} width="8" height="8" rx="2.5" />),
  },
  { value: 'circle', label: 'Punto', icon: each((x, y) => <circle key={`${x}-${y}`} cx={x + 4.5} cy={y + 4.5} r="4" />) },
  {
    value: 'diamond',
    label: 'Rombo',
    icon: each((x, y) => <path key={`${x}-${y}`} d={`M${x + 4.5} ${y}l4.5 4.5-4.5 4.5L${x} ${y + 4.5}z`} />),
  },
  {
    value: 'liquid',
    label: 'Líquido',
    icon: icon(<path d="M7.5 3h9a4.5 4.5 0 0 1 0 9H15a3 3 0 0 0-3 3v1.5a4.5 4.5 0 0 1-9 0v-9A4.5 4.5 0 0 1 7.5 3z" />),
  },
  {
    value: 'vertical',
    label: 'Vertical',
    icon: icon(
      <>
        <rect x="4" y="3" width="7" height="18" rx="3.5" />
        <rect x="13" y="3" width="7" height="9" rx="3.5" />
      </>,
    ),
  },
  {
    value: 'horizontal',
    label: 'Horizontal',
    icon: icon(
      <>
        <rect x="3" y="4" width="18" height="7" rx="3.5" />
        <rect x="3" y="13" width="9" height="7" rx="3.5" />
      </>,
    ),
  },
];

const frame = (d: string): ReactNode => icon(<path d={d} fill="none" stroke="currentColor" strokeWidth="3.4" />);

export const FRAME_TILES: readonly Tile<EyeFrameShape>[] = [
  { value: 'square', label: 'Cuadrado', icon: frame('M4 4h16v16H4z') },
  { value: 'rounded', label: 'Redondeado', icon: frame('M9 4h6a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5z') },
  { value: 'circle', label: 'Círculo', icon: frame('M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16z') },
  { value: 'leaf', label: 'Hoja', icon: frame('M4 4h9a7 7 0 0 1 7 7v9h-9a7 7 0 0 1-7-7z') },
];

export const CENTER_TILES: readonly Tile<EyeCenterShape>[] = [
  { value: 'square', label: 'Cuadrado', icon: icon(<path d="M6 6h12v12H6z" />) },
  { value: 'rounded', label: 'Redondeado', icon: icon(<rect x="6" y="6" width="12" height="12" rx="3.6" />) },
  { value: 'circle', label: 'Círculo', icon: icon(<circle cx="12" cy="12" r="6.4" />) },
  { value: 'diamond', label: 'Rombo', icon: icon(<path d="m12 4 8 8-8 8-8-8z" />) },
];
