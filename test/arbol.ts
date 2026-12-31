/** Arbol tecnologico. node test/arbol.ts */
import assert from "node:assert/strict";
import { ajena, CAMINOS, centro, estadoDe, estadoDelCamino, hexDe, horizonte, marcar, nodoDe, plantar, proximo, seAmplio, type Arbol } from "../src/arbol/arbol.ts";
import { bonusDe } from "../src/arbol/bonus.ts";
import { traducir } from "../src/gestion/bonus.ts";
import { cumple, cumpleTodo, nombradas, valoresDe, type Valores } from "../src/arbol/condiciones.ts";
import { condicionesDe } from "../src/gestion/condiciones.ts";
import { CON_DATOS, HORIZONTE, ISLAS, NODOS } from "../src/arbol/nodos.ts";
import { CONFIG_GESTION as cfg } from "../src/gestion/config.ts";
import { aplicar, crearPartida, encargo, grandeza, ingresos, mejoras, nivelTropa, precioPR, turnosObra, restaurar, serializar } from "../src/gestion/partida.ts";
import { AZUL, ROJO } from "../src/motor.ts";

// El catalogo: ids unicos, todo sale de algo que existe y las seis islas tienen las cuatro ramas.
assert.equal(new Set(NODOS.map((n) => n.id)).size, NODOS.length);
assert.ok(NODOS.every((n) => n.desde.every(nodoDe)));
for (const isla of ISLAS) assert.equal(new Set(NODOS.filter((n) => n.isla === isla).map((n) => n.rama)).size, 4, isla);

// En la grilla nadie se pisa. Un nodo grande se reserva los seis hexagonos de alrededor.
const pasos = ([q, r]: [number, number], [p, s]: [number, number]) => Math.max(Math.abs(q - p), Math.abs(r - s), Math.abs(q + r - p - s));
for (const [i, a] of NODOS.entries()) for (const b of NODOS.slice(i + 1)) {
  const minimo = a.tamanio === "grande" || b.tamanio === "grande" ? 2 : 1;
  assert.ok(pasos(hexDe(a), hexDe(b)) >= minimo, `${a.id} y ${b.id}`);
}
// Los caminos son rectos sobre la grilla y no pasan por encima de otro nodo ni se cruzan entre si.
const punto = (c: (typeof CAMINOS)[number]) => [c.desde ? centro(hexDe(c.desde)) : ([0, 0] as [number, number]), centro(hexDe(c.hasta))] as const;
const lado = (a: readonly number[], b: readonly number[], c: readonly number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
for (const [i, c] of CAMINOS.entries()) {
  const [a, b] = punto(c);
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const giro = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI / 30;
  assert.ok(Math.abs(giro - Math.round(giro)) < 1e-6, `${c.hasta.id} no esta alineado`);
  for (const n of NODOS) if (n !== c.desde && n !== c.hasta) {
    const p = centro(hexDe(n));
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / largo ** 2));
    assert.ok(Math.hypot(a[0] + t * (b[0] - a[0]) - p[0], a[1] + t * (b[1] - a[1]) - p[1]) > 0.85, `el camino a ${c.hasta.id} pisa ${n.id}`);
  }
  for (const d of CAMINOS.slice(i + 1)) {
    const [e, f] = punto(d);
    assert.ok(!(lado(a, b, e) * lado(a, b, f) < -1e-9 && lado(e, f, a) * lado(e, f, b) < -1e-9), `se cruzan ${c.hasta.id} y ${d.hasta.id}`);
  }
}

// Se avanza desde la moneda. La rama del rival se ve, y la convergencia aparece recien al unir las dos.
// Estas pruebas miran los caminos: todas las condiciones estan cumplidas de sobra.
const TODO: Valores = Object.fromEntries([HORIZONTE.de, ...NODOS.flatMap((n) => [...(n.pide ?? []), ...(n.revela ?? [])].flatMap(nombradas))].map((id) => [id, 1e6]));
const ver = (a: Arbol, id: string, b: 0 | 1 = AZUL, v = TODO) => estadoDe(a, b, nodoDe(id)!, v);
const sumar = (a: Arbol, ids: string[], b: 0 | 1 = AZUL) => ids.reduce((x, id) => {
  const r = marcar(x, b, id, true, TODO);
  assert.ok(r, id);
  return r;
}, a);
const Q = (n: string) => `quimica/${n}`;
const cero = plantar();
assert.deepEqual([ver(cero, Q("estudios")), ver(cero, Q("medicina")), ver(cero, Q("toxinas")), ver(cero, Q("dosis-justa"))], ["disponible", "visible", "visible", "oculto"]);
assert.deepEqual([ajena(nodoDe(Q("toxinas"))!, AZUL), ajena(nodoDe(Q("toxinas"))!, ROJO), ajena(nodoDe(Q("dosis-justa"))!, AZUL)], [true, false, false]);
assert.equal(marcar(cero, AZUL, Q("antidotos"), true, TODO), null);
const media = sumar(cero, ["estudios", "medicina", "antidotos", "unguentos", "toxinas", "heridas-abiertas"].map(Q));
assert.deepEqual([ver(media, Q("dosis-justa")), media.vistos], ["oculto", []]);
const unida = sumar(media, [Q("acidos")]);
assert.deepEqual([ver(unida, Q("dosis-justa")), ver(unida, Q("archivo-prohibido")), unida.vistos], ["disponible", "oculto", [Q("dosis-justa")]]);
// Los colores: marron sin conectar, el de la rama al conectar y blanco en la convergencia.
const tinta = (a: Arbol, id: string, desde?: string, b: 0 | 1 = AZUL) => estadoDelCamino(a, b, CAMINOS.find((c) => c.hasta.id === id && (!desde || c.desde?.id === desde))!, TODO);
const total = sumar(unida, [Q("dosis-justa")]);
assert.deepEqual([tinta(total, Q("estudios")).color, tinta(total, Q("medicina")).color, tinta(total, Q("toxinas")).color, tinta(total, Q("dosis-justa"), Q("unguentos")).color, tinta(total, Q("ultimo-aliento")).color], ["astral", "astral", "umbral", "convergencia", null]);
assert.equal(tinta(cero, Q("dosis-justa"), Q("unguentos")).visible, "oculto");
// Cada bando tiene lo suyo. Sacar un nodo arrastra lo que dependia de el, y lo descubierto queda en silueta.
assert.equal(ver(total, Q("estudios"), ROJO), "disponible");
const cortada = marcar(total, AZUL, Q("medicina"), false, TODO)!;
assert.deepEqual([cortada.sabe[AZUL], ver(cortada, Q("dosis-justa"))], [["estudios", "toxinas", "heridas-abiertas", "acidos"].map(Q), "silueta"]);

// En la partida: se guarda, se reinicia en la era siguiente y el jugador recuerda la convergencia.
let estado = { ...crearPartida(cfg, "1", AZUL).estado, arbol: unida };
const paso = aplicar(estado, { tipo: "marcar", bando: AZUL, nodo: Q("dosis-justa"), si: true, valores: TODO }, cfg);
assert.equal(paso.error, undefined);
assert.match(aplicar(estado, { tipo: "marcar", bando: AZUL, nodo: "nada", si: true }, cfg).error!, /no existe/);
estado = restaurar(serializar(paso.estado), cfg);
assert.deepEqual(estado.arbol, paso.estado.arbol);
const otra = aplicar({ ...estado, fase: "fin" }, { tipo: "era", semilla: "2", primero: ROJO }, cfg).estado;
assert.deepEqual([otra.arbol.sabe, ver(otra.arbol, Q("dosis-justa")), ver(otra.arbol, Q("archivo-prohibido"))], [[[], []], "silueta", "silueta"]);
const { arbol: _, ...vieja } = estado;
assert.deepEqual(restaurar(JSON.stringify(vieja), cfg).arbol, plantar());

// Condiciones. Lo que piden los nodos existe y se puede alcanzar, y nada cuelga de un nodo que puede no estar.
const nueva = crearPartida(cfg, "1", AZUL).estado;
const lista = condicionesDe(nueva, AZUL, cfg);
assert.equal(new Set(lista.map((c) => c.id)).size, lista.length);
for (const id of CON_DATOS) assert.ok(nodoDe(id), id);
for (const n of NODOS) for (const r of [...(n.pide ?? []), ...(n.revela ?? [])]) for (const id of nombradas(r)) {
  const c = lista.find((x) => x.id === id);
  assert.ok(c, `${n.id} pide ${id}, que no existe`);
  if ("de" in r) assert.ok((r.min ?? 1) <= (c.max ?? Infinity), `${n.id} pide de mas en ${id}`);
}
for (const n of NODOS) if (n.revela) assert.ok(!NODOS.some((x) => x.desde.includes(n.id)), `algo cuelga de ${n.id}`);
// Se juntan con "y", y con "o" adentro de alguno.
const forja = nodoDe("guerra/forja-de-armas")!;
const forjas: Valores[] = [{}, { "edificio/herreria": 1 }, { "edificio/forja-volcanica": 2 }];
assert.deepEqual(forjas.map((v) => cumpleTodo(forja.pide, v)), [false, true, true]);
assert.deepEqual([cumple({ de: "x", min: 3 }, { x: 2 }), cumple({ de: "x", min: 3 }, { x: 3 }), cumple({ de: "x" }, {})], [false, true, false]);

// Llegar no alcanza: sin la herreria queda trabado. Perderla despues no quita lo aprendido.
const guerra = sumar(plantar(), ["guerra/tropa-veterana"]);
assert.deepEqual([ver(guerra, forja.id, ROJO, {}), ver(guerra, forja.id, AZUL, {}), marcar(guerra, AZUL, forja.id, true, {})], ["visible", "trabado", null]);
assert.equal(ver(marcar(guerra, AZUL, forja.id, true, { "edificio/herreria": 1 })!, forja.id, AZUL, {}), "investigado");

// Un acontecimiento hace aparecer un nodo, y se recuerda. Probar numeros en el arbol no lo deja anotado.
const LEJOS: Valores = { [HORIZONTE.de]: 1e6 };
const secreta = "inteligencia/sabotaje";
assert.deepEqual([ver(plantar(), secreta, AZUL, LEJOS), ver(plantar(), secreta, AZUL, { ...LEJOS, perdidos: 1 }), ver(plantar([secreta]), secreta, AZUL, LEJOS), ver(plantar(), secreta, AZUL, { perdidos: 1 })], ["oculto", "visible", "visible", "niebla"]);
assert.deepEqual(marcar(plantar(), AZUL, "inteligencia/informantes", true, { perdidos: 1 })!.vistos, []);

// Desde la partida: un edificio cuenta por su nivel mas alto y solo para su duenio.
const conHerreria = structuredClone(nueva);
Object.assign(conHerreria.zonas.Valdepuente[0], { duenio: AZUL, edificio: { tipo: "herreria", niveles: ["astral", "astral"] }, guarnicion: 0 });
const v = [AZUL, ROJO].map((b) => valoresDe(condicionesDe(conHerreria, b as 0 | 1, cfg)));
assert.deepEqual(v.map((x) => x["edificio/herreria"]), [2, 0]);
assert.ok(v[0].grandeza > v[1].grandeza && v[0]["grandeza-conjunta"] === v[0].grandeza + v[1].grandeza);
// Perder un edificio en el mapa revela el sabotaje, y la Grandeza guarda su maximo.
conHerreria.hechos.push({ turno: 1, tipo: "batalla", bando: ROJO, zona: "Valdepuente", lugar: 0, contra: AZUL, defensa: 0, gasto: 1, gana: true, segundos: 1, destruye: true, recupera: 0, botin: 0 });
conHerreria.reinos[AZUL].zona = "Valdepuente";
conHerreria.grandeza = [1e3, 0]; // que la niebla no tape la isla
const despues = aplicar(conHerreria, { tipo: "esperar" }, cfg);
assert.equal(despues.error, undefined);
assert.ok(despues.eventos.some((e) => e.tipo === "revelacion" && e.nodo === secreta) && despues.estado.arbol.vistos.includes(secreta));
assert.ok(despues.estado.grandeza[AZUL] >= v[0].grandeza);
const { grandeza: _g, ...sinGrandeza } = despues.estado;
assert.deepEqual(restaurar(JSON.stringify(sinGrandeza), cfg).grandeza, [AZUL, ROJO].map((b) => grandeza(despues.estado, b as 0 | 1, cfg)));

// El horizonte: crece parejo, tapa lo que esta afuera aunque se haya llegado, y nunca lo ya investigado.
const con = (n: number): Valores => ({ ...TODO, [HORIZONTE.de]: n });
assert.equal(horizonte(con(HORIZONTE.cada)) - horizonte(con(0)), HORIZONTE.crece);
assert.deepEqual(["estudios", "medicina", "antidotos"].map((n) => ver(cero, Q(n), AZUL, con(0))), ["disponible", "visible", "niebla"]);
const cerca = sumar(cero, [Q("estudios"), Q("medicina")]);
assert.equal(marcar(cerca, AZUL, Q("antidotos"), true, con(0)), null);
const hace = proximo(cerca, AZUL, con(0))!;
assert.deepEqual([ver(cerca, Q("antidotos"), AZUL, con(hace - 1)), ver(cerca, Q("antidotos"), AZUL, con(hace)), ver(total, Q("dosis-justa"), AZUL, con(0))], ["niebla", "disponible", "investigado"]);
assert.deepEqual([seAmplio(cerca, AZUL, con(0), con(hace - 1)), seAmplio(cerca, AZUL, con(0), con(hace)), seAmplio(cerca, AZUL, con(hace), con(0)), proximo(cerca, AZUL, TODO)], [false, true, false, null]);
// Se ve salir el camino, no el que sigue mas adentro, y una convergencia sin descubrir no se delata.
const camino = (a: Arbol, id: string) => estadoDelCamino(a, AZUL, CAMINOS.find((c) => c.hasta.id === Q(id))!, con(0)).visible;
assert.deepEqual([camino(cero, "antidotos"), camino(cero, "unguentos"), camino(cero, "dosis-justa")], ["niebla", "oculto", "oculto"]);
// En la partida lo amplian los dos: el villano dejo la niebla casi al limite y una obra del heroe la corre. Se avisa una sola vez.
const obra = structuredClone(conHerreria);
obra.zonas.Valdepuente[0].edificio!.niveles.pop();
obra.grandeza = [0, hace - 1 - grandeza(obra, AZUL, cfg)];
Object.assign(obra.zonas.Valdepuente[0], { obra: { tipo: "herreria", nivel: { por: AZUL, mejora: "x" }, faltan: 1 } });
const cruza = aplicar(obra, { tipo: "esperar" }, cfg);
const avisos = (p: typeof cruza) => p.eventos.flatMap((e) => (e.tipo === "horizonte" ? [e.ahora] : []));
assert.deepEqual([avisos(cruza).length, avisos(cruza)[0] >= hace, avisos(aplicar(cruza.estado, { tipo: "esperar" }, cfg)).length], [1, true, 0]);

// Los bonus: alguien entiende cada uno, y lo que multiplica existe.
for (const n of NODOS) for (const b of n.da ?? []) {
  assert.ok(traducir(b), `${n.id} da ${b.id}, que nadie entiende`);
  assert.ok(!b.por || lista.some((c) => c.id === b.por), `${n.id} se multiplica por ${b.por}`);
}
assert.equal(traducir({ id: "combate/nada", valor: 1 }), null);
const sabiendo = (...ids: string[]) => ({ ...plantar(), sabe: [ids, []] as [string[], string[]] });
assert.deepEqual(bonusDe(sabiendo("economia/comercio", "economia/caminos-reales", "tactica/senales-de-ruta", "tactica/rutas-encadenadas"), AZUL, () => ({ regiones: 3 })), [{ id: "oro", valor: 5 }, { id: "combate/ruta", valor: 2 }]);
assert.deepEqual(bonusDe(sabiendo("economia/caminos-reales"), AZUL, () => ({ regiones: 0 })), []);
// En la campania rinden como los de un edificio, solo para quien investigo y sin sumar Grandeza.
const sabia = { ...structuredClone(conHerreria), arbol: sabiendo("economia/comercio", "economia/trabajo-forzado", "economia/mercado-gris", "guerra/tropa-veterana", "guerra/forja-de-armas", "tactica/caceria") };
const LADOS = [AZUL, ROJO] as const;
assert.deepEqual(LADOS.map((b) => ingresos(sabia, b, cfg).oro - ingresos(conHerreria, b, cfg).oro), [2, 0]);
assert.deepEqual(LADOS.map((b) => nivelTropa(sabia, b, cfg)), [2, 1]);
assert.deepEqual([precioPR(sabia, cfg, 10), turnosObra(sabia, cfg, "herreria"), turnosObra(sabia, cfg, "granero")], [Math.ceil(10 * cfg.precioPR * 0.75), turnosObra(conHerreria, cfg, "herreria") - 1, 1]);
assert.equal(grandeza(sabia, AZUL, cfg), grandeza(conHerreria, AZUL, cfg));
// Y al combate llegan en la lista de siempre, sumados con los de los edificios.
const van = encargo(sabia, cfg, 1, []).atacante.mejoras;
const [conArbol, sinArbol] = [van, mejoras(conHerreria, AZUL, cfg)].map((ms) => ms.find((m) => m.atributo === "ataque" && m.tipo === 0)?.valor ?? 0);
assert.equal(conArbol - sinArbol, 4);
assert.ok(van.some((m) => m.atributo === "caceria"));
// Dos obras a la vez en la misma region.
const obrero = structuredClone(nueva);
obrero.reinos[AZUL] = { ...obrero.reinos[AZUL], zona: "Albor", oro: 500, pr: 500 };
for (const l of obrero.zonas.Albor) Object.assign(l, { duenio: null, guarnicion: 0 });
const obras = (e: typeof obrero) => [0, 1, 2].reduce((x, lugar) => aplicar(x, { tipo: "construir", zona: "Albor", lugar, edificio: "granero", mejora: "base" }, cfg).estado, e).zonas.Albor.filter((l) => l.obra).length;
assert.deepEqual([obras(obrero), obras({ ...obrero, arbol: sabiendo("economia/administracion") })], [1, 2]);
console.log(`Bonus: ${NODOS.filter((n) => n.da).length} nodos ya hacen algo, bien.`);
console.log(`Condiciones: ${lista.length}, bien.`);
console.log(`Árbol: ${NODOS.length} nodos y ${CAMINOS.length} caminos, sin cruces, bien.`);
