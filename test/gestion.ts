/** Reglas de la campania. node test/gestion.ts */
import assert from "node:assert/strict";
import { CONFIG_GESTION as cfg, IDS_EDIFICIOS, IDS_SINERGIAS, SINERGIAS, sinergiasDe, type FichaSinergia, type IdEdificio, type IdSinergia } from "../src/gestion/config.ts";
import { aplicar, claseDe, crearPartida, duenioDeZona, encargo, guarnicion, influye, ingresos, mejoras, nivelSinergia, precioObra, precioPR, restaurar, serializar, topeDe, turnosObra, VERDE, type Accion, type Estado } from "../src/gestion/partida.ts";
import { resolver } from "../src/encuentro.ts";
import { despliegueInicial } from "../src/despliegue.ts";
import { encargoFinal, partir, prepararFinal, presupuestoFinal } from "../src/gestion/final.ts";
import { armar, costo, costoEjercito, guarnecer, nivelPara, ordenar, pelear, soldados, type Batallon, type Resolver } from "../src/gestion/pelea.ts";
import { ARQUERO, AZUL, CONFIG, INFANTERIA, MAGO, ROJO, TIPOS, VERSION_MOTOR } from "../src/motor.ts";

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
  e = hacer(e, [{ tipo: "seguir" }]);
  assert.deepEqual([e.activo, e.turno, e.fase, e.reinos[primero].oro], [primero, 41, "giro", 260]);
}

// Al terminar su cara cada uno vuelve a su cuartel, tambien si su ultimo turno fue un viaje.
const base = crearPartida(cfg, "1", AZUL).estado;
let regreso = hacer(base, [{ tipo: "viajar", zona: "Umbra" }, ...esperar(18), { tipo: "viajar", zona: "Albor" }]);
assert.deepEqual([regreso.fase, regreso.reinos[AZUL].zona], ["giro", null]);
regreso = hacer(regreso, [{ tipo: "entrar" }, { tipo: "viajar", zona: "Umbra" }, ...esperar(19)]);
assert.deepEqual([regreso.fase, regreso.reinos[ROJO].zona], ["decision", null]);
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
rechaza(dos, { tipo: "atacar", lugar: 3, ejercito: [] }, /al menos/);
// Cada batalla tiene su tope de PR: contra goblins depende del lugar; contra un edificio son los PR de su guarnicion.
const rica: Estado = { ...dos, reinos: [{ ...dos.reinos[0], pr: 500 }, dos.reinos[1]] };
rechaza(rica, { tipo: "atacar", lugar: 3, ejercito: Array(7).fill(uno[0]) }, /hasta 25 PR/);
assert.equal(aplicar(rica, { tipo: "atacar", lugar: 3, ejercito: Array(6).fill(uno[0]) }, cfg, gana).error, undefined);
// Construir cuesta oro y la guarnicion. Una obra por zona, y para entrar en una hay que estar ahi.
const [g1, g2] = [1, 2].map((n) => guarnicion(cfg, "mercado", n));
assert.deepEqual([1, 5].map((n) => (["mercado", "herreria", "bastion"] as const).map((t) => guarnicion(cfg, t, n))), [[6, 9, 12], [18, 27, 36]]);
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
assert.deepEqual(mejoras(puente, ROJO, cfg).map((m) => [m.atributo, m.valor]), [["defensa", 3], ["velocidad", 3]]);
assert.equal(ingresos(puente, ROJO, cfg).oro, 15);
rechaza(puente, { tipo: "ampliar", zona: "Albor", lugar: 0, mejora: "umbral" as never }, /base o la propia/);

// El aspecto es del que mas influencia tiene; empatados, del duenio.
const conNiveles = (duenio: 0 | 1, ...por: (0 | 1)[]) => influye({ duenio, obra: null, guarnicion: 1, edificio: { tipo: "mercado", niveles: por.map((p) => ({ por: p, mejora: "base" })) } });
assert.deepEqual([conNiveles(1, 0), conNiveles(1, 0, 0, 1), conNiveles(1, 0, 1), conNiveles(0, 0, 1), conNiveles(0, 0, 1, 1)], [AZUL, AZUL, ROJO, AZUL, ROJO]);

// El primer nivel tambien elige su mejora.
const deEntrada = hacer(dos, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado", mejora: "propia" }, ...esperar(2)]);
assert.deepEqual([ingresos(deEntrada, AZUL, cfg).oro, mejoras(deEntrada, AZUL, cfg)], [cfg.renta.oro, [{ atributo: "defensa", valor: 3 }]]);

// Grupos: exclusivos de cada bando, regionales y el lugar del rio.
const rico: Estado = { ...hacer(crearPartida(cfg, "1", AZUL).estado, [{ tipo: "viajar", zona: "Valdepuente" }]) };
rico.reinos = rico.reinos.map((r) => ({ ...r, oro: 9999, pr: 9999, zona: "Valdepuente" as const })) as Estado["reinos"];
const limpio = hacer(rico, [0, 1, 2, 3].map((lugar): Accion => ({ tipo: "atacar", lugar, ejercito: uno })));
const levantar = (lugar: number, edificio: IdEdificio): Accion => ({ tipo: "construir", zona: "Valdepuente", lugar, edificio, mejora: "base" });
rechaza(limpio, levantar(0, "necropolis"), /Solo lo construye el villano/);
rechaza({ ...limpio, activo: ROJO }, levantar(0, "catedral"), /Solo lo construye el héroe/);
rechaza(limpio, levantar(0, "almacen"), /Todavía no/);
rechaza(limpio, levantar(0, "molino"), /Solo se construye en Albor/);
rechaza(limpio, levantar(2, "mercado"), /solo va el Puente/);
rechaza(limpio, levantar(0, "puente"), /sobre el río/);
assert.equal(hacer(limpio, [levantar(2, "puente"), ...esperar(2)]).zonas.Valdepuente[2].edificio?.tipo, "puente");
// Los hibridos todavia no estan en el juego, y una partida guardada que tenga uno se descarta.
assert.equal(IDS_EDIFICIOS.length, 33);
assert.throws(() => restaurar(serializar(limpio).replace('"edificio":null', '"edificio":{"tipo":"panteon-de-las-almas","niveles":[]}'), cfg), /ya no existe/);

// Una obra empezada en el 20 espera la cara rival y termina en el 42.
let tarde = hacer(dos, esperar(18));
assert.equal(tarde.turno, 20);
tarde = hacer(tarde, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "mercado", mejora: "base" }, { tipo: "esperar" }, { tipo: "entrar" }, ...esperar(20), { tipo: "seguir" }, { tipo: "entrar" }]);
assert.deepEqual([tarde.turno, tarde.zonas.Albor[0].obra?.faltan], [41, 1]);
assert.equal(hacer(tarde, esperar(1)).zonas.Albor[0].edificio?.tipo, "mercado");

// Contra el rival: la guarnicion pelea con lo que se pago y con el bono de su edificio.
const gh = guarnicion(cfg, "herreria", 1);
const rival = hacer(dos, [{ tipo: "construir", zona: "Albor", lugar: 0, edificio: "herreria", mejora: "base" }, ...esperar(19), { tipo: "entrar" }, { tipo: "viajar", zona: "Albor" }]);
assert.deepEqual(mejoras(rival, AZUL, cfg), [{ atributo: "ataque", valor: 5, tipo: I }]);
assert.deepEqual(mejoras(rival, ROJO, cfg), []); // quien entra no recibe ninguna ventaja
assert.deepEqual(encargo(rival, cfg, 0, uno).defensor, { pr: gh, nivelTropa: 1, mejoras: [...mejoras(rival, AZUL, cfg), { atributo: "defensa", valor: cfg.defensa }] });
// Tomarlo lo conserva y cuesta otra guarnicion; destruirlo da oro y deja el lugar limpio.
const tomada = hacer(rival, [{ tipo: "atacar", lugar: 0, ejercito: uno }]);
assert.deepEqual([tomada.zonas.Albor[0].duenio, tomada.zonas.Albor[0].edificio?.tipo, mejoras(tomada, AZUL, cfg).length, rival.reinos[ROJO].pr - tomada.reinos[ROJO].pr], [ROJO, "herreria", 0, costo(I, 1) + gh]);
const saqueada = hacer(rival, [{ tipo: "atacar", lugar: 0, ejercito: uno, destruir: true }]);
assert.deepEqual([saqueada.zonas.Albor[0].duenio, saqueada.zonas.Albor[0].edificio, saqueada.reinos[ROJO].oro - rival.reinos[ROJO].oro, rival.reinos[ROJO].pr - saqueada.reinos[ROJO].pr], [null, null, cfg.botin, costo(I, 1)]);
// Si no alcanza para ocuparlo no se pelea: hay que elegir destruirlo.
const justo: Estado = { ...rival, reinos: [rival.reinos[0], { ...rival.reinos[1], pr: costo(I, 1) + gh - 1 }] };
rechaza(justo, { tipo: "atacar", lugar: 0, ejercito: uno }, /dejar una guarnición/);
assert.equal(hacer(justo, [{ tipo: "atacar", lugar: 0, ejercito: uno, destruir: true }]).zonas.Albor[0].duenio, null);
// Lo que se puede mandar es lo mismo que se pago para levantarlo: quien defiende nunca tiene menos.
rechaza({ ...rival, reinos: [rival.reinos[0], { ...rival.reinos[1], pr: 500 }] }, { tipo: "atacar", lugar: 0, ejercito: [...uno, ...uno, ...uno] }, new RegExp(`hasta ${gh} PR`));
for (const id of IDS_EDIFICIOS) for (const nivel of [1, 2, 3, 4, 5]) {
  const pr = guarnicion(cfg, id, nivel);
  assert.equal(topeDe(cfg, { duenio: AZUL, obra: null, guarnicion: pr, edificio: { tipo: id, niveles: [] } }, 0), pr);
  // Con tropa de cualquier nivel siempre hay algun batallon que entra.
  for (const tropa of [1, 3, 5]) assert.ok(costo(I, nivelPara(tropa, pr)) <= pr);
}

// Sinergias. El catalogo: 71 parejas distintas, y las que no hacen nada todavia dicen por que.
const fichas = IDS_SINERGIAS.map((id): FichaSinergia => SINERGIAS[id]);
assert.equal(new Set(fichas.map((f) => [...f.partes].sort().join())).size, 71);
assert.ok(fichas.every((f) => (f.efectos.length > 0) !== (f.requiere !== undefined && f.beneficio !== undefined)));
assert.deepEqual(sinergiasDe("herreria"), ["C02", "C03", "A04", "U04", "R13"]);
const edificio = (tipo: IdEdificio, duenio: 0 | 1 = AZUL) => ({ duenio, obra: null, guarnicion: 6, edificio: { tipo, niveles: [{ por: duenio, mejora: "base" as const }] } });
const con = (zonas: Partial<Estado["zonas"]>, extra: Partial<Estado> = {}): Estado => ({ ...limpio, zonas: { ...crearPartida(cfg, "1", AZUL).estado.zonas, ...zonas }, ...extra });
const vacio = { duenio: null, obra: null, guarnicion: 0, edificio: null };
const cinco = (...tipos: IdEdificio[]) => [...tipos.map((t) => edificio(t)), ...Array(5 - tipos.length).fill(vacio)];

// Se descubre cuando termina la segunda obra, rinde desde ese turno y suma EXP al cerrar cada uno de los siguientes.
const par = con({ Albor: cinco("mercado") }, { reinos: limpio.reinos.map((r) => ({ ...r, zona: "Albor" as const })) as Estado["reinos"] });
const enObra = hacer(par, [{ tipo: "construir", zona: "Albor", lugar: 1, edificio: "granero", mejora: "base" }]);
assert.deepEqual(enObra.sinergias, {});
const hallazgo = aplicar(enObra, { tipo: "esperar" }, cfg, gana);
assert.deepEqual(hallazgo.eventos.filter((e) => e.tipo === "sinergia"), [{ tipo: "sinergia", bando: AZUL, zona: "Albor", id: "C01", nivel: 1 }]);
assert.deepEqual(hallazgo.estado.sinergias, { C01: 0 });
assert.equal(hallazgo.estado.reinos[AZUL].oro - enObra.reinos[AZUL].oro, cfg.renta.oro + 5 + 3);
assert.deepEqual(hacer(hallazgo.estado, esperar(2)).sinergias, { C01: 2 });
// Cada zona suma por su cuenta, el nivel multiplica el efecto y subir avisa.
const doble = con({ Albor: cinco("mercado", "granero"), Umbra: cinco("granero", "mercado") }, { sinergias: { C01: cfg.experiencia[1] - 1 } });
const subio = aplicar(doble, { tipo: "esperar" }, cfg, gana);
assert.equal(subio.estado.sinergias.C01, cfg.experiencia[1] + 1);
assert.deepEqual(subio.eventos.flatMap((e) => (e.tipo === "sinergia" ? [[e.id, e.nivel]] : [])), [["C01", 2]]);
assert.equal(ingresos(subio.estado, AZUL, cfg).oro - ingresos(doble, AZUL, cfg).oro, 6);
assert.deepEqual(cfg.experiencia.map((n) => nivelSinergia(n, cfg)), [1, 2, 3, 4, 5]);
// El inactivo no suma EXP, pero sus sinergias siguen peleando. Perder una parte apaga el aporte y no borra lo aprendido.
const ajena = { ...subio.estado, activo: ROJO, primero: ROJO } as Estado;
assert.equal(hacer(ajena, esperar(1)).sinergias.C01, subio.estado.sinergias.C01);
const rota = hacer(subio.estado, [{ tipo: "demoler", zona: "Umbra", lugar: 0 }, ...esperar(1)]);
assert.deepEqual([rota.sinergias.C01, ingresos(rota, AZUL, cfg).oro], [cfg.experiencia[1] + 2, cfg.renta.oro + 5 + 5 + 6]);
// Tomar un edificio tambien completa una pareja, incluso cruzada. Lo sabido vale para los dos y no se vuelve a anunciar.
const cruce = con({ Valdepuente: [edificio("bastion"), edificio("fundicion-infernal", ROJO), vacio, vacio, vacio] });
const tomo = aplicar(cruce, { tipo: "atacar", lugar: 1, ejercito: uno }, cfg, gana);
assert.deepEqual(tomo.eventos.map((e) => e.tipo), ["batalla", "recompensa", "sinergia"]);
assert.ok(mejoras(tomo.estado, AZUL, cfg).some((m) => m.atributo === "espinas" && m.valor === 4));
assert.deepEqual(aplicar({ ...cruce, sinergias: { X02: 9 } }, { tipo: "atacar", lugar: 1, ejercito: uno }, cfg, gana).eventos.map((e) => e.tipo), ["batalla", "recompensa"]);
// Otra era del mismo mundo la recuerda, y una partida de antes de las sinergias descubre lo que ya tenia.
assert.deepEqual(crearPartida(cfg, "2", ROJO, tomo.estado).estado.sinergias, { X02: 0 });
const { sinergias: _, ...vieja } = doble;
assert.deepEqual(Object.keys(hacer(restaurar(JSON.stringify(vieja), cfg), [{ tipo: "comprarPR", cantidad: 1 }]).sinergias), ["C01"]);
// Si depende de una tecnologia, los edificios solos no alcanzan: ni se anuncia ni suma. Lo anotado antes de tiempo se olvida.
const sinTecnologia = con({ Umbra: cinco("gremio-de-espias", "torre", "laboratorio", "biblioteca") });
const nada = aplicar(sinTecnologia, { tipo: "esperar" }, cfg, gana);
assert.deepEqual([nada.eventos.filter((e) => e.tipo === "sinergia"), nada.estado.sinergias], [[], {}]);
assert.deepEqual(restaurar(serializar({ ...sinTecnologia, sinergias: { C08: 12, C01: 3 } }), cfg).sinergias, { C01: 3 });
// Las que cambian reglas: precios, ritmo, guarnicion, botin y PR que vuelven. A nivel 5.
const experta = (id: IdSinergia, lugar = 0): Estado => con({ Valdepuente: SINERGIAS[id].partes.map((t) => edificio(t)).concat([vacio, vacio, vacio] as never[]).map((l, k) => (k === 3 ? { duenio: VERDE, obra: null, guarnicion: 8, edificio: null } : l)) }, { sinergias: { [id]: cfg.experiencia[4] }, activo: lugar ? ROJO : AZUL });
assert.deepEqual([precioObra(experta("R05"), cfg, "catedral", 1), precioObra(experta("C11"), cfg, "catedral", 2), precioPR(experta("R04"), cfg, 5)], [30, 60, 15]);
assert.deepEqual([turnosObra(experta("C10"), cfg, "catedral"), turnosObra(experta("C10"), cfg, "mercado"), turnosObra(limpio, cfg, "catedral")], [2, 1, 3]);
const defensor = (id: IdSinergia) => encargo(experta(id, 1), cfg, 0, uno).defensor.mejoras;
assert.equal(defensor("A03").find((m) => m.atributo === "defensa" && m.tipo === undefined)?.valor, 6 + cfg.defensa + 25);
assert.equal(defensor("U13").find((m) => m.atributo === "ataque")?.valor, 25);
const cobra = (id: IdSinergia, bajas = { propias: 4, rivales: 8 }) => {
  const e = experta(id);
  const paso = aplicar(e, { tipo: "atacar", lugar: 3, ejercito: uno }, cfg, () => ({ gana: true, segundos: 1, bajas }));
  return [paso.estado.reinos[AZUL].pr - e.reinos[AZUL].pr + costo(I, 1), paso.estado.reinos[AZUL].oro - e.reinos[AZUL].oro];
};
assert.deepEqual([cobra("A01"), cobra("U01"), cobra("U12"), cobra("C01")], [[2, 0], [4, 0], [0, 10], [0, 0]]);
// El simulador cuenta las bajas en PR.
const choque = pelear({ ...encargo(limpio, cfg, 4, [{ tipo: I }]) });
assert.ok("bajas" in choque && choque.bajas!.propias >= 0 && choque.bajas!.propias <= costo(I, 1) + 1 && choque.bajas!.rivales >= 0);

// La batalla final: los dos ejercitos entran en la accion y la era queda guardada con su memoria.
const vuelta = hacer(rota, [...esperar(20 - ((rota.turno - 1) % 20)), { tipo: "entrar" }, ...esperar(20)]);
assert.equal(vuelta.fase, "decision");
const listos: Estado = { ...vuelta, reinos: [{ ...vuelta.reinos[0], pr: 260, nivelTropa: 2 }, { ...vuelta.reinos[1], pr: 30, nivelTropa: 1 }] };
assert.deepEqual([presupuestoFinal(listos, cfg, AZUL), presupuestoFinal(listos, cfg, ROJO)], [100, 30]);
rechaza(listos, { tipo: "final", jugador: AZUL, ejercitos: [Array(15).fill(uno[0]), uno] }, /hasta 100 PR/);
rechaza(listos, { tipo: "final", jugador: AZUL, ejercitos: [uno, Array(8).fill(uno[0])] }, /hasta 30 PR/);
rechaza(listos, { tipo: "final", jugador: AZUL, ejercitos: [uno, []] }, /necesitan/);
rechaza(listos, { tipo: "era", semilla: "9", primero: AZUL }, /fase/);
const cierre = hacer(listos, [{ tipo: "final", jugador: ROJO, ejercitos: [uno, uno] }]); // el jugador rojo gana
assert.deepEqual([cierre.fase, cierre.eras.length, cierre.eras[0].vencedor, cierre.eras[0].final.motor], ["fin", 1, ROJO, VERSION_MOTOR]);
assert.deepEqual(cierre.eras[0].reinos.map((r) => [r.pr, r.nivelTropa]), [[260, 2], [30, 1]]);
assert.ok(cierre.eras[0].hechos.some((e) => e.tipo === "demolicion" && e.edificio === "granero" && e.turno === subio.estado.turno));
assert.equal(hacer(listos, [{ tipo: "final", jugador: AZUL, ejercitos: [uno, uno] }], pierde).eras[0].vencedor, ROJO);
const otra = hacer(restaurar(serializar(cierre), cfg), [{ tipo: "era", semilla: "9", primero: ROJO }]);
assert.deepEqual([otra.turno, otra.activo, otra.semilla, otra.eras.length, otra.hechos, otra.sinergias], [1, ROJO, "9", 1, [], cierre.sinergias]);
assert.ok(Object.values(otra.zonas).flat().every((l) => l.duenio === VERDE && !l.edificio));
// Ruinas: una por zona que haya tenido edificios, en su mismo lugar y con todos sus niveles. Cuentan los que se perdieron.
const era = (semilla: string, desde = cierre) => hacer(desde, [{ tipo: "era", semilla, primero: AZUL }]);
const quedan = (e: Estado) => Object.entries(e.zonas).flatMap(([z, ls]) => ls.flatMap((l, k) => (l.ruina ? [`${z} ${k} ${l.ruina.tipo}`] : [])));
const sorteos = new Set(["1", "2", "3", "4", "5", "6", "7", "8", "9"].flatMap((x) => quedan(era(x))));
assert.deepEqual([...sorteos].sort(), ["Albor 0 mercado", "Albor 1 granero", "Umbra 0 granero", "Umbra 1 mercado"]); // el granero de Umbra se habia demolido
assert.deepEqual(quedan(era("1")), quedan(era("1")));
const alta = { tipo: "bastion" as const, niveles: ([AZUL, AZUL, ROJO] as (0 | 1)[]).map((por) => ({ por, mejora: "propia" as const })) };
const heredera = era("1", { ...cierre, zonas: { ...crearPartida(cfg, "1", AZUL).estado.zonas, Umbra: [vacio, vacio, { ...vacio, duenio: AZUL, edificio: alta }, vacio, vacio] }, restos: [] });
assert.deepEqual([quedan(heredera), heredera.zonas.Umbra[2].duenio, heredera.zonas.Umbra[2].guarnicion], [["Umbra 2 bastion"], VERDE, cfg.goblins[2]]);
// Primero se echa a los goblins; la reconstruye cualquiera, aca el villano un Bastion, y vuelve entera.
const alla: Estado = { ...heredera, activo: ROJO, primero: ROJO, reinos: heredera.reinos.map(() => ({ oro: 500, pr: 100, zona: "Umbra", nivelTropa: 1 })) as unknown as Estado["reinos"] };
rechaza(alla, { tipo: "reconstruir", zona: "Umbra", lugar: 2 }, /limpio/);
const libre = hacer(alla, [{ tipo: "atacar", lugar: 2, ejercito: uno }]);
assert.deepEqual([libre.zonas.Umbra[2].duenio, libre.zonas.Umbra[2].ruina], [null, alta]);
rechaza(libre, { tipo: "reconstruir", zona: "Umbra", lugar: 1 }, /no hay una ruina/);
const rehecha = hacer(libre, [{ tipo: "reconstruir", zona: "Umbra", lugar: 2 }]);
assert.deepEqual([libre.reinos[ROJO].oro - rehecha.reinos[ROJO].oro, libre.reinos[ROJO].pr - rehecha.reinos[ROJO].pr], [(35 * (1 + 2 + 3)) / 2, guarnicion(cfg, "bastion", 3)]);
const enPie = hacer(rehecha, esperar(3));
assert.deepEqual([enPie.zonas.Umbra[2].edificio, enPie.zonas.Umbra[2].ruina, enPie.hechos.at(-1)], [alta, undefined, { turno: 4, tipo: "obra", bando: ROJO, zona: "Umbra", lugar: 2, edificio: "bastion", nivel: 3, reconstruido: true }]);
// Levantar otra cosa encima la pierde.
assert.equal(hacer(libre, [{ tipo: "construir", zona: "Umbra", lugar: 2, edificio: "torre", mejora: "base" }]).zonas.Umbra[2].ruina, undefined);
assert.equal(hacer(cierre, [{ tipo: "terminar" }]).fase, "mundo");
// Los hechos dicen que edificio estaba en juego y en que turno.
assert.deepEqual(tomo.estado.hechos.slice(-2).map((e) => [e.tipo, e.turno, "edificio" in e && e.edificio]), [["batalla", cruce.turno, "fundicion-infernal"], ["sinergia", cruce.turno, false]]);
// Un plan de batallones completos se parte en los del nivel que haya, con cualquier presupuesto y de los dos lados.
const plan = despliegueInicial(CONFIG);
for (const bando of [AZUL, ROJO] as const) for (const pr of [6, 20, 55, 100]) for (const nivel of [1, 2, 3, 5]) {
  const partes = partir(plan[bando], bando, nivel, pr);
  const gasto = costoEjercito(partes, nivel);
  const barata = Math.min(...TIPOS.map((t) => costo(t, nivel)));
  assert.ok(gasto <= pr && pr - gasto < barata, `${bando} ${pr} PR nivel ${nivel}: gasta ${gasto}`);
  if (partes.length) assert.ok(ordenar(bando, partes, nivel), "tiene que entrar en su sector");
}
// La IA repite su decision, y sin ordenes desbloqueadas no usa ninguna.
const suyos = resolver(prepararFinal(listos, cfg, ROJO));
assert.deepEqual(suyos, resolver(prepararFinal(listos, cfg, ROJO)));
assert.ok(suyos.every((b) => !b.ruta && b.comportamiento === "asalto") && costoEjercito(suyos, 1) <= 30);
assert.ok(armar(encargoFinal(listos, cfg, AZUL, [uno, suyos])));
// Sin PR todavia pelea un batallon.
const pobre: Estado = { ...listos, reinos: [listos.reinos[0], { ...listos.reinos[1], pr: 0 }] };
assert.equal(presupuestoFinal(pobre, cfg, ROJO), costo(I, 1));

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
  assert.ok(tropas.length >= 1);
  if (nivel === 1 && pr >= 4) assert.ok(costoEjercito(tropas.map((tipo) => ({ tipo })), 1) <= pr);
  const batalla = armar({ zona: "Albor", mapa: "1", semilla: "1", atacante: { bando, ejercito: Array(6).fill({ tipo: I }), nivelTropa: nivel, mejoras: [] }, defensor: { pr, nivelTropa: nivel, mejoras: [] } });
  assert.ok(batalla, `${bando} ${pr} nivel ${nivel}`);
  assert.equal(batalla.vivos[bando], 6 * soldados(I, nivel));
}
assert.equal(costoEjercito([{ tipo: I }, { tipo: MAGO }], 1), 13);
assert.equal(CONFIG.soldadosPorBloque[I], 125);
console.log("Gestión: turnos, economía, obras, conquistas y repetición, bien.");
