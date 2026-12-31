/** Arbol tecnologico. node test/arbol.ts */
import assert from "node:assert/strict";
import { ajena, CAMINOS, centro, estadoDe, estadoDelCamino, hexDe, marcar, nodoDe, plantar, type Arbol } from "../src/arbol/arbol.ts";
import { ISLAS, NODOS } from "../src/arbol/nodos.ts";
import { CONFIG_GESTION as cfg } from "../src/gestion/config.ts";
import { aplicar, crearPartida, restaurar, serializar } from "../src/gestion/partida.ts";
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
const ver = (a: Arbol, id: string, b: 0 | 1 = AZUL) => estadoDe(a, b, nodoDe(id)!);
const sumar = (a: Arbol, ids: string[], b: 0 | 1 = AZUL) => ids.reduce((x, id) => {
  const r = marcar(x, b, id, true);
  assert.ok(r, id);
  return r;
}, a);
const Q = (n: string) => `quimica/${n}`;
const cero = plantar();
assert.deepEqual([ver(cero, Q("estudios")), ver(cero, Q("medicina")), ver(cero, Q("toxinas")), ver(cero, Q("dosis-justa"))], ["disponible", "visible", "visible", "oculto"]);
assert.deepEqual([ajena(nodoDe(Q("toxinas"))!, AZUL), ajena(nodoDe(Q("toxinas"))!, ROJO), ajena(nodoDe(Q("dosis-justa"))!, AZUL)], [true, false, false]);
assert.equal(marcar(cero, AZUL, Q("antidotos"), true), null);
const media = sumar(cero, ["estudios", "medicina", "antidotos", "unguentos", "toxinas", "heridas-abiertas"].map(Q));
assert.deepEqual([ver(media, Q("dosis-justa")), media.vistos], ["oculto", []]);
const unida = sumar(media, [Q("acidos")]);
assert.deepEqual([ver(unida, Q("dosis-justa")), ver(unida, Q("archivo-prohibido")), unida.vistos], ["disponible", "oculto", [Q("dosis-justa")]]);
// Los colores: marron sin conectar, el de la rama al conectar y blanco en la convergencia.
const tinta = (a: Arbol, id: string, desde?: string, b: 0 | 1 = AZUL) => estadoDelCamino(a, b, CAMINOS.find((c) => c.hasta.id === id && (!desde || c.desde?.id === desde))!);
const total = sumar(unida, [Q("dosis-justa")]);
assert.deepEqual([tinta(total, Q("estudios")).color, tinta(total, Q("medicina")).color, tinta(total, Q("toxinas")).color, tinta(total, Q("dosis-justa"), Q("unguentos")).color, tinta(total, Q("ultimo-aliento")).color], ["astral", "astral", "umbral", "convergencia", null]);
assert.equal(tinta(cero, Q("dosis-justa"), Q("unguentos")).visible, "oculto");
// Cada bando tiene lo suyo. Sacar un nodo arrastra lo que dependia de el, y lo descubierto queda en silueta.
assert.equal(ver(total, Q("estudios"), ROJO), "disponible");
const cortada = marcar(total, AZUL, Q("medicina"), false)!;
assert.deepEqual([cortada.sabe[AZUL], ver(cortada, Q("dosis-justa"))], [["estudios", "toxinas", "heridas-abiertas", "acidos"].map(Q), "silueta"]);

// En la partida: se guarda, se reinicia en la era siguiente y el jugador recuerda la convergencia.
let estado = { ...crearPartida(cfg, "1", AZUL).estado, arbol: unida };
const paso = aplicar(estado, { tipo: "marcar", bando: AZUL, nodo: Q("dosis-justa"), si: true }, cfg);
assert.equal(paso.error, undefined);
assert.match(aplicar(estado, { tipo: "marcar", bando: AZUL, nodo: "nada", si: true }, cfg).error!, /no existe/);
estado = restaurar(serializar(paso.estado), cfg);
assert.deepEqual(estado.arbol, paso.estado.arbol);
const otra = aplicar({ ...estado, fase: "fin" }, { tipo: "era", semilla: "2", primero: ROJO }, cfg).estado;
assert.deepEqual([otra.arbol.sabe, ver(otra.arbol, Q("dosis-justa")), ver(otra.arbol, Q("archivo-prohibido"))], [[[], []], "silueta", "silueta"]);
const { arbol: _, ...vieja } = estado;
assert.deepEqual(restaurar(JSON.stringify(vieja), cfg).arbol, plantar());
console.log(`Árbol: ${NODOS.length} nodos y ${CAMINOS.length} caminos, sin cruces, bien.`);
