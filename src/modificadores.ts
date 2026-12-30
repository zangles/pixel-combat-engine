/**
 * Ventajas y desventajas (buffs y debuffs) de un bando. Puro.
 * El motor recibe una lista por bando y no sabe de donde sale cada una: edificios, equipo o lo que sea se traducen
 * a esta lista antes de empezar.
 */
import type { IdComportamiento } from "./comportamientos.ts";
import type { Atributos } from "./motor.ts";
import { TIPOS, TRAMOS_MAXIMOS, type PorTipo, type Tipo } from "./tipos.ts";

export interface Modificador {
  atributo: IdAtributo;
  /** Positivo es ventaja y negativo, desventaja. En la unidad del atributo. */
  valor: number;
  /** A que tropa afecta. Sin definir, a todas. Las ordenes son siempre de todo el bando. */
  tipo?: Tipo;
}

export interface FichaAtributo {
  nombre: string;
  descripcion: string;
  /** "permiso": se tiene o no se tiene. */
  unidad: "%" | "% por s" | "puntos" | "permiso";
  /** Limites de la suma, para que ninguna combinacion rompa el combate. */
  min: number;
  max: number;
  /** Cuanto cambia con cada toque en la pagina. */
  paso: number;
}

export const ATRIBUTOS = {
  vida: { nombre: "Vida", descripcion: "Vida máxima", unidad: "%", min: -75, max: 300, paso: 10 },
  defensa: { nombre: "Defensa", descripcion: "Con +100 % recibe la mitad de daño", unidad: "%", min: -75, max: 300, paso: 10 },
  ataque: { nombre: "Ataque", descripcion: "Daño de cada golpe, flecha o hechizo", unidad: "%", min: -75, max: 300, paso: 10 },
  cadencia: { nombre: "Cadencia", descripcion: "Ataques por segundo", unidad: "%", min: -75, max: 300, paso: 10 },
  velocidad: { nombre: "Velocidad", descripcion: "Al moverse", unidad: "%", min: -75, max: 200, paso: 10 },
  alcance: { nombre: "Alcance", descripcion: "Solo arqueros y magos", unidad: "%", min: -60, max: 200, paso: 10 },
  area: { nombre: "Área", descripcion: "Radio de los hechizos", unidad: "%", min: -75, max: 200, paso: 10 },
  embestida: { nombre: "Embestida", descripcion: "Primer golpe de la caballería a la carrera", unidad: "%", min: -75, max: 300, paso: 10 },
  terreno: { nombre: "Dominio del terreno", descripcion: "Con +100 % río y bosque no lo frenan", unidad: "%", min: -75, max: 100, paso: 25 },
  regeneracion: { nombre: "Regeneración", descripcion: "Vida que recupera sin recibir daño; en negativo, veneno constante", unidad: "% por s", min: -10, max: 10, paso: 0.5 },
  vampirismo: { nombre: "Robo de vida", descripcion: "Recupera parte de la vida que quita", unidad: "%", min: 0, max: 100, paso: 10 },
  espinas: { nombre: "Espinas", descripcion: "Devuelve parte del daño cuerpo a cuerpo", unidad: "%", min: 0, max: 100, paso: 10 },
  ruta: { nombre: "Puntos de ruta", descripcion: "Cuántos puntos se le pueden marcar antes de actuar. Con 0 no hay rutas", unidad: "puntos", min: 0, max: TRAMOS_MAXIMOS, paso: 1 },
  marcha: { nombre: "Marcha", descripcion: "Permite recorrer un tramo ignorando enemigos. Sin esto, todos avanzan peleando", unidad: "permiso", min: 0, max: 1, paso: 1 },
  caceria: { nombre: "Cacería", descripcion: "Permite ordenar que busquen arqueros y magos", unidad: "permiso", min: 0, max: 1, paso: 1 },
  guardia: { nombre: "Guardia", descripcion: "Permite ordenar que defiendan su lugar", unidad: "permiso", min: 0, max: 1, paso: 1 },
  espionaje: { nombre: "Espionaje", descripcion: "Revela el plan del rival antes de empezar; cada dos niveles del rival tapan uno", unidad: "puntos", min: 0, max: 4, paso: 1 },
} satisfies Record<string, FichaAtributo>;
export type IdAtributo = keyof typeof ATRIBUTOS;
export const IDS_ATRIBUTOS = Object.keys(ATRIBUTOS) as IdAtributo[];

/** Todas las ordenes disponibles. Es lo que usa el motor si no se le pasan modificadores. */
export const TODO_DESBLOQUEADO: Modificador[] = [
  { atributo: "ruta", valor: TRAMOS_MAXIMOS },
  { atributo: "marcha", valor: 1 },
  { atributo: "caceria", valor: 1 },
  { atributo: "guardia", valor: 1 },
];

/** Los que habilitan ordenes o informacion en lugar de cambiar la fuerza. Los tiene todo el bando o no los tiene nadie. */
export const IDS_ORDENES = ["ruta", "marcha", "caceria", "guardia", "espionaje"] as const satisfies readonly IdAtributo[];
export type IdOrden = (typeof IDS_ORDENES)[number];
export const esOrden = (id: IdAtributo): id is IdOrden => (IDS_ORDENES as readonly string[]).includes(id);

/** Los atributos de una tropa con todo lo de su bando ya aplicado. */
export interface AtributosEnBatalla extends Atributos {
  /** Divide el danio recibido. */
  defensa: number;
  /** De -0,75 a 1: que parte del freno de rio y bosque ignora. */
  dominio: number;
  /** Vida por segundo; negativa si pierde. */
  regeneracion: number;
  /** Fraccion del danio hecho que recupera, y del recibido que devuelve. */
  vampirismo: number;
  espinas: number;
  /** Puntos de ruta que puede usar. Los que sobren se ignoran. */
  tramos: number;
  /** Puede marchar sin pelear? Si no, sus tramos son todos peleando. */
  marcha: boolean;
  /** Que comportamientos puede tener. En lugar de uno bloqueado usa Asalto. */
  conductas: Record<IdComportamiento, boolean>;
}

/** Los modificadores del mismo atributo se suman entre si y se aplican una sola vez, asi que el orden no importa. */
export function suma(modificadores: Modificador[], atributo: IdAtributo, tipo: Tipo): number {
  const total = modificadores.reduce((s, m) => (m.atributo === atributo && (m.tipo === undefined || m.tipo === tipo || esOrden(atributo)) ? s + m.valor : s), 0);
  const { min, max }: FichaAtributo = ATRIBUTOS[atributo];
  return Math.min(max, Math.max(min, total));
}

/** Cuanto tiene un bando de una orden: puntos de ruta, nivel de espionaje, o 1 y 0 en las demas. */
export const nivelOrden = (modificadores: Modificador[], id: IdOrden): number => Math.floor(suma(modificadores, id, 0));

export function aplicarModificadores(base: PorTipo<Atributos>, modificadores: Modificador[], esADistancia: (a: Atributos) => boolean): PorTipo<AtributosEnBatalla> {
  return TIPOS.map((tipo): AtributosEnBatalla => {
    const a = base[tipo];
    const de = (id: IdAtributo) => suma(modificadores, id, tipo) / 100;
    const vida = a.vida * (1 + de("vida"));
    const ataque = 1 + de("ataque");
    return {
      vida,
      danio: a.danio * ataque,
      velocidad: a.velocidad * (1 + de("velocidad")),
      alcance: esADistancia(a) ? a.alcance * (1 + de("alcance")) : a.alcance,
      cadencia: a.cadencia / (1 + de("cadencia")),
      embestida: a.embestida === undefined ? undefined : a.embestida * ataque * (1 + de("embestida")),
      radio: a.radio === undefined ? undefined : a.radio * (1 + de("area")),
      defensa: 1 + de("defensa"),
      dominio: de("terreno"),
      regeneracion: vida * de("regeneracion"),
      vampirismo: de("vampirismo"),
      espinas: de("espinas"),
      tramos: nivelOrden(modificadores, "ruta"),
      marcha: nivelOrden(modificadores, "marcha") > 0,
      conductas: { asalto: true, caceria: nivelOrden(modificadores, "caceria") > 0, guardia: nivelOrden(modificadores, "guardia") > 0 },
    };
  }) as PorTipo<AtributosEnBatalla>;
}

/** Junta los del mismo atributo y tropa en uno solo con la suma. El motor los suma igual; sirve para mostrarlos y editarlos. */
export function agrupar(lista: Modificador[]): Modificador[] {
  const juntos = new Map<string, Modificador>();
  for (const m of lista) {
    const clave = `${m.atributo}/${m.tipo ?? ""}`;
    juntos.set(clave, { ...m, valor: (juntos.get(clave)?.valor ?? 0) + m.valor });
  }
  return [...juntos.values()].filter((m) => m.valor !== 0);
}

/** Valida una lista que viene de afuera; descarta lo que no reconoce. */
export function leerModificadores(lista: unknown): Modificador[] {
  if (!Array.isArray(lista)) return [];
  const leidos = lista
    .filter((m) => m && Object.hasOwn(ATRIBUTOS, m.atributo) && Number.isFinite(m.valor) && (m.tipo === undefined || TIPOS.includes(m.tipo)))
    .map(({ atributo, valor, tipo }) => ({ atributo, valor, ...(tipo === undefined ? {} : { tipo }) }));
  // Las ordenes pudieron guardarse por tropa: vale para todos lo que tenia la mejor dotada.
  const ordenes = IDS_ORDENES.map((atributo) => {
    const propios = leidos.filter((m) => m.atributo === atributo);
    const total = (t: Tipo) => propios.reduce((n, m) => (m.tipo === undefined || m.tipo === t ? n + m.valor : n), 0);
    return { atributo, valor: Math.min(ATRIBUTOS[atributo].max, Math.max(...TIPOS.map(total))) };
  });
  return [...leidos.filter((m) => !esOrden(m.atributo)), ...ordenes.filter((m) => m.valor > 0)];
}
