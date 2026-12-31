/** Reglas de la campania. node test/gestion.ts */
import assert from "node:assert/strict";
import { CONFIG_GESTION as cfg, EDIFICIOS, IDS_EDIFICIOS, partesDe, type IdEdificio } from "../src/gestion/config.ts";
import { aplicar, claseDe, crearPartida, duenioDeZona, encargo, guarnicion, influye, ingresos, mejoras, restaurar, serializar, VERDE, type Accion, type Estado } from "../src/gestion/partida.ts";
import { armar, costo, costoEjercito, guarnecer, soldados, type Batallon, type Resolver } from "../src/gestion/pelea.ts";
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
  assert.deepEqual([e.fase, e.activo, e.turno, e.reinos[primero].oro, e.reinos[primero].pr, e.reinos[segundo].oro], ["giro", segundo, 21, 260, 100, 60]);
  rechaza(e, { tipo: "esperar" }, /fase/);
  e = hacer(e, [{ tipo: "entrar" }]);
  assert.deepEqual([e.reinos[segundo].oro], [70]);
  e = hacer(e, esperar(20));
  assert.deepEqual([e.fase, e.turno, e.reinos[segundo].oro, e.reinos[segundo].pr], ["decision", 40, 260, 100]);
  // Nunca se cobra el 41 antes de decidir.
  assert.equal(hacer(e, [{ tipo: "duelo" }]).fase, "duelo");
  e = hacer(e, [{ tipo: "seguir" }]);
  assert.deepEqual([e.activo, e.turno, e.fase, e.reinos[primero].oro], [primero, 41, "giro", 260]);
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
// Ganarle a los goblins deja el lugar limpio: es de quien construya, no de quien lo limpio.
assert.deepEqual(dos.zonas.Albor[0], { duenio: null, edificio: null, obra: null, guarnicion: 0 });
assert.equal(duenioDeZona(dos.zonas.Albor), VERDE);
// Los PR se gastan enteros, gane o pierda. Si el lugar aguanta, su guarnicion queda completa.
const derrota = hacer(albor, [{ tipo: "atacar", lugar: 0, ejercito: uno }], pierde);
assert.deepEqual([derrota.reinos[AZUL].pr, derrota.zonas.Albor[0]], [28 - costo(I, 1), albor.zonas.Albor[0]]);
rechaza(dos, { tipo: "atacar", lugar: 0, ejercito: uno }, /limpio/);
rechaza(dos, { tipo: "atacar", lugar: 3, ejercito: Array(7).fill(uno[0]) }, /Entran/);
rechaza(dos, { tipo: "atacar", lugar: 3, ejercito: Array(4).fill({ tipo: MAGO }) }, /PR/);

// Construir cuesta oro y la guarnicion. Una obra por zona, y para entrar en una hay que estar ahi.
const [g1, g2] = [1, 2].map((n) => guarnicion(cfg, 0, n));
assert.equal(g1, cfg.goblins[0]); // lo mismo que costo limpiarlo
const obra = hacer(dos, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado", mejora: "base" }]);
assert.deepEqual([obra.zonas.Albor[0].duenio, obra.zonas.Albor[0].guarnicion, dos.reinos[AZUL].pr - obra.reinos[AZUL].pr, dos.reinos[AZUL].oro - obra.reinos[AZUL].oro], [AZUL, g1, g1, 20]);
rechaza(obra, { tipo: "construir", zona: "Albor", lugar: 1, edificio: "granero", mejora: "base" }, /una obra/);
rechaza(obra, { tipo: "construir", zona: "Albor", lugar: 4, edificio: "granero", mejora: "base" }, /limpio/);
const lejos = hacer(dos, [{ tipo: "viajar", zona: "Umbra" }]);
rechaza(lejos, { tipo: "construir", zona: "Albor", lugar: 0, edificio: "granero", mejora: "base" }, /estar ahí/);
const sinPR: Estado = { ...dos, reinos: [{ ...dos.reinos[0], pr: g1 - 1 }, dos.reinos[1]] };
rechaza(sinPR, { tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado", mejora: "base" }, /guarnición/);
// Terminan al abrir el turno y ya rinden ese turno.
const t3 = hacer(obra, esperar(1));
const t4 = hacer(t3, esperar(1));
assert.deepEqual([t3.zonas.Albor[0].edificio, t4.zonas.Albor[0].edificio], [null, { tipo: "mercado", niveles: [{ por: AZUL, mejora: "base" }] }]);
assert.equal(t4.reinos[AZUL].oro - t3.reinos[AZUL].oro, 15);
rechaza(t4, { tipo: "construir", zona: "Albor", lugar: 1, edificio: "mercado", mejora: "base" }, /uno igual/);
// Ampliar paga la diferencia de guarnicion. Mientras tanto rinde el nivel anterior.
const ampliando = hacer(t4, [{ tipo: "ampliar", zona: "Albor", lugar: 0, mejora: "base" }]);
assert.deepEqual([t4.reinos[AZUL].pr - ampliando.reinos[AZUL].pr, ampliando.zonas.Albor[0].guarnicion, ingresos(ampliando, AZUL, cfg).oro], [g2 - g1, g2, 15]);
assert.equal(ingresos(hacer(ampliando, esperar(2)), AZUL, cfg).oro, 20);

// Influencia: dos niveles del heroe, el villano lo toma y suma el suyo. Las tres mejoras siguen, sea de quien sea.
let puente = hacer(t4, [{ tipo: "ampliar", zona: "Albor", lugar: 0, mejora: "propia" }, ...esperar(17), { tipo: "entrar" }, { tipo: "viajar", zona: "Albor" }]);
puente = hacer(puente, [{ tipo: "atacar", lugar: 0, ejercito: uno }, { tipo: "ampliar", zona: "Albor", lugar: 0, mejora: "propia" }, ...esperar(2)]);
assert.deepEqual(puente.zonas.Albor[0].edificio!.niveles.map((n) => [n.por, claseDe(n)]), [[AZUL, "base"], [AZUL, "astral"], [ROJO, "umbral"]]);
assert.deepEqual(mejoras(puente, ROJO).map((m) => [m.atributo, m.valor]), [["defensa", 3], ["velocidad", 3]]);
assert.equal(ingresos(puente, ROJO, cfg).oro, 15);
rechaza(puente, { tipo: "ampliar", zona: "Albor", lugar: 0, mejora: "umbral" as never }, /base o la propia/);

// El aspecto es del que mas influencia tiene; empatados, del duenio.
const conNiveles = (duenio: 0 | 1, ...por: (0 | 1)[]) => influye({ duenio, obra: null, guarnicion: 1, edificio: { tipo: "mercado", niveles: por.map((p) => ({ por: p, mejora: "base" })) } });
assert.deepEqual([conNiveles(1, 0), conNiveles(1, 0, 0, 1), conNiveles(1, 0, 1), conNiveles(0, 0, 1), conNiveles(0, 0, 1, 1)], [AZUL, AZUL, ROJO, AZUL, ROJO]);

// El primer nivel tambien elige su mejora.
const deEntrada = hacer(dos, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado", mejora: "propia" }, ...esperar(2)]);
assert.deepEqual([ingresos(deEntrada, AZUL, cfg).oro, mejoras(deEntrada, AZUL)], [cfg.renta.oro, [{ atributo: "defensa", valor: 3 }]]);

// Grupos: exclusivos de cada bando, regionales, el lugar del rio y los hibridos.
const rico: Estado = { ...hacer(crearPartida(cfg, "1", AZUL).estado, [{ tipo: "viajar", zona: "Valdepuente" }]) };
rico.reinos = rico.reinos.map((r) => ({ ...r, oro: 9999, pr: 9999, zona: "Valdepuente" as const })) as Estado["reinos"];
const limpio = hacer(rico, [0, 1, 2, 3].map((lugar): Accion => ({ tipo: "atacar", lugar, ejercito: uno })));
const levantar = (lugar: number, edificio: IdEdificio): Accion => ({ tipo: "construir", zona: "Valdepuente", lugar, edificio, mejora: "base" });
rechaza(limpio, levantar(0, "necropolis"), /Solo lo construye el villano/);
rechaza({ ...limpio, activo: ROJO }, levantar(0, "catedral"), /Solo lo construye el héroe/);
rechaza(limpio, levantar(0, "molino"), /Solo se construye en Albor/);
rechaza(limpio, levantar(2, "mercado"), /solo va el Puente/);
rechaza(limpio, levantar(0, "puente"), /sobre el río/);
assert.equal(hacer(limpio, [levantar(2, "puente"), ...esperar(2)]).zonas.Valdepuente[2].edificio?.tipo, "puente");
rechaza(limpio, levantar(0, "panteon-de-las-almas"), /Catedral y Necrópolis/);
// La Necropolis la hace el villano y el heroe la toma: recien ahi puede levantar el Panteon.
let cruce = hacer(limpio, [levantar(0, "catedral"), ...esperar(19), { tipo: "entrar" }, levantar(1, "necropolis"), ...esperar(20), { tipo: "seguir" }, { tipo: "entrar" }]);
rechaza(cruce, levantar(3, "panteon-de-las-almas"), /acá: Necrópolis$/);
cruce = hacer(cruce, [{ tipo: "atacar", lugar: 1, ejercito: uno }, levantar(3, "panteon-de-las-almas"), ...esperar(3)]);
assert.equal(cruce.zonas.Valdepuente[3].edificio?.tipo, "panteon-de-las-almas");
assert.equal(IDS_EDIFICIOS.length, 36);
assert.ok(IDS_EDIFICIOS.every((id) => (partesDe(id) ?? []).every((p) => p in EDIFICIOS)));

// Una obra empezada en el 20 espera la cara rival y termina en el 42.
let tarde = hacer(dos, esperar(18));
assert.equal(tarde.turno, 20);
tarde = hacer(tarde, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado", mejora: "base" }, { tipo: "esperar" }, { tipo: "entrar" }, ...esperar(20), { tipo: "seguir" }, { tipo: "entrar" }]);
assert.deepEqual([tarde.turno, tarde.zonas.Albor[0].obra?.faltan], [41, 1]);
assert.equal(hacer(tarde, esperar(1)).zonas.Albor[0].edificio?.tipo, "mercado");

// Contra el rival: la guarnicion pelea con lo que se pago y con el bono de su edificio.
const rival = hacer(dos, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "herreria", mejora: "base" }, ...esperar(19), { tipo: "entrar" }, { tipo: "viajar", zona: "Albor" }]);
assert.deepEqual(mejoras(rival, AZUL), [{ atributo: "ataque", valor: 5, tipo: I }]);
assert.deepEqual(mejoras(rival, ROJO), []); // quien entra no recibe ninguna ventaja
assert.deepEqual(encargo(rival, cfg, 0, uno).defensor, { pr: g1, nivelTropa: 1, mejoras: [...mejoras(rival, AZUL), { atributo: "defensa", valor: cfg.defensa }] });
// Tomarlo lo conserva y cuesta otra guarnicion; destruirlo da oro y deja el lugar limpio.
const tomada = hacer(rival, [{ tipo: "atacar", lugar: 0, ejercito: uno }]);
assert.deepEqual([tomada.zonas.Albor[0].duenio, tomada.zonas.Albor[0].edificio?.tipo, mejoras(tomada, AZUL).length, rival.reinos[ROJO].pr - tomada.reinos[ROJO].pr], [ROJO, "herreria", 0, costo(I, 1) + g1]);
const saqueada = hacer(rival, [{ tipo: "atacar", lugar: 0, ejercito: uno, destruir: true }]);
assert.deepEqual([saqueada.zonas.Albor[0].duenio, saqueada.zonas.Albor[0].edificio, saqueada.reinos[ROJO].oro - rival.reinos[ROJO].oro, rival.reinos[ROJO].pr - saqueada.reinos[ROJO].pr], [null, null, cfg.botin, costo(I, 1)]);
// Si no alcanza para ocuparlo no se pelea: hay que elegir destruirlo.
const justo: Estado = { ...rival, reinos: [rival.reinos[0], { ...rival.reinos[1], pr: costo(I, 1) + g1 - 1 }] };
rechaza(justo, { tipo: "atacar", lugar: 0, ejercito: uno }, /dejar una guarnición/);
assert.equal(hacer(justo, [{ tipo: "atacar", lugar: 0, ejercito: uno, destruir: true }]).zonas.Albor[0].duenio, null);

// Una partida es su semilla y sus acciones. Aca pelea el simulador de verdad, con una carga en el medio.
const guion: Accion[] = [{ tipo: "viajar", zona: "Albor" }, { tipo: "atacar", lugar: 0, ejercito: [{ tipo: I }, { tipo: I }] }, { tipo: "construir", zona: "Albor", lugar: 0, edificio: "granero", mejora: "base" }, { tipo: "comprarPR", cantidad: 3 }, { tipo: "esperar" }, { tipo: "atacar", lugar: 1, ejercito: [{ tipo: I }, { tipo: ARQUERO }] }];
const jugar = (cortar: boolean) => guion.reduce((e, a, k) => {
  const paso = aplicar(cortar && k === 4 ? restaurar(serializar(e), cfg) : e, a, cfg);
  assert.equal(paso.error, undefined);
  return paso.estado;
}, crearPartida(cfg, "7", AZUL).estado);
assert.equal(serializar(jugar(false)), serializar(jugar(true)));

// Lo que se despliega a mano pelea igual por las acciones que en la pantalla, sin reordenar a nadie.
const aMano: Batallon[] = [{ tipo: MAGO, x: 20, y: 40 }, { tipo: I, x: 45, y: 40, comportamiento: "asalto" }];
const desplegada = armar({ ...encargo(albor, cfg, 0, aMano) })!;
assert.deepEqual([desplegada.tipo[0], desplegada.vivos[AZUL]], [MAGO, soldados(MAGO, 1) + soldados(I, 1)]);
assert.equal(armar({ ...encargo(albor, cfg, 0, [{ tipo: I, x: 120, y: 40 }]) }), null);

// Cualquier presupuesto arma una guarnicion que entra, gasta casi todo y es siempre la misma en cada lugar.
for (const bando of [AZUL, ROJO] as const) for (const pr of [1, ...cfg.goblins]) for (const nivel of [1, 5]) {
  const tropas = guarnecer(pr, nivel, "1");
  assert.deepEqual(tropas, guarnecer(pr, nivel, "1"));
  assert.ok(tropas.length >= 1 && tropas.length <= cfg.cupo);
  if (nivel === 1 && pr >= 4) assert.ok(costoEjercito(tropas.map((tipo) => ({ tipo })), 1) <= pr);
  const batalla = armar({ zona: "Albor", mapa: "1", semilla: "1", atacante: { bando, ejercito: Array(cfg.cupo).fill({ tipo: I }), nivelTropa: nivel, mejoras: [] }, defensor: { pr, nivelTropa: nivel, mejoras: [] } });
  assert.ok(batalla, `${bando} ${pr} nivel ${nivel}`);
  assert.equal(batalla.vivos[bando], cfg.cupo * soldados(I, nivel));
}
assert.equal(costoEjercito([{ tipo: I }, { tipo: MAGO }], 1), 13);
assert.equal(CONFIG.soldadosPorBloque[I], 125);
console.log("Gestión: turnos, economía, obras, conquistas y repetición, bien.");
