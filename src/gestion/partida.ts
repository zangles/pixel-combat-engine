/**
 * Reglas de la campania. Puro: un estado, una accion y el estado que resulta. No conoce pantallas, reloj ni guardado,
 * y no modifica lo que recibe. La misma semilla y las mismas acciones dan siempre la misma partida.
 */
import { agrupar, type Modificador } from "../modificadores.ts";
import { AZUL, ROJO, type Bando, type Tipo } from "../motor.ts";
import { EDIFICIOS, esPaso, IDS_SINERGIAS, SINERGIAS, ZONAS, type Config, type Efecto, type FichaEdificio, type FichaSinergia, type IdAjuste, type IdEdificio, type IdSinergia, type IdZona } from "./config.ts";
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
/** La EXP de cada sinergia descubierta. Es uno solo para los dos bandos y pasa de una era a la siguiente. */
export type Saber = Partial<Record<IdSinergia, number>>;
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
  sinergias: Saber;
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
  | { tipo: "batalla"; bando: Bando; zona: IdZona; lugar: number; contra: Faccion; defensa: number; gasto: number; gana: boolean; segundos: number; destruye: boolean; /** PR y oro que devuelven las sinergias. */ recupera: number; botin: number }
  /** nivel 1: recien descubierta. */
  | { tipo: "sinergia"; bando: Bando; zona: IdZona; id: IdSinergia; nivel: number }
  | { tipo: "cara"; bando: Bando };

/** Lo que devuelve aplicar. Con error, el estado es el mismo que entro. */
export type Paso = { estado: Estado; eventos: Evento[]; error?: string };

/** Una era nueva del mismo mundo hereda lo que se sabe de las sinergias. */
export function crearPartida(cfg: Config, semilla: string, primero: Bando, sinergias: Saber = {}): Paso {
  const reino = (): Reino => ({ ...cfg.inicio, zona: null, nivelTropa: 1 });
  const zonas = Object.fromEntries(
    ZONAS.map((z) => [z, cfg.goblins.map((guarnicion): Lugar => ({ duenio: VERDE, edificio: null, obra: null, guarnicion }))]),
  ) as Estado["zonas"];
  const estado: Estado = { version: cfg.version, semilla, primero, activo: primero, turno: 1, fase: "turno", reinos: [reino(), reino()], zonas, batallas: 0, sinergias: { ...sinergias } };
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

export const nivelSinergia = (exp: number, cfg: Config): number => Math.max(1, cfg.experiencia.filter((n) => exp >= n).length);

/** Las que dependen de algo que el juego todavia no tiene. Con el arbol, aca se mirara si el bando tiene la tecnologia. */
const disponible = (id: IdSinergia): boolean => !(SINERGIAS[id] as FichaSinergia).requiere;

/** Las parejas que un bando tiene completas en una zona. Un edificio en ampliacion cuenta; uno que todavia no se termino, no. */
export function sinergiasEn(lugares: Lugar[], bando: Bando): IdSinergia[] {
  const tipos = new Set(lugares.flatMap((l) => (l.duenio === bando && l.edificio ? [l.edificio.tipo] : [])));
  return tipos.size < 2 ? [] : IDS_SINERGIAS.filter((id) => disponible(id) && SINERGIAS[id].partes.every((p) => tipos.has(p)));
}

/** Los efectos de las sinergias de un bando, uno por zona que la tenga. */
export function efectosDeSinergias(estado: Estado, bando: Bando, cfg: Config, zonas: readonly IdZona[] = ZONAS): { efecto: Efecto; veces: number }[] {
  return zonas.flatMap((z) => sinergiasEn(estado.zonas[z], bando)).flatMap((id) =>
    (SINERGIAS[id] as FichaSinergia).efectos.map((efecto) => ({ efecto, veces: nivelSinergia(estado.sinergias[id] ?? 0, cfg) })));
}
const sumaAjuste = (estado: Estado, bando: Bando, cfg: Config, id: IdAjuste): number =>
  efectosDeSinergias(estado, bando, cfg).reduce((s, { efecto, veces }) => (efecto.ajuste?.id === id ? s + efecto.ajuste.valor * veces : s), 0);
/** Un precio del bando activo con su descuento. */
const rebajar = (estado: Estado, cfg: Config, id: IdAjuste, precio: number): number =>
  Math.ceil((precio * (100 - Math.min(cfg.descuentoMaximo, sumaAjuste(estado, estado.activo, cfg, id)))) / 100);

/** Todas las copias de un edificio producen, y todas las de una sinergia. */
export function ingresos(estado: Estado, bando: Bando, cfg: Config): { oro: number; pr: number } {
  const total = { ...cfg.renta };
  for (const e of edificiosDe(estado, bando)) {
    const { oro, pr } = produccion(e);
    total.oro += oro;
    total.pr += pr;
  }
  for (const { efecto, veces } of efectosDeSinergias(estado, bando, cfg)) {
    total.oro += (efecto.oro ?? 0) * veces;
    total.pr += (efecto.pr ?? 0) * veces;
  }
  return total;
}

/** Los efectos con los que pelea un bando: los de todos sus edificios y sinergias, sumados. */
export function mejoras(estado: Estado, bando: Bando, cfg: Config): Modificador[] {
  const efectos = [...edificiosDe(estado, bando).flatMap(beneficios), ...efectosDeSinergias(estado, bando, cfg)];
  return agrupar(efectos.flatMap(({ efecto: { combate }, veces }) => (combate ? [{ ...combate, valor: combate.valor * veces }] : [])));
}
/** Lo que le sale al bando activo llevar un edificio a ese nivel, con sus descuentos. */
export const precioObra = (estado: Estado, cfg: Config, tipo: IdEdificio, nivel: number): number =>
  rebajar(estado, cfg, nivel === 1 ? "construir" : "ampliar", EDIFICIOS[tipo].oro * nivel);
export const turnosObra = (estado: Estado, cfg: Config, tipo: IdEdificio): number =>
  Math.ceil(EDIFICIOS[tipo].turnos / (1 + sumaAjuste(estado, estado.activo, cfg, "ritmo") / 100));
export const precioPR = (estado: Estado, cfg: Config, cantidad: number): number => rebajar(estado, cfg, "reclutar", cantidad * cfg.precioPR);

/** Por que un bando no puede levantar ese edificio en ese lugar, aparte de lo que cuesta. null: puede. */
export function vedado(estado: Estado, zona: IdZona, lugar: number, id: IdEdificio): string | null {
  const { grupo }: FichaEdificio = EDIFICIOS[id];
  if (esPaso(zona, lugar) !== (id === "puente")) return esPaso(zona, lugar) ? "Sobre el río solo va el Puente" : "El Puente solo va sobre el río";
  if (grupo === "reserva") return "Todavía no está en el juego";
  if (grupo === "heroe" && estado.activo !== AZUL) return "Solo lo construye el héroe";
  if (grupo === "villano" && estado.activo !== ROJO) return "Solo lo construye el villano";
  if (typeof grupo === "object" && "zona" in grupo && grupo.zona !== zona) return `Solo se construye en ${grupo.zona}`;
  return null;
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
    atacante: { bando: activo, ejercito, nivelTropa: estado.reinos[activo].nivelTropa, mejoras: mejoras(estado, activo, cfg) },
    defensor: l.duenio === VERDE
      ? { pr: l.guarnicion, nivelTropa: 1, mejoras: [] }
      : { pr: l.guarnicion, nivelTropa: estado.reinos[rival].nivelTropa, mejoras: agrupar([
          ...mejoras(estado, rival, cfg),
          { atributo: "defensa", valor: cfg.defensa * Math.max(1, l.edificio?.niveles.length ?? 1) + sumaAjuste(estado, rival, cfg, "muralla") },
          { atributo: "ataque", valor: sumaAjuste(estado, rival, cfg, "emboscada") },
        ]) },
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

/** Anota las parejas nuevas del bando activo. Pueden salir de terminar una obra o de tomar un edificio. */
function descubrir(estado: Estado): Evento[] {
  return ZONAS.flatMap((zona) => sinergiasEn(estado.zonas[zona], estado.activo).flatMap((id): Evento[] => {
    if (id in estado.sinergias) return [];
    estado.sinergias[id] = 0;
    return [{ tipo: "sinergia", bando: estado.activo, zona, id, nivel: 1 }];
  }));
}

/** Cada zona que tiene la pareja le suma 1 de EXP. */
function practicar(estado: Estado, cfg: Config): Evento[] {
  return ZONAS.flatMap((zona) => sinergiasEn(estado.zonas[zona], estado.activo).flatMap((id): Evento[] => {
    const antes = estado.sinergias[id] ?? 0;
    estado.sinergias[id] = antes + 1;
    const nivel = nivelSinergia(antes + 1, cfg);
    return nivel > nivelSinergia(antes, cfg) ? [{ tipo: "sinergia", bando: estado.activo, zona, id, nivel }] : [];
  }));
}

function cerrarTurno(estado: Estado, cfg: Config): Evento[] {
  return [...practicar(estado, cfg), ...avanzar(estado, cfg)];
}
function avanzar(estado: Estado, cfg: Config): Evento[] {
  const fin = estado.turno % cfg.turnosPorCara === 0;
  if (!fin) {
    estado.turno++;
    return empezarTurno(estado, cfg);
  }
  const bando = estado.activo;
  // Al terminar su cara sale del mapa: en la proxima vuelta entra otra vez desde el cuartel.
  estado.reinos[bando].zona = null;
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
  const listo = (eventos: Evento[] = []): Paso => ({ estado, eventos: estado.fase === "turno" ? [...eventos, ...descubrir(estado)] : eventos });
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
      if (!pagar(precioPR(estado, cfg, accion.cantidad))) return mal("No alcanza el oro");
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
      const error = costear(precioObra(estado, cfg, accion.edificio, 1), guarnicion(cfg, accion.lugar, 1));
      if (error) return mal(error);
      Object.assign(l, { duenio: estado.activo, guarnicion: guarnicion(cfg, accion.lugar, 1), obra: { tipo: accion.edificio, nivel: { por: estado.activo, mejora: accion.mejora }, faltan: turnosObra(estado, cfg, accion.edificio) } });
      return listo();
    }
    case "ampliar": {
      const l = propio(accion.zona, accion.lugar);
      if (!l?.edificio) return mal("Ahí no tenés un edificio");
      const { tipo, niveles: { length: nivel } } = l.edificio;
      if (nivel >= cfg.nivelMaximoEdificio) return mal("Ya está en su nivel máximo");
      if (ocupada(accion.zona)) return mal("Ya hay una obra en esa zona");
      if (!elige(accion.mejora)) return mal("Hay que elegir la mejora base o la propia");
      const error = costear(precioObra(estado, cfg, tipo, nivel + 1), guarnicion(cfg, accion.lugar, nivel + 1) - l.guarnicion);
      if (error) return mal(error);
      l.guarnicion = guarnicion(cfg, accion.lugar, nivel + 1);
      l.obra = { tipo, nivel: { por: estado.activo, mejora: accion.mejora }, faltan: turnosObra(estado, cfg, tipo) };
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
      const evento: Extract<Evento, { tipo: "batalla" }> = { tipo: "batalla", bando: estado.activo, zona: reino.zona, lugar: accion.lugar, contra: l.duenio, defensa: l.guarnicion, gasto, gana: resultado.gana, segundos: resultado.segundos, destruye: l.duenio !== VERDE && !tomar, recupera: 0, botin: 0 };
      // Lo que se manda se gasta entero, gane o pierda. Solo una sinergia devuelve algo.
      const { propias = 0, rivales = 0 } = resultado.bajas ?? {};
      const vuelve = (id: IdAjuste, pr: number) => Math.round((pr * Math.min(100, sumaAjuste(estado, estado.activo, cfg, id))) / 100);
      evento.recupera = vuelve("bajas", propias) + vuelve("cosecha", rivales);
      evento.botin = resultado.gana ? sumaAjuste(estado, estado.activo, cfg, "botin") : 0;
      reino.pr += evento.recupera - gasto;
      reino.oro += evento.botin;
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
  // Las partidas de antes de las sinergias no traen el registro: lo que ya tengan armado se descubre al seguir.
  // Y las que se anotaron antes de tiempo se olvidan: se descubriran con su tecnologia.
  estado.sinergias = Object.fromEntries(Object.entries(estado.sinergias ?? {}).filter(([id]) => id in SINERGIAS && disponible(id as IdSinergia)));
  const tipos = Object.values(estado.zonas).flat().flatMap((l) => [l.edificio?.tipo, l.obra?.tipo]);
  if (tipos.some((t) => t && !(t in EDIFICIOS))) throw new Error("La partida tiene un edificio que ya no existe");
  return estado;
}
