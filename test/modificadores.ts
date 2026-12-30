/** Ejercitos iguales en un mapa simetrico; solo uno lleva el modificador. node test/modificadores.ts [batallas] [atributo] */
import assert from "node:assert/strict";
import { crearAzar } from "../src/azar.ts";
import { despliegueInicial } from "../src/despliegue.ts";
import { generar } from "../src/generador.ts";
import { ATRIBUTOS, IDS_ATRIBUTOS, TODO_DESBLOQUEADO, agrupar, aplicarModificadores, suma, type FichaAtributo, type Modificador } from "../src/modificadores.ts";
import { AZUL, Batalla, CONFIG, ROJO, type Bando } from "../src/motor.ts";

// Se suman, se limitan y no importa el orden.
const mezcla: Modificador[] = [{ atributo: "ataque", valor: 30 }, { atributo: "ataque", valor: -10 }, { atributo: "ataque", valor: 50, tipo: 1 }];
assert.equal(suma(mezcla, "ataque", 0), 20);
assert.equal(suma([...mezcla].reverse(), "ataque", 1), 70);
assert.equal(suma([{ atributo: "velocidad", valor: -500 }], "velocidad", 0), ATRIBUTOS.velocidad.min);
const [inf, arq] = aplicarModificadores(CONFIG.atributos, [{ atributo: "defensa", valor: 100 }, { atributo: "alcance", valor: 50 }], (a) => a.alcance > 5);
assert.equal(inf.defensa, 2);
assert.equal(inf.alcance, CONFIG.atributos[0].alcance);
assert.equal(arq.alcance, 45);

// Agrupar no cambia lo que aplica el motor.
const repetidos: Modificador[] = [{ atributo: "ataque", valor: 10 }, { atributo: "ataque", valor: 20 }, { atributo: "ataque", valor: 5, tipo: 1 }, { atributo: "vida", valor: 10 }, { atributo: "vida", valor: -10 }];
assert.deepEqual(agrupar(repetidos), [{ atributo: "ataque", valor: 30 }, { atributo: "ataque", valor: 5, tipo: 1 }]);
for (const t of [0, 1] as const) assert.equal(suma(agrupar(repetidos), "ataque", t), suma(repetidos, "ataque", t));

const N = Number(process.argv[2] ?? 6);
const terreno = generar(CONFIG.ancho, CONFIG.alto, { zona: "Valdepuente", semilla: "2", simetrico: true });
for (const id of IDS_ATRIBUTOS) {
  if (process.argv[3] && !process.argv[3].split(",").includes(id)) continue;
  if (["ruta", "marcha", "caceria", "guardia"].includes(id)) continue; // no cambian la fuerza; se prueban en rutas.ts
  const { min, paso, nombre }: FichaAtributo = ATRIBUTOS[id];
  const prueba = (valor: number) => {
    let gana = 0, empates = 0;
    for (let k = 0; k < N; k++) {
      const lado: Bando = k % 2 ? ROJO : AZUL;
      const mods: [Modificador[], Modificador[]] = [[...TODO_DESBLOQUEADO], [...TODO_DESBLOQUEADO]];
      mods[lado].push({ atributo: id, valor });
      const b = new Batalla(despliegueInicial(CONFIG), CONFIG, crearAzar(String(k), "combate"), terreno, mods);
      while (b.resultado === null) b.avanzar();
      if (b.resultado === lado) gana++;
      if (b.resultado === "empate") empates++;
    }
    return `${gana}/${N}${empates ? ` (${empates} empates)` : ""}`;
  };
  const v = paso >= 10 ? 40 : 2;
  console.log(`${nombre.padEnd(20)} +${v}: gana ${prueba(v)}${min < 0 ? `   −${v}: gana ${prueba(-v)}` : ""}`);
}
