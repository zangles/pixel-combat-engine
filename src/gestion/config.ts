/** Todos los numeros de la campania. Provisorios: se ajustan simulando. Las reglas estan en partida.ts. */
import type { IdAtributo } from "../modificadores.ts";
import type { PorTipo, Tipo } from "../tipos.ts";
import { ARQUERO as A, INFANTERIA as I } from "../tipos.ts";

export interface Efecto {
  oro?: number;
  pr?: number;
  /** Mejora para todas las batallas del bando. */
  combate?: { atributo: IdAtributo; valor: number; tipo?: Tipo };
}
export interface FichaEdificio {
  nombre: string;
  oro: number;
  turnos: number;
  /** Lo que suma cada nivel segun la mejora elegida. La base la eligen los dos; la astral, solo el heroe, y la umbral, solo el villano. */
  base: Efecto;
  astral: Efecto;
  umbral: Efecto;
}

/** Provisorios: el catalogo todavia no esta definido. */
export const EDIFICIOS = {
  mercado: {
    nombre: "Mercado", oro: 20, turnos: 2, base: { oro: 5 },
    astral: { combate: { atributo: "defensa", valor: 3 } }, umbral: { combate: { atributo: "velocidad", valor: 3 } },
  },
  granero: {
    nombre: "Granero", oro: 15, turnos: 1, base: { pr: 1 },
    astral: { combate: { atributo: "vida", valor: 3 } }, umbral: { combate: { atributo: "ataque", valor: 3 } },
  },
  cuartel: {
    nombre: "Cuartel local", oro: 25, turnos: 2, base: { pr: 2 },
    astral: { combate: { atributo: "defensa", valor: 5, tipo: I } }, umbral: { combate: { atributo: "cadencia", valor: 5, tipo: I } },
  },
  herreria: {
    nombre: "Herrería", oro: 25, turnos: 2, base: { combate: { atributo: "ataque", valor: 5, tipo: I } },
    astral: { combate: { atributo: "vida", valor: 5, tipo: I } }, umbral: { combate: { atributo: "embestida", valor: 10 } },
  },
  arqueria: {
    nombre: "Arquería", oro: 25, turnos: 2, base: { combate: { atributo: "ataque", valor: 5, tipo: A } },
    astral: { combate: { atributo: "alcance", valor: 4, tipo: A } }, umbral: { combate: { atributo: "cadencia", valor: 5, tipo: A } },
  },
} satisfies Record<string, FichaEdificio>;
export type IdEdificio = keyof typeof EDIFICIOS;

export const BENDICIONES = {
  prosperidad: { nombre: "Prosperidad", descuento: 0.15, ataque: 0 },
  supremacia: { nombre: "Supremacía militar", descuento: 0, ataque: 20 },
} as const;
export type IdBendicion = keyof typeof BENDICIONES;

export const ZONAS = ["Albor", "Fresneda", "Valdepuente", "Risco Alto", "Umbra"] as const;
export type IdZona = (typeof ZONAS)[number];

export interface Config {
  version: number;
  turnosPorCara: number;
  /** Lo que tiene cada reino antes de su primer cobro, y lo que da su cuartel general al abrir cada turno propio. */
  inicio: { oro: number; pr: number };
  renta: { oro: number; pr: number };
  precioPR: number;
  nivelMaximoEdificio: number;
  /** Batallones que entran en una batalla de campania. */
  cupo: number;
  /** El nivel 5 es el batallon completo del simulador; cada nivel suma un quinto. */
  nivelMaximoTropa: number;
  /** Oro para que los batallones pasen a cada nivel, desde el 2. Provisorio: despues sera tecnologia. */
  entrenar: number[];
  /** PR con los que defienden los goblins cada uno de los cinco lugares. Tienen que costar parecido a los del otro bando. */
  goblins: Record<IdZona, number[]>;
  /**
   * Guarnicion que se paga al construir, segun el nivel del edificio, como multiplo de los goblins que habia en ese
   * lugar: quien venga a quitarlo enfrenta lo mismo que costo conseguirlo.
   */
  guarnicion: number[];
  /** Porcentaje de defensa por nivel que da el edificio a su guarnicion. Es la ventaja de haber llegado primero. */
  defensa: number;
  /** Oro por nivel al destruir. */
  botin: number;
}

export const CONFIG_GESTION: Config = {
  version: 1,
  turnosPorCara: 20,
  inicio: { oro: 60, pr: 20 },
  renta: { oro: 10, pr: 4 },
  precioPR: 4,
  nivelMaximoEdificio: 5,
  cupo: 6,
  nivelMaximoTropa: 5,
  entrenar: [40, 70, 110, 160],
  goblins: {
    Albor: [4, 6, 6, 8, 8],
    Fresneda: [6, 8, 8, 10, 12],
    Valdepuente: [8, 10, 12, 14, 14],
    "Risco Alto": [10, 12, 14, 18, 18],
    Umbra: [14, 16, 20, 24, 26],
  },
  guarnicion: [1, 1.5, 2, 2.5, 3],
  defensa: 15,
  botin: 5,
};

/** PR de un batallon completo, igual que en el simulador. */
export const PRECIO_COMPLETO: PorTipo<number> = [16, 22, 15, 42];
