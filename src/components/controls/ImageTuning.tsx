/** Ajustes de la imagen y del sujeto. Solo existe con una imagen activa. */
import { memo, useCallback } from 'react';
import {
  ADJUST_SLIDERS,
  DEFAULT_ADJUST,
  DEFAULT_SUBJECT,
  SUBJECT_SLIDERS,
  type ImageAdjust,
  type SubjectSettings,
  type SubjectShape,
} from '../../types';
import type { AdjustKey, SubjectNumericKey } from '../../state/studioReducer';
import type { StudioDispatch } from '../../state/useStudioState';
import { Disclosure } from '../ui/Disclosure';
import { SegmentedControl, type SegmentOption } from '../ui/SegmentedControl';
import { Slider } from '../ui/Slider';
import { Toggle } from '../ui/Toggle';
import './controls.css';

const ADJUST_LABELS: Record<AdjustKey, string> = {
  zoom: 'Zoom',
  posX: 'Posición X',
  posY: 'Posición Y',
  brightness: 'Brillo',
  contrast: 'Contraste',
  saturation: 'Saturación',
  opacity: 'Opacidad',
};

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

const MORE_GROUPS: readonly { title: string; keys: readonly SubjectNumericKey[] }[] = [
  { title: 'Posición', keys: ['x', 'y'] },
  { title: 'Tamaño', keys: ['width', 'height', 'feather'] },
  { title: 'Puntos', keys: ['subjectDot', 'backgroundDot'] },
];

const [ZOOM, ...MORE_ADJUST] = ADJUST_SLIDERS;

const SHAPES: readonly SegmentOption<SubjectShape>[] = [
  { value: 'ellipse', label: 'Elipse' },
  { value: 'rect', label: 'Rectángulo' },
  { value: 'off', label: 'Off', description: 'Sin sujeto: todos los puntos usan el tamaño del fondo' },
];

interface Props {
  adjust: ImageAdjust;
  subject: SubjectSettings;
  dispatch: StudioDispatch;
}

export const ImageTuning = memo(function ImageTuning({ adjust, subject, dispatch }: Props) {
  const off = subject.shape === 'off';
  const onAdjust = useCallback(
    (key: AdjustKey, value: number) => dispatch({ type: 'setAdjust', key, value }),
    [dispatch],
  );
  const onSubject = useCallback(
    (key: SubjectNumericKey, value: number) => dispatch({ type: 'setSubjectValue', key, value }),
    [dispatch],
  );
  const onShape = useCallback((shape: SubjectShape) => dispatch({ type: 'setShape', shape }), [dispatch]);
  const onOutline = useCallback((value: boolean) => dispatch({ type: 'setShowOutline', value }), [dispatch]);

  const adjustSlider = ({ key, ...range }: (typeof ADJUST_SLIDERS)[number]) => (
    <Slider
      key={key}
      {...range}
      id={`adj-${key}`}
      name={key}
      label={ADJUST_LABELS[key]}
      value={adjust[key]}
      defaultValue={DEFAULT_ADJUST[key]}
      onChange={onAdjust}
    />
  );
  const subjectSliders = (keys: readonly SubjectNumericKey[]) =>
    SUBJECT_SLIDERS.filter((s) => keys.includes(s.key)).map(({ key, ...range }) => (
      <Slider
        key={key}
        {...range}
        id={`subj-${key}`}
        name={key}
        label={SUBJECT_LABELS[key]}
        value={subject[key]}
        defaultValue={DEFAULT_SUBJECT[key]}
        onChange={onSubject}
      />
    ));

  return (
    <>
      {adjustSlider(ZOOM)}
      <Disclosure id="more-image" title="Más ajustes de la imagen">
        <div className="slider-list">{MORE_ADJUST.map(adjustSlider)}</div>
      </Disclosure>

      <h3 className="subhead">Sujeto</h3>
      <p className="help">
        Elige la zona que quieres que se vea mejor: dentro, los puntos son más pequeños. También puedes arrastrarla en
        la vista previa.
      </p>
      <div className="group">
        <span id="subject-shape" className="field__label">
          Forma
        </span>
        <SegmentedControl
          name="subject-shape-opts"
          label="Forma del sujeto"
          labelledBy="subject-shape"
          options={SHAPES}
          value={subject.shape}
          onChange={onShape}
        />
      </div>
      {off ? null : (
        <Toggle
          label="Mostrar solo el contorno"
          hint="Se ve en la vista previa; no aparece en el archivo."
          checked={subject.showOutline}
          onChange={onOutline}
        />
      )}
      <div className="slider-list">{subjectSliders(off ? ['backgroundDot', 'protection'] : ['protection'])}</div>
      {off ? null : (
        <Disclosure id="more-subject" title="Más ajustes del sujeto">
          {MORE_GROUPS.map((g) => (
            <div key={g.title} className="group" role="group" aria-labelledby={`subj-${g.title}`}>
              <h4 id={`subj-${g.title}`} className="field__label">
                {g.title}
              </h4>
              <div className="slider-list">{subjectSliders(g.keys)}</div>
            </div>
          ))}
        </Disclosure>
      )}
    </>
  );
});
