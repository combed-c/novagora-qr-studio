/**
 * Arrastre sobre la vista previa (design.md §4).
 * - Auto: lo que está bajo el puntero se mueve (sujeto dentro del contorno +8px, imagen fuera).
 * - Imagen / Sujeto: fuerzan el objetivo. Alt durante el gesto fuerza imagen en Auto.
 * - Relativo (conserva el desfase), imán a 0 (±2), umbral 4px, Esc cancela.
 * - Teclado: flechas 1, Shift+flechas 10, Alt+flechas imagen.
 * Mapeo: canvas interno de RenderResult.size px escalado por CSS; qrRect = área de datos.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { isInsideSubject } from '../engine';
import type { AppState, RenderResult } from '../types';
import { formatSigned } from './format';
import type { DragMode, DragTarget, StudioAction } from './studioReducer';

export const DRAG_THRESHOLD_PX = 4;
export const SUBJECT_HIT_TOLERANCE_PX = 8;
export const SNAP_UNITS = 2;

interface Options {
  canvas: HTMLCanvasElement | null;
  resultRef: RefObject<RenderResult | null>;
  app: AppState;
  dragMode: DragMode;
  dispatch: (action: StudioAction) => void;
  announce: (message: string) => void;
}

interface Gesture {
  pointerId: number;
  target: DragTarget;
  startClientX: number;
  startClientY: number;
  /** Unidades de u (0–1 del área de datos) por px CSS. */
  uPerCssPx: number;
  startA: number;
  startB: number;
  started: boolean;
  element: HTMLElement;
}

export interface DragView {
  /** Objetivo del gesto en curso (null si no hay gesto activo). */
  active: DragTarget | null;
  /** Objetivo bajo el puntero (para el cursor). */
  hover: DragTarget | null;
  snapX: boolean;
  snapY: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number) => (Math.abs(v) <= SNAP_UNITS ? 0 : v);

export function describeTarget(target: DragTarget, app: AppState): string {
  return target === 'subject'
    ? `Sujeto  H ${formatSigned(app.subject.x)} %  V ${formatSigned(app.subject.y)} %`
    : `Imagen  X ${formatSigned(app.adjust.posX)} %  Y ${formatSigned(app.adjust.posY)} %`;
}

export function usePreviewDrag({ canvas, resultRef, app, dragMode, dispatch, announce }: Options) {
  const [view, setView] = useState<DragView>({ active: null, hover: null, snapX: false, snapY: false });
  const gesture = useRef<Gesture | null>(null);
  const latest = useRef({ app, dragMode });

  useLayoutEffect(() => {
    latest.current = { app, dragMode };
  });

  const patchView = useCallback((patch: Partial<DragView>) => {
    setView((prev) => {
      const next = { ...prev, ...patch };
      return next.active === prev.active &&
        next.hover === prev.hover &&
        next.snapX === prev.snapX &&
        next.snapY === prev.snapY
        ? prev
        : next;
    });
  }, []);

  /** Coordenadas normalizadas (u, v) del área de datos y px CSS → u. */
  const toUV = useCallback(
    (clientX: number, clientY: number) => {
      const r = resultRef.current;
      if (!canvas || !r || r.tooLong || r.qrRect.size <= 0) return null;
      const box = canvas.getBoundingClientRect();
      if (box.width <= 0) return null;
      const k = r.size / box.width; // px internos por px CSS
      const px = (clientX - box.left) * k;
      const py = (clientY - box.top) * k;
      return {
        u: (px - r.qrRect.x) / r.qrRect.size,
        v: (py - r.qrRect.y) / r.qrRect.size,
        uPerCssPx: k / r.qrRect.size,
      };
    },
    [canvas, resultRef],
  );

  const pickTarget = useCallback(
    (clientX: number, clientY: number, altKey: boolean): DragTarget | null => {
      const { app: a, dragMode: mode } = latest.current;
      const hasImage = !!a.image;
      const hasSubject = a.subject.shape !== 'off';
      if (mode === 'image' || altKey) return hasImage ? 'image' : null;
      if (mode === 'subject') return hasSubject ? 'subject' : null;
      if (hasSubject) {
        const p = toUV(clientX, clientY);
        if (p) {
          // Tolerancia de 8 px CSS expresada en unidades normalizadas del área QR.
          const inside = isInsideSubject(a.subject, p.u, p.v, SUBJECT_HIT_TOLERANCE_PX * p.uPerCssPx);
          if (inside) return 'subject';
        }
      }
      return hasImage ? 'image' : null;
    },
    [toUV],
  );

  const applyValues = useCallback(
    (target: DragTarget, a: number, b: number) => {
      if (target === 'subject') dispatch({ type: 'patchSubject', patch: { x: a, y: b } });
      else dispatch({ type: 'patchAdjust', patch: { posX: a, posY: b } });
    },
    [dispatch],
  );

  const endGesture = useCallback(
    (restore: boolean) => {
      const g = gesture.current;
      if (!g) return;
      gesture.current = null;
      if (g.element.hasPointerCapture(g.pointerId)) g.element.releasePointerCapture(g.pointerId);
      if (restore && g.started) applyValues(g.target, g.startA, g.startB);
      patchView({ active: null, snapX: false, snapY: false });
    },
    [applyValues, patchView],
  );

  // Esc cancela el gesto en curso.
  useEffect(() => {
    if (!view.active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        endGesture(true);
        announce('Arrastre cancelado');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view.active, endGesture, announce]);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 || gesture.current) return;
      const target = pickTarget(e.clientX, e.clientY, e.altKey);
      const p = toUV(e.clientX, e.clientY);
      if (!target || !p) return;
      const { app: a } = latest.current;
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = {
        pointerId: e.pointerId,
        target,
        startClientX: e.clientX,
        startClientY: e.clientY,
        uPerCssPx: p.uPerCssPx,
        startA: target === 'subject' ? a.subject.x : a.adjust.posX,
        startB: target === 'subject' ? a.subject.y : a.adjust.posY,
        started: false,
        element: e.currentTarget,
      };
    },
    [pickTarget, toUV],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const g = gesture.current;
      if (!g || g.pointerId !== e.pointerId) {
        if (e.pointerType === 'mouse' && !g) {
          patchView({ hover: pickTarget(e.clientX, e.clientY, e.altKey) });
        }
        return;
      }
      const dx = e.clientX - g.startClientX;
      const dy = e.clientY - g.startClientY;
      if (!g.started) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        g.started = true;
      }
      const du = dx * g.uPerCssPx;
      const dv = dy * g.uPerCssPx;
      const [factor, limit] = g.target === 'subject' ? [100, 50] : [200, 100];
      const a = snap(clamp(Math.round(g.startA + du * factor), -limit, limit));
      const b = snap(clamp(Math.round(g.startB + dv * factor), -limit, limit));
      applyValues(g.target, a, b);
      patchView({ active: g.target, snapX: a === 0, snapY: b === 0 });
    },
    [applyValues, patchView, pickTarget],
  );

  const onPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (gesture.current?.pointerId === e.pointerId) endGesture(false);
    },
    [endGesture],
  );

  const onPointerLeave = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && !gesture.current) patchView({ hover: null });
    },
    [patchView],
  );

  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>) => {
      const dir: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const d = dir[e.key];
      if (!d) return;
      const { app: a, dragMode: mode } = latest.current;
      const hasImage = !!a.image;
      const hasSubject = a.subject.shape !== 'off';
      let target: DragTarget | null;
      if (e.altKey || mode === 'image') target = hasImage ? 'image' : null;
      else if (mode === 'subject') target = hasSubject ? 'subject' : null;
      else target = hasSubject ? 'subject' : hasImage ? 'image' : null;
      if (!target) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const limit = target === 'subject' ? 50 : 100;
      const curA = target === 'subject' ? a.subject.x : a.adjust.posX;
      const curB = target === 'subject' ? a.subject.y : a.adjust.posY;
      const nextA = clamp(curA + d[0] * step, -limit, limit);
      const nextB = clamp(curB + d[1] * step, -limit, limit);
      applyValues(target, nextA, nextB);
      const label =
        target === 'subject'
          ? `Sujeto: horizontal ${formatSigned(nextA)} %, vertical ${formatSigned(nextB)} %`
          : `Imagen: X ${formatSigned(nextA)} %, Y ${formatSigned(nextB)} %`;
      announce(label);
    },
    [announce, applyValues],
  );

  return {
    view,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onLostPointerCapture: onPointerUp,
      onPointerLeave,
      onKeyDown,
    },
  };
}
