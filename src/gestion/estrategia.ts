/** Un jugador automatico simple, para simular campanias. Usa las mismas acciones que una persona. */
import { type Bando, type Tipo, ARQUERO as A, CABALLERIA as C, INFANTERIA as I, MAGO as M } from "../motor.ts";
import { EDIFICIOS, ZONAS, type Config, type IdBendicion, type IdEdificio, type IdZona } from "./config.ts";
import { aplicar, encargo, precio, precioObra, type Accion, type Estado, type Evento } from "./partida.ts";
import { costoEjercito, pelear, type Batallon } from "./pelea.ts";

export interface Politica {
  bendicion: IdBendicion;
  /** Que construye primero. */
  obras: IdEdificio[];
  /** Deja de invertir en obras y pasa el oro a PR cuando faltan estos turnos. */
  cierre: number;
}

const EJERCITOS: Tipo[][] = [[I], [C], [I, I], [I, C], [C, C], [I, A], [I, I, I], [I, I, C], [I, I, A], [I, C, C], [C, C, C], [I, I, I, I], [I, I, A, A], [I, I, C, C], [I, I, I, A], [I, I, M], [I, I, I, I, I], [I, I, I, A, A], [I, I, I, C, C], [I, I, I, I, I, I], [I, I, I, I, A, A], [I, I, A, A, C, C], [I, I, I, A, M], [I, I, I, I, A, M]];
const ensayos = new Map<string, boolean>();

/** El ejercito mas barato que gana en dos ensayos. No usa la semilla de la batalla real. */
export function ejercitoPara(estado: Estado, cfg: Config, lugar: number, tope: number): Batallon[] | null {
  const nivel = estado.reinos[estado.activo].nivelTropa;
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
  if (estado.fase === "bendicion") hacer({ tipo: "bendecir", bendicion: politica.bendicion });
  while (estado.fase === "turno" && estado.activo === yo) {
    const faltan = cfg.turnosPorCara - 1 - ((estado.turno - 1) % cfg.turnosPorCara);
    const reino = () => estado.reinos[yo];
    // Conquistar lo que se pueda en la zona, de lo mas facil a lo mas dificil.
    const sinPoder = new Set<number>();
    for (let sigue = reino().zona !== null; sigue; ) {
      const opciones = estado.zonas[reino().zona!].flatMap((l, lugar) => {
        if (l.duenio === yo || sinPoder.has(lugar)) return [];
        const e = ejercitoPara(estado, cfg, lugar, reino().pr);
        return e ? [{ lugar, e, costo: costoEjercito(e, reino().nivelTropa) }] : [];
      }).sort((a, b) => a.costo - b.costo);
      sigue = opciones.length > 0;
      if (sigue) {
        hacer({ tipo: "atacar", lugar: opciones[0].lugar, ejercito: opciones[0].e });
        if (estado.zonas[reino().zona!][opciones[0].lugar].duenio !== yo) sinPoder.add(opciones[0].lugar);
      }
    }
    if (faltan > politica.cierre) {
      for (const zona of ZONAS) invertir(zona);
    } else {
      const pr = Math.floor(reino().oro / precio(estado, cfg.precioPR));
      if (pr) hacer({ tipo: "comprarPR", cantidad: pr });
    }
    const destino = buscar();
    if (!(destino && faltan > 0 && hacer({ tipo: "viajar", zona: destino }))) hacer({ tipo: "esperar" });
  }
  return { estado, eventos, acciones };

  function invertir(zona: IdZona): void {
    const lugares = estado.zonas[zona];
    const libre = lugares.findIndex((l) => l.duenio === yo && !l.edificio && !l.obra);
    for (const edificio of politica.obras) {
      const k = lugares.findIndex((l) => l.duenio === yo && l.edificio?.tipo === edificio);
      if (k < 0 && libre >= 0 && hacer({ tipo: "construir", zona, lugar: libre, edificio })) return;
      if (k >= 0 && precioObra(estado, edificio, 2) <= estado.reinos[yo].oro / 2 && EDIFICIOS[edificio] && hacer({ tipo: "ampliar", zona, lugar: k })) return;
    }
  }
  /** La zona con el objetivo mas barato que ya podria pagar al llegar, si no queda ninguno donde esta. */
  function buscar(): IdZona | null {
    const { zona: aca, pr } = estado.reinos[yo];
    const mejor = (zona: IdZona): number => {
      const alli: Estado = { ...estado, reinos: estado.reinos.map((r, b) => (b === yo ? { ...r, zona } : r)) as Estado["reinos"] };
      return Math.min(...estado.zonas[zona].map((l, k) => {
        if (l.duenio === yo) return Infinity;
        const e = ejercitoPara(alli, cfg, k, pr + cfg.renta.pr);
        return e ? costoEjercito(e, estado.reinos[yo].nivelTropa) : Infinity;
      }));
    };
    const notas = ZONAS.map((zona) => ({ zona, costo: mejor(zona) })).sort((a, b) => a.costo - b.costo);
    return Number.isFinite(notas[0].costo) && notas[0].zona !== aca ? notas[0].zona : null;
  }
}
