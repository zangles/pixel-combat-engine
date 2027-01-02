/** Traduce los bonus del arbol a los efectos que ya entienden la campania y el combate, los mismos que dan edificios y sinergias. */
import { bonusDe, type Bonus } from "../arbol/bonus.ts";
import { valoresDe } from "../arbol/condiciones.ts";
import { ATRIBUTOS, type IdAtributo } from "../modificadores.ts";
import type { Bando } from "../motor.ts";
import type { Tipo } from "../tipos.ts";
import { condicionesDe } from "./condiciones.ts";
import type { Config } from "./config.ts";
import { AJUSTES, type Efecto, type IdAjuste } from "./edificios.ts";
import type { Estado } from "./partida.ts";

export type Destino = "combate" | "campania";
/**
 * `oro` y `pr` son por turno; `combate/...` lleva un atributo de src/modificadores.ts, y `regla/...`, un ajuste de
 * edificios.ts. null: nadie sabe que hacer con ese bonus.
 */
export function traducir({ id, valor, tropa }: Bonus): { destino: Destino; efecto: Efecto } | null {
  const [clase, cual] = id.split("/");
  if (id === "oro" || id === "pr" || id === "pi") return { destino: "campania", efecto: { [id]: valor } };
  if (clase === "regla" && Object.hasOwn(AJUSTES, cual)) return { destino: "campania", efecto: { ajuste: { id: cual as IdAjuste, valor } } };
  if (clase === "combate" && Object.hasOwn(ATRIBUTOS, cual)) return { destino: "combate", efecto: { combate: { atributo: cual as IdAtributo, valor, ...(tropa === undefined ? {} : { tipo: tropa as Tipo }) } } };
  return null;
}

export const efectosDelArbol = (estado: Estado, bando: Bando, cfg: Config): { efecto: Efecto; veces: number }[] =>
  bonusDe(estado.arbol, bando, () => valoresDe(condicionesDe(estado, bando, cfg))).flatMap((b) => {
    const t = traducir(b);
    return t ? [{ efecto: t.efecto, veces: 1 }] : [];
  });
