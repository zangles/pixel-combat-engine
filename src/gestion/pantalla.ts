/** La pantalla de la campania. Dibuja el estado y convierte los toques en acciones; las reglas estan en partida.ts. */
import { panorama, retrato, sprites } from "../arte.ts";
import { ATRIBUTOS } from "../modificadores.ts";
import { AZUL, CONFIG, ROJO, type Bando } from "../motor.ts";
import { paisaje } from "../paisaje.ts";
import { generar } from "../generador.ts";
import { semillaNueva } from "../azar.ts";
import { NOMBRES } from "../unidades.ts";
import { BENDICIONES, CONFIG_GESTION as cfg, EDIFICIOS, ZONAS, type Efecto, type FichaEdificio, type IdBendicion, type IdEdificio, type IdZona } from "./config.ts";
import { aplicar, beneficios, claseDe, crearPartida, duenioDeZona, encargo, guarnicion, ingresos, precio, precioObra, produccion, restaurar, serializar, VERDE, type Accion, type Clase, type Estado, type Evento, type Faccion, type Lugar } from "./partida.ts";
import { costo, type Batallon, type Encargo } from "./pelea.ts";

const GUARDADO = "anverso-campania";
const PERSONAJE = ["Héroe", "Villano"] as const;
const DOMINIO = ["Dominio del héroe", "Dominio del villano", "Territorio goblin"] as const;
const INFLUENCIA = ["Astral", "Umbral"] as const;
const CLASE: Record<Clase, string> = { base: "Base", astral: "Astral", umbral: "Umbral" };
/** Donde se dibuja cada lugar, en porcentaje de la escena. */
const SITIOS = [[23, 26], [77, 25], [50, 52], [23, 78], [77, 77]] as const;

type Hijo = Node | string | null | false | undefined;
function h(etiqueta: string, clase: string, ...hijos: Hijo[]): HTMLElement {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  e.append(...hijos.filter((x): x is Node | string => !!x));
  return e;
}
function boton(clase: string, alTocar: () => void, motivo: string | undefined, ...hijos: Hijo[]): HTMLButtonElement {
  const b = h("button", clase, ...hijos) as HTMLButtonElement;
  b.disabled = motivo !== undefined;
  if (motivo) b.title = motivo;
  b.addEventListener("click", alTocar);
  return b;
}
const copia = (c: HTMLCanvasElement): HTMLCanvasElement => {
  const n = document.createElement("canvas");
  n.width = c.width;
  n.height = c.height;
  n.getContext("2d")!.drawImage(c, 0, 0);
  n.setAttribute("aria-hidden", "true");
  return n;
};
/** El estandarte de una faccion. Los goblins usan el rojo teñido de verde. */
const estandarte = (f: Faccion): HTMLElement => h("span", `estandarte${f === VERDE ? " goblin" : ""}`, copia(sprites[f === AZUL ? 8 : 9]));
const dibujo = (svg: string, clase: string): HTMLElement => {
  const e = h("span", clase);
  e.innerHTML = `<svg viewBox="0 0 48 44" shape-rendering="crispEdges" aria-hidden="true">${svg}</svg>`;
  return e;
};
// Genericos hasta que esten definidos los edificios.
const CASA = `<path fill="#0b0f14" d="M4 20 24 3l20 17v3h-3v19H7V23H4z"/><path fill="#d9b987" d="M9 22h30v18H9z"/><path fill="#b08a5a" d="M9 34h30v6H9z"/><path fill="var(--techo)" d="M6 20 24 5l18 15v1H6z"/><path fill="#0004" d="M24 5l18 15v1H24z"/><path fill="#5a3517" d="M20 28h8v12h-8z"/><path fill="#ffe08a" d="M12 26h5v5h-5zM31 26h5v5h-5z"/>`;
const TIENDA = `<path fill="#0b0f14" d="M3 40 22 6h4l19 34v2H3z"/><path fill="#7a9a35" d="M6 40 24 8l18 32z"/><path fill="#4f6b1f" d="M24 8l18 32H29z"/><path fill="#1a1208" d="M24 20 17 40h14z"/><path fill="#e8e0c0" d="M20 3h8v6h-8z"/><path fill="#1a1208" d="M21 5h2v2h-2zM25 5h2v2h-2z"/>`;
const PARCELA = `<path fill="#8a6a3c" d="M6 20 24 12l18 8-18 12z"/><path fill="none" stroke="#e8d9b0" stroke-width="1.5" d="M6 18 24 10l18 8-18 12z"/><path fill="#5a3f1e" d="M5 13h3v9H5zM23 5h3v9h-3zM40 13h3v9h-3zM23 25h3v9h-3z"/>`;

const signo = (v: number): string => `${v > 0 ? "+" : ""}${v.toLocaleString("es")}`;
function textoEfecto({ oro, pr, combate }: Efecto, veces = 1): string {
  if (oro) return `${signo(oro * veces)} oro por turno`;
  if (pr) return `${signo(pr * veces)} PR por turno`;
  if (!combate) return "";
  return `${signo(combate.valor * veces)} % ${ATRIBUTOS[combate.atributo].nombre.toLowerCase()}${combate.tipo === undefined ? "" : ` de ${NOMBRES[combate.tipo].toLowerCase()}`}`;
}

export interface Enlace {
  contenedor: HTMLElement;
  /** Despliega y juega la batalla en el simulador. Devuelve el ejercito que peleo, o null si se arrepintio. */
  pelear(encargo: Encargo, presupuesto: number, contra: Faccion): Promise<Batallon[] | null>;
  salir(): void;
}

export function crearCampania({ contenedor, pelear, salir }: Enlace): { mostrar(): void } {
  let estado: Estado | null = cargar();
  let vista: IdZona = estado?.reinos[estado.activo].zona ?? "Albor";
  let elegido = 0;
  let aviso = "";
  let cuartel = false;
  const escenas = new Map<string, HTMLCanvasElement>();

  function cargar(): Estado | null {
    try {
      return restaurar(localStorage.getItem(GUARDADO)!, cfg);
    } catch {
      return null;
    }
  }

  function empezar(primero: Bando): void {
    estado = crearPartida(cfg, semillaNueva(), primero).estado;
    vista = "Albor";
    elegido = 0;
    aviso = "Elegí una zona y viajá: el viaje lleva un turno.";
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
  function hacer(a: Accion): void {
    const paso = aplicar(estado!, a, cfg);
    if (paso.error) aviso = paso.error;
    else {
      estado = paso.estado;
      aviso = contar(paso.eventos);
      guardar();
    }
    mostrar();
  }
  const contar = (eventos: Evento[]): string => eventos.map((e) => {
    if (e.tipo === "obra") return `${EDIFICIOS[e.edificio].nombre} de ${e.zona} llegó al nivel ${e.nivel}.`;
    if (e.tipo === "turno") return `Cobraste ${e.oro} de oro y ${e.pr} PR.`;
    if (e.tipo !== "batalla") return "";
    const quien = e.contra === VERDE ? "los goblins" : `el ${PERSONAJE[e.contra].toLowerCase()}`;
    const fin = !e.gana ? `El lugar resistió y su guarnición está completa` : e.contra === VERDE || e.destruye ? "El lugar quedó limpio: es de quien construya primero" : "El edificio ahora es tuyo";
    return `${e.gana ? "Victoria" : "Derrota"} contra ${quien}. Gastaste ${e.gasto} PR. ${fin}.`;
  }).filter(Boolean).join(" ");

  async function atacar(lugar: number, destruir: boolean): Promise<void> {
    const e = estado!;
    const l = e.zonas[vista][lugar];
    const tomar = l.duenio !== VERDE && !destruir;
    const pr = e.reinos[e.activo].pr - (tomar ? l.guarnicion : 0);
    const ejercito = await pelear(encargo(e, cfg, lugar, []), pr, l.duenio!);
    // Se vuelve a jugar sin dibujar: la misma semilla y el mismo despliegue dan el mismo resultado que se vio.
    if (ejercito) hacer({ tipo: "atacar", lugar, ejercito, destruir });
    else mostrar();
  }

  function escena(zona: IdZona): HTMLCanvasElement {
    const clave = `${estado!.semilla}/${zona}`;
    let c = escenas.get(clave);
    if (!c) {
      c = document.createElement("canvas");
      const e = 6;
      c.width = CONFIG.ancho * e;
      c.height = CONFIG.alto * e;
      const ctx = c.getContext("2d")!;
      const { arcos } = paisaje(ctx, generar(CONFIG.ancho, CONFIG.alto, { zona, semilla: clave }), e, document.createElement("canvas"), false);
      for (const { frente, x, y } of arcos) ctx.drawImage(frente, x, y);
      c.setAttribute("aria-hidden", "true");
      escenas.set(clave, c);
    }
    return c;
  }

  const lateral = (bando: Bando): HTMLElement => {
    const r = estado!.reinos[bando];
    return h("div", `quien ${bando === AZUL ? "azul" : "rojo r"}${estado!.activo === bando ? " activo" : ""}`,
      estandarte(bando), retrato(10 + bando),
      h("div", "", h("b", "", PERSONAJE[bando]), h("small", "", r.zona ? `En ${r.zona}` : "En su cuartel")));
  };

  function cabecera(): HTMLElement {
    const e = estado!;
    const r = e.reinos[e.activo];
    const { oro, pr } = ingresos(e, e.activo, cfg);
    const largo = cfg.turnosPorCara;
    return h("header", "mapa-cabecera",
      lateral(AZUL),
      h("div", "saldos", h("span", "", h("i", "moneda"), h("b", "", String(r.oro)), h("small", "", `${signo(oro)} por turno`)), h("span", "", h("i", "casco"), h("b", "", `${r.pr} PR`), h("small", "", `${signo(pr)} por turno`))),
      h("h1", "", "ANVERSO"),
      h("div", "saldos", h("span", "", h("b", "", `Turno ${((e.turno - 1) % largo) + 1} / ${largo}`), h("small", "", `Vuelta ${Math.floor((e.turno - 1) / (largo * 2)) + 1}${r.bendicion ? ` · ${BENDICIONES[r.bendicion].nombre}` : ""}`))),
      lateral(ROJO));
  }

  function tira(): HTMLElement {
    return h("nav", "zonas", ...ZONAS.map((zona) => {
      const duenio = duenioDeZona(estado!.zonas[zona]);
      const b = boton(`zona${zona === vista ? " elegida" : ""}`, () => {
        vista = zona;
        elegido = 0;
        mostrar();
      }, undefined, panorama(zona), h("span", "", duenio !== null && estandarte(duenio), zona));
      b.setAttribute("aria-pressed", String(zona === vista));
      for (const bando of [AZUL, ROJO] as const) if (estado!.reinos[bando].zona === zona) b.append(h("em", `aca ${bando === AZUL ? "azul" : "rojo"}`, retrato(10 + bando)));
      return b;
    }));
  }

  function izquierda(): HTMLElement {
    const e = estado!;
    const lugares = e.zonas[vista];
    const duenio = duenioDeZona(lugares);
    const total = { oro: 0, pr: 0 };
    for (const l of lugares) if (l.duenio === e.activo && l.edificio) {
      const p = produccion(l.edificio);
      total.oro += p.oro;
      total.pr += p.pr;
    }
    const obra = lugares.find((l) => l.duenio === e.activo && l.obra)?.obra;
    const fila = (nombre: string, valor: string) => h("p", "fila", nombre, h("b", "", valor));
    const aqui = e.reinos[e.activo].zona === vista;
    const motivo = impide({ tipo: "viajar", zona: vista });
    return h("aside", "lado",
      h("h2", "", vista), h("small", "", duenio === null ? "Zona repartida" : DOMINIO[duenio]), h("hr", ""),
      h("h3", "", "Lugares"),
      ...([AZUL, ROJO, VERDE] as const).map((f) => fila(["Héroe", "Villano", "Goblins"][f], String(lugares.filter((l) => l.duenio === f).length))),
      fila("Limpios", String(lugares.filter((l) => l.duenio === null).length)), h("hr", ""),
      h("h3", "", "Tu producción acá"), fila("Oro", signo(total.oro)), fila("Reclutamiento", signo(total.pr)),
      obra && h("hr", ""), obra && h("h3", "", "En obra"), obra && fila(EDIFICIOS[obra.tipo].nombre, `${obra.faltan} ${obra.faltan === 1 ? "turno" : "turnos"}`),
      h("div", "abajo", aqui ? h("small", "", "Estás en esta zona.") : boton("oro", () => hacer({ tipo: "viajar", zona: vista }), motivo, "Viajar acá", h("small", "", "Termina el turno"))));
  }

  function centro(): HTMLElement {
    const e = estado!;
    const c = h("div", "escena", escena(vista));
    e.zonas[vista].forEach((l, k) => {
      const [x, y] = SITIOS[k];
      const nivel = l.edificio?.niveles.length ?? 0;
      const nombre = l.duenio === VERDE ? `Goblins · ${l.guarnicion} PR` : l.edificio ? `${EDIFICIOS[l.edificio.tipo].nombre} · Nv. ${nivel}` : l.obra ? `${EDIFICIOS[l.obra.tipo].nombre} en obra` : "Lugar limpio";
      const b = boton(`sitio${k === elegido ? " elegido" : ""}`, () => {
        elegido = k;
        mostrar();
      }, undefined,
        dibujo(l.duenio === VERDE ? TIENDA : l.edificio || l.obra ? CASA : PARCELA, `edificio${l.duenio === ROJO ? " rojo" : ""}${!l.edificio && l.obra ? " sin-terminar" : ""}`),
        l.duenio !== null && estandarte(l.duenio), l.obra && h("em", "faltan", `⚒ ${l.obra.faltan}`), h("span", "rotulo", nombre));
      b.style.left = `${x}%`;
      b.style.top = `${y}%`;
      b.setAttribute("aria-pressed", String(k === elegido));
      c.append(b);
    });
    for (const bando of [AZUL, ROJO] as const) if (e.reinos[bando].zona === vista) c.append(h("span", `personaje ${bando === AZUL ? "azul" : "rojo"}`, retrato(10 + bando)));
    return c;
  }

  function derecha(): HTMLElement {
    const e = estado!;
    const l = e.zonas[vista][elegido];
    const yo = e.activo;
    const r = e.reinos[yo];
    const aca = r.zona === vista;
    const lado = h("aside", "lado");
    const minimo = Math.min(...[0, 1, 2, 3].map((t) => costo(t as 0, r.nivelTropa)));
    const paraAtacar = (reserva: number): string | undefined => (!aca ? "Tenés que estar en la zona" : r.pr - reserva < minimo ? "No te alcanzan los PR" : undefined);
    const precios = (oro: number, pr: number) => h("small", "", `${oro} oro${pr ? ` y ${pr} PR` : ""}`);

    if (l.duenio === VERDE) {
      const motivo = paraAtacar(0);
      lado.append(h("h2", "", "Campamento goblin"), h("p", "", `Defienden con ${l.guarnicion} PR. Si ganás, el lugar queda limpio para construir.`),
        h("div", "abajo", boton("oro", () => atacar(elegido, false), motivo, "Atacar", h("small", "", motivo ?? "No gasta el turno"))));
      return lado;
    }
    if (l.duenio === null) {
      lado.append(h("h2", "", "Lugar limpio"), h("p", "", "Es de quien construya primero. Los PR quedan como guarnición."));
      for (const tipo of Object.keys(EDIFICIOS) as IdEdificio[]) {
        const a: Accion = { tipo: "construir", zona: vista, lugar: elegido, edificio: tipo };
        const motivo = impide(a);
        lado.append(boton("opcion", () => hacer(a), motivo, h("b", "", EDIFICIOS[tipo].nombre), h("span", "", textoEfecto(EDIFICIOS[tipo].base)), motivo ? h("small", "", motivo) : precios(precioObra(e, tipo, 1), guarnicion(cfg, vista, elegido, 1))));
      }
      return lado;
    }
    lado.append(...ficha(l).filter((x): x is Node | string => !!x));
    if (l.duenio === yo) {
      if (l.obra) lado.append(h("p", "", `${l.edificio ? "Sube de nivel" : "Se termina"} en ${l.obra.faltan} ${l.obra.faltan === 1 ? "turno" : "turnos"}.`));
      else if (l.edificio) {
        const { tipo, niveles } = l.edificio;
        const datos: FichaEdificio = EDIFICIOS[tipo];
        lado.append(h("h3", "", "Subir de nivel"));
        for (const mejora of ["base", "propia"] as const) {
          const clase = claseDe({ por: yo, mejora });
          const a: Accion = { tipo: "ampliar", zona: vista, lugar: elegido, mejora };
          const motivo = impide(a);
          lado.append(boton("opcion", () => hacer(a), motivo, h("b", clase, CLASE[clase]), h("span", "", textoEfecto(datos[clase])), motivo ? h("small", "", motivo) : precios(precioObra(e, tipo, niveles.length + 1), guarnicion(cfg, vista, elegido, niveles.length + 1) - l.guarnicion)));
        }
        lado.append(h("div", "abajo", boton("chico", () => hacer({ tipo: "demoler", zona: vista, lugar: elegido }), undefined, "Demoler")));
      }
      return lado;
    }
    const tomar = paraAtacar(l.guarnicion);
    const destruir = paraAtacar(0);
    lado.append(h("div", "abajo",
      boton("oro", () => atacar(elegido, false), tomar, "Tomarlo", h("small", "", tomar && aca ? `${tomar}: reservás ${l.guarnicion} para defenderlo` : tomar ?? `Reservás ${l.guarnicion} PR para defenderlo`)),
      boton("", () => atacar(elegido, true), destruir, "Destruirlo", h("small", "", destruir ?? "Da oro y deja el lugar limpio"))));
    return lado;
  }

  /** Nivel, influencia, beneficios y defensa de un edificio. */
  function ficha(l: Lugar): Hijo[] {
    const tipo = (l.edificio ?? l.obra)!.tipo;
    const niveles = l.edificio?.niveles ?? [];
    const de = (b: Bando) => niveles.filter((n) => n.por === b).length;
    const parte = (b: Bando) => Math.round((100 * de(b)) / niveles.length);
    return [
      h("h2", "", EDIFICIOS[tipo].nombre), h("small", "", `${l.duenio === AZUL ? "Del héroe" : "Del villano"} · Nivel ${niveles.length} / ${cfg.nivelMaximoEdificio}`), h("hr", ""),
      niveles.length > 0 && h("h3", "", "Influencia"),
      niveles.length > 0 && h("div", "influencia", ...Array.from({ length: cfg.nivelMaximoEdificio }, (_, i) => h("i", niveles[i] ? (niveles[i].por === AZUL ? "sol" : "luna") : "", niveles[i] ? (niveles[i].por === AZUL ? "☀" : "☾") : ""))),
      niveles.length > 0 && h("p", "partes", ...([AZUL, ROJO] as const).filter((b) => de(b)).map((b) => h("span", b === AZUL ? "astral" : "umbral", `${parte(b)} % ${INFLUENCIA[b]}`))),
      l.edificio && h("h3", "", "Beneficios"),
      ...(l.edificio ? beneficios(l.edificio).map(({ clase, veces, efecto }) => h("p", `beneficio ${clase}`, textoEfecto(efecto, veces))) : []),
      h("p", "", `Guarnición: ${l.guarnicion} PR, con ${cfg.defensa * Math.max(1, niveles.length)} % más de defensa.`), h("hr", ""),
    ];
  }

  function pie(): HTMLElement {
    return h("footer", "mapa-pie",
      boton("chico", salir, undefined, "Volver al simulador"),
      boton("chico", () => {
        cuartel = true;
        mostrar();
      }, undefined, "Cuartel"),
      h("p", "", aviso),
      boton("oro", () => hacer({ tipo: "esperar" }), estado!.fase === "turno" ? undefined : "", "Finalizar turno"));
  }

  /** Una pregunta por encima del mapa. */
  const cartel = (titulo: string, texto: string, ...botones: HTMLElement[]) => h("div", "velo", h("section", "cartel", h("h2", "", titulo), h("p", "", texto), h("div", "opciones", ...botones)));

  function pregunta(): HTMLElement | null {
    if (!estado) {
      return cartel("Nueva campaña", "¿Quién abre la era? El otro juega después, sobre el mundo que le dejes.",
        ...([AZUL, ROJO] as const).map((b) => boton("personaje-opcion", () => empezar(b), undefined, retrato(10 + b), h("b", "", PERSONAJE[b]))), boton("chico", salir, undefined, "Volver al simulador"));
    }
    const { fase, activo, reinos } = estado;
    const nueva = () => boton("chico", () => {
      estado = null;
      mostrar();
    }, undefined, "Empezar otra campaña");
    if (fase === "bendicion") {
      return cartel(`Gira la moneda: ahora sos el ${PERSONAJE[activo].toLowerCase()}`, "Elegí una bendición para esta cara.",
        ...(Object.keys(BENDICIONES) as IdBendicion[]).map((id) => {
          const { nombre, descuento, ataque } = BENDICIONES[id];
          return boton("oro", () => {
            hacer({ tipo: "bendecir", bendicion: id });
          }, undefined, nombre, h("small", "", descuento ? `${Math.round(descuento * 100)} % menos de oro en todo` : `+${ataque} % de ataque al conquistar`));
        }));
    }
    if (fase === "decision") {
      return cartel("Se completó la vuelta", `El héroe guarda ${reinos[AZUL].pr} PR y el villano, ${reinos[ROJO].pr}.`,
        boton("oro", () => hacer({ tipo: "duelo" }), undefined, "Enfrentamiento final", h("small", "", "Cierra la era")), boton("oro", () => hacer({ tipo: "seguir" }), undefined, "Girar la moneda", h("small", "", "Otra vuelta para los dos")));
    }
    if (fase === "duelo") return cartel("Enfrentamiento final", `El héroe llega con ${reinos[AZUL].pr} PR y el villano, con ${reinos[ROJO].pr}. La batalla final todavía no está hecha.`, nueva(), boton("chico", salir, undefined, "Volver al simulador"));
    if (cuartel) {
      const r = reinos[activo];
      const cerrar = () => {
        cuartel = false;
        mostrar();
      };
      const comprar = (cantidad: number) => {
        const a: Accion = { tipo: "comprarPR", cantidad };
        return boton("oro", () => hacer(a), impide(a), `Comprar ${cantidad} PR`, h("small", "", `${precio(estado!, cantidad * cfg.precioPR)} oro`));
      };
      const sube = cfg.entrenar[r.nivelTropa - 1];
      return cartel("Cuartel", `Tenés ${r.oro} de oro y ${r.pr} PR. Tus batallones son de nivel ${r.nivelTropa} de ${cfg.nivelMaximoTropa}.`,
        comprar(1), comprar(5),
        boton("oro", () => hacer({ tipo: "entrenar" }), impide({ tipo: "entrenar" }), "Subir el nivel de tropa", h("small", "", sube ? `${precio(estado!, sube)} oro` : "Nivel máximo")),
        nueva(), boton("chico", cerrar, undefined, "Cerrar"));
    }
    return null;
  }

  function mostrar(): void {
    const p = pregunta();
    contenedor.replaceChildren(...(estado ? [cabecera(), tira(), h("div", "mapa-cuerpo", izquierda(), centro(), derecha()), pie()] : []), ...(p ? [p] : []));
  }
  return { mostrar };
}
