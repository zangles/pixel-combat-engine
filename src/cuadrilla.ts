/** Reparte las pruebas de la IA entre varios Workers. Si el navegador no los permite, las juega de a una en la pagina. */
import { jugarPrueba, type Tanda } from "./encuentro.ts";
import type { Encargo } from "./obrero.ts";

/** Codigo de obrero.ts ya empaquetado. Lo completa build.mjs, para que todo quede en un solo archivo. */
declare const OBRERO: string;

type Pendiente = { encargo: Encargo; tanda: Tanda; listo: (puntos: number) => void };
let obreros: Worker[] | null = null;
let libres: Worker[] = [];
let cola: Pendiente[] = [];
const encurso = new Map<Worker, Pendiente>();
let tandas = 0;

/** false cuando el navegador no los permite. */
export const hayObreros = (): boolean => obreros === null || obreros.length > 0;

function contratar(): Worker[] {
  if (obreros) return obreros;
  try {
    const url = URL.createObjectURL(new Blob([OBRERO], { type: "text/javascript" }));
    obreros = Array.from({ length: Math.min(8, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, () => {
      const w = new Worker(url);
      w.onmessage = ({ data }) => {
        encurso.get(w)!.listo(data);
        encurso.delete(w);
        libres.push(w);
        repartir();
      };
      w.onerror = (e) => {
        e.preventDefault();
        despedir();
      };
      return w;
    });
  } catch {
    obreros = [];
  }
  libres = [...obreros];
  return obreros;
}

/** Los Workers no andan: lo que tenian sigue en la pagina. */
function despedir(): void {
  for (const w of obreros ?? []) w.terminate();
  obreros = libres = [];
  cola = [...encurso.values(), ...cola];
  encurso.clear();
  repartir();
}

let enPagina = false;
function repartir(): void {
  if (hayObreros()) {
    while (libres.length && cola.length) {
      const w = libres.pop()!;
      const p = cola.shift()!;
      encurso.set(w, p);
      w.postMessage(p.encargo);
    }
    return;
  }
  if (enPagina || !cola.length) return;
  enPagina = true;
  // De a una, para que la pagina se siga dibujando.
  setTimeout(() => {
    const { tanda, encargo, listo } = cola.shift()!;
    enPagina = false;
    listo(jugarPrueba(tanda, encargo.prueba));
    repartir();
  });
}

/** Completa lo que pida la IA y devuelve su decision. El resultado no depende de cuantos obreros haya. */
export async function repartirPruebas<T>(proceso: Generator<Tanda, T, number[]>): Promise<T> {
  contratar();
  let paso = proceso.next();
  while (!paso.done) {
    const tanda = paso.value;
    const { terreno: { casillas, alturas }, mejoras } = tanda;
    const numero = tandas++;
    const puntos = tanda.pruebas.map((prueba) => new Promise<number>((listo) => {
      cola.push({ encargo: { tanda: numero, casillas, alturas, mejoras, prueba }, tanda, listo });
    }));
    repartir();
    paso = proceso.next(await Promise.all(puntos));
  }
  return paso.value;
}
