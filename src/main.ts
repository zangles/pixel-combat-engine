import { suelo, proyectar } from "./relieve.ts";
import { panorama, retrato } from "./arte.ts";
import { crearAzar, semillaNueva } from "./azar.ts";
import { codificar, decodificar } from "./codigo.ts";
import { COMPORTAMIENTOS, HABITUAL, type IdComportamiento } from "./comportamientos.ts";
import { aislados, COSTOS, COSTOS_CREATIVO, despliegueInicial, disponible, formar, lugarSugerido, medidas, PRESUPUESTO, sinLlegada, tramoTransitable, ubicar } from "./despliegue.ts";
import { Dibujo } from "./dibujo.ts";
import { EDIFICIOS, NIVEL_MAXIMO, type Edificio, type IdEdificio } from "./edificios.ts";
import { hayObreros, repartirPruebas } from "./cuadrilla.ts";
import { MEJORAS_IA, MEJORAS_JUGADOR, planear, prepararEncuentro, VERSION_IA, type Encuentro } from "./encuentro.ts";
import { avatar, pendon } from "./gestion/arte.ts";
import { crearCampania } from "./gestion/pantalla.ts";
import { VERDE, type Faccion } from "./gestion/partida.ts";
import { costo, escenario, ordenar as ubicarEjercito, resultadoDeBatalla, soldados, type BatallaJugada, type Encargo } from "./gestion/pelea.ts";
import { leerMapa, type Lectura } from "./lectura.ts";
import { describir, espiar, espiarEfectos, espionajeEfectivo, type Visto } from "./espionaje.ts";
import { generarConEdificios, RASGOS, recetaDe, ZONAS, type Pedido, type Rasgo } from "./generador.ts";
import { AZUL, Batalla, CONFIG, DT, ROJO, type Bando, TIPOS, TRAMOS_MAXIMOS, VERSION_MOTOR, versionReproducible, type Bloque, type Despliegue, type Tipo, type Tramo } from "./motor.ts";
import { Reproductor, VELOCIDADES } from "./reproductor.ts";
import { agrupar, ATRIBUTOS, esOrden, IDS_ATRIBUTOS, leerModificadores, nivelOrden, type FichaAtributo, type IdAtributo, type IdOrden, type Modificador } from "./modificadores.ts";
import { ALTURA_MAXIMA, PUENTE, SUELO, Terreno, TERRENOS, type TipoTerreno } from "./terreno.ts";
import { COLORES, ICONOS, NOMBRES, RUTA, tonoAltura, VISTA_TERRENO } from "./unidades.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const campo = $<HTMLCanvasElement>("campo");
const dibujo = new Dibujo(campo, pendon(VERDE));
const principal = $<HTMLButtonElement>("principal");
const omitir = $<HTMLInputElement>("omitir");
const resolver = $<HTMLButtonElement>("resolver-batalla");
const posicion = $<HTMLInputElement>("posicion");
const desenlace = $<HTMLDialogElement>("desenlace");
const pausa = $<HTMLButtonElement>("pausa");
const pausaVivo = $<HTMLButtonElement>("pausa-vivo");
const espejo = $<HTMLButtonElement>("espejo");
const vistas = [$("jugador"), $("creador")];
const modos = [...document.querySelectorAll<HTMLButtonElement>("[data-modo]")];
const parejo = $<HTMLButtonElement>("parejo");
for (const v of VELOCIDADES) {
  const boton = document.createElement("button");
  boton.dataset.vel = String(v);
  boton.textContent = v.toLocaleString("es-AR") + "×";
  boton.setAttribute("aria-pressed", String(v === 1));
  $("velocidades").append(boton);
}
const velocidades = [...document.querySelectorAll<HTMLButtonElement>("[data-vel]")];
const botonesIA = [...document.querySelectorAll<HTMLButtonElement>("[data-ia]")];
const vaciar = $<HTMLButtonElement>("vaciar");
const paleta = $("paleta");
const fantasma = $("fantasma");
const AYUDA = "Tocá o arrastrá una tropa para sumarla. Tocá un batallón para darle órdenes o arrastralo fuera del campo para quitarlo.";
const GUARDADO = "valdepuente-despliegue";
const GUARDADO_TERRENO = "valdepuente-terreno";
const GUARDADO_ALTURA = "valdepuente-altura";
const GUARDADO_PEDIDO = "valdepuente-pedido";
const GUARDADO_MARCAS = "valdepuente-marcas";
const GUARDADO_EFECTOS = "valdepuente-efectos";
const GUARDADO_PARTIDA = "valdepuente-partida";
const IDS_EDIFICIOS = Object.keys(EDIFICIOS) as IdEdificio[];

const partida = recuperarPartida();
const guardado = recuperar();
let despliegue = guardado ?? despliegueInicial(CONFIG);
let terreno = recuperarTerreno() ?? new Terreno(CONFIG.ancho, CONFIG.alto);
/** Lo que se le pide al generador. */
let pedido: Pedido = recuperarPedido() ?? { zona: "Valdepuente", semilla: "1", exigencias: {}, simetrico: false };
/** Decide el desorden inicial de cada batalla. Con la misma, sale identica. */
let semillaCombate = semillaNueva();
/** Vista con todos los paneles. La otra, la de jugador, los oculta; la partida es la misma. */
let creativo = partida?.creativo ?? false;
let modo: "tropas" | "terreno" = "tropas";
let antesDelEspejo: { despliegue: Despliegue; efectos: [Modificador[], Modificador[]] } | null = null;
/** Ventajas y desventajas de cada bando. */
let efectos: [Modificador[], Modificador[]] = recuperarEfectos();
/** Las ordenes de un batallon: su comportamiento y su ruta. */
type Orden = Pick<Bloque, "comportamiento" | "ruta">;
/** La orden completa de los batallones que hoy no la pueden cumplir entera, por si se desbloquea lo que falta. */
const pendientes = new WeakMap<Bloque, Orden>();
const puntosDeRuta = (bando: Bando): number => nivelOrden(efectos[bando], "ruta");
const puedeMarchar = (bando: Bando): boolean => nivelOrden(efectos[bando], "marcha") > 0;
const puede = (bando: Bando, id: IdComportamiento): boolean => id === "asalto" || nivelOrden(efectos[bando], id) > 0;

/** Los despliegues y codigos anteriores a las mejoras traen ordenes sin su permiso: se les da el que usan. */
function habilitarOrdenes(): void {
  for (const bando of [AZUL, ROJO] as const) for (const b of despliegue[bando]) {
    const dar = (atributo: IdAtributo, valor: number) => {
      if (valor > 0) efectos[bando] = agrupar([...efectos[bando], { atributo, valor }]);
    };
    dar("ruta", (b.ruta?.length ?? 0) - puntosDeRuta(bando));
    if (b.ruta?.some((t) => t.modo === "marchar") && !puedeMarchar(bando)) dar("marcha", 1);
    if (b.comportamiento !== "asalto" && !puede(bando, b.comportamiento)) dar(b.comportamiento, 1);
  }
}

/** Deja en cada batallon solo lo que puede cumplir, asi se ve lo mismo que hace el motor. */
function ajustarOrdenes(): void {
  for (const bando of [AZUL, ROJO] as const) for (const b of despliegue[bando]) {
    const orden = pendientes.get(b) ?? { comportamiento: b.comportamiento, ruta: b.ruta?.map((t) => ({ ...t })) };
    const marcha = puedeMarchar(bando);
    const ruta = orden.ruta?.slice(0, puntosDeRuta(bando)).map((t): Tramo => (marcha ? { ...t } : { ...t, modo: "pelear" }));
    b.comportamiento = puede(bando, orden.comportamiento) ? orden.comportamiento : "asalto";
    if (ruta?.length) b.ruta = ruta;
    else delete b.ruta;
    const entera = b.comportamiento === orden.comportamiento && (orden.ruta ?? []).every((t, k) => ruta![k]?.modo === t.modo);
    if (entera) pendientes.delete(b);
    else pendientes.set(b, orden);
  }
}

/** El jugador cambio la orden a mano: vale la nueva, aunque despues se desbloquee algo. */
function ordenar(b: Bloque): void {
  pendientes.delete(b);
  guardar();
}
if (guardado) habilitarOrdenes();
ajustarOrdenes();

/** Que bando maneja la IA, si maneja alguno. Es independiente de la vista: `creativo` solo decide que paneles se muestran. */
let iaManeja: Bando | null = partida ? partida.ia : AZUL;
const contraIA = () => iaManeja !== null;
/** El bando de la IA y el del jugador. Sin IA el jugador maneja los dos, y esto no se usa. */
const suyo = (): Bando => iaManeja ?? AZUL;
const mio = (): Bando => (suyo() === AZUL ? ROJO : AZUL);
const con = (bando: Bando, bloques: Bloque[]): Despliegue => (bando === AZUL ? [bloques, despliegue[ROJO]] : [despliegue[AZUL], bloques]);
const BANDO = ["azul", "rojo"] as const;
const PLURAL = ["azules", "rojos"] as const;
let planIA = partida?.plan ?? "";
/** Con que mapa y ordenes eligio la IA su plan. */
let huellaPlan = partida?.huella ?? "";
/** Ya se peleo contra esta formacion: volver a desplegar no puede esconder lo que se vio. */
let conocida = partida?.conocida ?? false;
/** Lo que habia armado a mano en el bando de la IA, para devolverlo cuando lo deje. */
let guardadosDelRival: Bloque[] = partida?.propios ?? [];
/** En la vista creativa, mostrar a la IA sin las limitaciones del espionaje. */
let revelada = false;
/** En la vista creativa, marcar en el mapa lo que encuentra la IA. */
let conLectura = false;
let leido: { terreno: Terreno; version: number; bando: Bando; lectura: Lectura } | null = null;
const efectivo = () => espionajeEfectivo(efectos[mio()], efectos[suyo()]);
const seEspia = () => desplegando && contraIA() && !conocida && !(creativo && revelada);
/** Lo que se conoce de cada batallon de la IA; null si se ve todo. */
const vistos = (): Visto[] | null => seEspia() ? espiar(despliegue[suyo()], efectos[suyo()], efectivo(), pedido.semilla) : null;
/** Una batalla de la campania: el laboratorio queda guardado y vuelve al terminar. */
let campania: { encargo: Encargo; presupuesto: number; final: boolean; registrar(): void; cerrar(): void } | null = null;
const costos = () => campania ? TIPOS.map((t) => costo(t, campania!.encargo.atacante.nivelTropa)) as unknown as typeof COSTOS : contraIA() ? COSTOS : COSTOS_CREATIVO;
const presupuesto = () => campania?.presupuesto ?? PRESUPUESTO;
const saldo = (bando: Bando) => disponible(despliegue[bando], costos(), presupuesto());
const porBatallon = (tipo: Tipo) => campania ? soldados(tipo, campania.encargo.atacante.nivelTropa) : CONFIG.soldadosPorBloque[tipo];
/** Lo que la IA tiene en cuenta al elegir. El espionaje no cambia sus planes. */
const mejorasIA = () => efectos[suyo()].filter((m) => m.atributo !== "espionaje").map((m) => `${m.atributo}:${m.tipo ?? ""}:${m.valor}`).sort().join();
const huella = () => `${VERSION_IA}/${suyo()}/${mejorasIA()}/${terreno.casillas.join("")}/${terreno.alturas.join("")}`;
const planViejo = () => !campania && contraIA() && huellaPlan !== huella();
/** A que tropa se le estan editando; undefined = a todas. */
let destino: Tipo | undefined;
/** Lo que deja el pincel: un tipo de terreno o una altura. */
let tinta: { tipo: TipoTerreno } | { altura: number } = { tipo: 1 };
let suave = true;
let radio = 6;
let espejar = false;
/** Para el puente se conserva la primera esquina y el mapa al iniciar el trazo. */
let trazo: { puntero: number; x: number; y: number; base?: Uint8Array } | null = null;
let pincel: { x: number; y: number; radio: number } | null = null;
let batalla: Batalla;
let desplegando = true;
let reproductor: Reproductor | null = null;
let velocidad = 1;
let ultimo = 0;
/** Bloque en la mano. ox, oy: distancia del puntero a su centro. desde: donde se lo toco, hasta que empieza a moverse. */
let agarre: { bando: Bando; bloque: Bloque; ox: number; oy: number; puntero: number; desde?: [number, number] } | null = null;
/** Batallon con el menu abierto. */
let elegido: { bando: Bando; bloque: Bloque } | null = null;
/** Ruta que se esta trazando: cada toque en el mapa suma un punto. */
let trazando: { bando: Bando; bloque: Bloque; previa: Tramo[] | undefined; previo: IdComportamiento } | null = null;
/** Punto de una ruta que se esta tocando o arrastrando. */
let punto: { bando: Bando; bloque: Bloque; k: number; original: Tramo; puntero: number; desde?: [number, number] } | null = null;
let simulando = false;

function batallon(tipo: Tipo): Bloque {
  return { tipo, soldados: porBatallon(tipo), x: 0, y: 0, comportamiento: HABITUAL[tipo] };
}

/** El despliegue se recuerda en este navegador; si no se puede leer, se arranca del parejo. */
function recuperar(): Despliegue | null {
  try {
    return leerDespliegue(JSON.parse(localStorage.getItem(GUARDADO)!));
  } catch {
    return null;
  }
}

/** Valida un despliegue que viene de afuera. */
function leerDespliegue(leido: Bloque[][]): Despliegue | null {
  try {
    const d: Despliegue = [[], []];
    for (const bando of [AZUL, ROJO] as const) {
      for (const { tipo, x, y, comportamiento, ruta, puesto } of leido[bando] as (Bloque & { puesto?: { x: number; y: number } })[]) {
        if (!TIPOS.includes(tipo) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
        const b = batallon(tipo);
        if (Object.hasOwn(COMPORTAMIENTOS, comportamiento ?? "")) b.comportamiento = comportamiento;
        const valido = (p: any) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
        if (Array.isArray(ruta)) {
          const tramos = ruta.filter(valido).slice(0, TRAMOS_MAXIMOS).map(({ x, y, modo }): Tramo => ({ x, y, modo: modo === "pelear" ? "pelear" : "marchar" }));
          if (tramos.length) b.ruta = tramos;
        } else {
          // Antes habia un solo punto: Tomar posicion marchaba hasta ahi y Guardia iba peleando. Las dos lo defendian.
          const marchaba = (comportamiento as string) === "tomarPosicion";
          if (marchaba) b.comportamiento = "guardia";
          if (b.comportamiento === "guardia" && valido(puesto)) b.ruta = [{ x: puesto!.x, y: puesto!.y, modo: marchaba ? "marchar" : "pelear" }];
        }
        ubicar(d[bando], bando, b, x, y, CONFIG);
      }
    }
    return d;
  } catch {
    return null;
  }
}

function recuperarPartida() {
  try {
    const p = JSON.parse(localStorage.getItem(GUARDADO_PARTIDA)!);
    // Las primeras solo decian si se jugaba contra la IA, que era siempre azul.
    const ia = typeof p.contraIA === "boolean" ? (p.contraIA ? AZUL : null) : p.ia;
    if (ia !== AZUL && ia !== ROJO && ia !== null) return null;
    return {
      ia: ia as Bando | null,
      creativo: p.creativo === true,
      conocida: p.conocida === true,
      plan: String(p.plan ?? ""),
      huella: String(p.huella ?? ""),
      propios: leerDespliegue(ia === ROJO ? [[], p.propios ?? []] : [p.propios ?? [], []])?.[ia === ROJO ? ROJO : AZUL] ?? [],
    };
  } catch {
    return null;
  }
}

function recuperarTerreno(): Terreno | null {
  try {
    // Los mapas guardados antes no tienen altura ni marcas.
    return leerTerreno(localStorage.getItem(GUARDADO_TERRENO)!, localStorage.getItem(GUARDADO_ALTURA), JSON.parse(localStorage.getItem(GUARDADO_MARCAS) ?? "[]"));
  } catch {
    return null;
  }
}

/** Valida un mapa que viene de afuera. */
function leerTerreno(tipos: string, guardadas: string | null, marcas: unknown): Terreno | null {
  try {
    const casillas = Uint8Array.from(tipos, Number);
    const alturas = guardadas ? Uint8Array.from(guardadas, Number) : undefined;
    if (!casillas.every((c) => (TERRENOS as readonly number[]).includes(c)) || alturas?.some((h) => h > ALTURA_MAXIMA)) return null;
    const t = new Terreno(CONFIG.ancho, CONFIG.alto, casillas, alturas);
    t.rectificarPuentes(true);
    if (Array.isArray(marcas)) t.marcas = marcas.filter((m) => (m.bando === 0 || m.bando === 1) && Number.isFinite(m.x) && Number.isFinite(m.y));
    return t;
  } catch {
    return null;
  }
}

function recuperarEfectos(): [Modificador[], Modificador[]] {
  try {
    return leerEfectos(JSON.parse(localStorage.getItem(GUARDADO_EFECTOS) ?? "[]"));
  } catch {
    return [[], []];
  }
}

function leerEfectos(e: unknown): [Modificador[], Modificador[]] {
  return Array.isArray(e) ? [agrupar(leerModificadores(e[0])), agrupar(leerModificadores(e[1]))] : [[], []];
}

function recuperarPedido(): Pedido | null {
  try {
    return leerPedido(JSON.parse(localStorage.getItem(GUARDADO_PEDIDO)!));
  } catch {
    return null;
  }
}

function leerPedido(p: any): Pedido | null {
  try {
    if (!Object.hasOwn(ZONAS, p.zona)) return null;
    const exigencias = Object.fromEntries(RASGOS.filter((r) => typeof p.exigencias?.[r] === "boolean").map((r) => [r, p.exigencias[r]]));
    const nivel = (n: unknown) => (Number.isInteger(n) ? Math.max(0, Math.min(NIVEL_MAXIMO, n as number)) : 0);
    const edificios = Object.fromEntries(
      IDS_EDIFICIOS.filter((id) => Array.isArray(p.edificios?.[id])).map((id) => [id, [nivel(p.edificios[id][0]), nivel(p.edificios[id][1])]]),
    );
    return { zona: p.zona, semilla: String(p.semilla), exigencias, simetrico: p.simetrico === true, edificios };
  } catch {
    return null;
  }
}

function guardarTerreno(): void {
  if (campania) return;
  try {
    localStorage.setItem(GUARDADO_TERRENO, terreno.casillas.join(""));
    localStorage.setItem(GUARDADO_MARCAS, JSON.stringify(terreno.marcas));
    localStorage.setItem(GUARDADO_PEDIDO, JSON.stringify(pedido));
    localStorage.setItem(GUARDADO_ALTURA, terreno.alturas.join(""));
  } catch {
    // sin almacenamiento se juega igual
  }
}

function guardar(): void {
  if (campania) return;
  try {
    localStorage.setItem(GUARDADO, JSON.stringify(despliegue));
    localStorage.setItem(GUARDADO_EFECTOS, JSON.stringify(efectos));
    localStorage.setItem(GUARDADO_PARTIDA, JSON.stringify({ ia: iaManeja, creativo, conocida, plan: planIA, huella: huellaPlan, propios: guardadosDelRival }));
  } catch {
    // sin almacenamiento se juega igual
  }
}

/** Mientras la IA piensa no se puede tocar nada: el mapa y los ejercitos estan por cambiar. */
async function pensando<T>(tarea: Promise<T>): Promise<T> {
  const demora = setTimeout(() => ($("espera").hidden = false), 120); // si ya estaba listo, ni aparece
  const pagina = document.querySelector("main")!;
  pagina.inert = true;
  try {
    return await tarea;
  } finally {
    clearTimeout(demora);
    $("espera").hidden = true;
    pagina.inert = false;
  }
}

/** El proximo encuentro se prepara mientras se juega el actual. */
let proximo: { para: string; encuentro: Promise<Encuentro> } | null = null;
function adelantar(): Promise<Encuentro> {
  // Si cambiaron las ordenes de la IA o los edificios, el que estaba listo ya no sirve.
  const para = `${suyo()}/${mejorasIA()}/${JSON.stringify(pedido.edificios ?? {})}`;
  if (proximo?.para !== para) {
    let semilla = semillaNueva();
    if (semilla === pedido.semilla) semilla = String((Number(semilla) + 1) % 1_000_000);
    proximo = { para, encuentro: repartirPruebas(prepararEncuentro(semilla, efectos[suyo()], pedido.edificios, suyo())) };
  }
  return proximo.encuentro;
}

function abrirEncuentro(encuentro: Encuentro, propios: Bloque[] = []): void {
  conocida = false;
  planIA = encuentro.plan;
  pedido = encuentro.pedido;
  terreno = encuentro.terreno;
  despliegue = suyo() === AZUL ? [encuentro.tropas, propios] : [propios, encuentro.tropas];
  huellaPlan = huella();
  recortar();
  ajustarOrdenes();
  guardarTerreno();
  guardar();
  mostrarPedido();
  mostrarEfectos();
  mostrarPrecios();
  desplegar();
  // Sin obreros trabaria la pagina en plena batalla: en ese caso se prepara al pedirlo.
  if (hayObreros()) adelantar();
}

/** Saca los ultimos batallones del jugador que no entren en el presupuesto. Devuelve cuantos. */
function recortar(): number {
  const antes = despliegue[mio()];
  const quedan: Bloque[] = [];
  for (const b of antes) if (COSTOS[b.tipo] <= disponible(quedan, COSTOS)) quedan.push(b);
  despliegue = con(mio(), quedan);
  return antes.length - quedan.length;
}

/** La IA elige de nuevo en el mapa que se ve, con lo que tenga desbloqueado ese bando. false si no hay como. */
async function convocarIA(bando = suyo()): Promise<boolean> {
  const plan = await repartirPruebas(planear(terreno, semillaNueva(), efectos[bando], bando));
  if (!plan) return false;
  iaManeja = bando;
  despliegue = con(bando, plan.tropas);
  planIA = plan.nombre;
  huellaPlan = huella();
  conocida = false;
  return true;
}

/** Lo que se sabe del rival, en el panel de su lado. */
function mostrarInforme(): void {
  if (!contraIA()) return;
  const conocido = vistos();
  const nivel = conocido ? efectivo() : 4;
  if ($("lugar").textContent !== pedido.zona) $("paisaje").replaceChildren(panorama(pedido.zona));
  $("lugar").textContent = pedido.zona;
  $("semilla-encuentro").textContent = campania ? "" : `Semilla ${pedido.semilla}`;
  // El nombre del plan cuenta todo lo que va a hacer.
  $("plan").textContent = campania || nivel >= 4 ? planIA : "Sin identificar";
  $("gasto-ia").textContent = conocido?.some((v) => !v.tipo) ? "" : campania ? `${campania.encargo.defensor.pr} PR${campania.final ? "" : " de guarnición"}` : `${PRESUPUESTO - disponible(despliegue[suyo()], costos())} / ${PRESUPUESTO} PR usados`;
  const fila = (icono: HTMLElement, nombre: string, cantidad: number) => {
    const div = document.createElement("div");
    const numero = document.createElement("b");
    numero.textContent = `×${cantidad}`;
    div.append(icono, nombre, numero);
    return div;
  };
  const fuerzas = TIPOS.flatMap((tipo) => {
    const cantidad = despliegue[suyo()].filter((b, k) => b.tipo === tipo && (conocido?.[k].tipo ?? true)).length;
    return cantidad ? [fila(retrato(tipo + suyo() * 4, dibujo.goblins === suyo()), NOMBRES[tipo], cantidad)] : [];
  });
  const ocultos = conocido?.filter((v) => !v.tipo).length ?? 0;
  if (ocultos) {
    const signo = document.createElement("span");
    signo.className = "incognita";
    signo.textContent = "?";
    fuerzas.push(fila(signo, "Sin identificar", ocultos));
  }
  $("fuerzas").replaceChildren(...fuerzas);
  $("niveles-espionaje").textContent = `${nivelOrden(efectos[mio()], "espionaje")} contra ${nivelOrden(efectos[suyo()], "espionaje")}`;
  const lista = espiarEfectos(efectos[suyo()], nivel, pedido.semilla).filter((m) => m.atributo !== "espionaje").map((m) => `${ATRIBUTOS[m.atributo].nombre}${ATRIBUTOS[m.atributo].unidad === "permiso" ? "" : ` ${conSigno(m.valor, m.atributo)}`}`);
  const texto = conocido ? describir(nivel) : conocida ? "ya peleaste contra esta formación" : "formación revelada";
  $("sabido").textContent = `${texto[0].toUpperCase()}${texto.slice(1)}. Efectos: ${[...lista, ...(nivel < 0 ? ["?"] : [])].join(", ") || "ninguno"}.`;
}

async function retomar(): Promise<void> {
  if (!partida) return estrenar();
  if (contraIA()) {
    if (!despliegue[suyo()].length) await convocarIA();
    recortar();
  }
  mostrarPedido();
  mostrarEfectos();
  mostrarPrecios();
  desplegar();
  if (contraIA() && hayObreros()) adelantar();
}

/** Primera vez con una sola partida: arranca contra la IA, con el encuentro que hubiera guardado. */
async function estrenar(): Promise<void> {
  let semilla = "418404";
  // La formacion de ejemplo usa 96 de los 100 PR.
  let rojos = formar(ROJO, [[0,41,33],[0,41,76],[1,24,53],[3,10,54]],CONFIG);
  try {
    // El modo creativo tenia su propio mapa y ejercitos. Se guardan aparte antes de reemplazarlos.
    const claves = [GUARDADO, GUARDADO_TERRENO, GUARDADO_ALTURA, GUARDADO_PEDIDO, GUARDADO_MARCAS, GUARDADO_EFECTOS];
    if (guardado) localStorage.setItem("valdepuente-creativo-anterior", JSON.stringify(Object.fromEntries(claves.map((c) => [c, localStorage.getItem(c)]))));
    const datos = JSON.parse(localStorage.getItem("valdepuente-encuentro") ?? "null");
    const d = /^\d{1,6}$/.test(datos?.semilla) ? leerDespliegue([[], datos.rojos]) : null;
    if (d) {
      semilla = datos.semilla;
      rojos = d[ROJO];
    }
  } catch {
    // Sin nada recuperable se empieza con el ejemplo.
  }
  efectos = [[...MEJORAS_IA], [...MEJORAS_JUGADOR]];
  abrirEncuentro(await repartirPruebas(prepararEncuentro(semilla, efectos[AZUL])), rojos);
}

/** Rehace la batalla con los bloques actuales. Sin azar es solo una vista previa estable. */
function preparar(azar?: () => number, version = VERSION_MOTOR): void {
  repintar = true;
  batalla = new Batalla(despliegue, CONFIG, azar, terreno, efectos, version);
  dibujo.recordar(batalla);
  dibujo.reiniciar(batalla, sinIdentificar());
}

/** Soldados de los batallones que no se sabe que son. El motor los numera por batallon, primero los azules y despues los rojos. */
function sinIdentificar(): Set<number> | undefined {
  const conocido = vistos();
  if (!conocido) return;
  const ocultos = new Set<number>();
  let i = suyo() === AZUL ? 0 : despliegue[AZUL].reduce((n, b) => n + b.soldados, 0);
  despliegue[suyo()].forEach((b, k) => {
    for (const fin = i + b.soldados; i < fin; i++) if (!conocido[k].tipo) ocultos.add(i);
  });
  return ocultos;
}

/** Texto bajo el campo durante el despliegue. Avisa si alguien no tiene como llegar al rival. */
function ayudar(): void {
  // De la IA no se avisa nada mientras se la espia: delataria su tropa o su ruta.
  const avisable = (b: Bloque) => !seEspia() || despliegue[mio()].includes(b);
  const sinCamino = aislados(despliegue, terreno).filter(avisable);
  const nombres = [...new Set(sinCamino.map((b) => NOMBRES[b.tipo].toLowerCase()))].join(", ");
  const cortadas = sinLlegada(despliegue, terreno).filter(avisable).length;
  // Una ruta guardada puede quedar cortada si se cambia el mapa o se mueve el batallón.
  const rodeo = despliegue.flat().find(b => avisable(b) && b.ruta?.some((t, k, ruta) => !tramoTransitable(terreno, b.tipo, ruta[k - 1] ?? b, t)));
  $("estado").textContent = cortadas
    ? `Atención: ${cortadas === 1 ? "una ruta tiene" : `${cortadas} rutas tienen`} un punto inaccesible. El batallón va a ir hasta el lugar más cercano al que pueda llegar.`
    : rodeo ? `Hay un risco en la ruta de ${NOMBRES[rodeo.tipo].toLowerCase()}. Mové el punto del tramo rojo para evitar un rodeo.`
    : sinCamino.length
    ? `Atención: ${sinCamino.length === 1 ? "un batallón no tiene" : `${sinCamino.length} batallones no tienen`} camino hasta el rival (${nombres}).`
    : planViejo() ? "Cambió el mapa o lo que puede hacer la IA. Su despliegue es el de antes: tocá «Que la IA vuelva a desplegar»."
    : contraIA() && !despliegue[mio()].length ? `${campania ? (campania.final ? "Este es el ejército rival." : "Así defienden.") : "La IA ya desplegó."} Tenés ${presupuesto()} PR para armar el ejército ${BANDO[mio()]} a la ${mio() === AZUL ? "izquierda" : "derecha"}.`
    : modo === "tropas" ? AYUDA : "Pintá sobre la grilla. Los bordes gruesos son barrancos. Elegí «Mover tropas» para ver el relieve.";
}

function desplegar(): void {
  if (reproductor) {
    reproductor = null;
    $("reproductor").hidden = true;
    document.querySelector("main")!.classList.remove("viendo");
    if (document.fullscreenElement === document.documentElement) void document.exitFullscreen();
  }
  if (antesDelEspejo) {
    ({ despliegue, efectos } = antesDelEspejo);
    antesDelEspejo = null;
    mostrarEfectos();
  }
  desplegando = true;
  trazando = punto = null;
  mostrarTrazado();
  cerrarMenu();
  preparar(() => 0.5);
  mostrarInforme();
  ayudar();
  actualizar();
}

type Presentacion = "en vivo" | "resultado" | "repetición";

function empezar(semilla = semillaNueva(), presentacion: Presentacion = "en vivo", version = VERSION_MOTOR): void {
  semillaCombate = semilla;
  if (contraIA() && !conocida) {
    conocida = true;
    guardar();
  }
  desplegando = false;
  trazando = punto = null;
  mostrarTrazado();
  cerrarMenu();
  agarre = null;
  preparar(crearAzar(semilla, "combate"), version);
  $("estado").textContent = "";
  const r = reproductor = new Reproductor(batalla);
  r.velocidad = velocidad;
  r.vista = {
    restaurar(b) { dibujo.recordar(b); dibujo.reiniciar(b); },
    antes(b) { dibujo.recordar(b); },
    despues(b) { dibujo.anotarFlechas(b); },
  };
  if (presentacion === "en vivo") {
    ultimo = performance.now();
    r.reproducir();
  } else resolverCombate(presentacion);
  actualizar();
  // El campo queda con el codigo de lo que se esta viendo, listo para copiar.
  const foto = { v: version, semilla, despliegue, efectos, tipos: terreno.casillas.join(""), alturas: terreno.alturas.join(""), marcas: terreno.marcas, pedido };
  const texto = JSON.stringify(foto);
  codificar(JSON.parse(texto)).then((codigo) => {
    if (semillaCombate === semilla) $<HTMLInputElement>("codigo").value = codigo;
  });
}

/** Al omitir o saltar al final se completa el registro desde el paso actual, sin volver a empezar. */
function resolverCombate(destino: Exclude<Presentacion, "en vivo">): void {
  const r = reproductor!;
  r.pausar();
  simulando = true;
  desenlace.className = "omitida cargando";
  $("balance-batalla").hidden = true;
  $("titulo-desenlace").textContent = "Simulando batalla…";
  desenlace.showModal();
  function avanzarTanda(): void {
    if (!r.resolver(16)) {
      setTimeout(avanzarTanda, 0);
      return;
    }
    campania?.registrar();
    simulando = false;
    if (destino === "resultado") mostrarDesenlace(true);
    else verBatalla();
  }
  // Que llegue a pintarse el aviso aun en una batalla corta.
  requestAnimationFrame(() => setTimeout(avanzarTanda, 0));
}

function verBatalla(): void {
  const r = reproductor!;
  desenlace.close();
  document.querySelector("main")!.classList.add("viendo");
  $("reproductor").hidden = false;
  posicion.max = String(r.final.paso);
  $("duracion").textContent = reloj(r.final.paso);
  for (const b of velocidades) {
    if ($("velocidades").contains(b)) b.setAttribute("aria-pressed", String(Number(b.dataset.vel) === r.velocidad));
  }
  $("copiar-repeticion").hidden = !creativo;
  r.irAPaso(0);
  r.reproducir();
  ultimo = performance.now();
  actualizar();
  pausa.focus({ preventScroll: true });
}

function mostrarDesenlace(omitida = false): void {
  const r = reproductor!;
  r.pausar();
  const fin = r.final;
  const ganador = fin.resultado;
  if (ganador === null) return;
  const empate = ganador === "empate";
  const empateDefensor = empate && campania !== null;
  const derrota = contraIA() && (empate ? empateDefensor : ganador !== mio());
  let titulo = "Empate";
  if (derrota) titulo = "Derrota";
  else if (ganador !== "empate") titulo = contraIA() ? "Victoria" : ganador === AZUL ? "Victoria azul" : "Victoria roja";
  desenlace.classList.remove("cargando");
  desenlace.classList.toggle("omitida", omitida);
  desenlace.classList.toggle("derrota", derrota);
  $("titulo-desenlace").textContent = titulo;
  $("detalle-desenlace").textContent = (empateDefensor ? "Empate a favor del defensor · " : "") + reloj(fin.paso) + " de combate";
  const ataques = [0, 0], sinAtacar = [0, 0];
  fin.datos.golpes.forEach((n, i) => {
    const b = batalla.bando[i];
    ataques[b] += n;
    if (!n) sinAtacar[b]++;
  });
  for (const b of [AZUL, ROJO] as const) {
    const panel = $("final-" + BANDO[b]);
    const cantidad = despliegue[b].reduce((s, bloque) => s + bloque.soldados, 0);
    const bajas = cantidad - fin.vivos[b];
    const nombre = $("nombre-" + BANDO[b]).textContent!;
    panel.querySelector("h3")!.replaceChildren(pendon(dibujo.goblins === b ? VERDE : b), nombre);
    panel.querySelector("b")!.textContent = `${fin.vivos[b]} de ${cantidad} en pie`;
    panel.querySelector("span")!.textContent = bajas === 1 ? "1 baja" : bajas + " bajas";
    panel.querySelector("small")!.textContent = (ataques[b] === 1 ? "1 ataque" : ataques[b].toLocaleString("es-AR") + " ataques") + " · " + sinAtacar[b] + " sin atacar";
  }
  $("balance-batalla").hidden = false;
  $("ver-batalla").textContent = omitida ? "Ver batalla" : "Ver de nuevo";
  $("cerrar-desenlace").hidden = omitida;
  $("volver-batalla").textContent = campania ? "Volver al mapa" : "Volver";
  const sinPelear = sinAtacar[0] + sinAtacar[1];
  $("estado").textContent = `${titulo} en ${reloj(fin.paso)}. ${sinPelear} de ${batalla.total} soldados no llegaron a atacar. Combate ${semillaCombate}.`;
  actualizarControles();
  if (!desenlace.open) desenlace.showModal();
  $("volver-batalla").focus({ preventScroll: true });
}

const alcanzanPR = (bando: Bando, tipo: Tipo) => costos()[tipo] <= saldo(bando);

const partes: HTMLDivElement[][] = [[], []];
function mostrarBandos(goblins: Bando | null) {
  dibujo.goblins = goblins;
  $("informe").classList.toggle("goblins", goblins !== null);
  for (const bando of [AZUL, ROJO] as const) {
    const esGoblin = bando === goblins;
    const faccion = esGoblin ? VERDE : bando;
    const cabecera = $(bando === AZUL ? "sol" : "luna");
    cabecera.replaceChildren(pendon(faccion), avatar(faccion, esGoblin && bando === AZUL));
    const lado = BANDO[bando];
    const panel = $("parte-" + lado);
    for (const elemento of [$("marcador-" + lado), panel, $("final-" + lado)]) {
      elemento.classList.toggle("goblins", esGoblin);
    }
    const titulo = panel.querySelector("h2")!;
    titulo.textContent = esGoblin ? "Goblins" : bando === AZUL ? "Azules" : "Rojos";
    partes[bando] = TIPOS.map(t => {
      const fila = document.createElement("div");
      const nombre = document.createElement("span");
      nombre.textContent = NOMBRES[t];
      fila.append(retrato(t + 4 * bando, esGoblin), nombre, document.createElement("b"));
      fila.style.setProperty("--tinta", dibujo.colores(bando)[t]);
      return fila;
    });
    panel.replaceChildren(titulo, ...partes[bando]);
  }
}
mostrarBandos(null);

function actualizar(): void {
  repintar = true;
  const n = Math.max(1, ...despliegue.map((bs) => bs.reduce((s, b) => s + b.soldados, 0))); // las barras comparan ambos ejercitos
  const [azules, rojos] = batalla.vivos;
  const quedan = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let i = 0; i < batalla.total; i++) {
    if (batalla.vida[i] > 0) quedan[batalla.bando[i]][batalla.tipo[i]]++;
  }
  for (const bando of [AZUL, ROJO] as const) {
    if (desplegando) continue;
    for (const t of TIPOS) {
      const fila = partes[bando][t];
      const inicial = despliegue[bando].filter(b=>b.tipo===t).reduce((n,b)=>n+b.soldados,0);
      fila.hidden = !inicial;
      if (!inicial) continue;
      const n = quedan[bando][t];
      fila.classList.toggle("agotada",!n);
      const cuenta = fila.querySelector("b")!;
      if (cuenta.textContent !== String(n)) cuenta.textContent = String(n);
      fila.style.setProperty("--resto", (100*n/inicial)+"%");
    }
  }
  const conocido = vistos();
  const faltan = conocido?.some((v) => !v.tipo) ?? false;
  for (const bando of [AZUL, ROJO] as const) {
    const vivos = bando === AZUL ? azules : rojos;
    const identificados = conocido && bando === suyo() ? despliegue[bando].reduce((s, b, k) => (conocido[k].tipo ? s + b.soldados : s), 0) : 0;
    $(bando === AZUL ? "azules" : "rojos").textContent = faltan && bando === suyo() ? (identificados ? `${identificados} + ?` : "?") : String(vivos);
    // Sin saber cuantos son, las barras no se comparan: el largo de una diria el total de la otra.
    $(bando === AZUL ? "barra-azul" : "barra-roja").style.width = `${faltan ? 100 : (vivos / n) * 100}%`;
  }
  $("tiempo").textContent = `${batalla.tiempo.toFixed(0)} s`;
  const enVivo = !desplegando && $("reproductor").hidden;
  principal.textContent = desplegando ? (campania ? "Ver batalla" : "Empezar")
    : !campania ? "Volver a desplegar" : batalla.resultado === null ? "Saltar al final" : "Volver al mapa";
  pausaVivo.hidden = $("repetir-vivo").hidden = !enVivo;
  pausaVivo.disabled = batalla.resultado !== null;
  if (enVivo) mostrarPausa(pausaVivo, !!reproductor?.reproduciendo || pausaVivo.disabled);
  if (enVivo && batalla.sinGuardias && batalla.resultado === null) $("estado").textContent = "Nadie avanzaba: las guardias dejaron su puesto.";
  $("opcion-omitir").hidden = !desplegando || !!campania;
  resolver.hidden = !desplegando || !campania;
  $("retirada").hidden = !campania || !desplegando;
  principal.disabled = desplegando && despliegue.some((bs) => bs.length === 0);
  resolver.disabled = !desplegando || principal.disabled;
  for (const bando of [AZUL, ROJO] as const) {
    $(bando === AZUL ? "pr-azul" : "pr-rojo").textContent = `${saldo(bando)} / ${presupuesto()} PR`;
  }
  for (const b of paleta.querySelectorAll("button")) {
    const bando = Number(b.dataset.bando) as Bando;
    const sinPR = !alcanzanPR(bando, Number(b.dataset.tipo) as Tipo);
    b.classList.toggle("sin-pr", sinPR);
    b.setAttribute("aria-disabled", String(sinPR));
  }
  paleta.hidden = !desplegando;
  $("partes").hidden = desplegando;
  $("formacion").hidden = !desplegando;
  $("vistas").hidden = !desplegando || campania !== null;
  $("generar").hidden = !contraIA() || !desplegando || campania !== null;
  espejo.hidden = !desplegando || contraIA();
  parejo.hidden = contraIA();
  // El informe ocupa el lugar del reclutamiento del bando de la IA.
  $("tropas-azul").hidden = iaManeja === AZUL;
  $("tropas-rojo").hidden = iaManeja === ROJO;
  $("informe").hidden = !contraIA();
  $("informe").classList.toggle("derecha", iaManeja === ROJO);
  const quien = (bando: Bando) => (!contraIA() ? "" : bando === iaManeja ? " · IA" : " · Vos");
  const nombre = (bando: Bando) => (dibujo.goblins === bando ? "Goblins" : `${bando === AZUL ? "Azules" : "Rojos"}${quien(bando)}`);
  $("nombre-azul").textContent = nombre(AZUL);
  $("nombre-rojo").textContent = nombre(ROJO);
  vaciar.textContent = contraIA() ? `Vaciar ${PLURAL[mio()]}` : "Vaciar";
  const viejo = desplegando && planViejo();
  $("desplegar-ia").hidden = !desplegando || !contraIA() || !(creativo || viejo) || campania !== null;
  $("desplegar-ia").classList.toggle("viejo", viejo);
  for (const b of botonesIA) b.setAttribute("aria-pressed", String(b.dataset.ia === String(iaManeja ?? "")));
  espejo.disabled = despliegue.every(bs => bs.length === 0);
  espejo.title = despliegue[AZUL].length ? "Enfrentar a los azules contra su reflejo" : "Enfrentar a los rojos contra su reflejo";
  $("creativo").hidden = !creativo;
  $("modos").hidden = $("quien").hidden = $("lectura").hidden = !desplegando;
  $("revelar").hidden = !desplegando || !contraIA();
  $("editor").hidden = $("panel-efectos").hidden = !desplegando;
  actualizarControles();
  campo.classList.toggle("desplegando", desplegando && modo !== "terreno");
  campo.classList.toggle("pintando", desplegando && modo === "terreno");
  campo.classList.toggle("arrastrando", agarre !== null);
}

function reloj(paso: number): string {
  const centesimas = Math.round(paso * DT * 100);
  const dos = (n: number) => String(n).padStart(2, "0");
  return dos(Math.floor(centesimas / 6000)) + ":" + dos(Math.floor(centesimas / 100) % 60) + "," + dos(centesimas % 100);
}

function mostrarPausa(boton: HTMLButtonElement, enMarcha: boolean): void {
  const accion = enMarcha ? "Pausar" : "Reproducir";
  if (boton.title === accion) return;
  boton.title = accion;
  boton.setAttribute("aria-label", accion);
  const figura = enMarcha ? "M5 4h5v16H5zM14 4h5v16h-5z" : "M6 3v18l15-9z";
  boton.innerHTML = `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="${figura}"/></svg>`;
}

function actualizarControles(): void {
  const r = reproductor;
  if (!r?.resuelta || $("reproductor").hidden) return;
  const paso = r.batalla.paso;
  const tiempo = reloj(paso);
  posicion.value = String(paso);
  posicion.setAttribute("aria-valuetext", tiempo + ", paso " + paso);
  posicion.style.setProperty("--avance", (100 * paso / r.final.paso) + "%");
  $("tiempo-actual").textContent = tiempo;
  $("tiempo").textContent = "Paso " + paso;
  mostrarPausa(pausa, r.reproduciendo);
  for (const id of ["paso-atras", "atras-5"]) $<HTMLButtonElement>(id).disabled = paso === 0;
  for (const id of ["paso-adelante", "adelante-5"]) $<HTMLButtonElement>(id).disabled = paso === r.final.paso;
}

// En pausa o durante el despliegue no hace falta redibujar cientos de soldados
// si no hubo interacción, cambios de mapa ni cambios de tamaño.
let repintar = true;
let ultimoPanel = 0;
for (const evento of ["pointermove", "pointerdown", "pointerup", "pointercancel", "keydown", "click", "resize"]) {
  window.addEventListener(evento, () => { repintar = true; }, {capture:true, passive:true});
}
new ResizeObserver(()=>{repintar=true;}).observe(campo);

function cuadro(ahora: number): void {
  const pasado = Math.min(0.1, Math.max(0, (ahora - ultimo) / 1000)); // al volver de otra pestaña no recupera todo de golpe
  ultimo = ahora;
  requestAnimationFrame(cuadro);
  if (simulando) return;
  if (reproductor?.reproduciendo) {
    const primeraVez = !reproductor.resuelta;
    reproductor.actualizar(pasado);
    if (primeraVez && reproductor.resuelta) campania?.registrar();
    if (!reproductor.reproduciendo || ahora-ultimoPanel>=80) {
      actualizar();
      ultimoPanel=ahora;
    }
    if (!reproductor.reproduciendo) mostrarDesenlace();
  } else if (!repintar) return;
  repintar = false;
  if (desenlace.open && desenlace.classList.contains("omitida")) return;
  dibujo.pintar(batalla, reproductor?.interpolacion ?? 1, desplegando && modo==="terreno");
  if (desplegando && modo === "terreno") dibujo.pintarGrilla(terreno, CONFIG, pincel);
  if (desplegando) dibujo.pintarMarcas(terreno, CONFIG);
  if (desplegando && creativo && conLectura) {
    if (leido?.terreno !== terreno || leido.version !== terreno.version || leido.bando !== suyo()) {
      leido = { terreno, version: terreno.version, bando: suyo(), lectura: leerMapa(suyo() === AZUL ? terreno : terreno.espejado()) };
    }
    dibujo.pintarLectura(leido.lectura, leido.bando);
  }
  const espiado = vistos();
  if (desplegando) dibujo.pintarDespliegue(despliegue, CONFIG, (trazando ?? punto ?? agarre ?? elegido)?.bloque ?? null, espiado && { bando: suyo(), vistos: espiado });
}

function enPantalla(e: PointerEvent): [number, number] {
  const r = campo.getBoundingClientRect();
  const x=((e.clientX-r.left)/r.width)*CONFIG.ancho;
  const y=((e.clientY-r.top)/r.height)*CONFIG.alto;
  return [x,y];
}

function enMapa(e: PointerEvent): [number, number] {
  const [x,y]=enPantalla(e);
  return desplegando && modo==="terreno" ? [x,y] : suelo(terreno,x,y);
}

// La lectura exacta acompaña al puntero sin tapar la casilla ni las órdenes.
const indicador=$("cota");
campo.addEventListener("pointermove",e=>{
  if (e.pointerType==="touch" || e.buttons || agarre || trazando || punto) {
    indicador.hidden=true;
    return;
  }
  const [x,y]=enMapa(e);
  const h=terreno.altura(x,y);
  const tipo=terreno.casillas[terreno.indice(x,y)] as TipoTerreno;
  indicador.hidden=false;
  const texto=VISTA_TERRENO[tipo].nombre+" · Altura "+h;
  if (indicador.textContent!==texto) indicador.textContent=texto;
  const r=campo.getBoundingClientRect();
  const u=e.clientX-r.left, v=e.clientY-r.top;
  const ancho=indicador.offsetWidth;
  indicador.style.left=Math.max(0,u+(u+ancho+20>r.width ? -ancho-12 : 16))+"px";
  indicador.style.top=(v+(v>40 ? -32 : 20))+"px";
});
for (const evento of ["pointerdown","pointerleave","pointercancel"]) {
  campo.addEventListener(evento,()=>indicador.hidden=true);
}

function cerrarMenu(): void {
  elegido = null;
  $("menu").hidden = true;
}

const MODOS_TRAMO = {
  marchar: { nombre: "Marcha", detalle: "ignora enemigos hasta llegar" },
  pelear: { nombre: "Avanza peleando", detalle: "ataca a quien se cruce y sigue" },
} satisfies Record<Tramo["modo"], { nombre: string; detalle: string }>;

function cambiarModo(bloque: Bloque, t: Tramo): void {
  t.modo = t.modo === "marchar" ? "pelear" : "marchar";
  ordenar(bloque);
}

function abrirMenu(bando: Bando, bloque: Bloque): void {
  elegido = { bando, bloque };
  const menu = $("menu");
  const { ruta } = bloque;
  const parrafo = (texto: string) => {
    const p = document.createElement("p");
    p.textContent = texto;
    return p;
  };
  const titulo = parrafo(`${NOMBRES[bloque.tipo]}, ${bloque.soldados} soldados`);
  titulo.style.color = COLORES[bando][bloque.tipo];
  const boton = (icono: string, nombre: string, detalle: string, alTocar: () => void) => {
    const b = document.createElement("button");
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icono}"/></svg><span>${nombre}</span><small>${detalle}</small>`;
    b.addEventListener("click", alTocar);
    return b;
  };
  const tramos = (ruta ?? []).map((t, k) => {
    const { nombre, detalle } = MODOS_TRAMO[t.modo];
    const fila = document.createElement("div");
    fila.className = "tramo";
    const modo = document.createElement("button");
    modo.innerHTML = `<b>${k + 1}</b><span>${nombre}</span><small>${detalle}</small>`;
    modo.disabled = !puedeMarchar(bando); // sin Marcha solo se puede avanzar peleando
    modo.setAttribute("aria-label", `Tramo ${k + 1}: ${nombre}, ${detalle}.${modo.disabled ? "" : " Tocar para cambiar"}`);
    modo.addEventListener("click", () => {
      cambiarModo(bloque, t);
      abrirMenu(bando, bloque);
    });
    const borrar = document.createElement("button");
    borrar.textContent = "×";
    borrar.setAttribute("aria-label", `Borrar el punto ${k + 1}`);
    borrar.addEventListener("click", () => {
      const siguiente = ruta![k + 1];
      if (siguiente && !tramoTransitable(terreno, bloque.tipo, ruta![k - 1] ?? bloque, siguiente)) {
        $("estado").textContent = "Al borrar ese punto la ruta cruzaría un risco. Mové primero el punto siguiente.";
        return;
      }
      ruta!.splice(k, 1);
      if (!ruta!.length) delete bloque.ruta;
      ordenar(bloque);
      ayudar();
      abrirMenu(bando, bloque);
    });
    fila.append(modo, borrar);
    return fila;
  });
  const puntos = puntosDeRuta(bando);
  const trazar = boton(RUTA, ruta ? "Trazar otra ruta" : "Trazar ruta", puntos === 1 ? "Un punto antes de actuar" : `Hasta ${puntos} puntos antes de actuar`, () => trazarRuta(bando, bloque));
  const opciones = (Object.keys(COMPORTAMIENTOS) as IdComportamiento[]).filter((id) => puede(bando, id)).map((id) => {
    const { nombre, descripcion } = COMPORTAMIENTOS[id];
    const b = boton(ICONOS[id], nombre, descripcion, () => {
      bloque.comportamiento = id;
      cerrarMenu();
      ordenar(bloque);
    });
    b.setAttribute("aria-pressed", String(bloque.comportamiento === id));
    return b;
  });
  const quitar = document.createElement("button");
  quitar.className = "quitar";
  quitar.textContent = "Quitar del campo";
  quitar.addEventListener("click", () => {
    despliegue[bando].splice(despliegue[bando].indexOf(bloque), 1);
    guardar();
    desplegar();
  });
  menu.replaceChildren(titulo, ...tramos, ...(puntos ? [trazar] : []), parrafo(ruta ? "Al llegar" : "Desde el principio"), ...opciones, quitar);
  menu.hidden = false;
  // Al costado del batallon que da al centro del mapa, sin salirse de la ventana.
  const r = campo.getBoundingClientRect();
  const e = r.width / CONFIG.ancho;
  const { mx, my } = medidas(bloque, CONFIG);
  const [bx,by]=proyectar(terreno,bloque.x,bloque.y);
  const x = r.left + (bx + (bando === AZUL ? mx : -mx)) * e + (bando === AZUL ? 10 : -10 - menu.offsetWidth);
  const y = r.top + (by - my) * e;
  const ancho = document.documentElement.clientWidth;
  menu.style.left = `${scrollX + Math.max(8, Math.min(x, ancho - menu.offsetWidth - 8))}px`;
  menu.style.top = `${scrollY + Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`;
}

addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  cerrarMenu();
  if (trazando) terminarRuta(false);
});
addEventListener("pointerdown", (e) => {
  if (e.target !== campo && !$("menu").contains(e.target as Node)) cerrarMenu();
});
addEventListener("resize", cerrarMenu);

/** Empieza una ruta nueva para el batallon. La anterior vuelve si se cancela. */
function trazarRuta(bando: Bando, bloque: Bloque): void {
  cerrarMenu();
  trazando = { bando, bloque, previa: bloque.ruta, previo: bloque.comportamiento };
  delete bloque.ruta;
  mostrarTrazado();
}

function mostrarTrazado(): void {
  $("trazado").hidden = !trazando;
  $("debajo").classList.toggle("trazando", trazando !== null);
  if (!trazando) return;
  const n = trazando.bloque.ruta?.length ?? 0;
  $("trazado-listo").toggleAttribute("disabled", n === 0);
  $("trazado-deshacer").toggleAttribute("disabled", n === 0);
  $("trazado-ayuda").textContent = n === 0
    ? "Tocá en el mapa por dónde tiene que pasar."
    : `Punto ${n} de ${puntosDeRuta(trazando.bando)}. Tocá otro lugar para seguir, o Listo.`;
}

/** Con `guardarla`, queda la ruta y se abre el menu para elegir que hace al llegar. */
function terminarRuta(guardarla: boolean): void {
  if (!trazando) return;
  const { bando, bloque, previa, previo } = trazando;
  trazando = null;
  mostrarTrazado();
  if (!guardarla || !bloque.ruta?.length) {
    bloque.comportamiento = previo;
    if (previa) bloque.ruta = previa;
    else delete bloque.ruta;
    return ayudar();
  }
  ordenar(bloque);
  ayudar();
  abrirMenu(bando, bloque);
}
$("trazado-listo").addEventListener("click", (e) => {
  e.stopPropagation();
  terminarRuta(true);
});
$("trazado-cancelar").addEventListener("click", () => terminarRuta(false));
$("trazado-deshacer").addEventListener("click", () => {
  trazando?.bloque.ruta?.pop();
  if (trazando && !trazando.bloque.ruta?.length) delete trazando.bloque.ruta;
  mostrarTrazado();
});

const dentroDelMapa = (x: number, y: number) => ({ x: Math.min(CONFIG.ancho, Math.max(0, x)), y: Math.min(CONFIG.alto, Math.max(0, y)) });

/** Distancia en pantalla, en metros, de un punto a un segmento. */
function aSegmento(u: number, v: number, [ax, ay]: number[], [bx, by]: number[]): number {
  const largo2 = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = largo2 ? Math.min(1, Math.max(0, ((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / largo2)) : 0;
  return Math.hypot(ax + (bx - ax) * t - u, ay + (by - ay) * t - v);
}

/** Sigue al puntero: dentro del campo el bloque se acomoda en su sector; afuera queda en la mano y al soltarlo se descarta. */
function arrastrar(e: PointerEvent): void {
  if (!agarre) return;
  if (agarre.desde) {
    if (Math.hypot(e.clientX - agarre.desde[0], e.clientY - agarre.desde[1]) < 6) return; // todavia es un toque
    agarre.desde = undefined;
    cerrarMenu();
  }
  const { bando, bloque, ox, oy } = agarre;
  const r = campo.getBoundingClientRect();
  const margen = 12;
  const adentro =
    e.clientX > r.left - margen && e.clientX < r.right + margen && e.clientY > r.top - margen && e.clientY < r.bottom + margen;
  const [x, y] = enMapa(e);
  const bloques = despliegue[bando];
  const puesto = adentro && ubicar(bloques, bando, bloque, x + ox, y + oy, CONFIG, costos(), presupuesto());
  if (puesto) ajustarOrdenes();
  if (!puesto && bloques.includes(bloque)) bloques.splice(bloques.indexOf(bloque), 1);
  fantasma.hidden = puesto;
  fantasma.textContent = !adentro ? NOMBRES[bloque.tipo] : alcanzanPR(bando, bloque.tipo) ? "No entra más" : "No alcanzan los PR";
  fantasma.style.setProperty("--c", COLORES[bando][bloque.tipo]);
  fantasma.style.transform = `translate(${e.clientX + 10}px, ${e.clientY - 48}px)`;
  preparar(() => 0.5);
  actualizar();
}

function soltar(): void {
  if (!agarre) return;
  const { desde, bando, bloque } = agarre;
  agarre = null;
  if (desde) return elegido?.bloque === bloque ? cerrarMenu() : abrirMenu(bando, bloque);
  fantasma.hidden = true;
  ajustarOrdenes();
  guardar();
  ayudar();
  actualizar();
}

campo.addEventListener("pointerdown", (e) => {
  if (!desplegando || agarre) return;
  const [x, y] = enMapa(e);
  if (modo === "terreno") {
    trazo ??= { puntero: e.pointerId, x, y, base: "tipo" in tinta && tinta.tipo===PUENTE ? terreno.casillas.slice() : undefined };
    campo.setPointerCapture(e.pointerId);
    pintar(e);
    return;
  }
  if (trazando) {
    const { bando, bloque } = trazando;
    if ((bloque.ruta?.length ?? 0) >= puntosDeRuta(bando)) return; // otro dedo, con el ultimo punto ya puesto
    const destino = dentroDelMapa(x, y);
    if (!tramoTransitable(terreno, bloque.tipo, bloque.ruta?.at(-1) ?? bloque, destino)) {
      $("trazado-ayuda").textContent = `Risco infranqueable para ${NOMBRES[bloque.tipo].toLowerCase()}. Marcá otro punto para rodearlo.`;
      return;
    }
    (bloque.ruta ??= []).push({ ...destino, modo: puedeMarchar(bando) ? "marchar" : "pelear" });
    mostrarTrazado();
    return;
  }
  // Un punto se agarra con un margen comodo para el dedo.
  const alcance = (20 / campo.clientWidth) * CONFIG.ancho;
  const [u,v]=enPantalla(e);
  const editables = (contraIA() ? [mio()] : [AZUL, ROJO] as const).flatMap((bando) => despliegue[bando].map((bloque) => ({ bando, bloque })));
  let cercano = alcance;
  for (const { bando, bloque } of editables) bloque.ruta?.forEach((t, k) => {
    const [px,py]=proyectar(terreno,t.x,t.y);
    const d=Math.hypot(px-u,py-v);
    if (d>cercano) return;
    cercano=d;
    punto = { bando, bloque, k, original: { ...t }, puntero: e.pointerId, desde: [e.clientX, e.clientY] };
  });
  if (punto) {
    campo.setPointerCapture(e.pointerId);
    return;
  }
  // Priorizar la insignia visible incluso si la tapa de una meseta cubre el bloque.
  let mejor = Infinity;
  for (const bando of [AZUL, ROJO] as const) {
    if (bando === iaManeja) continue;
    for (const bloque of despliegue[bando]) {
      const { mx, my } = medidas(bloque, CONFIG);
      const [bx,by]=proyectar(terreno,bloque.x,bloque.y);
      const distancia=Math.hypot(bx-u,by-v);
      const icono=distancia<=Math.min(mx*.85,16*CONFIG.ancho/campo.clientWidth);
      const dentro=Math.abs(bloque.x-x)<=mx && Math.abs(bloque.y-y)<=my;
      const prioridad=icono ? distancia : dentro ? 100+distancia : Infinity;
      if (prioridad<mejor) {
        mejor=prioridad;
        agarre = { bando, bloque, ox: bloque.x - x, oy: bloque.y - y, puntero: e.pointerId, desde: [e.clientX, e.clientY] };
      }
    }
  }
  if (!agarre) {
    cerrarMenu();
    // Tocar la linea de un tramo cambia como lo recorre.
    for (const { bando, bloque } of editables) {
      let desde = proyectar(terreno, bloque.x, bloque.y);
      for (const t of bloque.ruta ?? []) {
        const hasta = proyectar(terreno, t.x, t.y);
        if (aSegmento(u, v, desde, hasta) <= alcance * 0.6) {
          if (!puedeMarchar(bando)) {
            $("estado").textContent = "Este tramo es peleando. Para marchar sin pelear hace falta desbloquear Marcha.";
            return;
          }
          cambiarModo(bloque, t);
          $("estado").textContent = `${MODOS_TRAMO[t.modo].nombre}: ${MODOS_TRAMO[t.modo].detalle}.`;
          return;
        }
        desde = hasta;
      }
    }
    contarRival(x, y);
    return;
  }
  campo.setPointerCapture(e.pointerId);
  actualizar();
});

/** Al tocar un batallon de la IA, dice lo que se sabe de el. */
function contarRival(x: number, y: number): void {
  if (!contraIA()) return;
  const conocido = vistos();
  const cerca = despliegue[suyo()].map((b, k) => ({ b, k, d: Math.hypot(b.x - x, b.y - y) })).sort((p, q) => p.d - q.d)[0];
  // La zona de toque es igual para todos: su tamanio delataria la tropa.
  if (!cerca || cerca.d > 11) return;
  const { b, k } = cerca;
  const v: Visto = conocido?.[k] ?? { tipo: true, comportamiento: true, ruta: b.ruta ?? [], rutaCompleta: true };
  const pasos = v.ruta.map((t, i) => `${i + 1}. ${MODOS_TRAMO[t.modo].nombre.toLowerCase()}`).join(", ");
  $("estado").textContent = !v.tipo
    ? "Batallón enemigo sin identificar."
    : `${NOMBRES[b.tipo]}, ${b.soldados} soldados. ${v.comportamiento ? COMPORTAMIENTOS[b.comportamiento].nombre : "Comportamiento desconocido"}. ${
      pasos ? `Movimientos: ${pasos}${v.rutaCompleta ? "" : ", y puede haber más"}.` : v.rutaCompleta ? "Sin movimientos previos." : "Movimientos desconocidos."}`;
}

function mostrarPrecios(): void {
  for (const boton of paleta.querySelectorAll("button")) {
    const tipo = Number(boton.dataset.tipo) as Tipo;
    const bando = Number(boton.dataset.bando) === AZUL ? "azul" : "rojo";
    const precio = costos()[tipo];
    boton.querySelector("small")!.textContent = `${porBatallon(tipo)} · ${precio} PR`;
    boton.setAttribute("aria-label", `Agregar ${NOMBRES[tipo].toLowerCase()} al bando ${bando}, ${precio} PR`);
  }
}

for (const bando of [AZUL, ROJO] as const) for (const tipo of TIPOS) {
  const boton = document.createElement("button");
  const costo = document.createElement("small");
  boton.dataset.bando = String(bando);
  boton.dataset.tipo = String(tipo);
  boton.style.setProperty("--c", COLORES[bando][tipo]);
  boton.append(retrato(tipo+bando*4), NOMBRES[tipo], costo);
  $(bando === AZUL ? "tropas-azul" : "tropas-rojo").append(boton);
  let inicio: PointerEvent | null = null;
  let arrastro = false;
  boton.addEventListener("pointerdown", (e) => {
    if (agarre) return;
    seleccionarModo("tropas");
    inicio = e;
    arrastro = false;
    boton.setPointerCapture(e.pointerId);
  });
  boton.addEventListener("pointermove", (e) => {
    if (!inicio || agarre || Math.hypot(e.clientX - inicio.clientX, e.clientY - inicio.clientY) < 6) return;
    arrastro = true;
    agarre = { bando, bloque: batallon(tipo), ox: 0, oy: 0, puntero: e.pointerId };
  });
  for (const fin of ["pointerup", "pointercancel"] as const) boton.addEventListener(fin, () => (inicio = null));
  // Un toque, o Enter con el teclado, la suma en un lugar razonable.
  boton.addEventListener("click", () => {
    if (arrastro) {
      arrastro = false;
      return;
    }
    seleccionarModo("tropas");
    const bloque: Bloque = batallon(tipo);
    const hayPR = alcanzanPR(bando, tipo);
    const entro = ubicar(despliegue[bando], bando, bloque, ...lugarSugerido(bando, bloque, CONFIG), CONFIG, costos(), presupuesto());
    ajustarOrdenes();
    guardar();
    desplegar();
    if (!entro) $("estado").textContent = `${hayPR ? "Ese sector está lleno" : "No alcanzan los PR"}: quitá un bloque para sumar otro.`;
  });
}

addEventListener("pointermove", (e) => {
  if (e.pointerId === agarre?.puntero) arrastrar(e);
});
campo.addEventListener("pointermove", (e) => {
  if (punto?.puntero === e.pointerId) {
    if (punto.desde && Math.hypot(e.clientX - punto.desde[0], e.clientY - punto.desde[1]) < 6) return; // todavia es un toque
    punto.desde = undefined;
    cerrarMenu();
    Object.assign(punto.bloque.ruta![punto.k], dentroDelMapa(...enMapa(e)));
    return;
  }
  if (!desplegando || modo !== "terreno") return;
  const [x, y] = enMapa(e);
  pincel = { x, y, radio: "tipo" in tinta && tinta.tipo === PUENTE ? 0 : radio };
  pintar(e);
});
campo.addEventListener("pointerleave", () => (pincel = null));

/** Pinta desde el punto anterior hasta el actual, para no dejar huecos si el puntero va rapido. */
function pintar(e: PointerEvent): void {
  if (trazo?.puntero !== e.pointerId) return;
  const [x, y] = enMapa(e);
  if (trazo.base) {
    terreno.casillas.set(trazo.base);
    terreno.pintarPuente(trazo.x,trazo.y,x,y);
    if (espejar) terreno.pintarPuente(CONFIG.ancho-trazo.x,trazo.y,CONFIG.ancho-x,y);
    return;
  }
  const n = Math.max(1, Math.ceil(Math.hypot(x - trazo.x, y - trazo.y) / 2));
  for (let k = 1; k <= n; k++) {
    const px = trazo.x + ((x - trazo.x) * k) / n;
    const py = trazo.y + ((y - trazo.y) * k) / n;
    for (const cx of espejar ? [px, CONFIG.ancho - px] : [px]) {
      if ("tipo" in tinta) terreno.pintar(cx, py, radio, tinta.tipo);
      else terreno.pintarAltura(cx, py, radio, tinta.altura, suave);
    }
  }
  trazo.x = x;
  trazo.y = y;
}

function elegirUno(botones: Iterable<HTMLElement>, elegido: HTMLElement): void {
  for (const b of botones) b.setAttribute("aria-pressed", String(b === elegido));
}

const radios = [...document.querySelectorAll<HTMLButtonElement>("[data-radio]")];
const niveles = Array.from({ length: ALTURA_MAXIMA + 1 }, (_, h) => {
  const b = document.createElement("button");
  b.textContent = String(h);
  b.setAttribute("aria-label", `Altura ${h}`);
  b.style.setProperty("--c", tonoAltura(h));
  b.addEventListener("click", () => {
    seleccionarModo("terreno");
    tinta = { altura: h };
    for (const r of radios) r.disabled = false;
    elegirUno([...pinceles, ...niveles], b);
    $("efecto").textContent = "Cada nivel sobre el objetivo suma 10 % de alcance. Nadie pasa ni golpea con más de 2 de desnivel; la caballería sube de a 1.";
  });
  return b;
});
$("niveles").append(...niveles);
const pinceles = TERRENOS.map((t) => {
  const b = document.createElement("button");
  b.textContent = VISTA_TERRENO[t].nombre;
  b.style.setProperty("--c", t === SUELO ? VISTA_TERRENO[t].color : VISTA_TERRENO[t].detalle);
  b.addEventListener("click", () => {
    seleccionarModo("terreno");
    tinta = { tipo: t };
    for (const r of radios) r.disabled = t === PUENTE;
    elegirUno([...pinceles, ...niveles], b);
    $("efecto").textContent = VISTA_TERRENO[t].efecto;
  });
  return b;
});
$("pinceles").append(...pinceles);
// Solo lo marca: un toque pasaria a pintar terreno.
elegirUno([...pinceles, ...niveles], pinceles[1]);
$("efecto").textContent = VISTA_TERRENO[TERRENOS[1]].efecto;
for (const b of radios) b.addEventListener("click", () => {
  radio = Number(b.dataset.radio);
  elegirUno(radios, b);
});
$("suave").addEventListener("click", () => {
  suave = !suave;
  $("suave").setAttribute("aria-pressed", String(suave));
});
$("espejar").addEventListener("click", () => {
  espejar = !espejar;
  $("espejar").setAttribute("aria-pressed", String(espejar));
});
$("limpiar").addEventListener("click", () => {
  terreno = new Terreno(CONFIG.ancho, CONFIG.alto);
  guardarTerreno();
  desplegar();
});

/** Rehace el mapa con el pedido actual. Lo pintado a mano se pierde. */
function regenerar(cambios: Partial<Pedido>): void {
  pedido = { ...pedido, ...cambios };
  const { terreno: nuevo, sinEfecto } = generarConEdificios(CONFIG.ancho, CONFIG.alto, pedido);
  terreno = nuevo;
  guardarTerreno();
  mostrarPedido();
  $("nota-edificios").textContent = sinEfecto.length ? `En este mapa no cambian nada: ${sinEfecto.join(", ")}.` : NOTA_EDIFICIOS;
  desplegar();
}

const NOTA_EDIFICIOS = "Nivel de cada edificio, para el bando azul y el rojo. Se aplican sobre el mapa generado.";
$("nota-edificios").textContent = NOTA_EDIFICIOS;
const obras = IDS_EDIFICIOS.map((id) => {
  const { nombre, descripcion }: Edificio = EDIFICIOS[id];
  const fila = document.createElement("div");
  const texto = document.createElement("p");
  const detalle = document.createElement("small");
  detalle.textContent = descripcion;
  texto.append(nombre, document.createElement("br"), detalle);
  const listas = [AZUL, ROJO].map((bando) => {
    const lista = document.createElement("select");
    lista.id = `edificio-${id}-${bando}`;
    lista.setAttribute("aria-label", `${nombre}, bando ${bando === AZUL ? "azul" : "rojo"}`);
    lista.append(new Option("No", "0"), ...Array.from({ length: NIVEL_MAXIMO }, (_, k) => new Option(`Nv ${k + 1}`, String(k + 1))));
    lista.addEventListener("change", () =>
      regenerar({ edificios: { ...pedido.edificios, [id]: [Number(listas[0].value), Number(listas[1].value)] } }),
    );
    return lista;
  });
  fila.append(texto, ...listas);
  $("edificios").append(fila);
  return { id, listas };
});
$("demoler").addEventListener("click", () => regenerar({ edificios: {} }));

const zonas = Object.keys(ZONAS).map((zona) => {
  const b = document.createElement("button");
  b.textContent = zona;
  b.addEventListener("click", () => regenerar({ zona }));
  return b;
});
$("zonas").append(...zonas);
const NOMBRE_RASGO: Record<Rasgo, string> = { rio: "Río", puente: "Puentes", bosque: "Bosque", colina: "Colinas", hoyo: "Hoyos", barranco: "Barrancos" };
const rasgos = RASGOS.map((r) => {
  const etiqueta = document.createElement("label");
  const lista = document.createElement("select");
  lista.id = `rasgo-${r}`;
  lista.append(new Option("", ""), new Option("Siempre", "si"), new Option("Nunca", "no"));
  lista.addEventListener("change", () => {
    const exigencias = { ...pedido.exigencias };
    if (lista.value) exigencias[r] = lista.value === "si";
    else delete exigencias[r];
    regenerar({ exigencias });
  });
  etiqueta.append(NOMBRE_RASGO[r], lista);
  $("rasgos").append(etiqueta);
  return { r, lista };
});
const campoSemilla = $<HTMLInputElement>("semilla");
campoSemilla.addEventListener("change", () => regenerar({ semilla: campoSemilla.value.trim() || semillaNueva() }));
$("otra").addEventListener("click", () => regenerar({ semilla: semillaNueva() }));
$("simetrico").addEventListener("click", () => regenerar({ simetrico: !pedido.simetrico }));

function mostrarPedido(): void {
  for (const { id, listas } of obras) listas.forEach((l, k) => (l.value = String(pedido.edificios?.[id]?.[k] ?? 0)));
  for (const b of zonas) b.setAttribute("aria-pressed", String(b.textContent === pedido.zona));
  campoSemilla.value = pedido.semilla;
  $("simetrico").setAttribute("aria-pressed", String(pedido.simetrico === true));
  const deZona = recetaDe({ zona: pedido.zona });
  const actual = recetaDe(pedido);
  for (const { r, lista } of rasgos) {
    const [min, max] = deZona[r];
    lista.options[0].text = `Zona: ${min > 0 ? "siempre" : max > 0 ? "a veces" : "nunca"}`;
    lista.value = pedido.exigencias?.[r] === undefined ? "" : pedido.exigencias[r] ? "si" : "no";
    // Sin rio no hay sobre que poner puentes.
    if (r === "puente") lista.disabled = actual.rio[1] === 0;
  }
}
mostrarPedido();

const conSigno = (v: number, id: IdAtributo): string => {
  const { unidad }: FichaAtributo = ATRIBUTOS[id];
  if (unidad === "permiso") return v >= 1 ? "Sí" : "No";
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("es")}${unidad === "puntos" ? "" : ` ${unidad}`}`;
};

/** Suma `cambio` a lo que ya tiene el bando para el destino elegido. */
function cambiarEfecto(bando: Bando, atributo: IdAtributo, cambio: number): void {
  terminarRuta(false);
  // Pueden llegar varios del mismo atributo: se edita la suma, que es lo que se ve y lo que aplica el motor.
  efectos[bando] = agrupar(efectos[bando]);
  const tipo = esOrden(atributo) ? undefined : destino; // las ordenes son de todo el bando
  const mismo = (m: Modificador) => m.atributo === atributo && m.tipo === tipo;
  const { min, max }: FichaAtributo = ATRIBUTOS[atributo];
  const valor = Math.min(max, Math.max(min, Math.min(max, efectos[bando].find(mismo)?.valor ?? 0) + cambio));
  efectos[bando] = efectos[bando].filter((m) => !mismo(m));
  if (valor !== 0) efectos[bando].push({ atributo, valor, ...(tipo === undefined ? {} : { tipo }) });
  ajustarOrdenes();
  // Probar otro nivel de espionaje no tendria efecto sobre una formacion ya revelada.
  if (atributo === "espionaje") conocida = false;
  guardar();
  mostrarEfectos();
  if (contraIA()) desplegar();
}

const filasEfectos = IDS_ATRIBUTOS.map((id) => {
  const ficha: FichaAtributo = ATRIBUTOS[id];
  const fila = document.createElement("div");
  const texto = document.createElement("p");
  const detalle = document.createElement("small");
  detalle.textContent = ficha.descripcion;
  texto.append(ficha.nombre, document.createElement("br"), detalle);
  const valores = ([AZUL, ROJO] as const).map((bando) => {
    const caja = document.createElement("div");
    caja.className = "paso";
    caja.style.setProperty("--b", COLORES[bando][0]);
    const valor = document.createElement("output");
    const boton = (signo: 1 | -1) => {
      const b = document.createElement("button");
      b.textContent = signo > 0 ? "+" : "−";
      b.setAttribute("aria-label", `${signo > 0 ? "Subir" : "Bajar"} ${ficha.nombre.toLowerCase()} del bando ${bando === AZUL ? "azul" : "rojo"}`);
      b.addEventListener("click", () => cambiarEfecto(bando, id, signo * ficha.paso));
      return b;
    };
    caja.append(boton(-1), valor, boton(1));
    fila.append(caja);
    return valor;
  });
  fila.prepend(texto);
  $(esOrden(id) ? "ordenes" : "efectos").append(fila);
  return { id, valores };
});
const destinos = [undefined, ...TIPOS].map((t) => {
  const b = document.createElement("button");
  b.textContent = t === undefined ? "Todas" : NOMBRES[t];
  b.addEventListener("click", () => {
    destino = t;
    elegirUno(destinos, b);
    mostrarEfectos();
  });
  return b;
});
$("destinos").append(...destinos);
$("sin-efectos").addEventListener("click", () => {
  terminarRuta(false);
  efectos = [[], []];
  ajustarOrdenes();
  guardar();
  mostrarEfectos();
  if (contraIA()) desplegar();
});

function mostrarEfectos(): void {
  for (const { id, valores } of filasEfectos) {
    valores.forEach((salida, bando) => {
      const v = esOrden(id)
        ? nivelOrden(efectos[bando], id)
        : efectos[bando].find((m) => m.atributo === id && m.tipo === destino)?.valor ?? 0;
      salida.textContent = conSigno(v, id).replace(" por s", "/s");
      salida.classList.toggle("cero", v === 0);
    });
  }
  // Resumen siempre a la vista, tambien durante la batalla.
  const listas = [...$("resumen").children];
  efectos.forEach((lista, bando) => {
    listas[bando].replaceChildren(
      ...lista.map((m) => {
        const li = document.createElement("li");
        li.className = m.valor > 0 ? "bien" : "mal";
        li.textContent = `${ATRIBUTOS[m.atributo].nombre}${ATRIBUTOS[m.atributo].unidad === "permiso" ? "" : ` ${conSigno(m.valor, m.atributo)}`}${m.tipo === undefined ? "" : `, ${NOMBRES[m.tipo].toLowerCase()}`}`;
        return li;
      }),
    );
  });
  $("resumen").hidden = efectos.every((l) => l.length === 0);
}
destinos[0].click();

function seleccionarModo(nuevo: typeof modo): void {
  if (modo === nuevo || (nuevo === "terreno" && !creativo)) return;
  modo = nuevo;
  pincel = null;
  elegirUno(modos, modos.find(b => b.dataset.modo === modo)!);
  desplegar();
}
for (const b of modos) b.addEventListener("click", () => seleccionarModo(b.dataset.modo as typeof modo));
for (const vista of vistas) vista.addEventListener("click", () => {
  const siguiente = vista.id === "creador";
  if (siguiente === creativo || agarre || punto || trazo) return;
  creativo = siguiente;
  elegirUno(vistas, vista);
  modo = "tropas";
  pincel = null;
  elegirUno(modos, modos[0]);
  guardar();
  desplegar();
});

for (const fin of ["pointerup", "pointercancel"] as const) {
  addEventListener(fin, (e) => {
    // El ultimo punto disponible cierra la ruta solo. Se espera a soltar para que el menu no se abra bajo el dedo.
    if (trazando && e.target === campo && (trazando.bloque.ruta?.length ?? 0) >= puntosDeRuta(trazando.bando)) terminarRuta(true);
    if (e.pointerId === punto?.puntero) {
      const { desde, bando, bloque, k, original } = punto;
      punto = null;
      if (desde) {
        if (elegido?.bloque === bloque) cerrarMenu();
        else abrirMenu(bando, bloque);
      } else if (bloque.ruta) {
        const ruta = bloque.ruta;
        const valido = tramoTransitable(terreno, bloque.tipo, ruta[k - 1] ?? bloque, ruta[k])
          && (!ruta[k + 1] || tramoTransitable(terreno, bloque.tipo, ruta[k], ruta[k + 1]));
        if (!valido || fin === "pointercancel") ruta[k] = original;
        else ordenar(bloque);
        if (!valido) $("estado").textContent = "La ruta cruzaría un risco. El punto volvió a su posición anterior.";
        else ayudar();
      }
    }
    if (e.pointerId === trazo?.puntero) {
      if (fin === "pointerup" && trazo.base) pintar(e);
      if (fin === "pointercancel" && trazo.base) {
        terreno.casillas.set(trazo.base);
        terreno.version++;
      }
      trazo = null;
      guardarTerreno();
      ayudar();
    }
    if (e.pointerId === agarre?.puntero) soltar();
  });
}

function volverDeBatalla(): void {
  desenlace.close();
  if (campania) campania.cerrar();
  else desplegar();
}
$("volver-batalla").addEventListener("click", volverDeBatalla);
$("ver-batalla").addEventListener("click", verBatalla);
$("ver-resultado").addEventListener("click", () => mostrarDesenlace());
$("cerrar-desenlace").addEventListener("click", () => desenlace.close());
desenlace.addEventListener("cancel", (e) => {
  if (simulando) e.preventDefault();
  else if (desenlace.classList.contains("omitida")) {
    e.preventDefault();
    volverDeBatalla();
  }
});
principal.addEventListener("click", () => {
  if (desplegando) return empezar(campania?.encargo.semilla, !campania && omitir.checked ? "resultado" : "en vivo");
  if (campania && !reproductor!.resuelta) return resolverCombate("resultado");
  volverDeBatalla();
});
resolver.addEventListener("click", () => empezar(campania!.encargo.semilla, "resultado"));
$("retirada").addEventListener("click", () => campania?.cerrar());

/** Devuelve el ejército y su resultado una sola vez. Retirarse o mirar una repetición no altera la campaña. */
function pelearCampania(encargo: Encargo, cuanto: number, contra: Faccion, final = false, versionRepeticion?: number): Promise<BatallaJugada | null> {
  const previo = { despliegue, terreno, pedido, efectos, iaManeja, creativo, conocida, planIA, modo };
  const { terreno: campo, rivales, mejoras } = escenario(encargo)!;
  return new Promise((listo) => {
    let jugada: BatallaJugada | null = null;
    campania = {
      encargo, presupuesto: cuanto, final,
      registrar() {
        if (versionRepeticion !== undefined || jugada) return;
        jugada = {
          ejercito: despliegue[bando].map(({ tipo, x, y, comportamiento, ruta }) => ({ tipo, x, y, comportamiento, ...(ruta ? { ruta } : {}) })),
          resultado: resultadoDeBatalla(batalla, bando),
        };
      },
      cerrar() {
        campania = null;
        ({ despliegue, terreno, pedido, efectos, iaManeja, creativo, conocida, planIA, modo } = previo);
        mostrarBandos(null);
        mostrarPrecios();
        mostrarEfectos();
        desplegar();
        verCampania(true);
        listo(jugada);
      },
    };
    const bando = encargo.atacante.bando;
    iaManeja = bando === AZUL ? ROJO : AZUL;
    despliegue = bando === AZUL ? [[], rivales] : [rivales, []];
    [terreno, pedido, efectos, creativo, conocida, modo] = [campo, { zona: encargo.zona, semilla: encargo.mapa }, mejoras, false, false, "tropas"];
    planIA = contra === VERDE ? "Campamento goblin" : final ? "Batalla final" : "Guarnición";
    mostrarBandos(contra === VERDE ? iaManeja : null);
    verCampania(false);
    mostrarPrecios();
    if (versionRepeticion !== undefined) {
      // Nadie esta jugando: los dos ejercitos entran como pelearon y la batalla arranca sola.
      iaManeja = null;
      const propios = ubicarEjercito(bando, encargo.atacante.ejercito, encargo.atacante.nivelTropa)!;
      despliegue = bando === AZUL ? [propios, rivales] : [rivales, propios];
    }
    desplegar();
    if (versionRepeticion !== undefined) empezar(encargo.semilla, "repetición", versionRepeticion);
  });
}
function verCampania(si: boolean): void {
  $("campania").hidden = !si;
  document.querySelector("main")!.classList.toggle("en-mapa", si);
}
const mapa = crearCampania({ contenedor: $("campania"), pelear: pelearCampania, repetir: async (encargo, version) => void (await pelearCampania(encargo, 0, encargo.atacante.bando, true, version)), pensar: repartirPruebas, salir: () => verCampania(false) });
$("ver-campania").addEventListener("click", () => {
  if (agarre || punto || trazando) return;
  cerrarMenu();
  mapa.mostrar();
  verCampania(true);
});
$("revelar").addEventListener("click", () => {
  revelada = !revelada;
  $("revelar").setAttribute("aria-pressed", String(revelada));
  desplegar();
});
for (const boton of botonesIA) boton.addEventListener("click", async () => {
  const bando = boton.dataset.ia ? (Number(boton.dataset.ia) as Bando) : null;
  if (bando === iaManeja || agarre || punto || trazo) return;
  terminarRuta(false);
  cerrarMenu();
  // Lo que hay que devolver y lo que hay que guardar, segun que bando deja y cual toma la IA.
  const deja = iaManeja;
  const devolver = guardadosDelRival;
  const reemplaza = bando === null ? [] : despliegue[bando];
  if (bando !== null && !(await pensando(convocarIA(bando)))) {
    $("estado").textContent = SIN_PLAN;
    return;
  }
  iaManeja = bando;
  // Si no habia nada armado quedan las tropas de la IA, para partir de ahi.
  if (deja !== null && devolver.length) despliegue = con(deja, devolver);
  guardadosDelRival = reemplaza;
  const fuera = contraIA() ? recortar() : 0;
  ajustarOrdenes();
  mostrarPrecios();
  guardar();
  desplegar();
  if (fuera) $("estado").textContent = `Contra la IA las tropas cuestan su precio real: ${fuera === 1 ? `se quitó un batallón ${BANDO[mio()]} que no entraba` : `se quitaron ${fuera} batallones ${PLURAL[mio()]} que no entraban`} en ${PRESUPUESTO} PR.`;
  if (contraIA() && hayObreros()) adelantar();
});
const SIN_PLAN = "La IA no encontró cómo llegar al otro sector en este mapa.";
$("lectura").addEventListener("click", () => {
  conLectura = !conLectura;
  $("lectura").setAttribute("aria-pressed", String(conLectura));
});
$("desplegar-ia").addEventListener("click", async () => {
  terminarRuta(false);
  cerrarMenu();
  const pudo = await pensando(convocarIA());
  guardar();
  desplegar();
  if (!pudo) $("estado").textContent = SIN_PLAN;
});
$("generar").addEventListener("click", async () => {
  if (agarre || punto || trazando) return;
  const listo = await pensando(adelantar());
  proximo = null;
  abrirEncuentro(listo);
});
espejo.addEventListener("click", () => {
  const lado = despliegue[AZUL].length ? AZUL : ROJO;
  const original = despliegue[lado];
  const reflejo = original.map(b => ({
    ...b, x: CONFIG.ancho - b.x,
    ruta: b.ruta?.map((t) => ({ ...t, x: CONFIG.ancho - t.x })),
  }));
  antesDelEspejo = { despliegue, efectos };
  despliegue = lado === AZUL ? [original, reflejo] : [reflejo, original];
  efectos = [efectos[lado], efectos[lado]];
  mostrarEfectos();
  empezar(undefined, omitir.checked ? "resultado" : "en vivo");
});
/** Un numero repite con el mapa y las tropas que estan puestos; un codigo trae todo. */
async function repetirCodigo(): Promise<void> {
  const texto = $<HTMLInputElement>("codigo").value.trim();
  if (/^\d{1,12}$/.test(texto)) return empezar(texto, "repetición");
  try {
    const foto = (await decodificar(texto)) as any;
    const d = leerDespliegue(foto.despliegue);
    const t = leerTerreno(foto.tipos, foto.alturas, foto.marcas);
    if (!d || !t || d.some((bs) => bs.length === 0)) throw new Error("Incompleto");
    antesDelEspejo = null;
    // El codigo trae los dos ejercitos: ninguno queda en manos de la IA.
    iaManeja = null;
    guardadosDelRival = [];
    despliegue = d;
    terreno = t;
    pedido = leerPedido(foto.pedido) ?? pedido;
    efectos = leerEfectos(foto.efectos);
    habilitarOrdenes();
    mostrarEfectos();
    mostrarPedido();
    mostrarPrecios();
    guardar();
    guardarTerreno();
    const compatible = versionReproducible(foto.v);
    empezar(String(foto.semilla), "repetición", compatible ? foto.v : VERSION_MOTOR);
    if (!compatible) $("estado").textContent = "Este combate es de otra versión del motor: puede no salir igual.";
  } catch {
    $("estado").textContent = texto ? "Ese código no es válido o está incompleto. Fijate de haberlo copiado entero." : "Pegá primero un código o un número de combate.";
  }
}
$("cargar").addEventListener("click", repetirCodigo);
$("codigo").addEventListener("keydown", (e) => {
  if (e.key === "Enter") repetirCodigo();
});
for (const id of ["copiar", "copiar-repeticion"]) $(id).addEventListener("click", async () => {
  const campo = $<HTMLInputElement>("codigo");
  if (!campo.value) return void ($("estado").textContent = "Todavía no hay un combate para copiar.");
  try {
    await navigator.clipboard.writeText(campo.value);
    $(id).textContent = "Copiado";
    setTimeout(() => ($(id).textContent = id === "copiar" ? "Copiar" : "Copiar código"), 1500);
  } catch {
    campo.select(); // sin permiso para copiar, queda seleccionado para hacerlo a mano
  }
});
$("repetir").addEventListener("click", verBatalla);
$("repetir-vivo").addEventListener("click", () => {
  if (reproductor!.resuelta) verBatalla();
  else resolverCombate("repetición");
});
parejo.addEventListener("click", () => {
  despliegue = despliegueInicial(CONFIG);
  ajustarOrdenes();
  guardar();
  desplegar();
});
vaciar.addEventListener("click", () => {
  despliegue = contraIA() ? con(mio(), []) : [[], []];
  guardar();
  desplegar();
});
function alternarPausa(): void {
  const r = reproductor!;
  if (r.reproduciendo) r.pausar();
  else r.reproducir();
  ultimo = performance.now();
  actualizar();
}
pausa.addEventListener("click", alternarPausa);
pausaVivo.addEventListener("click", alternarPausa);
posicion.addEventListener("input", () => {
  reproductor!.irAPaso(posicion.valueAsNumber);
  actualizar();
});
for (const direccion of [-1, 1] as const) {
  const lado = direccion === -1 ? "atras" : "adelante";
  $("paso-" + lado).addEventListener("click", () => {
    reproductor!.paso(direccion);
    actualizar();
  });
  $(lado + "-5").addEventListener("click", () => {
    reproductor!.saltar(direccion * 5);
    actualizar();
  });
}
const pantallaCompleta = $("pantalla-completa");
pantallaCompleta.hidden = !document.fullscreenEnabled;
pantallaCompleta.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // En un navegador embebido el reproductor sigue ocupando toda la ventana.
    pantallaCompleta.hidden = true;
  }
});
document.addEventListener("fullscreenchange", () => {
  const texto = document.fullscreenElement ? "Salir de pantalla completa" : "Pantalla completa";
  pantallaCompleta.title = texto;
  pantallaCompleta.setAttribute("aria-label", texto);
});
for (const b of velocidades) {
  b.addEventListener("click", () => {
    const valor = Number(b.dataset.vel);
    if ($("ritmo").contains(b)) velocidad = valor;
    if (reproductor) reproductor.velocidad = valor;
    for (const otro of velocidades) {
      if (otro.parentElement === b.parentElement) otro.setAttribute("aria-pressed", String(otro === b));
    }
  });
}

elegirUno(vistas, vistas[Number(creativo)]);
pensando(retomar()).then(() => requestAnimationFrame((t) => {
  ultimo = t;
  cuadro(t);
}));
