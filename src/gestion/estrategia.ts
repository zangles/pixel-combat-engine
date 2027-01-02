/** Un jugador automatico simple, para simular campanias. Usa las mismas acciones que una persona. */
import type { Bando } from "../motor.ts";
import { esPaso, ZONAS, type Config, type IdEdificio, type IdZona } from "./config.ts";
import { resolver } from "../encuentro.ts";
import { prepararFinal } from "./final.ts";
import { aplicar, encargo, guarnicion, nivelEn, VERDE, precioObra, precioPR, type Accion, topeDe, type Estado, type Evento, type Paso } from "./partida.ts";
import { costoEjercito, EJERCITOS, pelear, type Batallon } from "./pelea.ts";

export interface Politica {
  /** Que construye primero. */
  obras: IdEdificio[];
  /** Construye en cada lugar que limpia, y solo amplia si sobran PR para seguir atacando. */
  reserva: number;
  /** Turnos finales de la cara en los que ya no ataca: guarda los PR para el duelo. */
  ahorro: number;
  /** Deja de invertir en obras y pasa el oro a PR cuando faltan estos turnos. */
  cierre: number;
  /** Política opcional de investigación, antes de gastar en el mapa. */
  investigar?: (leer: () => Estado, hacer: (a: Accion) => boolean) => void;
}

const ensayos = new Map<string, boolean>();

/** El ejercito mas barato que gana en dos ensayos. No usa la semilla de la batalla real. */
export function ejercitoPara(estado: Estado, cfg: Config, lugar: number, tope: number): Batallon[] | null {
  const l = estado.zonas[estado.reinos[estado.activo].zona!][lugar];
  const nivel = nivelEn(estado, cfg, estado.activo, l, lugar);
  const opciones = EJERCITOS.map((ts) => ts.map((tipo): Batallon => ({ tipo }))).map((e) => ({ e, costo: costoEjercito(e, nivel) }));
  for (const { e } of opciones.filter((o) => o.costo <= tope).sort((a, b) => a.costo - b.costo)) {
    const gana = ["a", "b"].every((semilla) => {
      const pedido = { ...encargo(estado, cfg, lugar, e), semilla };
      const clave = JSON.stringify(pedido);
      if (!ensayos.has(clave)) {
        const r = pelear(pedido);
        ensayos.set(clave, "gana" in r && r.gana);
      }
      return ensayos.get(clave)!;
    });
    if (gana) return e;
  }
  return null;
}

/** Juega la cara entera del bando activo. Devuelve lo que paso. */
export function jugarCara(inicio: Estado, cfg: Config, politica: Politica): { estado: Estado; eventos: Evento[]; acciones: Accion[] } {
  let estado = inicio;
  const eventos: Evento[] = [];
  const acciones: Accion[] = [];
  const yo: Bando = inicio.activo;
  const hacer = (a: Accion): boolean => {
    const paso = aplicar(estado, a, cfg);
    if (paso.error) return false;
    estado = paso.estado;
    eventos.push(...paso.eventos);
    acciones.push(a);
    return true;
  };
  if (estado.fase === "giro") hacer({ tipo: "entrar" });
  while (estado.fase === "turno" && estado.activo === yo) {
    politica.investigar?.(() => estado, hacer);
    const faltan = cfg.turnosPorCara - 1 - ((estado.turno - 1) % cfg.turnosPorCara);
    const reino = () => estado.reinos[yo];
    // Conquistar lo que se pueda en la zona, de lo mas facil a lo mas dificil.
    const sinPoder = new Set<number>();
    for (let sigue = reino().zona !== null && faltan >= politica.ahorro; sigue; ) {
      const opciones = estado.zonas[reino().zona!].flatMap((l, lugar) => {
        if (l.duenio === yo || sinPoder.has(lugar) || esPaso(reino().zona!, lugar)) return [];
        if (l.duenio === null) return [];
        // Conquistar sin poder ocupar despues no sirve de nada.
        const ocupar = l.duenio === yo ? 0 : l.duenio === VERDE ? guarnicion(cfg, politica.obras[0], 1) : l.guarnicion;
        const e = ejercitoPara(estado, cfg, lugar, Math.min(topeDe(cfg, l, lugar), reino().pr - ocupar));
        return e ? [{ lugar, e, costo: costoEjercito(e, nivelEn(estado, cfg, yo, l, lugar)) }] : [];
      }).sort((a, b) => a.costo - b.costo);
      sigue = opciones.length > 0;
      if (sigue) {
        const { lugar, e } = opciones[0];
        const antes = estado.batallas;
        if (!hacer({ tipo: "atacar", lugar, ejercito: e })) hacer({ tipo: "atacar", lugar, ejercito: e, destruir: true });
        const quedo = estado.zonas[reino().zona!][lugar];
        if (quedo.duenio !== yo && quedo.duenio !== null) sinPoder.add(lugar);
        if (estado.batallas === antes) sinPoder.add(lugar);
        invertir(reino().zona!);
      }
    }
    if (faltan > politica.cierre) {
      for (const zona of ZONAS) invertir(zona);
    } else {
      const pr = Math.floor(reino().oro / precioPR(estado, cfg, 100) * 100);
      if (pr) hacer({ tipo: "comprarPR", cantidad: pr });
    }
    const destino = faltan > politica.ahorro ? buscar() : null;
    if (!(destino && faltan > 0 && hacer({ tipo: "viajar", zona: destino }))) hacer({ tipo: "esperar" });
  }
  return { estado, eventos, acciones };

  function invertir(zona: IdZona): void {
    const lugares = () => estado.zonas[zona];
    const libre = lugares().findIndex((l, k) => l.duenio === null && !esPaso(zona, k));
    if (libre >= 0 && lugares()[libre].ruina && hacer({ tipo: "reconstruir", zona, lugar: libre })) return;
    if (libre >= 0) for (const edificio of politica.obras) if (hacer({ tipo: "construir", zona, lugar: libre, edificio, mejora: "base" })) return;
    if (libre >= 0) return;
    for (const edificio of politica.obras) {
      const k = lugares().findIndex((l) => l.duenio === yo && l.edificio?.tipo === edificio);
      if (k < 0) continue;
      const nivel = lugares()[k].edificio!.niveles.length;
      const pide = (nivel < cfg.nivelMaximoEdificio ? guarnicion(cfg, edificio, nivel + 1) : Infinity) - lugares()[k].guarnicion;
      if (estado.reinos[yo].pr - pide >= politica.reserva && precioObra(estado, cfg, edificio, nivel + 1) <= estado.reinos[yo].oro && hacer({ tipo: "ampliar", zona, lugar: k, mejora: nivel % 2 ? "propia" : "base" })) return;
    }
  }
  /** La zona con el objetivo mas barato que ya podria pagar al llegar, si no queda ninguno donde esta. */
  function buscar(): IdZona | null {
    const { zona: aca, pr } = estado.reinos[yo];
    const mejor = (zona: IdZona): number => {
      const alli: Estado = { ...estado, reinos: estado.reinos.map((r, b) => (b === yo ? { ...r, zona } : r)) as Estado["reinos"] };
      return Math.min(...estado.zonas[zona].map((l, k) => {
        if (l.duenio === yo || esPaso(zona, k)) return Infinity;
        if (l.duenio === null) return estado.zonas[zona].some((o) => o.duenio === yo) ? Infinity : 0;
        const e = ejercitoPara(alli, cfg, k, Math.min(topeDe(cfg, l, k), pr + cfg.renta.pr - guarnicion(cfg, politica.obras[0], 1)));
        return e ? costoEjercito(e, nivelEn(estado, cfg, yo, l, k)) : Infinity;
      }));
    };
    const notas = ZONAS.map((zona) => ({ zona, costo: mejor(zona) })).sort((a, b) => a.costo - b.costo);
    return Number.isFinite(notas[0].costo) && notas[0].zona !== aca ? notas[0].zona : null;
  }
}

/** La batalla final con los dos ejercitos armados por la IA. */
export const jugarFinal = (estado: Estado, cfg: Config): Paso =>
  aplicar(estado, { tipo: "final", jugador: estado.primero, ejercitos: [resolver(prepararFinal(estado, cfg, 0)), resolver(prepararFinal(estado, cfg, 1))] }, cfg);
