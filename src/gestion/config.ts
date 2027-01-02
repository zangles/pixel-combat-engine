/** Todos los numeros de la campania. Provisorios: se ajustan simulando. Las reglas estan en partida.ts. */
import type { PorTipo } from "../tipos.ts";
import type { ClaseCosto, IdIsla } from "../arbol/nodos.ts";
import type { Porte, IdEdificio } from "./edificios.ts";

export * from "./edificios.ts";
export * from "./sinergias.ts";

export interface Config {
  version: number;
  turnosPorCara: number;
  /** Lo que tiene cada reino antes de su primer cobro, y lo que da su cuartel general al abrir cada turno propio. */
  inicio: { oro: number; pr: number };
  renta: { oro: number; pr: number };
  precioPR: number;
  investigacion: {
    inicio: number; cuartel: number; precio: number; esperas: number;
    progreso: number; velocidad: number;
    ruina: number; influencia: number; porNivel: number;
    produccion: Partial<Record<IdEdificio, number>>;
    tarifas: Record<ClaseCosto, { pi: number; turnos: number; afinidad: number }>;
  };
  nivelMaximoEdificio: number;
  /** PR que se pueden mandar, como mucho, contra los goblins de cada lugar y a la batalla final. Contra un edificio, los de su guarnicion. */
  tope: { goblins: number[]; final: number };
  /** PR con los que defienden los goblins cada uno de los cinco lugares, igual en todas las zonas. */
  goblins: number[];
  /** Guarnicion que se paga al construir segun el porte del edificio, y por cuanto se multiplica en cada nivel. */
  porte: Record<Porte, number>;
  guarnicion: number[];
  /** Que parte del oro que costo un edificio hay que pagar para reconstruir su ruina, en porcentaje. */
  reconstruir: number;
  /** Porcentaje de defensa por nivel que da el edificio a su guarnicion. Es la ventaja de haber llegado primero. */
  defensa: number;
  /** Oro por nivel al destruir. */
  botin: number;
  /** EXP con la que una sinergia llega a cada nivel, del 1 al 5. Suma 1 por turno propio y por zona que la tenga. */
  experiencia: number[];
  /** Tope de cualquier descuento, en porcentaje. */
  descuentoMaximo: number;
}

export const CONFIG_GESTION: Config = {
  version: 2,
  turnosPorCara: 20,
  inicio: { oro: 60, pr: 20 },
  renta: { oro: 10, pr: 4 },
  precioPR: 4,
  investigacion: {
    inicio: 0, cuartel: 1, precio: 5, esperas: 3,
    progreso: 100, velocidad: 0, // porcentaje adicional
    ruina: 1, influencia: 1, porNivel: 1,
    produccion: { laboratorio: 2, biblioteca: 1, "laboratorio-alquimico": 1 },
    tarifas: {
      inicial: { pi: 2, turnos: 0, afinidad: 0 },
      menor: { pi: 3, turnos: 1, afinidad: 1 },
      mayor: { pi: 6, turnos: 2, afinidad: 2 },
      especializacion: { pi: 10, turnos: 3, afinidad: 3 },
      convergencia: { pi: 12, turnos: 3, afinidad: 0 },
      legendaria: { pi: 20, turnos: 4, afinidad: 3 },
    },
  },
  nivelMaximoEdificio: 5,
  tope: { goblins: [15, 20, 20, 25, 30], final: 100 },
  goblins: [6, 8, 8, 10, 12],
  porte: { chico: 6, mediano: 9, grande: 12 },
  guarnicion: [1, 1.5, 2, 2.5, 3],
  reconstruir: 50,
  defensa: 15,
  botin: 5,
  experiencia: [0, 15, 40, 80, 140],
  descuentoMaximo: 75,
};

/** Especialidad provisional de cada edificio al conquistarlo. */
export const ISLA_EDIFICIO: Record<IdEdificio, IdIsla> = {
  mercado: "economia", granero: "economia", almacen: "economia", molino: "economia", aserradero: "economia", mina: "economia",
  cuartel: "guerra", herreria: "guerra", "campo-de-tiro": "guerra", "fundicion-infernal": "guerra", "forja-volcanica": "guerra",
  "orden-de-paladines": "guerra", "foso-de-entrenamiento": "guerra",
  torre: "tactica", establo: "tactica", "academia-militar": "tactica", bastion: "tactica", puente: "tactica", taller: "tactica",
  biblioteca: "inteligencia", "gremio-de-espias": "inteligencia", "gremio-de-asesinos": "inteligencia",
  campanario: "inteligencia", "nido-de-sombras": "inteligencia",
  laboratorio: "quimica", "laboratorio-alquimico": "quimica", hospital: "quimica",
  catedral: "mistica", "santuario-solar": "mistica", "prisma-astral": "mistica", necropolis: "mistica",
  "santuario-lunar": "mistica", "altar-de-sangre": "mistica",
};

/** PR de un batallon completo, igual que en el simulador. */
export const PRECIO_COMPLETO: PorTipo<number> = [16, 22, 15, 42];
