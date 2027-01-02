import type { Arco } from "./puentes.ts";
import { cota, elevar, proyectar, tapado } from "./relieve.ts";
import { CASILLA, type Terreno } from "./terreno.ts";
import { lienzo, sprites } from "./arte.ts";
import { type Bando, type Batalla, MAGO, CABALLERIA, INFANTERIA } from "./motor.ts";

type Contexto = CanvasRenderingContext2D;

/** Lleva al verde goblin los colores del bando azul y del rojo. */
export const TENIR = ["hue-rotate(-105deg)","hue-rotate(95deg)"] as const;

// Prepara las miniaturas una vez por escala. El orden de dibujo no afecta a la simulación.
function miniatura(id:number, e:number, goblin:boolean) {
  const tipo=id%4;
  const w = [1.98,2.18,2.82,2.52][tipo]*e;
  const h = [2.64,2.65,3.32,3.04][tipo]*e;
  const c=lienzo(w+2,h+2);
  const ctx=c.getContext("2d")!;
  ctx.imageSmoothingQuality="high";
  ctx.fillStyle="#100b04ad";
  ctx.beginPath();
  ctx.ellipse(c.width/2,c.height*.85,w*.48,h*.15,0,0,7);
  ctx.fill();
  if (id>=4) ctx.setTransform(-1,0,0,1,c.width,0);
  // A escala táctica se ven sobre todo los cascos. Una paleta por facción mantiene
  // el frente legible incluso cuando la primera fila tapa los escudos de la siguiente.
  if (tipo===INFANTERIA) {
    const [base,luz,oscuro] = id<4 ? ["#075ae8","#67c9ff","#092f87"] : ["#e10d16","#ff8e66","#910316"];
    const [tela,brillo,sombra,piel] = goblin ? ["#4c8f1d","#b5e04a","#24520f","#7fb83a"] : [base,luz,oscuro,"#f9d099"];
    const colores:Record<string,string>={
      ...{"#":"#100f19","B":tela,"L":brillo,"S":sombra,"P":piel,"O":"#ffa521"},
      "H":"#fff9dc","A":"#a4acba","N":"#35334a"
    };
    const filas=[
      "....###....",
      "...#HAH#...",
      "..#HLLBB#.#",
      "..#LBBBB#HA",
      ".#HBBBBBS#A",
      ".#LBBSSSS##",
      ".#HAAAAHH#O",
      ".#AN###PN#O",
      "..#APP#P##O",
      ".#B###HHH#O",
      "#LLBOOBBB#O",
      "#BB#A#BOB#O",
      "#SNA##BOB##",
      ".#BBBS#B##.",
      ".##NNN###..",
      ".#AN##AN#..",
      ".###..###.."
    ];
    const ficha=lienzo(11,filas.length);
    const g=ficha.getContext("2d")!;
    filas.forEach((fila,y)=>[...fila].forEach((p,x)=>{
      if (p!==".") {
        g.fillStyle=colores[p];
        g.fillRect(x,y,1,1);
      }
    }));
    ctx.drawImage(ficha,1,0,w,h);
    return c;
  }
  ctx.filter=`${goblin ? TENIR[id<4 ? 0 : 1]+" " : ""}saturate(155%) contrast(115%)`;
  ctx.drawImage(sprites[id],1,0,w,h);
  return c;
}

export class Tropas {
  /** Bando que se muestra como goblins, si hay alguno. */
  goblins: Bando|null = null;
  private escala = 0;
  private goblinsVistos: Bando|null = null;
  private px = new Float64Array(0);
  private py = new Float64Array(0);
  private detras = new Uint8Array(0);
  private ventana = lienzo(1,1);
  private mascara = lienzo(96,96);
  constructor() {
    const g=this.mascara.getContext("2d")!;
    const luz=g.createRadialGradient(48,48,7,48,48,48);
    luz.addColorStop(0,"#ffffffeb");
    luz.addColorStop(.5,"#ffffffaa");
    luz.addColorStop(1,"transparent");
    g.fillStyle=luz;
    g.fillRect(0,0,96,96);
  }
  private fichas: HTMLCanvasElement[] = [];
  private ataque = new Int32Array(0);
  private impactos = new Uint32Array(0);
  private bajas: {x:number; y:number; paso:number}[] = [];
  private orden:number[] = [];

  /** `ocultos`: soldados que no se muestran, porque el jugador todavía no sabe qué son. */
  preparar(b:Batalla, ocultos?:Set<number>) {
    this.px = new Float64Array(b.total);
    this.py = new Float64Array(b.total);
    this.detras = new Uint8Array(b.total);
    this.ataque = new Int32Array(b.total).fill(-100);
    this.impactos = b.golpes.slice();
    this.bajas = [];
    this.orden = Array.from({length:b.total},(_,i)=>i).filter(i=>b.vida[i]>0 && !ocultos?.has(i)).sort((i,j)=>b.y[i]-b.y[j]);
  }

  avanzar(b:Batalla) {
    this.bajas = this.bajas.filter(m=>b.paso-m.paso<12);
    this.orden = this.orden.filter(i=>{
      if (b.vida[i]<=0) {
        this.bajas.push({x:b.x[i],y:b.y[i],paso:b.paso});
        return false;
      }
      if (this.impactos[i]!==b.golpes[i]) {
        this.ataque[i]=b.paso;
        this.impactos[i]=b.golpes[i];
      }
      return true;
    });
    this.orden.sort((i,j)=>b.y[i]-b.y[j]);
  }

  /** El frente se pinta por delante del río. Cada soldado que pasa detrás
   * abre una ventana suave, sin borrar la piedra del resto del puente. */
  pintarArcos(ctx:Contexto, arcos:Arco[], e:number) {
    const radio=e*3;
    for (const {x,y,frente,velo} of arcos) {
      let g:Contexto|null=null;
      for (const i of this.orden) {
        const u=this.px[i]*e-x, v=this.py[i]*e-y;
        if (u< -e || u>frente.width+e || v< -e || v>frente.height+e*2) continue;
        if (!g) {
          g=velo.getContext("2d")!;
          g.globalCompositeOperation="copy";
          g.drawImage(frente,0,0);
          g.globalCompositeOperation="destination-out";
        }
        g.drawImage(this.mascara,u-radio,v-radio-e*.35,radio*2,radio*2);
      }
      if (g) {
        ctx.globalAlpha=.21;
        ctx.drawImage(frente,x,y);
        ctx.globalAlpha=1;
        ctx.drawImage(velo,x,y);
      } else ctx.drawImage(frente,x,y);
    }
  }

  pintar(ctx:Contexto, b:Batalla, e:number, alfa:number, anteriorX:Float64Array, anteriorY:Float64Array, t:Terreno|null, plano:HTMLCanvasElement) {
    if (this.escala!==e || this.goblinsVistos!==this.goblins) {
      this.escala=e;
      this.goblinsVistos=this.goblins;
      this.fichas=Array.from({length:8},(_,i)=>miniatura(i,e,(i>>2)===this.goblins));
    }
    // Se abre una sola ventana suave por grupo oculto. El recorte deja ver
    // el suelo inferior sin que cada soldado acumule más transparencia.
    let g:Contexto | null=null;
    const r=CASILLA*e*1.4;
    this.detras.fill(0);
    for (const i of this.orden) {
      const x=anteriorX[i]+(b.x[i]-anteriorX[i])*alfa;
      const y=anteriorY[i]+(b.y[i]-anteriorY[i])*alfa;
      this.px[i]=x;
      this.py[i]=y;
      if (!t) continue;
      const z=cota(t,x,y);
      const [u,v]=elevar(x/CASILLA,y/CASILLA,z);
      this.px[i]=u*CASILLA;
      this.py[i]=v*CASILLA;
      if (!tapado(t,this.px[i],this.py[i],t.altura(x,y))) continue;
      this.detras[i]=1;
      if (!g) {
        if (this.ventana.width!==plano.width || this.ventana.height!==plano.height) {
          this.ventana=lienzo(plano.width,plano.height);
        }
        g=this.ventana.getContext("2d")!;
        g.clearRect(0,0,plano.width,plano.height);
      }
      g.drawImage(this.mascara,this.px[i]*e-r,this.py[i]*e-r,2*r,2*r);
    }
    if (g) {
      g.globalCompositeOperation="source-in";
      g.drawImage(plano,0,0);
      g.globalCompositeOperation="source-over";
      ctx.globalAlpha=.76;
      ctx.drawImage(this.ventana,0,0);
      ctx.globalAlpha=1;
    }
    for (const i of this.orden) {
      const dx = b.x[i]-anteriorX[i], dy = b.y[i]-anteriorY[i];
      const tipo=b.tipo[i], sentido=b.bando[i] ? -1 : 1;
      const imagen=this.fichas[b.bando[i]*4+tipo];
      const fase=(b.paso+alfa)*(tipo===CABALLERIA?.48:.32)+i*2.4;
      const paso=Math.abs(dx)+Math.abs(dy)>.018 ? Math.abs(Math.sin(fase))*.29 : 0;
      const golpe=Math.max(0,1-(b.paso+alfa-this.ataque[i])/6);
      const x=(this.px[i]+sentido*golpe*.42)*e;
      const y=(this.py[i]-paso)*e;
      if (this.detras[i]) ctx.globalAlpha=.82;
      ctx.drawImage(imagen,Math.round(x-imagen.width/2),Math.round(y-imagen.height*.61));
      if (this.detras[i]) ctx.globalAlpha=1;
      if (golpe>.6 && tipo!==MAGO && tipo!==1) {
        ctx.fillStyle="#fff6b7";
        ctx.fillRect(x+sentido*e,y-e*.66,.23*e,e*.78);
      }
    }
    for (const m of this.bajas) {
      const [x,y]=proyectar(t,m.x,m.y);
      const edad=(b.paso-m.paso+alfa)/12;
      ctx.globalAlpha=Math.max(0,1-edad);
      ctx.fillStyle="#ffe196";
      for (let k=-1;k<=1;k++) ctx.fillRect((x+k*edad)*e,(y-edad*(k?1.5:2.4))*e,.32*e,.32*e);
    }
    ctx.globalAlpha=1;
  }
}
