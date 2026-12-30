/** Reglas de la campania. node test/gestion.ts */
import assert from "node:assert/strict";
import { CONFIG_GESTION as cfg, type IdZona } from "../src/gestion/config.ts";
import { aplicar, crearPartida, duenioDeZona, encargo, ingresos, mejoras, precio, restaurar, serializar, VERDE, type Accion, type Estado } from "../src/gestion/partida.ts";
import { armar, costo, costoEjercito, soldados, type Batallon, type Resolver } from "../src/gestion/pelea.ts";
import { ARQUERO, AZUL, CONFIG, INFANTERIA, MAGO, ROJO, TIPOS } from "../src/motor.ts";

const gana: Resolver = () => ({ gana: true, segundos: 1 });
const pierde: Resolver = () => ({ gana: false, segundos: 1 });
function hacer(estado: Estado, acciones: Accion[], resolver = gana): Estado {
  for (const a of acciones) {
    const paso = aplicar(estado, a, cfg, resolver);
    assert.equal(paso.error, undefined, JSON.stringify(a));
    estado = paso.estado;
  }
  return estado;
}
function rechaza(estado: Estado, accion: Accion, motivo: RegExp): void {
  const antes = serializar(estado);
  const paso = aplicar(estado, accion, cfg, gana);
  assert.match(paso.error ?? "", motivo, JSON.stringify(accion));
  assert.equal(paso.estado, estado);
  assert.equal(serializar(estado), antes, "un error no puede cambiar nada");
}
const esperar = (n: number): Accion[] => Array.from({ length: n }, () => ({ tipo: "esperar" }));
const I = INFANTERIA;

// Los batallones crecen de a quintos hasta el completo.
assert.deepEqual([1, 3, 5].map((n) => TIPOS.map((t) => soldados(t, n))), [[25, 13, 12, 8], [75, 39, 36, 24], [125, 65, 60, 40]]);
assert.deepEqual(TIPOS.map((t) => costo(t, 5)), [16, 22, 15, 42]);

for (const primero of [AZUL, ROJO] as const) {
  const segundo = primero === AZUL ? ROJO : AZUL;
  const { estado: inicio } = crearPartida(cfg, "1", primero);
  // Turno 1, despues de cobrar.
  assert.deepEqual([inicio.reinos[primero].oro, inicio.reinos[primero].pr], [70, 24]);
  assert.deepEqual([inicio.reinos[segundo].oro, inicio.reinos[segundo].pr], [60, 20]);
  assert.ok(Object.values(inicio.zonas).every((z) => z.length === 5 && duenioDeZona(z) === VERDE));

  // Una cara sin hacer nada, y despues una vuelta. El inactivo no cobra.
  let e = hacer(inicio, esperar(20));
  assert.deepEqual([e.fase, e.activo, e.turno, e.reinos[primero].oro, e.reinos[primero].pr, e.reinos[segundo].oro], ["bendicion", segundo, 21, 260, 100, 60]);
  rechaza(e, { tipo: "esperar" }, /fase/);
  e = hacer(e, [{ tipo: "bendecir", bendicion: "prosperidad" }]);
  assert.deepEqual([e.reinos[segundo].oro, precio(e, 20)], [70, 17]);
  e = hacer(e, esperar(20));
  assert.deepEqual([e.fase, e.turno, e.reinos[segundo].oro, e.reinos[segundo].pr, e.reinos[segundo].bendicion], ["decision", 40, 260, 100, null]);
  // Nunca se cobra el 41 antes de decidir.
  assert.equal(hacer(e, [{ tipo: "duelo" }]).fase, "duelo");
  e = hacer(e, [{ tipo: "seguir" }]);
  assert.deepEqual([e.activo, e.turno, e.fase, e.reinos[primero].oro], [primero, 41, "bendicion", 260]);
}

const base = crearPartida(cfg, "1", AZUL).estado;
const uno: Batallon[] = [{ tipo: I }];
// Viajar cuesta un turno. Atacar no: se puede mientras haya PR.
rechaza(base, { tipo: "atacar", lugar: 0, ejercito: uno }, /viajar/);
const albor = hacer(base, [{ tipo: "viajar", zona: "Albor" }]);
assert.deepEqual([albor.turno, albor.reinos[AZUL].zona], [2, "Albor"]);
rechaza(albor, { tipo: "viajar", zona: "Albor" }, /Ya estás/);
const dos = hacer(albor, [{ tipo: "atacar", lugar: 0, ejercito: uno }, { tipo: "atacar", lugar: 1, ejercito: [...uno, ...uno] }]);
assert.deepEqual([dos.turno, dos.reinos[AZUL].pr, dos.batallas], [2, 28 - 3 * costo(I, 1), 2]);
assert.equal(duenioDeZona(dos.zonas.Albor), VERDE);
const tres = hacer(dos, [{ tipo: "atacar", lugar: 2, ejercito: uno }]);
assert.equal(duenioDeZona(tres.zonas.Albor), AZUL);
// Los PR se gastan enteros, gane o pierda. Perder no cambia de manos el lugar.
const derrota = hacer(albor, [{ tipo: "atacar", lugar: 0, ejercito: uno }], pierde);
assert.deepEqual([derrota.reinos[AZUL].pr, derrota.zonas.Albor[0].duenio, derrota.zonas.Albor[0].goblins], [28 - costo(I, 1), VERDE, 1]);
rechaza(tres, { tipo: "atacar", lugar: 0, ejercito: uno }, /ya es tuyo/);
rechaza(tres, { tipo: "atacar", lugar: 3, ejercito: uno, destruir: true }, /nada que destruir/);
rechaza(tres, { tipo: "atacar", lugar: 3, ejercito: Array(7).fill(uno[0]) }, /Entran/);
rechaza(tres, { tipo: "atacar", lugar: 3, ejercito: Array(4).fill({ tipo: MAGO }) }, /PR/);

// Obras: una por zona, terminan al abrir el turno y ya rinden ese turno.
const obra = hacer(tres, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado" }]);
rechaza(obra, { tipo: "construir", zona: "Albor", lugar: 1, edificio: "granero" }, /una obra/);
rechaza(obra, { tipo: "construir", zona: "Albor", lugar: 4, edificio: "granero" }, /no es tuyo/);
const t3 = hacer(obra, esperar(1));
const t4 = hacer(t3, esperar(1));
assert.deepEqual([t3.zonas.Albor[0].edificio, t4.zonas.Albor[0].edificio], [null, { tipo: "mercado", nivel: 1 }]);
assert.equal(t4.reinos[AZUL].oro - t3.reinos[AZUL].oro, 15);
rechaza(t4, { tipo: "construir", zona: "Albor", lugar: 1, edificio: "mercado" }, /uno igual/);
// Durante la ampliacion rinde el nivel anterior.
const ampliando = hacer(t4, [{ tipo: "ampliar", zona: "Albor", lugar: 0 }]);
assert.equal(ingresos(ampliando, AZUL, cfg).oro, 15);
assert.equal(ingresos(hacer(ampliando, esperar(2)), AZUL, cfg).oro, 20);

// Una obra empezada en el 20 espera la cara rival y termina en el 42.
let tarde = hacer(tres, esperar(18));
assert.equal(tarde.turno, 20);
tarde = hacer(tarde, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado" }, { tipo: "esperar" }, { tipo: "bendecir", bendicion: "supremacia" }, ...esperar(20), { tipo: "seguir" }, { tipo: "bendecir", bendicion: "supremacia" }]);
assert.deepEqual([tarde.turno, tarde.zonas.Albor[0].obra?.faltan], [41, 1]);
assert.equal(hacer(tarde, esperar(1)).zonas.Albor[0].edificio?.tipo, "mercado");

// Conquistar un edificio rival: tomarlo lo conserva, destruirlo da oro y enfrenta una guarnicion menor.
let rival = hacer(tres, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "herreria" }, ...esperar(19), { tipo: "bendecir", bendicion: "supremacia" }, { tipo: "viajar", zona: "Albor" }]);
assert.deepEqual(mejoras(rival, AZUL), [{ atributo: "ataque", valor: 5, tipo: I }]);
assert.deepEqual(mejoras(rival, ROJO), [{ atributo: "ataque", valor: 20 }]);
assert.ok(encargo(rival, cfg, 0, uno).defensor.tropas.length > encargo(rival, cfg, 0, uno, true).defensor.tropas.length);
const tomada = hacer(rival, [{ tipo: "atacar", lugar: 0, ejercito: uno }]);
assert.deepEqual([tomada.zonas.Albor[0].duenio, tomada.zonas.Albor[0].edificio?.tipo, mejoras(tomada, AZUL).length], [ROJO, "herreria", 0]);
const saqueada = hacer(rival, [{ tipo: "atacar", lugar: 0, ejercito: uno, destruir: true }]);
assert.deepEqual([saqueada.zonas.Albor[0].duenio, saqueada.zonas.Albor[0].edificio, saqueada.reinos[ROJO].oro - rival.reinos[ROJO].oro], [ROJO, null, cfg.botin]);
// Tres facciones en la misma zona: nadie tiene mayoria.
assert.equal(duenioDeZona(hacer(tomada, []).zonas.Albor), null);

// Una partida es su semilla y sus acciones. Aca pelea el simulador de verdad, con una carga en el medio.
const guion: Accion[] = [{ tipo: "viajar", zona: "Albor" }, { tipo: "atacar", lugar: 0, ejercito: [{ tipo: I }, { tipo: I }] }, { tipo: "comprarPR", cantidad: 3 }, { tipo: "esperar" }, { tipo: "atacar", lugar: 1, ejercito: [{ tipo: I }, { tipo: ARQUERO }] }];
const jugar = (cortar: boolean) => guion.reduce((e, a, k) => {
  const paso = aplicar(cortar && k === 3 ? restaurar(serializar(e), cfg) : e, a, cfg);
  assert.equal(paso.error, undefined);
  return paso.estado;
}, crearPartida(cfg, "7", AZUL).estado);
assert.equal(serializar(jugar(false)), serializar(jugar(true)));

// Todas las guarniciones y campamentos entran, de los dos lados y en cualquier nivel.
for (const bando of [AZUL, ROJO] as const) for (const tropas of [...cfg.goblins.fuerzas, ...cfg.guarnicion]) for (const nivel of [1, 5]) {
  const batalla = armar({ zona: "Albor" as IdZona, mapa: "1", semilla: "1", atacante: { bando, ejercito: Array(cfg.cupo).fill({ tipo: I }), nivelTropa: nivel, mejoras: [] }, defensor: { tropas, nivelTropa: nivel, mejoras: [] } });
  assert.ok(batalla, `${bando} ${tropas} nivel ${nivel}`);
  assert.equal(batalla.vivos[bando], cfg.cupo * soldados(I, nivel));
}
assert.equal(costoEjercito([{ tipo: I }, { tipo: MAGO }], 1), 13);
assert.equal(CONFIG.soldadosPorBloque[I], 125);
console.log("Gestión: turnos, economía, obras, conquistas y repetición, bien.");
