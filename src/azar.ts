/** Azar con semilla: la misma semilla da siempre la misma secuencia, en cualquier navegador. */
export type Azar = () => number;
export type EstadoAzar = readonly [number, number, number, number];
export type AzarConEstado = Azar & {
  snapshot(): EstadoAzar;
  restore(estado: EstadoAzar): void;
};

/** `rama` separa secuencias: con la misma semilla, cada paso tira de la suya y no altera a las demas. */
export function crearAzar(semilla: string, rama = ""): AzarConEstado {
  // Mezcla del texto (xmur3) para el estado inicial y sfc32 para la secuencia. Solo aritmetica entera.
  const texto = `${semilla}|${rama}`;
  let h = 1779033703 ^ texto.length;
  for (let i = 0; i < texto.length; i++) {
    h = Math.imul(h ^ texto.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  const parte = () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
  let [a, b, c, d] = [parte(), parte(), parte(), parte()];
  const siguiente = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  siguiente.snapshot = (): EstadoAzar => [a, b, c, d];
  siguiente.restore = (estado: EstadoAzar) => { [a, b, c, d] = estado; };
  return siguiente;
}

export const semillaNueva = (): string => String(Math.floor(Math.random() * 1_000_000));

/** Se usa en lugar de Math.hypot, cuyo ultimo decimal puede variar entre navegadores y arruinar una repeticion. */
export const largo = (x: number, y: number): number => Math.sqrt(x * x + y * y);
