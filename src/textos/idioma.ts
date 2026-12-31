/**
 * Lo que tiene que traer cada idioma. Para sumar uno: copiar es.ts, traducirlo y agregarlo en index.ts.
 * Si le falta algo no compila. Por ahora solo pasan por aca las eras, las tumbas y las cronicas; el resto del juego tiene sus textos en el codigo.
 */
import type { IdEdificio } from "../gestion/config.ts";
import type { Momento, Mundo, Narrador, TipoMomento } from "../gestion/cronica.ts";

export interface Nombres { yo: string; rival: string }
/** Formas de contar cada momento. Son frases completas y no huecos para llenar: cada idioma arma su gramatica. */
export type Voz = { [T in TipoMomento]: ((m: Extract<Momento, { tipo: T }>, n: Nombres) => string)[] };

export interface Textos {
  /** En las tres, "yo" es el vencedor de la era y "rival", el que cayo. */
  voces: Record<Narrador, Voz>;
  eras: {
    /** `orden`: cual es entre las de ese bando, desde 1. */
    nombre(ganador: "heroe" | "villano", orden: number): string;
    /** La que se esta jugando todavia no tiene nombre. */
    enCurso: string;
  };
  /** El libro del mundo, que se lee y se descarga cuando termina. */
  mundo: {
    idioma: string;
    titulo(mundo: string): string;
    subtitulo(m: Mundo): string;
    prologo: ((m: Mundo) => string)[];
    /** Segun quien tuvo mas eras. */
    cierre: Record<"astral" | "umbral" | "pareja", ((m: Mundo) => string)[]>;
    cementerio: ((c: NonNullable<Mundo["cementerio"]>) => string)[];
    despedida: ((m: Mundo) => string)[];
    /** Lo que se pregunta al empezar uno. */
    elegirNombre: string;
    otroNombre: string;
    termino(mundo: string): string;
    vencedor: string;
    caido: string;
    enLaPiedra(vencedor: string): string;
    comoQuedo: string;
    enPie(edificios: IdEdificio[]): string;
    vacia: string;
    cayeron(nombres: string[]): string;
    firma: string;
    leer: string;
    descargar: string;
    cerrar: string;
  };
  tumbas: {
    titulo(zona: string): string;
    vacio: string;
    caidos(n: number): string;
    epoca(personaje: "heroe" | "villano", era: string): string;
    llego(lugares: number, pr: number): string;
    firma(nombre: string, era: string): string;
    verBatalla: string;
    /** El motor cambio y ya no saldria igual. */
    otraVersion: string;
    volver: string;
    cerrar: string;
  };
}
