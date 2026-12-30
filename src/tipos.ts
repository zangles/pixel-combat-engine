/** Tipos de unidad. */
export const INFANTERIA = 0;
export const ARQUERO = 1;
export const CABALLERIA = 2;
export const MAGO = 3;
export type Tipo = typeof INFANTERIA | typeof ARQUERO | typeof CABALLERIA | typeof MAGO;
export const TIPOS = [INFANTERIA, ARQUERO, CABALLERIA, MAGO] as const;
/** Un valor por cada Tipo. */
export type PorTipo<T> = [infanteria: T, arquero: T, caballeria: T, mago: T];

/** Puntos que puede tener una ruta con todas las mejoras. */
export const TRAMOS_MAXIMOS = 3;
