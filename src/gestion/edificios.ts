/** Catalogo de edificios de la campania. Los efectos y precios son provisorios; los grupos, no.
 * Los hibridos (panteon-de-las-almas, templo-del-eclipse, archivo-prohibido) quedan para el endgame: ya tienen dibujo, pero no estan en el juego. */
import type { IdAtributo } from "../modificadores.ts";
import { ARQUERO as A, CABALLERIA as C, INFANTERIA as I, MAGO as M, type Tipo } from "../tipos.ts";

export const ZONAS = ["Albor", "Fresneda", "Valdepuente", "Risco Alto", "Umbra"] as const;
export type IdZona = (typeof ZONAS)[number];
/** El lugar sobre el rio. Ahi solo va el Puente, y el Puente solo va ahi. */
export const esPaso = (zona: IdZona, lugar: number): boolean => zona === "Valdepuente" && lugar === 2;

export interface Efecto {
  oro?: number;
  pr?: number;
  pi?: number;
  /** Mejora para todas las batallas del bando. */
  combate?: { atributo: IdAtributo; valor: number; tipo?: Tipo };
  /** Cambia una regla de la campania. Los dan las sinergias y la tecnologia. */
  ajuste?: { id: IdAjuste; valor: number };
}
/** Como se lee cada ajuste, con {} en lugar del valor. */
export const AJUSTES = {
  botin: "+{} oro por batalla ganada",
  reclutar: "−{} % al comprar PR",
  construir: "−{} % de oro al construir",
  ampliar: "−{} % de oro al ampliar",
  ritmo: "+{} % velocidad de construcción",
  muralla: "+{} % defensa de tus guarniciones",
  emboscada: "+{} % ataque de tus guarniciones",
  bajas: "Recuperás en PR el {} % de tus bajas al atacar",
  cosecha: "Ganás en PR el {} % de las bajas enemigas al atacar",
  tropa: "+{} nivel de tropa",
  obras: "+{} obra a la vez en cada región",
  apuro: "−{} turno por obra, con mínimo uno",
  reconstruir: "−{} % de oro al reconstruir ruinas",
} as const;
export type IdAjuste = keyof typeof AJUSTES;
/** comun: los dos. heroe y villano: solo ese bando, aunque el otro puede conquistarlo. regional: solo en su zona. reserva: no se construye por ahora; si una partida guardada ya tiene uno, sigue andando. */
export type Grupo = "comun" | "reserva" | "heroe" | "villano" | { zona: IdZona };
export interface FichaEdificio {
  nombre: string;
  grupo: Grupo;
  oro: number;
  turnos: number;
  /** Lo que suma cada nivel segun la mejora elegida. La base la eligen los dos; la astral, solo el heroe, y la umbral, solo el villano. */
  base: Efecto;
  astral: Efecto;
  umbral: Efecto;
}

export const oro = (n: number): Efecto => ({ oro: n });
export const pr = (n: number): Efecto => ({ pr: n });
export const pelea = (atributo: IdAtributo, valor: number, tipo?: Tipo): Efecto => ({ combate: { atributo, valor, ...(tipo === undefined ? {} : { tipo }) } });
export const ajuste = (id: IdAjuste, valor: number): Efecto => ({ ajuste: { id, valor } });
const ficha = (nombre: string, grupo: Grupo, precio: number, turnos: number, base: Efecto, astral: Efecto, umbral: Efecto): FichaEdificio => ({ nombre, grupo, oro: precio, turnos, base, astral, umbral });

/** Cada id es tambien la carpeta de su dibujo. */
export const EDIFICIOS = {
  mercado: ficha("Mercado", "comun", 20, 2, oro(5), pelea("defensa", 3), pelea("velocidad", 3)),
  granero: ficha("Granero", "comun", 15, 1, pr(1), pelea("vida", 3), pelea("ataque", 3)),
  almacen: ficha("Almacén", "reserva", 15, 1, oro(3), pr(1), oro(4)),
  cuartel: ficha("Cuartel", "comun", 25, 2, pr(2), pelea("defensa", 5, I), pelea("cadencia", 5, I)),
  herreria: ficha("Herrería", "comun", 25, 2, pelea("ataque", 5, I), pelea("vida", 5, I), pelea("embestida", 10)),
  torre: ficha("Torre", "comun", 25, 2, pelea("alcance", 3), pelea("defensa", 5, A), pelea("cadencia", 5, A)),
  laboratorio: ficha("Laboratorio", "comun", 30, 2, pelea("ataque", 5, M), pelea("vida", 8, M), pelea("area", 5)),
  establo: ficha("Establo", "comun", 25, 2, pelea("velocidad", 5, C), pelea("vida", 5, C), pelea("embestida", 15)),
  "campo-de-tiro": ficha("Campo de tiro", "comun", 25, 2, pelea("ataque", 5, A), pelea("alcance", 4, A), pelea("cadencia", 5, A)),
  "academia-militar": ficha("Academia militar", "comun", 35, 3, pelea("cadencia", 4), pelea("defensa", 4), pelea("ataque", 4)),
  "gremio-de-espias": ficha("Gremio de espías", "comun", 30, 2, pelea("espionaje", 1), oro(4), pelea("velocidad", 4)),
  taller: ficha("Taller", "comun", 25, 2, pelea("terreno", 10), pelea("defensa", 3), pelea("ataque", 3)),

  catedral: ficha("Catedral", "heroe", 40, 3, pelea("vida", 5), pelea("regeneracion", 0.5), pelea("vampirismo", 3)),
  bastion: ficha("Bastión", "heroe", 35, 3, pelea("defensa", 6), pelea("defensa", 6, I), pelea("espinas", 5)),
  "santuario-solar": ficha("Santuario solar", "heroe", 35, 3, pelea("regeneracion", 0.5), pelea("vida", 4), pelea("ataque", 4, M)),
  hospital: ficha("Hospital", "heroe", 30, 2, pr(2), pelea("vida", 5), pelea("vampirismo", 3)),
  biblioteca: ficha("Biblioteca", "heroe", 30, 2, pelea("area", 5), pelea("alcance", 5, M), pelea("cadencia", 5, M)),
  "orden-de-paladines": ficha("Orden de paladines", "heroe", 40, 3, pelea("defensa", 8, C), pelea("vida", 8, C), pelea("embestida", 15)),
  "prisma-astral": ficha("Prisma astral", "heroe", 35, 3, pelea("alcance", 6, M), pelea("ataque", 5, M), pelea("area", 6)),
  campanario: ficha("Campanario", "heroe", 25, 2, pelea("espionaje", 1), pelea("cadencia", 4), pelea("velocidad", 4)),

  necropolis: ficha("Necrópolis", "villano", 40, 3, pr(2), pelea("vida", 5), pelea("vampirismo", 3)),
  "altar-de-sangre": ficha("Altar de sangre", "villano", 35, 3, pelea("vampirismo", 4), pelea("regeneracion", 0.5), pelea("ataque", 5)),
  "santuario-lunar": ficha("Santuario lunar", "villano", 35, 3, pelea("ataque", 5, M), pelea("alcance", 4, M), pelea("area", 6)),
  "fundicion-infernal": ficha("Fundición infernal", "villano", 35, 3, pelea("ataque", 6, I), pelea("defensa", 5, I), pelea("espinas", 5)),
  "laboratorio-alquimico": ficha("Laboratorio alquímico", "villano", 30, 2, pelea("area", 6), pelea("vida", 8, M), pelea("cadencia", 5, M)),
  "gremio-de-asesinos": ficha("Gremio de asesinos", "villano", 35, 2, pelea("ataque", 6, C), pelea("velocidad", 5, C), pelea("cadencia", 5, C)),
  "nido-de-sombras": ficha("Nido de sombras", "villano", 30, 2, pelea("espionaje", 1), pelea("defensa", 4), pelea("velocidad", 5)),
  "foso-de-entrenamiento": ficha("Foso de entrenamiento", "villano", 30, 2, pelea("cadencia", 6, I), pelea("vida", 5, I), pelea("ataque", 5, I)),

  molino: ficha("Molino", { zona: "Albor" }, 25, 2, pr(2), pelea("vida", 4), oro(5)),
  aserradero: ficha("Aserradero", { zona: "Fresneda" }, 25, 2, oro(6), pelea("ataque", 4, A), pelea("terreno", 10)),
  puente: ficha("Puente", { zona: "Valdepuente" }, 25, 2, oro(5), pelea("defensa", 4), pelea("velocidad", 4)),
  mina: ficha("Mina", { zona: "Risco Alto" }, 25, 2, oro(7), pelea("defensa", 4, I), pelea("ataque", 4, I)),
  "forja-volcanica": ficha("Forja volcánica", { zona: "Umbra" }, 25, 2, pelea("ataque", 5), pelea("defensa", 5), pelea("embestida", 15)),
} satisfies Record<string, FichaEdificio>;
export type IdEdificio = keyof typeof EDIFICIOS;
export const IDS_EDIFICIOS = Object.keys(EDIFICIOS) as IdEdificio[];

/** El tamanio del edificio: decide cuantos PR cuesta su guarnicion, que tambien son los que entran para atacarlo. */
export type Porte = "chico" | "mediano" | "grande";
const CHICOS: IdEdificio[] = ["mercado", "granero", "almacen", "laboratorio", "gremio-de-espias", "taller", "hospital", "biblioteca", "campanario", "laboratorio-alquimico", "gremio-de-asesinos", "molino", "aserradero"];
const GRANDES: IdEdificio[] = ["cuartel", "torre", "academia-militar", "catedral", "bastion", "orden-de-paladines", "necropolis", "fundicion-infernal", "foso-de-entrenamiento", "puente", "forja-volcanica"];
export const porteDe = (id: IdEdificio): Porte => (CHICOS.includes(id) ? "chico" : GRANDES.includes(id) ? "grande" : "mediano");
