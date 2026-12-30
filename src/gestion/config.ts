/** Todos los numeros de la campania. Provisorios: se ajustan simulando. Las reglas estan en partida.ts. */
import type { IdAtributo } from "../modificadores.ts";
import type { PorTipo, Tipo } from "../tipos.ts";
import { ARQUERO as A, CABALLERIA as C, INFANTERIA as I, MAGO as M } from "../tipos.ts";

export interface Efecto {
  oro?: number;
  pr?: number;
  /** Mejora para todas las batallas del bando. */
  combate?: { atributo: IdAtributo; valor: number; tipo?: Tipo };
}
export interface FichaEdificio { nombre: string; oro: number; turnos: number; /** Por cada nivel. */ efecto: Efecto }

export const EDIFICIOS = {
  mercado: { nombre: "Mercado", oro: 20, turnos: 2, efecto: { oro: 5 } },
  granero: { nombre: "Granero", oro: 15, turnos: 1, efecto: { pr: 1 } },
  cuartel: { nombre: "Cuartel local", oro: 25, turnos: 2, efecto: { pr: 2 } },
  herreria: { nombre: "Herrería", oro: 25, turnos: 2, efecto: { combate: { atributo: "ataque", valor: 5, tipo: I } } },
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
  /** Tropas goblin segun la fuerza del campamento, y la fuerza de los cinco de cada zona. */
  goblins: { fuerzas: Tipo[][]; nivelTropa: number; vida: number; campamentos: Record<IdZona, number[]> };
  /** Quien defiende un lugar propio: sin edificio, y con uno de nivel 1, 2 y 3. No gasta PR del defensor. */
  guarnicion: Tipo[][];
  /** Oro por nivel al destruir. */
  botin: number;
}

export const CONFIG_GESTION: Config = {
  version: 1,
  turnosPorCara: 20,
  inicio: { oro: 60, pr: 20 },
  renta: { oro: 10, pr: 4 },
  precioPR: 4,
  nivelMaximoEdificio: 3,
  cupo: 6,
  nivelMaximoTropa: 5,
  entrenar: [40, 70, 110, 160],
  goblins: {
    fuerzas: [[I], [I, I], [I, I, A], [I, I, A, A], [I, I, A, C, M]],
    nivelTropa: 1,
    vida: -20,
    campamentos: {
      Albor: [1, 1, 1, 2, 2],
      Fresneda: [1, 2, 2, 2, 3],
      Valdepuente: [2, 2, 3, 3, 3],
      "Risco Alto": [2, 3, 3, 4, 4],
      Umbra: [3, 4, 4, 5, 5],
    },
  },
  guarnicion: [[I], [I, A], [I, I, A], [I, I, A, C]],
  botin: 5,
};

/** PR de un batallon completo, igual que en el simulador. */
export const PRECIO_COMPLETO: PorTipo<number> = [16, 22, 15, 42];
