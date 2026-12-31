/** Las reglas del arbol. Puro: no dibuja ni sabe de turnos o puntos de investigacion, que se conectan despues. */
import type { Bando } from "../motor.ts";
import { ISLAS, NODOS, type Nodo, type Rama, type Visibilidad } from "./nodos.ts";

export interface Arbol {
  /** Lo que investigo cada bando en esta era. */
  sabe: [string[], string[]];
  /** Convergencias que el jugador ya descubrio. Pasan de una era a la otra: despues se ven en silueta. */
  vistos: string[];
}
export const plantar = (vistos: string[] = []): Arbol => ({ sabe: [[], []], vistos: [...vistos] });

const POR_ID = new Map(NODOS.map((n) => [n.id, n]));
export const nodoDe = (id: string): Nodo | undefined => POR_ID.get(id);

/** `desde: null` es la moneda. */
export interface Camino { desde: Nodo | null; hasta: Nodo }
export const CAMINOS: Camino[] = NODOS.flatMap((hasta): Camino[] => (hasta.desde.length ? hasta.desde.map((id) => ({ desde: POR_ID.get(id)!, hasta })) : [{ desde: null, hasta }]));

const VECINOS = new Map(NODOS.map((n) => [n.id, CAMINOS.flatMap(({ desde, hasta }) => (desde === n ? [hasta.id] : hasta === n && desde ? [desde.id] : []))]));

export const RAMA_DE = ["astral", "umbral"] as const;
/** La rama del otro bando se ve, pero se aprende conquistando. */
export const ajena = (n: Nodo, bando: Bando): boolean => n.rama === RAMA_DE[bando === 0 ? 1 : 0];

/** Se cumplio lo que pide? El tronco sale de la moneda, una convergencia necesita todas sus puntas y el resto, una vecina. */
function alcanzable(n: Nodo, sabe: Set<string>): boolean {
  if (!n.desde.length) return true;
  return n.rama === "convergencia" ? n.desde.every((d) => sabe.has(d)) : VECINOS.get(n.id)!.some((v) => sabe.has(v));
}

export type EstadoNodo = Visibilidad | "disponible" | "investigado";
export function estadoDe({ sabe, vistos }: Arbol, bando: Bando, n: Nodo): EstadoNodo {
  const propios = new Set(sabe[bando]);
  if (propios.has(n.id)) return "investigado";
  if (alcanzable(n, propios)) return "disponible";
  return n.visibilidad === "oculto" && vistos.includes(n.id) ? "silueta" : n.visibilidad;
}

export type EstadoCamino = { visible: Visibilidad; /** null: sin conectar. */ color: Exclude<Rama, "tronco"> | null };
export function estadoDelCamino(arbol: Arbol, bando: Bando, { desde, hasta }: Camino): EstadoCamino {
  const puntas = [desde, hasta].flatMap((n) => (n ? [n] : []));
  const estados = puntas.map((n) => estadoDe(arbol, bando, n));
  const conectado = estados.every((e) => e === "investigado");
  const visible = conectado ? "visible" : hasta.camino ?? (estados.includes("oculto") ? "oculto" : estados.includes("silueta") ? "silueta" : "visible");
  if (!conectado) return { visible, color: null };
  const rama = puntas.map((n) => n.rama).sort((a, b) => PESO[b] - PESO[a])[0];
  return { visible, color: rama === "tronco" ? RAMA_DE[bando] : rama };
}
const PESO: Record<Rama, number> = { tronco: 0, astral: 1, umbral: 1, convergencia: 2 };

/** Agrega o saca un nodo. Al sacar uno se pierden los que solo llegaban a traves de el. null: no se puede. */
export function marcar(arbol: Arbol, bando: Bando, id: string, si: boolean): Arbol | null {
  const n = POR_ID.get(id);
  if (!n || estadoDe(arbol, bando, n) !== (si ? "disponible" : "investigado")) return null;
  let suyos: string[];
  if (si) suyos = [...arbol.sabe[bando], id];
  else {
    // Se vuelve a caminar desde la moneda con lo que queda.
    const quedan = NODOS.filter((x) => x.id !== id && arbol.sabe[bando].includes(x.id));
    const llego = new Set<string>();
    for (let antes = -1; antes !== llego.size; ) {
      antes = llego.size;
      for (const x of quedan) if (alcanzable(x, llego)) llego.add(x.id);
    }
    suyos = arbol.sabe[bando].filter((x) => llego.has(x));
  }
  const sabe = arbol.sabe.map((s, b) => (b === bando ? suyos : s)) as Arbol["sabe"];
  const tiene = new Set(suyos);
  const nuevos = NODOS.filter((x) => x.visibilidad === "oculto" && !arbol.vistos.includes(x.id) && alcanzable(x, tiene)).map((x) => x.id);
  return { sabe, vistos: [...arbol.vistos, ...nuevos] };
}

/** Cuantos nodos hay entre la moneda y la punta de una isla, para encuadrar. */
export const ALCANCE = Math.max(...NODOS.map(({ en: [a, u] }) => a + Math.abs(u) / 2));

/** Coordenadas del hexagono, en pasos hacia la derecha y en diagonal hacia abajo a la derecha. */
export type Hex = [q: number, r: number];
/** Un sexto de vuelta por cada isla. La grilla encaja exacta. */
const girar = ([q, r]: Hex, veces: number): Hex => { for (let i = 0; i < veces; i++) [q, r] = [-r, q + r]; return [q, r]; };
export function hexDe({ isla, en: [adelante, costado] }: Pick<Nodo, "isla" | "en">): Hex {
  // Hacia arriba es la diagonal (1, -1) y hacia abajo, (0, 1).
  const local: Hex = costado >= 0 ? [adelante + costado, -costado] : [adelante, -costado];
  // La primera isla arriba a la izquierda, y las demas como las agujas del reloj.
  return girar(local, (ISLAS.indexOf(isla) + 4) % 6);
}
/** Centro del hexagono, con hexagonos de ancho 1. */
export const centro = ([q, r]: Hex): [number, number] => [q + r / 2, (r * Math.sqrt(3)) / 2];
