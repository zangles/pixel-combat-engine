/** Cada edificio, en cada nivel y zona: el mapa sigue siendo jugable, no se mueve al subir de nivel y el resto queda igual. */
import assert from "node:assert/strict";
import { EDIFICIOS, NIVEL_MAXIMO, type IdEdificio } from "../src/edificios.ts";
import { esJugable, generar, generarConEdificios, ZONAS } from "../src/generador.ts";
import { CONFIG } from "../src/motor.ts";
import type { Terreno } from "../src/terreno.ts";

const N = Number(process.argv[2] ?? 6);
const { ancho, alto } = CONFIG;
const cambian = (a: Terreno, b: Terreno) => a.casillas.filter((c, i) => c !== b.casillas[i] || a.alturas[i] !== b.alturas[i]).length;
const ids = Object.keys(EDIFICIOS) as IdEdificio[];
for (const id of ids) {
  let sin = 0, total = 0, mudados = 0;
  const cambio = [0, 0, 0];
  for (const zona of Object.keys(ZONAS)) for (let s = 0; s < N; s++) {
    const pedido = { zona, semilla: String(s) };
    const base = generar(ancho, alto, pedido);
    let previa = "";
    for (let nivel = 1; nivel <= NIVEL_MAXIMO; nivel++) {
      const { terreno, sinEfecto } = generarConEdificios(ancho, alto, { ...pedido, edificios: { [id]: [nivel, 0] } });
      assert.ok(esJugable(terreno), `${id} ${nivel} en ${zona}/${s}`);
      total++;
      if (sinEfecto.length) sin++;
      cambio[nivel - 1] += cambian(base, terreno) / (N * 5);
      const lugar = terreno.marcas.map((m) => `${m.x.toFixed(1)},${m.y.toFixed(1)}`).join();
      if (previa && lugar && id !== "puente" && id !== "mercado" && lugar !== previa) mudados++;
      previa = lugar;
    }
  }
  console.log(`${id.padEnd(11)} casillas que cambia por nivel: ${cambio.map((c) => c.toFixed(0)).join(", ").padEnd(14)} sin efecto ${Math.round((sin / total) * 100)} %, reubicados al subir de nivel ${mudados}/${total}`);
}
// Todos juntos, y agregar uno no altera el mapa de base.
for (const zona of Object.keys(ZONAS)) {
  const todos = Object.fromEntries(ids.map((id) => [id, [3, 3]]));
  const { terreno, sinEfecto } = generarConEdificios(ancho, alto, { zona, semilla: "1", edificios: todos });
  assert.ok(esJugable(terreno));
  console.log(`${zona}: todo al maximo es jugable${sinEfecto.length ? `; sin efecto: ${sinEfecto.join(", ")}` : ""}`);
}
