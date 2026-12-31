/**
 * Lo que tiene que traer cada idioma. Para sumar uno: copiar es.ts, traducirlo y agregarlo en index.ts.
 * Si le falta algo no compila. Por ahora solo pasan por aca las tumbas y las cronicas; el resto del juego tiene sus textos en el codigo.
 */
import type { Momento, TipoMomento } from "../gestion/cronica.ts";
import type { Personalidad } from "../gestion/personajes.ts";

export interface Nombres { yo: string; rival: string }
/** Formas de contar cada momento. Son frases completas y no huecos para llenar: cada idioma arma su gramatica. */
export type Voz = { [T in TipoMomento]: ((m: Extract<Momento, { tipo: T }>, n: Nombres) => string)[] };

export interface Textos {
  voces: Record<Personalidad, Voz>;
  /** De menor a mayor. */
  poder: [string, string, string, string, string];
  tumbas: {
    titulo(zona: string): string;
    vacio: string;
    caidos(n: number): string;
    epoca(personaje: "heroe" | "villano", era: number): string;
    llego(lugares: number, pr: number): string;
    firma(nombre: string, era: number): string;
    verBatalla: string;
    /** El motor cambio y ya no saldria igual. */
    otraVersion: string;
    volver: string;
    cerrar: string;
  };
}
