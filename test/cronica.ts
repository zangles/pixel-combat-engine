/** Tumbas y cronicas. node test/cronica.ts [--leer] muestra tres eras contadas. */
import assert from "node:assert/strict";
import { CONFIG_GESTION as cfg, IDS_EDIFICIOS } from "../src/gestion/config.ts";
import { ordenDeEra, poder, relatar, resumir, type Momento, type Narrador } from "../src/gestion/cronica.ts";
import { jugarCara, jugarFinal, type Politica } from "../src/gestion/estrategia.ts";
import { aplicar, crearPartida, restaurar, serializar, type Era, type Hecho } from "../src/gestion/partida.ts";
import { leerMundo, sortearMundo, sortearNombres } from "../src/gestion/personajes.ts";
import { AZUL, ROJO } from "../src/motor.ts";
import { narrar, nombreDeEra, textos } from "../src/textos/index.ts";

// Nombres: siempre los mismos para una semilla, sin repetir mientras queden y despues tambien hay.
assert.deepEqual(sortearNombres("a", []), sortearNombres("a", []));
const usados: [string, string][] = [];
for (let i = 0; i < 30; i++) usados.push(sortearNombres(String(i), usados));
for (const b of [0, 1] as const) assert.equal(new Set(usados.slice(0, 24).map((n) => n[b])).size, 24);
assert.ok(usados.every(([a, b]) => a && b));

// El mundo se llama como quiera el jugador; vacio, uno al azar. Las eras siguientes y las partidas viejas lo conservan.
assert.equal(leerMundo("  Tierra   de Nadie ", "a"), "Tierra de Nadie");
assert.equal(leerMundo("   ", "a"), sortearMundo("a"));
assert.equal(leerMundo("x".repeat(80), "a").length, 24);

const nada = { oro: 0, pr: 0, nivelTropa: 1, zonas: 0, lugares: 0, niveles: 0 };
const gigante = { ...nada, pr: 100, lugares: 20, niveles: 60 };
assert.deepEqual([poder(nada), poder({ ...nada, pr: 60, lugares: 5, niveles: 8 }), poder(gigante)], [0, 2, 4]);

const era = (hechos: Hecho[], extra: Partial<Era> = {}): Era => ({
  semilla: "1", primero: AZUL, turnos: 40, vencedor: AZUL, nombres: ["Kael", "Varek"], reinos: [gigante, nada], hechos,
  final: { motor: 0, segundos: 60, bajas: { propias: 2, rivales: 30 }, encargo: { zona: "Umbra", mapa: "", semilla: "", atacante: { bando: AZUL, ejercito: Array(5).fill({ tipo: 0 }), nivelTropa: 1, mejoras: [] }, defensor: { pr: 30, nivelTropa: 1, mejoras: [] } } },
  ...extra,
});
const tipos = (e: Era) => relatar([e], 0).partes.map((p) => p.momento.tipo);
const pelea = (turno: number, bando: 0 | 1, gana: boolean, extra: object = {}): Hecho => ({ turno, tipo: "batalla", bando, zona: "Albor", lugar: 0, contra: bando ? 0 : 1, defensa: 12, gasto: 10, gana, segundos: 9, destruye: false, recupera: 0, botin: 0, edificio: "catedral", nivel: 2, ...extra });

// Sin nada que contar igual hay cronica: apertura, algo, final y epitafio.
assert.deepEqual(tipos(era([])), ["apertura", "quietud", "aplastante", "epitafioMenor"]);
// Un edificio que cambio de manos se cuenta una sola vez, no como tomado y perdido.
assert.deepEqual(tipos(era([pelea(3, 0, true), pelea(23, 1, true), pelea(45, 0, true)])), ["apertura", "disputado", "aplastante", "epitafioMenor"]);
// Desde el otro lado, lo mismo se cuenta al reves.
const guerra = [pelea(2, 0, false, { lugar: 3 }), pelea(5, 0, true), pelea(25, 1, true, { lugar: 1, edificio: "torre" }), pelea(30, 1, true, { lugar: 2, edificio: "mina", destruye: true })];
assert.deepEqual(tipos(era(guerra)).slice(1, -2), ["derrota", "conquista", "perdida", "arrasado"]);
assert.deepEqual(tipos(era(guerra, { vencedor: ROJO })).slice(1, -2), ["resistencia", "perdida", "conquista", "destruccion"]);
// Nunca mas de cuatro momentos, en el orden en que pasaron, y el desenlace segun lo que quedo en pie.
assert.ok(relatar([era([...guerra, ...guerra.map((h) => ({ ...h, turno: h.turno + 40, zona: "Umbra" as const }))])], 0).partes.length <= 7);
const conBajas = (propias: number) => tipos(era([], { final: { ...era([]).final, bajas: { propias, rivales: 30 } } })).at(-2);
assert.deepEqual([conBajas(2), conBajas(12), conBajas(19)], ["aplastante", "final", "pareja"]);
assert.equal(tipos(era([], { reinos: [nada, gigante] })).at(-1), "epitafioGrande");
// Eras iguales no se cuentan igual: cada momento pasa por todas sus formas antes de repetir una.
const mundo = Array.from({ length: 4 }, () => era([]));
const aperturas = mundo.map((_, i) => narrar(relatar(mundo, i), { yo: "Kael", rival: "Varek" })[0]);
assert.equal(new Set(aperturas).size, 4);

// Todas las frases, con todos los edificios: completas, sin huecos y sin una frase repetida.
for (const quien of Object.keys(textos().voces) as Narrador[]) {
  const voz = textos().voces[quien];
  const todas = Object.entries(voz).flatMap(([tipo, formas]) => {
    assert.ok(formas.length >= 3, `${tipo} necesita al menos tres formas`);
    return IDS_EDIFICIOS.flatMap((edificio) => formas.map((f) => (f as (m: Momento, n: object) => string)({ tipo, edificio, zona: "Umbra", veces: 3, nivel: 4, gasto: 12, defensa: 20, id: "C01", cuantos: 11 } as never, { yo: "Kael", rival: "Varek" })));
  });
  for (const frase of todas) assert.ok(/^[A-ZÁÉÍÓÚÑ¿¡].*[.?!]$/.test(frase) && !/undefined|null|NaN|\[object|  /.test(frase), frase);
  assert.ok(todas.every((f) => !/ de el | a el /.test(f)), "contracciones");
}

// Las eras llevan el nombre de quien las gana, y cada bando cuenta las suyas.
const varias = ([AZUL, AZUL, ROJO, AZUL, ROJO] as const).map((vencedor) => era([pelea(3, 0, true)], { vencedor }));
assert.deepEqual(varias.map((_, i) => nombreDeEra(varias, i)), ["Era Astral", "Era Astral II", "Era Umbral", "Era Astral III", "Era Umbral II"]);
assert.equal(ordenDeEra(varias, 4), 2);
assert.equal(textos().eras.nombre("villano", 14), "Era Umbral XIV");
// El historiador cuenta los mismos momentos con su voz, y tampoco repite una forma entre eras seguidas.
assert.deepEqual(relatar(varias, 2, true).partes.map((x) => x.momento), relatar(varias, 2).partes.map((x) => x.momento));
const cuenta = varias.map((_, i) => narrar(relatar(varias, i, true), { yo: "Kael", rival: "Varek" })[0]);
assert.equal(new Set(cuenta.slice(0, 4)).size, 4);
const mundoEntero = resumir("Eldarra", varias, 7);
assert.deepEqual([mundoEntero.eras, mundoEntero.batallas, mundoEntero.cementerio], [[3, 2], 10, { zona: "Umbra", caidos: 5 }]);
assert.equal(resumir("Eldarra", varias.slice(0, 1), 0).cementerio, null);
const { mundo: m } = textos();
const sub = (a: number, u: number) => m.subtitulo({ ...mundoEntero, eras: [a, u] });
assert.deepEqual([sub(1, 0), sub(0, 2), sub(2, 1), sub(1, 3)], ["Una era astral", "Dos eras umbrales", "Dos eras astrales y una umbral", "Una era astral y tres umbrales"]);
for (const f of [...m.prologo, ...Object.values(m.cierre).flat(), ...m.despedida]) assert.match(f(mundoEntero), /^[A-ZÁÉÍÓÚ].*\.$/);

// Un mundo de verdad: tres eras jugadas solas, guardadas y contadas. Volver a abrirlas cuenta lo mismo.
const politicas: Politica[] = [
  { obras: ["mercado", "cuartel", "granero", "herreria", "campo-de-tiro"], reserva: 30, ahorro: 0, cierre: 5 },
  { obras: ["cuartel", "granero", "herreria", "campo-de-tiro", "mercado"], reserva: 60, ahorro: 0, cierre: 10 },
];
let estado = crearPartida(cfg, "tumbas", AZUL, { sinergias: {}, eras: [], mundo: "Prueba" }).estado;
const total = process.argv.includes("--leer") ? 3 : 1;
for (let i = 0; i < total; i++) {
  for (const p of politicas) estado = jugarCara(estado, cfg, p).estado;
  const fin = jugarFinal(estado, cfg);
  assert.equal(fin.error, undefined);
  estado = fin.estado;
  if (i < total - 1) estado = aplicar(estado, { tipo: "era", semilla: `tumbas-${i}`, primero: i % 2 ? AZUL : ROJO }, cfg).estado;
}
const contar = (eras: Era[]) => eras.map((e, i) => narrar(relatar(eras, i), { yo: e.nombres[e.vencedor], rival: e.nombres[e.vencedor ? 0 : 1] }));
assert.deepEqual(contar(restaurar(serializar(estado), cfg).eras), contar(estado.eras));
assert.equal(new Set(estado.eras.flatMap((e) => e.nombres)).size, total * 2);
assert.equal(aplicar(estado, { tipo: "era", semilla: "otra", primero: AZUL }, cfg).estado.mundo, "Prueba");
const { mundo: _m, ...anonima } = estado;
assert.equal(restaurar(JSON.stringify(anonima), cfg).mundo, sortearMundo("tumbas"));
// Una partida de antes de los nombres los recibe, y siempre los mismos.
const { nombres: _, ...vieja } = estado;
const sinNombres = JSON.stringify({ ...vieja, eras: vieja.eras.map(({ nombres: _n, ...e }) => e) });
assert.deepEqual(restaurar(sinNombres, cfg).nombres, restaurar(sinNombres, cfg).nombres);
assert.ok(restaurar(sinNombres, cfg).eras.every((e) => e.nombres.length === 2));
if (total > 1) contar(estado.eras).forEach((c, i) => console.log(`\n— ${nombreDeEra(estado.eras, i)} —\n${c.join("\n")}\n\nEl historiador:\n${narrar(relatar(estado.eras, i, true), { yo: estado.eras[i].nombres[estado.eras[i].vencedor], rival: estado.eras[i].nombres[estado.eras[i].vencedor ? 0 : 1] }).join("\n")}`));
console.log("Crónicas: nombres, momentos, voces y tumbas, bien.");
