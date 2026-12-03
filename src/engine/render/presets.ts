// Estilos de partida. Cada uno fija forma Y color: así siempre parte de una combinación legible.
// Marco y centro van emparejados: con parejas distintas jsQR pierde algún código denso.
import type { DesignPreset, DesignSettings } from '../../types';

type Look = Omit<DesignSettings, 'logo' | 'logoSize' | 'logoClear' | 'logoMargin' | 'quietZone' | 'ecc'>;

const BASE: Look = {
  moduleShape: 'square',
  moduleSize: 100,
  cornerRadius: 50,
  eyeFrame: 'square',
  eyeCenter: 'square',
  eyeFrameColor: null,
  eyeCenterColor: null,
  foreground: { kind: 'solid', color: '#000000' },
  background: { kind: 'solid', color: '#ffffff' },
  transparent: false,
};

export const DESIGN_PRESETS: readonly DesignPreset[] = [
  { id: 'classic', label: 'Clásico', patch: BASE },
  {
    id: 'rounded',
    label: 'Redondeado',
    patch: { ...BASE, moduleShape: 'rounded', cornerRadius: 60, eyeFrame: 'rounded', eyeCenter: 'rounded' },
  },
  {
    id: 'dots',
    label: 'Puntos',
    patch: { ...BASE, moduleShape: 'circle', moduleSize: 90, eyeFrame: 'circle', eyeCenter: 'circle' },
  },
  {
    id: 'liquid',
    label: 'Líquido',
    patch: { ...BASE, moduleShape: 'liquid', eyeFrame: 'circle', eyeCenter: 'circle' },
  },
  {
    id: 'minimal',
    label: 'Minimal',
    patch: {
      ...BASE,
      moduleSize: 80,
      eyeFrame: 'rounded',
      eyeCenter: 'rounded',
      foreground: { kind: 'solid', color: '#1f2933' },
    },
  },
];
