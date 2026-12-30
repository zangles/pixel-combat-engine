/** Que lee la IA en un mapa y que sus planes solo usen lo que tiene desbloqueado. node test/ia.ts */
import assert from "node:assert/strict";
import { COSTOS, disponible, lugar, sinLlegada } from "../src/despliegue.ts";
import { planear, resolver } from "../src/encuentro.ts";
import { generar, ZONAS } from "../src/generador.ts";
import { proponerJugadas } from "../src/jugadas.ts";
import { leerMapa } from "../src/lectura.ts";
import type { IdAtributo, Modificador } from "../src/modificadores.ts";
import { AZUL, CONFIG, type Bloque } from "../src/motor.ts";
import { MAPAS, Terreno } from "../src/terreno.ts";

const { ancho, alto } = CONFIG;

// En un llano no hay pasos ni alturas y los dos flancos estan libres.
const llano = leerMapa(new Terreno(ancho, alto));
assert.deepEqual([llano.pasos, llano.alturas], [[], []]);
assert.deepEqual(llano.flancos.map((f) => f.lado).sort(), ["norte", "sur"]);
assert.ok(llano.flancos.every((f) => f.demora < 1.1));
// Un rio con un solo puente en el centro es un paso obligado.
const [puente, ...otros] = leerMapa(MAPAS.Valdepuente(ancho, alto)).pasos;
assert.equal(otros.length, 0);
assert.ok(Math.abs(puente.x - 100) <= 12 && Math.abs(puente.y - 56) <= 4 && puente.transito > 0.5);
// Una cresta con dos huecos deja dos pasos.
assert.equal(leerMapa(MAPAS["Risco Alto"](ancho, alto)).pasos.length, 2);
// Una loma propia es una altura util; la misma loma del lado rojo, no.
const loma = (x: number) => {
  const t = new Terreno(ancho, alto);
  t.pintarAltura(x, 56, 16, 3, true);
  return leerMapa(t).alturas;
};
assert.ok(Math.abs(loma(40)[0].y - 56) < 10);
assert.equal(loma(160).length, 0);
// Un barranco de borde a borde deja sin flancos.
const cortado = new Terreno(ancho, alto);
for (let f = 0; f < cortado.filas; f++) cortado.alturas[f * cortado.columnas + 25] = 5;
assert.equal(leerMapa(cortado).flancos.length, 0);

const con = (o: Partial<Record<IdAtributo, number>>): Modificador[] => (Object.entries(o) as [IdAtributo, number][]).map(([atributo, valor]) => ({ atributo, valor }));
function permitido(azules: Bloque[], o: Partial<Record<IdAtributo, number>>, t: Terreno, donde: string): void {
  const saldo = disponible(azules, COSTOS);
  assert.ok(saldo >= 0 && saldo < Math.min(...COSTOS), donde);
  assert.deepEqual(sinLlegada([azules, []], t), [], donde);
  for (const b of azules) {
    const pos = lugar(azules.filter((x) => x !== b), AZUL, b, b.x, b.y, CONFIG);
    assert.ok(pos && Math.abs(pos[0] - b.x) + Math.abs(pos[1] - b.y) < 1e-6, donde);
    assert.ok((b.ruta?.length ?? 0) <= (o.ruta ?? 0), `${donde}: ruta de mas`);
    if (!o.marcha) assert.ok(!b.ruta?.some((p) => p.modo === "marchar"), `${donde}: marcha bloqueada`);
    if (b.comportamiento !== "asalto") assert.ok(o[b.comportamiento], `${donde}: ${b.comportamiento} bloqueado`);
  }
}
const niveles: Partial<Record<IdAtributo, number>>[] = [
  {}, { caceria: 1 }, { guardia: 1 }, { ruta: 1 }, { ruta: 1, guardia: 1 }, { ruta: 1, marcha: 1, caceria: 1, guardia: 1 }, { ruta: 2, caceria: 1 }, { ruta: 3, marcha: 1, caceria: 1, guardia: 1 },
];
const vistos = niveles.map(() => new Set<string>());
for (const zona of Object.keys(ZONAS)) for (let s = 0; s < 8; s++) {
  const t = generar(ancho, alto, { zona, semilla: String(s) });
  const lectura = leerMapa(t);
  niveles.forEach((o, k) => {
    for (const { nombre, azules } of proponerJugadas(t, lectura, con(o))) {
      vistos[k].add(nombre);
      permitido(azules, o, t, `${zona} ${s}, ${JSON.stringify(o)}, ${nombre}`);
    }
  });
}
// Sin nada desbloqueado no hay jugadas, solo formaciones; con mas ordenes aparecen mas ideas.
assert.equal(vistos[0].size, 0);
assert.ok(vistos[7].size === 6 && vistos[3].size < vistos[4].size, vistos.map((v) => v.size).join());

// La eleccion completa tambien respeta cada nivel.
for (const o of [{}, { ruta: 1, guardia: 1 }]) {
  const t = generar(ancho, alto, { zona: "Valdepuente", semilla: "2" });
  const plan = resolver(planear(t, "1", con(o)))!;
  permitido(plan.azules, o, t, plan.nombre);
  console.log(JSON.stringify(o), "elige", plan.nombre);
}
niveles.forEach((o, k) => console.log(JSON.stringify(o).padEnd(48), [...vistos[k]].join(", ") || "solo formaciones"));
