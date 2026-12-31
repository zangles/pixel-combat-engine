/**
 * Lo que el arbol sabe del resto del juego: una lista de condiciones con nombre y numero. No sabe de donde salen, igual que
 * el combate con sus modificadores. Edificios, regiones, Grandeza o lo que sea se traducen a esta lista desde afuera.
 */
export interface Condicion {
  id: string;
  /** Solo para agruparlas al mostrarlas. */
  grupo: string;
  nombre: string;
  valor: number;
  /** Cuanto cambia con cada toque al probar. Sin definir, 1. */
  paso?: number;
  max?: number;
  /** Como se lee cuando un nodo pide llegar a ese numero. */
  pedir(min: number): string;
}
export type Valores = Readonly<Record<string, number>>;
export const valoresDe = (lista: Condicion[]): Valores => Object.fromEntries(lista.map((c) => [c.id, c.valor]));

/** Llegar a un numero (1 si no se dice), o cumplir cualquiera de varias. En una lista hacen falta todas. */
export type Requisito = { de: string; min?: number } | { alguno: Requisito[] };

export const cumple = (r: Requisito, v: Valores): boolean => ("alguno" in r ? r.alguno.some((x) => cumple(x, v)) : (v[r.de] ?? 0) >= (r.min ?? 1));
export const cumpleTodo = (rs: Requisito[] | undefined, v: Valores): boolean => (rs ?? []).every((r) => cumple(r, v));
/** Las condiciones que nombra un requisito, tambien las de adentro. */
export const nombradas = (r: Requisito): string[] => ("alguno" in r ? r.alguno.flatMap(nombradas) : [r.de]);
