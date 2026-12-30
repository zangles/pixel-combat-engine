/** Lee el mapa como lo haria un general azul: pasos obligados, alturas utiles y flancos abiertos. Puro. */
import { calcularFlujo, regiones, type Flujo } from "./rutas.ts";
import { CASILLA, DESNIVEL_QUE_PASA, RIO, type Terreno } from "./terreno.ts";
import { ARQUERO, CABALLERIA, INFANTERIA } from "./tipos.ts";

export interface Lugar { x: number; y: number }
export interface Paso extends Lugar {
  /** Metros de ancho y fraccion de los caminos que pasan por ahi. */
  ancho: number;
  transito: number;
}
export interface Altura extends Lugar {
  /** Niveles por encima de lo que tiene adelante. */
  ventaja: number;
}
export interface Flanco {
  lado: "norte" | "sur";
  /** Mitad del recorrido y final, detras de las lineas rojas. */
  medio: Lugar;
  fondo: Lugar;
  /** Cuanto mas lento es que en llano: 1 = libre. */
  demora: number;
}
export interface Lectura { pasos: Paso[]; alturas: Altura[]; flancos: Flanco[] }

const centro = (t: Terreno, i: number): Lugar => ({ x: ((i % t.columnas) + 0.5) * CASILLA, y: (Math.floor(i / t.columnas) + 0.5) * CASILLA });

/** Un paso es angosto, tiene agua o barranco a los lados y por ahi va buena parte de los caminos. */
function leerPasos(t: Terreno): Paso[] {
  const { columnas, filas } = t;
  const [desde, hasta] = [Math.round(columnas * 0.25), Math.round(columnas * 0.75)];
  const metas = new Map(Array.from({ length: filas }, (_, f) => [f * columnas + hasta, 0]));
  const { siguiente, costo } = calcularFlujo(t, INFANTERIA, metas);
  const transito = new Uint16Array(columnas * filas);
  let caminos = 0;
  for (let f = 0; f < filas; f++) {
    let i = f * columnas + desde;
    if (!Number.isFinite(costo[i])) continue;
    caminos++;
    for (; ; i = siguiente[i]) {
      transito[i]++;
      if (siguiente[i] === i) break;
    }
  }
  const cerrado = (i: number, j: number) => t.casillas[j] === RIO || !t.sinPared(i, j, DESNIVEL_QUE_PASA[INFANTERIA]);
  const pasos: Paso[] = [];
  for (let c = desde + 2; c < hasta - 1; c++) {
    for (let f = 0; f < filas; ) {
      const inicio = f++;
      let i = inicio * columnas + c;
      if (t.casillas[i] === RIO) continue;
      let pasan = transito[i];
      while (f < filas && !cerrado(i, i + columnas)) {
        i += columnas;
        pasan += transito[i];
        f++;
      }
      if (f - inicio > 7 || pasan < caminos * 0.2) continue;
      pasos.push({ x: (c + 0.5) * CASILLA, y: ((inicio + f) / 2) * CASILLA, ancho: (f - inicio) * CASILLA, transito: Math.min(1, pasan / caminos) });
    }
  }
  return separar(pasos.sort((a, b) => a.ancho - b.ancho || b.transito - a.transito || a.x - b.x), 28, 3);
}

/** Donde entra un batallon de arqueros mas alto que lo que tiene adelante, sin pasar de la mitad del mapa. */
function leerAlturas(t: Terreno): Altura[] {
  const region = regiones(t, ARQUERO);
  const casa = region[t.indice(26, 56)];
  const media = (c0: number, c1: number, f0: number, f1: number) => {
    let suma = 0;
    for (let c = c0; c <= c1; c++) for (let f = f0; f <= f1; f++) suma += t.alturas[f * t.columnas + c];
    return suma / ((c1 - c0 + 1) * (f1 - f0 + 1));
  };
  const alturas: Altura[] = [];
  for (let c = 3; c < t.columnas * 0.48; c++) for (let f = 3; f < t.filas - 3; f++) {
    if (region[f * t.columnas + c] !== casa) continue;
    const ventaja = media(c - 1, c, f - 3, f + 3) - media(c + 3, c + 9, f - 3, f + 3);
    if (ventaja >= 0.8) alturas.push({ x: c * CASILLA, y: (f + 0.5) * CASILLA, ventaja });
  }
  return separar(alturas.sort((a, b) => b.ventaja - a.ventaja || a.x - b.x || a.y - b.y), 28, 2);
}

/** Por donde puede ir la caballeria hasta el fondo rojo pegada a un borde. */
function leerFlancos(t: Terreno): Flanco[] {
  const region = regiones(t, CABALLERIA);
  const ancho = t.columnas * CASILLA;
  const alto = t.filas * CASILLA;
  const flujos = new Map<number, Flujo>();
  const costo = (a: Lugar, b: Lugar) => {
    const meta = t.indice(b.x, b.y);
    if (!flujos.has(meta)) flujos.set(meta, calcularFlujo(t, CABALLERIA, new Map([[meta, 0]])));
    return flujos.get(meta)!.costo[t.indice(a.x, a.y)];
  };
  return (["norte", "sur"] as const).flatMap((lado) => {
    const y = (d: number) => (lado === "norte" ? d : alto - d);
    let mejor: Flanco | undefined;
    for (const d1 of [8, 14, 20]) for (const d2 of [12, 20]) {
      const [inicio, medio, fondo] = [{ x: 44, y: y(12) }, { x: ancho * 0.56, y: y(d1) }, { x: ancho * 0.87, y: y(d2) }];
      if (region[t.indice(medio.x, medio.y)] !== region[t.indice(fondo.x, fondo.y)]) continue;
      const demora = (costo(inicio, medio) + costo(medio, fondo)) / (fondo.x - inicio.x);
      if (demora < (mejor?.demora ?? 1.6)) mejor = { lado, medio, fondo, demora };
    }
    return mejor ? [mejor] : [];
  }).sort((a, b) => a.demora - b.demora);
}

/** Se queda con los mejores que no esten pegados entre si. */
function separar<T extends Lugar>(lugares: T[], distancia: number, cuantos: number): T[] {
  const elegidos: T[] = [];
  for (const l of lugares) {
    if (elegidos.length < cuantos && elegidos.every((e) => (e.x - l.x) ** 2 + (e.y - l.y) ** 2 >= distancia ** 2)) elegidos.push(l);
  }
  return elegidos;
}

export const leerMapa = (t: Terreno): Lectura => ({ pasos: leerPasos(t), alturas: leerAlturas(t), flancos: leerFlancos(t) });
