/** El paso de la campania al simulador: arma la batalla, la juega sin dibujar y dice quien gano. */
import { crearAzar } from "../azar.ts";
import { lugar, medidas, sector } from "../despliegue.ts";
import { generar } from "../generador.ts";
import type { Modificador } from "../modificadores.ts";
import { ARQUERO, AZUL, Batalla, CONFIG, MAGO, ROJO, type Bando, type Bloque, type Despliegue, type Tipo } from "../motor.ts";
import { PRECIO_COMPLETO, type IdZona } from "./config.ts";

/** Un batallon que se manda a pelear. Sin posicion, se ubica solo. */
export interface Batallon extends Partial<Pick<Bloque, "x" | "y" | "comportamiento" | "ruta">> { tipo: Tipo }

export interface Encargo {
  zona: IdZona;
  /** Semilla del terreno y del desorden inicial. */
  mapa: string;
  semilla: string;
  atacante: { bando: Bando; ejercito: Batallon[]; nivelTropa: number; mejoras: Modificador[] };
  defensor: { tropas: Tipo[]; nivelTropa: number; mejoras: Modificador[] };
}
export type Resultado = { gana: boolean; segundos: number } | { error: string };
export type Resolver = (e: Encargo) => Resultado;

const COMPLETO = 5;
export const soldados = (tipo: Tipo, nivel: number): number => Math.round((CONFIG.soldadosPorBloque[tipo] * nivel) / COMPLETO);
export const costo = (tipo: Tipo, nivel: number): number => Math.ceil((PRECIO_COMPLETO[tipo] * nivel) / COMPLETO);
export const costoEjercito = (ejercito: Batallon[], nivel: number): number => ejercito.reduce((s, b) => s + costo(b.tipo, nivel), 0);

/** Los de cuerpo a cuerpo adelante y los tiradores detras, repartidos a lo alto. null si no entran. */
export function ordenar(bando: Bando, ejercito: Batallon[], nivel: number): Bloque[] | null {
  const tirador = (t: Tipo) => t === ARQUERO || t === MAGO;
  const puestos: Bloque[] = [];
  for (const atras of [false, true]) {
    const fila = ejercito.filter((b) => tirador(b.tipo) === atras);
    for (const [k, b] of fila.entries()) {
      const bloque: Bloque = { tipo: b.tipo, soldados: soldados(b.tipo, nivel), x: 0, y: 0, comportamiento: b.comportamiento ?? "asalto", ...(b.ruta ? { ruta: b.ruta } : {}) };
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

/** La batalla lista para jugar o para dibujar. */
export function armar({ zona, mapa, semilla, atacante, defensor }: Encargo): Batalla | null {
  const propios = ordenar(atacante.bando, atacante.ejercito, atacante.nivelTropa);
  const otro: Bando = atacante.bando === AZUL ? ROJO : AZUL;
  const rivales = ordenar(otro, defensor.tropas.map((tipo) => ({ tipo })), defensor.nivelTropa);
  if (!propios || !rivales) return null;
  const terreno = generar(CONFIG.ancho, CONFIG.alto, { zona, semilla: mapa });
  const azul = atacante.bando === AZUL;
  const despliegue: Despliegue = azul ? [propios, rivales] : [rivales, propios];
  const mejoras: [Modificador[], Modificador[]] = azul ? [atacante.mejoras, defensor.mejoras] : [defensor.mejoras, atacante.mejoras];
  return new Batalla(despliegue, CONFIG, crearAzar(semilla, "combate"), terreno, mejoras);
}

export const pelear: Resolver = (encargo) => {
  const batalla = armar(encargo);
  if (!batalla) return { error: "Ese ejército no entra en el sector" };
  while (batalla.resultado === null) batalla.avanzar();
  // El empate es de quien defiende.
  return { gana: batalla.resultado === encargo.atacante.bando, segundos: batalla.tiempo };
};
