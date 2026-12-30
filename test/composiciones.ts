/**
 * Ejercitos con la misma cantidad de batallones en modo creativo.
 *   node test/composiciones.ts conductas [batallas]  la formacion inicial, cambiando un solo comportamiento
 *   node test/composiciones.ts ejercitos [batallas] [filtro]  todos contra todos
 * Al final se puede agregar un mapa: Albor, Valdepuente o Fresneda.
 */
import { type IdComportamiento } from "../src/comportamientos.ts";
import { COSTOS_CREATIVO as COSTOS, formar } from "../src/despliegue.ts";
import { ARQUERO as A, AZUL, Batalla, CABALLERIA as C, CONFIG, DT, INFANTERIA as I, MAGO as M, ROJO, type Bando, type Bloque, type Tipo } from "../src/motor.ts";

import { MAPAS } from "../src/terreno.ts";

type Fila = [Tipo, number, number, IdComportamiento?, [number, number]?]; // el ultimo es el punto a defender
const armar = (lado: Bando, filas: Fila[]): Bloque[] =>
  formar(lado, filas.map(([t, x, y]): [Tipo, number, number] => [t, x, y]), CONFIG).map((b, k) => {
    const [px, py] = filas[k][4] ?? [];
    const ruta = px === undefined ? undefined : [{ x: lado === AZUL ? px : CONFIG.ancho - px, y: py!, modo: "pelear" as const }];
    return { ...b, comportamiento: filas[k][3] ?? b.comportamiento, ruta };
  });

const N = Number(process.argv[3] ?? 10);
const mapa = process.argv.slice(4).find((a) => MAPAS[a]) ?? "Albor";
const terreno = MAPAS[mapa](CONFIG.ancho, CONFIG.alto);
let trabadas = 0, relevos = 0, total = 0;
function cruce(a: Fila[], b: Fila[]) {
  let gana = 0, tiempo = 0, quedan = 0;
  for (let k = 0; k < N; k++) {
    const lado: Bando = k % 2 === 0 ? AZUL : ROJO;
    const otro: Bando = lado === AZUL ? ROJO : AZUL;
    const x = new Batalla(lado === AZUL ? [armar(lado, a), armar(otro, b)] : [armar(otro, b), armar(lado, a)], CONFIG, Math.random, terreno);
    const inicial = [...x.vivos];
    while (x.resultado === null && x.paso < 600 / DT) x.avanzar();
    total++;
    if (x.resultado === null) trabadas++;
    if (x.sinGuardias) relevos++;
    if (x.resultado === lado) gana++;
    else if (x.resultado !== otro) gana += 0.5;
    tiempo += x.tiempo / N;
    quedan += Math.max(x.vivos[0] / inicial[0], x.vivos[1] / inicial[1]) / N;
  }
  return { p: gana / N, tiempo, quedan };
}

const linea = (t: Tipo, x: number, c?: IdComportamiento): Fila[] => [28.8, 56, 83.2].map((y): Fila => [t, x, y, c]);
const seis = (t: Tipo): Fila[] => [10, 28, 46, 64, 82, 100].map((y): Fila => [t, 43, y]);
const BASE: Fila[] = [...linea(I, 43.6), [A, 26.8, 56], [M, 30, 83.2], [C, 44.4, 7.6]];
const con = (cambios: Record<number, IdComportamiento>): Fila[] => BASE.map(([t, x, y, c], k): Fila => [t, x, y, cambios[k] ?? c]);

if (process.argv[2] === "conductas") {
  const VARIANTES: Record<string, Fila[]> = {
    "sin cambios (control)": BASE,
    "caballeria en Asalto": con({ 5: "asalto" }),
    "caballeria en Guardia": con({ 5: "guardia" }),
    "infanteria del centro en Guardia": con({ 1: "guardia" }),
    "toda la infanteria en Guardia": con({ 0: "guardia", 1: "guardia", 2: "guardia" }),
    "arqueros en Guardia": con({ 3: "guardia" }),
    "magos en Guardia": con({ 4: "guardia" }),
    "infanteria del centro tapa el puente": BASE.map((f, k): Fila => (k === 1 ? [I, 43.6, 56, "guardia", [80, 56]] : f)),
    "infanteria tapa, tiradores cubren": BASE.map((f, k): Fila =>
      k < 3 ? [I, 43.6, f[2], "guardia", [80, [42, 56, 70][k]]] : k === 3 ? [A, 26.8, 56, "guardia", [62, 56]] : k === 4 ? [M, 30, 83.2, "guardia", [66, 74]] : f),
    "todos esperan pasando el puente": BASE.map((f, k): Fila => [f[0], f[1], f[2], "guardia", ([[74, 34], [74, 56], [74, 78], [56, 56], [60, 80], [64, 20]] as [number, number][])[k]]),
    "infanteria en Caceria": con({ 0: "caceria", 1: "caceria", 2: "caceria" }),
    "todos en Guardia": con({ 0: "guardia", 1: "guardia", 2: "guardia", 3: "guardia", 4: "guardia", 5: "guardia" }),
  };
  for (const [nombre, v] of Object.entries(VARIANTES)) {
    const r = cruce(v, BASE);
    console.log(`${nombre.padEnd(34)} gana ${String(Math.round(r.p * 100)).padStart(3)} %   ${r.tiempo.toFixed(0)} s   sobrevive ${Math.round(r.quedan * 100)} %`);
  }
} else {
  const E: Record<string, Fila[]> = {
    mixto: BASE,
    "pura infanteria": [...linea(I, 43.6), ...linea(I, 30.8)],
    "puros arqueros": [...linea(A, 43.6), ...linea(A, 30.8)],
    "pura caballeria": seis(C),
    "puros magos": seis(M),
    "infanteria + arqueros": [...linea(I, 43.6), ...linea(A, 30.8)],
    "infanteria + magos": [...linea(I, 43.6), ...linea(M, 31)],
    "yunque y martillo": [...linea(I, 43.6, "guardia"), [A, 26.8, 56], [C, 44.4, 7.6], [C, 44.4, 104.4]],
    "muralla (todo Guardia)": [...linea(I, 43.6, "guardia"), ...linea(A, 30.8, "guardia")],
    "arqueros + caballeria": [...linea(A, 43.6), [A, 30.8, 56], [C, 44.4, 7.6], [C, 44.4, 104.4]],
  };
  const solo = MAPAS[process.argv[4]] ? undefined : process.argv[4]; // si se indica, solo los cruces de los ejercitos cuyo nombre lo contenga
  const f = Object.keys(E);
  for (const k of f) if (E[k].reduce((s, b) => s + COSTOS[b[0]], 0) !== 6 * COSTOS[I]) throw new Error(`${k} no cuesta lo mismo`);
  const m = f.map(() => f.map(() => 0.5));
  let tiempo = 0, cruces = 0;
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) {
    if (solo && !f[i].includes(solo) && !f[j].includes(solo)) continue;
    const r = cruce(E[f[i]], E[f[j]]);
    m[i][j] = r.p;
    m[j][i] = 1 - r.p;
    tiempo += r.tiempo;
    cruces++;
  }
  f.forEach((k, i) => {
    const otros = m[i].filter((_, j) => j !== i);
    console.log(`${k.padEnd(24)}${m[i].map((p) => String(Math.round(p * 100)).padStart(4)).join("")}   promedio ${Math.round((otros.reduce((a, b) => a + b) / otros.length) * 100)}`);
  });
  console.log(`duracion media ${(tiempo / cruces).toFixed(0)} s`);
}
console.log(`trabadas ${trabadas}, con guardias relevadas ${relevos}, de ${total}`);
