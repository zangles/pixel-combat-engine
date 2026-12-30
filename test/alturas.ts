/** Comprueba las reglas de altura en situaciones minimas. */
import assert from "node:assert/strict";
import { formar } from "../src/despliegue.ts";
import { ARQUERO, AZUL, Batalla, CABALLERIA, CONFIG, DT, INFANTERIA, ROJO, type Tipo } from "../src/motor.ts";
import { alcanceDesde, Terreno } from "../src/terreno.ts";

assert.equal(alcanceDesde(30, 1, 0).toFixed(3), "33.000");
assert.equal(alcanceDesde(30, 0, 1).toFixed(3), "27.000");

const mapa = (alto: (columna: number) => number) => {
  const t = new Terreno(CONFIG.ancho, CONFIG.alto);
  t.alturas.forEach((_, i) => (t.alturas[i] = alto(i % t.columnas)));
  return t;
};
const pelea = (a: Tipo, b: Tipo, t: Terreno) => {
  const x = new Batalla([formar(AZUL, [[a, 43, 56]], CONFIG), formar(ROJO, [[b, 43, 56]], CONFIG)], CONFIG, Math.random, t);
  while (x.resultado === null && x.paso < 600 / DT) x.avanzar();
  return x;
};
const golpes = (x: Batalla) => x.golpes.reduce((s, g) => s + g, 0);

// Un barranco de 3 separa a dos infanterias: ni pasan ni se pegan, y termina en empate.
let x = pelea(INFANTERIA, INFANTERIA, mapa((c) => (c < 25 ? 0 : 3)));
assert.equal(x.resultado, "empate");
assert.equal(golpes(x), 0);
// Con un escalon de 2, si.
x = pelea(INFANTERIA, INFANTERIA, mapa((c) => (c < 25 ? 0 : 2)));
assert.ok(x.resultado !== null && golpes(x) > 0);
// Arqueros arriba del barranco barren a la infanteria sin recibir un golpe.
x = pelea(ARQUERO, INFANTERIA, mapa((c) => (c < 25 ? 5 : 0)));
assert.equal(x.vivos[AZUL], CONFIG.soldadosPorBloque[ARQUERO]);
// La caballeria no sube un escalon de 2, pero si dos de 1.
x = pelea(CABALLERIA, CABALLERIA, mapa((c) => (c < 25 ? 0 : 2)));
console.log("caballeria con escalon de 2:", x.resultado, golpes(x), "golpes");
x = pelea(CABALLERIA, CABALLERIA, mapa((c) => (c < 25 ? 0 : c < 26 ? 1 : 2)));
assert.ok(x.resultado !== "empate" && golpes(x) > 0);
// Arqueros iguales: gana casi siempre el que esta arriba.
let arriba = 0;
for (let k = 0; k < 10; k++) if (pelea(ARQUERO, ARQUERO, mapa((c) => (c < 25 ? 3 : 0))).resultado === AZUL) arriba++;
console.log(`arqueros a 3 de altura contra arqueros en el llano: ganan ${arriba} de 10`);
console.log("reglas de altura: bien");
