/**
 * Que decide un batallon por su cuenta. El motor pregunta y ejecuta: moverse, chocar y herir no se resuelven aca.
 * No depende del tipo de unidad: cualquier batallon puede llevar cualquier comportamiento.
 * Para sumar uno, alcanza con agregarlo a COMPORTAMIENTOS.
 */
import { ARQUERO, MAGO, type PorTipo, type Tipo } from "./tipos.ts";

export interface Comportamiento {
  nombre: string;
  /**
   * Por cuanto multiplicar la distancia a un enemigo al elegir objetivo: 1 = tal cual, 3 = como si estuviera
   * tres veces mas lejos. Nunca menor que 1, porque la busqueda descarta candidatos por distancia real.
   */
  recargo(enemigo: Tipo): number;
  descripcion: string;
  /**
   * Hasta que distancia de su puesto (el punto a defender o, si no se marco, donde lo desplegaron) sale a buscar enemigos. Si el objetivo esta mas
   * lejos, vuelve al puesto, salvo que le esten disparando desde afuera. Sin definir, persigue siempre.
   */
  zona?: number;
  /** No busca enemigos hasta ocupar su lugar en la formacion por primera vez. */
  esperarPuesto?: boolean;
}

const guardia = {
  nombre: "Guardia",
  descripcion: "Defiende el punto que marques. Si le disparan de lejos, sale a responder.",
  recargo: () => 1,
  zona: 25,
};

export const COMPORTAMIENTOS = {
  asalto: {
    nombre: "Asalto",
    descripcion: "Va al enemigo más cercano y lo persigue.",
    recargo: () => 1,
  },
  caceria: {
    nombre: "Cacería",
    descripcion: "Busca arqueros y magos, salvo que otro esté mucho más cerca.",
    recargo: (enemigo) => (enemigo === ARQUERO || enemigo === MAGO ? 1 : 3),
  },
  guardia,
  tomarPosicion: {
    ...guardia,
    nombre: "Tomar posición",
    descripcion: "Avanza sin atacar hasta el punto marcado. Al llegar, actúa como Guardia.",
    esperarPuesto: true,
  },
} satisfies Record<string, Comportamiento>;

export type IdComportamiento = keyof typeof COMPORTAMIENTOS;

/** El que trae cada tipo al agregarlo. */
export const HABITUAL: PorTipo<IdComportamiento> = ["asalto", "asalto", "caceria", "asalto"];
