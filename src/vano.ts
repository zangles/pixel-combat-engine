import { RIO, type Puente, type Terreno } from "./terreno.ts";

// Medidas del puente de figuras.png. Los dos pilares y el arco comparten
// la misma escala, aun cuando el río salga por un extremo del tablero.
export const PIEDRA = { eje: 155, luz: 114, corte: 87, alto: 109 };

export function abertura(t: Terreno, p: Puente) {
  const sur = p.y + p.ancho;
  const libres = new Uint8Array(p.largo).fill(1);
  const margen = Math.min(.36, p.largo * .1);
  const radio = PIEDRA.eje / PIEDRA.luz;
  const maximo = Math.min(2.55, (p.largo / 2 + margen) / radio);
  let mejor: { centro: number; ancho: number; profundidad: number } | null = null;
  let valor = 0;

  // Intersección de las filas de agua que se verían bajo el arco.
  for (let f = sur; f < Math.min(t.filas, sur + Math.ceil(maximo * PIEDRA.alto / PIEDRA.luz)); f++) {
    const profundidad = f - sur + 1;
    let inicio = 0;
    for (let c = 0; c < p.largo; c++) {
      if (t.casillas[f * t.columnas + p.x + c] !== RIO) libres[c] = 0;
      if (!libres[c]) {
        inicio = c + 1;
        continue;
      }
      const fin = c + 1;
      // La luz cabe en el agua y los dos pilares caben en el tablero.
      const ancho = Math.min(maximo, fin - inicio, profundidad * PIEDRA.luz / PIEDRA.alto,
        (fin + margen) / (radio + .5), (p.largo - inicio + margen) / (radio + .5));
      const centro = Math.max(inicio + ancho / 2, Math.min(fin - ancho / 2, p.largo / 2));
      const puntos = ancho / (1 + Math.abs(centro - p.largo / 2) * .18);
      if (puntos > valor) {
        mejor = { centro, ancho, profundidad };
        valor = puntos;
      }
    }
  }
  return mejor;
}
