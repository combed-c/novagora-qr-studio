import { memo, useEffect, useMemo } from 'react';
import { buildMatrix, normalizeContent } from '../../engine';
import { TextField, type MetaTone } from '../ui/TextField';

export const URL_DEBOUNCE_MS = 250;
const DENSE_MODULES = 33;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

interface Props {
  url: string;
  /** Borrador del campo (vive en Studio para no perderse al cambiar de layout). */
  draft: string;
  onDraft: (value: string) => void;
  onCommit: (url: string) => void;
}

interface Density {
  text: string;
  tone: MetaTone;
}

function densityOf(url: string): Density {
  try {
    const m = buildMatrix(normalizeContent(url));
    if (!m) return { text: 'No cabe', tone: 'error' };
    const n = m.size;
    return n > DENSE_MODULES
      ? { text: `${n} × ${n} módulos · mejor acórtalo`, tone: 'warn' }
      : { text: `${n} × ${n} módulos`, tone: 'neutral' };
  } catch {
    return { text: '—', tone: 'neutral' };
  }
}

/** Validación ligera: el contenido siempre se codifica tal cual (normalizado). */
function validate(raw: string): string | undefined {
  const v = raw.trim();
  if (!v) return 'Escribe un enlace: ahora mismo el código no lleva nada.';
  if (/\s/.test(v)) return 'El enlace tiene espacios. Quítalos o comprueba que lo has copiado entero.';
  const candidate = SCHEME.test(v) ? v : `https://${v}`;
  if (/^https?:/i.test(candidate)) {
    try {
      const u = new URL(candidate);
      if (!u.hostname.includes('.') && u.hostname !== 'localhost') {
        return 'Revisa el dominio: falta la terminación (por ejemplo, .com).';
      }
    } catch {
      return 'Revisa el enlace: no parece una dirección web válida.';
    }
  }
  return undefined;
}

export const ContentControls = memo(function ContentControls({ url, draft, onDraft, onCommit }: Props) {

  useEffect(() => {
    if (draft === url) return;
    const t = setTimeout(() => onCommit(draft), URL_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [draft, url, onCommit]);

  const density = useMemo(() => densityOf(url), [url]);
  const warning = validate(draft);

  return (
    <TextField
      id="qr-url"
      className="url-input"
      label="Enlace"
      placeholder="https://"
      value={draft}
      onChange={onDraft}
      onBlur={() => draft !== url && onCommit(draft)}
      meta={density.text}
      metaTone={density.tone}
      message={
        density.tone === 'error'
          ? 'El enlace no cabe en un código QR. Acórtalo o quita los parámetros de seguimiento (como «utm_…») y comprueba que sigue funcionando.'
          : warning
      }
      messageTone={density.tone === 'error' ? 'error' : 'warn'}
    />
  );
});
