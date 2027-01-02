/**
 * Reglas de la campania. Puro: un estado, una accion y el estado que resulta. No conoce pantallas, reloj ni guardado,
 * y no modifica lo que recibe. La misma semilla y las mismas acciones dan siempre la misma partida.
 */
import { descubrir as descubrirNodos, seAmplio, nodoDe, plantar, type Arbol } from "../arbol/arbol.ts";
import { valoresDe } from "../arbol/condiciones.ts";
import { crearAzar } from "../azar.ts";
import { agrupar, type Modificador } from "../modificadores.ts";
import { AZUL, ROJO, VERSION_MOTOR, type Bando } from "../motor.ts";
import { EDIFICIOS, esPaso, IDS_SINERGIAS, porteDe, SINERGIAS, ZONAS, type Config, type Efecto, type FichaEdificio, type FichaSinergia, type IdAjuste, type IdEdificio, type IdSinergia, type IdZona } from "./config.ts";
import { efectosDelArbol } from "./bonus.ts";
import { condicionesDe } from "./condiciones.ts";
import { capturar, cerrarInvestigacion, nuevaInvestigacion, ordenar, procesarCola, type EventoPI, type Investigacion, type Orden } from "./investigacion.ts";
import { contenido } from "../arbol/nodos.ts";
import { encargoFinal, nivelFinal, presupuestoFinal } from "./final.ts";
import { sortearMundo, sortearNombres } from "./personajes.ts";
import { costoEjercito, nivelPara, pelear, type Batallon, type Encargo, type Resolver } from "./pelea.ts";

export const VERDE = 2;
/** Azul, rojo o los goblins. */
export type Faccion = Bando | typeof VERDE;

/** Un nivel de un edificio: quien lo pago y que eligio. Las mejoras quedan aunque el edificio cambie de manos. */
export interface Nivel { por: Bando; mejora: "base" | "propia" }
export interface Edificio { identidad?: string; tipo: IdEdificio; niveles: Nivel[] }

export interface Lugar {
  /** null: esta limpio. Es de quien construya primero, sin pelear. */
  duenio: Faccion | null;
  edificio: Edificio | null;
  /** Construccion o ampliacion. Mientras tanto rinde el nivel anterior. Una reconstruccion devuelve todos los niveles juntos. */
  obra: { tipo: IdEdificio; nivel: Nivel; faltan: number; reconstruye?: Nivel[] } | null;
  /** Lo que quedo de un edificio de la era anterior. Se reconstruye, o se pierde al levantar otra cosa. */
  ruina?: Edificio;
  /** PR que lo defienden. Si aguanta un ataque quedan completos; si cae, se pierden enteros. */
  guarnicion: number;
}
export interface Reino {
  oro: number;
  pr: number;
  /** null: en su cuartel general, fuera del mapa. */
  zona: IdZona | null;
  /** El tamanio de sus batallones, del 1 al 5; el 5 es el completo del simulador. Lo va a subir la tecnologia: el oro no. */
  nivelTropa: number;
}
/** giro: la moneda paso al otro y todavia no empezo su turno. turno: se juega. decision: termino la vuelta. fin: se peleo la batalla final. mundo: el jugador lo dio por terminado. */
export type Fase = "giro" | "turno" | "decision" | "fin" | "mundo";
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
  arbol: Arbol;
  investigacion: [Investigacion, Investigacion];
  ruinasCobradas: string[];
  /** La mayor Grandeza que alcanzo cada bando en esta era. */
  grandeza: [number, number];
  /** El nombre del mundo. Lo elige el jugador al empezar y sigue en todas sus eras. */
  mundo: string;
  /** El heroe y el villano de esta era. */
  nombres: [string, string];
  /** Edificios que dejaron de existir en esta era. Tambien pueden quedar en ruinas para la siguiente. */
  restos: Resto[];
  /** Lo que paso en esta era, en orden. Es de donde salen las cronicas. */
  hechos: Hecho[];
  /** Las eras cerradas de este mundo, tambien la que se acaba de pelear. */
  eras: Era[];
}
export interface Resto { zona: IdZona; lugar: number; edificio: Edificio }
/** Lo que se recuerda: obras, batallas y sinergias. Los turnos y los cobros no. */
export type Hecho = { turno: number } & Extract<Evento, { tipo: "obra" | "batalla" | "sinergia" | "demolicion" }>;
/** Como llego un bando a la batalla final. */
export interface Balance { oro: number; pr: number; nivelTropa: number; zonas: number; lugares: number; niveles: number }
export interface Era {
  semilla: string;
  primero: Bando;
  turnos: number;
  vencedor: Bando;
  nombres: [string, string];
  reinos: [Balance, Balance];
  hechos: Hecho[];
  /** La batalla final completa: con la misma version del motor se puede volver a ver igual. */
  final: { encargo: Encargo; motor: number; segundos: number; bajas?: { propias: number; rivales: number } };
}

export type Accion =
  /** Despues de girar la moneda, abre la cara del que entra. */
  | { tipo: "entrar" }
  | { tipo: "comprarPR"; cantidad: number }
  | { tipo: "construir"; zona: IdZona; lugar: number; edificio: IdEdificio; mejora: Nivel["mejora"] }
  /** Cada nivel, tambien el primero, elige entre la mejora base y la del propio bando. */
  | { tipo: "ampliar"; zona: IdZona; lugar: number; mejora: Nivel["mejora"] }
  /** Devuelve una ruina a como estaba, con sus niveles, mejoras e influencia. */
  | { tipo: "reconstruir"; zona: IdZona; lugar: number }
  | { tipo: "demoler"; zona: IdZona; lugar: number }
  /** Ataca en la zona donde esta. Al rival se le puede tomar el edificio, pagando su guarnicion, o destruirlo. */
  | { tipo: "atacar"; lugar: number; ejercito: Batallon[]; destruir?: boolean }
  | Orden
  /** Viajar y esperar cierran el turno. */
  | { tipo: "viajar"; zona: IdZona }
  | { tipo: "esperar" }
  | { tipo: "seguir" }
  /** Cierra la era con los dos ejercitos ya armados. `jugador` es quien los comando a mano; el empate es del otro. */
  | { tipo: "final"; jugador: Bando; ejercitos: [Batallon[], Batallon[]] }
  /** Otra era del mismo mundo, o el final del mundo. */
  | { tipo: "era"; semilla: string; primero: Bando }
  | { tipo: "terminar" };

export type Evento =
  | EventoPI
  | { tipo: "turno"; turno: number; bando: Bando; oro: number; pr: number; pi: number }
  | { tipo: "obra"; bando: Bando; zona: IdZona; lugar: number; edificio: IdEdificio; nivel: number; reconstruido?: true }
  | { tipo: "demolicion"; bando: Bando; zona: IdZona; lugar: number; edificio: IdEdificio; nivel: number }
  | { tipo: "final"; vencedor: Bando; segundos: number }
  | { tipo: "batalla"; /** El edificio por el que se peleo, y su nivel. */ edificio?: IdEdificio; nivel?: number; bando: Bando; zona: IdZona; lugar: number; contra: Faccion; defensa: number; gasto: number; gana: boolean; segundos: number; destruye: boolean; /** PR y oro que devuelven las sinergias. */ recupera: number; botin: number }
  /** nivel 1: recien descubierta. */
  | { tipo: "sinergia"; bando: Bando; zona: IdZona; id: IdSinergia; nivel: number }
  /** El horizonte del conocimiento se amplio y dejo ver algo. Los numeros son la Grandeza conjunta. */
  | { tipo: "horizonte"; antes: number; ahora: number }
  /** Aparecio un nodo del arbol que estaba oculto. */
  | { tipo: "revelacion"; bando: Bando; nodo: string }
  | { tipo: "cara"; bando: Bando };

/** Lo que devuelve aplicar. Con error, el estado es el mismo que entro. */
export type Paso = { estado: Estado; eventos: Evento[]; error?: string };

/** Una era nueva del mismo mundo hereda su nombre, lo que se sabe de las sinergias y de las convergencias del arbol, y la memoria de las anteriores. */
export function crearPartida(cfg: Config, semilla: string, primero: Bando, { sinergias, eras, mundo, arbol }: Pick<Estado, "sinergias" | "eras" | "mundo"> & Partial<Pick<Estado, "arbol">> = { sinergias: {}, eras: [], mundo: sortearMundo(semilla) }): Paso {
  const reino = (): Reino => ({ ...cfg.inicio, zona: null, nivelTropa: 1 });
  const zonas = Object.fromEntries(
    ZONAS.map((z) => [z, cfg.goblins.map((guarnicion): Lugar => ({ duenio: VERDE, edificio: null, obra: null, guarnicion }))]),
  ) as Estado["zonas"];
  const estado: Estado = { version: cfg.version, semilla, primero, activo: primero, turno: 1, fase: "turno", reinos: [reino(), reino()],
    investigacion: [nuevaInvestigacion(cfg.investigacion.inicio), nuevaInvestigacion(cfg.investigacion.inicio)], ruinasCobradas: [],
    zonas, batallas: 0, sinergias: { ...sinergias }, hechos: [], restos: [], eras: [...eras], arbol: plantar(arbol?.vistos), grandeza: [0, 0], mundo, nombres: sortearNombres(semilla, eras.map((e) => e.nombres)) };
  return { estado, eventos: [abrirTurno(estado, cfg)] };
}

/**
 * Lo que queda de una era en la siguiente: en cada zona, la ruina de uno de los edificios que tuvo, al azar y en su mismo
 * lugar, ocupada por goblins. Cuentan tambien los que se perdieron, para que demoler lo flojo no asegure el mejor.
 */
function dejarRuinas(estado: Estado, anterior: Estado): void {
  for (const zona of ZONAS) {
    const hubo = [
      ...anterior.zonas[zona].flatMap(({ edificio }, lugar) => (edificio ? [{ edificio, lugar }] : [])),
      ...anterior.restos.filter((r) => r.zona === zona),
    ];
    if (!hubo.length) continue;
    const { edificio, lugar } = hubo[Math.floor(crearAzar(estado.semilla, `ruina/${zona}`)() * hubo.length)];
    estado.zonas[zona][lugar].ruina = edificio;
  }
}

/** De quien es la zona: de quien tenga la mayoria de los lugares. null si no la tiene nadie. */
export function duenioDeZona(lugares: Lugar[]): Faccion | null {
  for (const f of [AZUL, ROJO, VERDE] as const) if (lugares.filter((l) => l.duenio === f).length > lugares.length / 2) return f;
  return null;
}

/** PR que cuesta y defiende un edificio de ese nivel. */
export const guarnicion = (cfg: Config, tipo: IdEdificio, nivel: number): number => Math.ceil(cfg.porte[porteDe(tipo)] * cfg.guarnicion[nivel - 1]);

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
export function produccion(e: Edificio, cfg: Config) {
  const total = { oro: 0, pr: 0, pi: cfg.investigacion.produccion[e.tipo] ?? 0 };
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
/** Todo lo que un bando tiene ademas de sus edificios. El que recibe no sabe si vino de una sinergia o del arbol. */
const efectosDe = (estado: Estado, bando: Bando, cfg: Config) => [...efectosDeSinergias(estado, bando, cfg), ...efectosDelArbol(estado, bando, cfg)];
const sumaAjuste = (estado: Estado, bando: Bando, cfg: Config, id: IdAjuste): number =>
  efectosDe(estado, bando, cfg).reduce((s, { efecto, veces }) => (efecto.ajuste?.id === id ? s + efecto.ajuste.valor * veces : s), 0);
/** Un precio del bando activo con su descuento. */
const rebajar = (estado: Estado, cfg: Config, ids: IdAjuste[], precio: number): number =>
  Math.ceil((precio * (100 - Math.min(cfg.descuentoMaximo, ids.reduce((s, id) => s + sumaAjuste(estado, estado.activo, cfg, id), 0)))) / 100);

/** Todas las copias de un edificio producen, y todas las de una sinergia. */
export function ingresos(estado: Estado, bando: Bando, cfg: Config) {
  const total = { ...cfg.renta, pi: cfg.investigacion.cuartel };
  for (const e of edificiosDe(estado, bando)) {
    const { oro, pr, pi } = produccion(e, cfg);
    total.pi += pi;
    total.oro += oro;
    total.pr += pr;
  }
  for (const { efecto, veces } of efectosDe(estado, bando, cfg)) {
    total.oro += (efecto.oro ?? 0) * veces;
    total.pr += (efecto.pr ?? 0) * veces;
    total.pi += (efecto.pi ?? 0) * veces;
  }
  return total;
}

/** Los efectos con los que pelea un bando: los de sus edificios, sinergias y tecnologias, sumados. */
export function mejoras(estado: Estado, bando: Bando, cfg: Config): Modificador[] {
  const efectos = [...edificiosDe(estado, bando).flatMap(beneficios), ...efectosDe(estado, bando, cfg)];
  return agrupar(efectos.flatMap(({ efecto: { combate }, veces }) => (combate ? [{ ...combate, valor: combate.valor * veces }] : [])));
}
/**
 * Cuanto se desarrollo un reino. Los topes y pesos son los del documento de disenio, sin el equipo ni la investigacion.
 */
export function grandeza(estado: Estado, bando: Bando, cfg: Config): number {
  // Lo que da el arbol no cuenta: si no, investigar agrandaria solo el horizonte.
  estado = { ...estado, arbol: plantar() };
  const territorio = 30 * ZONAS.filter((z) => duenioDeZona(estado.zonas[z]) === bando).length;
  const niveles = edificiosDe(estado, bando).reduce((s, e) => s + e.niveles.length, 0);
  const renta = ingresos(estado, bando, cfg);
  const activas = new Set(ZONAS.flatMap((z) => sinergiasEn(estado.zonas[z], bando)));
  const bonos = mejoras(estado, bando, cfg).length + [...activas].reduce((s, id) => s + nivelSinergia(estado.sinergias[id] ?? 0, cfg), 0);
  return Math.min(150, territorio) + Math.min(200, 4 * niveles) + Math.min(150, 5 * (renta.oro - cfg.renta.oro) + 10 * (renta.pr - cfg.renta.pr)) + Math.min(200, 10 * bonos);
}

/** Lo que le sale al bando activo llevar un edificio a ese nivel, con sus descuentos. */
export const precioObra = (estado: Estado, cfg: Config, tipo: IdEdificio, nivel: number): number =>
  rebajar(estado, cfg, [nivel === 1 ? "construir" : "ampliar"], EDIFICIOS[tipo].oro * nivel);
/** Reconstruir cuesta una parte de todo el oro que llevo el edificio. */
export const precioRuina = (estado: Estado, cfg: Config, { tipo, niveles }: Edificio): number =>
  rebajar(estado, cfg, ["construir", "reconstruir"], (EDIFICIOS[tipo].oro * niveles.reduce((s, _, i) => s + i + 1, 0) * cfg.reconstruir) / 100);
export const turnosObra = (estado: Estado, cfg: Config, tipo: IdEdificio): number =>
  Math.max(1, Math.ceil(EDIFICIOS[tipo].turnos / (1 + sumaAjuste(estado, estado.activo, cfg, "ritmo") / 100)) - sumaAjuste(estado, estado.activo, cfg, "apuro"));
export const precioPR = (estado: Estado, cfg: Config, cantidad: number): number => rebajar(estado, cfg, ["reclutar"], cantidad * cfg.precioPR);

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

/** Los PR que se pueden mandar, como mucho, a la batalla por un lugar. Por un edificio, los mismos que pago quien lo defiende. */
export const topeDe = (cfg: Config, { duenio, guarnicion: pr }: Lugar, lugar: number): number => (duenio === VERDE ? cfg.tope.goblins[lugar] : pr);
/** Lo grandes que son los batallones de un bando, de 1 a 5. Sube con la tecnologia. */
export const nivelTropa = (estado: Estado, bando: Bando, cfg: Config): number => Math.min(5, estado.reinos[bando].nivelTropa + sumaAjuste(estado, bando, cfg, "tropa"));
/** El nivel de los batallones con los que un bando pelea por ese lugar. */
export const nivelEn = (estado: Estado, cfg: Config, bando: Bando, l: Lugar, lugar: number): number => nivelPara(nivelTropa(estado, bando, cfg), topeDe(cfg, l, lugar));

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
    atacante: { bando: activo, ejercito, nivelTropa: nivelEn(estado, cfg, activo, l, lugar), mejoras: mejoras(estado, activo, cfg) },
    defensor: l.duenio === VERDE
      ? { pr: l.guarnicion, nivelTropa: 1, mejoras: [] }
      : { pr: l.guarnicion, nivelTropa: nivelEn(estado, cfg, rival, l, lugar), mejoras: agrupar([
          ...mejoras(estado, rival, cfg),
          { atributo: "defensa", valor: cfg.defensa * Math.max(1, l.edificio?.niveles.length ?? 1) + sumaAjuste(estado, rival, cfg, "muralla") },
          { atributo: "ataque", valor: sumaAjuste(estado, rival, cfg, "emboscada") },
        ]) },
  };
}

function abrirTurno(estado: Estado, cfg: Config): Evento {
  const reino = estado.reinos[estado.activo];
  const { oro, pr, pi } = ingresos(estado, estado.activo, cfg);
  estado.investigacion[estado.activo].pi += pi;
  reino.oro += oro;
  reino.pr += pr;
  return { tipo: "turno", turno: estado.turno, bando: estado.activo, oro, pr, pi };
}

/** Primero termina las obras y despues cobra: lo que se inaugura ya rinde ese turno. */
function empezarTurno(estado: Estado, cfg: Config): Evento[] {
  const eventos: Evento[] = [];
  for (const zona of ZONAS) estado.zonas[zona].forEach((l, lugar) => {
    if (l.duenio !== estado.activo || !l.obra || --l.obra.faltan > 0) return;
    const { tipo, nivel, reconstruye } = l.obra;
    l.edificio = { ...l.edificio, tipo, niveles: reconstruye ?? [...(l.edificio?.niveles ?? []), nivel] };
    l.obra = null;
    eventos.push({ tipo: "obra", bando: estado.activo, zona, lugar, edificio: tipo, nivel: l.edificio.niveles.length, ...(reconstruye ? { reconstruido: true } : {}) });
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

function revelar(estado: Estado, cfg: Config, valores = valoresDe(condicionesDe(estado, estado.activo, cfg))): Evento[] {
  const bando = estado.activo;
  const vistos = estado.arbol.vistos.length;
  estado.arbol = descubrirNodos(estado.arbol, bando, valores);
  return estado.arbol.vistos.slice(vistos).map((nodo) => ({ tipo: "revelacion", bando, nodo }));
}

function cerrarTurno(estado: Estado, cfg: Config): Evento[] {
  const eventos: Evento[] = cerrarInvestigacion(estado, cfg);
  if (eventos.length) eventos.push(...revelar(estado, cfg), ...descubrir(estado));
  return [...eventos, ...practicar(estado, cfg), ...avanzar(estado, cfg)];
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

const FASE: Partial<Record<Accion["tipo"], Fase>> = { entrar: "giro", seguir: "decision", final: "decision", era: "fin", terminar: "fin" };

function balance(estado: Estado, bando: Bando, cfg: Config): Balance {
  const { oro, pr } = estado.reinos[bando];
  const edificios = edificiosDe(estado, bando);
  return {
    oro, pr, nivelTropa: nivelTropa(estado, bando, cfg), lugares: edificios.length,
    zonas: ZONAS.filter((z) => duenioDeZona(estado.zonas[z]) === bando).length,
    niveles: edificios.reduce((s, e) => s + e.niveles.length, 0),
  };
}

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
  /** Una ruina tapada por goblins sigue ahi cuando se van. */
  const limpiar = (l: Lugar, zona: IdZona, lugar: number): void => {
    if (l.edificio) estado.restos.push({ zona, lugar, edificio: l.edificio });
    Object.assign(l, { duenio: null, edificio: null, obra: null, guarnicion: 0 });
  };
  /** Para empezar una obra en un lugar limpio. Devuelve que lo impide. */
  const impideObra = (zona: IdZona, tipo: IdEdificio): string | null => {
    // El primero de cada zona se levanta estando ahi; los demas se pueden ordenar de lejos.
    if (reino.zona !== zona && !estado.zonas[zona].some((o) => o.duenio === estado.activo)) return "Para entrar en una zona hay que estar ahí";
    if (ocupada(zona)) return "Ya hay una obra en esa zona";
    if (estado.zonas[zona].some((o) => o.duenio === estado.activo && o.edificio?.tipo === tipo)) return "Ya tenés uno igual en esa zona";
    return null;
  };
  const listo = (eventos: Evento[] = []): Paso => {
    if (estado.fase === "turno") eventos = [...eventos, ...descubrir(estado)];
    // Lo que se inaugura es del turno que se abre; lo demas, del que se estaba jugando.
    for (const e of eventos) if (e.tipo === "obra" || e.tipo === "batalla" || e.tipo === "sinergia" || e.tipo === "demolicion") estado.hechos.push({ turno: e.tipo === "obra" ? estado.turno : previo.turno, ...e });
    // Con la memoria al dia, se mira hasta donde llego el reino y si algo nuevo aparecio en el arbol.
    if (["turno", "giro", "decision"].includes(estado.fase)) {
      const yo = estado.activo;
      const total = ([a, b]: [number, number]) => a + b;
      const antes = valoresDe(condicionesDe(previo, yo, cfg));
      for (const b of [AZUL, ROJO] as const) estado.grandeza[b] = Math.max(estado.grandeza[b], grandeza(estado, b, cfg));
      const ahora = valoresDe(condicionesDe(estado, yo, cfg));
      if (seAmplio(estado.arbol, yo, antes, ahora)) eventos = [...eventos, { tipo: "horizonte", antes: total(previo.grandeza), ahora: total(estado.grandeza) }];
      if (estado.fase !== "turno") return { estado, eventos };
      eventos.push(...revelar(estado, cfg, ahora));
      // La cola ve también los hechos de las obras recién inauguradas.
      if (eventos.some((e) => e.tipo === "turno" || e.tipo === "recompensa" || e.tipo === "batalla") && estado.investigacion[yo].cola.length) {
        eventos.push(...procesarCola(estado, cfg), ...revelar(estado, cfg));
      }
    }
    return { estado, eventos };
  };
  const propio = (zona: IdZona, lugar: number): Lugar | null => {
    const l = estado.zonas[zona]?.[lugar];
    return l?.duenio === estado.activo ? l : null;
  };
  // Una obra por zona y por bando, y las que sume la tecnologia.
  const ocupada = (zona: IdZona): boolean => estado.zonas[zona].filter((l) => l.duenio === estado.activo && l.obra).length > sumaAjuste(estado, estado.activo, cfg, "obras");

  switch (accion.tipo) {
    case "entrar":
      return listo(empezarTurno(estado, cfg));
    case "comprarPR":
      if (!Number.isInteger(accion.cantidad) || accion.cantidad < 1) return mal("La cantidad tiene que ser un entero positivo");
      if (!pagar(precioPR(estado, cfg, accion.cantidad))) return mal("No alcanza el oro");
      reino.pr += accion.cantidad;
      return listo();
    case "construir": {
      const l = estado.zonas[accion.zona]?.[accion.lugar];
      if (!l) return mal("Ese lugar no existe");
      if (l.duenio !== null) return mal("Ese lugar no está limpio");
      if (!Object.hasOwn(EDIFICIOS, accion.edificio)) return mal("Ese edificio no existe");
      if (!elige(accion.mejora)) return mal("Hay que elegir la mejora base o la propia");
      const veto = vedado(estado, accion.zona, accion.lugar, accion.edificio);
      if (veto) return mal(veto);
      const pr = guarnicion(cfg, accion.edificio, 1);
      const error = impideObra(accion.zona, accion.edificio) ?? costear(precioObra(estado, cfg, accion.edificio, 1), pr);
      if (error) return mal(error);
      delete l.ruina;
      Object.assign(l, { duenio: estado.activo, guarnicion: pr, obra: { tipo: accion.edificio, nivel: { por: estado.activo, mejora: accion.mejora }, faltan: turnosObra(estado, cfg, accion.edificio) } });
      return listo();
    }
    case "reconstruir": {
      const l = estado.zonas[accion.zona]?.[accion.lugar];
      if (!l?.ruina) return mal("Ahí no hay una ruina");
      if (l.duenio !== null) return mal("Ese lugar no está limpio");
      const { tipo, niveles } = l.ruina;
      const pr = guarnicion(cfg, tipo, niveles.length);
      const error = impideObra(accion.zona, tipo) ?? costear(precioRuina(estado, cfg, l.ruina), pr);
      if (error) return mal(error);
      const premios = capturar(estado, cfg, accion.zona, accion.lugar, l.ruina, true);
      delete l.ruina;
      Object.assign(l, { duenio: estado.activo, guarnicion: pr, obra: { tipo, nivel: niveles.at(-1)!, faltan: turnosObra(estado, cfg, tipo), reconstruye: niveles } });
      return listo(premios);
    }
    case "ampliar": {
      const l = propio(accion.zona, accion.lugar);
      if (!l?.edificio) return mal("Ahí no tenés un edificio");
      const { tipo, niveles: { length: nivel } } = l.edificio;
      if (nivel >= cfg.nivelMaximoEdificio) return mal("Ya está en su nivel máximo");
      if (ocupada(accion.zona)) return mal("Ya hay una obra en esa zona");
      if (!elige(accion.mejora)) return mal("Hay que elegir la mejora base o la propia");
      const error = costear(precioObra(estado, cfg, tipo, nivel + 1), Math.max(0, guarnicion(cfg, tipo, nivel + 1) - l.guarnicion));
      if (error) return mal(error);
      l.guarnicion = Math.max(l.guarnicion, guarnicion(cfg, tipo, nivel + 1));
      l.obra = { tipo, nivel: { por: estado.activo, mejora: accion.mejora }, faltan: turnosObra(estado, cfg, tipo) };
      return listo();
    }
    case "demoler": {
      const l = propio(accion.zona, accion.lugar);
      if (!l?.edificio) return mal("Ahí no tenés un edificio");
      if (l.obra) return mal("No se puede demoler con una obra en curso");
      const evento: Evento = { tipo: "demolicion", bando: estado.activo, zona: accion.zona, lugar: accion.lugar, edificio: l.edificio.tipo, nivel: l.edificio.niveles.length };
      limpiar(l, accion.zona, accion.lugar);
      return listo([evento]);
    }
    case "atacar": {
      if (!reino.zona) return mal("Primero hay que viajar a una zona");
      const l = estado.zonas[reino.zona][accion.lugar];
      if (!l) return mal("Ese lugar no existe");
      if (l.duenio === null) return mal("Ese lugar ya está limpio");
      if (l.duenio === estado.activo) return mal("Ese lugar ya es tuyo");
      const tomar = l.duenio !== VERDE && !accion.destruir;
      if (!accion.ejercito.length) return mal("Hay que mandar al menos un batallón");
      const gasto = costoEjercito(accion.ejercito, nivelEn(estado, cfg, estado.activo, l, accion.lugar));
      if (gasto > topeDe(cfg, l, accion.lugar)) return mal(`En esta batalla entran hasta ${topeDe(cfg, l, accion.lugar)} PR`);
      if (gasto > reino.pr) return mal("No alcanzan los PR");
      if (tomar && gasto + l.guarnicion > reino.pr) return mal("No alcanzan los PR para dejar una guarnición");
      if (tomar && estado.zonas[reino.zona].some((o) => o.duenio === estado.activo && (o.edificio ?? o.obra)?.tipo === (l.edificio ?? l.obra)?.tipo)) return mal("Ya tenés uno igual en esa zona");
      const resultado = resolver(encargo(estado, cfg, accion.lugar, accion.ejercito));
      if ("error" in resultado) return mal(resultado.error);
      const evento: Extract<Evento, { tipo: "batalla" }> = { tipo: "batalla", bando: estado.activo, zona: reino.zona, lugar: accion.lugar, contra: l.duenio, defensa: l.guarnicion, gasto, gana: resultado.gana, segundos: resultado.segundos, destruye: l.duenio !== VERDE && !tomar, recupera: 0, botin: 0 };
      const enJuego = l.edificio ?? l.obra;
      if (enJuego) Object.assign(evento, { edificio: enJuego.tipo, nivel: l.edificio?.niveles.length ?? 0 });
      // Lo que se manda se gasta entero, gane o pierda. Solo una sinergia devuelve algo.
      const { propias = 0, rivales = 0 } = resultado.bajas ?? {};
      const vuelve = (id: IdAjuste, pr: number) => Math.round((pr * Math.min(100, sumaAjuste(estado, estado.activo, cfg, id))) / 100);
      evento.recupera = vuelve("bajas", propias) + vuelve("cosecha", rivales);
      evento.botin = resultado.gana ? sumaAjuste(estado, estado.activo, cfg, "botin") : 0;
      reino.pr += evento.recupera - gasto;
      reino.oro += evento.botin;
      estado.batallas++;
      const premios: EventoPI[] = [];
      if (resultado.gana && tomar) {
        if (l.edificio) premios.push(...capturar(estado, cfg, reino.zona, accion.lugar, l.edificio, false));
        reino.pr -= l.guarnicion;
        // Una sola obra por zona: si ya habia una propia, la capturada se abandona.
        if (l.obra && l.edificio && ocupada(reino.zona)) l.obra = null;
        l.duenio = estado.activo;
      } else if (resultado.gana) {
        if (l.duenio === VERDE && l.ruina) premios.push(...capturar(estado, cfg, reino.zona, accion.lugar, l.ruina, true));
        if (l.duenio !== VERDE) reino.oro += cfg.botin * Math.max(1, l.edificio?.niveles.length ?? 1);
        limpiar(l, reino.zona, accion.lugar);
      }
      return listo([evento, ...premios]);
    }
    case "comprarPI":
    case "investigar":
    case "encolar":
    case "quitar":
    case "mover": {
      const resultado = ordenar(estado, accion, cfg);
      return typeof resultado === "string" ? mal(resultado) : listo(resultado);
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
    case "final": {
      const { jugador, ejercitos } = accion;
      for (const b of [AZUL, ROJO] as const) {
        if (!ejercitos[b]?.length) return mal("Los dos bandos necesitan un ejército");
        if (costoEjercito(ejercitos[b], nivelFinal(estado, cfg, b)) > presupuestoFinal(estado, cfg, b)) return mal(`En la batalla final entran hasta ${presupuestoFinal(estado, cfg, b)} PR`);
      }
      const encargo = encargoFinal(estado, cfg, jugador, ejercitos);
      const resultado = resolver(encargo);
      if ("error" in resultado) return mal(resultado.error);
      const { gana, segundos, bajas } = resultado;
      const vencedor: Bando = gana ? jugador : jugador === AZUL ? ROJO : AZUL;
      estado.eras.push({
        semilla: estado.semilla, primero: estado.primero, turnos: estado.turno, vencedor, nombres: estado.nombres,
        reinos: [balance(estado, AZUL, cfg), balance(estado, ROJO, cfg)], hechos: estado.hechos,
        final: { encargo, motor: VERSION_MOTOR, segundos, ...(bajas ? { bajas } : {}) },
      });
      estado.hechos = [];
      for (const i of estado.investigacion) {
        i.activo = null;
        i.cola = [];
        i.excedente = 0;
      }
      estado.fase = "fin";
      return listo([{ tipo: "final", vencedor, segundos }]);
    }
    case "era": {
      const nueva = crearPartida(cfg, accion.semilla, accion.primero, estado);
      dejarRuinas(nueva.estado, estado);
      return nueva;
    }
    case "terminar":
      estado.fase = "mundo";
      return listo();
    default: return mal("Acción no permitida en campaña");
  }
}

export const serializar = (estado: Estado): string => JSON.stringify(estado);
export function restaurar(texto: string, cfg: Config, avisar: (mensaje: string) => void = console.warn): Estado {
  const estado = JSON.parse(texto) as Estado;
  if (estado.version !== cfg.version) throw new Error("La partida es de otra versión del balance");
  estado.hechos ??= [];
  estado.eras ??= [];
  estado.restos ??= [];
  estado.arbol ??= plantar();
  estado.ruinasCobradas ??= [];
  estado.investigacion ??= [nuevaInvestigacion(), nuevaInvestigacion()];
  const vigente = (id: string) => {
    if (nodoDe(id)) return true;
    avisar(`Se descartó ${id} porque ya no está en el catálogo.`);
    return false;
  };
  estado.arbol.vistos = estado.arbol.vistos.filter(vigente);
  for (const b of [AZUL, ROJO] as const) {
    estado.arbol.sabe[b] = [...new Set(estado.arbol.sabe[b].filter(vigente))];
    const usados = new Set(estado.arbol.sabe[b]);
    const i = estado.investigacion[b] = { ...nuevaInvestigacion(), ...estado.investigacion[b] };
    const valido = (id: string) => {
      if (!vigente(id)) return false;
      if (usados.has(id) || contenido(nodoDe(id)!) === "pendiente") {
        avisar(`Se descartó el proyecto ${id} por estar repetido o sin efecto.`);
        return false;
      }
      usados.add(id);
      return true;
    };
    if (i.activo && !valido(i.activo.nodo)) i.activo = null;
    i.cola = i.cola.filter(valido);
  }
  estado.mundo ??= sortearMundo(estado.eras[0]?.semilla ?? estado.semilla);
  // Las eras de antes de los nombres los reciben ahora, siempre los mismos.
  estado.eras.forEach((e, i) => (e.nombres ??= sortearNombres(e.semilla, estado.eras.slice(0, i).map((a) => a.nombres))));
  estado.nombres ??= estado.fase === "fin" || estado.fase === "mundo" ? estado.eras.at(-1)!.nombres : sortearNombres(estado.semilla, estado.eras.map((e) => e.nombres));
  if ((estado.fase as string) === "duelo") estado.fase = "decision";
  // Las partidas de antes de las sinergias no traen el registro: lo que ya tengan armado se descubre al seguir.
  // Y las que se anotaron antes de tiempo se olvidan: se descubriran con su tecnologia.
  estado.sinergias = Object.fromEntries(Object.entries(estado.sinergias ?? {}).filter(([id]) => id in SINERGIAS && disponible(id as IdSinergia)));
  const tipos = Object.values(estado.zonas).flat().flatMap((l) => [l.edificio?.tipo, l.obra?.tipo, l.ruina?.tipo]);
  if (tipos.some((t) => t && !(t in EDIFICIOS))) throw new Error("La partida tiene un edificio que ya no existe");
  estado.grandeza ??= [grandeza(estado, AZUL, cfg), grandeza(estado, ROJO, cfg)];
  return estado;
}
