/** Formateadores es-ES compartidos por la UI (sin React). */
import type { CapacityUsage, ExportFormat, SliderFormat } from '../types';

const MINUS = '−';

/** «1,00×» · «−12 %» · «58 %». */
export function formatSliderValue(value: number, format: SliderFormat): string {
  if (format === 'x') return `${value.toFixed(2).replace('.', ',')}×`;
  const n = Math.round(value);
  return `${n < 0 ? MINUS : ''}${Math.abs(n)} %`;
}

/** «45°» */
export const formatDegrees = (value: number): string => `${Math.round(value)}°`;

/** «4 módulos» */
export const formatModules = (value: number): string => `${value} ${value === 1 ? 'módulo' : 'módulos'}`;

/** Entero con signo tipográfico: «−4», «12». */
export function formatSigned(value: number): string {
  const n = Math.round(value);
  return `${n < 0 ? MINUS : ''}${Math.abs(n)}`;
}

/** Agrupa miles con punto siempre (es-ES no agrupa 4 cifras por defecto): 2886 → «2.886». */
export function formatThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const UNITS: Record<CapacityUsage['unit'], readonly [one: string, many: string]> = {
  digits: ['cifra', 'cifras'],
  chars: ['carácter', 'caracteres'],
  bytes: ['byte', 'bytes'],
};

export const unitName = (unit: CapacityUsage['unit'], n = 2): string => UNITS[unit][n === 1 ? 0 : 1];

/** «215,0 KB», «1,2 MB», «512 B». */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace('.', ',')} KB`;
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** AAAA-MM-DD en hora local. */
function isoDateLocal(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function downloadFileName(prefix: string, stamp: boolean, date: Date, extension: ExportFormat): string {
  return `${prefix}${stamp ? '-sello' : ''}-${isoDateLocal(date)}.${extension}`;
}
