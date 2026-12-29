/**
 * Enfrenta todas las formaciones entre si con los valores de CONFIG o con una variante.
 * node test/laboratorio.ts [batallas por cruce] [variante en JSON]
 * Ejemplo de variante: {"estorbo":0.4,"inf":{"danio":15},"arq":{"alcance":22}}
 */
import { formar } from "../src/despliegue.ts";
import { ARQUERO, AZUL, Batalla, CONFIG, DT, INFANTERIA, ROJO, type Atributos, type Bando, type Config, type Tipo } from "../src/motor.ts";

type Centros = [number, number][];
const LINEA: Centros = [[43.6, 28.8], [43.6, 56], [43.6, 83.2]];
/** Tres batallones de infanteria y, en el cuarto centro, uno de arqueros. */
export const FORMACIONES: Record<string, Centros> = {
  "arq. detras": [...LINEA, [26.8, 56]],
  "arq. al frente": [[30.8, 28.8], [30.8, 56], [30.8, 83.2], [43.6, 56]],
  "arq. solos adelante": [[8, 28.8], [8, 56], [8, 83.2], [43.6, 56]],
  "arq. en flanco": [[43.6, 41], [43.6, 68.2], [43.6, 95.4], [43.6, 13.8]],
  "arq. al fondo": [...LINEA, [6.4, 56]],
  "columna en flanco": [[43.6, 14], [30.8, 14], [18, 14], [6.4, 41.2]],
  "centro adelantado": [[22, 28.8], [43.6, 56], [22, 83.2], [22, 56]],
  "linea doble": [[43.6, 42.4], [43.6, 69.6], [30.8, 42.4], [30.8, 69.6]],
};
const N = Number(process.argv[2] ?? 12);
const nombre = process.argv[3] ?? "actual";
const v: { estorbo?: number; inf?: Partial<Atributos>; arq?: Partial<Atributos> } = nombre === "actual" ? {} : JSON.parse(nombre);
const cfg: Config = { ...CONFIG, estorbo: v.estorbo ?? CONFIG.estorbo, atributos: [{ ...CONFIG.atributos[INFANTERIA], ...v.inf }, { ...CONFIG.atributos[ARQUERO], ...v.arq }, CONFIG.atributos[2], CONFIG.atributos[3]] };
const ejercito = (c: Centros, cuarto: Tipo = ARQUERO) => c.map(([x, y], k): [Tipo, number, number] => [k < 3 ? INFANTERIA : cuarto, x, y]);
let trabadas = 0, tiempo = 0, quedan = 0, total = 0;

/** Fraccion de victorias de A sobre B, alternando lados. */
function cruce(a: Centros, b: Centros, cuartoB: Tipo = ARQUERO): number {
  let puntos = 0;
  for (let k = 0; k < N; k++) {
    const lado: Bando = k % 2 === 0 ? AZUL : ROJO;
    const A = formar(lado, ejercito(a), cfg);
    const B = formar(lado === AZUL ? ROJO : AZUL, ejercito(b, cuartoB), cfg);
    const x = new Batalla(lado === AZUL ? [A, B] : [B, A], cfg);
    while (x.resultado === null && x.paso < 600 / DT) x.avanzar();
    if (x.resultado === null) trabadas++;
    puntos += x.resultado === lado ? 1 : x.resultado === null || x.resultado === "empate" ? 0.5 : 0;
    tiempo += x.tiempo; quedan += Math.max(...x.vivos); total++;
  }
  return puntos / N;
}

const f = Object.keys(FORMACIONES);
const m = f.map(() => f.map(() => 0.5));
for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) {
  m[i][j] = cruce(FORMACIONES[f[i]], FORMACIONES[f[j]]);
  m[j][i] = 1 - m[i][j];
}
// Con que frecuencia usaria cada formacion un jugador que no puede ser explotado (juego ficticio).
const usos = f.map(() => 0);
const acum = f.map(() => 0);
let juega = 0;
for (let t = 0; t < 200000; t++) {
  usos[juega]++;
  for (let i = 0; i < f.length; i++) acum[i] += m[i][juega];
  juega = acum.indexOf(Math.max(...acum));
}
const mezcla = usos.map((u) => u / 200000);
const efectivas = 1 / mezcla.reduce((s, p) => s + p * p, 0);
const vsInf = f.slice(0, 2).map((k) => cruce(FORMACIONES[k], FORMACIONES["arq. detras"], INFANTERIA));

console.log(`\n## ${nombre} | formaciones viables: ${efectivas.toFixed(1)} | vs pura infanteria: detras ${(vsInf[0] * 100).toFixed(0)} %, al frente ${(vsInf[1] * 100).toFixed(0)} % | ${(tiempo / total).toFixed(0)} s, quedan ${(quedan / total).toFixed(0)}, trabadas ${trabadas}`);
f.forEach((k, i) => console.log(`${k.padEnd(20)} ${m[i].map((p) => String(Math.round(p * 100)).padStart(4)).join("")}   uso ${(mezcla[i] * 100).toFixed(0)} %`));
