/**
 * Edificios que modifican el mapa ya generado. Puro.
 * Para configurar: EDIFICIOS dice que efectos tiene cada uno. No hace falta tocar nada mas de este archivo.
 * Cada edificio usa su propia rama de azar: agregar o quitar uno no mueve a los demas ni al mapa de base.
 */
import { crearAzar, largo, type Azar } from "./azar.ts";
import { calcularFlujo } from "./rutas.ts";
import { ALTURA_MAXIMA, BOSQUE, CASILLA, PUENTE, RIO, SUELO, Terreno, type Puente, type TipoTerreno } from "./terreno.ts";
import { CABALLERIA } from "./tipos.ts";

export const NIVEL_MAXIMO = 3;
/** Un valor fijo, o uno por cada nivel del edificio. */
type PorNivel = number | [nivel1: number, nivel2: number, nivel3: number];
/**
 * Donde se ubica, visto desde su duenio: su sector de despliegue, justo delante, el centro del mapa, su mitad,
 * o cualquier lugar.
 */
type Donde = "sector" | "frente" | "centro" | "mitad" | "mapa";

/** Radios, largos y anchos, en casillas. Alturas, en niveles respecto del suelo del lugar. */
export type Efecto =
  | { tipo: "elevar"; altura: PorNivel; radio: PorNivel; donde: Donde } // loma con laderas
  | { tipo: "hundir"; altura: PorNivel; radio: PorNivel; donde: Donde; escarpado?: boolean } // pozo; escarpado = sin laderas
  | { tipo: "muro"; altura: PorNivel; largo: PorNivel; puertas: PorNivel; donde: Donde } // pared a lo ancho del avance
  | { tipo: "obstaculos"; altura: PorNivel; cantidad: PorNivel; radio: PorNivel; donde: Donde } // casillas sueltas elevadas
  | { tipo: "cubrir"; con: TipoTerreno; radio: PorNivel; donde: Donde } // cambia el tipo de terreno
  | { tipo: "talar"; porcentaje: PorNivel; donde: Donde } // quita arboles de su mitad, desde el edificio hacia afuera
  | { tipo: "camino"; ancho: PorNivel } // de un sector al otro, seco y sin arboles
  | { tipo: "puente"; ancho: PorNivel }; // cruce seco sobre el rio

export interface Edificio {
  nombre: string;
  descripcion: string;
  efectos: Efecto[];
}

/** Valores provisorios, para probar cada efecto. */
export const EDIFICIOS = {
  puente: { nombre: "Puente", descripcion: "Abre un cruce seco sobre el río", efectos: [{ tipo: "puente", ancho: [3, 4, 6] }] },
  torre: { nombre: "Torre", descripcion: "Una altura en tu sector", efectos: [{ tipo: "elevar", altura: [2, 3, 4], radio: [1, 1.5, 2], donde: "sector" }] },
  fortaleza: {
    nombre: "Fortaleza",
    descripcion: "Loma amplia con un muro delante",
    efectos: [
      { tipo: "elevar", altura: [1, 2, 2], radio: [3, 4, 5], donde: "sector" },
      { tipo: "muro", altura: 3, largo: [6, 8, 10], puertas: 1, donde: "frente" },
    ],
  },
  aserradero: { nombre: "Aserradero", descripcion: "Tala parte del bosque de tu mitad", efectos: [{ tipo: "talar", porcentaje: [30, 60, 90], donde: "mitad" }] },
  granja: { nombre: "Granja", descripcion: "Despeja un campo delante de tu sector", efectos: [{ tipo: "cubrir", con: SUELO, radio: [3, 5, 7], donde: "frente" }] },
  muralla: { nombre: "Muralla", descripcion: "Pared con puertas delante de tu sector", efectos: [{ tipo: "muro", altura: 3, largo: [10, 15, 20], puertas: [1, 2, 2], donde: "frente" }] },
  mina: { nombre: "Mina", descripcion: "Pozo de bordes escarpados", efectos: [{ tipo: "hundir", altura: 3, radio: [2, 3, 4], donde: "frente", escarpado: true }] },
  cementerio: { nombre: "Cementerio", descripcion: "Obstáculos dispersos", efectos: [{ tipo: "obstaculos", altura: 3, cantidad: [6, 10, 16], radio: [4, 5, 6], donde: "frente" }] },
  mercado: { nombre: "Mercado", descripcion: "Camino despejado hasta el otro lado", efectos: [{ tipo: "camino", ancho: [1, 2, 3] }] },
} satisfies Record<string, Edificio>;

export type IdEdificio = keyof typeof EDIFICIOS;
/** Nivel de cada edificio para el bando azul y el rojo; 0 = no lo tiene. */
export type Construido = Partial<Record<IdEdificio, [azul: number, rojo: number]>>;

const ZONA_DE: Record<Donde, [number, number]> = { sector: [0.05, 0.2], frente: [0.28, 0.42], centro: [0.42, 0.58], mitad: [0.05, 0.45], mapa: [0.05, 0.95] };
/** Primero el relieve y al final los pasos, para que nada tape un puente ni un camino. */
const ORDEN: Efecto["tipo"][] = ["elevar", "hundir", "muro", "obstaculos", "cubrir", "talar", "camino", "puente"];
const INTENTOS = 12;

interface Lugar {
  c: number;
  f: number;
}

const cada = (t: Terreno, ver: (i: number, c: number, f: number) => void) => {
  for (let f = 0; f < t.filas; f++) for (let c = 0; c < t.columnas; c++) ver(f * t.columnas + c, c, f);
};
const poner = (t: Terreno, i: number, altura: number) => (t.alturas[i] = Math.max(0, Math.min(ALTURA_MAXIMA, altura)));
const enNivel = (v: PorNivel, nivel: number) => (typeof v === "number" ? v : v[nivel - 1]);

// Comprobar la franja completa antes de tocar las casillas. El edificio no
// puede recortar un bosque, unirse a otro puente ni ocupar un paso de tierra.
function evaluarCruce(t: Terreno, y: number, ancho: number) {
  if (y < 0 || y + ancho > t.filas) return null;
  const tramos = t.cauces(y, ancho);
  if (!tramos.length) return null;
  let costo = 0;
  let ultimo = -2;
  for (const p of tramos.sort((a, b) => a.x - b.x)) {
    if (p.ancho !== ancho || p.x <= ultimo + 1) return null;
    ultimo = p.x + p.largo - 1;
    const centro = p.x + p.largo / 2;
    const altura = t.alturas[y * t.columnas + Math.floor(centro)];
    let tierra = 0;
    for (let f = y; f < y + ancho; f++) {
      for (let c = Math.max(0, p.x - 1); c <= Math.min(ultimo + 1, t.columnas - 1); c++) {
        const i = f * t.columnas + c;
        if (t.casillas[i] === PUENTE) return null;
        if (c < p.x || c > ultimo) continue;
        if (t.casillas[i] === SUELO) tierra++;
        else if (t.casillas[i] !== RIO) return null;
        if (t.alturas[i] !== altura) costo += 2;
      }
    }
    // Preferir cauces rectos con la entrada y la salida del agua centradas.
    costo += tierra / ancho;
    for (const f of [y - 1, y + ancho, y + ancho + 1]) {
      let agua = 0, suma = 0;
      for (let c = p.x; c <= ultimo; c++) {
        const tipo = t.casillas[f * t.columnas + c];
        if (tipo === PUENTE && f !== y + ancho + 1) return null;
        if (tipo === RIO) {
          agua++;
          suma += c + .5;
        }
      }
      if (!agua) {
        costo += f === y + ancho ? t.filas * 2 : 6;
        continue;
      }
      const desvio = Math.abs(suma / agua - centro);
      const margen = agua / 2 - desvio;
      costo += desvio + 3 * Math.max(0, Math.min(1, p.largo / 2) - margen);
    }
  }
  return { tramos, costo };
}

// Un mismo emplazamiento para las ampliaciones del edificio. Si no cabe
// el nivel mayor, todavía se puede construir un nivel menor en ese río.
function emplazarPuente(t: Terreno, anchos: PorNivel, nivel: number, f0: number) {
  if (!t.casillas.includes(RIO)) return null;
  const medidas = typeof anchos === "number" ? [anchos] : anchos;
  const ancho = enNivel(anchos, nivel);
  let mejor: Puente[] = [];
  let minimo = Infinity;
  for (let fila = 0; fila < t.filas; fila++) {
    let costo = Math.abs(fila - f0);
    let elegido: Puente[] = [];
    let peor = 0;
    for (const n of medidas) {
      const sitio = evaluarCruce(t, fila - Math.floor(n / 2), n);
      if (sitio && n === ancho) elegido = sitio.tramos;
      if (sitio) peor = Math.max(peor, sitio.costo);
      else costo += t.filas * 2;
    }
    costo += 1.5 * peor;
    if (elegido.length && costo < minimo) {
      mejor = elegido;
      minimo = costo;
    }
  }
  if (!mejor.length) return null;
  for (const p of mejor) {
    for (let f = p.y; f < p.y + p.ancho; f++) {
      const inicio = f * t.columnas + p.x;
      t.casillas.fill(PUENTE, inicio, inicio + p.largo);
    }
  }
  const p = mejor[0];
  return { c: p.x + p.largo / 2, f: p.y + p.ancho / 2 };
}

/** Aplica un efecto sobre `t`. Devuelve donde quedo, o null si en este mapa no tiene sobre que actuar. */
function aplicar(t: Terreno, e: Efecto, nivel: number, rojo: boolean, azar: Azar): Lugar | null {
  // El lugar se sortea antes que nada, asi subir de nivel agranda el edificio sin mudarlo.
  const sorteoC = azar();
  const sorteoF = azar();
  const [desde, hasta] = ZONA_DE["donde" in e ? e.donde : "centro"];
  const fraccion = desde + sorteoC * (hasta - desde);
  const c0 = (rojo ? 1 - fraccion : fraccion) * t.columnas;
  const f0 = (0.15 + sorteoF * 0.7) * t.filas;
  const aca = Math.floor(f0) * t.columnas + Math.floor(c0);
  const suelo = t.alturas[aca];
  const lugar = { c: c0, f: f0 };
  const lejos = (c: number, f: number) => largo(c + 0.5 - c0, f + 0.5 - f0);
  const antes = t.casillas.join("") + t.alturas.join("");

  switch (e.tipo) {
    case "elevar": {
      const cima = Math.min(ALTURA_MAXIMA, suelo + enNivel(e.altura, nivel));
      const radio = enNivel(e.radio, nivel);
      cada(t, (i, c, f) => {
        if (t.casillas[i] !== RIO) poner(t, i, Math.max(t.alturas[i], cima - Math.ceil(Math.max(0, lejos(c, f) - radio))));
      });
      break;
    }
    case "hundir": {
      const fondo = suelo - enNivel(e.altura, nivel);
      const radio = enNivel(e.radio, nivel);
      cada(t, (i, c, f) => {
        const d = Math.max(0, lejos(c, f) - radio);
        if (e.escarpado) {
          // En un llano no se puede bajar de 0, asi que el pozo se marca con el borde que lo rodea.
          if (d === 0) poner(t, i, fondo);
          else if (fondo < 0 && d <= 1) poner(t, i, suelo - fondo);
        } else poner(t, i, Math.min(t.alturas[i], fondo + Math.ceil(d)));
      });
      break;
    }
    case "muro": {
      const medio = enNivel(e.largo, nivel) / 2;
      const puertas = enNivel(e.puertas, nivel);
      const c = Math.floor(c0);
      for (let f = 0; f < t.filas; f++) {
        const k = (f + 0.5 - f0 + medio) / (medio * 2); // 0 a 1 a lo largo del muro
        if (k < 0 || k > 1) continue;
        const enPuerta = Array.from({ length: puertas }, (_, p) => (p + 1) / (puertas + 1)).some((p) => Math.abs(k - p) * medio * 2 < 1.5);
        const i = f * t.columnas + c;
        if (!enPuerta && t.casillas[i] !== RIO) poner(t, i, t.alturas[i] + enNivel(e.altura, nivel));
      }
      break;
    }
    case "obstaculos": {
      const radio = enNivel(e.radio, nivel);
      for (let k = enNivel(e.cantidad, nivel); k > 0; k--) {
        const c = Math.floor(c0 + (azar() * 2 - 1) * radio);
        const f = Math.floor(f0 + (azar() * 2 - 1) * radio);
        const i = f * t.columnas + c;
        if (c < 0 || f < 0 || c >= t.columnas || f >= t.filas || t.casillas[i] === RIO) continue;
        poner(t, i, suelo + enNivel(e.altura, nivel));
      }
      break;
    }
    case "cubrir":
      cada(t, (i, c, f) => {
        if (lejos(c, f) <= enNivel(e.radio, nivel) && t.casillas[i] !== RIO && t.casillas[i] !== PUENTE) t.casillas[i] = e.con;
      });
      break;
    case "talar": {
      const arboles: [number, number][] = [];
      cada(t, (i, c, f) => {
        if (t.casillas[i] === BOSQUE && c < t.columnas / 2 !== rojo) arboles.push([lejos(c, f), i]);
      });
      arboles.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const [, i] of arboles.slice(0, Math.round((arboles.length * enNivel(e.porcentaje, nivel)) / 100))) t.casillas[i] = SUELO;
      break;
    }
    case "camino": {
      // El camino mas corto por el relieve, sin importar el agua ni los arboles, que despeja a su paso.
      const limpio = new Terreno(t.columnas * CASILLA, t.filas * CASILLA, undefined, t.alturas);
      const fila = (s: number) => Math.floor((0.2 + s * 0.6) * t.filas) * t.columnas;
      const meta = fila(sorteoC) + t.columnas - 5;
      const { siguiente } = calcularFlujo(limpio, CABALLERIA, new Map([[meta, 0]]));
      const radio = enNivel(e.ancho, nivel) / 2;
      let i = fila(sorteoF) + 4;
      for (let pasos = 0; pasos < t.casillas.length; pasos++) {
        const pc = i % t.columnas;
        const pf = Math.floor(i / t.columnas);
        cada(t, (j, c, f) => {
          if (t.casillas[j] !== PUENTE && Math.abs(c - pc) <= radio && Math.abs(f - pf) <= radio) t.casillas[j] = SUELO;
        });
        if (pc <= t.columnas / 2) [lugar.c, lugar.f] = [pc + 0.5, pf + 0.5];
        if (siguiente[i] === i) break;
        i = siguiente[i];
      }
      break;
    }
    case "puente":
      return emplazarPuente(t, e.ancho, nivel, f0);
  }
  return t.casillas.join("") + t.alturas.join("") === antes ? null : lugar;
}

/**
 * Suma los edificios a `t` y anota donde quedaron en `t.marcas`. Devuelve los que no pudieron hacer nada:
 * un puente sin rio, un aserradero sin arboles, o algo que en ningun lugar dejaba pasar a las tropas.
 */
export function construir(t: Terreno, construido: Construido, semilla: string, esJugable: (t: Terreno) => boolean): string[] {
  const sinEfecto = new Set<string>();
  const obras = (Object.keys(EDIFICIOS) as IdEdificio[]).flatMap((id) =>
    [0, 1].flatMap((bando) => {
      const nivel = construido[id]?.[bando] ?? 0;
      const { nombre, efectos }: Edificio = EDIFICIOS[id];
      return nivel > 0 ? efectos.map((e, k) => ({ e, nivel, bando, nombre, rama: `edificio/${id}/${bando}/${k}` })) : [];
    }),
  );
  obras.sort((a, b) => ORDEN.indexOf(a.e.tipo) - ORDEN.indexOf(b.e.tipo));
  const marcados = new Set<string>();
  for (const { e, nivel, bando, nombre, rama } of obras) {
    const { casillas, alturas } = t;
    const previas = [casillas.slice(), alturas.slice()];
    let lugar: Lugar | null = null;
    for (let k = 0; k < INTENTOS && !lugar; k++) {
      lugar = aplicar(t, e, nivel, bando === 1, crearAzar(semilla, `${rama}/${k}`));
      if (lugar && esJugable(t)) break;
      lugar = null;
      casillas.set(previas[0]);
      alturas.set(previas[1]);
    }
    const clave = `${nombre}/${bando}`;
    if (!lugar) sinEfecto.add(nombre);
    else if (!marcados.has(clave)) {
      marcados.add(clave);
      t.marcas.push({ nombre, bando: bando as 0 | 1, x: lugar.c * CASILLA, y: lugar.f * CASILLA });
    }
  }
  t.version++;
  return [...sinEfecto];
}
