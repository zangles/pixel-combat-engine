import { RIO, type Puente, type Terreno } from "./terreno.ts";

// El vano sólo puede mostrar agua real. En una curva buscar un rectángulo
// de agua continuo bajo la calzada y centrar ahí el arco, sin alterar el río.
export function abertura(t: Terreno, p: Puente) {
  const sur = p.y + p.ancho;
  const libres = new Uint8Array(p.largo).fill(1);
  let mejor: { centro:number; ancho:number; profundidad:number } | null = null;
  let valor = 0;
  const ideal = p.largo * .42;
  const altura = Math.min(2.6, (p.largo + .64) * .39);
  for (let f=sur; f<Math.min(t.filas,sur+Math.ceil(altura)); f++) {
    let inicio=0;
    for (let c=0; c<p.largo; c++) {
      if (t.casillas[f*t.columnas+p.x+c]!==RIO) libres[c]=0;
      if (!libres[c]) { inicio=c+1; continue; }
      const ancho=Math.min(c-inicio+1,ideal);
      const centro=Math.max(inicio+ancho/2,Math.min(c+1-ancho/2,p.largo/2));
      const profundidad=f-sur+1;
      const puntos=ancho*Math.min(profundidad,altura)/(1+Math.abs(centro-p.largo/2)*.12);
      if (puntos>valor) {
        mejor={centro,ancho,profundidad};
        valor=puntos;
      }
    }
  }
  return mejor;
}
