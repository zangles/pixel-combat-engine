/**
 * Generacion de mapas por zona y semilla. Puro.
 * La zona es una receta: dice que rasgos hay y en que rango. La semilla decide cuantos, donde y con que forma.
 * Los pasos corren en orden y cada uno usa su propia rama de azar, asi que sumar uno no cambia lo que hacen los otros.
 */
import { crearAzar, largo, type Azar } from "./azar.ts";
import { construir, type Construido } from "./edificios.ts";
import { calcularFlujo } from "./rutas.ts";
import { ALTURA_MAXIMA, BOSQUE, CASILLA, PUENTE, RIO, Terreno } from "./terreno.ts";
import { CABALLERIA, INFANTERIA } from "./tipos.ts";

type Rango = [min: number, max: number];

export interface Receta {
  /** Altura del llano sobre el que se construye todo. */
  base: number;
  rio: Rango;
  /** Pasos secos sobre cada rio. Sin ninguno se puede vadear en cualquier punto, mas lento. */
  puente: Rango;
  /** Porcentaje del mapa. */
  bosque: Rango;
  colina: Rango;
  cima: Rango;
  hoyo: Rango;
  /** Paredes que cortan el mapa de lado a lado, con uno a tres pasos. */
  barranco: Rango;
}

export const ZONAS: Record<string, Receta> = {
  Albor: { base: 0, rio: [0, 0], puente: [1, 2], bosque: [0, 4], colina: [0, 2], cima: [1, 2], hoyo: [0, 0], barranco: [0, 0] },
  Fresneda: { base: 0, rio: [0, 0], puente: [1, 2], bosque: [22, 38], colina: [0, 2], cima: [1, 2], hoyo: [0, 0], barranco: [0, 0] },
  Valdepuente: { base: 0, rio: [1, 1], puente: [0, 2], bosque: [2, 9], colina: [1, 3], cima: [2, 3], hoyo: [0, 0], barranco: [0, 0] },
  "Risco Alto": { base: 0, rio: [0, 0], puente: [1, 2], bosque: [0, 5], colina: [3, 6], cima: [3, 5], hoyo: [0, 0], barranco: [1, 2] },
  Umbra: { base: 3, rio: [0, 0], puente: [1, 2], bosque: [0, 2], colina: [0, 1], cima: [4, 5], hoyo: [4, 7], barranco: [0, 1] },
};

/** Rasgos que se pueden exigir o prohibir por encima de lo que diga la zona. */
export const RASGOS = ["rio", "puente", "bosque", "colina", "hoyo", "barranco"] as const;
export type Rasgo = (typeof RASGOS)[number];
export type Exigencias = Partial<Record<Rasgo, boolean>>;
/** Que se pone al exigir un rasgo que la zona no tiene. */
const SI_SE_EXIGE: Record<Rasgo, Rango> = { rio: [1, 1], puente: [1, 2], bosque: [8, 18], colina: [1, 3], hoyo: [1, 3], barranco: [1, 1] };

export interface Pedido {
  zona: string;
  semilla: string;
  exigencias?: Exigencias;
  /** Copia la mitad izquierda sobre la derecha, para que ningun bando tenga mejor terreno. */
  simetrico?: boolean;
  /** Se aplican al final, sobre el mapa ya generado. */
  edificios?: Construido;
}

export function recetaDe({ zona, exigencias = {} }: Pick<Pedido, "zona" | "exigencias">): Receta {
  const receta: Receta = { ...ZONAS[zona] };
  for (const r of RASGOS) {
    const [min, max] = receta[r];
    if (exigencias[r] === false) receta[r] = [0, 0];
    else if (exigencias[r]) receta[r] = max > 0 ? [Math.max(1, min), max] : SI_SE_EXIGE[r];
  }
  return receta;
}

const entre = (azar: Azar, [min, max]: Rango) => min + azar() * (max - min);
const entero = (azar: Azar, [min, max]: Rango) => min + Math.floor(azar() * (max - min + 1));
const suavizar = (t: number) => t * t * (3 - 2 * t);

/** Ruido continuo de 0 a 1, con manchas de unas `escala` casillas. */
function ruido(azar: Azar, t: Terreno, escala: number): (c: number, f: number) => number {
  const ancho = Math.ceil(t.columnas / escala) + 2;
  const nudos = Array.from({ length: ancho * (Math.ceil(t.filas / escala) + 2) }, azar);
  return (c, f) => {
    const cx = Math.floor(c / escala);
    const cy = Math.floor(f / escala);
    const u = suavizar(c / escala - cx);
    const v = suavizar(f / escala - cy);
    const n = (x: number, y: number) => nudos[y * ancho + x];
    return (n(cx, cy) * (1 - u) + n(cx + 1, cy) * u) * (1 - v) + (n(cx, cy + 1) * (1 - u) + n(cx + 1, cy + 1) * u) * v;
  };
}

/** Linea que cruza el mapa de arriba abajo serpenteando. Devuelve su columna para cada fila. */
function trazo(azar: Azar, t: Terreno, zona: Rango, vaiven: number): number[] {
  const desde = entre(azar, zona) * t.columnas;
  const hasta = entre(azar, zona) * t.columnas;
  const curva = ruido(azar, t, 7);
  return Array.from({ length: t.filas }, (_, f) => {
    const k = f / (t.filas - 1);
    return desde + (hasta - desde) * k + (curva(0, f) - 0.5) * 2 * vaiven;
  });
}

/** Elige filas separadas entre si para abrir pasos. */
function filasSeparadas(azar: Azar, t: Terreno, cantidad: number, separacion: number): number[] {
  const elegidas: number[] = [];
  for (let intento = 0; elegidas.length < cantidad && intento < 60; intento++) {
    const f = 3 + azar() * (t.filas - 6);
    if (elegidas.every((o) => Math.abs(o - f) >= separacion)) elegidas.push(f);
  }
  return elegidas;
}

const cada = (t: Terreno, ver: (i: number, c: number, f: number) => void) => {
  for (let f = 0; f < t.filas; f++) for (let c = 0; c < t.columnas; c++) ver(f * t.columnas + c, c, f);
};

type Paso = (t: Terreno, receta: Receta, azar: Azar) => void;

/** Lomas u hoyos de borde irregular, con laderas que se pueden caminar. */
function bultos(t: Terreno, azar: Azar, cantidad: number, nivel: () => number, elevar: boolean): void {
  for (let k = 0; k < cantidad; k++) {
    const x = (0.08 + azar() * 0.84) * t.columnas;
    const y = azar() * t.filas;
    const cumbre = nivel();
    const radio = 1 + azar() * 3;
    const alargado = 0.65 + azar() * 0.7;
    const tendido = 1 + azar() * 0.9; // casillas de ladera por nivel
    const borde = ruido(azar, t, 5);
    cada(t, (i, c, f) => {
      const d = largo((c + 0.5 - x) * alargado, (f + 0.5 - y) / alargado) + (borde(c, f) - 0.5) * 3;
      const escalones = Math.ceil(Math.max(0, d - radio) / tendido);
      t.alturas[i] = elevar ? Math.max(t.alturas[i], cumbre - escalones) : Math.min(t.alturas[i], cumbre + escalones);
    });
  }
}

const PASOS: Record<string, Paso> = {
  base: (t, r) => t.alturas.fill(r.base),
  colinas: (t, r, azar) => bultos(t, azar, entero(azar, r.colina), () => entero(azar, r.cima), true),
  hoyos: (t, r, azar) => bultos(t, azar, entero(azar, r.hoyo), () => Math.max(0, r.base - 1 - entero(azar, [1, 2])), false),
  barrancos: (t, r, azar) => {
    const cantidad = entero(azar, r.barranco);
    for (let k = 0; k < cantidad; k++) {
      // Con dos, uno a cada lado del centro.
      const zona: Rango = cantidad === 1 ? [0.38, 0.62] : k === 0 ? [0.3, 0.42] : [0.58, 0.7];
      const linea = trazo(azar, t, zona, 3);
      const grosor = 1 + azar() * 1.2;
      const pasos = filasSeparadas(azar, t, entero(azar, [1, 3]), 7);
      // En una zona alta es una grieta; en una baja, una cresta.
      const nivel = r.base >= 3 ? 0 : ALTURA_MAXIMA;
      cada(t, (i, c, f) => {
        const cerca = Math.abs(c + 0.5 - linea[f]);
        const enPaso = pasos.some((p) => Math.abs(f + 0.5 - p) < 2);
        if (enPaso && cerca < grosor + 4) t.alturas[i] = r.base; // el paso y su acceso quedan a nivel
        else if (cerca < grosor) t.alturas[i] = nivel;
      });
    }
  },
  rios: (t, r, azar) => {
    const cantidad = entero(azar, r.rio);
    for (let k = 0; k < cantidad; k++) {
      const linea = trazo(azar, t, [0.33, 0.67], 5);
      const cauce = ruido(azar, t, 5);
      const enCauce = (c: number, f: number) => Math.abs(c + 0.5 - linea[f]) < 1.3 + cauce(1, f) * 1.6;
      const orilla: number[] = [];
      cada(t, (i, c, f) => {
        orilla[i] = Math.max(0, Math.abs(c + 0.5 - linea[f]) - 3);
        if (enCauce(c, f)) t.casillas[i] = RIO;
      });
      // El rio corre por lo bajo: las lomas cercanas bajan hasta la orilla.
      cada(t, (i) => (t.alturas[i] = Math.min(t.alturas[i], Math.ceil(orilla[i]))));
    }
    if (!cantidad) return;
    for (const p of filasSeparadas(azar, t, entero(azar, r.puente), 8)) {
      cada(t, (i, _c, f) => {
        if (t.casillas[i] === RIO && Math.abs(f + 0.5 - p) < 1.6) t.casillas[i] = PUENTE;
      });
    }
    t.rectificarPuentes(true);
  },
  bosques: (t, r, azar) => {
    const cuantas = Math.round((entre(azar, r.bosque) / 100) * t.casillas.length);
    const manchas = ruido(azar, t, 6);
    const detalle = ruido(azar, t, 2.5);
    const libres: [number, number][] = [];
    cada(t, (i, c, f) => {
      // Lejos del agua, para no tapar los puentes ni las orillas.
      let agua = false;
      for (let v = -2; v <= 2; v++) if (c + v >= 0 && c + v < t.columnas && t.casillas[i + v] === RIO) agua = true;
      if (!agua) libres.push([manchas(c, f) * 0.75 + detalle(c, f) * 0.25, i]);
    });
    libres.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [, i] of libres.slice(0, cuantas)) {
      if (t.casillas[i] !== PUENTE) t.casillas[i] = BOSQUE;
    }
  },
};

/**
 * Infanteria y caballeria pueden ir de un sector al otro, y casi no quedan rincones sin salida donde desplegar.
 * `sector`: fraccion del ancho donde se despliega cada bando.
 */
export function esJugable(t: Terreno, sector = 0.25): boolean {
  const limite = t.columnas * sector;
  return ([INFANTERIA, CABALLERIA] as const).every((tipo) => {
    // Se parte de varias casillas por si la primera cae en un rincon.
    return [0.5, 0.25, 0.75].some((y) => {
      const meta = Math.floor(t.filas * y) * t.columnas + Math.floor(limite / 2);
      const { costo } = calcularFlujo(t, tipo, new Map([[meta, 0]]));
      const llegan = [0, 0];
      const total = [0, 0];
      cada(t, (i, c) => {
        const lado = c < limite ? 0 : c >= t.columnas - limite ? 1 : -1;
        if (lado < 0) return;
        total[lado]++;
        if (costo[i] < Infinity) llegan[lado]++;
      });
      return llegan.every((n, k) => n >= total[k] * 0.9);
    });
  });
}

/** Genera el mapa y le suma los edificios. `sinEfecto`: los que en este mapa no cambiaron nada. */
export function generarConEdificios(ancho: number, alto: number, pedido: Pedido): { terreno: Terreno; sinEfecto: string[] } {
  const terreno = generarBase(ancho, alto, pedido);
  return { terreno, sinEfecto: construir(terreno, pedido.edificios ?? {}, pedido.semilla, esJugable) };
}

export const generar = (ancho: number, alto: number, pedido: Pedido): Terreno => generarConEdificios(ancho, alto, pedido).terreno;

function generarBase(ancho: number, alto: number, pedido: Pedido): Terreno {
  const receta = recetaDe(pedido);
  const INTENTOS = 30;
  for (let k = 0; ; k++) {
    const t = new Terreno(ancho, alto);
    // Si un intento no es jugable se prueba con otra rama. El que sale depende solo de la semilla.
    for (const [nombre, paso] of Object.entries(PASOS)) paso(t, receta, crearAzar(pedido.semilla, `${pedido.zona}/${nombre}/${k}`));
    if (pedido.simetrico) {
      cada(t, (i, c, f) => {
        const espejo = f * t.columnas + (t.columnas - 1 - c);
        if (c < t.columnas / 2) {
          t.casillas[espejo] = t.casillas[i];
          t.alturas[espejo] = t.alturas[i];
        }
      });
    }
    t.rectificarPuentes(true);
    if (esJugable(t)) return t;
    if (k === INTENTOS) {
      // Ultimo recurso: limar los desniveles hasta que se pueda pasar.
      for (let h = ALTURA_MAXIMA - 1; h >= 0 && !esJugable(t); h--) t.alturas.forEach((a, i) => (t.alturas[i] = Math.min(a, h)));
      return t;
    }
  }
}
