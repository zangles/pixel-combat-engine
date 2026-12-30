/**
 * Que sabe un bando del despliegue rival antes de empezar. Puro y solo para mostrar: el motor no lo usa.
 * El espionaje propio revela y el del rival oculta la mitad de lo suyo.
 */
import { crearAzar } from "./azar.ts";
import { nivelOrden, type Modificador } from "./modificadores.ts";
import type { Bloque, Tramo } from "./motor.ts";

/** Que se conoce en cada nivel. Cada uno incluye lo de los anteriores. */
export const NIVELES = {
  [-2]: "solo posiciones",
  [-1]: "tropas",
  0: "tropas y efectos",
  1: "comportamiento",
  2: "primer movimiento",
  3: "dos movimientos",
  4: "planificación completa",
} as const;
export type Nivel = keyof typeof NIVELES;

/** Lo que se conoce de un batallon rival. Lo que falta esta marcado: nunca se confunde con que no exista. */
export interface Visto {
  tipo: boolean;
  comportamiento: boolean;
  /** Los movimientos conocidos, desde el primero. */
  ruta: Tramo[];
  /** La ruta conocida es toda la que hay? Si no, puede seguir. */
  rutaCompleta: boolean;
}

/** De -2 a 4, de a medio nivel. Con medio nivel, la mitad de los batallones se ve con el de arriba y el resto con el de abajo. */
export const espionajeEfectivo = (propios: Modificador[], rivales: Modificador[]): number =>
  nivelOrden(propios, "espionaje") - nivelOrden(rivales, "espionaje") / 2;

/** `efectos`: los del rival. Quien los conoce tambien sabe que ordenes no puede dar: sin puntos de ruta, no hay ruta que esconder. */
export function mirar({ ruta = [] }: Pick<Bloque, "ruta">, nivel: Nivel, efectos: Modificador[]): Visto {
  const conoceEfectos = nivel >= 0;
  const soloAsalto = nivelOrden(efectos, "caceria") === 0 && nivelOrden(efectos, "guardia") === 0;
  const alcanza = nivel === 4 ? Infinity : Math.max(0, nivel - 1);
  const conocida = ruta.slice(0, alcanza);
  return {
    tipo: nivel >= -1,
    comportamiento: nivel >= 1 || (conoceEfectos && soloAsalto),
    ruta: conocida,
    rutaCompleta: ruta.length < alcanza || (conoceEfectos && conocida.length >= nivelOrden(efectos, "ruta")),
  };
}

/** La mitad, redondeada para arriba, elegida por la semilla: siempre la misma, para que reabrir no revele el resto. */
function mitad(cuantos: number, semilla: string): Set<number> {
  const orden = Array.from({ length: cuantos }, (_, i) => ({ i, suerte: crearAzar(`${semilla}/${i}`, "espionaje")() }));
  orden.sort((a, b) => a.suerte - b.suerte || a.i - b.i);
  return new Set(orden.slice(0, Math.ceil(cuantos / 2)).map(({ i }) => i));
}

/** Lo que se conoce de cada batallon rival, en el mismo orden. */
export function espiar(rivales: Bloque[], efectos: Modificador[], efectivo: number, semilla: string): Visto[] {
  const bajo = Math.floor(efectivo) as Nivel;
  const alto = Math.ceil(efectivo) as Nivel;
  const mejores = mitad(rivales.length, semilla);
  return rivales.map((b, i) => mirar(b, mejores.has(i) ? alto : bajo, efectos));
}

/** Los efectos rivales conocidos. Con menos de cero puede haber mas. */
export function espiarEfectos(rivales: Modificador[], efectivo: number, semilla: string): Modificador[] {
  if (efectivo <= -1) return [];
  if (efectivo >= 0) return rivales;
  const mejores = mitad(rivales.length, `${semilla}/efectos`);
  return rivales.filter((_, i) => mejores.has(i));
}

export function describir(efectivo: number): string {
  const bajo = NIVELES[Math.floor(efectivo) as Nivel];
  const alto = NIVELES[Math.ceil(efectivo) as Nivel];
  return bajo === alto ? bajo : `${bajo}; de la mitad, ${alto}`;
}
