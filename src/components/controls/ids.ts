/** Ids de elementos a los que se lleva el foco desde otros apartados. */
import type { ContentTypeId } from '../../types';

export const CONTENT_SELECT_ID = 'content-type';
export const FIT_NOTICE_ID = 'fit-notice';

export const fieldId = (content: ContentTypeId, name: string): string => `f-${content}-${name}`;
/** Plegable «Más datos» de un contenido. */
export const moreId = (content: ContentTypeId): string => `more-${content}`;

/** «01» */
export const sectionNumber = (n: number): string => String(n).padStart(2, '0');
