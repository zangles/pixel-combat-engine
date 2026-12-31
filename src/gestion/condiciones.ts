/** Traduce la partida a las condiciones que entiende el arbol. Para que un nodo pueda pedir algo nuevo alcanza con agregarlo aca. */
import type { Condicion } from "../arbol/condiciones.ts";
import { AZUL, ROJO, type Bando } from "../motor.ts";
import { EDIFICIOS, IDS_EDIFICIOS, IDS_SINERGIAS, SINERGIAS, ZONAS, type Config } from "./config.ts";
import { duenioDeZona, grandeza, nivelSinergia, sinergiasEn, VERDE, type Estado } from "./partida.ts";

export function condicionesDe(estado: Estado, bando: Bando, cfg: Config): Condicion[] {
  const rival: Bando = bando === AZUL ? ROJO : AZUL;
  const propios = Object.values(estado.zonas).flat().flatMap((l) => (l.duenio === bando && l.edificio ? [l.edificio] : []));
  const batallas = estado.hechos.flatMap((h) => (h.tipo === "batalla" && h.gana ? [h] : []));
  const cuantas = (singular: string, plural: string) => (n: number) => (n === 1 ? `1 ${singular}` : `${n} ${plural}`);
  const lista: Condicion[] = [];
  const sumar = (grupo: string, id: string, nombre: string, valor: number, pedir: (n: number) => string, resto: Partial<Condicion> = {}) => lista.push({ id, grupo, nombre, valor, pedir, ...resto });

  const suma = (b: Bando) => Math.max(estado.grandeza[b], grandeza(estado, b, cfg));
  sumar("Grandeza", "grandeza", "Grandeza propia", suma(bando), (n) => `${n} de Grandeza propia`, { paso: 50 });
  sumar("Grandeza", "grandeza-conjunta", "Grandeza conjunta", suma(AZUL) + suma(ROJO), (n) => `${n} de Grandeza conjunta`, { paso: 50 });

  sumar("Territorio", "regiones", "Regiones dominadas", ZONAS.filter((z) => duenioDeZona(estado.zonas[z]) === bando).length, cuantas("región dominada", "regiones dominadas"), { max: ZONAS.length });
  for (const z of ZONAS) sumar("Territorio", `region/${z}`, `Dominar ${z}`, Number(duenioDeZona(estado.zonas[z]) === bando), () => `Dominar ${z}`, { max: 1 });

  sumar("Edificios", "edificios", "Edificios propios", propios.length, cuantas("edificio", "edificios"));
  // De cada tipo cuenta el mas alto, en cualquier region.
  for (const id of IDS_EDIFICIOS) if (EDIFICIOS[id].grupo !== "reserva") {
    const { nombre } = EDIFICIOS[id];
    sumar("Edificios", `edificio/${id}`, nombre, Math.max(0, ...propios.filter((e) => e.tipo === id).map((e) => e.niveles.length)), (n) => (n === 1 ? nombre : `${nombre} de nivel ${n}`), { max: cfg.nivelMaximoEdificio });
  }

  sumar("Sinergias", "sinergias", "Sinergias descubiertas", Object.keys(estado.sinergias).length, cuantas("sinergia descubierta", "sinergias descubiertas"));
  const activas = new Set(ZONAS.flatMap((z) => sinergiasEn(estado.zonas[z], bando)));
  for (const id of IDS_SINERGIAS) {
    const { nombre } = SINERGIAS[id];
    sumar("Sinergias", `sinergia/${id}`, nombre, activas.has(id) ? nivelSinergia(estado.sinergias[id] ?? 0, cfg) : 0, (n) => (n === 1 ? `${nombre} activa` : `${nombre} activa, de nivel ${n}`), { max: cfg.experiencia.length });
  }

  // Lo que paso en esta era. Sirve para los nodos que aparecen por un acontecimiento.
  sumar("Historia", "goblins", "Goblins vencidos", batallas.filter((b) => b.bando === bando && b.contra === VERDE).length, cuantas("campamento goblin vencido", "campamentos goblins vencidos"));
  sumar("Historia", "conquistas", "Edificios conquistados", batallas.filter((b) => b.bando === bando && b.contra === rival && !b.destruye).length, cuantas("edificio conquistado", "edificios conquistados"));
  sumar("Historia", "perdidos", "Edificios perdidos", batallas.filter((b) => b.bando === rival && b.contra === bando).length, cuantas("edificio perdido", "edificios perdidos"));
  sumar("Historia", "ruinas", "Ruinas reconstruidas", estado.hechos.filter((h) => h.tipo === "obra" && h.bando === bando && h.reconstruido).length, cuantas("ruina reconstruida", "ruinas reconstruidas"));
  sumar("Historia", "eras", "Eras cerradas", estado.eras.length, cuantas("era cerrada", "eras cerradas"));
  return lista;
}
