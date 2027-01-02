/** El paso de la campania al simulador: arma la batalla, la juega sin dibujar y dice quien gano. */
import { crearAzar } from "../azar.ts";
import { lugar, medidas, sector } from "../despliegue.ts";
import { generar } from "../generador.ts";
import type { Modificador } from "../modificadores.ts";
import { ARQUERO as A, AZUL, Batalla, CABALLERIA as C, CONFIG, INFANTERIA as I, MAGO as M, ROJO, type Bando, type Bloque, type Despliegue, type Tipo } from "../motor.ts";
import { PRECIO_COMPLETO, type IdZona } from "./config.ts";

/** Un batallon que se manda a pelear. Sin posicion, se ubica solo. */
export interface Batallon extends Partial<Pick<Bloque, "x" | "y" | "comportamiento" | "ruta">> { tipo: Tipo }

export interface Encargo {
  zona: IdZona;
  /** Semilla del terreno y del desorden inicial. */
  mapa: string;
  semilla: string;
  atacante: { bando: Bando; ejercito: Batallon[]; nivelTropa: number; mejoras: Modificador[] };
  /** Defiende con un presupuesto, y que tropas elige depende del lugar, salvo que ya traiga su ejercito. */
  defensor: { pr: number; ejercito?: Batallon[]; nivelTropa: number; mejoras: Modificador[] };
}
/** Las bajas estan en PR: lo que costaron los soldados caidos. */
export type Resultado = { gana: boolean; segundos: number; bajas?: { propias: number; rivales: number } } | { error: string };
export type Resolver = (e: Encargo) => Resultado;
export interface BatallaJugada {
  ejercito: Batallon[];
  resultado: ReturnType<typeof resultadoDeBatalla>;
}

const COMPLETO = 5;
export const soldados = (tipo: Tipo, nivel: number): number => Math.round((CONFIG.soldadosPorBloque[tipo] * nivel) / COMPLETO);
export const costo = (tipo: Tipo, nivel: number): number => Math.ceil((PRECIO_COMPLETO[tipo] * nivel) / COMPLETO);
export const costoEjercito = (ejercito: Batallon[], nivel: number): number => ejercito.reduce((s, b) => s + costo(b.tipo, nivel), 0);

/** En una batalla chica un batallon grande no entra o no deja elegir: se pelea con los del mayor nivel en el que entren tres de infanteria. */
export function nivelPara(nivelTropa: number, pr: number): number {
  let nivel = nivelTropa;
  while (nivel > 1 && costo(I, nivel) * 3 > pr) nivel--;
  return nivel;
}

/** De donde salen los ejercitos que arma la maquina. */
export const EJERCITOS: Tipo[][] = [
  [I], [C], [A], [I, I], [I, C], [C, C], [I, A], [I, I, I], [I, I, C], [I, I, A], [I, C, C], [C, C, C], [I, A, C], [I, I, I, I], [I, I, A, A], [I, I, C, C],
  [I, I, I, A], [I, I, A, C], [I, I, M], [I, C, M], [I, I, I, I, I], [I, I, I, A, A], [I, I, I, C, C], [I, I, A, A, C], [I, I, A, M], [I, I, I, I, I, I],
  [I, I, I, I, A, A], [I, I, A, A, C, C], [I, I, I, A, M], [I, I, A, C, M], [I, I, I, I, A, M], [I, I, I, A, C, M], [I, I, I, A, A, M], [I, I, I, A, M, M],
];

/** El ejercito de una guarnicion: entre los que mejor aprovechan sus PR, uno fijo para cada lugar. */
export function guarnecer(pr: number, nivel: number, semilla: string): Tipo[] {
  const opciones = EJERCITOS.map((tropas) => ({ tropas, gasto: tropas.reduce<number>((s, t) => s + costo(t, nivel), 0) })).filter((o) => o.gasto <= pr);
  // Aunque no le alcance para un batallon, siempre queda alguien defendiendo.
  if (!opciones.length) return [I];
  const mejor = Math.max(...opciones.map((o) => o.gasto));
  const parejas = opciones.filter((o) => o.gasto >= mejor * 0.9);
  return parejas[Math.floor(crearAzar(semilla, "guarnicion")() * parejas.length)].tropas;
}

/** Los de cuerpo a cuerpo adelante y los tiradores detras, repartidos a lo alto. null si no entran. */
export function ordenar(bando: Bando, ejercito: Batallon[], nivel: number): Bloque[] | null {
  const crear = (b: Batallon, x: number, y: number): Bloque => ({ tipo: b.tipo, soldados: soldados(b.tipo, nivel), x, y, comportamiento: b.comportamiento ?? "asalto", ...(b.ruta ? { ruta: b.ruta } : {}) });
  // Los que ya vienen ubicados conservan su lugar y su orden, del que depende el desenlace.
  if (ejercito.every((b) => b.x !== undefined && b.y !== undefined)) {
    const bloques = ejercito.map((b) => crear(b, b.x!, b.y!));
    const entra = bloques.every((b, i) => {
      const donde = lugar(bloques.slice(0, i), bando, b, b.x, b.y, CONFIG);
      return donde && Math.abs(donde[0] - b.x) + Math.abs(donde[1] - b.y) < 1e-3;
    });
    return entra ? bloques : null;
  }
  const tirador = (t: Tipo) => t === A || t === M;
  const puestos: Bloque[] = [];
  for (const atras of [false, true]) {
    const fila = ejercito.filter((b) => tirador(b.tipo) === atras);
    for (const [k, b] of fila.entries()) {
      const bloque = crear(b, 0, 0);
      const [izq, der] = sector(bando, CONFIG);
      const { mx } = medidas(bloque, CONFIG);
      const frente = mx + (atras ? 16 : 0);
      const x = b.x ?? (bando === AZUL ? der - frente : izq + frente);
      const y = b.y ?? CONFIG.alto / 2 + (k - (fila.length - 1) / 2) * 27.2;
      const donde = lugar(puestos, bando, bloque, x, y, CONFIG);
      if (!donde) return null;
      [bloque.x, bloque.y] = donde;
      puestos.push(bloque);
    }
  }
  return puestos;
}

/** Donde y contra quien se pelea, sin las tropas del atacante: es lo que se ve al desplegar. */
export function escenario({ zona, mapa, atacante, defensor }: Encargo) {
  const otro: Bando = atacante.bando === AZUL ? ROJO : AZUL;
  const rivales = ordenar(otro, defensor.ejercito ?? guarnecer(defensor.pr, defensor.nivelTropa, mapa).map((tipo) => ({ tipo })), defensor.nivelTropa);
  if (!rivales) return null;
  const mejoras: [Modificador[], Modificador[]] = atacante.bando === AZUL ? [atacante.mejoras, defensor.mejoras] : [defensor.mejoras, atacante.mejoras];
  return { terreno: generar(CONFIG.ancho, CONFIG.alto, { zona, semilla: mapa }), rivales, mejoras };
}

/** La batalla lista para jugar o para dibujar. */
export function armar(encargo: Encargo): Batalla | null {
  const { semilla, atacante } = encargo;
  const propios = ordenar(atacante.bando, atacante.ejercito, atacante.nivelTropa);
  if (!propios) return null;
  const campo = escenario(encargo);
  if (!campo) return null;
  const { terreno, rivales, mejoras } = campo;
  const despliegue: Despliegue = atacante.bando === AZUL ? [propios, rivales] : [rivales, propios];
  return new Batalla(despliegue, CONFIG, crearAzar(semilla, "combate"), terreno, mejoras);
}

export const pelear: Resolver = (encargo) => {
  const batalla = armar(encargo);
  if (!batalla) return { error: "Ese ejército no entra en el sector" };
  while (batalla.resultado === null) batalla.avanzar();
  return resultadoDeBatalla(batalla, encargo.atacante.bando);
};

/** El motor conserva a los caídos en su lugar. Así también se puede liquidar una batalla que ya se vio. */
export function resultadoDeBatalla(batalla: Batalla, atacante: Bando) {
  if (batalla.resultado === null) throw new Error("La batalla todavía no terminó");
  const inicial = [0, 0], enPie = [0, 0];
  batalla.tipo.forEach((tipo, i) => {
    const b = batalla.bando[i];
    const valor = PRECIO_COMPLETO[tipo] / CONFIG.soldadosPorBloque[tipo];
    inicial[b] += valor;
    if (batalla.vida[i] > 0) enPie[b] += valor;
  });
  const bajas = (b: Bando) => inicial[b] - enPie[b];
  // El empate es de quien defiende.
  return { gana: batalla.resultado === atacante, segundos: batalla.tiempo, bajas: { propias: bajas(atacante), rivales: bajas(atacante === AZUL ? ROJO : AZUL) } };
}
