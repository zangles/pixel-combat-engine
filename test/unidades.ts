/** Tres batallones de cada tipo contra tres de cada otro, alternando lados. node test/unidades.ts [batallas por cruce] */
import { formar } from "../src/despliegue.ts";
import { AZUL, Batalla, CONFIG, DT, ROJO, TIPOS, type Tipo } from "../src/motor.ts";
import { NOMBRES } from "../src/unidades.ts";

const N = Number(process.argv[2] ?? 20);
let trabadas = 0;
const frente = (t: Tipo) => [28.8, 56, 83.2].map((y): [Tipo, number, number] => [t, 43.6, y]);
console.log("Fila gana a columna, en %".padEnd(28), TIPOS.map((t) => NOMBRES[t].padStart(11)).join(""));
for (const a of TIPOS) {
  const fila = TIPOS.map((b) => {
    let gana = 0, quedan = 0;
    for (let k = 0; k < N; k++) {
      const lado = k % 2 === 0 ? AZUL : ROJO;
      const A = formar(lado, frente(a), CONFIG);
      const B = formar(lado === AZUL ? ROJO : AZUL, frente(b), CONFIG);
      const x = new Batalla(lado === AZUL ? [A, B] : [B, A], CONFIG);
      while (x.resultado === null && x.paso < 600 / DT) x.avanzar();
      if (x.resultado === null) trabadas++;
      if (x.resultado === lado) gana++;
      quedan += Math.max(...x.vivos) / (CONFIG.soldadosPorBloque[x.resultado === lado ? a : b] * 3);
    }
    return `${Math.round((gana / N) * 100)} (${Math.round((quedan / N) * 100)})`.padStart(11);
  });
  console.log(NOMBRES[a].padEnd(28), fila.join(""));
}
console.log(`Entre parentesis, % del ejercito ganador que sobrevive. Trabadas: ${trabadas}`);
