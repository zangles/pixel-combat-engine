/**
 * Reglas de la campania. Puro: un estado, una accion y el estado que resulta. No conoce pantallas, reloj ni guardado,
 * y no modifica lo que recibe. La misma semilla y las mismas acciones dan siempre la misma partida.
 */
import type { Modificador } from "../modificadores.ts";
import { AZUL, ROJO, type Bando, type Tipo } from "../motor.ts";
import { BENDICIONES, EDIFICIOS, ZONAS, type Config, type Efecto, type FichaEdificio, type IdBendicion, type IdEdificio, type IdZona } from "./config.ts";
import { costoEjercito, pelear, type Batallon, type Encargo, type Resolver } from "./pelea.ts";

export const VERDE = 2;
/** Azul, rojo o los goblins. */
export type Faccion = Bando | typeof VERDE;

/** Un nivel de un edificio: quien lo pago y que eligio. Las mejoras quedan aunque el edificio cambie de manos. */
export interface Nivel { por: Bando; mejora: "base" | "propia" }
export interface Edificio { tipo: IdEdificio; niveles: Nivel[] }

export interface Lugar {
  /** null: esta limpio. Es de quien construya primero, sin pelear. */
  duenio: Faccion | null;
  edificio: Edificio | null;
  /** Construccion o ampliacion. Mientras tanto rinde el nivel anterior. */
  obra: { tipo: IdEdificio; nivel: Nivel; faltan: number } | null;
  /** PR que lo defienden. Si aguanta un ataque quedan completos; si cae, se pierden enteros. */
  guarnicion: number;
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
  /** Cada nivel elige entre la mejora base y la del propio bando. El primero es siempre la base. */
  | { tipo: "ampliar"; zona: IdZona; lugar: number; mejora: Nivel["mejora"] }
  | { tipo: "demoler"; zona: IdZona; lugar: number }
  /** Ataca en la zona donde esta. Al rival se le puede tomar el edificio, pagando su guarnicion, o destruirlo. */
  | { tipo: "atacar"; lugar: number; ejercito: Batallon[]; destruir?: boolean }
  /** Viajar y esperar cierran el turno. */
  | { tipo: "viajar"; zona: IdZona }
  | { tipo: "esperar" }
  | { tipo: "seguir" }
  | { tipo: "duelo" };

export type Evento =
  | { tipo: "turno"; turno: number; bando: Bando; oro: number; pr: number }
  | { tipo: "obra"; bando: Bando; zona: IdZona; lugar: number; edificio: IdEdificio; nivel: number }
  | { tipo: "batalla"; bando: Bando; zona: IdZona; lugar: number; contra: Faccion; defensa: number; gasto: number; gana: boolean; segundos: number; destruye: boolean }
  | { tipo: "cara"; bando: Bando };

/** Lo que devuelve aplicar. Con error, el estado es el mismo que entro. */
export type Paso = { estado: Estado; eventos: Evento[]; error?: string };

export function crearPartida(cfg: Config, semilla: string, primero: Bando): Paso {
  const reino = (): Reino => ({ ...cfg.inicio, zona: null, bendicion: null, nivelTropa: 1 });
  const zonas = Object.fromEntries(
    ZONAS.map((z) => [z, cfg.goblins[z].map((guarnicion): Lugar => ({ duenio: VERDE, edificio: null, obra: null, guarnicion }))]),
  ) as Estado["zonas"];
  const estado: Estado = { version: cfg.version, semilla, primero, activo: primero, turno: 1, fase: "turno", reinos: [reino(), reino()], zonas, batallas: 0 };
  // La primera cara no tiene bendicion.
  return { estado, eventos: [abrirTurno(estado, cfg)] };
}

/** De quien es la zona: de quien tenga la mayoria de los lugares. null si no la tiene nadie. */
export function duenioDeZona(lugares: Lugar[]): Faccion | null {
  for (const f of [AZUL, ROJO, VERDE] as const) if (lugares.filter((l) => l.duenio === f).length > lugares.length / 2) return f;
  return null;
}

/** PR que defienden un edificio de ese nivel en ese lugar. */
export const guarnicion = (cfg: Config, zona: IdZona, lugar: number, nivel: number): number => Math.ceil(cfg.goblins[zona][lugar] * cfg.guarnicion[nivel - 1]);

const edificiosDe = (estado: Estado, bando: Bando): Edificio[] =>
  Object.values(estado.zonas).flat().flatMap((l) => (l.duenio === bando && l.edificio ? [l.edificio] : []));

const CLASES = ["base", "astral", "umbral"] as const;
export type Clase = (typeof CLASES)[number];
export const claseDe = ({ por, mejora }: Nivel): Clase => (mejora === "base" ? "base" : por === AZUL ? "astral" : "umbral");

/** Lo que da un edificio por cada clase de mejora que tiene, con cuantas veces se eligio. */
export function beneficios({ tipo, niveles }: Edificio): { clase: Clase; veces: number; efecto: Efecto }[] {
  const ficha: FichaEdificio = EDIFICIOS[tipo];
  return CLASES.map((clase) => ({ clase, veces: niveles.filter((n) => claseDe(n) === clase).length, efecto: ficha[clase] })).filter((b) => b.veces);
}

/** Lo que rinde un edificio por turno. */
export function produccion(e: Edificio): { oro: number; pr: number } {
  const total = { oro: 0, pr: 0 };
  for (const { veces, efecto } of beneficios(e)) {
    total.oro += (efecto.oro ?? 0) * veces;
    total.pr += (efecto.pr ?? 0) * veces;
  }
  return total;
}

/** Todas las copias de un edificio producen. */
export function ingresos(estado: Estado, bando: Bando, cfg: Config): { oro: number; pr: number } {
  const total = { ...cfg.renta };
  for (const e of edificiosDe(estado, bando)) {
    const { oro, pr } = produccion(e);
    total.oro += oro;
    total.pr += pr;
  }
  return total;
}

/** Los efectos con los que pelea un bando: de cada mejora de cada tipo de edificio cuenta la mejor copia. La bendicion solo vale para el que esta jugando. */
export function mejoras(estado: Estado, bando: Bando): Modificador[] {
  const mejor = new Map<string, Modificador>();
  for (const e of edificiosDe(estado, bando)) for (const { clase, veces, efecto } of beneficios(e)) {
    if (!efecto.combate) continue;
    const clave = `${e.tipo}/${clase}`;
    const valor = efecto.combate.valor * veces;
    if (valor > (mejor.get(clave)?.valor ?? 0)) mejor.set(clave, { ...efecto.combate, valor });
  }
  const { bendicion } = estado.reinos[bando];
  const ataque = bendicion && bando === estado.activo ? BENDICIONES[bendicion].ataque : 0;
  return [...mejor.values(), ...(ataque ? [{ atributo: "ataque", valor: ataque } as const] : [])];
}

/** Oro que cuesta algo con el descuento de la bendicion. Se redondea para arriba una vez por compra. */
export function precio(estado: Estado, oro: number): number {
  const { bendicion } = estado.reinos[estado.activo];
  // En centesimos, para que 20 con 15 % de descuento de 17 y no 18 por los decimales.
  return Math.ceil((oro * (100 - Math.round((bendicion ? BENDICIONES[bendicion].descuento : 0) * 100))) / 100);
}
export const precioObra = (estado: Estado, tipo: IdEdificio, nivel: number): number => precio(estado, EDIFICIOS[tipo].oro * nivel);

/** La batalla que habria que pelear para quedarse con un lugar de la zona donde esta el personaje. */
export function encargo(estado: Estado, cfg: Config, lugar: number, ejercito: Batallon[]): Encargo {
  const { activo } = estado;
  const zona = estado.reinos[activo].zona!;
  const l = estado.zonas[zona][lugar];
  const rival: Bando = activo === AZUL ? ROJO : AZUL;
  return {
    zona,
    // El campo de cada lugar es siempre el mismo: se puede volver a estudiarlo.
    mapa: `${estado.semilla}/${zona}/${lugar}`,
    semilla: `${estado.semilla}/batalla/${estado.batallas}`,
    atacante: { bando: activo, ejercito, nivelTropa: estado.reinos[activo].nivelTropa, mejoras: mejoras(estado, activo) },
    defensor: l.duenio === VERDE
      ? { pr: l.guarnicion, nivelTropa: 1, mejoras: [] }
      : { pr: l.guarnicion, nivelTropa: estado.reinos[rival].nivelTropa, mejoras: [...mejoras(estado, rival), { atributo: "defensa", valor: cfg.defensa * Math.max(1, l.edificio?.niveles.length ?? 1) }] },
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
    l.edificio = { tipo, niveles: [...(l.edificio?.niveles ?? []), nivel] };
    l.obra = null;
    eventos.push({ tipo: "obra", bando: estado.activo, zona, lugar, edificio: tipo, nivel: l.edificio.niveles.length });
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
  /** Cobra oro y PR juntos, o nada. Devuelve que falta. */
  const costear = (oro: number, pr: number): string | null => {
    if (reino.pr < pr) return "No alcanzan los PR para la guarnición";
    if (!pagar(oro)) return "No alcanza el oro";
    reino.pr -= pr;
    return null;
  };
  const limpiar = (l: Lugar): void => void Object.assign(l, { duenio: null, edificio: null, obra: null, guarnicion: 0 });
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
      const l = estado.zonas[accion.zona]?.[accion.lugar];
      if (!l) return mal("Ese lugar no existe");
      if (l.duenio !== null) return mal("Ese lugar no está limpio");
      if (!Object.hasOwn(EDIFICIOS, accion.edificio)) return mal("Ese edificio no existe");
      // El primero de cada zona se levanta estando ahi; los demas se pueden ordenar de lejos.
      if (reino.zona !== accion.zona && !estado.zonas[accion.zona].some((o) => o.duenio === estado.activo)) return mal("Para entrar en una zona hay que estar ahí");
      if (ocupada(accion.zona)) return mal("Ya hay una obra en esa zona");
      if (estado.zonas[accion.zona].some((o) => o.duenio === estado.activo && o.edificio?.tipo === accion.edificio)) return mal("Ya tenés uno igual en esa zona");
      const error = costear(precioObra(estado, accion.edificio, 1), guarnicion(cfg, accion.zona, accion.lugar, 1));
      if (error) return mal(error);
      Object.assign(l, { duenio: estado.activo, guarnicion: guarnicion(cfg, accion.zona, accion.lugar, 1), obra: { tipo: accion.edificio, nivel: { por: estado.activo, mejora: "base" }, faltan: EDIFICIOS[accion.edificio].turnos } });
      return listo();
    }
    case "ampliar": {
      const l = propio(accion.zona, accion.lugar);
      if (!l?.edificio) return mal("Ahí no tenés un edificio");
      const { tipo, niveles: { length: nivel } } = l.edificio;
      if (nivel >= cfg.nivelMaximoEdificio) return mal("Ya está en su nivel máximo");
      if (ocupada(accion.zona)) return mal("Ya hay una obra en esa zona");
      if (accion.mejora !== "base" && accion.mejora !== "propia") return mal("Hay que elegir la mejora base o la propia");
      const error = costear(precioObra(estado, tipo, nivel + 1), guarnicion(cfg, accion.zona, accion.lugar, nivel + 1) - l.guarnicion);
      if (error) return mal(error);
      l.guarnicion = guarnicion(cfg, accion.zona, accion.lugar, nivel + 1);
      l.obra = { tipo, nivel: { por: estado.activo, mejora: accion.mejora }, faltan: EDIFICIOS[tipo].turnos };
      return listo();
    }
    case "demoler": {
      const l = propio(accion.zona, accion.lugar);
      if (!l?.edificio) return mal("Ahí no tenés un edificio");
      if (l.obra) return mal("No se puede demoler con una obra en curso");
      limpiar(l);
      return listo();
    }
    case "atacar": {
      if (!reino.zona) return mal("Primero hay que viajar a una zona");
      const l = estado.zonas[reino.zona][accion.lugar];
      if (!l) return mal("Ese lugar no existe");
      if (l.duenio === null) return mal("Ese lugar ya está limpio");
      if (l.duenio === estado.activo) return mal("Ese lugar ya es tuyo");
      const tomar = l.duenio !== VERDE && !accion.destruir;
      if (!accion.ejercito.length || accion.ejercito.length > cfg.cupo) return mal(`Entran de 1 a ${cfg.cupo} batallones`);
      const gasto = costoEjercito(accion.ejercito, reino.nivelTropa);
      if (gasto > reino.pr) return mal("No alcanzan los PR");
      if (tomar && gasto + l.guarnicion > reino.pr) return mal("No alcanzan los PR para dejar una guarnición");
      if (tomar && estado.zonas[reino.zona].some((o) => o.duenio === estado.activo && (o.edificio ?? o.obra)?.tipo === (l.edificio ?? l.obra)?.tipo)) return mal("Ya tenés uno igual en esa zona");
      const resultado = resolver(encargo(estado, cfg, accion.lugar, accion.ejercito));
      if ("error" in resultado) return mal(resultado.error);
      const evento: Evento = { tipo: "batalla", bando: estado.activo, zona: reino.zona, lugar: accion.lugar, contra: l.duenio, defensa: l.guarnicion, gasto, gana: resultado.gana, segundos: resultado.segundos, destruye: l.duenio !== VERDE && !tomar };
      // Lo que se manda se gasta entero, gane o pierda.
      reino.pr -= gasto;
      estado.batallas++;
      if (resultado.gana && tomar) {
        reino.pr -= l.guarnicion;
        // Una sola obra por zona: si ya habia una propia, la capturada se abandona.
        if (l.obra && l.edificio && ocupada(reino.zona)) l.obra = null;
        l.duenio = estado.activo;
      } else if (resultado.gana) {
        if (l.duenio !== VERDE) reino.oro += cfg.botin * Math.max(1, l.edificio?.niveles.length ?? 1);
        limpiar(l);
      }
      return listo([evento]);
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
