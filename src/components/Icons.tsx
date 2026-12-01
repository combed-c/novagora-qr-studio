/** Iconos SVG inline (decorativos: aria-hidden). Trazo con currentColor. */
import { useId, type SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

const base = {
  'aria-hidden': true,
  focusable: false,
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function ChevronIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 12 12" width="12" height="12" strokeWidth="1.6" {...p}>
      <path d="M3 4.5 6 7.5 9 4.5" />
    </svg>
  );
}

export function ResetIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 16 16" width="14" height="14" strokeWidth="1.6" {...p}>
      <path d="M3.2 6.2A5 5 0 1 1 3 9.6" />
      <path d="M3 2.8v3.6h3.6" />
    </svg>
  );
}

export function UploadIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 20 20" width="20" height="20" strokeWidth="1.5" {...p}>
      <path d="M5 2.5h6.5L15 6v11.5H5z" />
      <path d="M11.5 2.5V6H15" />
      <path d="M10 15V9.2M7.6 11.4 10 9l2.4 2.4" />
    </svg>
  );
}

export function CloseIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 12 12" width="12" height="12" strokeWidth="1.6" {...p}>
      <path d="M3 3l6 6M9 3 3 9" />
    </svg>
  );
}

export function DownloadIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 16 16" width="16" height="16" strokeWidth="1.7" {...p}>
      <path d="M8 2.5v8M4.5 7.2 8 10.7l3.5-3.5M3 13.5h10" />
    </svg>
  );
}

export function CheckIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 16 16" width="16" height="16" strokeWidth="1.8" {...p}>
      <path d="m3.5 8.4 3 3 6-6.6" />
    </svg>
  );
}

export function WarnIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 16 16" width="14" height="14" strokeWidth="1.5" {...p}>
      <path d="M8 2.2 14.3 13H1.7z" />
      <path d="M8 6.4v3M8 11.2v.1" />
    </svg>
  );
}

export function ErrorIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 16 16" width="14" height="14" strokeWidth="1.5" {...p}>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.8v3.6M8 10.9v.1" />
    </svg>
  );
}

/** Cuadrado de esquinas rectas: formato Card. */
export function CardGlyph(p: P) {
  return (
    <svg aria-hidden focusable={false} viewBox="0 0 14 14" width="14" height="14" {...p}>
      <rect x="1.5" y="1.5" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

/** Cuadrado con borde perforado: formato Stamp y glifo del wordmark. */
const STAMP_HOLES: readonly [number, number][] = (() => {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (let k = 0; k <= 4; k++) {
    const t = k * 4;
    for (const pt of [[t, 0], [t, 16], [0, t], [16, t]] as [number, number][]) {
      const key = pt.join(',');
      if (!seen.has(key)) {
        seen.add(key);
        out.push(pt);
      }
    }
  }
  return out;
})();

export function StampGlyph({ size = 14, ...p }: P & { size?: number }) {
  const id = useId();
  return (
    <svg aria-hidden focusable={false} viewBox="0 0 16 16" width={size} height={size} {...p}>
      <defs>
        <mask id={id}>
          <rect width="16" height="16" fill="#fff" />
          {STAMP_HOLES.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill="#000" />
          ))}
          <rect x="4.5" y="4.5" width="7" height="7" fill="#000" />
        </mask>
      </defs>
      <rect width="16" height="16" fill="currentColor" mask={`url(#${CSS.escape(id)})`} />
    </svg>
  );
}
