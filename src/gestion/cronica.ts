/**
 * De la memoria de una era, que vale la pena contar. No tiene textos: elige momentos, y cada idioma los pone en palabras
 * en src/textos. La tumba tampoco guarda el texto, asi que cambia de idioma con el juego.
 */
import { crearAzar } from "../azar.ts";
import { AZUL, ROJO, type Bando } from "../motor.ts";
import type { IdEdificio, IdSinergia, IdZona } from "./config.ts";
import { personalidadDe, type Personalidad } from "./personajes.ts";
import { VERDE, type Balance, type Era, type Hecho } from "./partida.ts";
import { costoEjercito } from "./pelea.ts";

/** Siempre vistos desde el vencedor, tambien cuando los cuenta el historiador. */
export type Momento =
  | { tipo: "apertura" }
  /** Un lugar que cambio de duenio dos veces o mas. */
  | { tipo: "disputado"; edificio: IdEdificio; zona: IdZona; veces: number }
  /** El mejor edificio que le saco, el mejor que perdio y los que quedaron en escombros. */
  | { tipo: "conquista"; edificio: IdEdificio; zona: IdZona; nivel: number }
  | { tipo: "perdida"; edificio: IdEdificio; zona: IdZona; nivel: number }
  | { tipo: "destruccion"; edificio: IdEdificio; zona: IdZona; nivel: number }
  | { tipo: "arrasado"; edificio: IdEdificio; zona: IdZona; nivel: number }
  /** Gano con mucho menos de lo que habia enfrente. */
  | { tipo: "hazania"; zona: IdZona; gasto: number; defensa: number }
  | { tipo: "derrota"; zona: IdZona; gasto: number }
  /** Lo atacaron y su guarnicion aguanto. */
  | { tipo: "resistencia"; edificio: IdEdificio; zona: IdZona }
  | { tipo: "sinergia"; id: IdSinergia; zona: IdZona }
  | { tipo: "ruina"; edificio: IdEdificio; zona: IdZona }
  /** Llevo un edificio al ultimo nivel. */
  | { tipo: "cumbre"; edificio: IdEdificio; zona: IdZona }
  | { tipo: "goblins"; cuantos: number }
  /** Llego a la final sin haber peleado nunca. */
  | { tipo: "quietud" }
  | { tipo: "aplastante"; zona: IdZona }
  | { tipo: "pareja"; zona: IdZona }
  | { tipo: "final"; zona: IdZona }
  /** Cuanto valia el que cayo. */
  | { tipo: "epitafioMenor" }
  | { tipo: "epitafio" }
  | { tipo: "epitafioGrande" };
export type TipoMomento = Momento["tipo"];

/** Que tan poderoso llego un personaje a su ultima batalla, de 0 a 4. Provisorio: solo elige el tono del epitafio y no se muestra. */
export function poder({ pr, lugares, niveles }: Balance): number {
  const parte = (n: number, tope: number) => Math.min(1, n / tope);
  const puntos = 30 * parte(pr, 100) + 35 * parte(lugares, 15) + 35 * parte(niveles, 45);
  return [15, 32, 52, 75].filter((n) => puntos >= n).length;
}

/** Los que se llevan mas de una parte de la cronica no entran: con cuatro alcanza y se lee de un tiron. */
const CUANTOS = 4;

function elegir(hechos: Hecho[], yo: Bando): Momento[] {
  const otro: Bando = yo === AZUL ? ROJO : AZUL;
  const posibles: { turno: number; interes: number; momento: Momento }[] = [];
  const sumar = (turno: number, interes: number, momento: Momento) => posibles.push({ turno, interes, momento });
  const batallas = hechos.flatMap((h) => (h.tipo === "batalla" ? [h] : []));
  const obras = hechos.flatMap((h) => (h.tipo === "obra" ? [h] : []));
  /** El de mayor valor; si empatan, el primero. */
  const mayor = <T>(lista: T[], valor: (x: T) => number): T | undefined => lista.reduce<T | undefined>((m, x) => (m === undefined || valor(x) > valor(m) ? x : m), undefined);

  const manos = new Map<string, typeof batallas>();
  for (const b of batallas) if (b.gana && !b.destruye && b.contra !== VERDE && b.edificio) {
    const clave = `${b.zona}/${b.lugar}/${b.edificio}`;
    manos.set(clave, [...(manos.get(clave) ?? []), b]);
  }
  const disputa = mayor([...manos.values()].filter((l) => l.length > 1), (l) => l.length);
  if (disputa) sumar(disputa.at(-1)!.turno, 8 + disputa.length, { tipo: "disputado", edificio: disputa[0].edificio!, zona: disputa[0].zona, veces: disputa.length });
  // Un edificio que ya se cuenta como disputado no se repite como tomado o perdido.
  const contado = (b: (typeof batallas)[number]) => disputa?.[0].zona === b.zona && disputa[0].lugar === b.lugar;

  const contraRival = batallas.filter((b) => b.contra !== VERDE && b.edificio && b.gana && !contado(b));
  for (const [quien, destruye, tipo] of [[yo, false, "conquista"], [otro, false, "perdida"], [yo, true, "destruccion"], [otro, true, "arrasado"]] as const) {
    const b = mayor(contraRival.filter((x) => x.bando === quien && x.destruye === destruye && x.nivel), (x) => x.nivel!);
    if (b) sumar(b.turno, 4 + b.nivel!, { tipo, edificio: b.edificio!, zona: b.zona, nivel: b.nivel! });
  }
  const mias = batallas.filter((b) => b.bando === yo);
  const hazania = mayor(mias.filter((b) => b.gana && b.gasto <= b.defensa * 0.75), (b) => b.defensa - b.gasto);
  if (hazania) sumar(hazania.turno, 3 + (hazania.defensa - hazania.gasto) / 3, { tipo: "hazania", zona: hazania.zona, gasto: hazania.gasto, defensa: hazania.defensa });
  const derrota = mayor(mias.filter((b) => !b.gana), (b) => b.gasto);
  if (derrota) sumar(derrota.turno, 3 + derrota.gasto / 8, { tipo: "derrota", zona: derrota.zona, gasto: derrota.gasto });
  const resistencia = mayor(batallas.filter((b) => b.bando === otro && b.contra === yo && !b.gana && b.edificio), (b) => b.gasto);
  if (resistencia) sumar(resistencia.turno, 6, { tipo: "resistencia", edificio: resistencia.edificio!, zona: resistencia.zona });
  const sinergia = hechos.find((h) => h.tipo === "sinergia" && h.bando === yo && h.nivel === 1);
  if (sinergia?.tipo === "sinergia") sumar(sinergia.turno, 4.5, { tipo: "sinergia", id: sinergia.id, zona: sinergia.zona });
  const ruina = mayor(obras.filter((o) => o.bando === yo && o.reconstruido), (o) => o.nivel);
  if (ruina) sumar(ruina.turno, 7, { tipo: "ruina", edificio: ruina.edificio, zona: ruina.zona });
  const cumbre = obras.find((o) => o.bando === yo && o.nivel === 5 && !o.reconstruido);
  if (cumbre) sumar(cumbre.turno, 7.5, { tipo: "cumbre", edificio: cumbre.edificio, zona: cumbre.zona });
  const goblins = mias.filter((b) => b.contra === VERDE && b.gana);
  if (goblins.length > 2) sumar(goblins[0].turno, 2 + goblins.length / 10, { tipo: "goblins", cuantos: goblins.length });
  if (!mias.length) sumar(0, 9, { tipo: "quietud" });
  return posibles.sort((a, b) => b.interes - a.interes).slice(0, CUANTOS).sort((a, b) => a.turno - b.turno).map((p) => p.momento);
}

function desenlace({ vencedor, final: { encargo, bajas } }: Era): Momento {
  const { zona, atacante, defensor } = encargo;
  if (!bajas) return { tipo: "final", zona };
  const ataco = atacante.bando === vencedor;
  const total = ataco ? costoEjercito(atacante.ejercito, atacante.nivelTropa) : defensor.pr;
  const perdio = (ataco ? bajas.propias : bajas.rivales) / Math.max(1, total);
  return { tipo: perdio < 0.4 ? "aplastante" : perdio > 0.75 ? "pareja" : "final", zona };
}

/** Quien cuenta: cada tumba, su vencedor; el mundo entero, el historiador. */
export type Narrador = Personalidad | "historiador";
/** Los momentos de una era, en orden y sin las repeticiones de forma que ya tuvo el mundo. */
export interface Relato {
  narrador: Narrador;
  partes: { momento: Momento; /** Cual de las formas de contarlo; se usa el resto si hay menos. */ variante: number }[];
}
const momentosDe = (era: Era): Momento[] => {
  const caido: Bando = era.vencedor === AZUL ? ROJO : AZUL;
  const valia = poder(era.reinos[caido]);
  return [{ tipo: "apertura" }, ...elegir(era.hechos, era.vencedor), desenlace(era), { tipo: valia < 2 ? "epitafioMenor" : valia > 2 ? "epitafioGrande" : "epitafio" }];
};

export function relatar(eras: Era[], cual: number, historiador = false): Relato {
  const era = eras[cual];
  const quien = (e: Era): Narrador => (historiador ? "historiador" : personalidadDe(e.vencedor));
  const narrador = quien(era);
  // Cada forma avanza una por cada vez que el mismo narrador ya conto algo asi, y el punto de partida lo da el mundo.
  const antes = eras.slice(0, cual).filter((e) => quien(e) === narrador).flatMap((e) => momentosDe(e).map((m) => m.tipo));
  const partes = momentosDe(era).map((momento) => ({
    momento,
    variante: Math.floor(crearAzar(eras[0].semilla, `cronica/${narrador}/${momento.tipo}`)() * 60) + antes.filter((t) => t === momento.tipo).length,
  }));
  return { narrador, partes };
}

/** Las eras llevan el nombre de quien las gana. Cual es entre las suyas, desde 1. */
export const ordenDeEra = (eras: Era[], cual: number): number => eras.slice(0, cual + 1).filter((e) => e.vencedor === eras[cual].vencedor).length;

/** El mundo entero en numeros, para el prologo y el cierre del historiador. */
export interface Mundo {
  nombre: string;
  /** Cuantas eras gano cada bando. */
  eras: [number, number];
  batallas: number;
  sinergias: number;
  /** Donde cayeron mas personajes, si cayeron dos o mas en un mismo lugar. */
  cementerio: { zona: IdZona; caidos: number } | null;
  /** El primero y el ultimo en vencer. */
  primero: string;
  ultimo: string;
  semilla: string;
}
export function resumir(mundo: string, eras: Era[], sinergias: number): Mundo {
  const caidos = new Map<IdZona, number>();
  for (const { final: { encargo: { zona } } } of eras) caidos.set(zona, (caidos.get(zona) ?? 0) + 1);
  const [zona, cuantos] = [...caidos].reduce((m, x) => (x[1] > m[1] ? x : m));
  const nombre = (e: Era) => e.nombres[e.vencedor];
  return {
    nombre: mundo,
    eras: [AZUL, ROJO].map((b) => eras.filter((e) => e.vencedor === b).length) as [number, number],
    // Cada era suma su batalla final.
    batallas: eras.reduce((s, e) => s + 1 + e.hechos.filter((h) => h.tipo === "batalla").length, 0),
    sinergias, cementerio: cuantos > 1 ? { zona, caidos: cuantos } : null,
    primero: nombre(eras[0]), ultimo: nombre(eras.at(-1)!), semilla: eras[0].semilla,
  };
}
