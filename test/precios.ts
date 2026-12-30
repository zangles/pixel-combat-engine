/** Torneo de referencia. I = infanteria, A = arqueros, C = caballeria, M = magos.
 * node test/precios.ts [ejercito] [semillas por mapa] [mapa o todos] [rivales separados por coma]
 * El precio solo determina que composiciones entran en el presupuesto.
 */
import assert from "node:assert/strict";
import { crearAzar } from "../src/azar.ts";
import { COSTOS, formar, lugar, PRESUPUESTO } from "../src/despliegue.ts";
import { ARQUERO, AZUL, Batalla, CABALLERIA, CONFIG, INFANTERIA, MAGO, ROJO, type Bando, type Tipo } from "../src/motor.ts";
import { MAPAS } from "../src/terreno.ts";

const finalistas = ["IIAAA", "IIIM", "IIAM", "IMM", "IAACC", "IICM", "CCCCCC", "IMCC"];
const final = process.argv[2] === "final";
const referencias = final ? finalistas : process.argv[5]?.split(",") ?? ["IIIAA", "IIAAC", "IIACC", "IIICC", "IIAAA", "CCCC"];
const pruebas = ["IIMM", "IMM", "MM", "IIAM", "IICM", "IIIAM", "IIIM", "IAMC", "IAAM", "IMCC", "AAAAA", "IIMAC"];
const n = Number(process.argv[3] ?? 1);
const inicio = Number(process.argv[6] ?? 1);
const mapas = process.argv[4] && process.argv[4] !== "todos" ? [process.argv[4]] : Object.keys(MAPAS);
assert.ok(Number.isSafeInteger(n) && n > 0);
const tiposPorLetra: Record<string, Tipo> = { I: INFANTERIA, A: ARQUERO, C: CABALLERIA, M: MAGO };
const costo = (nombre: string) => [...nombre].reduce((s, letra) => s + COSTOS[tiposPorLetra[letra]], 0);
const tabla = Object.fromEntries(finalistas.map(e => [e, { PR: costo(e), victorias: 0, derrotas: 0, empates: 0 }]));
if (final) for (const e of finalistas) assert.ok(costo(e) <= PRESUPUESTO, e);

function formarEjercito(lado: Bando, nombre: string) {
  assert.match(nombre, /^[IACM]+$/);
  const filas: [Tipo, number, number][] = [];
  const linea = (letras: string[], x: number, separacion: number) => letras.forEach((letra, i) => {
    const tipo = tiposPorLetra[letra];
    filas.push([tipo, x, 56 + (i - (letras.length - 1) / 2) * separacion]);
  });
  const tipos = [...nombre];
  const inf = tipos.filter(t => t === "I");
  const cab = tipos.filter(t => t === "C");
  const apoyo = tipos.filter(t => t === "A" || t === "M");
  linea(inf.slice(0, 3), 43.6, 27.2);
  linea(inf.slice(3), 26.8, 27.2);
  linea(apoyo.slice(0, 3), inf.length ? 26.8 : 43.6, 27.2);
  linea(apoyo.slice(3), inf.length ? 14 : 26.8, 27.2);
  if (!inf.length) linea(cab, 44, Math.min(22, 108 / cab.length));
  else cab.forEach((_, i) => filas.push([CABALLERIA, 44, [7.6, 104.4][i]]));
  const bloques = formar(lado, filas, CONFIG);
  for (const b of bloques) {
    const p = lugar(bloques.filter(o => o !== b), lado, b, b.x, b.y, CONFIG);
    assert.ok(p && Math.hypot(b.x - p[0], b.y - p[1]) < 1e-6, nombre);
  }
  return bloques;
}

const equipos = final ? finalistas : process.argv[2] ? [process.argv[2]] : [...pruebas, ...referencias];
for (const nombre of equipos) {
  const rivales = referencias.includes(nombre) ? referencias.slice(referencias.indexOf(nombre) + 1) : referencias;
  for (const mapa of mapas) {
    const terreno = MAPAS[mapa](CONFIG.ancho, CONFIG.alto);
    const resultados = [];
    for (const rival of rivales) {
      let gana = 0, empata = 0;
      for (let k = inicio; k < inicio + n; k++) for (const lado of [AZUL, ROJO] as const) {
        const azul = formarEjercito(AZUL, lado === AZUL ? nombre : rival);
        const rojo = formarEjercito(ROJO, lado === ROJO ? nombre : rival);
        const b = new Batalla([azul, rojo], CONFIG, crearAzar(String(k), "combate"), terreno);
        while (b.resultado === null) b.avanzar();
        if (b.resultado === lado) gana++;
        if (b.resultado === "empate") empata++;
      }
      resultados.push([rival, gana, empata]);
      if (final) {
        const pierde = 2 * n - gana - empata;
        tabla[nombre].victorias += gana;
        tabla[nombre].derrotas += pierde;
        tabla[rival].victorias += pierde;
        tabla[rival].derrotas += gana;
        tabla[nombre].empates += empata;
        tabla[rival].empates += empata;
      }
    }
    if (!final) console.log(JSON.stringify({ nombre, mapa, porCruce: 2 * n, resultados }));
  }
}
if (final) console.table(tabla);
