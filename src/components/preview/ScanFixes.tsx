import type { ScanFix } from '../../types';
import { Button } from '../ui/Button';

interface Props {
  fixes: readonly ScanFix[];
  onApply: (fix: ScanFix) => void;
  onGoToContent: () => void;
}

/** Qué cambiar para que se lea mejor; un clic por mejora. Compartido por popover, bandeja y diálogo. */
export function ScanFixes({ fixes, onApply, onGoToContent }: Props) {
  return (
    <ul className="fixes">
      {fixes.map((fix) => (
        <li key={fix.id} className="fix">
          <span>{fix.message}</span>
          {fix.design || fix.adjust || fix.subject ? (
            <Button aria-label={`Aplicar: ${fix.message}`} onClick={() => onApply(fix)}>
              Aplicar
            </Button>
          ) : fix.id === 'shorten' ? (
            <Button onClick={onGoToContent}>Ir a Contenido</Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
