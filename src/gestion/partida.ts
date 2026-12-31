/**
 * Reglas de la campania. Puro: un estado, una accion y el estado que resulta. No conoce pantallas, reloj ni guardado,
 * y no modifica lo que recibe. La misma semilla y las mismas acciones dan siempre la misma partida.
 */
import type { Modificador } from "../modificadores.ts";
import { AZUL, ROJO, type Bando, type Tipo } from "../motor.ts";
import { EDIFICIOS, esPaso, partesDe, ZONAS, type Config, type Efecto, type FichaEdificio, type IdEdificio, type IdZona } from "./config.ts";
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
  nivelTropa: number;
}
/** giro: la moneda paso al otro y todavia no empezo su turno. turno: se juega. decision: termino la vuelta. duelo: se cerro la era. */
export type Fase = "giro" | "turno" | "decision" | "duelo";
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
  /** Despues de girar la moneda, abre la cara del que entra. */
  | { tipo: "entrar" }
  | { tipo: "comprarPR"; cantidad: number }
  | { tipo: "entrenar" }
  | { tipo: "construir"; zona: IdZona; lugar: number; edificio: IdEdificio; mejora: Nivel["mejora"] }
  /** Cada nivel, tambien el primero, elige entre la mejora base y la del propio bando. */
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
  const reino = (): Reino => ({ ...cfg.inicio, zona: null, nivelTropa: 1 });
  const zonas = Object.fromEntries(
    ZONAS.map((z) => [z, cfg.goblins.map((guarnicion): Lugar => ({ duenio: VERDE, edificio: null, obra: null, guarnicion }))]),
  ) as Estado["zonas"];
  const estado: Estado = { version: cfg.version, semilla, primero, activo: primero, turno: 1, fase: "turno", reinos: [reino(), reino()], zonas, batallas: 0 };
  return { estado, eventos: [abrirTurno(estado, cfg)] };
}

/** De quien es la zona: de quien tenga la mayoria de los lugares. null si no la tiene nadie. */
export function duenioDeZona(lugares: Lugar[]): Faccion | null {
  for (const f of [AZUL, ROJO, VERDE] as const) if (lugares.filter((l) => l.duenio === f).length > lugares.length / 2) return f;
  return null;
}

/** PR que defienden un edificio de ese nivel en ese lugar. */
export const guarnicion = (cfg: Config, lugar: number, nivel: number): number => Math.ceil(cfg.goblins[lugar] * cfg.guarnicion[nivel - 1]);

const edificiosDe = (estado: Estado, bando: Bando): Edificio[] =>
  Object.values(estado.zonas).flat().flatMap((l) => (l.duenio === bando && l.edificio ? [l.edificio] : []));

const elige = (m: unknown): boolean => m === "base" || m === "propia";
const CLASES = ["base", "astral", "umbral"] as const;
export type Clase = (typeof CLASES)[number];
export const claseDe = ({ por, mejora }: Nivel): Clase => (mejora === "base" ? "base" : por === AZUL ? "astral" : "umbral");

/** De quien es el aspecto del edificio: del que mas influencia tiene. Si estan iguales, del duenio. */
export function influye({ duenio, edificio }: Lugar): Bando {
  const niveles = edificio?.niveles ?? [];
  const diferencia = niveles.filter((n) => n.por === AZUL).length * 2 - niveles.length;
  return diferencia > 0 ? AZUL : diferencia < 0 ? ROJO : duenio === ROJO ? ROJO : AZUL;
}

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

/** Los efectos con los que pelea un bando: de cada mejora de cada tipo de edificio cuenta la mejor copia. */
export function mejoras(estado: Estado, bando: Bando): Modificador[] {
  const mejor = new Map<string, Modificador>();
  for (const e of edificiosDe(estado, bando)) for (const { clase, veces, efecto } of beneficios(e)) {
    if (!efecto.combate) continue;
    const clave = `${e.tipo}/${clase}`;
    const valor = efecto.combate.valor * veces;
    if (valor > (mejor.get(clave)?.valor ?? 0)) mejor.set(clave, { ...efecto.combate, valor });
  }
  return [...mejor.values()];
}

export const precioObra = (tipo: IdEdificio, nivel: number): number => EDIFICIOS[tipo].oro * nivel;

/** Por que un bando no puede levantar ese edificio en ese lugar, aparte de lo que cuesta. null: puede. */
export function vedado(estado: Estado, zona: IdZona, lugar: number, id: IdEdificio): string | null {
  const { grupo }: FichaEdificio = EDIFICIOS[id];
  if (esPaso(zona, lugar) !== (id === "puente")) return esPaso(zona, lugar) ? "Sobre el río solo va el Puente" : "El Puente solo va sobre el río";
  if (grupo === "heroe" && estado.activo !== AZUL) return "Solo lo construye el héroe";
  if (grupo === "villano" && estado.activo !== ROJO) return "Solo lo construye el villano";
  if (typeof grupo === "object" && "zona" in grupo && grupo.zona !== zona) return `Solo se construye en ${grupo.zona}`;
  const faltan = partesDe(id)?.filter((p) => !estado.zonas[zona].some((l) => l.duenio === estado.activo && l.edificio?.tipo === p)) ?? [];
  return faltan.length ? `Falta tener acá: ${faltan.map((p) => EDIFICIOS[p].nombre).join(" y ")}` : null;
}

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
  if (bando === estado.primero) {
    pasarMoneda(estado);
  } else estado.fase = "decision"; // el turno siguiente no se abre ni se cobra hasta decidir
  return [{ tipo: "cara", bando }];
}

function pasarMoneda(estado: Estado): void {
  estado.activo = estado.activo === AZUL ? ROJO : AZUL;
  estado.turno++;
  estado.fase = "giro";
}

const FASE: Partial<Record<Accion["tipo"], Fase>> = { entrar: "giro", seguir: "decision", duelo: "decision" };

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
    case "entrar":
      return listo(empezarTurno(estado, cfg));
    case "comprarPR":
      if (!Number.isInteger(accion.cantidad) || accion.cantidad < 1) return mal("La cantidad tiene que ser un entero positivo");
      if (!pagar(accion.cantidad * cfg.precioPR)) return mal("No alcanza el oro");
      reino.pr += accion.cantidad;
      return listo();
    case "entrenar":
      if (reino.nivelTropa >= cfg.nivelMaximoTropa) return mal("La tropa ya está en su nivel máximo");
      if (!pagar(cfg.entrenar[reino.nivelTropa - 1])) return mal("No alcanza el oro");
      reino.nivelTropa++;
      return listo();
    case "construir": {
      const l = estado.zonas[accion.zona]?.[accion.lugar];
      if (!l) return mal("Ese lugar no existe");
      if (l.duenio !== null) return mal("Ese lugar no está limpio");
      if (!Object.hasOwn(EDIFICIOS, accion.edificio)) return mal("Ese edificio no existe");
      if (!elige(accion.mejora)) return mal("Hay que elegir la mejora base o la propia");
      const veto = vedado(estado, accion.zona, accion.lugar, accion.edificio);
      if (veto) return mal(veto);
      // El primero de cada zona se levanta estando ahi; los demas se pueden ordenar de lejos.
      if (reino.zona !== accion.zona && !estado.zonas[accion.zona].some((o) => o.duenio === estado.activo)) return mal("Para entrar en una zona hay que estar ahí");
      if (ocupada(accion.zona)) return mal("Ya hay una obra en esa zona");
      if (estado.zonas[accion.zona].some((o) => o.duenio === estado.activo && o.edificio?.tipo === accion.edificio)) return mal("Ya tenés uno igual en esa zona");
      const error = costear(precioObra(accion.edificio, 1), guarnicion(cfg, accion.lugar, 1));
      if (error) return mal(error);
      Object.assign(l, { duenio: estado.activo, guarnicion: guarnicion(cfg, accion.lugar, 1), obra: { tipo: accion.edificio, nivel: { por: estado.activo, mejora: accion.mejora }, faltan: EDIFICIOS[accion.edificio].turnos } });
      return listo();
    }
    case "ampliar": {
      const l = propio(accion.zona, accion.lugar);
      if (!l?.edificio) return mal("Ahí no tenés un edificio");
      const { tipo, niveles: { length: nivel } } = l.edificio;
      if (nivel >= cfg.nivelMaximoEdificio) return mal("Ya está en su nivel máximo");
      if (ocupada(accion.zona)) return mal("Ya hay una obra en esa zona");
      if (!elige(accion.mejora)) return mal("Hay que elegir la mejora base o la propia");
      const error = costear(precioObra(tipo, nivel + 1), guarnicion(cfg, accion.lugar, nivel + 1) - l.guarnicion);
      if (error) return mal(error);
      l.guarnicion = guarnicion(cfg, accion.lugar, nivel + 1);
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
