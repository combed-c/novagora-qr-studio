/** Confirmaciones antes de descargar: no se lee, sin comprobar y PNG enorme. Nunca dos a la vez. */
import { formatThousands } from '../../state/format';
import type { DownloadFlow } from '../../state/useDownload';
import type { ScanFix } from '../../types';
import { ScanFixes } from '../preview/ScanFixes';
import { Button } from '../ui/Button';
import { Dialog } from './Dialog';

interface Props {
  download: DownloadFlow;
  onApplyFix: (fix: ScanFix) => void;
  onGoToContent: () => void;
  onRetry: () => void;
}

export function DownloadDialogs({ download, onApplyFix, onGoToContent, onRetry }: Props) {
  const { dialog, close, confirm } = download;
  if (!dialog) return null;
  /** Cierra y hace otra cosa. */
  const instead = (action: () => void) => () => {
    close();
    action();
  };

  switch (dialog.kind) {
    case 'bad':
      return (
        <Dialog
          key="bad"
          title="Este código no se lee"
          message="Lo hemos probado a varios tamaños y ninguno ha funcionado. Si lo imprimes así, lo más probable es que nadie pueda usarlo."
          onCancel={close}
          actions={
            <>
              <Button variant="primary" onClick={close}>
                Volver y corregir
              </Button>
              <Button variant="danger" onClick={confirm}>
                Descargar sin que se lea
              </Button>
            </>
          }
        >
          <ScanFixes
            fixes={dialog.checked?.fixes ?? []}
            onApply={(fix) => instead(() => onApplyFix(fix))()}
            onGoToContent={instead(onGoToContent)}
          />
        </Dialog>
      );
    case 'unknown':
      return (
        <Dialog
          key="unknown"
          title="Sin comprobar"
          message="No hemos podido cargar el lector, así que no sabemos si el código se lee. Pruébalo tú antes de usarlo."
          onCancel={close}
          actions={
            <>
              <Button variant="primary" onClick={instead(onRetry)}>
                Volver a comprobar
              </Button>
              <Button onClick={confirm}>Descargar sin comprobar</Button>
              <Button variant="ghost" onClick={close}>
                Cancelar
              </Button>
            </>
          }
        />
      );
    case 'memory': {
      const { width, height } = dialog.size;
      return (
        <Dialog
          key="memory"
          title="PNG muy grande"
          message={`El PNG medirá ${formatThousands(width)} × ${formatThousands(height)} px y puede necesitar mucha memoria. Si tu dispositivo va justo, elige una escala menor.`}
          onCancel={close}
          actions={
            <>
              <Button variant="ghost" onClick={close}>
                Cancelar
              </Button>
              <Button variant="primary" onClick={confirm}>
                Descargar igualmente
              </Button>
            </>
          }
        />
      );
    }
  }
}
