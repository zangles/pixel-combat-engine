import assert from "node:assert/strict";
import { estadoDe, nodoDe } from "../src/arbol/arbol.ts";
import { ISLAS, NODOS, contenido } from "../src/arbol/nodos.ts";
import { CONFIG_GESTION as cfg, IDS_EDIFICIOS, ISLA_EDIFICIO, type IdEdificio } from "../src/gestion/config.ts";
import { tarifa, cotizar, preverCompra } from "../src/gestion/investigacion.ts";
import { aplicar, crearPartida, ingresos, grandeza, restaurar, serializar, type Accion, type Estado, type Lugar } from "../src/gestion/partida.ts";
import type { Bando } from "../src/motor.ts";

const nueva = (b: Bando = 0) => crearPartida(cfg, "investigacion", b).estado;
const gana = () => ({ gana: true, segundos: 1 });
const hacer = (e: Estado, a: Accion, c = cfg) => {
  const p = aplicar(e, a, c, gana);
  assert.equal(p.error, undefined, JSON.stringify(a) + " " + p.error);
  return p.estado;
};
function falla(e: Estado, a: Accion) {
  const antes = serializar(e);
  const p = aplicar(e, a, cfg, gana);
  assert.ok(p.error, JSON.stringify(a));
  assert.deepEqual(p.eventos, []);
  assert.equal(p.estado, e);
  assert.equal(serializar(e), antes);
}
function esperar(e: Estado, n = 1, c = cfg) {
  for (let k = 0; k < n; k++) e = hacer(e, { tipo: "esperar" }, c);
  return e;
}
const edificio = (tipo: IdEdificio, por: Bando = 0, niveles = 1): Lugar => ({
  duenio: por, guarnicion: 12, obra: null, edificio: { tipo, niveles: Array.from({ length: niveles }, () => ({ por, mejora: "base" })) },
});
const comprar = (cantidad: number, bando: Bando = 0): Accion => ({ tipo: "comprarPI", bando, cantidad });
const investigar = (nodo: string, bando: Bando = 0): Accion => ({ tipo: "investigar", bando, nodo });
const encolar = (nodo: string, bando: Bando = 0): Accion => ({ tipo: "encolar", bando, nodo });
const recargar = (e: Estado) => restaurar(serializar(e), cfg);
const comercio = "economia/comercio", estudios = "quimica/estudios", tropa = "guerra/tropa-veterana";
const ruta = "tactica/senales-de-ruta", voz = "tactica/voz-de-mando", guardia = "tactica/guardia", rutas = "tactica/rutas-encadenadas";
const rastreo = "tactica/rastreo", caceria = "tactica/caceria", paso = "tactica/paso-ligero";
const ataque: Accion = { tipo: "atacar", lugar: 0, ejercito: [{ tipo: 0 }] };

assert.deepEqual(new Set(IDS_EDIFICIOS.map((id) => ISLA_EDIFICIO[id])), new Set(ISLAS));
assert.equal(new Set(NODOS.map((n) => n.id)).size, NODOS.length);
for (const n of NODOS) {
  const t = tarifa(n, 0, cfg);
  assert.ok(Object.hasOwn(cfg.investigacion.tarifas, t.clase));
  assert.equal(t.pi > 0, contenido(n) === "real");
  assert.equal(t.necesario > 0, contenido(n) === "real" && n.rama !== "tronco");
}
// Verificar que cada ruta se puede completar con requisitos, horizonte y afinidad reales.
// Escenario de una era avanzada con edificios capturados y una reconstrucción en la crónica.
for (const b of [0, 1] as const) {
  const rival = b ? 0 : 1;
  const larga = { ...cfg, turnosPorCara: 150 };
  let mundo = nueva(b);
  mundo.grandeza[b] = 600;
  mundo.investigacion[b].pi = 500;
  mundo.investigacion[b].conocimiento = Object.fromEntries(ISLAS.map((id) => [id, 40]));
  mundo.reinos[b].zona = "Albor";
  mundo.zonas.Albor[0] = edificio("hospital", rival);
  mundo = hacer(mundo, ataque, larga);
  mundo.zonas.Albor[1] = { duenio: null, guarnicion: 0, obra: null, edificio: null, ruina: edificio("cuartel", b, 3).edificio! };
  mundo.reinos[b].oro = 500;
  mundo.reinos[b].pr = 500;
  mundo = hacer(mundo, { tipo: "reconstruir", zona: "Albor", lugar: 1 }, larga);
  mundo.zonas.Albor[2] = edificio("herreria", b);
  mundo.zonas.Umbra[0] = edificio("academia-militar", b, 2);
  mundo.zonas.Umbra[1] = edificio("gremio-de-espias", b);
  mundo.zonas.Umbra[2] = edificio("taller", b, 2);
  mundo.zonas.Umbra[3] = edificio("necropolis", b);
  mundo = esperar(mundo, 3, larga);
  const habilitados = NODOS.filter((n) => contenido(n) !== "pendiente");
  for (let k = -1; k !== mundo.arbol.sabe[b].length;) {
    k = mundo.arbol.sabe[b].length;
    for (const n of habilitados) {
      if (mundo.arbol.sabe[b].includes(n.id)) continue;
      const t = cotizar(mundo, b, n, larga);
      if (t.error) continue;
      const antes = mundo.investigacion[b];
      mundo = hacer(mundo, investigar(n.id, b), larga);
      assert.equal(mundo.investigacion[b].pi, antes.pi - t.pi);
      assert.equal(mundo.investigacion[b].conocimiento[n.isla], antes.conocimiento[n.isla]! - t.conocimiento);
      mundo = esperar(mundo, t.turnos, larga);
      assert.ok(mundo.arbol.sabe[b].includes(n.id));
    }
  }
  const sinRuta = habilitados.filter((n) => !mundo.arbol.sabe[b].includes(n.id));
  assert.deepEqual(sinRuta.map((n) => [n.id, cotizar(mundo, b, n, larga).error]), []);
  assert.ok(mundo.arbol.vistos.includes("economia/mercado-gris"));
  for (const n of NODOS.filter((n) => contenido(n) === "pendiente")) {
    assert.ok(cotizar(mundo, b, n, larga).error);
    assert.ok(cotizar(mundo, b, n, larga).espera);
  }
}

let e = esperar(nueva(), 20);
assert.deepEqual(e.investigacion.map((i) => i.pi), [20, 0]);
e.zonas.Albor[0] = edificio("laboratorio", 1, 3);
e.zonas.Umbra[0] = edificio("biblioteca", 1);
e = esperar(hacer(e, { tipo: "entrar" }), 19);
assert.deepEqual(e.investigacion.map((i) => i.pi), [20, 80]);
assert.equal(ingresos(e, 1, cfg).pi, 4);
e = nueva();
e.zonas.Albor[0] = { duenio: 0, obra: { tipo: "laboratorio", nivel: { por: 0, mejora: "base" }, faltan: 1 }, guarnicion: 6, edificio: null };
assert.equal(ingresos(e, 0, cfg).pi, 1);
e = esperar(e);
assert.equal(e.investigacion[0].pi, 4);
e = hacer(e, { tipo: "ampliar", zona: "Albor", lugar: 0, mejora: "base" });
assert.equal(ingresos(e, 0, cfg).pi, 3);
e.zonas.Albor[0].duenio = 1;
assert.equal(ingresos(e, 0, cfg).pi, 1);

e = nueva();
e.reinos[0].oro = 15;
for (const n of [0, -1, 1.2, NaN, Infinity, 4, Number.MAX_SAFE_INTEGER + 1]) falla(e, comprar(n));
falla(e, comprar(1, 1));
falla(e, investigar(comercio, 1));
falla(e, encolar(comercio, 1));
e = hacer(e, comprar(3));
assert.deepEqual([e.turno, e.reinos[0].oro, e.investigacion[0].pi], [1, 0, 4]);
e = hacer(e, investigar(comercio));
falla(e, investigar(comercio));
e = hacer(e, investigar(estudios));
assert.deepEqual([grandeza(e, 0, cfg), ingresos(e, 1, cfg).oro, e.investigacion[0].pi, e.reinos[0].oro], [0, 10, 0, 0]);
assert.deepEqual([esperar(e).reinos[0].oro, esperar(e).investigacion[0].pi], [12, 2]);
const { investigacion: omitida, ...vieja } = e;
assert.deepEqual([recargar(vieja as Estado).investigacion[0].pi, recargar(vieja as Estado).arbol], [0, e.arbol]);
falla(e, { tipo: "marcar", bando: 0, nodo: comercio, si: false } as unknown as Accion);

function preparada(b: Bando = 0) {
  const x = nueva(b);
  x.grandeza[b] = 600;
  x.investigacion[b].pi = 40;
  return hacer(hacer(x, investigar(ruta, b)), investigar(b ? rastreo : voz, b));
}
e = preparada();
assert.equal(e.investigacion[0].pi, 38);
falla(e, investigar("tactica/formacion-cerrada"));
falla(e, encolar("tactica/doble-intencion"));
falla(e, { ...investigar("tactica/gran-maniobra"), valores: { "edificio/academia-militar": 2 } } as unknown as Accion);
e = hacer(e, investigar(guardia));
falla(e, encolar(guardia));
e = hacer(e, encolar(rutas));
e = hacer(e, encolar("tactica/gran-maniobra"));
e = hacer(e, encolar(tropa));
falla(e, encolar(estudios));
falla(e, encolar(rutas));
falla(e, { tipo: "mover", bando: 0, nodo: rutas, posicion: 1 });
e = hacer(e, { tipo: "mover", bando: 0, nodo: tropa, posicion: 0 });
e = hacer(e, { tipo: "quitar", bando: 0, nodo: tropa });
const rapido = { ...cfg, investigacion: { ...cfg.investigacion, velocidad: 20 } };
e = esperar(e, 2, rapido);
assert.equal(e.investigacion[0].activo?.progreso, 40);
assert.deepEqual(esperar(recargar(e), 3, rapido), esperar(e, 3, rapido));
e = esperar(e, 1, rapido);
assert.equal(e.investigacion[0].excedente, 60);
assert.equal(e.investigacion[0].activo, null);
assert.deepEqual(e.investigacion[0].cola, ["tactica/gran-maniobra"]);
assert.equal(esperar(e, 2, rapido).investigacion[0].excedente, 60);
e.zonas.Albor[0] = edificio("academia-militar", 0, 2);
e = esperar(e, 3, rapido);
assert.equal(e.investigacion[0].excedente, 100);

e = preparada();
e.zonas.Albor[0] = edificio("academia-militar", 0, 2);
for (const n of [guardia, rutas, "tactica/gran-maniobra", "guerra/escudos-altos"]) {
  if (n === "guerra/escudos-altos") e = hacer(e, investigar(tropa));
  e = hacer(e, encolar(n));
}
e = esperar(e, 3, rapido);
assert.equal(e.investigacion[0].activo?.progreso, 60);
e.zonas.Albor[0].duenio = 1;
const continuo = esperar(e, 2, rapido);
assert.deepEqual(continuo, esperar(recargar(e), 2, rapido));
assert.equal(continuo.investigacion[0].excedente, 0);
assert.ok(continuo.arbol.sabe[0].includes("guerra/escudos-altos"));

e = hacer(preparada(), investigar(guardia));
e = esperar(e, 2, rapido);
assert.equal(e.investigacion[0].excedente, 40);
e.investigacion[0].pi = 1;
e = hacer(e, encolar(rutas));
assert.equal(e.investigacion[0].pi, 1);
assert.equal(preverCompra(e, 0, 2, cfg).disponible, 0);
assert.equal(e.investigacion[0].pi, 1);
e = hacer(e, comprar(2));
assert.deepEqual([e.investigacion[0].pi, e.investigacion[0].activo?.progreso], [0, 40]);

// Cierre de cara, pausa, duelo y vuelta. Probar ambos órdenes de la moneda.
for (const b of [0, 1] as const) {
  const otro = b ? 0 : 1;
  const mayor = b ? caceria : guardia;
  const siguiente = b ? paso : rutas;
  for (const inicio of [19, 20]) {
    let x = esperar(preparada(b), inicio - 1);
    x = hacer(x, investigar(mayor, b));
    x = hacer(x, encolar(siguiente, b));
    const saldo = x.investigacion[b].pi;
    x = esperar(x, 21 - inicio);
    assert.equal(x.fase, "giro");
    assert.equal(x.investigacion[b].pi, saldo + (20 - inicio));
    assert.deepEqual(x.investigacion[b].cola, [siguiente]);
    const congelada = structuredClone(x.investigacion[b]);
    x = hacer(x, { tipo: "entrar" });
    x.grandeza[otro] = 600;
    x = esperar(x, inicio - 1);
    for (const id of [ruta, otro ? rastreo : voz, otro ? caceria : guardia]) x = hacer(x, investigar(id, otro));
    x = esperar(x, 21 - inicio);
    assert.deepEqual(x.investigacion[b], congelada);
    assert.equal(x.fase, "decision");
    const fin = hacer(x, { tipo: "final", jugador: b, ejercitos: [[{ tipo: 0 }], [{ tipo: 0 }]] });
    const { atacante, defensor } = fin.eras[0].final.encargo;
    for (const lado of [atacante, defensor]) {
      assert.equal(lado.mejoras.some((m) => ["guardia", "caceria"].includes(m.atributo)), inicio === 19);
    }
    x = hacer(hacer(x, { tipo: "seguir" }), { tipo: "entrar" });
    assert.equal(x.investigacion[b].activo?.progreso, inicio === 19 ? 0 : 100);
    assert.ok(esperar(x).arbol.sabe[b].includes(mayor));
  }
}

// Afinidad y condiciones reales. Las órdenes con datos de muestra no alteran sus requisitos.
e = preparada();
e.investigacion[0].conocimiento.tactica = 1;
e = hacer(e, investigar(rastreo));
assert.equal(e.investigacion[0].conocimiento.tactica, 1);
falla(e, investigar(caceria));
e.investigacion[0].conocimiento.tactica = 2;
e = hacer(e, investigar(caceria));
assert.deepEqual([e.investigacion[0].conocimiento.tactica, e.investigacion[0].pi], [0, 32]);
e = hacer(e, investigar(estudios));
falla(e, { ...investigar("quimica/medicina"), valores: { "edificio/hospital": 5 } } as unknown as Accion);
e = hacer(e, { tipo: "viajar", zona: "Albor" });
assert.equal(e.investigacion[0].activo?.progreso, 100);
e.zonas.Albor[0] = edificio("laboratorio", 1, 2);
const destruida = hacer(e, { ...ataque, destruir: true });
assert.equal(destruida.investigacion[0].conocimiento.quimica, undefined);
e.reinos[0].pr = 200;
e = recargar(hacer(e, ataque));
assert.equal(e.investigacion[0].activo?.progreso, 100); // atacar no cierra el turno
assert.equal(e.investigacion[0].conocimiento.quimica, 2);
e.reinos[1].zona = "Albor";
e.reinos[1].pr = 200;
e.reinos[1].oro = 200;
function retomar(x: Estado, ampliar: boolean) {
  x = hacer({ ...x, activo: 1 }, ataque);
  if (ampliar) x = esperar(hacer(x, { tipo: "ampliar", zona: "Albor", lugar: 0, mejora: "propia" }), 2);
  return hacer({ ...x, activo: 0 }, ataque);
}
e = retomar(e, false);
assert.equal(e.investigacion[0].conocimiento.quimica, 2);
e = retomar(recargar(e), true);
assert.equal(e.investigacion[0].conocimiento.quimica, 3);

e = nueva();
e.reinos[0].zona = "Albor";
e.zonas.Albor[0].ruina = edificio("laboratorio", 1, 2).edificio!;
const reconstruir: Accion = { tipo: "reconstruir", zona: "Albor", lugar: 0 };
falla(e, reconstruir);
const derrota = aplicar(e, ataque, cfg, () => ({ gana: false, segundos: 2 }));
assert.deepEqual(derrota.estado.investigacion, e.investigacion);
const libre = structuredClone(e);
libre.zonas.Albor[0].duenio = null;
assert.deepEqual(hacer(libre, { tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado", mejora: "base" }).investigacion, e.investigacion);
const reclamada = hacer(libre, reconstruir);
e = hacer(e, ataque);
assert.deepEqual(e.investigacion, reclamada.investigacion);
assert.deepEqual([e.investigacion[0].pi, e.investigacion[0].conocimiento.quimica], [2, 1]);
e.grandeza[0] = 600;
e = hacer(recargar(e), reconstruir);
assert.equal(e.investigacion[0].pi, 2);
assert.ok(!e.arbol.vistos.includes("economia/arqueologia"));
e = esperar(e, 2);
assert.equal(e.investigacion[0].pi, 6);
assert.equal(e.investigacion[0].conocimiento.quimica, 1);
assert.ok(e.arbol.vistos.includes("economia/arqueologia"));
e.arbol.vistos.push("economia/mercado-gris");
e.sinergias.C01 = 12;
e.investigacion[0].excedente = 40;
e = hacer(e, investigar(ruta));
e = hacer(e, investigar(voz));
e = hacer(e, encolar(guardia));
const otra = hacer({ ...e, fase: "fin" }, { tipo: "era", primero: 1, semilla: "segunda" });
assert.deepEqual(otra.investigacion, nueva(1).investigacion);
assert.deepEqual(otra.ruinasCobradas, []);
assert.deepEqual(otra.sinergias, e.sinergias);
assert.deepEqual(otra.arbol.vistos, e.arbol.vistos);
assert.equal(estadoDe(otra.arbol, 1, nodoDe("economia/mercado-gris")!, { "grandeza-conjunta": 600 }), "silueta");
e.arbol.sabe[0].push("viejo");
e.arbol.vistos.push("otro");
e.investigacion[0].cola.push("eliminado");
const avisos: string[] = [];
const migrada = restaurar(serializar(e), cfg, (m) => avisos.push(m));
assert.equal(avisos.length, 3);
assert.ok(migrada.arbol.sabe[0].includes(ruta));
assert.deepEqual(migrada.investigacion[0].cola, [guardia]);
assert.ok(cotizar(migrada, 0, nodoDe(guardia)!, cfg).error);
console.log("Investigación: economía, rutas, colas, capturas, duelo y persistencia, bien.");
