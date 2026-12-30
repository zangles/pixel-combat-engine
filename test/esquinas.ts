/** Dos barrancos que se tocan por un vertice no dejan un paso. */
import assert from "node:assert/strict";
import { Batalla, CABALLERIA, CONFIG, INFANTERIA, type Bloque, type Config } from "../src/motor.ts";
import { calcularFlujo } from "../src/rutas.ts";
import { Terreno } from "../src/terreno.ts";

const cfg: Config = { ...CONFIG, ancho: 8, alto: 8, filasPorBloque: [1, 1, 1, 1] };
const uno = (x: number, y: number): Bloque => ({ tipo: INFANTERIA, soldados: 1, comportamiento: "asalto", x, y });
const mapa = (alturas: number[]) => new Terreno(8, 8, undefined, Uint8Array.from(alturas));
const cerrado = mapa([0, 5, 5, 0]);
const flujo = calcularFlujo(cerrado, INFANTERIA, new Map([[3, 0]]));
assert.equal(flujo.costo[0], Infinity);
assert.ok(!cerrado.pasable(3.95, 3.95, 4.05, 4.05, INFANTERIA));
assert.ok(!cerrado.caminoLibre(7, 7, 1, 1, INFANTERIA));
assert.ok(!cerrado.pasable(3, 5, 5, 3, INFANTERIA));

// Un empujon hacia la esquina tampoco permite atravesarla.
const empuje = new Batalla([[uno(3.95, 3.95), uno(3.85, 3.85)], [uno(7, 7)]], cfg, () => 0.5, cerrado);
empuje.avanzar();
assert.equal(cerrado.indice(empuje.x[0], empuje.y[0]), 0);

// Aunque esten a distancia de golpe, la esquina los separa.
const duelo = new Batalla([[uno(3.5, 3.5)], [uno(4.5, 4.5)]], cfg, () => 0.5, cerrado);
while (duelo.resultado === null) duelo.avanzar();
assert.equal(duelo.resultado, "empate");
assert.deepEqual([...duelo.golpes], [0, 0]);

// Con un solo lado bloqueado hay que rodear por la otra casilla.
const rodeo = mapa([0, 5, 0, 0]);
assert.ok(!rodeo.pasable(2, 2, 6, 6, INFANTERIA));
assert.equal(calcularFlujo(rodeo, INFANTERIA, new Map([[3, 0]])).siguiente[0], 2);
const vuelta = new Batalla([[uno(2, 2)], [uno(6, 6)]], cfg, () => 0.5, rodeo);
while (vuelta.paso < 120 && !vuelta.golpes.some(Boolean)) vuelta.avanzar();
assert.ok(vuelta.golpes.some(Boolean), "Los soldados deben encontrarse por el paso abierto");
assert.ok(vuelta.x.some((x, i) => rodeo.indice(x, vuelta.y[i]) === 2));
const pendiente = mapa([0, 2, 0, 0]);
assert.ok(pendiente.pasable(2, 2, 6, 6, INFANTERIA));
assert.ok(!pendiente.pasable(2, 2, 6, 6, CABALLERIA));
assert.ok(mapa([0, 0, 0, 0]).caminoLibre(2, 2, 6, 6, CABALLERIA));
console.log("Esquinas, empujones y pasos diagonales: bien");
