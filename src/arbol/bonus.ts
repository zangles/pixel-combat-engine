/**
 * La salida del arbol: una lista de bonus con nombre y numero. No sabe quien los usa ni como, igual que con las condiciones
 * no sabe de donde salen. Quien los recibe los traduce a sus propias reglas.
 */
import type { Bando } from "../motor.ts";
import type { Arbol } from "./arbol.ts";
import type { Valores } from "./condiciones.ts";
import { NODOS } from "./nodos.ts";

export interface Bonus {
  id: string;
  valor: number;
  /** Solo para un tipo de tropa. */
  tropa?: number;
  /** Se multiplica por lo que valga esa condicion. */
  por?: string;
}

/** Todo lo que da el arbol de un bando, ya multiplicado y sumado. Los numeros se piden solo si alguno depende de ellos. */
export function bonusDe(arbol: Arbol, bando: Bando, valores: () => Valores): Bonus[] {
  const sabe = new Set(arbol.sabe[bando]);
  const juntos = new Map<string, Bonus>();
  if (sabe.size) for (const { id, valor, tropa, por } of NODOS.flatMap((n) => (sabe.has(n.id) ? n.da ?? [] : []))) {
    const clave = `${id}/${tropa ?? ""}`;
    juntos.set(clave, { id, valor: (juntos.get(clave)?.valor ?? 0) + valor * (por ? valores()[por] ?? 0 : 1), ...(tropa === undefined ? {} : { tropa }) });
  }
  return [...juntos.values()].filter((b) => b.valor);
}
