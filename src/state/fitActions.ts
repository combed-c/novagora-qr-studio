/** Salidas de un clic cuando el contenido no cabe o el tipo no lo admite. Puro. */
import { getContentType } from '../content';
import { resolveDesign } from '../engine/render/index';
import { SYMBOLOGIES, getSymbology, suggestSymbologies } from '../engine/symbologies/index';
import type { CodePayload, CodeState, EccLevel, Symbology, SymbologyId } from '../types';
import type { StateChange } from './studioReducer';

/** 'content' = el tipo de código no se ofrece para ese contenido. */
export type FitReason = 'tooLong' | 'unsupported' | 'content';

export interface FitAction {
  label: string;
  change: StateChange;
}

const MAX_ACTIONS = 3;

const fitsWith = (symbology: Symbology, payload: CodePayload, ecc: string | null): boolean => {
  const { used, max } = symbology.measure(payload, { ecc });
  return used <= max;
};

/** ¿Cabe con la corrección que se usaría de verdad? (logo e imagen fuerzan la suya) */
function fits(symbology: Symbology, payload: CodePayload, { design, image }: Pick<CodeState, 'design' | 'image'>) {
  const caps = symbology.capabilities;
  return fitsWith(symbology, payload, resolveDesign(design, caps, !!image && caps.image).ecc);
}

/** Aligerar el código sin cambiar de tipo: bajar la corrección y, si la fuerzan, quitar logo o imagen. */
function lighten(symbology: Symbology, payload: CodePayload, app: CodeState): FitAction | null {
  const caps = symbology.capabilities;
  const logo = !!caps.logo && !!app.design.logo;
  const image = caps.image && !!app.image;
  const keepsEcc = fits(symbology, payload, { design: { ...app.design, logo: null }, image: null });
  // La mejor corrección con la que cabe.
  const level: EccLevel | undefined = keepsEcc
    ? undefined
    : [...caps.eccLevels].reverse().find(({ id }) => fitsWith(symbology, payload, id));
  if (!keepsEcc && !level) return null;

  const drop = logo && image ? 'Quitar logo e imagen' : image ? 'Quitar la imagen' : logo ? 'Quitar el logo' : '';
  const lower = level ? `bajar la corrección a ${level.label}` : '';
  const label = [drop, lower].filter(Boolean).join(' y ');
  if (!label) return null;
  return {
    label: label[0].toUpperCase() + label.slice(1),
    change: {
      design: { ...(logo ? { logo: null } : {}), ...(level ? { ecc: level.id } : {}) },
      ...(image ? { image: null } : {}),
    },
  };
}

function alternatives(payload: CodePayload | null, app: CodeState): SymbologyId[] {
  const content = app.content.type;
  if (!payload) {
    return SYMBOLOGIES.filter((s) => s.id !== app.symbology && s.capabilities.contents.includes(content)).map(
      (s) => s.id,
    );
  }
  return suggestSymbologies(payload, content, app.symbology, { ecc: app.design.ecc }).filter((id) =>
    fits(getSymbology(id), payload, app),
  );
}

export function fitTitle(reason: FitReason, name: string, app: CodeState): string {
  switch (reason) {
    case 'tooLong':
      return `No cabe en ${name}`;
    case 'unsupported':
      return `${name} no admite estos caracteres`;
    case 'content':
      return `${name} no sirve para «${getContentType(app.content.type).label}»`;
  }
}

export function fitActions(reason: FitReason, payload: CodePayload | null, app: CodeState): FitAction[] {
  const lighter = reason === 'tooLong' && payload ? lighten(getSymbology(app.symbology), payload, app) : null;
  const others = alternatives(payload, app).map((id): FitAction => {
    const { name, capabilities } = getSymbology(id);
    return {
      label: `Cambiar a ${name}${capabilities.phoneReadable ? '' : ' · lector específico'}`,
      change: { symbology: id },
    };
  });
  return [...(lighter ? [lighter] : []), ...others].slice(0, MAX_ACTIONS);
}
