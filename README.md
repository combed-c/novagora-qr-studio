# Novagora QR Studio

Generador de códigos QR visuales que funciona **100 % en el navegador**: convierte una imagen en un código QR que se puede escanear. La imagen nunca sale de tu equipo; no hay servidor, ni subidas, ni analítica.

**En directo:** https://combed-c.github.io/novagora-qr-studio/

## Funciones principales

- **Enlace**: escribe la URL de destino (también admite esquemas como `mailto:` o `tel:`); si falta el esquema, se añade `https://`. QR de nivel H y UTF-8.
- **Imagen**: arrastra o elige una foto y ajústala (zoom, posición, brillo, contraste, saturación y opacidad).
- **Sujeto**: marca la zona importante de la imagen con una elipse o un rectángulo (o sin sujeto), con borde suave y tamaño de punto distinto dentro y fuera, para que la imagen se vea sin romper el código.
- **Protección de escaneo**: mantiene un tamaño mínimo de punto y los patrones del QR legibles.
- **Comprobación real**: decodifica el resultado a varios tamaños y muestra si el QR se puede leer.
- **Arrastre en la vista previa**: mueve la imagen o el sujeto directamente con el ratón, el dedo o el teclado.
- **Exportación PNG** en formato tarjeta o sello, a escala 1×–8×.
- **Restablecer** todos los ajustes con opción de deshacer.
- Interfaz en español, accesible y adaptada a móvil.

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
| `npm test`          | Tests con Vitest (motor, verificación y estado)    |
| `npm run build`     | Comprobación de tipos y build de producción en `dist/` |
| `npm run preview`   | Sirve el build de `dist/` en local                 |
| `npm run lint`      | ESLint                                             |
| `npm run typecheck` | TypeScript sin emitir archivos                     |

## Estructura

```
src/
  engine/       Motor: matriz QR, máscara del sujeto, protección y render en canvas / exportación PNG
  verify/       Verificación de escaneo (decodifica el render a varios tamaños)
  components/   Interfaz React (controles, vista previa, exportación, FAQ)
  state/        Reducer del estudio y hooks (render, arrastre, comprobación de escaneo)
  styles/       Tokens de diseño y estilos globales
  config/
    brand.ts    Textos y enlaces de marca
    faq.ts      Preguntas frecuentes
tests/          Tests de escaneo de extremo a extremo
```

## Personalizar la marca

Todos los textos y enlaces de marca están en un único archivo: [`src/config/brand.ts`](src/config/brand.ts). Ahí puedes cambiar el nombre, el titular, la descripción (se inyecta en el `<title>` y la meta description de `index.html` durante el build), los enlaces de la cabecera, el enlace de apoyo opcional y el prefijo de los archivos descargados.

## Despliegue

Cada push a `main` ejecuta el workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): typecheck, lint, tests y build, y publica `dist/` en GitHub Pages. Si cambias el nombre del repositorio, actualiza `base` en `vite.config.ts`.

## Licencia

[MIT](LICENSE) © 2026 Carlos Peinado
