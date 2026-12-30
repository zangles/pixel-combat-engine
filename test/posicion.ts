/** Tomar posicion: la marcha inicial termina para cada soldado al llegar a su puesto. */
import assert from "node:assert/strict";
import { crearAzar } from "../src/azar.ts";
import { formar } from "../src/despliegue.ts";
import { ARQUERO, AZUL, Batalla, CONFIG, INFANTERIA, ROJO, TIPOS, type Bloque, type Config, type Tipo } from "../src/motor.ts";
import { Terreno } from "../src/terreno.ts";

const cfg: Config = { ...CONFIG, filasPorBloque: [1, 1, 1, 1] };
const uno = (tipo: Tipo, x: number, y: number): Bloque => ({ tipo, x, y, soldados: 1, comportamiento: "guardia" });
const marcha = (tipo: Tipo, x: number, y: number): Bloque =>
  ({ ...uno(tipo, 40, 56), comportamiento: "tomarPosicion", puesto: { x, y } });

// El rival ya esta a tiro y dispara desde fuera de la zona del destino.
const arquero = marcha(ARQUERO, 62, 56);
const rival = uno(ARQUERO, 40, 76);
const guardia = new Batalla([[{ ...arquero, comportamiento: "guardia" }], [rival]], cfg, () => 0.5);
const orden = new Batalla([[arquero], [rival]], cfg, () => 0.5);
for (let i = 0; i < 60; i++) {
  guardia.avanzar();
  orden.avanzar();
}
assert.ok(guardia.golpes[0] > 0);
assert.ok(orden.vida[0] < cfg.atributos[ARQUERO].vida);
assert.equal(orden.golpes[0], 0);
assert.ok(orden.x[0] > 53);
while (!orden.golpes[0] && orden.paso < 120) orden.avanzar();
assert.ok(orden.golpes[0] > 0 && Math.abs(orden.x[0] - 62) < 1);

for (const tipo of TIPOS) {
  // El enemigo esta al lado al partir. Al llegar, puede salir del puesto a buscarlo.
  const b = new Batalla([[marcha(tipo, 52, 56)], [uno(INFANTERIA, 40, 57.3)]], cfg, () => 0.5);
  let llego = false;
  while (!b.golpes[0] && b.paso < 180) {
    if (Math.hypot(b.x[0] - 52, b.y[0] - 56) < 1) llego = true;
    b.avanzar();
    if (!llego) assert.equal(b.golpes[0], 0);
  }
  assert.ok(llego && b.golpes[0], "Debe atacar tras ocupar el puesto");
  // Sin bandera ya esta en su puesto.
  const quieto = new Batalla([[{ ...uno(tipo, 40, 56), comportamiento: "tomarPosicion" }], [uno(INFANTERIA, 41.3, 56)]], cfg, () => 0.5);
  for (let i = 0; i < 65; i++) quieto.avanzar();
  assert.ok(quieto.golpes[0] > 0);
}

// La orden no se libera por estar a menos de un metro al otro lado de un barranco.
const t = new Terreno(cfg.ancho, cfg.alto);
t.alturas[t.indice(39.5, 56)] = 5;
const aislado = new Batalla([[marcha(ARQUERO, 39.5, 56)], [uno(INFANTERIA, 48, 56)]], cfg, () => 0.5, t);
while (aislado.resultado === null) aislado.avanzar();
assert.equal(aislado.golpes[0], 0);

// Con la formacion real, cada arquero tiene su propio punto desplazado 50 m.
const azules = formar(AZUL, [[ARQUERO, 30, 56]], CONFIG);
azules[0].comportamiento = "tomarPosicion";
azules[0].puesto = { x: 80, y: 56 };
const rojos = formar(ROJO, [[INFANTERIA, 43.6, 56]], CONFIG);
const batalla = new Batalla([azules, rojos], CONFIG, crearAzar("1", "combate"));
const puestos = Array.from({ length: azules[0].soldados }, (_, i) => ({ x: batalla.x[i] + 50, y: batalla.y[i], llego: false }));
while (batalla.resultado === null) {
  puestos.forEach((p, i) => { if (Math.hypot(batalla.x[i] - p.x, batalla.y[i] - p.y) < 1) p.llego = true; });
  batalla.avanzar();
  puestos.forEach((p, i) => { if (!p.llego) assert.equal(batalla.golpes[i], 0); });
}
assert.ok(puestos.every((p, i) => p.llego && batalla.golpes[i] > 0));
console.log("Tomar posición: marcha, defensa, disparos y formación completa correctos");
