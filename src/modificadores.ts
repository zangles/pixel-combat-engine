/**
 * Ventajas y desventajas (buffs y debuffs) de un bando. Puro.
 * El motor recibe una lista por bando y no sabe de donde sale cada una: edificios, equipo o lo que sea se traducen
 * a esta lista antes de empezar.
 */
import type { Atributos } from "./motor.ts";
import { TIPOS, type PorTipo, type Tipo } from "./tipos.ts";

export interface Modificador {
  atributo: IdAtributo;
  /** Positivo es ventaja y negativo, desventaja. En la unidad del atributo. */
  valor: number;
  /** A que tropa afecta. Sin definir, a todas. */
  tipo?: Tipo;
}

export interface FichaAtributo {
  nombre: string;
  descripcion: string;
  unidad: "%" | "% por s";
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
} satisfies Record<string, FichaAtributo>;
export type IdAtributo = keyof typeof ATRIBUTOS;
export const IDS_ATRIBUTOS = Object.keys(ATRIBUTOS) as IdAtributo[];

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
}

/** Los modificadores del mismo atributo se suman entre si y se aplican una sola vez, asi que el orden no importa. */
export function suma(modificadores: Modificador[], atributo: IdAtributo, tipo: Tipo): number {
  const total = modificadores.reduce((s, m) => (m.atributo === atributo && (m.tipo === undefined || m.tipo === tipo) ? s + m.valor : s), 0);
  const { min, max }: FichaAtributo = ATRIBUTOS[atributo];
  return Math.min(max, Math.max(min, total));
}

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
  return lista
    .filter((m) => m && Object.hasOwn(ATRIBUTOS, m.atributo) && Number.isFinite(m.valor) && (m.tipo === undefined || TIPOS.includes(m.tipo)))
    .map(({ atributo, valor, tipo }) => ({ atributo, valor, ...(tipo === undefined ? {} : { tipo }) }));
}
