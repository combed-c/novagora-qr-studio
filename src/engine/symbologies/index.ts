// Registro de tipos de código. Solo el QR pesa en la carga inicial.
import type { GetSymbology, SuggestSymbologies, Symbology } from '../../types';
import { BWIP_SYMBOLOGIES } from './bwipTypes';
import { qr } from './qr';

export const SYMBOLOGIES: readonly Symbology[] = [qr, ...BWIP_SYMBOLOGIES];

export const getSymbology: GetSymbology = (id) => {
  const symbology = SYMBOLOGIES.find((item) => item.id === id);
  if (!symbology) throw new Error(`Tipo de código desconocido: ${id}`);
  return symbology;
};

export const suggestSymbologies: SuggestSymbologies = (payload, content, exclude, options = {}) =>
  SYMBOLOGIES.filter(({ id, capabilities, measure }) => {
    if (id === exclude || !capabilities.contents.includes(content)) return false;
    if (payload.kind === 'bytes' && !capabilities.binary) return false;
    if (options.logo && !capabilities.logo) return false;
    // measure trata un nivel inexistente en el tipo como su defaultEcc.
    const ecc = (options.logo ? capabilities.logo?.ecc : options.ecc) ?? null;
    const { used, max } = measure(payload, { ecc });
    return used <= max;
  }).map(({ id }) => id);
