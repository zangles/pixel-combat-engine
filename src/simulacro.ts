/**
 * Batallas en miniatura para que la IA compare sus planes: un soldado de cada cuatro, al doble de distancia entre si.
 * El orden entre planes sale muy parecido al de las batallas completas y tarda varias veces menos.
 */
import { crearAzar } from "./azar.ts";
import { COSTOS, formar } from "./despliegue.ts";
import { TODO_DESBLOQUEADO, type Modificador } from "./modificadores.ts";
import { ARQUERO as A, AZUL, Batalla, CABALLERIA as C, CONFIG, INFANTERIA as I, MAGO as M, ROJO, type Bloque, type Config, type Tipo } from "./motor.ts";
import type { Terreno } from "./terreno.ts";

const [inf, arq, cab, mag] = CONFIG.atributos;
const MINIATURA: Config = {
  ...CONFIG,
  soldadosPorBloque: [32, 17, 15, 10],
  filasPorBloque: [9, 9, 5, 4],
  espaciado: CONFIG.espaciado * 2,
  separacion: CONFIG.separacion * 2,
  // Lo que se mide contra la distancia entre soldados crece con ella.
  atributos: [{ ...inf, alcance: inf.alcance * 2 }, arq, { ...cab, alcance: cab.alcance * 2 }, { ...mag, radio: mag.radio! * 2 }],
};
/** Segundos simulados. Pasado ese punto ya se ve quien viene ganando. */
const TOPE = 75;

const rival = (batallones: [Tipo, number, number][], ordenes: Partial<Record<Tipo, Partial<Bloque>>> = {}): Bloque[] =>
  formar(ROJO, batallones, CONFIG).map((b) => ({ ...b, ...ordenes[b.tipo] }));
/** Ejercitos tipicos. La IA nunca prueba contra el del jugador: cuando elige, todavia no existe. */
export const RIVALES: Bloque[][] = [
  rival([[I, 43.6, 42.4], [I, 43.6, 69.6], [A, 26.8, 42.4], [M, 30, 69.6]]),
  rival([[I, 43.6, 56], [M, 30, 56], [C, 44, 14], [C, 44, 98]]),
  rival([[I, 43.6, 28.8], [I, 43.6, 83.2], [A, 26.8, 28.8], [A, 26.8, 56], [A, 26.8, 83.2]]),
  rival([[I, 43.6, 28.8], [I, 43.6, 56], [I, 43.6, 83.2], [A, 26.8, 56], [C, 44, 98]], { [C]: { ruta: [{ x: 90, y: 104, modo: "marchar" }, { x: 30, y: 90, modo: "marchar" }] } }),
];

/** De -1 a 1: la parte de su ejercito que conserva el azul menos la que conserva el rojo, segun lo que costo. */
export function probar(azules: Bloque[], rojos: Bloque[], terreno: Terreno, mejoras: Modificador[], cfg = MINIATURA, tope = TOPE): number {
  const chicos = (bs: Bloque[]) => bs.map((b) => ({ ...b, soldados: cfg.soldadosPorBloque[b.tipo] }));
  const batalla = new Batalla([chicos(azules), chicos(rojos)], cfg, crearAzar("simulacro", "combate"), terreno, [mejoras, TODO_DESBLOQUEADO]);
  while (batalla.resultado === null && batalla.tiempo < tope) batalla.avanzar();
  const total = [0, 0];
  const queda = [0, 0];
  for (let i = 0; i < batalla.total; i++) {
    const tipo = batalla.tipo[i] as Tipo;
    const valor = COSTOS[tipo] / cfg.soldadosPorBloque[tipo];
    const bando = batalla.bando[i];
    total[bando] += valor;
    queda[bando] += (valor * Math.max(0, batalla.vida[i])) / batalla.atributos[bando as 0 | 1][tipo].vida;
  }
  return queda[AZUL] / total[AZUL] - queda[ROJO] / total[ROJO];
}
