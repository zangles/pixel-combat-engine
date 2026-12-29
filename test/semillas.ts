/** Misma semilla, mismo resultado; y cada zona cumple lo que promete. node test/semillas.ts [mapas por zona] */
import assert from "node:assert/strict";
import { crearAzar } from "../src/azar.ts";
import { despliegueInicial } from "../src/despliegue.ts";
import { esJugable, generar, ZONAS } from "../src/generador.ts";
import { Batalla, CONFIG } from "../src/motor.ts";
import { BOSQUE, RIO, SUELO, type Terreno } from "../src/terreno.ts";

const N = Number(process.argv[2] ?? 200);
const hacer = (zona: string, semilla: string, mas = {}) => generar(CONFIG.ancho, CONFIG.alto, { zona, semilla, ...mas });
const huella = (t: Terreno) => t.casillas.join("") + t.alturas.join("");
const cuenta = (t: Terreno, tipo: number) => t.casillas.filter((c) => c === tipo).length;

for (const zona of Object.keys(ZONAS)) {
  const vistos = new Set<string>();
  let rio = 0, bosque = 0, desnivel = 0, injugables = 0;
  const inicio = performance.now();
  for (let k = 0; k < N; k++) {
    const t = hacer(zona, String(k));
    vistos.add(huella(t));
    if (cuenta(t, RIO)) rio++;
    bosque += cuenta(t, BOSQUE) / t.casillas.length / N;
    desnivel += (Math.max(...t.alturas) - Math.min(...t.alturas)) / N;
    if (!esJugable(t)) injugables++;
  }
  console.log(`${zona.padEnd(12)} con rio ${Math.round((rio / N) * 100)} %, bosque ${Math.round(bosque * 100)} %, desnivel ${desnivel.toFixed(1)}, distintos ${vistos.size}/${N}, injugables ${injugables}, ${((performance.now() - inicio) / N).toFixed(0)} ms por mapa`);
  assert.equal(injugables, 0);
  assert.equal(huella(hacer(zona, "7")), huella(hacer(zona, "7")));
}
for (let k = 0; k < N; k++) {
  assert.ok(cuenta(hacer("Valdepuente", `r${k}`), RIO) > 0, "Valdepuente sin rio");
  assert.ok(cuenta(hacer("Albor", `r${k}`, { exigencias: { rio: true } }), RIO) > 0, "se exigio rio");
  assert.equal(cuenta(hacer("Fresneda", `r${k}`, { exigencias: { bosque: false } }), BOSQUE), 0);
}
assert.ok(cuenta(hacer("Valdepuente", "1"), SUELO) > 0);

const pelear = (semilla: string) => {
  const b = new Batalla(despliegueInicial(CONFIG), CONFIG, crearAzar(semilla, "combate"), hacer("Valdepuente", "3"));
  while (b.resultado === null) b.avanzar();
  return JSON.stringify([b.resultado, b.paso, [...b.x], [...b.vida]]);
};
assert.equal(pelear("42"), pelear("42"));
assert.notEqual(pelear("42"), pelear("43"));
console.log("repeticion exacta: bien");
