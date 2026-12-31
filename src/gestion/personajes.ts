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

const MUNDOS = [
  "Eldarra", "Varnheim", "Ossiran", "Thalmor", "Belisar", "Kaerwyn", "Morundel", "Isenfall", "Aurendil", "Caldoria", "Drakmere", "Evenor",
  "Fjordane", "Galathia", "Halvorn", "Ithrael", "Jorvane", "Kelmarsh", "Lunaris", "Myrkwald", "Norvandel", "Orsinia", "Pellanor", "Quelmara",
  "Ravenholt", "Solmyra", "Tyrvane", "Umbrales", "Valdoria", "Wyrmsend", "Xanthera", "Ysgard", "Zephyria", "Arkenfell", "Brumhaven", "Corvania",
];
/** Un nombre para el mundo, si el jugador no le pone otro. */
export const sortearMundo = (semilla: string): string => MUNDOS[Math.floor(crearAzar(semilla, "mundo")() * MUNDOS.length)];
/** Lo que escribio el jugador, listo para guardar. Vacio: uno al azar. */
export const LARGO_MUNDO = 24;
export const leerMundo = (texto: string, semilla: string): string => texto.replace(/\s+/g, " ").trim().slice(0, LARGO_MUNDO).trim() || sortearMundo(semilla);
