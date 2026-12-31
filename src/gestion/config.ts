/** Todos los numeros de la campania. Provisorios: se ajustan simulando. Las reglas estan en partida.ts. */
import type { PorTipo } from "../tipos.ts";
import type { Porte } from "./edificios.ts";

export * from "./edificios.ts";
export * from "./sinergias.ts";

export interface Config {
  version: number;
  turnosPorCara: number;
  /** Lo que tiene cada reino antes de su primer cobro, y lo que da su cuartel general al abrir cada turno propio. */
  inicio: { oro: number; pr: number };
  renta: { oro: number; pr: number };
  precioPR: number;
  nivelMaximoEdificio: number;
  /** PR que se pueden mandar, como mucho, contra los goblins de cada lugar y a la batalla final. Contra un edificio, los de su guarnicion. */
  tope: { goblins: number[]; final: number };
  /** El nivel 5 es el batallon completo del simulador; cada nivel suma un quinto. */
  nivelMaximoTropa: number;
  /** Oro para que los batallones pasen a cada nivel, desde el 2. Provisorio: despues sera tecnologia. */
  entrenar: number[];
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
  nivelMaximoEdificio: 5,
  tope: { goblins: [15, 20, 20, 25, 30], final: 100 },
  nivelMaximoTropa: 5,
  entrenar: [40, 70, 110, 160],
  goblins: [6, 8, 8, 10, 12],
  porte: { chico: 6, mediano: 9, grande: 12 },
  guarnicion: [1, 1.5, 2, 2.5, 3],
  reconstruir: 50,
  defensa: 15,
  botin: 5,
  experiencia: [0, 15, 40, 80, 140],
  descuentoMaximo: 75,
};

/** PR de un batallon completo, igual que en el simulador. */
export const PRECIO_COMPLETO: PorTipo<number> = [16, 22, 15, 42];
