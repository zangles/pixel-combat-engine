/** Rutas: marchar ignora a todos, pelear se detiene y sigue, y al final actua segun su comportamiento. */
import assert from "node:assert/strict";
import { crearAzar } from "../src/azar.ts";
import type { IdComportamiento } from "../src/comportamientos.ts";
import { formar, sinLlegada, tramoTransitable } from "../src/despliegue.ts";
import { generar } from "../src/generador.ts";
import { ARQUERO, AZUL, CABALLERIA, CONFIG, INFANTERIA, MAGO, Batalla, ROJO, TIPOS, type Bloque, type Config, type Tipo, type Tramo } from "../src/motor.ts";
import { leerModificadores, type Modificador } from "../src/modificadores.ts";
import { PUENTE, RIO, Terreno } from "../src/terreno.ts";

const cfg: Config = { ...CONFIG, filasPorBloque: [1, 1, 1, 1] };
const uno = (tipo: Tipo, x: number, y: number, comportamiento: IdComportamiento = "guardia", ruta?: Tramo[]): Bloque => ({ tipo, x, y, soldados: 1, comportamiento, ruta });
const a = (x: number, y: number, modo: Tramo["modo"] = "marchar"): Tramo => ({ x, y, modo });
const cerca = (b: Batalla, i: number, x: number, y: number) => Math.hypot(b.x[i] - x, b.y[i] - y);

// Marchar: no responde aunque lo ataquen, y pelea recien al llegar.
for (const tipo of TIPOS) {
  const b = new Batalla([[uno(tipo, 40, 56, "guardia", [a(62, 56)])], [uno(ARQUERO, 40, 76)]], cfg, () => 0.5);
  while (cerca(b, 0, 62, 56) >= 1.2) {
    assert.equal(b.golpes[0], 0);
    b.avanzar();
    assert.ok(b.paso < 400, "no llega");
  }
}

// Pasa por todos los puntos en orden y no se queda en los intermedios.
{
  const puntos = [a(60, 20), a(120, 20), a(120, 90)];
  const b = new Batalla([[uno(INFANTERIA, 30, 56, "guardia", puntos)], [uno(INFANTERIA, 195, 5)]], cfg, () => 0.5);
  const pasos = puntos.map(() => -1);
  while (b.resultado === null && pasos[2] < 0) {
    b.avanzar();
    puntos.forEach((p, k) => { if (pasos[k] < 0 && cerca(b, 0, p.x, p.y) < 4.2) pasos[k] = b.paso; });
  }
  assert.ok(pasos[0] > 0 && pasos[0] < pasos[1] && pasos[1] < pasos[2], `orden ${pasos}`);
}

// Pelear: mata al que se cruza y sigue. Marchar pasa de largo.
for (const modo of ["pelear", "marchar"] as const) {
  const b = new Batalla([[uno(CABALLERIA, 30, 56, "guardia", [a(110, 56, modo)])], [uno(MAGO, 70, 60), uno(INFANTERIA, 190, 100)]], cfg, () => 0.5);
  while (b.resultado === null && cerca(b, 0, 110, 56) >= 1.2 && b.paso < 900) b.avanzar();
  assert.ok(cerca(b, 0, 110, 56) < 1.2, `${modo}: no llego`);
  assert.equal(b.vida[1] <= 0, modo === "pelear", modo);
}

// Peleando, no persigue a quien esta lejos: el arquero no se queda tirando a algo fuera de su alcance.
{
  const b = new Batalla([[uno(INFANTERIA, 30, 20, "guardia", [a(120, 20, "pelear")])], [uno(INFANTERIA, 80, 60)]], cfg, () => 0.5);
  while (b.resultado === null && cerca(b, 0, 120, 20) >= 1.2 && b.paso < 900) b.avanzar();
  assert.ok(cerca(b, 0, 120, 20) < 1.2 && b.golpes[0] === 0);
}

// Al llegar cambia de conducta: con Caceria va al mago aunque la infanteria este mas cerca.
{
  const b = new Batalla([[uno(CABALLERIA, 30, 20, "caceria", [a(100, 20)])], [uno(INFANTERIA, 112, 30), uno(MAGO, 120, 20)]], cfg, () => 0.5);
  while (b.vida[1] > 0 && b.vida[2] > 0 && b.paso < 900) b.avanzar();
  assert.ok(b.vida[2] <= 0 && b.vida[1] > 0);
}

// Los puntos disponibles son un modificador: se suman y se limitan a tres.
{
  const ruta = [a(60, 20), a(90, 20), a(120, 20)];
  const llegaA = (tipo: Tipo, mods: Modificador[]) => {
    const b = new Batalla([[uno(tipo, 30, 20, "guardia", ruta)], [uno(INFANTERIA, 195, 108)]], cfg, () => 0.5, undefined, [[...mods, { atributo: "marcha", valor: 1 }, { atributo: "guardia", valor: 1 }], [{ atributo: "guardia", valor: 1 }]]);
    for (let k = 0; k < 900 && b.resultado === null && !b.sinGuardias; k++) b.avanzar();
    return Math.round(b.x[0]);
  };
  const mas = (valor: number): Modificador => ({ atributo: "ruta", valor });
  assert.equal(llegaA(INFANTERIA, []), 30);
  assert.equal(llegaA(INFANTERIA, [mas(1)]), 60);
  assert.equal(llegaA(INFANTERIA, [mas(1), mas(1)]), 90);
  assert.equal(llegaA(INFANTERIA, [mas(5)]), 120);
  assert.equal(llegaA(CABALLERIA, [mas(1), mas(1)]), 90);
  assert.equal(llegaA(INFANTERIA, [mas(2), mas(-1)]), 60);
}

// Sin permiso, cada orden se reemplaza por la basica: Asalto y avanzar peleando.
{
  const ruta: Modificador = { atributo: "ruta", valor: 1 };
  const mas = (atributo: "marcha" | "caceria" | "guardia"): Modificador => ({ atributo, valor: 1 });
  const mago = (mods: Modificador[]) => {
    const b = new Batalla([[uno(CABALLERIA, 30, 56, "asalto", [a(110, 56)])], [uno(MAGO, 70, 60), uno(INFANTERIA, 190, 100)]], cfg, () => 0.5, undefined, [mods, []]);
    while (b.resultado === null && cerca(b, 0, 110, 56) >= 4.2 && b.paso < 900) b.avanzar();
    return b.vida[1] > 0 ? "pasa de largo" : "pelea";
  };
  assert.equal(mago([ruta]), "pelea");
  assert.equal(mago([ruta, mas("marcha")]), "pasa de largo");
  const presa = (mods: Modificador[]) => {
    const b = new Batalla([[uno(CABALLERIA, 90, 20, "caceria")], [uno(INFANTERIA, 112, 30), uno(MAGO, 120, 20)]], cfg, () => 0.5, undefined, [mods, []]);
    while (!b.golpes[0] && b.paso < 900) b.avanzar();
    return b.vida[2] < CONFIG.atributos[MAGO].vida ? "mago" : "infanteria";
  };
  assert.equal(presa([]), "infanteria");
  assert.equal(presa([mas("caceria")]), "mago");
  const quieto = (mods: Modificador[]) => {
    const b = new Batalla([[uno(INFANTERIA, 30, 56, "guardia")], [uno(INFANTERIA, 190, 56, "asalto")]], cfg, () => 0.5, undefined, [mods, []]);
    for (let k = 0; k < 120; k++) b.avanzar();
    return Math.abs(b.x[0] - 30) < 1;
  };
  assert.equal(quieto([]), false);
  assert.equal(quieto([mas("guardia")]), true);
}

// Las ordenes son de todo el bando, tambien si se guardaron por tropa.
{
  const leidos = leerModificadores([{ atributo: "ruta", valor: 1 }, { atributo: "ruta", valor: 1, tipo: CABALLERIA }, { atributo: "caceria", valor: 1, tipo: CABALLERIA }, { atributo: "vida", valor: 10, tipo: ARQUERO }]);
  assert.deepEqual(leidos, [{ atributo: "vida", valor: 10, tipo: ARQUERO }, { atributo: "ruta", valor: 2 }, { atributo: "caceria", valor: 1 }]);
}

// La marcha da carrera: el primer golpe al llegar es la embestida.
{
  const { embestida } = CONFIG.atributos[CABALLERIA];
  const b = new Batalla([[uno(CABALLERIA, 30, 56, "asalto", [a(80, 56)])], [uno(INFANTERIA, 85, 56)]], cfg, () => 0.5);
  while (!b.golpes[0] && b.paso < 600) b.avanzar();
  assert.equal(CONFIG.atributos[INFANTERIA].vida - b.vida[1], embestida);
}

// Un punto inaccesible: avisa, va hasta lo mas cerca que puede y ahi si pelea.
{
  const t = new Terreno(cfg.ancho, cfg.alto);
  for (let f = 0; f < t.filas; f++) for (let c = 0; c < t.columnas; c++) if (Math.abs(c - 25) < 3 && Math.abs(f - 14) < 3) t.alturas[f * t.columnas + c] = 5;
  const azul = uno(INFANTERIA, 40, 56, "guardia", [a(100, 56)]);
  assert.equal(sinLlegada([[azul], []], t).length, 1);
  assert.equal(sinLlegada([[uno(INFANTERIA, 40, 56, "guardia", [a(60, 56)])], []], t).length, 0);
  const b = new Batalla([[azul], [uno(INFANTERIA, 150, 56, "asalto")]], cfg, () => 0.5, t);
  while (b.resultado === null) b.avanzar();
  assert.ok(b.golpes[0] > 0 && b.resultado !== "empate");
}

// Flanqueo al sur del puente de Valdepuente, con el enemigo lejos para aislar la elección del cruce.
{
  const t = generar(CONFIG.ancho, CONFIG.alto, { zona: "Valdepuente", semilla: "418404" });
  const ruta = [a(137, 108), a(91, 108), a(13, 108)];
  const caballeria = { ...uno(CABALLERIA, 187, 101, "caceria", ruta), soldados: 60 };
  ruta.forEach((p, k) => assert.ok(tramoTransitable(t, CABALLERIA, ruta[k - 1] ?? caballeria, p)));
  function cruce(version?: number) {
    const b = new Batalla([[uno(INFANTERIA, 190, 12)], [caballeria]], CONFIG, crearAzar("42", "combate"), t, undefined, version);
    const puente = new Set<number>(), sur = new Set<number>(), llegaron = new Set<number>();
    while (b.paso < 1100 && b.resultado === null && llegaron.size < 60) {
      b.avanzar();
      for (let i = 1; i < b.total; i++) {
        if (llegaron.has(i)) continue;
        const suelo = t.casillas[t.indice(b.x[i], b.y[i])];
        if (suelo === PUENTE) puente.add(i);
        if (suelo === RIO && b.y[i] >= 96 && Math.abs(b.x[i] - 80) < 0.5) sur.add(i);
        if (b.x[i] < 30) llegaron.add(i);
      }
    }
    return { puente: puente.size, sur: sur.size, llegaron: llegaron.size };
  }
  const anterior = cruce(7), actual = cruce();
  assert.deepEqual(anterior, { puente: 46, sur: 0, llegaron: 60 });
  assert.deepEqual(actual, { puente: 0, sur: 60, llegaron: 60 });
  console.log("Flanqueo en Valdepuente", { anterior, actual });
}

// Una pared que se puede rodear sigue cortando la línea de la caballería, pero la infantería la sube.
{
  const t = new Terreno(cfg.ancho, cfg.alto);
  t.alturas[t.indice(98, 54)] = 2;
  const origen = uno(CABALLERIA, 70, 54, "guardia", [a(130, 54)]);
  assert.equal(tramoTransitable(t, CABALLERIA, origen, a(130, 54)), false);
  assert.equal(tramoTransitable(t, INFANTERIA, origen, a(130, 54)), true);
  assert.equal(tramoTransitable(t, CABALLERIA, origen, a(98, 42)), true);
  assert.equal(tramoTransitable(t, CABALLERIA, a(98, 42), a(130, 54)), true);
  // Si cambió el relieve después de trazar la ruta, el motor aún respeta el risco.
  const b = new Batalla([[origen], [uno(INFANTERIA, 190, 100)]], cfg, () => 0.5, t);
  while (b.paso < 300 && cerca(b, 0, 130, 54) > 1) {
    b.avanzar();
    assert.equal(t.altura(b.x[0], b.y[0]), 0);
  }
  assert.ok(cerca(b, 0, 130, 54) <= 1);
}

// Una ruta larga y lenta no se confunde con una batalla trabada.
{
  const t = new Terreno(cfg.ancho, cfg.alto);
  t.casillas.fill(RIO);
  const b = new Batalla([[uno(INFANTERIA, 10, 10, "asalto", [a(190, 10), a(10, 100), a(190, 100)])], [uno(INFANTERIA, 195, 56)]], cfg, () => 0.5, t);
  while (b.resultado === null) b.avanzar();
  // Son iguales y pueden caer a la vez: lo que importa es que hayan llegado a pelear.
  assert.ok(b.golpes[0] > 0 && Math.min(...b.vivos) === 0, `${b.tiempo} s, ${b.golpes}, ${b.vivos}`);
}

// Con la formacion real: el puesto ocupado por el rival no deja a nadie marchando para siempre.
{
  const azules = formar(AZUL, [[INFANTERIA, 43.6, 56]], CONFIG);
  Object.assign(azules[0], { comportamiento: "guardia", ruta: [a(100, 56)] });
  const rojos = formar(ROJO, [[INFANTERIA, 43.6, 56]], CONFIG);
  Object.assign(rojos[0], { comportamiento: "guardia", ruta: [a(102, 56)] });
  const b = new Batalla([azules, rojos], CONFIG, crearAzar("1", "combate"));
  while (b.resultado === null) b.avanzar();
  assert.notEqual(b.resultado, "empate");
  // Marchar tiene su costo: algunos caen antes de llegar.
  const sinPelear = b.golpes.slice(0, 125).filter((g) => g === 0).length;
  assert.ok(sinPelear < 40, `${sinPelear} no pelearon`);
}
console.log("Rutas: marcha, pelea en camino, orden de los puntos, llegada, embestida y puntos inaccesibles, bien");
