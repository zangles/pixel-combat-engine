import type { Bando } from "../motor.ts";
import { crearAzar } from "../azar.ts";
import { imagen, lienzo, recorte, retratoDe, sprites } from "../arte.ts";
import valle from "../arte/valdepuente.webp";
import albor from "../arte/albor.webp";
import fresneda from "../arte/fresneda.webp";
import risco from "../arte/risco.webp";
import umbra from "../arte/umbra.webp";
import edificios from "../arte/edificios.webp";
import emblemas from "../arte/emblemas.webp";
import goblin from "../arte/goblin.png";
import { esPaso, IDS_EDIFICIOS, type IdEdificio, type IdZona } from "./edificios.ts";
import { influye, VERDE, type Faccion, type Lugar } from "./partida.ts";

const [campos, bosque, rio, monte, lava, obras, signos, jefeGoblin] = await Promise.all(
  [albor, fresneda, valle, risco, umbra, edificios, emblemas, goblin].map(imagen)
);

// Centros en porcentajes del fondo. El índice coincide con el lugar guardado en la partida.
type Punto = [x: number, y: number];
interface Escena {
  fondo: HTMLImageElement;
  lugares: [Punto, Punto, Punto, Punto, Punto];
  personajes: [Punto, Punto];
  /** La piedra azul pintada en el fondo: ahi se recuerda a los caidos. */
  piedra: Punto;
}
export const escenas: Record<IdZona, Escena> = {
  Albor: {
    fondo: campos,
    lugares: [[22, 49], [55, 21], [84, 41], [45, 76], [81, 73]],
    personajes: [[38, 53], [62, 60]],
    piedra: [19.6, 17.5],
  },
  Fresneda: {
    fondo: bosque,
    lugares: [[68, 22], [29, 21], [18, 47], [69, 72], [23, 77]],
    personajes: [[51, 28], [34, 55]],
    piedra: [87.7, 51],
  },
  Valdepuente: {
    fondo: rio,
    lugares: [[21, 24], [80, 24], [49.3, 45], [21, 73], [80, 73]],
    personajes: [[31, 46], [68, 46]],
    piedra: [36.2, 91],
  },
  "Risco Alto": {
    fondo: monte,
    lugares: [[28, 22], [72, 21], [68, 49], [26, 75], [76, 76]],
    personajes: [[42, 34], [49, 54]],
    piedra: [19.5, 45],
  },
  Umbra: {
    fondo: lava,
    lugares: [[63, 45], [18, 21], [15, 48], [39, 71], [82, 21]],
    personajes: [[46, 48], [29, 56]],
    piedra: [82.8, 77],
  },
};

// Cada componente recibe su propio lienzo. Las ilustraciones grandes se reutilizan.
function copia(origen: HTMLCanvasElement, clase: string) {
  const c = lienzo(origen.width, origen.height);
  c.className = clase;
  c.setAttribute("aria-hidden", "true");
  c.getContext("2d")!.drawImage(origen, 0, 0);
  return c;
}

const iconos = {
  oro: [41, 40, 255, 237], casco: [361, 44, 227, 245], libro: [640, 58, 280, 225], escudo: [970, 38, 236, 260],
  armas: [38, 345, 255, 245], pergamino: [340, 340, 260, 248], laurel: [648, 342, 276, 259], reloj: [990, 342, 205, 257],
  martillo: [31, 648, 251, 251], trigo: [636, 640, 269, 280], balanza: [950, 635, 292, 270],
} as const;
export type Icono = keyof typeof iconos;
export function icono(nombre: Icono) {
  const [x, y, w, h] = iconos[nombre];
  const c = recorte(signos, x, y, w, h);
  c.setAttribute("aria-hidden", "true");
  c.className = "icono";
  return c;
}
const bandera = recorte(signos, 355, 646, 232, 259);
export const pendon = (f: Faccion) => copia(f === VERDE ? bandera : sprites[8 + f], "pendon");
export const avatar = (f: Faccion, invertir = false) => retratoDe(f === VERDE ? jefeGoblin : sprites[10 + f], invertir);
/** Un dibujo por bando de cada edificio: astral y umbral. La carpeta es su id. */
const modelos = Object.fromEntries(await Promise.all(IDS_EDIFICIOS.map(async (id) => {
  const [astral, umbral]: { default: string }[] = await Promise.all([import(`../arte/pixel/${id}/astral.png`), import(`../arte/pixel/${id}/umbral.png`)]);
  const pintar = async (url: string) => {
    const img = await imagen(url);
    return recorte(img, 0, 0, img.naturalWidth, img.naturalHeight);
  };
  return [id, [await pintar(astral.default), await pintar(umbral.default)]];
}))) as Record<IdEdificio, [HTMLCanvasElement, HTMLCanvasElement]>;
const campamentos = [
  recorte(signos, 308, 931, 314, 307), recorte(signos, 15, 927, 275, 303),
  recorte(obras, 29, 660, 474, 330),
  recorte(signos, 627, 930, 310, 308), recorte(signos, 942, 948, 306, 277),
];
const puente = recorte(obras, 526, 344, 485, 263);
const solar = recorte(obras, 544, 684, 450, 289);
const obra = recorte(obras, 1040, 658, 445, 329);

export function mapa(zona: IdZona) {
  const c = escenas[zona].fondo;
  c.className = "paisaje";
  c.setAttribute("aria-hidden", "true");
  return c;
}

/** El mismo edificio roto: sin color, con la parte de arriba caida y escombros al pie. Siempre igual para cada uno. */
const rotos = new Map<string, HTMLCanvasElement>();
function roto(tipo: IdEdificio, bando: Bando): HTMLCanvasElement {
  const clave = `${tipo}/${bando}`;
  if (!rotos.has(clave)) {
    const entero = modelos[tipo][bando];
    const { width: w, height: alto } = entero;
    const c = lienzo(w, alto);
    const g = c.getContext("2d")!;
    const azar = crearAzar(tipo, "ruina");
    g.drawImage(entero, 0, 0);
    // El borde roto baja y sube en escalones, como el resto del arte.
    g.globalCompositeOperation = "destination-out";
    const paso = Math.max(2, Math.round(w / 26));
    let corte = 0.3;
    for (let x = 0; x < w; x += paso) {
      corte = Math.min(0.56, Math.max(0.16, corte + (azar() - 0.5) * 0.2));
      g.fillRect(x, 0, paso, Math.round((alto * corte) / paso) * paso);
    }
    for (let i = 0; i < 9; i++) g.fillRect(Math.round((azar() * w) / paso) * paso, Math.round(((0.4 + azar() * 0.35) * alto) / paso) * paso, paso * (1 + Math.floor(azar() * 2)), paso);
    // Gris y oscuro, sin tocar lo que quedo transparente. No usa filter, que Safari no tiene en el lienzo.
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = "#4a474088";
    g.fillRect(0, 0, w, alto);
    g.globalCompositeOperation = "source-over";
    for (let i = 0; i < 26; i++) {
      const lado = paso * (1 + Math.floor(azar() * 2));
      const x = w * (0.12 + azar() * 0.76), y = alto * (0.74 + azar() * 0.18);
      g.fillStyle = "#24211d";
      g.fillRect(x - 1, y - 1, lado + 2, lado + 2);
      g.fillStyle = ["#8d8779", "#6c675c", "#a39c8b", "#59442f"][Math.floor(azar() * 4)];
      g.fillRect(x, y, lado, lado);
    }
    rotos.set(clave, c);
  }
  return rotos.get(clave)!;
}

export const miniatura = (tipo: IdEdificio, bando: Bando) => copia(modelos[tipo][bando], "miniatura");
function figura(zona: IdZona, l: Lugar, k: number) {
  if (l.edificio) return modelos[l.edificio.tipo][influye(l)];
  if (l.ruina && !l.obra) return roto(l.ruina.tipo, influye({ ...l, edificio: l.ruina }));
  return esPaso(zona, k) ? puente : l.duenio === VERDE ? campamentos[k] : l.obra ? obra : solar;
}
export function sitio(zona: IdZona, l: Lugar, k: number) {
  return copia(figura(zona, l, k), "edificio");
}

/** Una region como quedo al terminar el mundo, en una sola imagen para el libro. */
export function panoramaFinal(zona: IdZona, lugares: Lugar[]): string {
  const c = lienzo(1000, 618);
  const g = c.getContext("2d")!;
  g.drawImage(escenas[zona].fondo, 0, 0, c.width, c.height);
  // De arriba hacia abajo, para que los de adelante tapen a los de atras.
  const orden = lugares.map((l, k) => ({ l, k, donde: escenas[zona].lugares[k] })).sort((a, b) => a.donde[1] - b.donde[1]);
  for (const { l, k, donde: [x, y] } of orden) {
    const pieza = figura(zona, l, k);
    const paso = esPaso(zona, k);
    const [w, h] = [c.width * (paso ? 0.32 : 0.23), c.height * (paso ? 0.27 : 0.27)];
    const escala = Math.min(w / pieza.width, h / pieza.height);
    const [ancho, alto] = paso ? [w, h] : [pieza.width * escala, pieza.height * escala];
    g.drawImage(pieza, (x * c.width) / 100 - ancho / 2, (y * c.height) / 100 - alto / 2, ancho, alto);
  }
  return c.toDataURL("image/jpeg", 0.84);
}

// Encuadre de la ficha con el paisaje de la región y el edificio seleccionado.
export function postal(zona: IdZona, l: Lugar, k: number) {
  const c = lienzo(524, 244);
  c.className = "postal";
  c.setAttribute("aria-hidden", "true");
  const g = c.getContext("2d")!;
  const { fondo: m, lugares } = escenas[zona];
  const paso = esPaso(zona, k);
  const pieza = figura(zona, l, k);
  const ancho = m.naturalWidth * (paso ? .49 : .43);
  const alto = ancho * c.height / c.width;
  const [x, y] = lugares[k];
  const inicio = (centro: number, total: number, largo: number) =>
    Math.max(0, Math.min(total - largo, centro * total / 100 - largo / 2));
  g.drawImage(m, inicio(x, m.naturalWidth, ancho), inicio(y, m.naturalHeight, alto), ancho, alto, 0, 0, c.width, c.height);
  const w = Math.min(453, 232 * pieza.width / pieza.height);
  g.shadowColor = "#160c09ba";
  g.shadowBlur = 7;
  g.shadowOffsetY = 5;
  g.drawImage(pieza, (524 - w) / 2, 5, w, w * pieza.height / pieza.width);
  return c;
}
