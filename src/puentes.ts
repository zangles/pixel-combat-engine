import { lienzo, sprites } from "./arte.ts";
import { CASILLA, PUENTE, type Terreno } from "./terreno.ts";
import { elevar } from "./relieve.ts";
import { abertura } from "./vano.ts";

type Contexto = CanvasRenderingContext2D;
export type Arco = { x: number; y: number; frente: HTMLCanvasElement; velo: HTMLCanvasElement };

// Dividir el sprite original en dos estribos y un vano permite centrar el
// arco en un cauce curvo sin doblar el tablero ni estirar la abertura.
export function dibujarPuentes(ctx:Contexto,t:Terreno,l:number,calzada:CanvasPattern,editor:boolean) {
  const arcos:Arco[]=[];
  const piedra=sprites[15];
  for (const p of t.puentes()) {
    const vano=abertura(t,p);
    const z=editor ? 0 : t.alturas[(p.y+p.ancho-1)*t.columnas+p.x+Math.floor(vano?.centro ?? p.largo/2)];
    const [x,y]=elevar(p.x,p.y,z);
    const margen=Math.min(.32,p.largo*.09);
    const largo=p.largo+margen*2;
    const borde=Math.min(.74,p.ancho*.42,largo*.18);
    const fondo=y+p.ancho;
    const centro=vano?.centro ?? p.largo/2;
    const luz=vano?.ancho ?? p.largo*.35;
    const cortes=[-margen,centro-luz/2,centro+luz/2,p.largo+margen];
    const origen=[0,103,207,piedra.width];
    function franja(g:Contexto,desde:number,alto:number,v:number,h:number) {
      for (let i=0;i<3;i++) {
        g.drawImage(piedra,origen[i],desde,origen[i+1]-origen[i],alto,
          cortes[i],v,cortes[i+1]-cortes[i]+.012,h);
      }
    }
    ctx.save();
    ctx.translate(x,0);
    ctx.fillStyle=calzada;
    ctx.fillRect(0,y,p.largo,p.ancho);
    // Piedras de los accesos y sombras de los pretiles.
    const sombra=ctx.createLinearGradient(0,y,0,fondo);
    sombra.addColorStop(0,"#482511a0");
    sombra.addColorStop(.29,"#fff2c142");
    sombra.addColorStop(.68,"#fff3cb38");
    sombra.addColorStop(1,"#401d0c85");
    ctx.fillStyle=sombra;
    ctx.fillRect(0,y,p.largo,p.ancho);
    franja(ctx,0,51,y-.16,borde+.16);
    franja(ctx,51,36,fondo-borde,borde+.015);
    if (vano && !editor) {
      const alto=Math.min(2.6,largo*.39,vano.profundidad);
      const frente=lienzo(largo*l,alto*l);
      const g=frente.getContext("2d")!;
      g.scale(frente.width/largo,frente.height/alto);
      g.translate(margen,0);
      const penumbra=g.createLinearGradient(0,0,0,alto);
      penumbra.addColorStop(0,"#041425ce");
      penumbra.addColorStop(1,"#00152600");
      g.fillStyle=penumbra;
      g.fillRect(0,0,p.largo,alto);
      franja(g,87,piedra.height-87,0,alto);
      arcos.push({ x:Math.round((x-margen)*l), y:Math.round(fondo*l), frente, velo:lienzo(frente.width,frente.height) });
    }
    ctx.restore();
  }
  return arcos;
}

// Evitar que las piedras ornamentales de la orilla obstruyan el vano.
export function juntoAlPuente(t:Terreno,x:number,y:number) {
  const i=t.indice(x*CASILLA,y*CASILLA);
  for (let k=-2;k<=1;k++) {
    if (t.casillas[i+k*t.columnas]===PUENTE) return true;
  }
  return false;
}
