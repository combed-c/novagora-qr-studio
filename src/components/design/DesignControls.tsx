/**
 * Apartado 03: diseño. Cada control aparece solo si `capabilities` (y la imagen) lo permiten;
 * lo que falta por el tipo se resume en una frase al final.
 */
import { memo, type ReactNode } from 'react';
import { DESIGN_PRESETS, placeLogo } from '../../engine/render/index';
import { designLimits, drawnDesign, isDefaultDesign, presetOf, shapesFor, WARNING_GROUP } from '../../state/designInfo';
import { formatModules } from '../../state/format';
import type { StateChange } from '../../state/studioReducer';
import type { CodeJob } from '../../state/useCodeView';
import { useUi } from '../../state/useControlsUi';
import type {
  DesignPreset,
  DesignSettings,
  DesignWarning,
  LoadedImage,
  OutputFormat,
  ResolvedDesign,
  Symbology,
} from '../../types';
import { DEFAULT_DESIGN } from '../../types';
import { Dropzone, type DropzoneLabels } from '../controls/Dropzone';
import { Button } from '../ui/Button';
import { Disclosure } from '../ui/Disclosure';
import { SelectField } from '../ui/fields';
import { Notice, WarnLine } from '../ui/Notice';
import { Slider } from '../ui/Slider';
import { TileGroup } from '../ui/TileGroup';
import { Toggle } from '../ui/Toggle';
import { ColorField, InheritColorField } from './ColorField';
import { mainColor, withMainColor } from './paint';
import { PaintControl } from './PaintControl';
import { PresetGrid } from './PresetGrid';
import { CENTER_TILES, FRAME_TILES, MODULE_TILES } from './shapes';
import './design.css';

const LOGO_LABELS: DropzoneLabels = {
  title: 'Añadir un logo',
  formats: 'PNG o SVG con fondo transparente quedan mejor',
  choose: 'Elegir logo',
  change: 'Cambiar logo',
  remove: 'Quitar logo',
};

interface Props {
  /** Lo que ha pedido el usuario: es lo que se edita. */
  design: DesignSettings;
  /** Lo que admite el tipo: es lo que se enseña. */
  resolved: ResolvedDesign;
  symbology: Symbology;
  hasImage: boolean;
  format: OutputFormat;
  warnings: readonly DesignWarning[];
  job: CodeJob | null;
  onPatch: (patch: Partial<DesignSettings>) => void;
  onApply: (change: StateChange, message: string) => void;
  onReset: () => void;
}

export const DesignControls = memo(function DesignControls({
  design,
  resolved,
  symbology,
  hasImage,
  format,
  warnings,
  job,
  onPatch,
  onApply,
  onReset,
}: Props) {
  const { goTo } = useUi();
  const caps = symbology.capabilities;
  const shown = drawnDesign(resolved, hasImage);
  const shapes = shapesFor(caps, hasImage);
  const colors = caps.color && !hasImage;
  const codeColor = mainColor(shown.foreground);
  const preset = presetOf(design);
  const presets = DESIGN_PRESETS.filter(({ patch }) => !patch.moduleShape || shapes.includes(patch.moduleShape));
  const logoMissing = !!resolved.logo && !!job && placeLogo(job.matrix, job.input.design) === null;

  const warn = (...ids: DesignWarning['id'][]): ReactNode =>
    warnings.filter((w) => ids.includes(w.id)).map((w) => <WarnLine key={w.id}>{w.message}</WarnLine>);
  const alertIn = (group: string) => warnings.some((w) => WARNING_GROUP[w.id] === group);

  const applyPreset = (p: DesignPreset) => {
    // Solo se ofrece deshacer si se pierde un diseño hecho a mano.
    if (preset) onPatch(p.patch);
    else onApply({ design: p.patch }, `Estilo «${p.label}» aplicado`);
  };

  const minSize = Math.max(40, caps.minModuleSize);
  const sizeSlider = caps.minModuleSize < 100 && !hasImage;
  const radiusSlider = shown.moduleShape === 'rounded';
  const quiet = caps.quietZone;
  const quietSlider = quiet.min < quiet.max;
  const ecc = caps.eccLevels.find((l) => l.id === resolved.ecc);
  const eccForced = hasImage ? 'imagen' : resolved.logo && caps.logo?.ecc ? 'logo' : null;
  const limits = designLimits(symbology.name, caps);

  return (
    <div className="stack">
      {hasImage ? (
        <Notice
          tone="info"
          title="Con imagen, el código va en negro sobre blanco"
          actions={<Button onClick={() => goTo('image')}>Ir a Imagen</Button>}
        >
          Así se lee. Tus colores vuelven si la quitas.
        </Notice>
      ) : null}

      {presets.length > 1 ? (
        <PresetGrid
          presets={presets}
          activeId={preset?.id ?? null}
          canReset={!isDefaultDesign(design)}
          onApply={applyPreset}
          onReset={onReset}
        />
      ) : null}

      {shapes.length > 1 ? (
        <TileGroup
          legend="Forma"
          name="module-shape"
          options={MODULE_TILES.filter((t) => shapes.includes(t.value))}
          value={shown.moduleShape}
          onChange={(moduleShape) => onPatch({ moduleShape })}
        />
      ) : null}

      {colors ? (
        <>
          <ColorField
            label="Color del código"
            swatches
            value={codeColor}
            onChange={(color) => onPatch({ foreground: withMainColor(design.foreground, color) })}
          />
          {shown.transparent ? null : (
            <ColorField
              label="Color del fondo"
              value={mainColor(shown.background)}
              onChange={(color) => onPatch({ background: withMainColor(design.background, color) })}
            />
          )}
          {warn('contrast', 'inverted')}
        </>
      ) : null}

      {caps.logo ? (
        <div className="group" role="group" aria-labelledby="logo-title">
          <h3 id="logo-title" className="field__label">
            Logo
          </h3>
          <Dropzone
            variant="logo"
            labels={LOGO_LABELS}
            image={design.logo}
            onImage={(logo: LoadedImage | null) => onPatch({ logo })}
          />
          {warn('logo-size')}
          {logoMissing ? (
            <WarnLine>El logo no cabe en este código y no se dibuja. Acorta el contenido o usa un logo cuadrado.</WarnLine>
          ) : null}
        </div>
      ) : null}

      <div className="disclosures">
        {caps.logo && design.logo ? (
          <Disclosure id="design-logo" title="Ajustes del logo">
            <Slider
              id="logo-size"
              name="logoSize"
              label="Tamaño"
              min={10}
              max={caps.logo.maxSize}
              step={1}
              format="%"
              value={resolved.logoSize}
              defaultValue={Math.min(DEFAULT_DESIGN.logoSize, caps.logo.maxSize)}
              onChange={(_, logoSize) => onPatch({ logoSize })}
            />
            <Toggle
              label="Vaciar debajo del logo"
              checked={design.logoClear}
              onChange={(logoClear) => onPatch({ logoClear })}
            />
            {design.logoClear ? (
              <Slider
                id="logo-margin"
                name="logoMargin"
                label="Aire alrededor"
                min={0}
                max={2}
                step={1}
                format={formatModules}
                value={resolved.logoMargin}
                defaultValue={DEFAULT_DESIGN.logoMargin}
                onChange={(_, logoMargin) => onPatch({ logoMargin })}
              />
            ) : null}
          </Disclosure>
        ) : null}

        {sizeSlider || radiusSlider ? (
          <Disclosure id="design-size" title="Tamaño y esquinas" alert={alertIn('size')}>
            {sizeSlider ? (
              <Slider
                id="module-size"
                name="moduleSize"
                label="Tamaño del módulo"
                min={minSize}
                max={100}
                step={5}
                format="%"
                value={resolved.moduleSize}
                defaultValue={DEFAULT_DESIGN.moduleSize}
                onChange={(_, moduleSize) => onPatch({ moduleSize })}
              />
            ) : null}
            {warn('module-size')}
            {radiusSlider ? (
              <Slider
                id="corner-radius"
                name="cornerRadius"
                label="Radio"
                min={0}
                max={100}
                step={5}
                format="%"
                value={resolved.cornerRadius}
                defaultValue={DEFAULT_DESIGN.cornerRadius}
                onChange={(_, cornerRadius) => onPatch({ cornerRadius })}
              />
            ) : null}
          </Disclosure>
        ) : null}

        {caps.eyes ? (
          <Disclosure id="design-eyes" title="Ojos" alert={alertIn('eyes')}>
            {caps.eyeFrames.length > 1 ? (
              <TileGroup
                legend="Marco"
                name="eye-frame"
                options={FRAME_TILES.filter((t) => caps.eyeFrames.includes(t.value))}
                value={resolved.eyeFrame}
                onChange={(eyeFrame) => onPatch({ eyeFrame })}
              />
            ) : null}
            <TileGroup
              legend="Centro"
              name="eye-center"
              options={CENTER_TILES}
              value={resolved.eyeCenter}
              onChange={(eyeCenter) => onPatch({ eyeCenter })}
            />
            {caps.color ? (
              <>
                <InheritColorField
                  label="Color del marco"
                  value={resolved.eyeFrameColor}
                  inherited={codeColor}
                  onChange={(eyeFrameColor) => onPatch({ eyeFrameColor })}
                />
                <InheritColorField
                  label="Color del centro"
                  value={resolved.eyeCenterColor}
                  inherited={codeColor}
                  onChange={(eyeCenterColor) => onPatch({ eyeCenterColor })}
                />
              </>
            ) : null}
            {warn('eye-contrast', 'eyes')}
          </Disclosure>
        ) : null}

        {colors ? (
          <Disclosure id="design-paint" title="Degradado y fondo" alert={alertIn('paint')}>
            <PaintControl
              label="Relleno del código"
              value={resolved.foreground}
              onChange={(foreground) => onPatch({ foreground })}
            />
            <Toggle
              label="Sin fondo"
              hint="Se comprueba sobre papel blanco."
              checked={resolved.transparent}
              onChange={(transparent) => onPatch({ transparent })}
            />
            {warn('transparent')}
            {resolved.transparent ? null : (
              <PaintControl
                label="Relleno del fondo"
                value={resolved.background}
                onChange={(background) => onPatch({ background })}
              />
            )}
          </Disclosure>
        ) : null}

        {quietSlider || caps.eccLevels.length > 1 ? (
          <Disclosure id="design-margin" title="Margen y corrección" alert={alertIn('margin')}>
            {quietSlider ? (
              <>
                <Slider
                  id="quiet-zone"
                  name="quietZone"
                  label="Margen"
                  min={quiet.min}
                  max={quiet.max}
                  step={1}
                  format={formatModules}
                  value={resolved.quietZone}
                  defaultValue={quiet.default}
                  onChange={(_, value) => onPatch({ quietZone: value === quiet.default ? null : value })}
                />
                {format === 'stamp' && resolved.quietZone < 4 ? (
                  <p className="field__msg">El sello usa al menos 4 módulos.</p>
                ) : null}
                {warn('quiet-zone')}
              </>
            ) : null}
            {caps.eccLevels.length > 1 && ecc ? (
              eccForced ? (
                <p className="help">
                  Con {eccForced} se usa siempre la corrección «{ecc.label}».
                </p>
              ) : (
                <SelectField
                  id="ecc"
                  label="Corrección de errores"
                  help={`Recupera hasta ≈ ${ecc.recovery} %.`}
                  options={caps.eccLevels.map((l) => ({ value: l.id, label: l.label }))}
                  value={ecc.id}
                  onChange={(id) => onPatch({ ecc: id === caps.defaultEcc ? null : id })}
                />
              )
            ) : null}
          </Disclosure>
        ) : null}
      </div>

      {limits ? <p className="help">{limits}</p> : null}
    </div>
  );
});
