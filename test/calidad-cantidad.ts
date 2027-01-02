/** Simulador completo. node test/calidad-cantidad.ts [semillas por zona] [hilos] [principal|campania|escasez|frontera|dispersion] */
import { crearAzar } from "../src/azar.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { NODOS } from "../src/arbol/nodos.ts";
import { CONFIG_GESTION as cfg, ZONAS, type IdZona } from "../src/gestion/config.ts";
import { aplicar, crearPartida, guarnicion, mejoras, precioObra, type Accion } from "../src/gestion/partida.ts";
import { encargoFinal, nivelFinal } from "../src/gestion/final.ts";
import { armar, costo, costoEjercito, soldados, type Batallon, type Encargo } from "../src/gestion/pelea.ts";
import { esOrden, type Modificador } from "../src/modificadores.ts";
import { VERSION_MOTOR, type Bando, type Tipo } from "../src/motor.ts";

const semillas = Number(process.argv[2] ?? 10);
const hilos = Number(process.argv[3] ?? Math.min(6, availableParallelism()));
const lote = process.argv[4] ?? "principal";
assert.ok(["principal", "campania", "escasez", "frontera", "dispersion"].includes(lote));
assert.ok([semillas, hilos].every(n => Number.isSafeInteger(n) && n > 0));

// Aislar todos los efectos directos del árbol. Los niveles de tropa se ensayan aparte.
const mundo = crearPartida(cfg, "atributos", 0).estado;
mundo.arbol.sabe[0] = NODOS.filter(n => n.da?.length).map(n => n.id);
const arbol = mejoras(mundo, 0, cfg).filter(m => !esOrden(m.atributo));
assert.equal(arbol.length, 5);
const perfiles = ["Infantería", "Arqueros", "Caballería", "Magos", "Mixto"];
const formar = (perfil: number, n: number): Batallon[] => Array.from({ length: n }, (_, k) =>
  ({ tipo: (perfil === 4 ? k % 2 : perfil) as Tipo }));
const fuerza = (ejercito: Batallon[], nivelTropa: number, mejoras: Modificador[]) => ({
  ejercito, nivelTropa, mejoras, pr: costoEjercito(ejercito, nivelTropa),
});
type Fuerza = ReturnType<typeof fuerza>;
type Caso = { ensayo: string; perfil: string; variante: string; menor: Fuerza; rival: Fuerza; dispersion?: number };
const casos: Caso[] = [];
for (const [perfil, nombre] of perfiles.entries()) {
  for (const n of [4, 5, 6, 8]) {
    if (perfil === 4 && n === 5) continue; // conservar la proporción exacta
    const ajustes = n === 6 ? [10, 20, 30, 40, 50] : n === 4 ? [] : [30];
    for (const v of ["control", "árbol", ...ajustes]) {
      const mods: Modificador[] = v === "control" ? [] : v === "árbol" ? arbol :
        [{ atributo: "ataque", valor: Number(v) }, { atributo: "defensa", valor: Number(v) }];
      casos.push({ ensayo: "atributos", perfil: nombre, variante: String(v),
        menor: fuerza(formar(perfil, 4), 1, mods), rival: fuerza(formar(perfil, n), 1, []) });
    }
  }
}

// Dos estados antes del duelo. Se supone que los PI anteriores ya se gastaron en otras áreas.
// Aplicar las compras reales en el último turno de cada uno para evitar otro cobro.
function presupuesto(pr: number, plan: "reclutar" | "nivel" | "escudos" | "ahorro", oro = 25) {
  let e = crearPartida(cfg, "presupuesto", 0).estado;
  function hacer(a: Accion) {
    const p = aplicar(e, a, cfg);
    assert.ifError(p.error);
    e = p.estado;
  }
  for (const bando of [0, 1] as const) {
    if (bando) hacer({ tipo: "entrar" });
    e.turno = cfg.turnosPorCara * (1 + bando);
    Object.assign(e.reinos[bando], { pr, oro });
    e.investigacion[bando].pi = 0;
    if (!bando && (plan === "nivel" || plan === "escudos")) {
      hacer({ tipo: "comprarPI", bando, cantidad: plan === "nivel" ? 2 : 5 });
      hacer({ tipo: "investigar", bando, nodo: "guerra/tropa-veterana" });
      if (plan === "escudos") hacer({ tipo: "investigar", bando, nodo: "guerra/escudos-altos" });
    }
    const cantidad = Math.floor(e.reinos[bando].oro / cfg.precioPR);
    if (cantidad && (bando || plan !== "ahorro")) hacer({ tipo: "comprarPR", cantidad });
    hacer({ tipo: "esperar" });
  }
  assert.equal(e.fase, "decision");
  const tropas = (b: Bando) => formar(0, Math.floor(e.reinos[b].pr / costo(0, nivelFinal(e, cfg, b))));
  const { atacante: a, defensor: d } = encargoFinal(e, cfg, 0, [tropas(0), tropas(1)]);
  if (plan === "escudos") assert.ok(a.mejoras.some(m => m.atributo === "defensa" && m.valor === 4));
  return { ensayo: "oro", perfil: String(pr), variante: plan,
    menor: fuerza(a.ejercito, a.nivelTropa, a.mejoras), rival: fuerza(d.ejercito!, d.nivelTropa, d.mejoras) };
}
if (lote !== "principal") casos.length = 0;
for (const pr of lote === "principal" ? [24, 28, 32] : lote === "escasez" ? [16] : []) {
  for (const plan of ["ahorro", "nivel", "escudos", "reclutar"] as const) casos.push(presupuesto(pr, plan, pr === 16 ? 32 : 25));
}

// Una posición avanzada del héroe. El hospital es común a todos los escenarios.
// El rival también tiene Tropa veterana. Las compras, efectos y cierres usan el motor de campaña.
function desarrollo(regiones: number, plan: "base" | "ciencia" | "guardia" | "escudos", extras = 0): Caso {
  let e = crearPartida(cfg, "desarrollo", 0).estado;
  function hacer(a: Accion) {
    const p = aplicar(e, a, cfg);
    assert.ifError(p.error);
    e = p.estado;
  }
  e.turno = 17;
  e.grandeza[0] = 200;
  e.investigacion[0].pi = 17;
  const edificios = ["herreria", "granero", "cuartel", "academia-militar", "biblioteca"] as const;
  const territorios = ["Albor", "Fresneda", "Umbra"] as const;
  e.zonas["Risco Alto"][0] = { duenio: 0, obra: null, guarnicion: guarnicion(cfg, "hospital", 1),
    edificio: { tipo: "hospital", niveles: [{ por: 0, mejora: "base" }] } };
  let oro = 0, pr = 0;
  for (const [indice, z] of territorios.entries()) {
    const lista = edificios.slice(0, indice < regiones ? edificios.length : indice === regiones ? extras : 0);
    for (const [solar, tipo] of lista.entries()) {
      e.zonas[z][solar] = {
        duenio: 0, obra: null, guarnicion: guarnicion(cfg, tipo, 1),
        edificio: { tipo, niveles: [{ por: 0, mejora: tipo === "granero" || tipo === "cuartel" ? "propia" : "base" }] },
      };
      oro += precioObra(e, cfg, tipo, 1);
      pr += guarnicion(cfg, tipo, 1);
    }
  }
  const aprender = (nodo: string) => hacer({ tipo: "investigar", bando: e.activo, nodo });
  aprender("guerra/tropa-veterana");
  if (plan === "escudos") aprender("guerra/escudos-altos");
  if (plan === "ciencia" || plan === "guardia") {
    aprender("quimica/estudios");
    aprender("guerra/escudos-altos");
    hacer({ tipo: "esperar" });
    aprender("quimica/medicina");
    hacer({ tipo: "esperar" });
    if (plan === "guardia") {
      aprender("tactica/senales-de-ruta");
      aprender("tactica/voz-de-mando");
      aprender("tactica/guardia");
    }
  }
  while (e.fase === "turno") hacer({ tipo: "esperar" });
  hacer({ tipo: "entrar" });
  e.turno = 40;
  e.investigacion[1].pi = 20;
  aprender("guerra/tropa-veterana");
  hacer({ tipo: "esperar" });
  e.reinos[0].pr = 28;
  e.reinos[1].pr = 42;
  const propios = formar(0, 4);
  if (plan === "guardia") for (const t of propios) t.comportamiento = "guardia";
  const { atacante: a, defensor: d } = encargoFinal(e, cfg, 0, [propios, formar(0, 6)]);
  if (plan === "guardia") assert.ok(a.mejoras.some(m => m.atributo === "guardia"));
  const menor = fuerza(a.ejercito, a.nivelTropa, a.mejoras);
  const rival = fuerza(d.ejercito!, d.nivelTropa, d.mejoras);
  assert.deepEqual([menor.pr, rival.pr], [28, 42]);
  if (isMainThread) console.log(regiones, extras, plan, oro, pr, menor.mejoras);
  return { ensayo: extras ? "frontera" : "desarrollo", perfil: String(extras || regiones), variante: plan, menor, rival };
}
if (lote === "campania") {
  for (const n of [0, 1, 2, 3]) for (const plan of ["base", "ciencia", "guardia"] as const) casos.push(desarrollo(n, plan));
}
if (lote === "frontera" || lote === "dispersion") {
  for (const n of [1, 2, 3, 4]) for (const plan of ["base", "escudos"] as const) {
    const c = desarrollo(1, plan, n);
    if (lote === "frontera") casos.push(c);
    else for (const dispersion of [5, 10, 15]) casos.push({ ...c, ensayo: "dispersion", variante: plan + "-" + dispersion, dispersion });
  }
}

const efectivos = (f: Fuerza) => f.ejercito.reduce((s, b) => s + soldados(b.tipo, f.nivelTropa), 0);
function duelo(c: Caso, zona: IdZona, k: number, lado: Bando) {
  const mapa = `calidad/${zona}/${k}`;
  const encargo: Encargo = { zona, mapa, semilla: mapa + "/batalla", atacante: { ...c.menor, bando: lado }, defensor: c.rival };
  const batalla = armar(encargo);
  assert.ok(batalla, "Despliegue imposible " + JSON.stringify(encargo));
  if (c.dispersion) {
    // Solo en esta instancia de prueba. Cada soldado conserva sus tiradas entre variantes
    // sin alterar la secuencia aleatoria del motor ni el daño medio de cada bando.
    const amplitud = c.dispersion / 100;
    const azar = Array.from({ length: batalla.tipo.length }, (_, j) => crearAzar(mapa, "golpe/" + j));
    const golpear = batalla["golpear"].bind(batalla);
    batalla["golpear"] = (i, j, danio) => golpear(i, j, danio * (1 + amplitud * (2 * azar[i]() - 1)));
  }
  const propios = efectivos(c.menor), otros = efectivos(c.rival);
  assert.equal(batalla.tipo.length, propios + otros);
  while (batalla.resultado === null) batalla.avanzar();
  const resultado = batalla.resultado === "empate" ? "E" : batalla.resultado === lado ? "V" : "D";
  return { ensayo: c.ensayo, perfil: c.perfil, variante: c.variante, zona, semilla: k, lado,
    soldados: propios, rivales: otros, prUsados: c.menor.pr, prRival: c.rival.pr,
    resultado, vivos: batalla.vivos[lado], vivosRival: batalla.vivos[1 - lado], segundos: batalla.tiempo.toFixed(2) };
}
type Fila = ReturnType<typeof duelo>;
if (isMainThread) {
  console.log({ motor: VERSION_MOTOR, semillas, hilos, arbol, batallas: casos.length * ZONAS.length * semillas * 2 });
  const lotes = await Promise.all(Array.from({ length: hilos }, (_, indice) => new Promise<Fila[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: indice, argv: process.argv.slice(2) });
    worker.on("message", resolve);
    worker.on("error", reject);
    worker.on("exit", code => { if (code) reject(new Error("Falló un lote " + code)); });
  })));
  const filas = lotes.flat().sort((a, b) => a.semilla - b.semilla || ZONAS.indexOf(a.zona) - ZONAS.indexOf(b.zona));
  assert.equal(filas.length, casos.length * ZONAS.length * semillas * 2);
  const csv = [Object.keys(filas[0]).join(","), ...filas.map(f => Object.values(f).join(","))].join("\n");
  const destino = new URL("../resultados/calidad/", import.meta.url);
  mkdirSync(destino, { recursive: true });
  writeFileSync(new URL(lote + ".csv", destino), csv + "\n");
  console.log("ensayo perfil variante soldados rival victorias empates derrotas");
  for (const c of casos) {
    const grupo = filas.filter(f => f.ensayo === c.ensayo && f.perfil === c.perfil && f.variante === c.variante && f.rivales === efectivos(c.rival));
    assert.equal(grupo.length, semillas * ZONAS.length * 2);
    console.log(c.ensayo, c.perfil, c.variante, efectivos(c.menor), efectivos(c.rival),
      ...["V", "E", "D"].map(x => grupo.filter(f => f.resultado === x).length));
  }
} else {
  const filas: Fila[] = [];
  for (let t = workerData; t < semillas * ZONAS.length; t += hilos) {
    const zona = ZONAS[t % ZONAS.length], k = Math.floor(t / ZONAS.length);
    for (const c of casos) for (const lado of [0, 1] as const) filas.push(duelo(c, zona, k, lado));
    console.log("Completado", zona, k);
  }
  parentPort!.postMessage(filas);
}
