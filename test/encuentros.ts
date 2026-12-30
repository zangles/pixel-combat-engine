import assert from "node:assert/strict";
import { crearAzar } from "../src/azar.ts";
import { aislados, COSTOS, disponible, formar, lugar, lugarSugerido, ubicar } from "../src/despliegue.ts";
import { generarEncuentro } from "../src/encuentro.ts";
import { ZONAS } from "../src/generador.ts";
import { ARQUERO, AZUL, Batalla, CABALLERIA, CONFIG, INFANTERIA, MAGO, ROJO, type Bloque } from "../src/motor.ts";

const zonas = new Set<string>();
const planes = new Set<string>();
const probados = new Set<string>();
// Cada encuentro juega decenas de batallas en miniatura: alcanza con dar dos vueltas por las zonas.
for (let k = 0; probados.size < Object.keys(ZONAS).length || k < 8; k++) {
  const semilla = String(k);
  const { terreno, pedido, tropas: azules, plan } = generarEncuentro(semilla);
  zonas.add(pedido.zona);
  planes.add(plan);
  const saldo = disponible(azules, COSTOS);
  assert.ok(saldo >= 0 && saldo < Math.min(...COSTOS));
  for (const b of azules) {
    const pos = lugar(azules.filter(o => o !== b), AZUL, b, b.x, b.y, CONFIG);
    assert.ok(pos && Math.hypot(pos[0] - b.x, pos[1] - b.y) < 1e-6, semilla);
  }
  const rojos: Bloque[] = [];
  for (const tipo of [INFANTERIA, ARQUERO, CABALLERIA, MAGO, ARQUERO] as const) {
    const [b] = formar(ROJO, [[tipo, 0, 0]], CONFIG);
    const cabe = rojos.length < 4;
    assert.equal(ubicar(rojos, ROJO, b, ...lugarSugerido(ROJO, b, CONFIG), CONFIG, COSTOS), cabe);
  }
  assert.equal(disponible(rojos, COSTOS), 5);
  assert.equal(disponible(rojos), 96);
  if (probados.has(pedido.zona)) continue;
  probados.add(pedido.zona);
  const otro = generarEncuentro(semilla);
  assert.deepEqual(otro.tropas, azules);
  assert.equal(otro.plan, plan);
  assert.deepEqual(otro.terreno, terreno);
  assert.deepEqual(aislados([azules, rojos], terreno), []);
  const batalla = new Batalla([azules, rojos], CONFIG, crearAzar(semilla, "combate"), terreno);
  while (batalla.resultado === null) batalla.avanzar();
  assert.ok(batalla.golpes.some(g => g > 0));
  console.log(pedido.zona, plan, batalla.resultado, Math.round(batalla.tiempo), "s");
}
assert.equal(zonas.size, Object.keys(ZONAS).length);
assert.ok(planes.size >= 3);
const doble = formar(ROJO, [[MAGO, 30, 30], [MAGO, 30, 56]], CONFIG);
assert.equal(disponible(doble, COSTOS), 16);
const [inf, arq] = formar(ROJO, [[INFANTERIA, 43.6, 56], [ARQUERO, 30, 84]], CONFIG);
assert.ok(!ubicar(doble, ROJO, arq, arq.x, arq.y, CONFIG, COSTOS));
assert.ok(ubicar(doble, ROJO, inf, inf.x, inf.y, CONFIG, COSTOS));
assert.equal(disponible(doble, COSTOS), 0);
assert.ok(ubicar(doble, ROJO, inf, inf.x, 80, CONFIG, COSTOS));
doble.shift();
assert.equal(disponible(doble, COSTOS), COSTOS[MAGO]);
console.log("Encuentros, planes y los dos modos verificados:", [...planes].join(", "));
