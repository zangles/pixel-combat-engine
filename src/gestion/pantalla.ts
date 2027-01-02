/** La pantalla de la campania. Dibuja el estado y convierte los toques en acciones; las reglas estan en partida.ts. */
import { panorama } from "../arte.ts";
import { ATRIBUTOS } from "../modificadores.ts";
import { AZUL, ROJO, versionReproducible, type Bando } from "../motor.ts";
import { narrar, nombreDeEra, textos } from "../textos/index.ts";
import { relatar } from "./cronica.ts";
import { NOMBRE_ISLA } from "../arbol/nodos.ts";
import { restantes } from "./investigacion.ts";
import { vistaInvestigacion } from "./vista-investigacion.ts";
import { h, boton, barra, type Hijo } from "./elementos.ts";
import { nodoDe } from "../arbol/arbol.ts";
import { mostrarArbol } from "../arbol/vista.ts";
import { traducir } from "./bonus.ts";
import { condicionesDe } from "./condiciones.ts";
import { archivoDe, libro } from "./libro.ts";
import { LARGO_MUNDO, leerMundo, sortearMundo } from "./personajes.ts";
import { avatar, escenas, icono, mapa, miniatura, pendon, postal, sitio, type Icono } from "./arte.ts";
import { semillaNueva } from "../azar.ts";
import { NOMBRES } from "../unidades.ts";
import { AJUSTES, CONFIG_GESTION as cfg, EDIFICIOS, esPaso, IDS_EDIFICIOS, IDS_SINERGIAS, SINERGIAS, sinergiasDe, ZONAS, type Efecto, type FichaEdificio, type IdEdificio, type IdSinergia, type IdZona } from "./config.ts";
import { energia, type Tono } from "./energia.ts";
import { aplicar, beneficios, claseDe, crearPartida, duenioDeZona, efectosDeSinergias, encargo, guarnicion, influye, ingresos, nivelSinergia, nivelEn, nivelTropa, precioObra, precioPR, precioRuina, produccion, restaurar, serializar, sinergiasEn, topeDe, turnosObra, vedado, VERDE, type Accion, type Clase, type Estado, type Evento, type Faccion, type Lugar } from "./partida.ts";
import type { Tanda } from "../encuentro.ts";
import { campoFinal, encargoFinal, nivelFinal, prepararFinal, presupuestoFinal } from "./final.ts";
import { costo, type BatallaJugada, type Batallon, type Encargo, type Resolver } from "./pelea.ts";

const GUARDADO = "anverso-campania";
const PERSONAJE = ["Héroe", "Villano"] as const;
const DOMINIO = ["Dominio del héroe", "Dominio del villano", "Territorio goblin"] as const;
const INFLUENCIA = ["Astral", "Umbral"] as const;
const CLASE: Record<Clase, string> = { base: "Base", astral: "Astral", umbral: "Umbral" };
const iconoDe = ({ oro, pr, combate }: Efecto): Icono =>
  oro ? "oro" : pr ? "casco" : combate?.atributo === "espionaje" ? "libro" : ["defensa", "vida", "regeneracion", "espinas"].includes(combate?.atributo ?? "") ? "escudo" : "armas";
const grupoDe = (id: IdEdificio): string => {
  const { grupo }: FichaEdificio = EDIFICIOS[id];
  return grupo === "comun" ? "Comunes" : grupo === "heroe" ? "Del héroe" : grupo === "villano" ? "Del villano" : "De la región";
};
type Panel = "cuartel" | "glosario" | "legado" | "mejora" | "obras" | "demoler" | "parejas" | "sinergias" | "final" | "era" | "caidos" | "tumba";
const TONOS: Record<string, Tono> = { C: "comun", A: "astral", U: "umbral", R: "regional", X: "cruzada" };
const estrellas = (nivel: number): HTMLElement => {
  const e = h("span", "estrellas", "★".repeat(nivel), h("i", "", "★".repeat(cfg.experiencia.length - nivel)));
  e.setAttribute("role", "img");
  e.setAttribute("aria-label", `Nivel ${nivel} de ${cfg.experiencia.length}`);
  return e;
};
const parrafos = (id: IdSinergia, nivel: number): HTMLElement[] => SINERGIAS[id].efectos.map((e) => h("b", "", textoEfecto(e, nivel)));
const seleccionInicial = (zona: IdZona) => zona === "Valdepuente" ? 2 : 0;

const edificios = (n: number): string => (n === 1 ? "1 edificio" : `${n} edificios`);
const signo = (v: number): string => `${v > 0 ? "+" : ""}${v.toLocaleString("es")}`;
function textoEfecto({ oro, pr, pi, combate, ajuste }: Efecto, veces = 1): string {
  if (ajuste) return AJUSTES[ajuste.id].replace("{}", (ajuste.valor * veces).toLocaleString("es"));
  if (oro) return `${signo(oro * veces)} oro por turno`;
  if (pi) return signo(pi * veces) + " PI por turno";
  if (pr) return `${signo(pr * veces)} PR por turno`;
  if (!combate) return "";
  const { nombre, unidad } = ATRIBUTOS[combate.atributo];
  if (unidad === "permiso") return `Habilita ${nombre}`;
  return `${signo(combate.valor * veces)}${unidad === "puntos" ? "" : ` ${unidad}`}${unidad === "% por s" ? " de" : ""} ${(unidad === "puntos" && Math.abs(combate.valor * veces) === 1 ? nombre.replace("Puntos", "Punto") : nombre).toLowerCase()}${combate.tipo === undefined ? "" : ` de ${NOMBRES[combate.tipo].toLowerCase()}`}`;
}

export interface Enlace {
  contenedor: HTMLElement;
  /** Devuelve el ejército y el resultado del simulador, o null si el jugador se retiró. */
  pelear(encargo: Encargo, presupuesto: number, contra: Faccion, final?: boolean): Promise<BatallaJugada | null>;
  /** Muestra otra vez una batalla ya peleada. */
  repetir(encargo: Encargo, version: number): Promise<void>;
  /** Juega las pruebas que pide la IA para decidir. */
  pensar<T>(proceso: Generator<Tanda, T, number[]>): Promise<T>;
  salir(): void;
}

export function crearCampania({ contenedor, pelear, repetir, pensar, salir }: Enlace): { mostrar(): void } {
  const migracion: string[] = [];
  let estado: Estado | null = cargar();
  let vista: IdZona = estado?.reinos[estado.activo].zona ?? "Valdepuente";
  let elegido = seleccionInicial(vista);
  let aviso = migracion.join(" ");
  let panel: Panel | null = null;
  /** El edificio elegido para construir, mientras se decide su primera mejora. */
  let proyecto: IdEdificio | null = null;
  /** De que edificio se consultan las sinergias, y desde donde. */
  let consulta: { tipo: IdEdificio; vuelve: Panel | null } | null = null;
  /** Sinergias recien descubiertas que faltan anunciar. */
  let hallazgos: Extract<Evento, { tipo: "sinergia" }>[] = [];
  /** El horizonte se amplio y falta anunciarlo. */
  let expansion: { antes: number; ahora: number } | null = null;
  /** La era cuya tumba se esta mirando. */
  let tumba = 0;
  /** El nombre que va a tener el proximo mundo. */
  let nombreMundo = sortearMundo(semillaNueva());
  /** La IA esta armando el ejercito de este bando para la final. */
  let preparando: Bando | null = null;
  let mensaje: ReturnType<typeof setTimeout> | undefined;

  function cargar(): Estado | null {
    try {
      return restaurar(localStorage.getItem(GUARDADO)!, cfg, (nota) => migracion.push(nota));
    } catch {
      return null;
    }
  }

  function empezar(primero: Bando): void {
    // Despues de una final sigue el mismo mundo; si no, empieza otro.
    const semilla = semillaNueva();
    if (estado?.fase === "fin") estado = aplicar(estado, { tipo: "era", semilla, primero }, cfg).estado;
    else {
      estado = crearPartida(cfg, semilla, primero, { sinergias: {}, eras: [], mundo: leerMundo(nombreMundo, semilla) }).estado;
      nombreMundo = sortearMundo(semillaNueva());
    }
    const conRuina = ZONAS.filter((z) => estado!.zonas[z].some((l) => l.ruina));
    hallazgos = [];
    expansion = null;
    vista = "Valdepuente";
    elegido = seleccionInicial(vista);
    panel = null;
    aviso = conRuina.length ? `De la era anterior quedaron ruinas en ${new Intl.ListFormat("es").format(conRuina)}.` : "";
    guardar();
    mostrar();
  }
  function guardar(): void {
    try {
      localStorage.setItem(GUARDADO, serializar(estado!));
    } catch {
      // sin almacenamiento se juega igual
    }
  }

  /** Que pasaria con una accion, sin hacerla. undefined: se puede. */
  const impide = (a: Accion): string | undefined => aplicar(estado!, a, cfg).error;
  function hacer(a: Accion, resolver?: Resolver): void {
    const paso = aplicar(estado!, a, cfg, resolver);
    if (paso.error) aviso = paso.error;
    else {
      estado = paso.estado;
      if (panel !== "cuartel") panel = proyecto = null;
      aviso = contar(paso.eventos);
      for (const e of paso.eventos) if (e.tipo === "horizonte") expansion = { antes: expansion?.antes ?? e.antes, ahora: e.ahora };
      hallazgos.push(...paso.eventos.filter((e) => e.tipo === "sinergia").filter((e) => e.nivel === 1));
      guardar();
    }
    mostrar();
  }
  const contar = (eventos: Evento[]): string => eventos.map((e) => {
    if (e.tipo === "obra") return `${EDIFICIOS[e.edificio].nombre} de ${e.zona} ${e.reconstruido ? "volvió a estar en pie con" : "llegó al"} nivel ${e.nivel}.`;
    if (e.tipo === "turno") return `Cobraste ${e.oro} de oro, ${e.pr} PR y ${e.pi} PI.`;
    if (e.tipo === "aprendizaje") return "Aprendiste " + nodoDe(e.nodo)!.nombre + ".";
    if (e.tipo === "inicio" && nodoDe(e.nodo)?.rama !== "tronco" && nodoDe(e.nodo)?.da) return "Proyecto iniciado · " + nodoDe(e.nodo)!.nombre + ".";
    if (e.tipo === "compraPI") return "Compraste " + e.pi + " PI.";
    if (e.tipo === "recompensa") return [e.pi && signo(e.pi) + " PI", e.conocimiento && signo(e.conocimiento) + " de conocimiento " + e.rama + " de " + NOMBRE_ISLA[e.isla]].filter(Boolean).join(" · ");
    if (e.tipo === "sinergia") return e.nivel > 1 ? `${SINERGIAS[e.id].nombre} subió al nivel ${e.nivel}.` : "";
    if (e.tipo === "revelacion") return `Apareció una tecnología nueva: ${nodoDe(e.nodo)!.nombre}.`;
    if (e.tipo !== "batalla") return "";
    const quien = e.contra === VERDE ? "los goblins" : `el ${PERSONAJE[e.contra].toLowerCase()}`;
    const fin = !e.gana ? `El lugar resistió y su guarnición está completa` : e.contra === VERDE || e.destruye ? "El lugar quedó limpio: es de quien construya primero" : "El edificio ahora es tuyo";
    return `${e.gana ? "Victoria" : "Derrota"} contra ${quien}. Gastaste ${e.gasto} PR${e.recupera ? ` y recuperaste ${e.recupera}` : ""}. ${e.botin ? `Botín de ${e.botin} de oro. ` : ""}${fin}.`;
  }).filter(Boolean).join(" ");

  async function atacar(lugar: number, destruir: boolean): Promise<void> {
    const e = estado!;
    const l = e.zonas[vista][lugar];
    const tomar = l.duenio !== VERDE && !destruir;
    const pr = Math.min(topeDe(cfg, l, lugar), e.reinos[e.activo].pr - (tomar ? l.guarnicion : 0));
    const jugada = await pelear(encargo(e, cfg, lugar, []), pr, l.duenio!);
    if (jugada) hacer({ tipo: "atacar", lugar, ejercito: jugada.ejercito, destruir }, () => jugada.resultado);
    else mostrar();
  }

  async function pelearFinal(jugador: Bando): Promise<void> {
    const e = estado!;
    const rival: Bando = jugador === AZUL ? ROJO : AZUL;
    preparando = rival;
    mostrar();
    const suyos = await pensar(prepararFinal(e, cfg, rival));
    preparando = null;
    const con = (propios: Batallon[]): [Batallon[], Batallon[]] => (jugador === AZUL ? [propios, suyos] : [suyos, propios]);
    const jugada = await pelear(encargoFinal(e, cfg, jugador, con([])), presupuestoFinal(e, cfg, jugador), rival, true);
    if (jugada) hacer({ tipo: "final", jugador, ejercitos: con(jugada.ejercito) }, () => jugada.resultado);
    else mostrar();
  }

  function abrir(p: Panel | null) {
    panel = p;
    proyecto = null;
    aviso = "";
    mostrar();
  }

  function consultar(tipo: IdEdificio): void {
    consulta = { tipo, vuelve: panel };
    abrir("sinergias");
  }
  /** Una sinergia descubierta: su nivel, lo que da y cuanto le falta para el siguiente. */
  function renglon(id: IdSinergia, ...dibujos: HTMLElement[]): HTMLElement {
    const exp = estado!.sinergias[id] ?? 0;
    const nivel = nivelSinergia(exp, cfg);
    const sigue = cfg.experiencia[nivel];
    return h("div", "pareja", ...dibujos, h("div", "", h("h3", TONOS[id[0]], SINERGIAS[id].nombre), ...parrafos(id, nivel)),
      h("div", "progreso", estrellas(nivel), h("small", "", sigue === undefined ? "Nivel máximo" : `${exp} / ${sigue} EXP`)));
  }

  /** Solo lo del que se esta usando, contra su lado: el heroe a la izquierda y el villano, espejado, a la derecha. */
  function cabecera(): HTMLElement {
    const e = estado!;
    const yo = e.activo;
    const r = e.reinos[yo];
    const renta = ingresos(e, yo, cfg);
    const saldo = (id: Icono, texto: string, pista: string) => {
      const s = h("span", "", icono(id), texto);
      s.title = pista;
      return s;
    };
    const largo = cfg.turnosPorCara;
    const i = e.investigacion[yo];
    const partes = [
      h("div", "quien", pendon(yo), avatar(yo), h("div", "", h("b", "", e.nombres[yo]), h("small", "", PERSONAJE[yo] + " · " + (r.zona ? "En " + r.zona : "En su cuartel")))),
      h("div", "saldos",
        saldo("oro", r.oro + " oro", signo(renta.oro) + " de oro por turno"),
        saldo("libro", "Nv. " + nivelTropa(e, yo, cfg), "Nivel de tropa"),
        saldo("casco", r.pr + " PR", signo(renta.pr) + " PR por turno")),
      h("div", "resumen-pi", h("b", "", i.pi + " PI · +" + renta.pi + "/turno"),
        h("small", "", i.activo ? nodoDe(i.activo.nodo)!.nombre + " · " + restantes(i, cfg) + " t" : i.cola.length ? "Cola en pausa" : "Sin investigación")),
      h("div", "turnos", h("b", "", "Turno " + ((e.turno - 1) % largo + 1) + " / " + largo),
        h("small", "", (e.fase === "fin" || e.fase === "mundo" ? nombreDeEra(e.eras, e.eras.length - 1) : textos().eras.enCurso) + " · Vuelta " + (Math.floor((e.turno - 1) / (largo * 2)) + 1))),
    ];
    return h("header", "mapa-cabecera" + (yo === ROJO ? " villano" : ""), ...(yo === ROJO ? partes.reverse() : partes));
  }

  function tira(): HTMLElement {
    const nav = h("nav", "zonas marco", ...ZONAS.map((zona) => {
      const duenio = duenioDeZona(estado!.zonas[zona]);
      const b = boton("zona" + (zona === vista ? " elegida" : ""), () => {
        vista = zona;
        elegido = seleccionInicial(zona);
        abrir(null);
      }, undefined, panorama(zona), h("span", "", duenio !== null && pendon(duenio), zona));
      b.setAttribute("aria-pressed", String(zona === vista));
      b.title = duenio === null ? "Zona repartida" : DOMINIO[duenio];
      for (const f of [AZUL, ROJO] as const) if (estado!.reinos[f].zona === zona) {
        b.append(h("em", f === AZUL ? "aca" : "aca rival", avatar(f)));
      }
      return b;
    }));
    nav.setAttribute("aria-label", "Regiones");
    return nav;
  }

  function izquierda(): HTMLElement {
    const e = estado!;
    const lugares = e.zonas[vista];
    const r = e.reinos[e.activo];
    const duenio = duenioDeZona(lugares);
    let oro = 0, pr = 0, pi = 0;
    for (const l of lugares) if (l.duenio === e.activo && l.edificio) {
      const p = produccion(l.edificio, cfg);
      pi += p.pi;
      oro += p.oro;
      pr += p.pr;
    }
    const parejas = sinergiasEn(lugares, e.activo);
    for (const { efecto, veces } of efectosDeSinergias(e, e.activo, cfg, [vista])) {
      oro += (efecto.oro ?? 0) * veces;
      pr += (efecto.pr ?? 0) * veces;
    }
    const obra = lugares.find((l) => l.duenio === e.activo && l.obra)?.obra;
    const fila = (id: Icono, nombre: string, valor: number) => h("div", "dato", icono(id), nombre, h("b", "", signo(valor)));
    const tuyos = lugares.filter(l => l.duenio === e.activo).length;
    const viaje: Accion = { tipo: "viajar", zona: vista };
    return h("aside", "lado territorio marco",
      h("div", "titular", duenio !== null && pendon(duenio), h("div", "",
        h("h2", "", vista), h("small", "", duenio === null ? "Zona repartida" : DOMINIO[duenio]))),
      h("hr", ""), h("h3", "", "Por turno"),
      fila("oro", "Oro", oro), fila("casco", "Reclutamiento", pr), pi > 0 && fila("libro", "Investigación", pi),
      h("hr", ""), h("h3", "", "Control de la zona"),
      h("div", "dominios", ...lugares.map((l, i) => {
        const b = boton("dominio", () => { elegido = i; abrir(null); }, undefined, l.duenio === null ? "+" : pendon(l.duenio));
        b.title = "Lugar " + (i + 1) + " · " + (l.duenio === null ? "Libre" : DOMINIO[l.duenio]);
        b.setAttribute("aria-label", b.title);
        b.setAttribute("aria-pressed", String(i === elegido));
        return b;
      })),
      h("p", "centrado", tuyos + " de " + lugares.length + " lugares propios"), barra(tuyos, lugares.length),
      h("hr", ""), h("h3", "", "Construcción"),
      obra ? h("div", "en-obra", icono("martillo"), miniatura(obra.tipo, e.activo), h("div", "", EDIFICIOS[obra.tipo].nombre,
        h("small", "", obra.faltan + (obra.faltan === 1 ? " turno" : " turnos")))) : h("p", "sin-obra", icono("martillo"), "Sin obras en curso"),
      obra && barra(EDIFICIOS[obra.tipo].turnos - obra.faltan, EDIFICIOS[obra.tipo].turnos, "amarilla"),
      parejas.length > 0 && boton("parejas", () => abrir("parejas"), undefined, icono("balanza"), parejas.length === 1 ? "1 sinergia" : parejas.length + " sinergias"),
      h("div", "abajo", r.zona === vista ? h("div", "ubicacion", avatar(e.activo), "Estás en esta zona")
        : boton("viaje oro", () => hacer(viaje), impide(viaje), "Viajar acá", h("small", "", "Termina el turno"))));
  }

  function centro(): HTMLElement {
    const e = estado!;
    const { lugares, personajes } = escenas[vista];
    const c = h("div", vista === "Valdepuente" ? "escena valle" : "escena", mapa(vista));
    function colocar(pieza: HTMLElement, [x, y]: [number, number]) {
      pieza.style.left = x + "%";
      pieza.style.top = y + "%";
      c.append(pieza);
    }
    e.zonas[vista].forEach((l, k) => {
      const paso = esPaso(vista, k);
      const nivel = l.edificio?.niveles.length ?? 0;
      const tipo = (l.edificio ?? l.obra)?.tipo;
      const nombre = l.duenio === VERDE ? (l.ruina ? "Ruina de " + EDIFICIOS[l.ruina.tipo].nombre : paso ? "Puente" : "Goblins") + " · " + l.guarnicion + " PR"
        : l.edificio ? EDIFICIOS[l.edificio.tipo].nombre + " · Nv. " + nivel
        : l.obra ? EDIFICIOS[l.obra.tipo].nombre + " en obra" : l.ruina ? "Ruina de " + EDIFICIOS[l.ruina.tipo].nombre : paso ? "Puente libre" : "Lugar limpio";
      const insignia = l.obra ? icono("martillo") : tipo ? icono(iconoDe(EDIFICIOS[tipo].base)) : l.duenio === null ? "+" : null;
      const b = boton("sitio" + (k === elegido ? " elegido" : "") + (paso ? " cruce" : "") +
        (l.duenio === VERDE ? " hostil" : "") + (l.duenio === null ? " libre" : ""), () => {
        elegido = k;
        abrir(null);
      }, undefined, sitio(vista, l, k), h("i", "seleccion"),
        l.duenio !== null && (l.duenio !== VERDE || l.ruina || k === 1 || k === 2) && pendon(l.duenio), paso && l.duenio !== null && pendon(l.duenio),
        insignia && h("span", "insignia", insignia), l.obra && h("span", "faltan", String(l.obra.faltan)),
        h("span", "rotulo", nombre));
      b.setAttribute("aria-label", nombre + " · Lugar " + (k + 1));
      b.setAttribute("aria-pressed", String(k === elegido));
      colocar(b, lugares[k]);
    });
    const caidos = e.eras.filter((x) => x.final.encargo.zona === vista).length;
    const t = textos().tumbas;
    const piedra = boton("piedra", () => abrir("caidos"), undefined, h("span", "rotulo", caidos ? t.caidos(caidos) : t.titulo(vista)));
    piedra.setAttribute("aria-label", t.titulo(vista) + " · " + t.caidos(caidos));
    colocar(piedra, escenas[vista].piedra);
    for (const bando of [AZUL, ROJO] as const) if (e.reinos[bando].zona === vista) {
      colocar(h("span", "personaje", avatar(bando)), personajes[bando]);
    }
    return c;
  }

  function derecha(): HTMLElement {
    const e = estado!;
    const l = e.zonas[vista][elegido];
    const paso = esPaso(vista, elegido);
    const yo = e.activo;
    const r = e.reinos[yo];
    const aca = r.zona === vista;
    const lado = h("aside", "lado detalle marco", postal(vista, l, elegido));
    const minimo = Math.min(...[0, 1, 2, 3].map(t => costo(t as 0, nivelEn(e, cfg, yo, l, elegido))));
    const paraAtacar = (reserva: number) => !aca ? "Viajá a esta zona para atacar" : r.pr - reserva < minimo ? "No te alcanzan los PR" : undefined;
    const ataque = (destruir: boolean, texto: string, reserva: number) => {
      const motivo = paraAtacar(reserva);
      return boton(destruir ? "" : "oro", () => atacar(elegido, destruir), motivo, icono(destruir ? "martillo" : "armas"), texto);
    };
    if (l.duenio === VERDE) {
      const motivo = paraAtacar(0);
      lado.append(h("div", "titular", h("div", "", h("h2", "", l.ruina ? "Ruina" : paso ? "Puente" : "Campamento"),
        h("small", "", l.ruina ? `${EDIFICIOS[l.ruina.tipo].nombre} · nivel ${l.ruina.niveles.length}` : "Dominio goblin")), avatar(VERDE)), h("hr", ""),
        h("h3", "", "Defensa"), h("p", "dato", icono("casco"), "Guarnición", h("b", "", l.guarnicion + " PR")),
        h("p", "dato", icono("armas"), "Tu límite", h("b", "", topeDe(cfg, l, elegido) + " PR")),
        h("hr", ""), h("h3", "", "Conquista"), h("p", "", l.ruina ? "Si ganás, podés reconstruirla o levantar otra cosa." : "Si ganás, el lugar queda libre y podés construir."),
        h("div", "abajo", h("small", "", motivo ?? "Atacar no gasta el turno"), ataque(false, "Atacar", 0)));
      return lado;
    }
    if (l.duenio === null && l.ruina) {
      const { tipo, niveles } = l.ruina;
      const a: Accion = { tipo: "reconstruir", zona: vista, lugar: elegido };
      const motivo = impide(a);
      const turnos = turnosObra(e, cfg, tipo);
      lado.append(h("h2", "", "Ruina de " + EDIFICIOS[tipo].nombre), h("p", "centrado", "Nivel " + niveles.length + " / " + cfg.nivelMaximoEdificio), h("hr", ""),
        h("h3", "", "Conserva"), ...beneficios(l.ruina).map(({ veces, efecto }) => h("p", "beneficio", icono(iconoDe(efecto)), textoEfecto(efecto, veces))),
        h("small", "defensa", `Reconstruirla pide ${guarnicion(cfg, tipo, niveles.length)} PR de guarnición y ${turnos === 1 ? "1 turno" : turnos + " turnos"}`),
        h("div", "abajo", motivo && h("small", "", motivo),
          boton("oro", () => hacer(a), motivo, icono("martillo"), "Reconstruir", icono("oro"), String(precioRuina(e, cfg, l.ruina))),
          boton("", () => abrir("obras"), undefined, "Levantar otra cosa")));
      return lado;
    }
    if (l.duenio === null) {
      lado.append(h("h2", "", paso ? "Puente libre" : "Lugar limpio"), h("hr", ""), h("p", "", "Quien construya primero se queda con el lugar. Los PR se asignan a la guarnición."),
        h("div", "abajo", boton("oro", () => abrir("obras"), undefined, icono("martillo"), "Construir")));
      return lado;
    }
    const tipo = (l.edificio ?? l.obra)!.tipo;
    const niveles = l.edificio?.niveles ?? [];
    const nivel = niveles.length;
    lado.append(h("h2", "", EDIFICIOS[tipo].nombre), h("p", "centrado", "Nivel " + nivel + " / " + cfg.nivelMaximoEdificio), h("hr", ""));
    if (l.edificio) {
      const parte = Math.round(100 * niveles.filter(n => n.por === AZUL).length / nivel);
      lado.append(h("h3", "", "Influencia"),
        h("div", "influencia", ...Array.from({ length: cfg.nivelMaximoEdificio }, (_, i) =>
          h("i", niveles[i] ? (niveles[i].por === AZUL ? "sol" : "luna") : "", niveles[i] && (niveles[i].por === AZUL ? "☀" : "☾")))),
        h("p", "partes", h("span", "astral", parte + " % " + INFLUENCIA[0]), h("span", "umbral", (100 - parte) + " % " + INFLUENCIA[1])),
        h("hr", ""), h("h3", "", "Beneficios"),
        ...(cfg.investigacion.produccion[tipo] ? [h("p", "beneficio", icono("libro"), textoEfecto({ pi: cfg.investigacion.produccion[tipo] }))] : []),
        ...beneficios(l.edificio).map(({ veces, efecto }) => h("p", "beneficio", icono(iconoDe(efecto)), textoEfecto(efecto, veces))));
    }
    lado.append(h("small", "defensa", "Guarnición de " + l.guarnicion + " PR · +" + cfg.defensa * Math.max(1, nivel) + " % defensa"));
    const suyas = sinergiasDe(tipo);
    if (l.edificio && suyas.length) lado.append(boton("parejas", () => consultar(tipo), undefined, icono("balanza"), `Sinergias ${suyas.filter((s) => s in e.sinergias).length}/${suyas.length}`));
    if (l.obra) lado.append(h("p", "beneficio", icono("martillo"), "En obra · " + l.obra.faltan + (l.obra.faltan === 1 ? " turno" : " turnos")));
    if (l.duenio === yo) {
      const a: Accion = { tipo: "ampliar", zona: vista, lugar: elegido, mejora: "base" };
      const motivo = impide(a);
      if (!l.obra) lado.append(h("div", "abajo", motivo && h("small", "", motivo),
        nivel < cfg.nivelMaximoEdificio && boton("oro", () => abrir("mejora"), motivo, icono("martillo"), "Mejorar", icono("oro"), String(precioObra(e, cfg, tipo, nivel + 1))),
        boton("demoler", () => abrir("demoler"), undefined, "Demoler")));
    } else {
      lado.append(h("div", "abajo", h("small", "", paraAtacar(l.guarnicion) ?? `Entran hasta ${topeDe(cfg, l, elegido)} PR. Tomarlo reserva otros ${l.guarnicion}.`),
        ataque(false, "Tomarlo", l.guarnicion), ataque(true, "Destruirlo", 0)));
    }
    return lado;
  }

  function verArbol(antes?: number): void {
    contenedor.querySelectorAll<HTMLElement>(":scope > *").forEach((e) => (e.inert = true));
    let mensajePI = "";
    contenedor.append(mostrarArbol({
      arbol: () => estado!.arbol,
      nombres: estado!.nombres,
      bando: estado!.activo,
      antes,
      leer(bonus) {
        const t = traducir(bonus);
        return { destino: t?.destino === "combate" ? "Van al combate" : "Van a la campaña", texto: t ? textoEfecto(t.efecto) : bonus.id };
      },
      condiciones: (b) => condicionesDe(estado!, b, cfg),
      economia(bando, n, refrescar) {
        return vistaInvestigacion(estado!, bando, n, cfg, mensajePI, (orden) => {
          const paso = aplicar(estado!, orden, cfg);
          if (!paso.error) {
            aviso = contar(paso.eventos.filter((evento) => evento.tipo === "revelacion"));
            estado = paso.estado;
            guardar();
          }
          mensajePI = paso.error ?? contar(paso.eventos);
          refrescar();
        });
      },
      icono, retrato: (b) => avatar(b),
      cerrar: mostrar,
    }));
  }

  function pie(): HTMLElement {
    return h("footer", "mapa-pie marco",
      boton("", () => abrir("cuartel"), undefined, icono("armas"), "Cuartel"),
      boton("", () => verArbol(), undefined, icono("balanza"), "Tecnología"),
      boton("", () => abrir("glosario"), undefined, icono("libro"), "Glosario"),
      boton("", () => abrir("legado"), undefined, icono("laurel"), "Legado"),
      boton("", salir, undefined, icono("pergamino"), "Simulador"),
      boton("oro", () => hacer({ tipo: "esperar" }), estado!.fase === "turno" ? undefined : "", icono("reloj"), "Finalizar turno"));
  }

  /** Una pregunta por encima del mapa. */
  const cartel = (titulo: string, texto: string, ...botones: Hijo[]) => h("div", "velo", h("section", "cartel", h("h2", "", titulo), h("p", "", texto), h("div", "opciones", ...botones)));

  function pregunta(): HTMLElement | null {
    if (!estado) {
      const m = textos().mundo;
      const campo = h("input", "") as HTMLInputElement;
      campo.value = nombreMundo;
      campo.maxLength = LARGO_MUNDO;
      campo.autocomplete = "off";
      campo.addEventListener("input", () => (nombreMundo = campo.value));
      const otro = boton("chico", () => {
        const antes = nombreMundo;
        while (nombreMundo === antes) nombreMundo = sortearMundo(semillaNueva());
        campo.value = nombreMundo;
      }, undefined, "↻");
      otro.title = m.otroNombre;
      otro.setAttribute("aria-label", m.otroNombre);
      return cartel("Nueva campaña", "¿Quién abre la era? El otro juega después, sobre el mundo que le dejes.",
        h("label", "nombre-mundo", h("span", "", m.elegirNombre), campo, otro),
        ...([AZUL, ROJO] as const).map((b) => boton("personaje-opcion", () => empezar(b), undefined, avatar(b), h("b", "", PERSONAJE[b]))), boton("chico", salir, undefined, "Volver al simulador"));
    }
    const { fase, activo, reinos } = estado;
    const nueva = (texto = "Empezar otra campaña") => boton("chico", () => {
      panel = null;
      estado = null;
      mostrar();
    }, undefined, texto);
    if (fase === "turno" && hallazgos.length) {
      const { id, zona } = hallazgos[0];
      const [a, b] = SINERGIAS[id].partes;
      const nivel = nivelSinergia(estado.sinergias[id] ?? 0, cfg);
      const lado = (tipo: IdEdificio) => {
        const l = estado!.zonas[zona].find((o) => o.edificio?.tipo === tipo);
        return h("figure", "", miniatura(tipo, l ? influye(l) : activo), h("figcaption", "", EDIFICIOS[tipo].nombre));
      };
      const c = cartel(SINERGIAS[id].nombre, "Nueva sinergia descubierta en " + zona,
        h("div", "union", lado(b), energia(TONOS[id[0]]), lado(a)),
        h("div", "logro", estrellas(nivel), ...parrafos(id, nivel)),
        boton("oro", () => {
          hallazgos.shift();
          mostrar();
        }, undefined, hallazgos.length > 1 ? `Siguiente (${hallazgos.length - 1} más)` : "Continuar"));
      c.firstElementChild!.classList.add("hallazgo", TONOS[id[0]]);
      return c;
    }
    if (fase === "turno" && expansion) {
      const { antes, ahora } = expansion;
      const seguir = (ver: boolean) => () => {
        expansion = null;
        mostrar();
        if (ver) verArbol(antes);
      };
      const c = cartel("El horizonte del conocimiento se expandió", `La Grandeza de ambos reinos llegó a ${ahora}. Nuevos conocimientos esperan ser descubiertos.`,
        boton("oro", seguir(true), undefined, "Ver el árbol"), boton("chico", seguir(false), undefined, "Continuar"));
      return c;
    }
    if (fase === "giro") {
      return cartel(`Gira la moneda: ahora sos ${estado.nombres[activo]}, el ${PERSONAJE[activo].toLowerCase()}`, "Tenés veinte turnos sobre el mundo que dejó tu rival. " + aviso,
        avatar(activo), boton("oro", () => hacer({ tipo: "entrar" }), undefined, "Empezar"));
    }
    if (preparando !== null) return cartel(`${estado.nombres[preparando]} prepara su ejército`, "Estudia el campo de batalla y decide con qué va a pelear.", avatar(preparando));
    if (panel === "caidos" || panel === "tumba") return lapida();
    if (fase === "decision" && panel === "final") {
      return cartel("¿Con quién peleás?", `La batalla final es en ${campoFinal(estado).zona}. La IA maneja al otro. Cada uno pelea con los PR que tiene, hasta ${cfg.tope.final}.`,
        ...([AZUL, ROJO] as const).map((b) => boton("personaje-opcion", () => pelearFinal(b), undefined, avatar(b), h("b", "", estado!.nombres[b]), h("small", "", `Pelea con ${presupuestoFinal(estado!, cfg, b)} PR · tropas nivel ${nivelFinal(estado!, cfg, b)}`))),
        boton("chico", () => abrir(null), undefined, "Volver"));
    }
    if (fase === "decision") {
      return cartel("Se completó la vuelta", `El héroe guarda ${reinos[AZUL].pr} PR y el villano, ${reinos[ROJO].pr} PR. ${aviso}`,
        boton("oro", () => abrir("final"), undefined, "Batalla final", h("small", "", "Cierra la era")), boton("oro", () => hacer({ tipo: "seguir" }), undefined, "Girar la moneda", h("small", "", "Otra vuelta para los dos")));
    }
    if (fase === "fin" && panel === "era") {
      return cartel("Una nueva era", "¿Quién la abre? El mundo vuelve a empezar y las sinergias que descubriste siguen con vos. En cada región queda en ruinas uno de sus edificios.",
        ...([AZUL, ROJO] as const).map((b) => boton("personaje-opcion", () => empezar(b), undefined, avatar(b), h("b", "", PERSONAJE[b]))), boton("chico", () => abrir(null), undefined, "Volver"));
    }
    if (fase === "fin") {
      const { vencedor, nombres, final: { encargo: { zona } }, reinos: r } = estado.eras.at(-1)!;
      const vencido: Bando = vencedor === AZUL ? ROJO : AZUL;
      return cartel(`Venció ${nombres[vencedor]}`, `${nombres[vencido]}, el ${PERSONAJE[vencido].toLowerCase()}, cayó en ${zona}. Termina la ${nombreDeEra(estado.eras, estado.eras.length - 1)}.`,
        ...([AZUL, ROJO] as const).map((b) => h("div", "resumen-reino" + (b === vencido ? " caido" : ""), avatar(b), h("b", "", nombres[b]), h("small", "", edificios(r[b].lugares)))),
        boton("chico", () => {
          tumba = estado!.eras.length - 1;
          abrir("tumba");
        }, undefined, "Visitar su tumba"),
        boton("oro", () => abrir("era"), undefined, "Continuar una nueva era", h("small", "", "Quedan las sinergias y algunas ruinas")),
        boton("", () => hacer({ tipo: "terminar" }), undefined, "Terminar el mundo", h("small", "", "Cierra esta historia")));
    }
    if (fase === "mundo") {
      const m = textos().mundo;
      const historia = libro(estado);
      const bajar = h("a", "boton", m.descargar) as HTMLAnchorElement;
      bajar.href = URL.createObjectURL(new Blob([historia], { type: "text/html" }));
      bajar.download = archivoDe(estado.mundo);
      return cartel(m.termino(estado.mundo), estado.eras.length === 1 ? "Duró una sola era." : `Duró ${estado.eras.length} eras.`, eras(),
        boton("oro", () => leer(historia, m.titulo(estado!.mundo)), undefined, icono("libro"), m.leer), bajar, nueva("Empezar otro mundo"), boton("chico", salir, undefined, "Volver al simulador"));
    }
    const cerrar = () => abrir(null);
    const volver = () => boton("chico", cerrar, undefined, "Cerrar");
    if (panel === "glosario") {
      const c = cartel("Glosario", "Los PR son puntos de reclutamiento. Se usan para reunir tropas y defender edificios.",
        h("p", "", "Viajar termina el turno. Atacar no lo gasta. Tras derrotar a los goblins, construí en el lugar libre para ocuparlo."),
        h("p", "", "Con tres de los cinco lugares dominás una región. El estandarte indica quién la controla. La influencia de un edificio cuenta cuántos niveles pagó cada bando, y su aspecto es el del que más pagó."),
        h("p", "", "Hay edificios que solo construye el héroe o el villano. El otro puede conquistarlos."),
        h("p", "", "A una batalla por un edificio entran, como mucho, los PR de su guarnición: son los que se pagaron para construirlo y mejorarlo."),
        h("p", "", "Las ruinas de la era anterior conservan su nivel. Las puede reconstruir cualquiera, por la mitad del oro que costaron y su guarnición."),
        h("h3", "grupo", `Sinergias · ${Object.keys(estado.sinergias).length} de ${IDS_SINERGIAS.length} descubiertas`),
        h("p", "", "Algunos edificios dan un beneficio extra si están juntos en la misma zona. Cada zona que los tenga suma 1 de EXP por turno a esa sinergia, hasta el nivel 5. Lo aprendido vale para los dos y no se pierde al cambiar de era."),
        ...IDS_EDIFICIOS.filter((id) => sinergiasDe(id).length).map((id) => {
          const suyas = sinergiasDe(id);
          const sabe = suyas.filter((s) => s in estado!.sinergias).length;
          return boton("plano" + (sabe ? "" : " oculto"), () => consultar(id), undefined, miniatura(id, activo), h("b", "", EDIFICIOS[id].nombre), h("small", "", `${sabe} / ${suyas.length}`));
        }), volver());
      c.firstElementChild!.classList.add("ancho");
      return c;
    }
    if (panel === "parejas") {
      const lugares = estado.zonas[vista];
      return cartel("Sinergias de " + vista, "Suman 1 de EXP al cerrar cada turno tuyo.",
        ...sinergiasEn(lugares, activo).map((id) => renglon(id, ...SINERGIAS[id].partes.map((p) => miniatura(p, influye(lugares.find((l) => l.edificio?.tipo === p)!))))), volver());
    }
    if (panel === "sinergias" && consulta) {
      const { tipo, vuelve } = consulta;
      const suyas = sinergiasDe(tipo);
      const sabidas = suyas.filter((id) => id in estado!.sinergias);
      return cartel(EDIFICIOS[tipo].nombre, `Descubriste ${sabidas.length} de sus ${suyas.length} sinergias.`,
        ...sabidas.map((id) => {
          const otro = (SINERGIAS[id].partes as IdEdificio[]).find((p) => p !== tipo)!;
          const dibujo = miniatura(otro, activo);
          return renglon(id, h("figure", "", dibujo, h("figcaption", "", EDIFICIOS[otro].nombre)));
        }),
        ...suyas.filter((id) => !(id in estado!.sinergias)).map(() => h("div", "pareja oculta", h("figure", "", h("b", "", "???")), h("div", "", h("h3", "", "Sin descubrir")))),
        boton("chico", () => abrir(vuelve), undefined, vuelve ? "Volver" : "Cerrar"));
    }
    if (panel === "legado") {
      const e = estado;
      return cartel("Legado de " + e.mundo, "Vuelta " + (Math.floor((e.turno - 1) / (2 * cfg.turnosPorCara)) + 1) + " · " + e.batallas + " batallas",
        ...([AZUL, ROJO] as const).map(f => {
          const total = ZONAS.filter(z => duenioDeZona(e.zonas[z]) === f).length;
          const posesiones = ZONAS.flatMap(z => e.zonas[z]).filter(l => l.duenio === f).length;
          return h("div", "resumen-reino", pendon(f), h("h3", "", PERSONAJE[f]), h("p", "", total + " regiones · " + posesiones + " lugares"),
            h("small", "", "Tropas de nivel " + nivelTropa(estado!, f, cfg)));
        }), e.eras.length > 0 && eras(), volver());
    }
    if (panel === "demoler") {
      return cartel("Demoler edificio", "Perderás el edificio y el lugar quedará libre.",
        boton("oro", () => hacer({ tipo: "demoler", zona: vista, lugar: elegido }), undefined, "Demoler"), volver());
    }
    if (panel === "obras" || panel === "mejora") {
      const e = estado;
      const l = e.zonas[vista][elegido];
      const opcion = (a: Extract<Accion, {tipo: "ampliar" | "construir"}>, tipo: IdEdificio, nombre: string, clase: Clase) => {
        const n = (l.edificio?.niveles.length ?? 0) + 1;
        const motivo = impide(a);
        const pr = Math.max(0, guarnicion(cfg, tipo, n) - l.guarnicion);
        const ficha: FichaEdificio = EDIFICIOS[tipo];
        return boton("opcion", () => hacer(a), motivo, icono(iconoDe(ficha[clase])),
          h("span", "", h("b", clase, nombre), h("small", "", textoEfecto(ficha[clase])),
            h("small", "", precioObra(e, cfg, tipo, n) + " oro · " + pr + " PR · " + turnosObra(e, cfg, tipo) + (turnosObra(e, cfg, tipo) === 1 ? " turno" : " turnos")),
            motivo && h("small", "motivo", motivo)));
      };
      const elegir = (tipo: IdEdificio, a: (mejora: "base" | "propia") => Extract<Accion, {tipo: "ampliar" | "construir"}>) => (["base", "propia"] as const).map(mejora => {
        const clase = claseDe({ por: activo, mejora });
        return opcion(a(mejora), tipo, CLASE[clase], clase);
      });
      if (panel === "mejora") {
        const tipo = l.edificio!.tipo;
        return cartel("Mejorar " + EDIFICIOS[tipo].nombre, "Elegí el beneficio del próximo nivel.",
          ...elegir(tipo, mejora => ({ tipo: "ampliar", zona: vista, lugar: elegido, mejora })), volver());
      }
      if (proyecto) {
        const tipo = proyecto;
        const pi = cfg.investigacion.produccion[tipo];
        return cartel(EDIFICIOS[tipo].nombre, "Elegí con qué beneficio empieza." + (pi ? " También aporta " + pi + " PI por turno, una vez por edificio." : ""), miniatura(tipo, activo),
          ...elegir(tipo, mejora => ({ tipo: "construir", zona: vista, lugar: elegido, edificio: tipo, mejora })),
          boton("chico", () => abrir("obras"), undefined, "Elegir otro"));
      }
      const posibles = IDS_EDIFICIOS.filter(id => vedado(e, vista, elegido, id) === null);
      const grupos = [...new Set(posibles.map(grupoDe))];
      const c = cartel("Construir", l.ruina ? `Se pierde la ruina de ${EDIFICIOS[l.ruina.tipo].nombre}.` : "Elegí un edificio. Después elegís su primer beneficio.", ...grupos.flatMap(g => [
        h("h3", "grupo", g),
        ...posibles.filter(id => grupoDe(id) === g).map(id => {
          const motivo = impide({ tipo: "construir", zona: vista, lugar: elegido, edificio: id, mejora: "base" });
          const b = boton("plano", () => {
            proyecto = id;
            mostrar();
          }, motivo, miniatura(id, activo), h("b", "", EDIFICIOS[id].nombre), h("small", motivo ? "motivo" : "", motivo ?? precioObra(e, cfg, id, 1) + " oro · " + guarnicion(cfg, id, 1) + " PR"));
          b.title = motivo ?? textoEfecto(EDIFICIOS[id].base);
          return b;
        }),
      ]), volver());
      c.firstElementChild!.classList.add("ancho");
      return c;
    }
    if (panel === "cuartel") {
      const r = reinos[activo];
      const comprar = (cantidad: number) => {
        const a: Accion = { tipo: "comprarPR", cantidad };
        return boton("oro", () => hacer(a), impide(a), `Comprar ${cantidad} PR`, h("small", "", `${precioPR(estado!, cfg, cantidad)} oro`));
      };
      return cartel("Cuartel", `Tenés ${r.oro} de oro y ${r.pr} PR.`,
        comprar(1), comprar(5),
        nueva(), boton("chico", cerrar, undefined, "Cerrar"));
    }
    return null;
  }

  /** La piedra azul: los que cayeron en esta zona, o la tumba de uno de ellos con la cronica de quien lo vencio. */
  function lapida(): HTMLElement {
    const { eras, fase } = estado!;
    const t = textos().tumbas;
    const caido = (b: Bando): Bando => (b === AZUL ? ROJO : AZUL);
    const epoca = (i: number) => t.epoca(caido(eras[i].vencedor) === AZUL ? "heroe" : "villano", nombreDeEra(eras, i));
    const visitar = (i: number) => {
      tumba = i;
      abrir("tumba");
    };
    if (panel === "caidos") {
      const aca = eras.flatMap((e, i) => (e.final.encargo.zona === vista ? [i] : [])).reverse();
      return cartel(t.titulo(vista), aca.length ? "" : t.vacio,
        ...aca.map((i) => {
          const b = caido(eras[i].vencedor);
          return boton("pareja caido", () => visitar(i), undefined, avatar(b), h("div", "", h("b", "", eras[i].nombres[b]), h("small", "", epoca(i))));
        }), boton("chico", () => abrir(null), undefined, t.cerrar));
    }
    const { vencedor, nombres, reinos, final } = eras[tumba];
    const b = caido(vencedor);
    const frases = narrar(relatar(eras, tumba), { yo: nombres[vencedor], rival: nombres[b] });
    const c = cartel(nombres[b], epoca(tumba),
      h("div", "caido retrato", avatar(b), h("small", "", t.llego(reinos[b].lugares, reinos[b].pr))),
      h("blockquote", vencedor === AZUL ? "astral" : "umbral", ...frases.map((f) => h("p", "", f)), h("footer", "", avatar(vencedor), "— " + t.firma(nombres[vencedor], nombreDeEra(eras, tumba)))),
      boton("oro", async () => {
        await repetir(final.encargo, final.motor);
        mostrar();
      }, versionReproducible(final.motor) ? undefined : t.otraVersion, icono("armas"), t.verBatalla),
      // Desde el final de la era se vuelve ahi; desde el mapa, a la lista de la zona.
      boton("chico", () => abrir(fase === "turno" ? "caidos" : null), undefined, t.volver));
    c.firstElementChild!.classList.add("ancho", "lapida");
    return c;
  }

  /** El libro por encima de todo, en su propio documento para que los estilos no se mezclen. */
  function leer(historia: string, titulo: string): void {
    const m = textos().mundo;
    const hoja = h("iframe", "") as HTMLIFrameElement;
    hoja.title = titulo;
    hoja.srcdoc = historia;
    const cerrar = boton("", () => velo.remove(), undefined, m.cerrar);
    const velo = h("div", "velo lectura", cerrar, hoja);
    contenedor.append(velo);
    cerrar.focus();
  }

  /** Quien gano cada era cerrada. */
  const eras = (): HTMLElement => h("div", "eras", ...estado!.eras.map(({ vencedor, nombres, final }, i) => h("p", "dato", pendon(vencedor), `${nombreDeEra(estado!.eras, i)}: ${nombres[vencedor]} venció a ${nombres[vencedor === AZUL ? ROJO : AZUL]} en ${final.encargo.zona}`)));

  function mostrar(): void {
    const p = pregunta();
    const contenido = estado ? [cabecera(), tira(), h("div", "mapa-cuerpo", izquierda(), centro(), derecha()), pie()] : [h("div", "portada", mapa("Valdepuente"))];
    if (p) {
      contenido.forEach(el => el.inert = true);
      p.firstElementChild!.setAttribute("role", "dialog");
      p.firstElementChild!.setAttribute("aria-modal", "true");
    }
    contenedor.replaceChildren(...contenido, ...(p ? [p] : []));
    if (estado && !p) {
      requestAnimationFrame(() => {
        const zonas = contenedor.querySelector<HTMLElement>(".zonas");
        const actual = zonas?.querySelector<HTMLElement>(".elegida");
        if (zonas && actual && zonas.scrollWidth > zonas.clientWidth) {
          zonas.scrollLeft = actual.offsetLeft + (actual.offsetWidth - zonas.clientWidth) / 2;
        }
      });
    }
    if (p) {
      const dialogo = p.querySelector<HTMLElement>(".cartel")!;
      dialogo.tabIndex = -1;
      dialogo.focus({ preventScroll: true });
    }
    clearTimeout(mensaje);
    if (aviso && !p && estado) {
      const nota = h("div", "aviso", aviso);
      nota.setAttribute("role", "status");
      contenedor.append(nota);
      mensaje = setTimeout(() => nota.remove(), 4500);
      aviso = "";
    }
  }
  contenedor.addEventListener("keydown", e => {
    if (e.key === "Escape" && panel) abrir(null);
  });
  return { mostrar };
}
