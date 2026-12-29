/** Golpes para matar y ritmo de ataque contra la cuenta exacta, hecha con enteros. Duelos de uno contra uno. */
import { formar } from "../src/despliegue.ts";
import type { Modificador } from "../src/modificadores.ts";
import { AZUL, Batalla, CONFIG, DT, ROJO, type Config, type Tipo } from "../src/motor.ts";

const cfg: Config = { ...CONFIG, soldadosPorBloque: [1, 1, 1, 1], filasPorBloque: [1, 1, 1, 1] };
/** El azul ataca y casi no recibe danio; cuenta en que pasos golpea. */
function duelo(tipo: Tipo, azul: Modificador[], rojo: Modificador[]) {
  const quieto: Modificador[] = [{ atributo: "ataque", valor: -75 }, { atributo: "cadencia", valor: -75 }];
  const b = new Batalla([formar(AZUL, [[tipo, 45, 56]], cfg), formar(ROJO, [[0, 45, 56]], cfg)], cfg, () => 0.5, undefined, [
    [...azul, { atributo: "defensa", valor: 300 }, { atributo: "vida", valor: 300 }],
    [...rojo, ...quieto],
  ]);
  const pasos: number[] = [];
  let antes = 0;
  while (b.resultado === null) {
    b.avanzar();
    if (b.golpes[0] > antes) pasos.push(b.paso);
    antes = b.golpes[0];
  }
  return pasos;
}

let mal = 0, total = 0;
const ejemplos: string[] = [];
for (let v = -70; v <= 150; v += 5) for (let d = -50; d <= 100; d += 25) for (let a = -50; a <= 100; a += 25) {
  // vida / (danio / defensa) = 100(1+v)(1+d) / 10(1+a), redondeado para arriba
  const num = 100 * (100 + v) * (100 + d);
  const den = 10 * (100 + a) * 100;
  const exacto = Math.floor((num + den - 1) / den);
  const golpes = duelo(0, [{ atributo: "ataque", valor: a }], [{ atributo: "vida", valor: v }, { atributo: "defensa", valor: d }]).length;
  total++;
  if (golpes !== exacto) {
    mal++;
    if (ejemplos.length < 4) ejemplos.push(`vida ${v}, defensa ${d}, ataque ${a}: ${golpes} golpes en vez de ${exacto}`);
  }
}
console.log(`golpes para matar: ${mal} mal de ${total}. ${ejemplos.join("; ")}`);

let malCadencia = 0;
for (const tipo of [0, 1, 2, 3] as const) for (const c of [0, 10, 25, 30, 50, 100, -10, -25, -50]) {
  const pasos = duelo(tipo, [{ atributo: "cadencia", valor: c }, { atributo: "ataque", valor: -75 }], [{ atributo: "vida", valor: 300 }, { atributo: "defensa", valor: 300 }]);
  const ideal = CONFIG.atributos[tipo].cadencia / (1 + c / 100) / DT;
  // En n intervalos no puede desviarse ni un paso entero.
  const n = pasos.length - 1;
  const medido = (pasos[n] - pasos[0]) / n;
  const bien = Math.abs(pasos[n] - pasos[0] - ideal * n) < 1.001;
  if (!bien) malCadencia++;
  if (c === 0 || !bien) console.log(`tipo ${tipo}, cadencia ${c}: cada ${medido.toFixed(2)} pasos, ideal ${ideal.toFixed(2)} ${bien ? "" : "MAL"}`);
}
if (mal || malCadencia) process.exit(1);
console.log("precision: bien");
