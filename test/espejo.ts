/** Batallas espejo sin dibujar: con ejercitos identicos, ningun bando deberia tener ventaja. */
import { despliegueInicial } from "../src/despliegue.ts";
import { AZUL, Batalla, CONFIG, DT, ROJO } from "../src/motor.ts";

import { MAPAS } from "../src/terreno.ts";

const terreno = MAPAS[process.argv[3] ?? "Albor"](CONFIG.ancho, CONFIG.alto);
const N = Number(process.argv[2] ?? 200);
const LIMITE = 600 / DT; // 10 minutos simulados: si llega hasta aca, se trabo
let azul = 0, rojo = 0, empate = 0, trabadas = 0, pasos = 0, sobreviven = 0, sinPelear = 0;
const inicio = performance.now();
for (let k = 0; k < N; k++) {
  const b = new Batalla(despliegueInicial(CONFIG), CONFIG, Math.random, terreno);
  while (b.resultado === null && b.paso < LIMITE) b.avanzar();
  if (b.resultado === null) trabadas++;
  else if (b.resultado === AZUL) azul++;
  else if (b.resultado === ROJO) rojo++;
  else empate++;
  pasos += b.paso;
  sobreviven += Math.max(...b.vivos);
  sinPelear += b.golpes.filter((g) => g === 0).length;
}
const ms = performance.now() - inicio;
const margen = 1.96 * Math.sqrt(0.25 / N) * 100;
const pct = (azul / N) * 100;
console.log({ N, azul, rojo, empate, trabadas,
  duracionMedia: `${((pasos / N) * DT).toFixed(1)} s`,
  sobrevivientesMedia: +(sobreviven / N).toFixed(1),
  sinPelearMedia: +(sinPelear / N).toFixed(1),
  msPorPaso: +(ms / pasos).toFixed(3), msPorBatalla: +(ms / N).toFixed(0) });
console.log(`Azul gana ${pct.toFixed(1)} % (esperable: 50 ± ${margen.toFixed(1)})`);
if (trabadas || Math.abs(pct - 50) > margen * 1.5) process.exit(1);
