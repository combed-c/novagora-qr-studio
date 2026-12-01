/** Preguntas frecuentes (textos propios, design.md §9). */
export interface FaqItem {
  q: string;
  a: string;
}

export const faq: readonly FaqItem[] = [
  {
    q: '¿Cuánto cuesta?',
    a: 'Nada. Puedes crear y descargar todos los códigos que quieras, sin registrarte.',
  },
  {
    q: '¿El código deja de funcionar con el tiempo?',
    a: 'No caduca. El código guarda el enlace tal cual, sin intermediarios: seguirá funcionando mientras exista la página a la que lleva.',
  },
  {
    q: '¿Y si el enlace cambia cuando ya lo he impreso?',
    a: 'El código no se puede cambiar: lleva el enlace tal cual. Si crees que el destino cambiará, usa un enlace que puedas redirigir (una página tuya o un acortador con cuenta) y cambia el destino desde ahí.',
  },
  {
    q: '¿Cómo compruebo que el código funciona?',
    a: 'La vista previa calcula el contraste de los puntos e intenta leer el código a varios tamaños, como haría un móvil. Aun así, pruébalo con dos móviles distintos antes de imprimir.',
  },
  {
    q: '¿Con qué imágenes queda mejor?',
    a: 'Las que tienen un sujeto bien definido y un fondo sencillo. Las imágenes muy oscuras o con mucho detalle necesitan más protección de escaneo.',
  },
  {
    q: '¿Mi imagen se sube a algún servidor?',
    a: 'No. La imagen se procesa en tu propio navegador: no se envía a ningún sitio ni queda guardada fuera de tu equipo.',
  },
  {
    q: '¿Puedo usar los códigos en proyectos comerciales?',
    a: 'Sí. Puedes usarlos en carteles, envases, tarjetas o cualquier proyecto de pago. Eso sí: necesitas ser el autor de la imagen o tener permiso para usarla.',
  },
];
