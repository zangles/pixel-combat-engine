/**
 * Campo de flujo: para cada casilla, hacia donde caminar para llegar antes a algun enemigo.
 * Se calcula una vez y lo comparten todos los soldados que se mueven igual.
 */
import { largo as distancia } from "./azar.ts";
import { CASILLA, ritmoCuesta, ritmoEn, type Terreno, type TipoTerreno } from "./terreno.ts";
import type { Tipo } from "./tipos.ts";

const RAIZ2 = Math.SQRT2;
const VECINOS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, RAIZ2], [-1, 1, RAIZ2], [1, -1, RAIZ2], [-1, -1, RAIZ2],
];

export interface Flujo {
  /** Direccion unitaria por casilla; (0, 0) si ya hay un enemigo ahi. */
  dx: Float64Array;
  dy: Float64Array;
  /** Metros equivalentes en llano hasta el destino; Infinity si no hay camino. */
  costo: Float64Array;
  /** Casilla vecina a la que conviene pasar; ella misma si ya llego o no hay camino. */
  siguiente: Int32Array;
}

/** Lo que cuesta pasar entre casillas vecinas para un tipo de tropa. No depende de donde esten los enemigos. */
interface Red {
  casillas: Uint8Array;
  alturas: Uint8Array;
  /** Ocho por casilla, en el orden de VECINOS. -1 si se sale del mapa. */
  vecina: Int32Array;
  /** De la casilla a su vecina, y de la vecina a la casilla. Infinity si hay una pared o se cortaria una esquina. */
  ida: Float64Array;
  vuelta: Float64Array;
  /** Se puede ir derecho a cada casilla a dos pasos o menos? 0: sin averiguar, 1: si, 2: no. */
  derecho: Uint8Array;
}

const redes = new WeakMap<Terreno, Map<string, Red>>();
type Criterio = "tiempo" | "distancia";
const iguales = (a: Uint8Array, b: Uint8Array): boolean => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

/** Se calcula una vez por mapa. Compara las casillas porque el editor y los edificios las cambian en el lugar. */
function redDe(terreno: Terreno, tipo: Tipo, dominio: number, criterio: Criterio): Red {
  let propias = redes.get(terreno);
  if (!propias) redes.set(terreno, (propias = new Map()));
  const clave = `${tipo}/${criterio === "distancia" ? criterio : dominio}`;
  const previa = propias.get(clave);
  const { columnas, filas, casillas, alturas } = terreno;
  if (previa && iguales(previa.casillas, casillas) && iguales(previa.alturas, alturas)) return previa;
  const n = columnas * filas;
  const vecina = new Int32Array(n * 8).fill(-1);
  const ida = new Float64Array(n * 8).fill(Infinity);
  const vuelta = new Float64Array(n * 8).fill(Infinity);
  const lento = (i: number) => 1 / ritmoEn(casillas[i] as TipoTerreno, tipo, dominio);
  const tramo = (desde: number, hasta: number, largo: number) => {
    if (!terreno.comunica(desde, hasta, tipo)) return Infinity;
    if (criterio === "distancia") return largo * CASILLA;
    return (largo * CASILLA * (lento(desde) + lento(hasta))) / 2 + CASILLA * (1 / ritmoCuesta(alturas[hasta] - alturas[desde]) - 1);
  };
  for (let i = 0; i < n; i++) {
    const col = i % columnas;
    const fil = (i - col) / columnas;
    VECINOS.forEach(([vx, vy, largo], v) => {
      const cx = col + vx;
      const cy = fil + vy;
      if (cx < 0 || cy < 0 || cx >= columnas || cy >= filas) return;
      const j = cy * columnas + cx;
      vecina[i * 8 + v] = j;
      ida[i * 8 + v] = tramo(i, j, largo);
      vuelta[i * 8 + v] = tramo(j, i, largo);
    });
  }
  const red = { casillas: casillas.slice(), alturas: alturas.slice(), vecina, ida, vuelta, derecho: new Uint8Array(n * 25) };
  propias.set(clave, red);
  return red;
}

/** `metas`: casillas de destino con un costo inicial, en metros de suelo. */
export function calcularFlujo(terreno: Terreno, tipo: Tipo, metas: Map<number, number>, dominio = 0, criterio: Criterio = "tiempo"): Flujo {
  const { columnas, filas } = terreno;
  const n = columnas * filas;
  const { vecina, ida, vuelta, derecho } = redDe(terreno, tipo, dominio, criterio);
  const costo = new Float64Array(n).fill(Infinity);

  // Dijkstra desde los destinos hacia afuera, con un monticulo binario.
  const costos: number[] = [];
  const quienes: number[] = [];
  const meter = (c: number, i: number) => {
    let k = costos.length;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (costos[p] <= c) break;
      costos[k] = costos[p];
      quienes[k] = quienes[p];
      k = p;
    }
    costos[k] = c;
    quienes[k] = i;
  };
  for (const [i, c] of metas) {
    costo[i] = c;
    meter(c, i);
  }
  while (costos.length) {
    const c = costos[0];
    const i = quienes[0];
    const uc = costos.pop()!;
    const ui = quienes.pop()!;
    const m = costos.length;
    if (m) {
      let k = 0;
      for (;;) {
        let h = 2 * k + 1;
        if (h >= m) break;
        if (h + 1 < m && costos[h + 1] < costos[h]) h++;
        if (costos[h] >= uc) break;
        costos[k] = costos[h];
        quienes[k] = quienes[h];
        k = h;
      }
      costos[k] = uc;
      quienes[k] = ui;
    }
    if (c > costo[i]) continue;
    for (let e = i * 8; e < i * 8 + 8; e++) {
      const j = vecina[e];
      if (j < 0) continue;
      const nuevo = c + vuelta[e]; // se camina de j hacia el destino
      if (nuevo < costo[j]) {
        costo[j] = nuevo;
        meter(nuevo, j);
      }
    }
  }

  const siguiente = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    let mejor = i;
    let menor = costo[i];
    for (let e = i * 8; e < i * 8 + 8; e++) {
      const j = vecina[e];
      if (j < 0) continue;
      const total = costo[j] + ida[e];
      if (costo[j] < costo[i] && total < menor + 1e-6) {
        menor = total;
        mejor = j;
      }
    }
    siguiente[i] = mejor;
  }
  // Se apunta dos casillas adelante para que el recorrido no vaya en escalera.
  const dx = new Float64Array(n);
  const dy = new Float64Array(n);
  const centro = (k: number): [number, number] => [((k % columnas) + 0.5) * CASILLA, (Math.floor(k / columnas) + 0.5) * CASILLA];
  for (let i = 0; i < n; i++) {
    const j = siguiente[siguiente[i]];
    let vx = (j % columnas) - (i % columnas);
    let vy = Math.floor(j / columnas) - Math.floor(i / columnas);
    const clave = i * 25 + (vy + 2) * 5 + vx + 2;
    if (!derecho[clave]) derecho[clave] = terreno.pasable(...centro(i), ...centro(j), tipo) ? 1 : 2;
    if (derecho[clave] === 2) {
      vx = (siguiente[i] % columnas) - (i % columnas);
      vy = Math.floor(siguiente[i] / columnas) - Math.floor(i / columnas);
    }
    const d = distancia(vx, vy) || 1;
    dx[i] = vx / d;
    dy[i] = vy / d;
  }
  return { dx, dy, costo, siguiente };
}

/**
 * Region a la que pertenece cada casilla para un tipo de tropa: entre dos casillas de la misma region siempre hay
 * camino, y entre dos de regiones distintas, nunca.
 */
export function regiones(terreno: Terreno, tipo: Tipo): Int32Array {
  const { columnas, filas } = terreno;
  const region = new Int32Array(columnas * filas).fill(-1);
  let cuantas = 0;
  for (let i = 0; i < region.length; i++) {
    if (region[i] >= 0) continue;
    region[i] = cuantas;
    const cola = [i];
    for (const j of cola) {
      const c = j % columnas;
      const f = (j - c) / columnas;
      for (const [vx, vy] of VECINOS) {
        if (c + vx < 0 || f + vy < 0 || c + vx >= columnas || f + vy >= filas) continue;
        const k = j + vy * columnas + vx;
        if (region[k] >= 0 || !terreno.comunica(j, k, tipo)) continue;
        region[k] = cuantas;
        cola.push(k);
      }
    }
    cuantas++;
  }
  return region;
}
