// QR nivel H con qrcode-generator directamente: referencia independiente del adaptador de symbologies.
import qrcode from 'qrcode-generator';

export interface QRMatrix {
  /** Módulos por lado (sin quiet zone). */
  size: number;
  version: number;
  isDark(row: number, col: number): boolean;
}

/** qrcode-generator trunca a Latin-1: se le pasan los bytes UTF-8 uno a uno. */
const utf8 = (s: string): string => Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('');

/** null si no cabe en la versión 40. */
export function buildMatrix(text: string): QRMatrix | null {
  const qr = qrcode(0, 'H');
  try {
    qr.addData(utf8(text), 'Byte');
    qr.make();
  } catch {
    return null;
  }
  const size = qr.getModuleCount();
  return { size, version: (size - 17) / 4, isDark: (row, col) => qr.isDark(row, col) };
}
