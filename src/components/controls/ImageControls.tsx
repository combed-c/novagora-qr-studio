import { memo, useCallback } from 'react';
import { ADJUST_SLIDERS, DEFAULT_ADJUST, type ImageAdjust, type LoadedImage } from '../../types';
import type { AdjustKey, StudioAction } from '../../state/studioReducer';
import { Slider } from '../ui/Slider';
import { Dropzone } from './Dropzone';

const ADJUST_LABELS: Record<AdjustKey, string> = {
  zoom: 'Zoom',
  posX: 'Posición X',
  posY: 'Posición Y',
  brightness: 'Brillo',
  contrast: 'Contraste',
  saturation: 'Saturación',
  opacity: 'Opacidad',
};

interface Props {
  image: LoadedImage | null;
  adjust: ImageAdjust;
  dispatch: (action: StudioAction) => void;
}

export const ImageControls = memo(function ImageControls({ image, adjust, dispatch }: Props) {
  const onImage = useCallback((img: LoadedImage | null) => dispatch({ type: 'setImage', image: img }), [dispatch]);
  const onSlider = useCallback(
    (key: AdjustKey, value: number) => dispatch({ type: 'setAdjust', key, value }),
    [dispatch],
  );
  return (
    <div className="stack">
      <Dropzone image={image} onImage={onImage} />
      <div className="slider-list">
        {ADJUST_SLIDERS.map((s) => (
          <Slider
            key={s.key}
            id={`adj-${s.key}`}
            name={s.key}
            label={ADJUST_LABELS[s.key]}
            min={s.min}
            max={s.max}
            step={s.step}
            format={s.format}
            value={adjust[s.key]}
            defaultValue={DEFAULT_ADJUST[s.key]}
            onChange={onSlider}
          />
        ))}
      </div>
    </div>
  );
});
