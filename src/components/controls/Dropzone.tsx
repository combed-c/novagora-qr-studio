/**
 * Zona de imagen o logo: arrastrar y soltar o clic (input file nativo que cubre la zona).
 * Valida el tipo antes de llamar a loadImageFile; «Leyendo…» dura al menos 600 ms.
 */
import { memo, useEffect, useId, useRef, useState, type DragEvent } from 'react';
import {
  IMAGE_MESSAGES,
  MAX_FILE_BYTES,
  SUPPORTED_MIME,
  USER_IMAGE_MESSAGES,
  loadImageFile,
  resolveImageMime,
} from '../../engine/image';
import type { LoadedImage } from '../../types';
import { formatBytes } from '../../state/format';
import { CloseIcon, ErrorIcon, UploadIcon } from '../Icons';
import './controls.css';

const ACCEPT_ATTR = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', ...SUPPORTED_MIME].join(',');
const MIN_READING_MS = 600;

const MSG_FORMAT = IMAGE_MESSAGES.format;
const MSG_TOO_BIG = IMAGE_MESSAGES.tooBig;
const MSG_READ = 'No se ha podido leer el archivo. Prueba con otro.';

type Status = 'idle' | 'reading' | 'error';

export interface DropzoneLabels {
  /** «Suelta una imagen o elige un archivo» */
  title: string;
  formats: string;
  choose: string;
  change: string;
  remove: string;
}

const IMAGE_LABELS: DropzoneLabels = {
  title: 'Suelta una imagen o elige un archivo',
  formats: 'PNG, JPG, WebP, GIF o SVG',
  choose: 'Elegir imagen',
  change: 'Cambiar imagen',
  remove: 'Quitar imagen',
};

interface Props {
  image: LoadedImage | null;
  /** `logo` = fila compacta. */
  variant?: 'image' | 'logo';
  labels?: DropzoneLabels;
  onImage: (image: LoadedImage | null) => void;
}

function extensionOf(img: LoadedImage): string {
  const fromName = /\.([a-z0-9]{1,4})$/i.exec(img.name)?.[1];
  if (fromName) return fromName.toLowerCase();
  const sub = img.mimeType.split('/')[1] ?? '';
  return sub.replace('+xml', '').slice(0, 4).toLowerCase();
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Thumb({ image }: { image: LoadedImage }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const side = c.width;
    const s = Math.max(side / image.width, side / image.height);
    const w = image.width * s;
    const h = image.height * s;
    ctx.clearRect(0, 0, side, side);
    try {
      ctx.drawImage(image.source, (side - w) / 2, (side - h) / 2, w, h);
    } catch {
      /* fuente no dibujable: se queda el fondo */
    }
  }, [image]);
  return (
    <span className="dz__thumb">
      <canvas ref={ref} width={88} height={88} aria-hidden="true" />
      <span className="dz__ext" aria-hidden="true">
        {extensionOf(image)}
      </span>
    </span>
  );
}

export const Dropzone = memo(function Dropzone({ image, variant = 'image', labels = IMAGE_LABELS, onImage }: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const token = useRef(0);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const t = ++token.current;
    const precheck = !resolveImageMime(file.name, file.type)
      ? MSG_FORMAT
      : file.size > MAX_FILE_BYTES
        ? MSG_TOO_BIG
        : null;
    if (precheck) {
      setStatus('error');
      setError(precheck);
      return;
    }
    setStatus('reading');
    setError(null);
    try {
      const [loaded] = await Promise.all([loadImageFile(file), wait(MIN_READING_MS)]);
      if (t !== token.current) return;
      onImage(loaded);
      setStatus('idle');
    } catch (err) {
      if (t !== token.current) return;
      if (import.meta.env.DEV) console.error('[dropzone] loadImageFile falló', err);
      setStatus('error');
      // Solo se muestran los mensajes pensados para el usuario; cualquier otro → genérico.
      const msg = err instanceof Error ? err.message : '';
      setError(USER_IMAGE_MESSAGES.includes(msg) ? msg : MSG_READ);
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDragEnter = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepth.current++;
    setDragging(true);
  };
  const onDragOver = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const onDragLeave = () => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    void handleFile(e.dataTransfer.files[0]);
  };

  const remove = () => {
    token.current++;
    setStatus('idle');
    setError(null);
    onImage(null);
    inputRef.current?.focus();
  };

  const reading = status === 'reading';
  const hasFile = !!image || reading;
  const descId = `${id}-desc`;

  return (
    <div
      className="dz"
      data-variant={variant}
      data-has-file={hasFile || undefined}
      data-drag={dragging || undefined}
      data-error={error ? true : undefined}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        id={id}
        className="dz__input"
        type="file"
        accept={ACCEPT_ATTR}
        aria-label={image ? labels.change : labels.choose}
        aria-describedby={descId}
        onChange={(e) => void handleFile(e.currentTarget.files?.[0])}
      />

      {hasFile ? (
        <div className="dz__row" aria-live="polite" id={descId}>
          {image && !reading ? <Thumb image={image} /> : <span className="dz__thumb dz__thumb--empty" />}
          <span className="dz__file">
            <span className="dz__name">{reading ? 'Leyendo…' : image?.name}</span>
            {error ? (
              <span className="dz__meta dz__meta--error">
                <ErrorIcon />
                {error}
              </span>
            ) : image && !reading ? (
              <span className="dz__meta">
                {formatBytes(image.sizeBytes)} · {image.width} × {image.height}
              </span>
            ) : null}
          </span>
          {image && !reading ? (
            <button type="button" className="dz__remove" aria-label={labels.remove} onClick={remove}>
              <CloseIcon />
            </button>
          ) : null}
          {reading ? <span className="dz__progress" aria-hidden="true" /> : null}
        </div>
      ) : (
        <div className="dz__idle" id={descId} aria-live="polite">
          <span className="dz__icon" aria-hidden="true">
            <UploadIcon />
          </span>
          <span className="dz__title">{dragging ? (variant === 'logo' ? 'Suéltalo aquí' : 'Suéltala aquí') : labels.title}</span>
          {error ? (
            <span className="dz__sub dz__sub--error">
              <ErrorIcon />
              {error}
            </span>
          ) : (
            <span className="dz__sub">{labels.formats}</span>
          )}
        </div>
      )}
    </div>
  );
});
