import assert from "node:assert/strict";
import { crearAzar } from "../src/azar.ts";
import { generar } from "../src/generador.ts";
import { Batalla, CONFIG, type Despliegue } from "../src/motor.ts";
import { TODO_DESBLOQUEADO } from "../src/modificadores.ts";
import { Reproductor, VELOCIDADES } from "../src/reproductor.ts";
import { armar, pelear, resultadoDeBatalla, type Encargo } from "../src/gestion/pelea.ts";

const azar = crearAzar("muestra");
azar();
const estado = azar.snapshot();
const serie = [azar(), azar(), azar()];
azar.restore(estado);
assert.deepEqual([azar(), azar(), azar()], serie);

const terreno = generar(CONFIG.ancho, CONFIG.alto, { zona: "Valdepuente", semilla: "418404" });
const tropas: Despliegue = [[
  { x: 38, y: 40, tipo: 0, soldados: 30, comportamiento: "asalto", ruta: [{ x: 63, y: 48, modo: "marchar" }, { x: 80, y: 50, modo: "pelear" }] },
  { x: 24, y: 60, tipo: 1, soldados: 12, comportamiento: "caceria" },
], [
  { x: 160, y: 48, tipo: 2, soldados: 14, comportamiento: "asalto" },
  { x: 170, y: 63, tipo: 3, soldados: 9, comportamiento: "guardia" },
]];
const crear = () => new Batalla(tropas, CONFIG, crearAzar("reproductor"), terreno, [
  [...TODO_DESBLOQUEADO, { atributo: "vampirismo", valor: 25 }],
  [...TODO_DESBLOQUEADO, { atributo: "regeneracion", valor: 1 }],
]);
const referencia = crear();
const puntos = new Map([[0, referencia.snapshot()]]);
while (referencia.resultado === null) {
  referencia.avanzar();
  if (referencia.paso % 37 === 0 || referencia.paso === 15) puntos.set(referencia.paso, referencia.snapshot());
}
const final = referencia.snapshot();
assert.ok([...puntos.values()].some(s => s.flujos.some(f => s.paso - f.paso < 15)));
const intermedia = [...puntos.values()].find(s => s.datos.golpes.some(n => n > 0) && s.resultado === null && s.paso % 30 !== 0)!;
assert.ok(intermedia);
for (const s of [puntos.get(15)!, intermedia]) {
  referencia.restore(structuredClone(s));
  assert.deepEqual(referencia.snapshot(), s);
  while (referencia.resultado === null) referencia.avanzar();
  assert.deepEqual(referencia.snapshot(), final);
}

const r = new Reproductor(crear());
assert.equal(r.resolver(0), false);
r.resolver();
assert.deepEqual(r.final, final);
assert.equal(r.instantaneas.length, Math.ceil(final.paso / 30) + 1);
r.instantaneas.forEach((s, i) => assert.equal(s.paso, Math.min(i * 30, final.paso)));
const originales = structuredClone(r.instantaneas);
// La primera vista construye el registro en tiempo real. Pausar y saltar conservan los pasos ya jugados.
for (const saltar of [false, true]) {
  const vivo = new Reproductor(crear());
  vivo.reproducir();
  vivo.actualizar(1.5);
  vivo.pausar();
  vivo.actualizar(1);
  assert.equal(vivo.batalla.paso, 45);
  assert.equal(vivo.resuelta, false);
  assert.equal(vivo.instantaneas.length, 2);
  const segundo = vivo.instantaneas[1];
  if (saltar) vivo.resolver();
  else {
    vivo.velocidad = 4;
    vivo.reproducir();
    while (vivo.reproduciendo) vivo.actualizar(1 / 60);
  }
  assert.equal(vivo.instantaneas[1], segundo);
  assert.deepEqual(vivo.instantaneas, originales);
  vivo.reproducir();
  vivo.actualizar(0.25);
  assert.deepEqual(vivo.final, final);
}
for (const [paso, esperado] of [...puntos].reverse()) {
  r.irAPaso(paso);
  assert.deepEqual(r.batalla.snapshot(), esperado, "Diferencia en paso " + paso);
}
r.irA(5.5);
assert.equal(r.batalla.paso, 165);
const anterior = r.batalla.snapshot();
r.saltar(5);
assert.equal(r.batalla.paso, 315);
r.paso(-1);
assert.equal(r.batalla.paso, 314);
r.saltar(-5);
r.paso(1);
assert.deepEqual(r.batalla.snapshot(), anterior);
r.irAPaso(-10);
assert.equal(r.batalla.paso, 0);
r.irAPaso(final.paso + 7);
assert.deepEqual(r.batalla.snapshot(), final);
for (const velocidad of VELOCIDADES) {
  r.velocidad = velocidad;
  r.reproducir();
  r.actualizar(2);
  assert.equal(r.batalla.paso, 60 * velocidad);
  r.pausar();
  r.actualizar(1);
  assert.equal(r.batalla.paso, 60 * velocidad);
  r.reproducir();
  while (r.reproduciendo) r.actualizar(1 / 60);
  assert.deepEqual(r.batalla.snapshot(), final, "Velocidad " + velocidad);
}
assert.deepEqual(r.instantaneas, originales);

const encargo: Encargo = {
  mapa: "43", semilla: "55", zona: "Albor",
  atacante: { bando: 1, nivelTropa: 1, mejoras: [], ejercito: [{ tipo: 0 }, { tipo: 1 }] },
  defensor: { pr: 8, nivelTropa: 1, mejoras: [] },
};
const directa = pelear(encargo);
const partida = new Reproductor(armar(encargo)!);
partida.resolver();
assert.deepEqual(resultadoDeBatalla(partida.batalla, 1), directa);
partida.reproducir();
partida.irA(3.2);
partida.saltar(-5);
partida.reproducir();
while (partida.reproduciendo) partida.actualizar(0.1);
assert.deepEqual(resultadoDeBatalla(partida.batalla, 1), directa);
assert.deepEqual(partida.batalla.snapshot(), partida.final);
console.log("OK · Azar, restauración, navegación, seis velocidades y resolución idéntica en campaña.");
