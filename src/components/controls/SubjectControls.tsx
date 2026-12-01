import { memo, useCallback, useId } from 'react';
import {
  DEFAULT_SUBJECT,
  SUBJECT_SLIDERS,
  type SubjectSettings,
  type SubjectShape,
} from '../../types';
import type { StudioAction, SubjectNumericKey } from '../../state/studioReducer';
import { SegmentedControl, type SegmentOption } from '../ui/SegmentedControl';
import { Slider } from '../ui/Slider';
import { Toggle } from '../ui/Toggle';

const SUBJECT_LABELS: Record<SubjectNumericKey, string> = {
  x: 'Horizontal',
  y: 'Vertical',
  width: 'Ancho',
  height: 'Alto',
  feather: 'Borde suave',
  subjectDot: 'Sobre el sujeto',
  backgroundDot: 'Sobre el fondo',
  protection: 'Protección de escaneo',
};

const GROUPS: readonly { title: string; keys: readonly SubjectNumericKey[] }[] = [
  { title: 'Posición', keys: ['x', 'y'] },
  { title: 'Tamaño', keys: ['width', 'height', 'feather'] },
  { title: 'Puntos', keys: ['subjectDot', 'backgroundDot', 'protection'] },
];

const SPEC = new Map(SUBJECT_SLIDERS.map((s) => [s.key, s]));

const SHAPES: readonly SegmentOption<SubjectShape>[] = [
  { value: 'ellipse', label: 'Elipse' },
  { value: 'rect', label: 'Rectángulo' },
  { value: 'off', label: 'Off', description: 'Sin sujeto: todos los puntos usan el tamaño del fondo' },
];

interface Props {
  subject: SubjectSettings;
  dispatch: (action: StudioAction) => void;
}

export const SubjectControls = memo(function SubjectControls({ subject, dispatch }: Props) {
  const id = useId();
  const off = subject.shape === 'off';
  const onShape = useCallback((shape: SubjectShape) => dispatch({ type: 'setShape', shape }), [dispatch]);
  const onOutline = useCallback((value: boolean) => dispatch({ type: 'setShowOutline', value }), [dispatch]);
  const onSlider = useCallback(
    (key: SubjectNumericKey, value: number) => dispatch({ type: 'setSubjectValue', key, value }),
    [dispatch],
  );

  return (
    <div className="stack">
      <p className="help">
        Elige la zona de la imagen que quieres que se vea mejor. Dentro, los puntos se hacen más
        pequeños y dejan ver la imagen. Ajústala con los controles de abajo o arrastrándola en la
        vista previa.
      </p>

      <div className="control-row">
        <span id={`${id}-shape`} className="control-label">
          Forma
        </span>
        <SegmentedControl
          name={`${id}-shape-opts`}
          label="Forma del sujeto"
          labelledBy={`${id}-shape`}
          options={SHAPES}
          value={subject.shape}
          onChange={onShape}
        />
      </div>

      <Toggle
        label="Mostrar solo el contorno"
        hint="Se ve en la vista previa; no aparece en el PNG."
        checked={subject.showOutline}
        disabled={off}
        onChange={onOutline}
      />

      <div className="subject-groups" data-disabled={off || undefined}>
        {off ? <p className="help help--note">Elige una forma para ajustar el sujeto.</p> : null}
        <div className="subject-groups__list" inert={off}>
          {GROUPS.map((g) => (
            <div key={g.title} className="slider-group" role="group" aria-labelledby={`${id}-${g.title}`}>
              <h3 id={`${id}-${g.title}`} className="slider-group__title">
                {g.title}
              </h3>
              <div className="slider-list">
                {g.keys.map((key) => {
                  const s = SPEC.get(key)!;
                  return (
                    <Slider
                      key={key}
                      id={`subj-${key}`}
                      name={key}
                      label={SUBJECT_LABELS[key]}
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      format={s.format}
                      value={subject[key]}
                      defaultValue={DEFAULT_SUBJECT[key]}
                      disabled={off}
                      onChange={onSlider}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
