/** Apartado 04: imagen de fondo. Los ajustes se cargan al tener una. */
import { useCallback } from 'react';
import { SYMBOLOGIES } from '../../engine/symbologies/index';
import type { StateChange } from '../../state/studioReducer';
import type { CodeView } from '../../state/useCodeView';
import type { StudioDispatch } from '../../state/useStudioState';
import type { CodeState, LoadedImage } from '../../types';
import { Button } from '../ui/Button';
import { lazyPanel } from '../ui/LazyPanel';
import { Notice } from '../ui/Notice';
import { Dropzone } from './Dropzone';

const ImageTuning = lazyPanel(() => import('./ImageTuning').then((m) => m.ImageTuning));

interface Props {
  app: CodeState;
  code: CodeView;
  dispatch: StudioDispatch;
  onApply: (change: StateChange, message: string) => void;
  announce: (message: string) => void;
}

export function ImageControls({ app, code, dispatch, onApply, announce }: Props) {
  const { image } = app;
  const { name, capabilities } = code.symbology;
  const onImage = useCallback(
    (next: LoadedImage | null) => {
      dispatch({ type: 'setImage', image: next });
      if (next) announce('Imagen cargada. El código pasa a negro sobre blanco.');
    },
    [dispatch, announce],
  );

  if (!capabilities.image) {
    const target = SYMBOLOGIES.find(
      (s) => s.capabilities.image && s.capabilities.contents.includes(app.content.type),
    );
    return (
      <Notice
        tone="info"
        title={`${name} no admite imagen de fondo.`}
        actions={
          target ? (
            <Button onClick={() => onApply({ symbology: target.id }, `Tipo de código: ${target.name}`)}>
              Cambiar a {target.name}
            </Button>
          ) : null
        }
      >
        {image ? `La tuya sigue aquí: vuelve a ${target?.name ?? 'otro tipo'} para usarla.` : null}
      </Notice>
    );
  }

  return (
    <div className="stack">
      <Dropzone image={image} onImage={onImage} />
      {image ? <ImageTuning adjust={app.adjust} subject={app.subject} dispatch={dispatch} /> : null}
    </div>
  );
}
