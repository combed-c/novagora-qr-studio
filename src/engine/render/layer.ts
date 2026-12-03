// Capas de la escena, independientes de la salida.
import type { Box, ImageAdjust, LoadedImage, Paint } from '../../types';
import type { Trace } from './path';

export type Layer =
  /** Trazado relleno (nonzero). `box` es el área que abarca el degradado. */
  | { kind: 'fill'; paint: Paint; box: Box; alpha: number; trace: Trace }
  /** Imagen de fondo filtrada, recortada a `box`, sobre lo ya pintado. */
  | { kind: 'picture'; image: LoadedImage; adjust: ImageAdjust; box: Box }
  | { kind: 'logo'; image: LoadedImage; box: Box };
