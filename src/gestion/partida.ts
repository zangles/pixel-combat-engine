/**
 * Reglas de la campania. Puro: un estado, una accion y el estado que resulta. No conoce pantallas, reloj ni guardado,
 * y no modifica lo que recibe. La misma semilla y las mismas acciones dan siempre la misma partida.
 */
import type { Modificador } from "../modificadores.ts";
import { AZUL, ROJO, type Bando, type Tipo } from "../motor.ts";
import { BENDICIONES, EDIFICIOS, ZONAS, type Config, type FichaEdificio, type IdBendicion, type IdEdificio, type IdZona } from "./config.ts";
import { costoEjercito, pelear, type Batallon, type Encargo, type Resolver } from "./pelea.ts";

export const VERDE = 2;
/** Azul, rojo o los goblins. */
export type Faccion = Bando | typeof VERDE;

export interface Lugar {
  duenio: Faccion;
  edificio: { tipo: IdEdificio; nivel: number } | null;
  /** Construccion o ampliacion. Mientras tanto rinde el nivel anterior. */
  obra: { tipo: IdEdificio; nivel: number; faltan: number } | null;
  /** Fuerza de los goblins; 0 si ya no estan. */
  goblins: number;
}
export interface Reino {
  oro: number;
  pr: number;
  /** null: en su cuartel general, fuera del mapa. */
  zona: IdZona | null;
  bendicion: IdBendicion | null;
  nivelTropa: number;
}
/** bendicion: el que entra elige. turno: se juega. decision: termino la vuelta. duelo: se cerro la era. */
export type Fase = "bendicion" | "turno" | "decision" | "duelo";
export interface Estado {
  version: number;
  semilla: string;
  primero: Bando;
  activo: Bando;
  /** Global, desde 1. */
  turno: number;
  fase: Fase;
  reinos: [Reino, Reino];
  zonas: Record<IdZona, Lugar[]>;
  /** Batallas jugadas: cada una usa su propia semilla. */
  batallas: number;
}

export type Accion =
  | { tipo: "bendecir"; bendicion: IdBendicion }
  | { tipo: "comprarPR"; cantidad: number }
  | { tipo: "entrenar" }
  | { tipo: "construir"; zona: IdZona; lugar: number; edificio: IdEdificio }
  | { tipo: "ampliar"; zona: IdZona; lugar: number }
  | { tipo: "demoler"; zona: IdZona; lugar: number }
  /** Ataca en la zona donde esta. `destruir` solo tiene sentido si hay un edificio. */
  | { tipo: "atacar"; lugar: number; ejercito: Batallon[]; destruir?: boolean }
  /** Viajar y esperar cierran el turno. */
  | { tipo: "viajar"; zona: IdZona }
  | { tipo: "esperar" }
  | { tipo: "seguir" }
  | { tipo: "duelo" };

export type Evento =
  | { tipo: "turno"; turno: number; bando: Bando; oro: number; pr: number }
  | { tipo: "obra"; bando: Bando; zona: IdZona; lugar: number; edificio: IdEdificio; nivel: number }
  | { tipo: "batalla"; bando: Bando; zona: IdZona; lugar: number; contra: Faccion; gasto: number; gana: boolean; segundos: number; destruye: boolean }
  | { tipo: "cara"; bando: Bando };

/** Lo que devuelve aplicar. Con error, el estado es el mismo que entro. */
export type Paso = { estado: Estado; eventos: Evento[]; error?: string };

export function crearPartida(cfg: Config, semilla: string, primero: Bando): Paso {
  const reino = (): Reino => ({ ...cfg.inicio, zona: null, bendicion: null, nivelTropa: 1 });
  const zonas = Object.fromEntries(
    ZONAS.map((z) => [z, cfg.goblins.campamentos[z].map((goblins): Lugar => ({ duenio: VERDE, edificio: null, obra: null, goblins }))]),
  ) as Estado["zonas"];
  const estado: Estado = { version: cfg.version, semilla, primero, activo: primero, turno: 1, fase: "turno", reinos: [reino(), reino()], zonas, batallas: 0 };
  // La primera cara no tiene bendicion.
  return { estado, eventos: [abrirTurno(estado, cfg)] };
}

/** De quien es la zona: de quien tenga la mayoria de los lugares. null si esta repartida. */
export function duenioDeZona(lugares: Lugar[]): Faccion | null {
  for (const f of [AZUL, ROJO, VERDE] as const) if (lugares.filter((l) => l.duenio === f).length > lugares.length / 2) return f;
  return null;
}

/** Los edificios de un bando que rinden: entre copias del mismo tipo cuentan todas para producir y la mejor para el combate. */
function edificiosDe(estado: Estado, bando: Bando) {
  return Object.values(estado.zonas).flat().flatMap((l) => (l.duenio === bando && l.edificio ? [l.edificio] : []));
}

export function ingresos(estado: Estado, bando: Bando, cfg: Config): { oro: number; pr: number } {
  const total = { ...cfg.renta };
  for (const { tipo, nivel } of edificiosDe(estado, bando)) {
    const { efecto }: FichaEdificio = EDIFICIOS[tipo];
    total.oro += (efecto.oro ?? 0) * nivel;
    total.pr += (efecto.pr ?? 0) * nivel;
  }
  return total;
}

/** Los efectos con los que pelea un bando. La bendicion solo vale para el que esta jugando. */
export function mejoras(estado: Estado, bando: Bando): Modificador[] {
  const mejor = new Map<IdEdificio, number>();
  for (const { tipo, nivel } of edificiosDe(estado, bando)) mejor.set(tipo, Math.max(nivel, mejor.get(tipo) ?? 0));
  const lista = [...mejor].flatMap(([tipo, nivel]): Modificador[] => {
    const { combate }: FichaEdificio["efecto"] = EDIFICIOS[tipo].efecto;
    return combate ? [{ ...combate, valor: combate.valor * nivel }] : [];
  });
  const { bendicion } = estado.reinos[bando];
  const ataque = bendicion && bando === estado.activo ? BENDICIONES[bendicion].ataque : 0;
  return ataque ? [...lista, { atributo: "ataque", valor: ataque }] : lista;
}

/** Oro que cuesta algo con el descuento de la bendicion. Se redondea para arriba una vez por compra. */
export function precio(estado: Estado, oro: number): number {
  const { bendicion } = estado.reinos[estado.activo];
  // En centesimos, para que 20 con 15 % de descuento de 17 y no 18 por los decimales.
  return Math.ceil((oro * (100 - Math.round((bendicion ? BENDICIONES[bendicion].descuento : 0) * 100))) / 100);
}
export const precioObra = (estado: Estado, tipo: IdEdificio, nivel: number): number => precio(estado, EDIFICIOS[tipo].oro * nivel);

/** La batalla que habria que pelear para quedarse con un lugar de la zona donde esta el personaje. */
export function encargo(estado: Estado, cfg: Config, lugar: number, ejercito: Batallon[], destruir = false): Encargo {
  const { activo } = estado;
  const zona = estado.reinos[activo].zona!;
  const l = estado.zonas[zona][lugar];
  const rival: Bando = activo === AZUL ? ROJO : AZUL;
  // Destruir es un saqueo: la guarnicion no llega a juntarse y pelea con un nivel menos.
  const nivel = Math.max(0, (l.edificio?.nivel ?? 0) - (destruir ? 1 : 0));
  return {
    zona,
    // El campo de cada lugar es siempre el mismo: se puede volver a estudiarlo.
    mapa: `${estado.semilla}/${zona}/${lugar}`,
    semilla: `${estado.semilla}/batalla/${estado.batallas}`,
    atacante: { bando: activo, ejercito, nivelTropa: estado.reinos[activo].nivelTropa, mejoras: mejoras(estado, activo) },
    defensor: l.duenio === VERDE
      ? { tropas: cfg.goblins.fuerzas[l.goblins - 1], nivelTropa: cfg.goblins.nivelTropa, mejoras: [{ atributo: "vida", valor: cfg.goblins.vida }] }
      : { tropas: cfg.guarnicion[nivel], nivelTropa: estado.reinos[rival].nivelTropa, mejoras: mejoras(estado, rival) },
  };
}

function abrirTurno(estado: Estado, cfg: Config): Evento {
  const reino = estado.reinos[estado.activo];
  const { oro, pr } = ingresos(estado, estado.activo, cfg);
  reino.oro += oro;
  reino.pr += pr;
  return { tipo: "turno", turno: estado.turno, bando: estado.activo, oro, pr };
}

/** Primero termina las obras y despues cobra: lo que se inaugura ya rinde ese turno. */
function empezarTurno(estado: Estado, cfg: Config): Evento[] {
  const eventos: Evento[] = [];
  for (const zona of ZONAS) estado.zonas[zona].forEach((l, lugar) => {
    if (l.duenio !== estado.activo || !l.obra || --l.obra.faltan > 0) return;
    const { tipo, nivel } = l.obra;
    l.edificio = { tipo, nivel };
    l.obra = null;
    eventos.push({ tipo: "obra", bando: estado.activo, zona, lugar, edificio: tipo, nivel });
  });
  estado.fase = "turno";
  return [...eventos, abrirTurno(estado, cfg)];
}

function cerrarTurno(estado: Estado, cfg: Config): Evento[] {
  const fin = estado.turno % cfg.turnosPorCara === 0;
  if (!fin) {
    estado.turno++;
    return empezarTurno(estado, cfg);
  }
  const bando = estado.activo;
  estado.reinos[bando].bendicion = null;
  if (bando === estado.primero) {
    pasarMoneda(estado);
  } else estado.fase = "decision"; // el turno siguiente no se abre ni se cobra hasta decidir
  return [{ tipo: "cara", bando }];
}

function pasarMoneda(estado: Estado): void {
  estado.activo = estado.activo === AZUL ? ROJO : AZUL;
  estado.turno++;
  estado.fase = "bendicion";
}

const FASE: Partial<Record<Accion["tipo"], Fase>> = { bendecir: "bendicion", seguir: "decision", duelo: "decision" };

/** `resolver` juega la batalla. Por defecto, el simulador completo sin dibujar. */
export function aplicar(previo: Estado, accion: Accion, cfg: Config, resolver: Resolver = pelear): Paso {
  const mal = (error: string): Paso => ({ estado: previo, eventos: [], error });
  if (previo.fase !== (FASE[accion.tipo] ?? "turno")) return mal(`No se puede ${accion.tipo} en esta fase`);
  const estado = structuredClone(previo);
  const reino = estado.reinos[estado.activo];
  const pagar = (oro: number): boolean => {
    if (reino.oro < oro) return false;
    reino.oro -= oro;
    return true;
  };
  const listo = (eventos: Evento[] = []): Paso => ({ estado, eventos });
  const propio = (zona: IdZona, lugar: number): Lugar | null => {
    const l = estado.zonas[zona]?.[lugar];
    return l?.duenio === estado.activo ? l : null;
  };
  // Una obra por zona y por bando.
  const ocupada = (zona: IdZona): boolean => estado.zonas[zona].some((l) => l.duenio === estado.activo && l.obra);

  switch (accion.tipo) {
    case "bendecir":
      if (!Object.hasOwn(BENDICIONES, accion.bendicion)) return mal("Esa bendición no existe");
      reino.bendicion = accion.bendicion;
      return listo(empezarTurno(estado, cfg));
    case "comprarPR":
      if (!Number.isInteger(accion.cantidad) || accion.cantidad < 1) return mal("La cantidad tiene que ser un entero positivo");
      if (!pagar(precio(estado, accion.cantidad * cfg.precioPR))) return mal("No alcanza el oro");
      reino.pr += accion.cantidad;
      return listo();
    case "entrenar":
      if (reino.nivelTropa >= cfg.nivelMaximoTropa) return mal("La tropa ya está en su nivel máximo");
      if (!pagar(precio(estado, cfg.entrenar[reino.nivelTropa - 1]))) return mal("No alcanza el oro");
      reino.nivelTropa++;
      return listo();
    case "construir": {
      const l = propio(accion.zona, accion.lugar);
      if (!l) return mal("Ese lugar no es tuyo");
      if (!Object.hasOwn(EDIFICIOS, accion.edificio)) return mal("Ese edificio no existe");
      if (l.edificio || l.obra) return mal("Ese lugar está ocupado");
      if (ocupada(accion.zona)) return mal("Ya hay una obra en esa zona");
      if (estado.zonas[accion.zona].some((o) => o.duenio === estado.activo && o.edificio?.tipo === accion.edificio)) return mal("Ya tenés uno igual en esa zona");
      if (!pagar(precioObra(estado, accion.edificio, 1))) return mal("No alcanza el oro");
      l.obra = { tipo: accion.edificio, nivel: 1, faltan: EDIFICIOS[accion.edificio].turnos };
      return listo();
    }
    case "ampliar": {
      const l = propio(accion.zona, accion.lugar);
      if (!l?.edificio) return mal("Ahí no tenés un edificio");
      if (l.edificio.nivel >= cfg.nivelMaximoEdificio) return mal("Ya está en su nivel máximo");
      if (ocupada(accion.zona)) return mal("Ya hay una obra en esa zona");
      const { tipo, nivel } = l.edificio;
      if (!pagar(precioObra(estado, tipo, nivel + 1))) return mal("No alcanza el oro");
      l.obra = { tipo, nivel: nivel + 1, faltan: EDIFICIOS[tipo].turnos };
      return listo();
    }
    case "demoler": {
      const l = propio(accion.zona, accion.lugar);
      if (!l?.edificio) return mal("Ahí no tenés un edificio");
      if (l.obra) return mal("No se puede demoler con una obra en curso");
      l.edificio = null;
      return listo();
    }
    case "atacar": {
      if (!reino.zona) return mal("Primero hay que viajar a una zona");
      const l = estado.zonas[reino.zona][accion.lugar];
      if (!l) return mal("Ese lugar no existe");
      if (l.duenio === estado.activo) return mal("Ese lugar ya es tuyo");
      if (accion.destruir && !l.edificio && !l.obra) return mal("Ahí no hay nada que destruir");
      if (!accion.ejercito.length || accion.ejercito.length > cfg.cupo) return mal(`Entran de 1 a ${cfg.cupo} batallones`);
      const gasto = costoEjercito(accion.ejercito, reino.nivelTropa);
      if (gasto > reino.pr) return mal("No alcanzan los PR");
      const pedido = encargo(estado, cfg, accion.lugar, accion.ejercito, accion.destruir);
      const resultado = resolver(pedido);
      if ("error" in resultado) return mal(resultado.error);
      // Lo que se manda se gasta entero, gane o pierda.
      reino.pr -= gasto;
      estado.batallas++;
      const contra = l.duenio;
      if (resultado.gana) {
        if (accion.destruir) {
          reino.oro += cfg.botin * Math.max(1, l.edificio?.nivel ?? 1);
          l.edificio = l.obra = null;
        }
        l.duenio = estado.activo;
        l.goblins = 0;
        // Al tomar, si ya hay una obra propia en la zona, la capturada se abandona.
        if (l.obra && estado.zonas[reino.zona].some((o) => o !== l && o.duenio === estado.activo && o.obra)) l.obra = null;
      }
      return listo([{ tipo: "batalla", bando: estado.activo, zona: reino.zona, lugar: accion.lugar, contra, gasto, gana: resultado.gana, segundos: resultado.segundos, destruye: accion.destruir === true }]);
    }
    case "viajar":
      if (!ZONAS.includes(accion.zona)) return mal("Esa zona no existe");
      if (reino.zona === accion.zona) return mal("Ya estás en esa zona");
      reino.zona = accion.zona;
      return listo(cerrarTurno(estado, cfg));
    case "esperar":
      return listo(cerrarTurno(estado, cfg));
    case "seguir":
      pasarMoneda(estado);
      return listo();
    case "duelo":
      estado.fase = "duelo";
      return listo();
  }
}

export const serializar = (estado: Estado): string => JSON.stringify(estado);
export function restaurar(texto: string, cfg: Config): Estado {
  const estado = JSON.parse(texto) as Estado;
  if (estado.version !== cfg.version) throw new Error("La partida es de otra versión del balance");
  return estado;
}
