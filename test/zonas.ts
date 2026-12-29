/** Batallas completas en mapas generados, con el despliegue inicial. node test/zonas.ts [mapas por zona] [zona] */
import { crearAzar } from "../src/azar.ts";
import { despliegueInicial } from "../src/despliegue.ts";
import { generar, ZONAS } from "../src/generador.ts";
import { AZUL, Batalla, CONFIG, DT } from "../src/motor.ts";

const N = Number(process.argv[2] ?? 10);
for (const zona of Object.keys(ZONAS)) {
  if (process.argv[3] && process.argv[3] !== zona) continue;
  let azul = 0, tiempo = 0;
  const raras: string[] = [];
  for (let k = 0; k < N; k++) {
    const b = new Batalla(despliegueInicial(CONFIG), CONFIG, crearAzar(String(k), "combate"), generar(CONFIG.ancho, CONFIG.alto, { zona, semilla: String(k) }));
    while (b.resultado === null && b.paso < 600 / DT) b.avanzar();
    if (b.resultado === AZUL) azul++;
    if (b.resultado === null || b.resultado === "empate" || b.tiempo > 240) raras.push(`${k} (${b.resultado ?? "trabada"}, ${b.tiempo.toFixed(0)} s, quedan ${b.vivos.join(" y ")})`);
    tiempo += b.tiempo / N;
  }
  console.log(`${zona.padEnd(12)} azul ${azul}/${N}, ${tiempo.toFixed(0)} s. ${raras.length ? "Semillas para mirar: " + raras.join(", ") : "Ninguna trabada ni empatada"}`);
}
