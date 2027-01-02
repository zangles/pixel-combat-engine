/** El arbol en pantalla completa: se arrastra, se acerca y se toca. Dibuja lo que dicen arbol.ts y nodos.ts. */
import type { Bando } from "../motor.ts";
import { ajena, marcar, ALCANCE, CAMINOS, centro, estadoDe, estadoDelCamino, hexDe, horizonte, lejos, proximo, RADIOS, RAMA_DE, type Arbol, type EstadoNodo } from "./arbol.ts";
import { bonusDe, type Bonus } from "./bonus.ts";
import { cumple, nombradas, valoresDe, type Condicion, type Requisito, type Valores } from "./condiciones.ts";
import { HORIZONTE, ISLAS, NODOS, NOMBRE_ISLA, type Dibujo, type IdIsla, type Nodo, type Rama } from "./nodos.ts";

/** Un hexagono de punta a punta mide PASO; todo lo demas sale de ahi. */
const PASO = 64;
const LADO = PASO / Math.sqrt(3);
const RADIO = { chico: RADIOS.chico * PASO, grande: RADIOS.grande * PASO };
/** Cuantos hexagonos por segundo avanza el horizonte al ampliarse. */
const AVANCE = 4;
const MONEDA = PASO * 2.35;
const TINTA = {
  astral: { linea: "#3ea6ff", sombra: "#0c3a63", fondo: "#123f68", borde: "#7cd0ff" },
  umbral: { linea: "#ff4a5c", sombra: "#5c1420", fondo: "#651a26", borde: "#ff8b93" },
  convergencia: { linea: "#f4f8ff", sombra: "#66778c", fondo: "#4d5d72", borde: "#ffffff" },
  tronco: { linea: "#ffd45e", sombra: "#4d3a12", fondo: "#4b3713", borde: "#ffd45e" },
  nada: { linea: "#8a5a33", sombra: "#2e1c0f", fondo: "#1a1712", borde: "#8a5a33" },
};
const NOMBRE_RAMA: Record<Rama, string> = { tronco: "Tronco común", astral: "Rama astral", umbral: "Rama umbral", convergencia: "Convergencia" };
const ESTADO: Record<EstadoNodo, string> = { oculto: "", niebla: "", silueta: "Descubierta en otra era", visible: "Todavía no se puede investigar", trabado: "Falta cumplir lo que pide", disponible: "Se puede investigar", investigado: "Investigada" };

export interface Enlace {
  arbol(): Arbol;
  nombres: [string, string];
  /** Con que personaje se abre. */
  bando: Bando;
  /** Todo lo que el arbol sabe del juego, ya traducido. */
  condiciones(b: Bando): Condicion[];
  /** A donde va un bonus y como se lee. El arbol no lo sabe. */
  leer(b: Bonus): { destino: string; texto: string };
  /** Si el horizonte se acaba de ampliar, el numero de antes: se lo ve crecer. */
  antes?: number;
  economia(b: Bando, n: Nodo | null, refrescar: () => void): { saldo: string; panel: HTMLElement; ficha: HTMLElement };
  icono(d: Dibujo): HTMLCanvasElement;
  retrato(b: Bando): HTMLCanvasElement;
  cerrar(): void;
}

const seVe = (e: EstadoNodo): boolean => e !== "oculto" && e !== "niebla";
/** Las condiciones que mira el horizonte o alguna tecnologia. */
const USADAS = new Set([HORIZONTE.de, ...NODOS.flatMap((n) => [...(n.pide ?? []), ...(n.revela ?? [])].flatMap(nombradas))]);

const LUGAR = new Map(NODOS.map((n) => [n, centro(hexDe(n)).map((v) => v * PASO) as [number, number]]));
/** El hueco entre las dos ramas, donde va el nombre de la isla. */
const CARTEL = Object.fromEntries(ISLAS.map((isla) => [isla, centro(hexDe({ isla, en: [9.4, 0] })).map((v) => v * PASO)])) as Record<IdIsla, [number, number]>;

function hexagonos(): Path2D {
  const p = new Path2D();
  const fin = Math.ceil(ALCANCE) + 4;
  for (let q = -fin; q <= fin; q++) for (let r = -fin; r <= fin; r++) {
    if (Math.abs(q + r) > fin) continue;
    const [x, y] = centro([q, r]).map((v) => v * PASO);
    if (Math.hypot(x, y) < MONEDA) continue;
    for (let i = 0; i <= 6; i++) {
      const a = (Math.PI / 180) * (60 * i - 30);
      p[i ? "lineTo" : "moveTo"](x + LADO * Math.cos(a), y + LADO * Math.sin(a));
    }
  }
  return p;
}

export function mostrarArbol(enlace: Enlace): HTMLElement {
  const h = (etiqueta: string, clase: string, ...hijos: (Node | string)[]) => {
    const e = document.createElement(etiqueta);
    if (clase) e.className = clase;
    e.append(...hijos);
    return e;
  };
  const boton = (clase: string, texto: string, pista: string, alTocar: () => void) => {
    const b = h("button", clase, texto) as HTMLButtonElement;
    if (pista) { b.title = pista; b.setAttribute("aria-label", pista); }
    b.addEventListener("click", alTocar);
    return b;
  };
  let bando = enlace.bando;
  let elegido: Nodo | null = null;
  let sobre: Nodo | null = null;
  let muestra: Arbol | null = null;
  const arbolActual = () => muestra ?? enlace.arbol();
  const reales = [enlace.condiciones(0), enlace.condiciones(1)];
  /** Los numeros cambiados a mano para probar. No se guardan. */
  const probados: [Record<string, number>, Record<string, number>] = [{}, {}];
  let valores: Valores = {};
  const leer = () => { valores = { ...valoresDe(reales[bando]), ...(muestra && probados[bando]) }; };
  leer();
  /** El circulo que se ve, que va detras del verdadero. No se aleja mas de lo que ocupa el arbol. */
  const TOPE = Math.max(...NODOS.map(lejos)) + 1.4;
  const llega = () => Math.min(TOPE, horizonte(valores));
  let radio = enlace.antes === undefined ? llega() : Math.min(TOPE, horizonte({ [HORIZONTE.de]: enlace.antes }));
  let anterior = 0;
  const cuenta = h("p", "arbol-horizonte");
  const lienzo = document.createElement("canvas");
  lienzo.tabIndex = 0;
  lienzo.setAttribute("role", "img");
  lienzo.setAttribute("aria-label", "Árbol tecnológico. Con las flechas se recorre, con más y menos se acerca y con cero se ve entero.");
  const g = lienzo.getContext("2d")!;
  const ficha = h("aside", "ficha");
  ficha.setAttribute("aria-live", "polite");
  const panel = h("aside", "condiciones");
  const salida = h("aside", "condiciones salida");
  const gestion = h("aside", "condiciones ciencia");
  const abrirPanel = boton("", "Condiciones", "", () => {
    desplegar(panel);
    if (!panel.hidden) listar();
  });
  const abrirSalida = boton("", "Bonus", "", () => desplegar(salida));
  const abrirPI = boton("saldo-pi", "PI", "Investigación y compra de PI", () => muestra ? alternar() : desplegar(gestion));
  const paneles = [[panel, abrirPanel, "Condiciones"], [salida, abrirSalida, "Bonus"], [gestion, abrirPI, "Investigación"]] as const;
  function desplegar(cual?: HTMLElement) {
    for (const [caja, control, nombre] of paneles) {
      caja.hidden = caja !== cual || !caja.hidden;
      caja.setAttribute("aria-label", nombre);
      control.setAttribute("aria-expanded", String(!caja.hidden));
    }
  }
  desplegar();
  const cambiar = boton("personaje", "", "", () => girar());
  const raiz = h("div", "arbol", lienzo,
    h("div", "arbol-barra", h("h2", "", "Árbol tecnológico"), cambiar, abrirPI, abrirPanel, abrirSalida, boton("cerrar", "Volver al mapa", "", () => cerrar())),
    h("div", "arbol-islas", ...ISLAS.map((i) => boton("", NOMBRE_ISLA[i], "", () => { irA(i); elegir(NODOS.find((n) => n.isla === i && !n.desde.length)!); }))),
    h("div", "arbol-zoom", boton("", "+", "Acercar", () => acercar(1.35)), boton("", "−", "Alejar", () => acercar(1 / 1.35)), boton("", "⌂", "Ver todo", () => encuadrar())),
    cuenta, panel, salida, gestion, ficha);
  raiz.setAttribute("role", "dialog");
  raiz.setAttribute("aria-modal", "true");
  raiz.setAttribute("aria-label", "Árbol tecnológico");

  // --- Camara. x e y son el punto del arbol que esta en el centro de la pantalla.
  const camara = { x: 0, y: 0, z: 0.4 };
  let meta: typeof camara | null = null;
  let ancho = 1, alto = 1;
  const medida = () => ALCANCE * PASO + RADIO.grande * 1.6;
  /** Lo que se encuadra es lo conocido y un poco de niebla. */
  const entero = (m = medida()) => Math.min(ancho / (2 * m), (alto - 90) / (2 * m * 0.93));
  const conocido = () => Math.min(medida(), (llega() + 1.8) * PASO);
  const minimo = () => Math.min(entero(), 0.4) * 0.8;
  const MAXIMO = 2.2;
  const limitar = (c: typeof camara) => {
    c.z = Math.max(minimo(), Math.min(MAXIMO, c.z));
    const borde = medida();
    c.x = Math.max(-borde, Math.min(borde, c.x));
    c.y = Math.max(-borde, Math.min(borde, c.y));
    return c;
  };
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-reduce-motion");
  const viajar = (c: typeof camara) => {
    meta = limitar(c);
    if (quieto) { Object.assign(camara, meta); meta = null; }
    pedir();
  };
  /** En una pantalla chica entero no se lee: se empieza mas cerca, sobre la moneda. */
  const encuadrar = () => viajar({ x: 0, y: 0, z: entero(conocido()) });
  const irA = (isla: IdIsla) => {
    const [x, y] = CARTEL[isla];
    viajar({ x: x * 1.05, y: y * 1.05, z: Math.min(1.1, Math.min(ancho, alto) / (PASO * 11.5)) });
  };
  const acercar = (por: number, px = ancho / 2, py = alto / 2) => {
    const antes = camara.z;
    meta = null;
    const z = Math.max(minimo(), Math.min(MAXIMO, antes * por));
    // El punto bajo el puntero se queda quieto.
    camara.x += (px - ancho / 2) * (1 / antes - 1 / z);
    camara.y += (py - alto / 2) * (1 / antes - 1 / z);
    camara.z = z;
    limitar(camara);
    pedir();
  };
  const enArbol = (px: number, py: number): [number, number] => [(px - ancho / 2) / camara.z + camara.x, (py - alto / 2) / camara.z + camara.y];

  // --- Dibujo
  const grilla = hexagonos();
  const iconos = new Map<Dibujo, HTMLCanvasElement>();
  const icono = (d: Dibujo) => iconos.get(d) ?? iconos.set(d, enlace.icono(d)).get(d)!;
  const caras = [enlace.retrato(0), enlace.retrato(1)];
  /** De 0 a 1 mientras la moneda gira. */
  let giro = 1;
  let desdeGiro = 0;
  /** Cuando aparecio cada nodo, para que una rama nueva entre de a poco. */
  const nacio = new Map<string, number>();
  const conocidos = new Set<string>();

  function circulo(x: number, y: number, r: number): void {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
  }
  function linea(a: readonly number[], b: readonly number[], color: string, grosor: number): void {
    g.strokeStyle = color;
    g.lineWidth = grosor;
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
  }
  function letra(texto: string, x: number, y: number, tamanio: number, color: string, peso = "bold"): void {
    g.font = `${peso} ${tamanio}px Georgia, serif`;
    g.lineWidth = tamanio * 0.28;
    g.strokeStyle = "#050d14";
    g.strokeText(texto, x, y);
    g.fillStyle = color;
    g.fillText(texto, x, y);
  }

  function pintar(ahora: number): void {
    const arbol = arbolActual();
    const dpr = lienzo.width / ancho;
    const { x, y, z } = camara;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#050d14";
    g.fillRect(0, 0, lienzo.width, lienzo.height);
    g.setTransform(z * dpr, 0, 0, z * dpr, (ancho / 2 - x * z) * dpr, (alto / 2 - y * z) * dpr);
    g.lineJoin = g.lineCap = "round";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const fondo = g.createRadialGradient(0, 0, 0, 0, 0, medida() * 1.1);
    fondo.addColorStop(0, "#12324a");
    fondo.addColorStop(0.55, "#0a1c2b");
    fondo.addColorStop(1, "#050d1400");
    g.fillStyle = fondo;
    circulo(0, 0, medida() * 1.1);
    g.fill();
    g.strokeStyle = "#7fb2d8";
    g.globalAlpha = Math.min(0.15, 0.05 + z * 0.1);
    g.lineWidth = Math.max(1, 0.7 / z);
    g.stroke(grilla);
    g.globalAlpha = 1;

    niebla(ahora);

    const pulso = quieto ? 0.6 : 0.5 + 0.5 * Math.sin(ahora / 420);
    /** Lo recien descubierto entra en medio segundo. */
    const entrada = (n: Nodo) => (quieto ? 1 : Math.max(0, Math.min(1, (ahora - (nacio.get(n.id) ?? -1e9)) / 550)));

    for (const isla of ISLAS) {
      const [cx, cy] = CARTEL[isla];
      g.globalAlpha = 0.75;
      letra(NOMBRE_ISLA[isla], cx, cy, Math.max(34, 13 / z), "#e8c878", "italic");
    }
    g.globalAlpha = 1;

    // Primero los sin conectar, para que los de color queden arriba.
    const caminos = CAMINOS.map((c) => ({ c, e: estadoDelCamino(arbol, bando, c, valores) })).filter(({ e }) => e.visible !== "oculto").sort((a, b) => Number(!!a.e.color) - Number(!!b.e.color));
    for (const { c, e } of caminos) {
      const a = c.desde ? LUGAR.get(c.desde)! : [0, 0];
      const b = LUGAR.get(c.hasta)!;
      const t = TINTA[e.color ?? "nada"];
      const apagado = !e.color && ajena(c.hasta, bando);
      const k = e.visible === "niebla" ? 1 : entrada(c.hasta);
      const punta = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      if (e.visible === "niebla") {
        // Sale del nodo conocido y se pierde: hay algo, pero no se sabe que.
        const [cerca, fin] = c.desde && !seVe(estadoDe(arbol, bando, c.desde, valores)) ? [b, a] : [a, b];
        const pierde = g.createLinearGradient(cerca[0], cerca[1], fin[0], fin[1]);
        pierde.addColorStop(0.5, "#b07a48");
        pierde.addColorStop(1, "#b07a4800");
        g.globalAlpha = apagado ? 0.5 : 1;
        g.strokeStyle = pierde;
        g.lineWidth = 4.5;
        g.beginPath();
        g.moveTo(cerca[0], cerca[1]);
        g.lineTo(fin[0], fin[1]);
        g.stroke();
        continue;
      }
      g.globalAlpha = apagado ? 0.45 : e.visible === "silueta" ? 0.4 : 1;
      g.setLineDash(e.visible === "silueta" ? [6, 13] : []);
      if (e.color) {
        g.globalAlpha = 0.22;
        linea(a, punta, t.linea, 21);
        g.globalAlpha = 1;
      }
      linea(a, punta, t.sombra, 13);
      linea(a, punta, t.linea, e.color ? 6 : 4.5);
      g.setLineDash([]);
    }
    g.globalAlpha = 1;

    for (const n of NODOS) {
      const estado = estadoDe(arbol, bando, n, valores);
      if (!seVe(estado)) continue;
      const [nx, ny] = LUGAR.get(n)!;
      const deOtro = ajena(n, bando);
      const listo = estado === "investigado";
      const t = listo ? TINTA[n.rama] : TINTA.nada;
      const k = entrada(n);
      if (!k) continue;
      // Empieza de un punto y se pasa apenas antes de asentarse.
      const r = RADIO[n.tamanio] * Math.max(0.3, k < 1 ? 1 - (1 - k) ** 3 * Math.cos(k * 5) : 1);
      const grande = n.tamanio === "grande";
      if (estado === "disponible" || listo) {
        // El brillo dice de que rama es, aunque el nodo siga marron.
        g.globalAlpha = listo ? 0.2 : (deOtro ? 0.12 : 0.2) + 0.22 * pulso;
        g.fillStyle = TINTA[n.rama].linea;
        circulo(nx, ny, r + (listo ? 7 : 8 + 4 * pulso));
        g.fill();
      }
      // Un nodo apagado es transparente, pero no deja ver el camino que tiene debajo.
      g.globalAlpha = 1;
      g.fillStyle = "#0a1a28";
      circulo(nx, ny, r);
      g.fill();
      g.globalAlpha = estado === "silueta" ? 0.55 : deOtro && !listo ? (estado === "disponible" ? 0.85 : 0.5) : 1;
      circulo(nx, ny, r);
      g.fillStyle = estado === "silueta" ? "#0a1722" : t.fondo;
      g.fill();
      g.lineWidth = grande ? 5.5 : 4;
      g.strokeStyle = estado === "disponible" ? "#d99a55" : estado === "trabado" ? "#b58b62" : deOtro && !listo ? "#7a3a32" : t.borde;
      g.setLineDash(estado === "silueta" ? [7, 8] : []);
      g.stroke();
      g.setLineDash([]);
      if (grande && estado !== "silueta") {
        g.lineWidth = 1.5;
        g.globalAlpha *= 0.65;
        circulo(nx, ny, r - 9);
        g.stroke();
        g.globalAlpha = listo ? 1 : estado === "disponible" ? 0.8 : estado === "trabado" ? 0.6 : deOtro ? 0.28 : 0.42;
        const dibujo = n.dibujo && icono(n.dibujo);
        if (dibujo) {
          const lado = r * 1.12;
          const f = lado / Math.max(dibujo.width, dibujo.height);
          g.drawImage(dibujo, nx - (dibujo.width * f) / 2, ny - (dibujo.height * f) / 2, dibujo.width * f, dibujo.height * f);
        }
      } else if (estado === "silueta") letra("?", nx, ny + 2, r, "#9fb4c6");
      else {
        g.fillStyle = t.borde;
        circulo(nx, ny, r * 0.26);
        g.fill();
      }
      g.globalAlpha = 1;
      if (estado === "trabado") candado(nx + r * 0.72, ny - r * 0.72);
      if (n === elegido || n === sobre) {
        g.lineWidth = 3;
        g.strokeStyle = n === elegido ? "#fff6cf" : "#fff6cf88";
        circulo(nx, ny, r + 8);
        g.stroke();
      }
    }
    // Los nombres van al final, para que ningun camino los tape.
    for (const n of NODOS) {
      const estado = estadoDe(arbol, bando, n, valores);
      if (!seVe(estado) || !entrada(n) || estado === "silueta" || (z < (n.tamanio === "grande" ? 0.62 : 0.9) && n !== elegido && n !== sobre)) continue;
      const [nx, ny] = LUGAR.get(n)!;
      g.globalAlpha = estado === "visible" ? 0.7 : 1;
      letra(n.nombre, nx, ny + RADIO[n.tamanio] + 15, Math.max(n.tamanio === "grande" ? 17 : 14, 12 / z), estado === "investigado" ? "#fff3cf" : "#dccba6");
    }
    g.globalAlpha = 1;
    moneda(ahora);
  }

  /** El horizonte: adentro se ve, afuera hay niebla. Falta el dibujo fino. */
  function niebla(ahora: number): void {
    const pasa = Math.min(0.1, (ahora - anterior) / 1000);
    anterior = ahora;
    const falta = llega() - radio;
    radio = quieto ? llega() : radio + Math.sign(falta) * Math.min(Math.abs(falta), pasa * AVANCE);
    const r = radio * PASO;
    const lejania = medida() * 2;
    const bruma = g.createRadialGradient(0, 0, r, 0, 0, r + PASO * 5);
    bruma.addColorStop(0, "#1b1a4a66");
    bruma.addColorStop(0.35, "#17123ccc");
    bruma.addColorStop(1, "#0b0920");
    g.fillStyle = bruma;
    g.beginPath();
    g.arc(0, 0, lejania, 0, 2 * Math.PI);
    g.moveTo(r, 0);
    g.arc(0, 0, r, 0, 2 * Math.PI);
    g.fill("evenodd");
    // El aro, con marcas que giran despacio.
    g.strokeStyle = "#8f7cff";
    g.globalAlpha = 0.18;
    g.lineWidth = 16;
    circulo(0, 0, r);
    g.stroke();
    g.globalAlpha = 0.9;
    g.strokeStyle = "#e9bd59";
    g.lineWidth = 2.5;
    g.stroke();
    g.setLineDash([3, 29]);
    g.lineDashOffset = quieto ? 0 : -ahora / 90;
    g.lineWidth = 11;
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }

  /** Se llego hasta el nodo, pero falta algo de afuera. */
  function candado(x: number, y: number): void {
    circulo(x, y, 13);
    g.fillStyle = "#0a1a28";
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = "#b58b62";
    g.stroke();
    g.strokeStyle = g.fillStyle = "#ffd9a0";
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(x, y - 2, 4, Math.PI, 0);
    g.stroke();
    g.fillRect(x - 6, y - 2, 12, 8.5);
  }

  function moneda(ahora: number): void {
    const cara = giro < 0.5 ? (bando === 0 ? 1 : 0) : bando;
    g.save();
    g.scale(Math.max(0.04, Math.abs(Math.cos(giro * Math.PI))), 1);
    const metal = g.createLinearGradient(-MONEDA, -MONEDA, MONEDA, MONEDA);
    ["#fff0a8", "#d29a35", "#8d5a17", "#e9bd59"].forEach((c, i) => metal.addColorStop(i / 3, c));
    g.fillStyle = "#0008";
    circulo(0, 6, MONEDA + 5);
    g.fill();
    g.fillStyle = metal;
    circulo(0, 0, MONEDA);
    g.fill();
    const t = TINTA[RAMA_DE[cara]];
    g.fillStyle = t.sombra;
    circulo(0, 0, MONEDA * 0.8);
    g.fill();
    g.strokeStyle = "#5e3c10";
    g.lineWidth = 4;
    g.stroke();
    // Marcas del canto, una cada quince grados.
    g.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      g.beginPath();
      g.moveTo(Math.cos(a) * MONEDA * 0.86, Math.sin(a) * MONEDA * 0.86);
      g.lineTo(Math.cos(a) * MONEDA * 0.94, Math.sin(a) * MONEDA * 0.94);
      g.stroke();
    }
    const r = caras[cara];
    const f = (MONEDA * 1.12) / Math.max(r.width, r.height);
    g.drawImage(r, (-r.width * f) / 2, (-r.height * f) / 2, r.width * f, r.height * f);
    g.restore();
    if (giro < 1) giro = Math.max(0, Math.min(1, (ahora - desdeGiro) / 480));
  }

  // --- Ciclo: solo corre mientras el arbol este en pantalla.
  let pedido = 0;
  function pedir(): void {
    if (!pedido) pedido = requestAnimationFrame(cuadro);
  }
  function cuadro(ahora: number): void {
    pedido = 0;
    if (!raiz.isConnected) return;
    if (meta) {
      const falta = Math.hypot(meta.x - camara.x, meta.y - camara.y) * camara.z + Math.abs(meta.z - camara.z) * 400;
      for (const k of ["x", "y", "z"] as const) camara[k] += (meta[k] - camara[k]) * (falta < 0.6 ? 1 : 0.16);
      if (falta < 0.6) meta = null;
    }
    pintar(ahora);
    if (!quieto || meta || giro < 1) pedir();
  }
  const tamanio = new ResizeObserver(() => {
    const primera = ancho === 1;
    [ancho, alto] = [raiz.clientWidth || 1, raiz.clientHeight || 1];
    const dpr = Math.min(2, devicePixelRatio || 1);
    lienzo.width = ancho * dpr;
    lienzo.height = alto * dpr;
    if (primera) camara.z = Math.max(entero(conocido()), 0.36);
    pedir();
  });
  tamanio.observe(raiz);

  // --- Manos
  const dedos = new Map<number, [number, number]>();
  let recorrido = 0;
  const tocado = (px: number, py: number): Nodo | null => {
    const [x, y] = enArbol(px, py);
    const arbol = arbolActual();
    // De lejos los nodos son chiquitos: se perdona hasta 14 pixeles.
    const cerca = NODOS.map((n) => ({ n, d: Math.hypot(LUGAR.get(n)![0] - x, LUGAR.get(n)![1] - y) })).filter(({ n, d }) => d <= Math.max(RADIO[n.tamanio], 14 / camara.z) && seVe(estadoDe(arbol, bando, n, valores)));
    return cerca.sort((a, b) => a.d - b.d)[0]?.n ?? null;
  };
  const donde = (e: MouseEvent): [number, number] => {
    const r = lienzo.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  lienzo.addEventListener("pointerdown", (e) => {
    lienzo.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, donde(e));
    if (dedos.size === 1) recorrido = 0;
    meta = null;
  });
  lienzo.addEventListener("pointermove", (e) => {
    const p = donde(e);
    const antes = dedos.get(e.pointerId);
    if (!antes) {
      const n = tocado(...p);
      if (n !== sobre) { sobre = n; pedir(); }
      lienzo.style.cursor = n || Math.hypot(...enArbol(...p)) < MONEDA ? "pointer" : "grab";
      return;
    }
    const otro = [...dedos].find(([id]) => id !== e.pointerId)?.[1];
    recorrido += Math.hypot(p[0] - antes[0], p[1] - antes[1]);
    if (otro) {
      // Con dos dedos se acerca, y el medio entre los dos tambien arrastra.
      const separacion = (a: [number, number]) => Math.max(20, Math.hypot(a[0] - otro[0], a[1] - otro[1]));
      acercar(separacion(p) / separacion(antes), (p[0] + otro[0]) / 2, (p[1] + otro[1]) / 2);
    }
    const parte = otro ? 2 : 1;
    camara.x -= (p[0] - antes[0]) / camara.z / parte;
    camara.y -= (p[1] - antes[1]) / camara.z / parte;
    limitar(camara);
    dedos.set(e.pointerId, p);
    lienzo.style.cursor = "grabbing";
    pedir();
  });
  lienzo.addEventListener("pointerup", (e) => {
    const solo = dedos.size === 1;
    dedos.delete(e.pointerId);
    lienzo.style.cursor = "grab";
    if (!solo || recorrido > 7) return;
    const p = donde(e);
    const n = tocado(...p);
    if (!n && Math.hypot(...enArbol(...p)) < MONEDA) return girar();
    elegir(n);
  });
  lienzo.addEventListener("pointercancel", (e) => dedos.delete(e.pointerId));
  lienzo.addEventListener("wheel", (e) => {
    e.preventDefault();
    acercar(Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0022), ...donde(e));
  }, { passive: false });
  // En todo el documento: al rehacer la ficha se pierde el foco, y las teclas tienen que seguir andando.
  const teclas = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const paso = 70 / camara.z;
    const flecha: Record<string, [number, number]> = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] };
    // En un campo o un boton del panel, solo Escape es del arbol.
    if ((panel.contains(e.target as Node) || gestion.contains(e.target as Node)) && e.key !== "Escape") return;
    if (e.key === "Escape") !gestion.hidden ? abrirPI.click() : !panel.hidden ? abrirPanel.click() : !salida.hidden ? abrirSalida.click() : elegido ? elegir(null) : cerrar();
    else if (flecha[e.key]) { const base = meta ?? camara; viajar({ x: base.x + flecha[e.key][0], y: base.y + flecha[e.key][1], z: base.z }); }
    else if (e.key === "+" || e.key === "=") acercar(1.25);
    else if (e.key === "-") acercar(0.8);
    else if (e.key === "0") encuadrar();
    else return;
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener("keydown", teclas, true);

  // --- Ficha y personaje
  function recordar(estrenar: boolean, con = valores): void {
    const arbol = arbolActual();
    for (const n of NODOS) {
      const clave = `${bando}/${n.id}`;
      if (!seVe(estadoDe(arbol, bando, n, con))) conocidos.delete(clave);
      else if (!conocidos.has(clave)) {
        conocidos.add(clave);
        // Si lo destapa el horizonte, aparece cuando el circulo le pasa por encima.
        if (estrenar) nacio.set(n.id, performance.now() + (Math.max(0, lejos(n) + RADIOS[n.tamanio] - radio) / AVANCE) * 1000);
      }
    }
    const [hay, pide] = [valores[HORIZONTE.de] ?? 0, proximo(arbol, bando, valores)];
    cuenta.replaceChildren(h("b", "", "Horizonte del conocimiento"), `Grandeza conjunta: ${hay}. ${pide === null ? "No queda nada en la niebla." : `La niebla retrocede a los ${pide}.`}`);
  }
  function elegir(n: Nodo | null): void {
    elegido = n;
    entregar();
    ficha.hidden = !n;
    const economia = muestra ? null : enlace.economia(bando, n, refrescar);
    abrirPI.textContent = economia?.saldo ?? "Salir de prueba";
    if (economia) abrirPI.title = "Compra y cola de investigación";
    if (!economia) gestion.replaceChildren();
    else gestion.replaceChildren(boton("cerrar-ficha", "×", "Cerrar", () => abrirPI.click()), economia.panel);
    if (n) {
      const arbol = arbolActual();
      const estado = estadoDe(arbol, bando, n, valores);
      const listo = estado === "investigado";
      const secreta = estado === "silueta";
      const falta = estado !== "visible" && !secreta ? "" : n.rama === "convergencia"
        ? `Pide ${n.desde.map((d) => NODOS.find((x) => x.id === d)!).map((x) => (!seVe(estadoDe(arbol, bando, x, valores)) || estadoDe(arbol, bando, x, valores) === "silueta" ? "algo sin descubrir" : x.nombre)).join(" y ")}.`
        : `Antes hay que llegar por ${n.desde.map((d) => NODOS.find((x) => x.id === d)!.nombre).join(" o ")}.`;
      const probar = boton("oro", listo ? "Quitar" : "Investigar", "", () => {
        if (!muestra) return;
        const copia = marcar(muestra, bando, n.id, !listo, valores);
        if (!copia) return;
        muestra = copia;
        recordar(true);
        elegir(n);
      });
      probar.disabled = !listo && estado !== "disponible";
      ficha.replaceChildren(
        boton("cerrar-ficha", "×", "Cerrar", () => elegir(null)),
        h("small", n.rama, `${NOMBRE_ISLA[n.isla]} · ${NOMBRE_RAMA[n.rama]}`),
        h("h3", "", secreta ? "Sin recordar" : n.nombre),
        h("p", "", secreta ? "Sabés que acá hay algo. Hay que volver a unir las dos ramas." : n.da ? n.da.map(leerBonus).join(". ") + "." : muestra ? n.efecto : "Sin beneficio en esta versión."),
        ...(muestra && !n.da && !secreta ? [h("small", "prueba", "Es una idea: todavía no hace nada.")] : []),
        ...(muestra || listo || secreta ? [h("p", "estado", ESTADO[estado])] : []),
        ...(n.pide && !secreta && !listo ? [h("ul", "pide", ...n.pide.map(renglon))] : []),
        ...(falta ? [h("small", "", falta)] : []),
        ...(economia ? (secreta ? [] : [economia.ficha]) :
          [probar, h("small", "prueba", "Modo de prueba · Cambios temporales y gratuitos.") ]));
    }
    pedir();
  }
  /** Un bonus con su texto, y de que depende si se multiplica. */
  const leerBonus = (b: Bonus): string => {
    const por = b.por && reales[bando].find((c) => c.id === b.por)?.pedir(1).replace(/^1 /, "");
    return enlace.leer(b).texto + (por ? ` por cada ${por}` : "");
  };
  /** Lo que el arbol le entrega al resto del juego, ya sumado. */
  function entregar(): void {
    const lista = bonusDe(arbolActual(), bando, () => valores).map(enlace.leer);
    abrirSalida.textContent = lista.length ? `Bonus (${lista.length})` : "Bonus";
    salida.replaceChildren(
      boton("cerrar-ficha", "×", "Cerrar", () => abrirSalida.click()),
      h("h3", "", "Bonus"),
      h("p", "", lista.length ? `Lo que el árbol le entrega a ${enlace.nombres[bando]}, todo sumado.` : `${enlace.nombres[bando]} todavía no investigó nada que dé un bonus.`),
      ...[...new Set(lista.map((b) => b.destino))].flatMap((d) => [h("h4", "", d), h("ul", "", ...lista.filter((b) => b.destino === d).map((b) => h("li", "", b.texto)))]));
  }

  /** Lo que pide un nodo, con lo que hay ahora si todavia falta. */
  function renglon(r: Requisito): HTMLElement {
    const lee = (x: Requisito): string => ("alguno" in x ? x.alguno.map(lee).join(" o ") : reales[bando].find((c) => c.id === x.de)?.pedir(x.min ?? 1) ?? x.de);
    const si = cumple(r, valores);
    const cuenta = !si && "de" in r && (r.min ?? 1) > 1 ? ` (tenés ${valores[r.de] ?? 0})` : "";
    const fila = h("li", si ? "si" : "no", h("span", "", si ? "✓" : "✗"), `${lee(r)}${cuenta}`);
    fila.firstElementChild!.setAttribute("aria-label", si ? "Cumplido:" : "Falta:");
    return fila;
  }

  // --- Condiciones: lo que llega de afuera, y se puede mover para probar.
  let todas = false;
  const abiertos = new Set<string>();
  function refrescar() {
    reales[bando] = enlace.condiciones(bando);
    leer();
    recordar(true);
    elegir(elegido && seVe(estadoDe(arbolActual(), bando, elegido, valores)) ? elegido : null);
  }
  function listar(): void {
    const arriba = panel.scrollTop;
    const lista = reales[bando].filter((c) => todas || USADAS.has(c.id));
    const grupos = [...new Set(lista.map((c) => c.grupo))];
    const soltar = boton("chico", "Volver a los números reales", "", () => {
      probados[bando] = {};
      refrescar();
      listar();
    });
    const revisar = () => { soltar.disabled = !Object.keys(probados[bando]).length; };
    revisar();
    const ver = boton("chico", todas ? "Ver solo las que usa el árbol" : `Ver todas (${reales[bando].length})`, "", () => {
      todas = !todas;
      listar();
    });
    const fila = (c: Condicion): HTMLElement => {
      const numero = h("output", "");
      const poner = () => {
        const v = valores[c.id];
        numero.textContent = String(v);
        e.classList.toggle("tiene", v > 0);
        e.classList.toggle("probada", c.id in probados[bando]);
        menos.disabled = v <= 0;
        mas.disabled = v >= (c.max ?? Infinity);
      };
      const mover = (por: number) => {
        const v = Math.max(0, Math.min(c.max ?? Infinity, valores[c.id] + por * (c.paso ?? 1)));
        if (v === c.valor) delete probados[bando][c.id];
        else probados[bando][c.id] = v;
        refrescar();
        poner();
        revisar();
      };
      const menos = boton("", "−", `Bajar ${c.nombre}`, () => mover(-1));
      const mas = boton("", "+", `Subir ${c.nombre}`, () => mover(1));
      const e = h("div", "condicion", h("span", "", c.nombre), ...(muestra ? [menos, numero, mas] : [numero]));
      poner();
      return e;
    };
    panel.replaceChildren(
      boton("cerrar-ficha", "×", "Cerrar", () => abrirPanel.click()),
      h("h3", "", "Condiciones"),
      h("p", "", muestra ? "Estás en una copia descartable. Podés cambiar condiciones y marcar tecnologías." : "Condiciones reales de " + enlace.nombres[bando] + "."),
      h("div", "acciones", boton("chico", muestra ? "Salir de prueba" : "Modo de prueba", "", alternar), ...(muestra ? [soltar] : []), ver),
      ...grupos.map((grupo) => {
        const suyas = lista.filter((c) => c.grupo === grupo);
        const d = h("details", "", h("summary", "", grupo), ...suyas.map(fila)) as HTMLDetailsElement;
        d.open = !todas || abiertos.has(grupo);
        d.addEventListener("toggle", () => { if (todas) d.open ? abiertos.add(grupo) : abiertos.delete(grupo); });
        return d;
      }));
    panel.scrollTop = arriba;
  }
  function alternar() {
    muestra = muestra ? null : structuredClone(enlace.arbol());
    probados[0] = {};
    probados[1] = {};
    abrirPI.title = muestra ? "Salir de prueba" : "Investigación y compra de PI";
    abrirPI.setAttribute("aria-label", abrirPI.title);
    raiz.classList.toggle("muestra", !!muestra);
    refrescar();
    if (!panel.hidden) listar();
  }
  function rotular(): void {
    const nombre = enlace.nombres[bando];
    cambiar.textContent = `${nombre}, ${bando === 0 ? "el héroe" : "el villano"} ⇄`;
    cambiar.title = "Ver el árbol del otro personaje";
    raiz.classList.toggle("umbral", bando === 1);
  }
  function girar(): void {
    bando = bando === 0 ? 1 : 0;
    giro = quieto ? 1 : 0;
    desdeGiro = performance.now();
    leer();
    if (!panel.hidden) listar();
    recordar(false);
    rotular();
    elegir(elegido && seVe(estadoDe(arbolActual(), bando, elegido, valores)) ? elegido : null);
  }
  function cerrar(): void {
    tamanio.disconnect();
    document.removeEventListener("keydown", teclas, true);
    raiz.remove();
    enlace.cerrar();
  }
  if (enlace.antes === undefined) recordar(false);
  else {
    recordar(false, { ...valores, [HORIZONTE.de]: enlace.antes });
    recordar(true);
  }
  rotular();
  elegir(null);
  requestAnimationFrame(() => lienzo.focus({ preventScroll: true }));
  return raiz;
}
