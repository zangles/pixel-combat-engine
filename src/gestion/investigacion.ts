/** Economía de la era. Las operaciones solo mutan la copia de trabajo de aplicar. */
import { aprender, ajena, estadoDe, nodoDe, RAMA_DE, type Arbol } from "../arbol/arbol.ts";
import { valoresDe } from "../arbol/condiciones.ts";
import { claseCosto, contenido, NOMBRE_ISLA, type IdIsla, type Nodo } from "../arbol/nodos.ts";
import type { Bando } from "../motor.ts";
import { condicionesDe } from "./condiciones.ts";
import { ISLA_EDIFICIO, type Config, type IdZona } from "./config.ts";
import type { Edificio, Estado } from "./partida.ts";

interface Pago { pi: number; conocimiento: number }
interface Proyecto extends Pago { nodo: string; progreso: number; necesario: number }
export interface Investigacion {
  pi: number;
  activo: Proyecto | null;
  cola: string[];
  excedente: number;
  // Solo se captura la rama contraria al receptor.
  conocimiento: Partial<Record<IdIsla, number>>;
  aportes: string[];
}
export const nuevaInvestigacion = (pi = 0): Investigacion => ({ pi, activo: null, cola: [], excedente: 0, conocimiento: {}, aportes: [] });

export type Orden = { bando: Bando } & (
  | { tipo: "comprarPI"; cantidad: number }
  | { tipo: "investigar" | "encolar" | "quitar"; nodo: string }
  | { tipo: "mover"; nodo: string; posicion: number }
);
export type EventoPI = { bando: Bando; turno: number } & (
  | { tipo: "compraPI"; pi: number; oro: number }
  | ({ tipo: "inicio" | "aprendizaje"; nodo: string; progreso: number } & Pago)
  | ({ tipo: "recompensa"; zona: IdZona; lugar: number; ruina: boolean; isla: IdIsla; rama: "astral" | "umbral" } & Pago)
);

export function tarifa(n: Nodo, b: Bando, cfg: Config) {
  const clase = claseCosto(n);
  const t = cfg.investigacion.tarifas[clase];
  const real = contenido(n) === "real";
  const requisito = ajena(n, b) ? t.afinidad : 0;
  return { clase, pi: real ? t.pi : 0, necesario: real ? t.turnos * cfg.investigacion.progreso : 0,
    requisito, conocimiento: real ? requisito : 0 };
}
const avance = ({ investigacion: c }: Config) => Math.round(c.progreso * (100 + c.velocidad) / 100);
export function restantes(i: Investigacion, cfg: Config) {
  return i.activo ? Math.ceil((i.activo.necesario - i.activo.progreso) / avance(cfg)) : 0;
}

/** Cierres necesarios hasta el final de la cola, si se pudiese pagar cada proyecto en orden. */
export function duracionCola(i: Investigacion, b: Bando, cfg: Config): number {
  const falta = i.activo ? i.activo.necesario - i.activo.progreso : -i.excedente;
  const total = i.cola.reduce((s, id) => s + tarifa(nodoDe(id)!, b, cfg).necesario, falta);
  return Math.max(0, Math.ceil(total / avance(cfg)));
}

export const cierresDisponibles = (e: Estado, cfg: Config) => cfg.turnosPorCara - (e.turno - 1) % cfg.turnosPorCara;

export function cotizar(e: Estado, b: Bando, n: Nodo, cfg: Config, deCola = false) {
  const i = e.investigacion[b];
  const costo = tarifa(n, b, cfg);
  const faltaPI = Math.max(0, costo.pi - i.pi);
  const faltaAfinidad = Math.max(0, costo.requisito - (i.conocimiento[n.isla] ?? 0));
  const turnos = Math.max(0, Math.ceil((costo.necesario - i.excedente) / avance(cfg)));
  const disponibles = cierresDisponibles(e, cfg);
  const valores = valoresDe(condicionesDe(e, b, cfg));
  const estado = estadoDe(e.arbol, b, n, valores);
  const veto = e.fase !== "turno" || b !== e.activo ? "Solo en tu turno" :
    estado === "oculto" || estado === "niebla" ? "Fuera de la vista" :
    estado === "investigado" ? "Ya aprendida" :
    contenido(n) === "pendiente" ? "Sin efecto implementado" :
    i.activo?.nodo === n.id ? "En curso" :
    !deCola && i.cola.includes(n.id) ? "Ya está en la cola" : undefined;
  const bloqueo = veto ?? (estado === "trabado" ? "Faltan condiciones del mundo" :
    estado !== "disponible" ? "Falta conectar la ruta" :
    costo.necesario && i.activo ? "Hay otra investigación en curso" :
    costo.necesario && !deCola && i.cola.length ? "Hay proyectos en espera" :
    faltaAfinidad ? `Falta conocimiento ${n.rama} de ${NOMBRE_ISLA[n.isla]} (×${faltaAfinidad})` :
    undefined);
  const error = bloqueo ?? (faltaPI ? (faltaPI === 1 ? "Falta 1 PI" : `Faltan ${faltaPI} PI`) : undefined);
  const espera = veto ?? (i.cola.length >= cfg.investigacion.esperas ? "Cola completa" :
    validarRuta(e, [...i.cola, n.id], valores));
  return { ...costo, faltaPI, faltaAfinidad, turnos, disponibles, error, espera, bloqueo };
}

// Proyectar conexiones sin descubrir nada ni simular condiciones o recursos.
function validarRuta(e: Estado, cola: string[], valores: ReturnType<typeof valoresDe>): string | undefined {
  const b = e.activo;
  const i = e.investigacion[b];
  const plan: Arbol = { ...e.arbol, sabe: [...e.arbol.sabe] };
  plan.sabe[b] = [...plan.sabe[b]];
  if (i.activo) plan.sabe[b].push(i.activo.nodo);
  for (const id of cola) {
    const n = nodoDe(id)!;
    if (["oculto", "niebla"].includes(estadoDe(e.arbol, b, n, valores))) return "Fuera de la vista";
    if (!["disponible", "trabado"].includes(estadoDe(plan, b, n, valores))) return "Orden sin conexión";
    plan.sabe[b].push(id);
  }
}

const quien = (e: Estado) => ({ bando: e.activo, turno: e.turno });

function terminar(e: Estado, p: Proyecto, eventos: EventoPI[]) {
  // Los requisitos se verificaron al pagar, no se vuelven a exigir al terminar.
  e.arbol = aprender(e.arbol, e.activo, p.nodo);
  eventos.push({ tipo: "aprendizaje", ...quien(e), nodo: p.nodo, pi: p.pi, conocimiento: p.conocimiento, progreso: p.necesario });
}

function iniciar(e: Estado, n: Nodo, cfg: Config, eventos: EventoPI[], deCola = false) {
  const { error, pi, conocimiento, necesario } = cotizar(e, e.activo, n, cfg, deCola);
  if (error) return error;
  const i = e.investigacion[e.activo];
  i.pi -= pi;
  if (conocimiento) i.conocimiento[n.isla] = i.conocimiento[n.isla]! - conocimiento;
  const progreso = necesario ? i.excedente : 0;
  const p = { nodo: n.id, progreso, necesario, pi, conocimiento };
  eventos.push({ tipo: "inicio", ...quien(e), nodo: n.id, progreso, pi, conocimiento });
  if (necesario) i.excedente = Math.max(0, progreso - necesario);
  if (progreso >= necesario) terminar(e, p, eventos);
  else i.activo = p;
}

export function procesarCola(e: Estado, cfg: Config): EventoPI[] {
  const eventos: EventoPI[] = [];
  const i = e.investigacion[e.activo];
  while (!i.activo && i.cola.length) {
    if (iniciar(e, nodoDe(i.cola[0])!, cfg, eventos, true)) break;
    i.cola.shift();
  }
  return eventos;
}

export function cerrarInvestigacion(e: Estado, cfg: Config): EventoPI[] {
  const i = e.investigacion[e.activo];
  const p = i.activo;
  if (!p) return [];
  p.progreso += avance(cfg);
  if (p.progreso < p.necesario) return [];
  const eventos: EventoPI[] = [];
  terminar(e, p, eventos);
  i.excedente = p.progreso - p.necesario;
  i.activo = null;
  if (e.turno % cfg.turnosPorCara) eventos.push(...procesarCola(e, cfg));
  return eventos;
}

export function compra(e: Estado, b: Bando, cantidad: number, cfg: Config) {
  const invalida = "Ingresá una cantidad entera positiva válida";
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
    return { oro: 0, saldo: e.investigacion[b].pi, resto: e.reinos[b].oro, error: invalida };
  }
  const oro = cantidad * cfg.investigacion.precio;
  const saldo = e.investigacion[b].pi + cantidad;
  const resto = e.reinos[b].oro - oro;
  const error = !Number.isSafeInteger(oro) || !Number.isSafeInteger(saldo)
    ? invalida : resto < 0 ? "No alcanza el oro" : undefined;
  return { oro, saldo, resto, error };
}

/** Vista previa sin cobrar: si la compra destraba la cola se muestra también el saldo neto. */
export function preverCompra(e: Estado, b: Bando, cantidad: number, cfg: Config) {
  const t = compra(e, b, cantidad, cfg);
  let disponible = t.saldo;
  if (!t.error && e.activo === b && e.fase === "turno" && e.investigacion[b].cola.length) {
    const copia = structuredClone(e);
    ordenar(copia, { tipo: "comprarPI", bando: b, cantidad }, cfg);
    disponible = copia.investigacion[b].pi;
  }
  return { ...t, disponible };
}

export function ordenar(e: Estado, a: Orden, cfg: Config): string | EventoPI[] {
  if (a.bando !== e.activo || e.fase !== "turno") return "Solo puede investigar el personaje activo";
  const i = e.investigacion[a.bando];
  const eventos: EventoPI[] = [];
  if (a.tipo === "comprarPI") {
    const { error, oro, saldo, resto } = compra(e, a.bando, a.cantidad, cfg);
    if (error) return error;
    e.reinos[a.bando].oro = resto;
    i.pi = saldo;
    eventos.push({ tipo: "compraPI", ...quien(e), pi: a.cantidad, oro });
  } else {
    const n = nodoDe(a.nodo);
    if (!n) return "Esa tecnología no existe";
    if (a.tipo === "investigar") {
      const error = iniciar(e, n, cfg, eventos);
      if (error) return error;
    } else if (a.tipo === "encolar") {
      const { espera } = cotizar(e, a.bando, n, cfg);
      if (espera) return espera;
      i.cola.push(n.id);
    } else {
      const indice = i.cola.indexOf(n.id);
      if (indice < 0) return "No está en la cola";
      if (a.tipo === "mover") {
        if (!Number.isInteger(a.posicion) || a.posicion < 0 || a.posicion >= i.cola.length) return "Posición inválida";
        const orden = [...i.cola];
        orden.splice(indice, 1);
        orden.splice(a.posicion, 0, n.id);
        const error = validarRuta(e, orden, valoresDe(condicionesDe(e, a.bando, cfg)));
        if (error) return error;
        i.cola = orden;
      } else i.cola.splice(indice, 1);
    }
  }
  return [...eventos, ...procesarCola(e, cfg)];
}

export function capturar(e: Estado, cfg: Config, zona: IdZona, lugar: number, edificio: Edificio, ruina: boolean): EventoPI[] {
  const i = e.investigacion[e.activo];
  const rival = e.activo === 0 ? 1 : 0;
  const isla = ISLA_EDIFICIO[edificio.tipo];
  const c = cfg.investigacion;
  let pi = 0, conocimiento = 0;
  if (ruina) {
    // Hay a lo sumo una ruina por solar y era, compartida por ambos bandos.
    const clave = `${zona}/${lugar}`;
    if (e.ruinasCobradas.includes(clave)) return [];
    e.ruinasCobradas.push(clave);
    pi = c.ruina;
    if (edificio.niveles.some((n) => n.por === rival)) conocimiento = c.influencia;
  } else {
    // Al destruir un edificio aumenta restos. Ampliar o cambiar de dueño conserva su identidad.
    edificio.identidad ??= `${zona}/${lugar}/${e.restos.length}`;
    edificio.niveles.forEach((nivel, k) => {
      const clave = `${edificio.identidad}/${k}`;
      if (nivel.por !== rival || i.aportes.includes(clave)) return;
      i.aportes.push(clave);
      conocimiento += c.porNivel;
    });
  }
  if (!pi && !conocimiento) return [];
  i.pi += pi;
  if (conocimiento) i.conocimiento[isla] = (i.conocimiento[isla] ?? 0) + conocimiento;
  return [{ tipo: "recompensa", ...quien(e), zona, lugar, ruina, isla, rama: RAMA_DE[rival], pi, conocimiento }];
}
