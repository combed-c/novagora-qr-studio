/**
 * Marca — ÚNICO sitio con textos/enlaces de marca. Cambia estos placeholders.
 */
export const brand = {
  /** Aparece en «por MARCA ↗». */
  name: 'MARCA',
  /** Prefijo delante de `name` en la cabecera («por MARCA ↗»). */
  authorPrefix: 'por',
  /** Wordmark de la cabecera y <title> (lo inyecta vite.config.ts en index.html). */
  productName: 'QR con foto',
  /** Titular (h1) de la herramienta. */
  headline: 'Crea tu propio QR visual',
  /** <meta name="description"> (lo inyecta vite.config.ts en index.html). */
  description:
    'Convierte una imagen en un código QR que se puede escanear. Todo se procesa en tu navegador, sin subir nada.',
  /** Enlace «← Volver» (vacío = no se muestra). */
  backUrl: 'https://example.com',
  backLabel: 'Volver',
  /** Enlace «por MARCA ↗». */
  authorUrl: 'https://example.com',
  /** Enlace de apoyo opcional (vacío = no se muestra). */
  supportUrl: '',
  supportLabel: 'Apoya el proyecto',
  /** Prefijo de los archivos descargados: qr-foto-AAAA-MM-DD.png / qr-foto-sello-AAAA-MM-DD.png */
  filePrefix: 'qr-foto',
  /** Clave de localStorage para recordar que ya se vio la intro. */
  storageKey: 'qrfoto:intro-vista',
} as const;

export type Brand = typeof brand;
