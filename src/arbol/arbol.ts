/** Las reglas del arbol. Puro: no dibuja ni sabe de turnos o puntos de investigacion, que se conectan despues. */
import type { Bando } from "../motor.ts";
import { cumpleTodo, type Valores } from "./condiciones.ts";
import { HORIZONTE, ISLAS, NODOS, type Nodo, type Rama, type Visibilidad } from "./nodos.ts";

export interface Arbol {
  /** Lo que investigo cada bando en esta era. */
  sabe: [string[], string[]];
  /** Lo que estaba oculto y el jugador ya descubrio. Pasa de una era a la otra. */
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

/** El chico llena su hexagono y el grande es la mitad mas ancho. En hexagonos. */
export const RADIOS = { chico: 0.511, grande: 0.7665 };
/** Hasta donde llega el horizonte, en hexagonos desde la moneda. Es el mismo para los dos personajes. */
export const horizonte = (valores: Valores): number => HORIZONTE.inicio + ((valores[HORIZONTE.de] ?? 0) / HORIZONTE.cada) * HORIZONTE.crece;
export const lejos = (n: Nodo): number => Math.hypot(...centro(hexDe(n)));
/** Un nodo sale de la niebla cuando el circulo lo contiene entero. */
const borde = (n: Nodo): number => lejos(n) + RADIOS[n.tamanio] - 1e-9;
/** Cuanto hace falta juntar para que la niebla deje ver el proximo nodo. null: no queda ninguno que se intuya. */
export function proximo(arbol: Arbol, bando: Bando, valores: Valores): number | null {
  const tapados = NODOS.filter((n) => estadoDe(arbol, bando, n, valores) === "niebla").map(borde);
  return tapados.length ? Math.ceil(((Math.min(...tapados) - HORIZONTE.inicio) / HORIZONTE.crece) * HORIZONTE.cada) : null;
}
/** Algun nodo salio de la niebla entre un momento y otro? */
export const seAmplio = (arbol: Arbol, bando: Bando, antes: Valores, ahora: Valores): boolean =>
  horizonte(ahora) > horizonte(antes) && NODOS.some((n) => estadoDe(arbol, bando, n, { ...ahora, [HORIZONTE.de]: antes[HORIZONTE.de] ?? 0 }) === "niebla" && estadoDe(arbol, bando, n, ahora) !== "niebla");

/** niebla: hay algo, pero esta mas alla del horizonte. trabado: se llego hasta el, pero le faltan condiciones. */
export type EstadoNodo = Visibilidad | "niebla" | "trabado" | "disponible" | "investigado";
export function estadoDe({ sabe, vistos }: Arbol, bando: Bando, n: Nodo, valores: Valores): EstadoNodo {
  const propios = new Set(sabe[bando]);
  if (propios.has(n.id)) return "investigado";
  // Lo que revelo un acontecimiento queda a la vista; una convergencia olvidada, en silueta.
  if (n.revela && !vistos.includes(n.id) && !cumpleTodo(n.revela, valores)) return "oculto";
  const llega = alcanzable(n, propios);
  if (!llega && n.visibilidad === "oculto" && !vistos.includes(n.id)) return "oculto";
  if (borde(n) > horizonte(valores)) return "niebla";
  if (llega) return cumpleTodo(n.pide, valores) ? "disponible" : "trabado";
  return n.visibilidad === "oculto" ? "silueta" : n.visibilidad;
}

/** Un camino en la niebla se ve salir, pero no a donde llega. */
export type EstadoCamino = { visible: Visibilidad | "niebla"; /** null: sin conectar. */ color: Exclude<Rama, "tronco"> | null };
export function estadoDelCamino(arbol: Arbol, bando: Bando, { desde, hasta }: Camino, valores: Valores): EstadoCamino {
  const puntas = [desde, hasta].flatMap((n) => (n ? [n] : []));
  const estados = puntas.map((n) => estadoDe(arbol, bando, n, valores));
  const conectado = estados.every((e) => e === "investigado");
  const tapadas = estados.filter((e) => e === "niebla").length;
  if (tapadas && !estados.includes("oculto")) return { visible: tapadas < estados.length ? "niebla" : "oculto", color: null };
  const visible = conectado ? "visible" : hasta.camino ?? (estados.includes("oculto") ? "oculto" : estados.includes("silueta") ? "silueta" : "visible");
  if (!conectado) return { visible, color: null };
  const rama = puntas.map((n) => n.rama).sort((a, b) => PESO[b] - PESO[a])[0];
  return { visible, color: rama === "tronco" ? RAMA_DE[bando] : rama };
}
const PESO: Record<Rama, number> = { tronco: 0, astral: 1, umbral: 1, convergencia: 2 };

/** Anota lo que acaba de aparecer para ese bando. Devuelve el mismo arbol si no hay nada nuevo. */
export function descubrir(arbol: Arbol, bando: Bando, valores: Valores, cuales: (n: Nodo) => boolean = () => true): Arbol {
  const nuevos = NODOS.filter((n) => cuales(n) && (n.revela || n.visibilidad === "oculto") && !arbol.vistos.includes(n.id) && !["oculto", "niebla"].includes(estadoDe(arbol, bando, n, valores))).map((n) => n.id);
  return nuevos.length ? { ...arbol, vistos: [...arbol.vistos, ...nuevos] } : arbol;
}

/** Registra un nodo ya validado. Al completar un proyecto no se vuelven a pedir edificios. */
export function aprender(arbol: Arbol, bando: Bando, id: string): Arbol {
  const sabe: Arbol["sabe"] = [...arbol.sabe];
  sabe[bando] = [...sabe[bando], id];
  return { ...arbol, sabe };
}

/**
 * Agrega o saca un nodo. Al sacar uno se pierden los que solo llegaban a traves de el. null: no se puede.
 * Las condiciones se miran solo al investigar: perder el edificio despues no quita lo aprendido.
 */
export function marcar(arbol: Arbol, bando: Bando, id: string, si: boolean, valores: Valores): Arbol | null {
  const n = POR_ID.get(id);
  if (!n || estadoDe(arbol, bando, n, valores) !== (si ? "disponible" : "investigado")) return null;
  if (si) return descubrir(aprender(arbol, bando, id), bando, valores, (x) => !x.revela);
  // Se vuelve a caminar desde la moneda con lo que queda.
  const quedan = NODOS.filter((x) => x.id !== id && arbol.sabe[bando].includes(x.id));
  const llego = new Set<string>();
  for (let antes = -1; antes !== llego.size; ) {
    antes = llego.size;
    for (const x of quedan) if (alcanzable(x, llego)) llego.add(x.id);
  }
  const sabe: Arbol["sabe"] = [...arbol.sabe];
  sabe[bando] = arbol.sabe[bando].filter((x) => llego.has(x));
  // Lo que aparece por un acontecimiento lo anota la partida, con sus numeros de verdad.
  return descubrir({ ...arbol, sabe }, bando, valores, (x) => !x.revela);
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
