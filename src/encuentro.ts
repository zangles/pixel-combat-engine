import { crearAzar } from "./azar.ts";
import { COSTOS, disponible, formar, lugar } from "./despliegue.ts";
import { generar, ZONAS, type Pedido } from "./generador.ts";
import { proponerJugadas, type Plan } from "./jugadas.ts";
import { leerMapa } from "./lectura.ts";
import { ARQUERO as A, AZUL, CABALLERIA as C, CONFIG, INFANTERIA as I, MAGO as M, type Bando, type Bloque, type Tipo } from "./motor.ts";
import { nivelOrden, TODO_DESBLOQUEADO, type Modificador } from "./modificadores.ts";
import { calcularFlujo } from "./rutas.ts";
import { probar, RIVALES } from "./simulacro.ts";
import { BOSQUE, CASILLA, RIO, type Terreno } from "./terreno.ts";

/**
 * Con que empieza cada bando la primera vez. Despues se cambia en Efectos. Provisorio: el jugador, todo, para poder probarlo.
 * Cuando exista el arbol de tecnologia, reemplazar por lo que haya investigado.
 */
export const MEJORAS_JUGADOR: Modificador[] = [...TODO_DESBLOQUEADO, { atributo: "espionaje", valor: 4 }];
/** Subirla cuando la IA elija distinto: los encuentros guardados se vuelven a preparar. */
export const VERSION_IA = 1;
/** Las ordenes que usa la IA al desplegar y cuanto oculta. Sin ordenes, toda su tropa iria en Asalto. */
export const MEJORAS_IA: Modificador[] = [
  { atributo: "ruta", valor: 2 },
  { atributo: "marcha", valor: 1 },
  { atributo: "caceria", valor: 1 },
  { atributo: "guardia", valor: 1 },
  { atributo: "espionaje", valor: 3 },
];

type Fila = [Tipo, number, number];

/** Formaciones sin rutas: la mejor posicion de cada una segun el terreno. Los tiradores quedan tras la infanteria. */
function formaciones(t: Terreno, semilla: string, guardia: boolean): Plan[] {
  const azar = crearAzar(semilla, "despliegue");
  const meta = new Map([[t.indice(CONFIG.ancho * 0.875, CONFIG.alto / 2), 0]]);
  const aPie = calcularFlujo(t, I, meta);
  const aCaballo = calcularFlujo(t, C, meta);
  const mejores = new Map<string, { nombre: string; azules: Bloque[]; puntos: number }>();

  function evaluar(plan: string, filas: Fila[], puntos: number, defender = false) {
    const azules: Bloque[] = [];
    for (const b of formar(AZUL, filas, CONFIG)) {
      const pos = lugar(azules, AZUL, b, b.x, b.y, CONFIG);
      if (!pos || Math.abs(pos[0] - b.x) > 1e-6 || Math.abs(pos[1] - b.y) > 1e-6) return;
      const i = t.indice(b.x, b.y);
      const costo = (b.tipo === C ? aCaballo : aPie).costo[i];
      if (!Number.isFinite(costo)) return;
      // Penalizar rodeos y terreno lento, sobre todo en las cargas de caballeria.
      puntos -= (costo - (CONFIG.ancho * 0.875 - b.x)) / (6 * filas.length);
      if (b.tipo === C && (t.casillas[i] === RIO || t.casillas[i] === BOSQUE)) puntos -= 3;
      if (b.tipo === A && !t.tiroLibre(b.x, b.y, b.x + CONFIG.atributos[A].alcance, b.y)) puntos -= 2;
      if (defender) b.comportamiento = "guardia";
      azules.push(b);
    }
    const saldo = disponible(azules, COSTOS);
    if (saldo < 0 || saldo >= Math.min(...COSTOS)) return;
    puntos += azar() * 3 - saldo / 12;
    if (puntos > (mejores.get(plan)?.puntos ?? -Infinity)) mejores.set(plan, { nombre: plan, azules, puntos });
  }

  evaluar("Frente ancho", [
    [I, 43.6, 28.8], [I, 43.6, 56], [I, 43.6, 83.2], [A, 26.8, 56],
    [C, 44, 7.6], [C, 44, 104.4],
  ], 2);
  evaluar("Frente ancho", [
    [I, 43.6, 56], [A, 26.8, 42.4], [A, 26.8, 69.6],
    [C, 44, 10], [C, 44, 102],
  ], 2);

  for (const y of [42, 56, 70]) {
    const arriba = y - 13.6, abajo = y + 13.6;

    let cruce = 0;
    for (let x = 64; x < 136; x += CASILLA) {
      const i = t.indice(x, y);
      if (t.casillas[i] === RIO) cruce -= 0.5;
      if (t.casillas[i] === BOSQUE) cruce += 0.3;
      for (const dy of [-12, 12]) {
        const j = t.indice(x, y + dy);
        if ((t.casillas[j] === RIO && t.casillas[i] !== RIO) || Math.abs(t.alturas[j] - t.alturas[i]) > 2) cruce++;
      }
    }
    const concentrar = (filas: Fila[], riesgo = 0) => evaluar("Cruce concentrado", filas, Math.min(6, cruce) - riesgo);
    concentrar([[I, 43.6, arriba], [I, 43.6, abajo], [M, 30, arriba], [A, 26.8, abajo]]);
    // Con una sola primera linea, los dos magos quedan mas expuestos.
    concentrar([[I, 43.6, y], [M, 30, y - 6.4], [M, 30, y + 6.4]], 1);
    concentrar([[I, 43.6, y], [M, 30, arriba], [A, 26.8, abajo], [C, 44, y <= 56 ? 102 : 10]]);
  }

  if (guardia) for (const y of [44, 56, 68]) {
    const filas: Fila[] = [];
    let ventaja = 0;
    for (const fila of [y - 27.2, y, y + 27.2]) {
      filas.push([I, 43.6, fila]);
      if (fila !== y) filas.push([A, 33, fila]);
      ventaja += t.altura(33, fila) - t.altura(62, fila);
    }
    if (ventaja > 0) evaluar("Defensa en altura", filas, 3 + ventaja, true);
  }
  return [...mejores.values()];
}

/** Que tan cerca del mejor tiene que estar un plan para poder elegirlo igual. Da variedad entre encuentros. */
const PAREJO = 0.05;
/** Los planes que pasan a la segunda vuelta. */
const FINALISTAS = 5;

/** `tropas`: el ejercito de la IA, en el lado que le toco. */
export interface Encuentro { pedido: Pedido; terreno: Terreno; tropas: Bloque[]; plan: string }
/** Una batalla en miniatura por jugar: el plan contra uno de los RIVALES. */
export interface Prueba { azules: Bloque[]; rival: number }
/** Pruebas que se pueden hacer en cualquier orden, o a la vez. Se responden con un resultado para cada una. */
export interface Tanda { terreno: Terreno; mejoras: Modificador[]; pruebas: Prueba[] }

/**
 * La IA lee el mapa, arma planes con las ordenes que tiene y pide probarlos en miniatura contra ejercitos tipicos.
 * No los juega aca para que la pagina pueda repartirlos. null si no hay ningun plan posible. Siempre piensa como azul.
 */
function* pensar(terreno: Terreno, semilla: string, mejoras: Modificador[]): Generator<Tanda, Plan | null, number[]> {
  const planes = [...formaciones(terreno, semilla, nivelOrden(mejoras, "guardia") > 0), ...proponerJugadas(terreno, leerMapa(terreno), mejoras)];
  if (!planes.length) return null;
  let candidatos = planes.map((plan) => ({ plan, puntos: 0 }));
  // Primero todos contra la mitad de los rivales; despues, los mejores contra el resto.
  for (const vuelta of [[0, 1], [2, 3]]) {
    const pruebas = candidatos.flatMap(({ plan }) => vuelta.map((rival): Prueba => ({ azules: plan.azules, rival })));
    const puntos = yield { terreno, mejoras, pruebas };
    candidatos.forEach((c, i) => vuelta.forEach((_, k) => (c.puntos += puntos[i * vuelta.length + k] / RIVALES.length)));
    candidatos.sort((x, y) => y.puntos - x.puntos);
    candidatos = candidatos.slice(0, FINALISTAS);
  }
  const parejos = candidatos.filter((c) => c.puntos >= candidatos[0].puntos - PAREJO);
  return parejos[Math.floor(crearAzar(semilla, "plan")() * parejos.length)].plan;
}

export const alOtroLado = (bloques: Bloque[]): Bloque[] => bloques.map((b) => ({
  ...b,
  x: CONFIG.ancho - b.x,
  ...(b.ruta ? { ruta: b.ruta.map((t) => ({ ...t, x: CONFIG.ancho - t.x })) } : {}),
}));

/** Lo que haria la IA con ese bando. Para jugar de rojo mira el mapa espejado y despues espeja su plan. */
export function* planear(terreno: Terreno, semilla: string, mejoras: Modificador[], bando: Bando = AZUL): Generator<Tanda, { nombre: string; tropas: Bloque[] } | null, number[]> {
  const plan = yield* pensar(bando === AZUL ? terreno : terreno.espejado(), semilla, mejoras);
  return plan && { nombre: plan.nombre, tropas: bando === AZUL ? plan.azules : alOtroLado(plan.azules) };
}

/** La semilla reproduce tanto el terreno como las decisiones de la IA. */
export function* prepararEncuentro(semilla: string, mejoras = MEJORAS_IA, edificios?: Pedido["edificios"], bando: Bando = AZUL): Generator<Tanda, Encuentro, number[]> {
  const zonas = Object.keys(ZONAS);
  const zona = zonas[Math.floor(crearAzar(semilla, "zona")() * zonas.length)];
  for (let intento = 0; intento < 10; intento++) {
    const pedido: Pedido = { zona, semilla: intento ? `${semilla}-${intento}` : semilla, ...(edificios ? { edificios } : {}) };
    const terreno = generar(CONFIG.ancho, CONFIG.alto, pedido);
    const plan = yield* planear(terreno, pedido.semilla, mejoras, bando);
    if (plan) return { pedido, terreno, tropas: plan.tropas, plan: plan.nombre };
  }
  throw new Error("No se encontró una formación con acceso al otro sector");
}

export const jugarPrueba = ({ terreno, mejoras }: Omit<Tanda, "pruebas">, { azules, rival }: Prueba): number => probar(azules, RIVALES[rival], terreno, mejoras);

/** Juega todas las pruebas de una sola vez. */
export function resolver<T>(proceso: Generator<Tanda, T, number[]>): T {
  let paso = proceso.next();
  while (!paso.done) {
    const tanda = paso.value;
    paso = proceso.next(tanda.pruebas.map((p) => jugarPrueba(tanda, p)));
  }
  return paso.value;
}

export const generarEncuentro = (semilla: string, mejoras = MEJORAS_IA): Encuentro => resolver(prepararEncuentro(semilla, mejoras));
