// Operaciones de píxel hechas a mano (ctx.filter no existe en Safari ni en @napi-rs/canvas).

/** Mínimo que necesitamos de un ImageData (sirve también para objetos planos en tests). */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/**
 * Pesos del núcleo gaussiano de 3 tomas para una desviación `sigma` (px),
 * equivalente aproximado al `blur(sigma px)` de CSS. Devuelve [lado, centro].
 */
export function gaussian3(sigma: number): [number, number] {
  if (sigma <= 0) return [0, 1];
  const side = Math.exp(-1 / (2 * sigma * sigma));
  const sum = 1 + 2 * side;
  return [side / sum, 1 / sum];
}

/** Desenfoque gaussiano separable 3×3 en el sitio (canales RGB; el alfa no se toca). */
export function blurInPlace(px: Pixels, sigma: number): void {
  const [ws, wc] = gaussian3(sigma);
  if (ws === 0) return;
  const { data, width: w, height: h } = px;
  if (w < 2 || h < 2) return;
  const tmp = new Float32Array(w * h * 3);
  // Pasada horizontal → tmp (bordes replicados).
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const l = (row + (x > 0 ? x - 1 : x)) * 4;
      const c = (row + x) * 4;
      const r = (row + (x < w - 1 ? x + 1 : x)) * 4;
      const t = (row + x) * 3;
      tmp[t] = ws * (data[l] + data[r]) + wc * data[c];
      tmp[t + 1] = ws * (data[l + 1] + data[r + 1]) + wc * data[c + 1];
      tmp[t + 2] = ws * (data[l + 2] + data[r + 2]) + wc * data[c + 2];
    }
  }
  // Pasada vertical → data.
  for (let y = 0; y < h; y++) {
    const up = (y > 0 ? y - 1 : y) * w;
    const mid = y * w;
    const dn = (y < h - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      const u = (up + x) * 3;
      const m = (mid + x) * 3;
      const d = (dn + x) * 3;
      const o = (mid + x) * 4;
      data[o] = ws * (tmp[u] + tmp[d]) + wc * tmp[m];
      data[o + 1] = ws * (tmp[u + 1] + tmp[d + 1]) + wc * tmp[m + 1];
      data[o + 2] = ws * (tmp[u + 2] + tmp[d + 2]) + wc * tmp[m + 2];
    }
  }
}

/**
 * Compone sobre blanco opaco los píxeles con alfa < 255 (p. ej. perforaciones de Stamp):
 * un lector ve papel blanco, y jsQR ignora el alfa (leería negro en rgba(0,0,0,0)).
 */
export function flattenOnWhite(px: Pixels): void {
  const { data } = px;
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    if (a === 255) continue;
    const k = a / 255;
    const add = 255 * (1 - k);
    data[i - 3] = data[i - 3] * k + add;
    data[i - 2] = data[i - 2] * k + add;
    data[i - 1] = data[i - 1] * k + add;
    data[i] = 255;
  }
}
