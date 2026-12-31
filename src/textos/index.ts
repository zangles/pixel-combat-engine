/** Los idiomas del juego. */
import { ordenDeEra, type Relato } from "../gestion/cronica.ts";
import type { Era } from "../gestion/partida.ts";
import es from "./es.ts";
import type { Nombres, Textos } from "./idioma.ts";

const IDIOMAS = { es } satisfies Record<string, Textos>;
export type Idioma = keyof typeof IDIOMAS;
export const textos = (idioma: Idioma = "es"): Textos => IDIOMAS[idioma];

/** Era Astral, Era Umbral, Era Astral II... */
export const nombreDeEra = (eras: Era[], cual: number, idioma?: Idioma): string => textos(idioma).eras.nombre(eras[cual].vencedor === 0 ? "heroe" : "villano", ordenDeEra(eras, cual));

/** La cronica en palabras, una frase por momento. */
export function narrar({ narrador, partes }: Relato, nombres: Nombres, idioma?: Idioma): string[] {
  const voz = textos(idioma).voces[narrador];
  return partes.map(({ momento, variante }) => {
    // Cada lista solo recibe momentos de su tipo; TypeScript no puede seguirlo a traves del indice.
    const formas = voz[momento.tipo] as ((m: typeof momento, n: Nombres) => string)[];
    return formas[variante % formas.length](momento, nombres);
  });
}
