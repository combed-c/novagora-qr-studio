# Novagora QR Studio

Generador de códigos 2D que funciona **100 % en el navegador**: QR, Data Matrix, Aztec, PDF417 y más, con tu estilo, con o sin foto, y comprobados antes de descargar. Nada de lo que escribes o cargas sale de tu equipo: no hay servidor, ni subidas, ni analítica.

**En directo:** https://combed-c.github.io/novagora-qr-studio/

## Funciones principales

- **Contenidos**: enlace, texto, contacto (vCard o MeCard), WiFi, WhatsApp, teléfono, SMS, correo, ubicación, evento, documento por enlace y datos pequeños. Con la capacidad usada en directo y alternativas cuando no cabe.
- **Tipos de código**:

  | Tipo | Cámara del móvil | Logo | Foto de fondo |
  | --- | --- | --- | --- |
  | QR | Sí | Sí | Sí |
  | Data Matrix, Aztec, Aztec compacto | Necesita un lector específico | No | Sí |
  | Micro QR, rMQR, Data Matrix rectangular (DMRE), PDF417, MicroPDF417 | Necesita un lector específico | No | No |

- **Diseño**: cinco estilos de partida, siete formas de módulo, marco y centro de los ojos, colores, degradados, sin fondo, logo, margen y corrección. Cada tipo enseña solo lo que admite.
- **Foto de fondo**: ajustes de imagen, máscara del sujeto y protección de escaneo. Se puede arrastrar en la vista previa con ratón, dedo o teclado.
- **Garantía de lectura**: cada cambio se vuelve a dibujar y a leer a varios tamaños. Si un código no se lee, la descarga se bloquea, se proponen arreglos y solo se puede bajar confirmándolo.
- **Exportación** en PNG (1×–8×) o SVG vectorial, como tarjeta o sello.
- Interfaz en español, accesible y adaptada a móvil.

Los lectores que usa la comprobación son jsQR, zxing-cpp y, si el navegador lo trae, `BarcodeDetector`. Una lectura correcta ahí no sustituye a probar el código impreso con los dispositivos que lo van a leer.

## Ejecutar en local

Requisitos: Node.js 22 LTS o superior.

```bash
npm install && npm run dev
```

Abre la URL que muestra Vite (por defecto http://localhost:5173/novagora-qr-studio/).

## Scripts

| Script              | Qué hace                                           |
| ------------------- | -------------------------------------------------- |
| `npm run dev`       | Servidor de desarrollo de Vite                     |
| `npm test`          | Tests con Vitest, lectura real incluida (2–3 min)  |
| `npm run build`     | Comprobación de tipos y build de producción en `dist/` |
| `npm run preview`   | Sirve el build de `dist/` en local                 |
| `npm run lint`      | ESLint                                             |
| `npm run typecheck` | TypeScript sin emitir archivos                     |

## Estructura

```
src/
  types.ts            Contrato entre módulos
  content/            Tipos de contenido: formularios, validación y texto que se codifica
  engine/
    symbologies/      Un adaptador por tipo de código y su registro
    render/           Renderer único (canvas y SVG), estilos, avisos de diseño y logo
    *.ts              Foto, máscara del sujeto y protección de escaneo
  verify/             Lectura del código dibujado y arreglos propuestos
  components/         Interfaz React
  state/              Estado del estudio y hooks
  config/brand.ts     Textos y enlaces de marca
tests/scan/           Lectura de extremo a extremo: tipo × estilo × contenido
```

### Añadir un tipo de código

Crea un `Symbology` en `src/engine/symbologies/` (codificador, mapa de módulos funcionales y `capabilities`) y añádelo a `SYMBOLOGIES`. La interfaz sale de `capabilities`, y `tests/scan/matrix.test.ts` lo prueba con todos los estilos. Las librerías pesadas se cargan bajo demanda.

## Personalizar la marca

Todos los textos y enlaces de marca están en un único archivo: [`src/config/brand.ts`](src/config/brand.ts). Ahí puedes cambiar el nombre, el titular, la descripción (se inyecta en el `<title>` y la meta description de `index.html` durante el build), los enlaces de la cabecera, el enlace de apoyo opcional y el prefijo de los archivos descargados.

## Despliegue

Cada push a `main` ejecuta el workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): typecheck, lint, tests y build, y publica `dist/` en GitHub Pages. Si cambias el nombre del repositorio, actualiza `base` en `vite.config.ts`.

## Licencia

[MIT](LICENSE) © 2026 Carlos Peinado

Incluye software de terceros con sus propias licencias: [public/licencias.txt](public/licencias.txt).
