import { getSymbology } from '../../engine/symbologies/index';
import { fitActions, fitTitle } from '../../state/fitActions';
import type { StateChange } from '../../state/studioReducer';
import type { CodeView } from '../../state/useCodeView';
import type { CodeState } from '../../types';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';

interface Props {
  id?: string;
  app: CodeState;
  code: CodeView;
  onApply: (change: StateChange, message: string) => void;
}

/** El contenido no entra en el tipo elegido: qué pasa y cómo salir con un clic. */
export function FitNotice({ id, app, code, onApply }: Props) {
  const { noFit, symbology, payload } = code;
  if (!noFit) return null;
  const { reason, message } = noFit;
  const actions = fitActions(reason, payload, app);
  return (
    <Notice
      id={id}
      tone="error"
      title={fitTitle(reason, symbology.name, app)}
      actions={actions.map(({ label, change }) => (
        <Button
          key={label}
          onClick={() =>
            onApply(
              change,
              change.symbology ? `Tipo de código: ${getSymbology(change.symbology).name}` : 'Cambio aplicado',
            )
          }
        >
          {label}
        </Button>
      ))}
    >
      {reason === 'unsupported' && message ? <p>{message}</p> : null}
      <p>
        {actions.length
          ? reason === 'content'
            ? 'Cambia de tipo:'
            : 'Acorta el contenido o cambia de tipo:'
          : 'Ningún tipo admite tanto. Acorta el contenido.'}
      </p>
    </Notice>
  );
}
