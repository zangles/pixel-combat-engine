/** Reglas de colocacion previas al combate. Puro, igual que el motor. */
import { HABITUAL } from "./comportamientos.ts";
import { ARQUERO, AZUL, CABALLERIA, INFANTERIA, MAGO, ROJO, type Bando, type Bloque, type Config, type Despliegue, type PorTipo, type Tipo, type Tropa } from "./motor.ts";
import { calcularFlujo, regiones } from "./rutas.ts";
import type { Terreno } from "./terreno.ts";

/** Ambos modos usan 100 PR. El laboratorio conserva el costo uniforme para probar formaciones. */
export const PRESUPUESTO = 100;
export const COSTOS_CREATIVO: PorTipo<number> = [1, 1, 1, 1];
export const COSTOS: PorTipo<number> = [16, 22, 15, 42];

/** PR sin gastar. Se calcula de los bloques puestos, asi que quitar uno devuelve su costo solo. */
export function disponible(bloques: Bloque[], costos = COSTOS_CREATIVO, presupuesto = PRESUPUESTO): number {
  return presupuesto - bloques.reduce((s, b) => s + costos[b.tipo], 0);
}

/** Medio ancho y medio alto que ocupa un bloque en el mapa. */
export function medidas(b: Tropa, cfg: Config): { mx: number; my: number } {
  const filas = cfg.filasPorBloque[b.tipo];
  return { mx: (Math.ceil(b.soldados / filas) * cfg.espaciado) / 2, my: (filas * cfg.espaciado) / 2 };
}

/** Limites horizontales del sector de un bando: el 25 % de su extremo. */
export function sector(bando: Bando, cfg: Config): [number, number] {
  const largo = cfg.ancho * 0.25;
  return bando === AZUL ? [0, largo] : [cfg.ancho - largo, cfg.ancho];
}

/** Arma un bando con batallones [tipo, x, y], escritos como si fuera el azul; al rojo se lo espeja. */
export function formar(bando: Bando, batallones: [Tipo, number, number][], cfg: Config): Bloque[] {
  return batallones.map(([tipo, x, y]) => ({
    tipo,
    soldados: cfg.soldadosPorBloque[tipo],
    comportamiento: HABITUAL[tipo],
    x: bando === AZUL ? x : cfg.ancho - x,
    y,
  }));
}

/** Tres de infanteria en linea, arqueros y magos detras, y caballeria en un flanco. */
export function despliegueInicial(cfg: Config): Despliegue {
  const batallones: [Tipo, number, number][] = [
    [INFANTERIA, 43.6, 28.8],
    [INFANTERIA, 43.6, 56],
    [INFANTERIA, 43.6, 83.2],
    [ARQUERO, 26.8, 56],
    [MAGO, 30, 83.2],
    [CABALLERIA, 44.4, 7.6],
  ];
  return [formar(AZUL, batallones, cfg), formar(ROJO, batallones, cfg)];
}

/** El centro libre mas cercano a (x, y) para `b`, sin salir del sector ni pisar a otro bloque. null si no entra. */
export function lugar(otros: Bloque[], bando: Bando, b: Tropa, x: number, y: number, cfg: Config): [number, number] | null {
  const { mx, my } = medidas(b, cfg);
  const [izq, der] = sector(bando, cfg);
  const [x0, x1, y0, y1] = [izq + mx, der - mx, my, cfg.alto - my];
  const nx = Math.min(x1, Math.max(x0, x));
  const ny = Math.min(y1, Math.max(y0, y));
  // Candidatas: donde pide el puntero, o apoyado contra un borde o contra otro bloque.
  const xs = [nx, x0, x1];
  const ys = [ny, y0, y1];
  for (const o of otros) {
    const m = medidas(o, cfg);
    xs.push(o.x - mx - m.mx, o.x + mx + m.mx);
    ys.push(o.y - my - m.my, o.y + my + m.my);
  }
  const libre = (cx: number, cy: number) =>
    otros.every((o) => {
      const m = medidas(o, cfg);
      return Math.abs(o.x - cx) >= mx + m.mx - 1e-6 || Math.abs(o.y - cy) >= my + m.my - 1e-6;
    });
  let mejor = Infinity;
  let destino: [number, number] | null = null;
  for (const cx of xs) {
    if (cx < x0 - 1e-6 || cx > x1 + 1e-6) continue;
    for (const cy of ys) {
      if (cy < y0 - 1e-6 || cy > y1 + 1e-6) continue;
      const dist = (cx - nx) ** 2 + (cy - ny) ** 2;
      if (dist < mejor && libre(cx, cy)) {
        mejor = dist;
        destino = [cx, cy];
      }
    }
  }
  return destino;
}

/** Ubica `b` lo mas cerca posible de (x, y), sumandolo al bando si no estaba. Devuelve false si no hay espacio o PR. */
export function ubicar(bloques: Bloque[], bando: Bando, b: Bloque, x: number, y: number, cfg: Config, costos = COSTOS_CREATIVO, presupuesto = PRESUPUESTO): boolean {
  if (!bloques.includes(b) && costos[b.tipo] > disponible(bloques, costos, presupuesto)) return false;
  const destino = lugar(bloques.filter((o) => o !== b), bando, b, x, y, cfg);
  if (!destino) return false;
  [b.x, b.y] = destino;
  if (!bloques.includes(b)) bloques.push(b);
  return true;
}

/** Batallones que no tienen por donde llegar a ningun rival. */
export function aislados(d: Despliegue, terreno: Terreno): Bloque[] {
  if (terreno.llano) return [];
  return ([AZUL, ROJO] as const).flatMap((bando) => {
    const metas = new Map(d[bando === AZUL ? ROJO : AZUL].map((b) => [terreno.indice(b.x, b.y), 0]));
    return metas.size ? d[bando].filter((b) => calcularFlujo(terreno, b.tipo, metas).costo[terreno.indice(b.x, b.y)] === Infinity) : [];
  });
}

/** La línea representa el centro de la formación. Un terreno lento no invalida el tramo. */
export function tramoTransitable(terreno: Terreno, tipo: Tipo, desde: Pick<Bloque, "x" | "y">, hasta: Pick<Bloque, "x" | "y">): boolean {
  return terreno.pasable(desde.x, desde.y, hasta.x, hasta.y, tipo);
}

/** Batallones con algun punto de la ruta al que no se puede llegar. Van a ir hasta el lugar accesible mas cercano. */
export function sinLlegada(d: Despliegue, terreno: Terreno): Bloque[] {
  if (terreno.llano) return [];
  return d.flat().filter((b) => {
    if (!b.ruta?.length) return false;
    const region = regiones(terreno, b.tipo);
    return b.ruta.some((t) => region[terreno.indice(t.x, t.y)] !== region[terreno.indice(b.x, b.y)]);
  });
}

/** Donde cae una tropa agregada sin arrastrar: los tiradores, una fila atras. */
export function lugarSugerido(bando: Bando, tropa: Tropa, cfg: Config): [number, number] {
  const { mx } = medidas(tropa, cfg);
  const x = cfg.ancho * 0.25 - mx - (tropa.tipo === ARQUERO || tropa.tipo === MAGO ? 16.8 : 0);
  return [bando === AZUL ? x : cfg.ancho - x, cfg.alto / 2];
}
