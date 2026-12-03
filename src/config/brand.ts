/**
 * Marca — ÚNICO sitio con textos/enlaces de marca. Cambia estos placeholders.
 */
export const brand = {
  /** Aparece en «por NOVAGORA ↗». */
  name: 'NOVAGORA',
  /** Prefijo delante de `name` en la cabecera («por NOVAGORA ↗»). */
  authorPrefix: 'por',
  /** Wordmark de la cabecera y <title> (lo inyecta vite.config.ts en index.html). */
  productName: 'Novagora QR Studio',
  /** Titular (h1) de la herramienta. */
  headline: 'Crea tu propio código visual',
  /** <meta name="description"> (lo inyecta vite.config.ts en index.html). */
  description:
    'Crea códigos QR, Data Matrix, Aztec o PDF417 con tu estilo, con o sin foto, y comprueba que se leen. Todo se procesa en tu navegador, sin subir nada.',
  /** Enlace «por NOVAGORA ↗». */
  authorUrl: 'https://www.novagora.studio/',
  /** Enlace de apoyo opcional (vacío = no se muestra). */
  supportUrl: '',
  supportLabel: 'Apoya el proyecto',
  /** Prefijo de los archivos descargados: novagora-qr-AAAA-MM-DD.png / novagora-qr-sello-AAAA-MM-DD.png */
  filePrefix: 'novagora-qr',
} as const;

export type Brand = typeof brand;
