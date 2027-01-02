import { crearAzar } from "../src/azar.ts";
import { execFileSync } from "node:child_process";
import { generar } from "../src/generador.ts";
import { Batalla, CONFIG, type Bloque } from "../src/motor.ts";
import { Reproductor } from "../src/reproductor.ts";

function ejercito(filas: number, lado: 1 | -1): Bloque[] {
  const tropas: Bloque[] = [];
  for (let i = 0; i < filas; i++) {
    const y = 56 + 27.2 * (i - (filas - 1) / 2);
    for (const tipo of [0, 1, 2] as const) {
      tropas.push({ tipo, soldados: CONFIG.soldadosPorBloque[tipo], comportamiento: "asalto", x: 100 - lado * [73, 85, 60][tipo], y });
    }
  }
  return tropas;
}

function memoria(): number {
  if (!global.gc) throw new Error("Ejecutar con node --expose-gc");
  global.gc();
  global.gc();
  const { heapUsed, arrayBuffers } = process.memoryUsage();
  return heapUsed + arrayBuffers;
}
const mib = (bytes: number) => (bytes / 2 ** 20).toFixed(2);
function medir(filas: number) {
  const mapa = generar(CONFIG.ancho, CONFIG.alto, { zona: "Valdepuente", semilla: "418404" });
  const batalla = new Batalla([ejercito(filas, 1), ejercito(filas, -1)], CONFIG, crearAzar("42", "combate"), mapa);
  const base = memoria();
  const r = new Reproductor(batalla);
  r.resolver();
  const retenido = memoria() - base;
  const bytes = r.instantaneas.reduce((s, foto) => s + foto.activos.byteLength
    + Object.values(foto.datos).reduce((n, a) => n + a.byteLength, 0)
    + foto.flujos.reduce((n, f) => n + f.casillas.byteLength + f.costos.byteLength, 0), 0);
  return { soldados: batalla.total, segundos: batalla.tiempo.toFixed(2), capturas: r.instantaneas.length,
    "KiB/captura": (bytes / 1024 / r.instantaneas.length).toFixed(1), "buffers MiB": mib(bytes), "delta proceso MiB": mib(retenido) };
}
// Un proceso por tamaño impide que la liberación del registro anterior falsee el siguiente delta.
if (process.argv[2]) console.log(JSON.stringify(medir(Number(process.argv[2]))));
else console.table([1, 2, 4].map(filas => JSON.parse(execFileSync(process.execPath,
  ["--expose-gc", process.argv[1], String(filas)], { encoding: "utf8", windowsHide: true }))));
