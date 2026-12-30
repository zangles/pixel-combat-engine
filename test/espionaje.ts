/** Que se conoce del rival segun el espionaje de cada bando. node test/espionaje.ts */
import assert from "node:assert/strict";
import { crearAzar } from "../src/azar.ts";
import { espiar, espiarEfectos, espionajeEfectivo, mirar, type Nivel } from "../src/espionaje.ts";
import { leerModificadores, TODO_DESBLOQUEADO, type Modificador } from "../src/modificadores.ts";
import { Batalla, CONFIG, type Bloque, type Tramo } from "../src/motor.ts";
import { despliegueInicial } from "../src/despliegue.ts";
import { Terreno } from "../src/terreno.ts";

const con = (valor: number): Modificador[] => [{ atributo: "espionaje", valor }];
const tramo = (x: number): Tramo => ({ x, y: 50, modo: "marchar" });
const bloque = (n: number): Bloque => ({ tipo: 2, soldados: 60, x: 40, y: 50, comportamiento: "caceria", ...(n ? { ruta: [80, 120, 160].slice(0, n).map(tramo) } : {}) });

// Niveles: el propio suma uno y el rival resta medio. Se limitan a 0-4.
for (const [yo, rival, esperado] of [[4, 0, 4], [4, 1, 3.5], [4, 2, 3], [4, 4, 2], [2, 4, 0], [0, 4, -2], [0, 0, 0], [9, 9, 2]]) {
  assert.equal(espionajeEfectivo(con(yo), con(rival)), esperado);
}
// Cada nivel propio revela mas y cada nivel del rival oculta mas: ninguno queda sin efecto.
for (let a = 0; a <= 4; a++) for (let b = 0; b < 4; b++) {
  assert.ok(espionajeEfectivo(con(a), con(b)) > espionajeEfectivo(con(a), con(b + 1)));
  assert.ok(espionajeEfectivo(con(b + 1), con(a)) > espionajeEfectivo(con(b), con(a)));
}

const resumen = (ruta: number, nivel: Nivel) => {
  const v = mirar(bloque(ruta), nivel, TODO_DESBLOQUEADO);
  return `${v.tipo ? "T" : "-"}${v.comportamiento ? "C" : "-"}${v.ruta.length}${v.rutaCompleta ? "." : "?"}`;
};
assert.deepEqual(([-2, -1, 0, 1, 2, 3, 4] as const).map((n) => resumen(3, n)), ["--0?", "T-0?", "T-0?", "TC0?", "TC1?", "TC2?", "TC3."]);
// Mientras falte conocer algo, tener o no tener mas movimientos se ve igual.
assert.equal(resumen(0, 1), resumen(3, 1));
assert.equal(resumen(1, 2), resumen(3, 2));
assert.equal(resumen(2, 3), resumen(3, 3));
// Y saber que no hay mas tambien es informacion.
assert.deepEqual([resumen(0, 2), resumen(1, 3), resumen(2, 4)], ["TC0.", "TC1.", "TC2."]);

// Conocer los efectos descarta lo que el rival no tiene desbloqueado; sin conocerlos, no.
const puntos = (valor: number): Modificador[] => [{ atributo: "ruta", valor }, { atributo: "guardia", valor: 1 }];
assert.deepEqual([mirar(bloque(0), 0, puntos(0)).rutaCompleta, mirar(bloque(0), -1, puntos(0)).rutaCompleta, mirar(bloque(1), 2, puntos(1)).rutaCompleta], [true, false, true]);
assert.deepEqual([mirar(bloque(0), 0, []).comportamiento, mirar(bloque(0), -1, []).comportamiento, mirar(bloque(0), 0, puntos(0)).comportamiento], [true, false, false]);

// Con medio nivel, la mitad de los batallones se ve mejor, y siempre es la misma.
for (const n of [1, 4, 5]) for (const semilla of ["1", "2", "3"]) {
  const vistos = espiar(Array.from({ length: n }, () => bloque(3)), TODO_DESBLOQUEADO, 2.5, semilla);
  assert.equal(vistos.filter((v) => v.ruta.length === 2).length, Math.ceil(n / 2));
  assert.deepEqual(vistos, espiar(Array.from({ length: n }, () => bloque(3)), TODO_DESBLOQUEADO, 2.5, semilla));
}
const elegidas = new Set(Array.from({ length: 30 }, (_, s) => espiar(Array.from({ length: 5 }, () => bloque(3)), TODO_DESBLOQUEADO, 2.5, String(s)).map((v) => v.ruta.length).join("")));
assert.ok(elegidas.size > 5, "la mitad revelada tiene que variar con la semilla");

const ventajas: Modificador[] = [{ atributo: "vida", valor: 10 }, { atributo: "ataque", valor: 10 }, { atributo: "defensa", valor: 10 }];
assert.deepEqual([-2, -1, -0.5, 0, 4].map((n) => espiarEfectos(ventajas, n, "1").length), [0, 0, 2, 3, 3]);

// Al leerlo de un codigo vale para todo el bando, y la batalla no cambia.
assert.deepEqual(leerModificadores([{ atributo: "espionaje", valor: 3, tipo: 1 }]), con(3));
const pelear = (extra: Modificador[]) => {
  const b = new Batalla(despliegueInicial(CONFIG), CONFIG, crearAzar("1", "combate"), new Terreno(CONFIG.ancho, CONFIG.alto), [[...TODO_DESBLOQUEADO, ...extra], TODO_DESBLOQUEADO]);
  while (b.resultado === null) b.avanzar();
  return [b.paso, b.resultado, [...b.x], [...b.vida]];
};
assert.deepEqual(pelear([]), pelear(con(4)));
console.log("Espionaje: niveles, mitades, rutas incompletas y efectos, bien.");
