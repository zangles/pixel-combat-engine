/** La batalla que cierra una era. Puro: la pagina reparte las pruebas entre obreros y las simulaciones las resuelven de una vez. */
import { crearAzar } from "../azar.ts";
import { lugar, medidas } from "../despliegue.ts";
import { planear, type Tanda } from "../encuentro.ts";
import { generar } from "../generador.ts";
import { nivelOrden } from "../modificadores.ts";
import { AZUL, CONFIG, ROJO, type Bando, type Bloque } from "../motor.ts";
import { ZONAS, type Config, type IdZona } from "./config.ts";
import { mejoras, nivelTropa, type Estado } from "./partida.ts";
import { costo, costoEjercito, EJERCITOS, nivelPara, ordenar, soldados, type Batallon, type Encargo } from "./pelea.ts";

/** Con cuanto pelea un bando: lo que ahorro, hasta el tope. Aunque no tenga nada, siempre le queda un batallon. */
export function presupuestoFinal(estado: Estado, cfg: Config, bando: Bando): number {
  return Math.max(costo(0, 1), Math.min(cfg.tope.final, estado.reinos[bando].pr));
}
export const nivelFinal = (estado: Estado, cfg: Config, bando: Bando): number => nivelPara(nivelTropa(estado, bando, cfg), presupuestoFinal(estado, cfg, bando));

/** Donde se pelea. Sale de la semilla de la era: volver a entrar no lo cambia. */
export function campoFinal(estado: Estado): { zona: IdZona; mapa: string } {
  return { zona: ZONAS[Math.floor(crearAzar(estado.semilla, "final")() * ZONAS.length)], mapa: `${estado.semilla}/final` };
}

/**
 * Los planes de la IA son de batallones completos. Cada uno se parte en batallones del nivel que tenga la tropa,
 * uno detras del otro en el mismo lugar y con las mismas ordenes, de a uno por turno para no perder la proporcion.
 */
export function partir(plan: Bloque[], bando: Bando, nivel: number, pr: number): Batallon[] {
  const puestos: Bloque[] = [];
  let resto = pr;
  for (let fila = 0, sigue = true; sigue; fila++) {
    sigue = false;
    for (const b of plan) {
      const precio = costo(b.tipo, nivel);
      if (precio > resto) continue;
      const chico: Bloque = { ...b, soldados: soldados(b.tipo, nivel) };
      const mx = medidas(chico, CONFIG).mx;
      const adelante = medidas(b, CONFIG).mx - mx * (2 * fila + 1);
      const donde = lugar(puestos, bando, chico, b.x + (bando === AZUL ? adelante : -adelante), b.y, CONFIG);
      if (!donde) continue;
      [chico.x, chico.y] = donde;
      puestos.push(chico);
      resto -= precio;
      sigue = true;
    }
  }
  return puestos.map(({ tipo, x, y, comportamiento, ruta }) => ({ tipo, x, y, comportamiento, ...(ruta?.length ? { ruta } : {}) }));
}

/** El ejercito que arma la IA para un bando, con sus PR, su nivel de tropa y sus mejoras. Nunca ve el del jugador. */
export function* prepararFinal(estado: Estado, cfg: Config, bando: Bando): Generator<Tanda, Batallon[], number[]> {
  const { zona, mapa } = campoFinal(estado);
  const nivelTropa = nivelFinal(estado, cfg, bando);
  const pr = presupuestoFinal(estado, cfg, bando);
  const suyas = mejoras(estado, bando, cfg);
  const plan = yield* planear(generar(CONFIG.ancho, CONFIG.alto, { zona, semilla: mapa }), `${mapa}/${bando}`, suyas, bando);
  // Una orden que no tiene desbloqueada es Asalto.
  const sabe = (c: Batallon["comportamiento"]) => (c === "caceria" || c === "guardia") && nivelOrden(suyas, c) > 0;
  const ejercito = plan ? partir(plan.tropas, bando, nivelTropa, pr).map((b): Batallon => (sabe(b.comportamiento) ? b : { ...b, comportamiento: "asalto" })) : [];
  if (ejercito.length) return ejercito;
  // Sin plan posible en ese mapa, o sin PR para ninguna de sus tropas: el mejor ejercito tipico que pueda pagar.
  const tropas = EJERCITOS.map((ts) => ts.map((tipo): Batallon => ({ tipo }))).filter((e) => costoEjercito(e, nivelTropa) <= pr)
    .sort((a, b) => costoEjercito(b, nivelTropa) - costoEjercito(a, nivelTropa))[0] ?? [{ tipo: 0 }];
  return ordenar(bando, tropas, nivelTropa)!.map(({ tipo, x, y, comportamiento }) => ({ tipo, x, y, comportamiento }));
}

/** El jugador ocupa el lugar del atacante. Sin su ejercito es lo que se ve al desplegar. */
export function encargoFinal(estado: Estado, cfg: Config, jugador: Bando, ejercitos: [Batallon[], Batallon[]]): Encargo {
  const rival: Bando = jugador === AZUL ? ROJO : AZUL;
  const nivel = (b: Bando) => nivelFinal(estado, cfg, b);
  return {
    ...campoFinal(estado),
    semilla: `${estado.semilla}/batalla-final`,
    atacante: { bando: jugador, ejercito: ejercitos[jugador], nivelTropa: nivel(jugador), mejoras: mejoras(estado, jugador, cfg) },
    defensor: { pr: costoEjercito(ejercitos[rival], nivel(rival)), ejercito: ejercitos[rival], nivelTropa: nivel(rival), mejoras: mejoras(estado, rival, cfg) },
  };
}
