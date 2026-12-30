import { crearAzar } from "./azar.ts";
import { COSTOS, disponible, formar, lugar } from "./despliegue.ts";
import { generar, ZONAS } from "./generador.ts";
import { ARQUERO as A, AZUL, CABALLERIA as C, CONFIG, INFANTERIA as I, MAGO as M, type Bloque, type Tipo } from "./motor.ts";
import { TODO_DESBLOQUEADO, type Modificador } from "./modificadores.ts";
import { calcularFlujo } from "./rutas.ts";
import { BOSQUE, CASILLA, RIO, type Terreno } from "./terreno.ts";

/**
 * Lo que tiene desbloqueado cada uno en modo jugador. Provisorio: el jugador, todo, para poder probarlo.
 * Cuando exista el arbol de tecnologia, reemplazar por lo que haya investigado.
 */
export const MEJORAS_JUGADOR: Modificador[] = [...TODO_DESBLOQUEADO, { atributo: "espionaje", valor: 4 }];
/** Las ordenes que usa la IA al desplegar y cuanto oculta. Sin ordenes, toda su tropa iria en Asalto. */
export const MEJORAS_IA: Modificador[] = [{ atributo: "caceria", valor: 1 }, { atributo: "guardia", valor: 1 }, { atributo: "espionaje", valor: 3 }];

type Fila = [Tipo, number, number];

/** Compara posiciones antes de conocer el ejercito rojo. Los tiradores quedan tras la infanteria. */
function desplegarIA(t: Terreno, semilla: string) {
  const azar = crearAzar(semilla, "despliegue");
  const meta = new Map([[t.indice(CONFIG.ancho * 0.875, CONFIG.alto / 2), 0]]);
  const aPie = calcularFlujo(t, I, meta);
  const aCaballo = calcularFlujo(t, C, meta);
  let mejor: { plan: string; azules: Bloque[]; puntos: number } | undefined;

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
    if (!mejor || puntos > mejor.puntos) mejor = { plan, azules, puntos };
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

  for (const y of [44, 56, 68]) {
    const filas: Fila[] = [];
    let ventaja = 0;
    for (const fila of [y - 27.2, y, y + 27.2]) {
      filas.push([I, 43.6, fila]);
      if (fila !== y) filas.push([A, 33, fila]);
      ventaja += t.altura(33, fila) - t.altura(62, fila);
    }
    if (ventaja > 0) evaluar("Defensa en altura", filas, 3 + ventaja, true);
  }
  return mejor;
}

/** La semilla reproduce tanto el terreno como las decisiones de la IA. */
export function generarEncuentro(semilla: string) {
  const zonas = Object.keys(ZONAS);
  const zona = zonas[Math.floor(crearAzar(semilla, "zona")() * zonas.length)];
  for (let intento = 0; intento < 10; intento++) {
    const pedido = { zona, semilla: intento ? `${semilla}-${intento}` : semilla };
    const terreno = generar(CONFIG.ancho, CONFIG.alto, pedido);
    const candidato = desplegarIA(terreno, pedido.semilla);
    if (candidato) return { pedido, terreno, azules: candidato.azules, plan: candidato.plan };
  }
  throw new Error("No se encontró una formación con acceso al sector rojo");
}
