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

/** `metas`: casillas de destino con un costo inicial, en metros de suelo. */
export function calcularFlujo(terreno: Terreno, tipo: Tipo, metas: Map<number, number>, dominio = 0): Flujo {
  const { columnas, filas, casillas, alturas } = terreno;
  const n = columnas * filas;
  const costo = new Float64Array(n).fill(Infinity);
  const lento = (i: number) => 1 / ritmoEn(casillas[i] as TipoTerreno, tipo, dominio);

  /** Costo de caminar de `desde` a su vecina `hasta`; Infinity si hay una pared o se cortaria una esquina. */
  const tramo = (desde: number, hasta: number, vx: number, vy: number, largo: number) => {
    if (!terreno.comunica(desde, hasta, tipo)) return Infinity;
    if (vx !== 0 && vy !== 0) {
      for (const esquina of [desde + vx, desde + vy * columnas]) {
        if (!terreno.comunica(desde, esquina, tipo) || !terreno.comunica(esquina, hasta, tipo)) return Infinity;
      }
    }
    return (largo * CASILLA * (lento(desde) + lento(hasta))) / 2 + CASILLA * (1 / ritmoCuesta(alturas[hasta] - alturas[desde]) - 1);
  };

  // Dijkstra desde los destinos hacia afuera, con un monticulo binario.
  const monton: [number, number][] = [];
  const meter = (c: number, i: number) => {
    let k = monton.push([c, i]) - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (monton[p][0] <= monton[k][0]) break;
      [monton[p], monton[k]] = [monton[k], monton[p]];
      k = p;
    }
  };
  const sacar = (): [number, number] => {
    const tope = monton[0];
    const ultimo = monton.pop()!;
    if (monton.length) {
      monton[0] = ultimo;
      for (let k = 0; ; ) {
        let m = k;
        for (const h of [2 * k + 1, 2 * k + 2]) if (h < monton.length && monton[h][0] < monton[m][0]) m = h;
        if (m === k) break;
        [monton[m], monton[k]] = [monton[k], monton[m]];
        k = m;
      }
    }
    return tope;
  };

  for (const [i, c] of metas) {
    costo[i] = c;
    meter(c, i);
  }
  while (monton.length) {
    const [c, i] = sacar();
    if (c > costo[i]) continue;
    const col = i % columnas;
    const fil = (i - col) / columnas;
    for (const [vx, vy, largo] of VECINOS) {
      const cx = col + vx;
      const cy = fil + vy;
      if (cx < 0 || cy < 0 || cx >= columnas || cy >= filas) continue;
      const j = cy * columnas + cx;
      const nuevo = c + tramo(j, i, -vx, -vy, largo); // se camina de j hacia el destino
      if (nuevo < costo[j]) {
        costo[j] = nuevo;
        meter(nuevo, j);
      }
    }
  }

  const siguiente = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const col = i % columnas;
    const fil = (i - col) / columnas;
    let mejor = i;
    let menor = costo[i];
    for (const [vx, vy, largo] of VECINOS) {
      const cx = col + vx;
      const cy = fil + vy;
      if (cx < 0 || cy < 0 || cx >= columnas || cy >= filas) continue;
      const j = cy * columnas + cx;
      const total = costo[j] + tramo(i, j, vx, vy, largo);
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
  for (let i = 0; i < n; i++) {
    let j = siguiente[siguiente[i]];
    const centro = (k: number): [number, number] => [((k % columnas) + 0.5) * CASILLA, (Math.floor(k / columnas) + 0.5) * CASILLA];
    if (!terreno.pasable(...centro(i), ...centro(j), tipo)) j = siguiente[i];
    const vx = (j % columnas) - (i % columnas);
    const vy = Math.floor(j / columnas) - Math.floor(i / columnas);
    const d = distancia(vx, vy) || 1;
    dx[i] = vx / d;
    dy[i] = vy / d;
  }
  return { dx, dy, costo, siguiente };
}
