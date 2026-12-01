/** Formateadores es-ES compartidos por la UI (sin React). */
import type { SliderFormat } from '../types';

const MINUS = '−';

/** «1,00×» · «−12 %» · «58 %». */
export function formatSliderValue(value: number, format: SliderFormat): string {
  if (format === 'x') return `${value.toFixed(2).replace('.', ',')}×`;
  const n = Math.round(value);
  return `${n < 0 ? MINUS : ''}${Math.abs(n)} %`;
}

/** Entero con signo tipográfico: «−4», «12». */
export function formatSigned(value: number): string {
  const n = Math.round(value);
  return `${n < 0 ? MINUS : ''}${Math.abs(n)}`;
}

/** Agrupa miles con punto siempre (es-ES no agrupa 4 cifras por defecto): 2886 → «2.886». */
export function formatThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** «215,0 KB», «1,2 MB», «512 B». */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace('.', ',')} KB`;
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** AAAA-MM-DD en hora local. */
export function isoDateLocal(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function downloadFileName(prefix: string, stamp: boolean, date: Date): string {
  return `${prefix}${stamp ? '-sello' : ''}-${isoDateLocal(date)}.png`;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
