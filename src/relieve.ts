import { ALTURA_MAXIMA, CASILLA, DESNIVEL_QUE_GOLPEA, type Terreno } from "./terreno.ts";

export type Punto = [number, number];
// La cámara mira desde el sudeste. En los dos bordes lejanos el desplazamiento
// disminuye para que hasta una cima de nivel 5 siga dentro del campo.
export const DX = .17, DY = .39;
export const elevar = (x:number, y:number, z:number):Punto =>
  [x - z*DX*Math.min(1,x/3), y - z*DY*Math.min(1,y/4)];

function invertir(v:number, d:number, margen:number) {
  return v < margen-d ? v/(1-d/margen) : v+d;
}

// Coordenadas de simulación en metros. Si dos cotas se superponen, se elige
// la de delante. En una pared, el cursor se apoya en la arista más cercana.
export function suelo(t:Terreno, x:number, y:number):Punto {
  let mejor:Punto = [x,y], distancia = Infinity;
  for (let z=ALTURA_MAXIMA;z>=0;z--) {
    const u=invertir(x,DX*CASILLA*z,3*CASILLA);
    const v=invertir(y,DY*CASILLA*z,4*CASILLA);
    if (u>t.columnas*CASILLA || v>t.filas*CASILLA) continue;
    const d=Math.abs(t.altura(u,v)-z);
    if (d===0) return [u,v];
    if (d<distancia) {
      mejor=[u,v];
      distancia=d;
    }
  }
  return mejor;
}

// Solo se interpola en laderas transitables. No deslizar soldados por las paredes.
export function cota(t:Terreno, x:number, y:number) {
  const centro=t.altura(x,y);
  const u=x/CASILLA-.5, v=y/CASILLA-.5;
  const c=Math.floor(u), f=Math.floor(v);
  const a=u-c, b=v-f;
  const muestra = (col:number,fila:number) => {
    const z=t.altura((col+.5)*CASILLA,(fila+.5)*CASILLA);
    return Math.abs(z-centro)>DESNIVEL_QUE_GOLPEA ? centro : z;
  };
  return (1-b)*((1-a)*muestra(c,f)+a*muestra(c+1,f)) + b*((1-a)*muestra(c,f+1)+a*muestra(c+1,f+1));
}

export function proyectar(t:Terreno|null, x:number, y:number):Punto {
  if (!t) return [x,y];
  const [u,v]=elevar(x/CASILLA,y/CASILLA,cota(t,x,y));
  return [u*CASILLA,v*CASILLA];
}

// Un soldado en la falda trasera puede quedar bajo la proyección de una cima.
export function tapado(t:Terreno, x:number, y:number, z:number) {
  for (let h=ALTURA_MAXIMA; h>z; h--) {
    const u=invertir(x,DX*CASILLA*h,3*CASILLA);
    const v=invertir(y,DY*CASILLA*h,4*CASILLA);
    if (t.altura(u,v)>=h) return true;
  }
  return false;
}
