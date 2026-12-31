/** Quienes pelean cada era. Los nombres no se traducen. Las personalidades cambian como cuentan la historia, no como pelean. */
import { crearAzar } from "../azar.ts";
import type { Bando } from "../motor.ts";

export type Personalidad = "orgulloso" | "cruel";
/** Por ahora fijas: el heroe, orgulloso; el villano, cruel. */
export const personalidadDe = (bando: Bando): Personalidad => (bando === 0 ? "orgulloso" : "cruel");

const NOMBRES: [string[], string[]] = [
  ["Aldren", "Bastián", "Caelan", "Darío", "Edran", "Galen", "Héctor", "Ivar", "Joren", "Kael", "Leandro", "Marek", "Nolan", "Oriel", "Perrin", "Rowan", "Silas", "Tomás", "Ulric", "Valen", "Wendel", "Yorick", "Zaren", "Emeric"],
  ["Azrath", "Belkor", "Corvus", "Draven", "Erebo", "Fenrik", "Grimhal", "Hadrak", "Ixor", "Kazgor", "Lothar", "Malrec", "Nerox", "Orven", "Pravus", "Rhazal", "Skarn", "Thelos", "Vorgan", "Varek", "Xandor", "Ygrim", "Zoltar", "Morvan"],
];

/** Un heroe y un villano para una era. No repite los de las anteriores mientras queden nombres. */
export function sortearNombres(semilla: string, anteriores: [string, string][]): [string, string] {
  return ([0, 1] as const).map((b) => {
    const usados = new Set(anteriores.map((n) => n[b]));
    const libres = NOMBRES[b].filter((n) => !usados.has(n));
    const lista = libres.length ? libres : NOMBRES[b];
    return lista[Math.floor(crearAzar(semilla, `nombre/${b}`)() * lista.length)];
  }) as [string, string];
}
