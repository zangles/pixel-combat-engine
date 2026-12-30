/**
 * Los planes que se le ocurren a la IA para un mapa. Cada jugada parte de algo que leyo en el terreno y usa solo las
 * ordenes que tiene desbloqueadas; si le falta la que le da sentido, no la propone. Puro.
 */
import type { IdComportamiento } from "./comportamientos.ts";
import { COSTOS, disponible, ubicar } from "./despliegue.ts";
import type { Flanco, Lectura, Lugar } from "./lectura.ts";
import { nivelOrden, type Modificador } from "./modificadores.ts";
import { ARQUERO as A, AZUL, CABALLERIA as C, CONFIG, INFANTERIA as I, MAGO as M, type Bloque, type Tipo, type Tramo } from "./motor.ts";
import { regiones } from "./rutas.ts";
import type { Terreno } from "./terreno.ts";

export interface Plan { nombre: string; azules: Bloque[] }
interface Fila { tipo: Tipo; x: number; y: number; hace?: IdComportamiento; por?: Lugar[]; modo?: Tramo["modo"] }

const BORDE = { x: 8, y: 16 };
const dentro = ({ x, y }: Lugar): Lugar => ({
  x: Math.min(CONFIG.ancho - BORDE.x, Math.max(BORDE.x, x)),
  y: Math.min(CONFIG.alto - BORDE.y, Math.max(BORDE.y, y)),
});

export function proponerJugadas(t: Terreno, { pasos, alturas, flancos }: Lectura, mejoras: Modificador[]): Plan[] {
  const puntos = nivelOrden(mejoras, "ruta");
  const marcha = nivelOrden(mejoras, "marcha") > 0;
  const guardia = nivelOrden(mejoras, "guardia") > 0;
  const caceria: IdComportamiento = nivelOrden(mejoras, "caceria") > 0 ? "caceria" : "asalto";
  const zonas = new Map<Tipo, Int32Array>();
  const conectados = (tipo: Tipo, a: Lugar, b: Lugar) => {
    if (!zonas.has(tipo)) zonas.set(tipo, regiones(t, tipo));
    const region = zonas.get(tipo)!;
    return region[t.indice(a.x, a.y)] === region[t.indice(b.x, b.y)];
  };
  const planes: Plan[] = [];

  /** Suma el plan si entra en el sector, gasta los PR y todos llegan a donde los mandan. */
  function sumar(nombre: string, filas: Fila[]): void {
    const azules: Bloque[] = [];
    for (const { tipo, x, y, hace = "asalto", por = [], modo = "marchar" } of filas) {
      if (por.length > puntos) return;
      const b: Bloque = { tipo, soldados: CONFIG.soldadosPorBloque[tipo], x, y, comportamiento: hace };
      if (!ubicar(azules, AZUL, b, x, y, CONFIG, COSTOS)) return;
      const ruta = por.map((p): Tramo => ({ ...p, modo: marcha ? modo : "pelear" }));
      if (![...ruta, { x: CONFIG.ancho * 0.875, y: CONFIG.alto / 2 }].every((p) => conectados(tipo, b, p))) return;
      if (ruta.length) b.ruta = ruta;
    }
    if (disponible(azules, COSTOS) < Math.min(...COSTOS)) planes.push({ nombre, azules });
  }

  /** La caballeria da la vuelta por un borde. Con un solo punto alcanza para abrirse, y despues busca su presa. */
  const vuelta = ({ medio, fondo }: Flanco): Lugar[] => (puntos > 1 ? [medio, fondo] : [medio]);
  if (puntos) for (const f of flancos) {
    const y = f.lado === "norte" ? 8 : CONFIG.alto - 8;
    const jinetes: Fila[] = [{ tipo: C, x: 44, y, hace: caceria, por: vuelta(f) }, { tipo: C, x: 32, y, hace: caceria, por: vuelta(f) }];
    const s = f.lado === "norte" ? 1 : -1; // el grueso se corre hacia el otro borde
    sumar("Golpe a la retaguardia", [...jinetes, { tipo: I, x: 43.6, y: 56 - 14 * s }, { tipo: I, x: 43.6, y: 56 + 13.2 * s }, { tipo: I, x: 43.6, y: 56 + 40 * s }, { tipo: A, x: 26.8, y: 56 }]);
    sumar("Golpe a la retaguardia", [jinetes[0], { tipo: I, x: 43.6, y: 42 }, { tipo: I, x: 43.6, y: 70 }, { tipo: M, x: 30, y: 56 }]);
    if (guardia) {
      sumar("Yunque y martillo", [jinetes[0], { tipo: I, x: 43.6, y: 42, hace: "guardia" }, { tipo: I, x: 43.6, y: 70, hace: "guardia" }, { tipo: A, x: 26.8, y: 42, hace: "guardia" }, { tipo: A, x: 26.8, y: 70, hace: "guardia" }]);
    }
  }
  if (puntos && flancos.length > 1) {
    const [a, b] = flancos.map((f): Fila => ({ tipo: C, x: 44, y: f.lado === "norte" ? 8 : CONFIG.alto - 8, hace: caceria, por: vuelta(f) }));
    sumar("Pinza de caballería", [a, b, { tipo: I, x: 43.6, y: 28.8 }, { tipo: I, x: 43.6, y: 56 }, { tipo: I, x: 43.6, y: 83.2 }, { tipo: A, x: 26.8, y: 56 }]);
  }

  if (puntos && guardia) for (const p of pasos) {
    // De este lado del paso: la infanteria lo cierra y los tiradores alcanzan la salida.
    if (p.x < 66 || p.x > 130) continue;
    const linea = p.x - 12;
    const cerrar = (tipo: Tipo, x: number, dy: number): Fila => {
      const por = dentro({ x: linea - x, y: p.y + dy });
      return { tipo, x: x ? 27 : 43.6, y: por.y, hace: "guardia", por: [por] };
    };
    sumar("Cerrar el paso", [cerrar(I, 0, -14), cerrar(I, 0, 14), cerrar(M, 13, 0), cerrar(A, 15, 24)]);
    sumar("Cerrar el paso", [cerrar(I, 0, 0), cerrar(I, 0, 27), cerrar(A, 14, -14), cerrar(A, 14, 14), cerrar(A, 24, 0)]);
  }
  // Cada columna cruza por un paso distinto, asi no se atascan todos en el mismo.
  if (puntos && pasos.length > 1) {
    const [p, q] = [...pasos].sort((a, b) => a.y - b.y);
    const cruzar = (tipo: Tipo, x: number, donde: Lugar, dy = 0): Fila => ({ tipo, x, y: dentro({ x, y: donde.y + dy }).y, por: [dentro({ x: donde.x, y: donde.y })], modo: "pelear" });
    sumar("Avance en dos columnas", [cruzar(I, 43.6, p), cruzar(I, 43.6, q), cruzar(M, 28, p), cruzar(A, 28, q)]);
    sumar("Avance en dos columnas", [cruzar(I, 43.6, p), cruzar(I, 43.6, q), cruzar(I, 30, q, 20), cruzar(C, 30, p), cruzar(C, 30, p, 20), cruzar(A, 14, q)]);
  }

  if (guardia) for (const a of alturas) {
    // Si la altura esta en el sector propio se despliega ahi; si no, hay que ir.
    const cerca = a.x <= 36;
    if (!cerca && !puntos) continue;
    const tomar = (tipo: Tipo, dx: number, dy: number): Fila => {
      const p = dentro({ x: a.x + dx, y: a.y + dy });
      return { tipo, x: cerca ? p.x : tipo === I ? 43.6 : 27 + dx / 2, y: p.y, hace: "guardia", por: cerca ? [] : [p] };
    };
    sumar("Tomar la altura", [tomar(A, 0, 0), tomar(A, 0, 27), tomar(A, 0, -27), tomar(I, 14, -14), tomar(I, 14, 14)]);
    sumar("Tomar la altura", [tomar(M, 0, 0), tomar(A, -2, a.y > 56 ? -24 : 24), tomar(I, 14, -14), tomar(I, 14, 14)]);
  }
  return planes;
}

