import { crearAzar } from "./azar.ts";
import { materiales, sprites, lienzo } from "./arte.ts";
import { BOSQUE, CASILLA, RIO, SUELO, type Terreno } from "./terreno.ts";

type Contexto = CanvasRenderingContext2D;
type Punto = [number, number];
type Paso = { x: number; y: number; ancho: number; alto: number };

// Busca cada corte en un cauce vertical, incluso con dos ríos en un mapa simétrico.
function puentes(t: Terreno): Paso[] {
  const pasos: Paso[] = [];
  const tramos = Array.from({length:t.filas}, (_,y) => {
    const fila: [number,number][] = [];
    for (let x=0; x<t.columnas; x++) {
      if (t.casillas[y*t.columnas+x] !== RIO) continue;
      const inicio = x;
      while (x+1<t.columnas && t.casillas[y*t.columnas+x+1] === RIO) x++;
      if (x>inicio) fila.push([inicio,x+1]);
    }
    return fila;
  });
  tramos.forEach((fila,f) => {
    for (const [a,b] of fila) {
      for (let h=0; h<=5 && f+1+h<t.filas; h++) {
        const otro = tramos[f+1+h].find(([c,d])=> c<b && d>a);
        if (!otro) continue;
        const [c,d] = otro;
        const izq = Math.min(a,c), der = Math.max(b,d);
        if (h && Math.abs(a-c)<=3 && Math.abs(d-b)<=3) {
          pasos.push({x:(izq+der)/2, y:f+1+h/2, ancho:der-izq, alto:h});
        }
        break;
      }
    }
  });
  return pasos;
}

// Interpola el contorno entre centros de casilla. Devuelve una máscara continua
// y los segmentos de orilla por separado para aplicar relieve sin marcar la grilla.
function forma(t: Terreno, dentro: (i:number)=>boolean) {
  const area = new Path2D(), borde = new Path2D();
  const tramos: [Punto,Punto][] = [];
  const azar=crearAzar("contornos");
  const valor = (x:number,y:number) => dentro(
    Math.max(0,Math.min(t.filas-1,y))*t.columnas + Math.max(0,Math.min(t.columnas-1,x)));
  for (let y=0;y<=t.filas;y++) for (let x=0;x<=t.columnas;x++) {
    const v = [valor(x-1,y-1),valor(x,y-1),valor(x,y),valor(x-1,y)];
    if (!v.some(Boolean)) continue;
    const esquinas:Punto[] = [[x-.5,y-.5],[x+.5,y-.5],[x+.5,y+.5],[x-.5,y+.5]];
    const medios:Punto[] = [[x,y-.5],[x+.5,y],[x,y+.5],[x-.5,y]];
    // En diagonales se mantienen las dos islas separadas.
    const inicio = v.indexOf(false);
    if (inicio === -1) {
      area.rect(x-.5,y-.5,1,1);
      continue;
    }
    let entrada:Punto = [0,0];
    for (let j=0;j<4;j++) {
      const k = (inicio+j)%4;
      if (!v[k] && v[(k+1)%4]) {
        entrada = medios[k];
        area.moveTo(...entrada);
      }
      if (v[k]) {
        area.lineTo(...esquinas[k]);
        if (!v[(k+1)%4]) {
          const salida=medios[k];
          borde.moveTo(...entrada);
          const dx=salida[0]-entrada[0], dy=salida[1]-entrada[1];
          for (let n=1;n<=6;n++) {
            const ruido=n===6 ? 0 : (azar()-.5)*.26;
            const x=entrada[0]+n*dx/6-dy*ruido;
            const y=entrada[1]+n*dy/6+dx*ruido;
            area.lineTo(x,y);
            borde.lineTo(x,y);
          }
          area.closePath();
          tramos.push([entrada,salida]);
        }
      }
    }
  }
  return {area,borde,tramos};
}

export type Brillo = { x:number; y:number; fase:number };

export function paisaje(ctx:Contexto, t:Terreno, e:number): Brillo[] {
  const l = CASILLA * e;
  const azar = crearAzar("Valdepuente","ornamentos");
  const w = t.columnas, h = t.filas;
  const destellos:Brillo[] = [];
  const pasos = puentes(t);
  ctx.save();
  ctx.scale(l,l);
  ctx.lineJoin = ctx.lineCap = "round";

  function textura(id:number, escala:number) {
    const lado = Math.round(l*escala);
    const c = lienzo(lado,lado);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(materiales[id],0,0,lado,lado);
    const patron = ctx.createPattern(c,"repeat")!;
    patron.setTransform(new DOMMatrix().scale(1/l));
    return patron;
  }
  const pasto = textura(0,14), agua = textura(1,12), camino = textura(2,10), piedra = textura(3,11);
  function trazar(path:Path2D, color:string|CanvasPattern, ancho:number, dy=0) {
    ctx.save();
    ctx.translate(0,dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = ancho;
    ctx.stroke(path);
    ctx.restore();
  }
  function sombra(x:number,y:number,ancho:number,alto:number,color="#12200670") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x,y,ancho,alto,0,0,Math.PI*2);
    ctx.fill();
  }
  function poner(id:number,x:number,y:number,ancho:number,alto=ancho*sprites[id].height/sprites[id].width) {
    ctx.drawImage(sprites[id],x-ancho/2,y-alto/2,ancho,alto);
  }
  ctx.fillStyle = pasto;
  ctx.fillRect(0,0,w,h);
  // Manchas amplias de luz sobre la pradera.
  for (let i=0;i<50;i++) {
    const x=azar()*w, y=azar()*h, r=2+azar()*7;
    const luz = ctx.createRadialGradient(x,y,0,x,y,r);
    luz.addColorStop(0,i%3 ? "#183d0634" : "#ffe33955");
    luz.addColorStop(1,"transparent");
    ctx.fillStyle = luz;
    ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  for (let nivel=1;nivel<=5;nivel++) {
    if (!t.alturas.some(a=>a>=nivel)) break;
    const {area,borde,tramos} = forma(t,i=>t.alturas[i]>=nivel);
    trazar(borde,"#23300730",.82,.21);
    trazar(borde,"#2e250c80",.36,.19);
    trazar(borde,piedra,.32,.09);
    ctx.fillStyle = "#ffdb5426";
    ctx.fill(area);
    trazar(borde,"#eef976bd",.09,-.05);
    for (const [[x,y],[u,v]] of tramos) {
      const i=t.indice((x+u)*2,(y+v)*2);
      if (t.casillas[i]===RIO) continue;
      const fuerte = [[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dy]) =>
        Math.abs(t.alturas[i]-t.altura((x+u)*2+dx*4,(y+v)*2+dy*4))>2);
      if (fuerte || azar()<.41) poner(13,x,y+.04,fuerte ? 1.55 : .47+azar()*.8);
    }
  }

  for (const p of pasos) {
    const ruta = new Path2D();
    for (let j=0;j<=w*4;j++) {
      const x = j/4;
      ruta.lineTo(x,p.y-.42+(azar()-.5)*.1+.06*Math.sin(x*2));
    }
    trazar(ruta,"#50340f77",1.18,.05);
    trazar(ruta,"#cbb25b",1.08);
    trazar(ruta,camino,.94);
  }
  const rio = forma(t,i=>t.casillas[i]===RIO);
  trazar(rio.borde,"#f9dc61aa",.76);
  trazar(rio.borde,"#524426",.57);
  trazar(rio.borde,piedra,.47);
  ctx.fillStyle = agua;
  ctx.fill(rio.area);
  trazar(rio.borde,"#052d31a8",.21,.12);
  trazar(rio.borde,"#edffffa6",.056);
  for (const [[x,y],[u,v]] of rio.tramos) {
    const k=azar();
    if (k<.77) poner(13,x,y,.62+azar()*.98);
    else if (k<.98) poner(14,(x+u)/2,(y+v)/2,.45+azar()*.55);
  }
  const bosque = forma(t,i=>t.casillas[i]===BOSQUE);
  ctx.fillStyle="#1b4209a8";
  ctx.fill(bosque.area);
  for (let i=0;i<t.casillas.length;i++) {
    const x=i%w+.18+azar()*.64, y=Math.floor(i/w)+.18+azar()*.64;
    if (t.casillas[i]===RIO) {
      destellos.push({x,y,fase:azar()*7});
      if (azar()<.055) {
        sombra(x,y+.14,.55,.19,"#d1ffffcc");
        poner(13,x,y,1);
      }
    } else if (t.casillas[i]===SUELO && pasos.every(p=>Math.abs(p.y-.42-y)>.84)) {
      const k=azar();
      if (k<.049) {
        const tam=.72+azar()*.97;
        const id=azar()<.5 ? 14 : 16;
        poner(id,x,y,tam);
        if (azar()<.35) poner(id,x+.73,y-.33,tam*.6);
      } else if (k<.056) poner(13,x,y,.61+azar()*.94);
    }
  }
  for (const p of pasos) {
    // Bajo el arco continúa el agua. La calzada coincide con las filas transitables.
    const ancho = p.ancho+2.25, alto = p.alto+1.05;
    ctx.fillStyle=agua;
    ctx.fillRect(p.x-p.ancho*.42,p.y-p.alto/2-.12,p.ancho*.84,p.alto+.24);
    sombra(p.x,p.y+.36,ancho*.53,alto*.44,"#03192370");
    poner(15,p.x,p.y,ancho,alto);
    if (p.alto>=2) for (const lado of [-1,1]) {
      poner(lado<0?8:9,p.x+lado*ancho*.425,p.y+.12,1.07);
    }
  }

  // Copas a distintas escalas, en orden de profundidad. El sotobosque delimita la zona lenta.
  for (let i=0;i<t.casillas.length;i++) {
    if (t.casillas[i]!==BOSQUE) continue;
    const x=i%w+.5+(azar()-.5)*.48, y=Math.floor(i/w)+.52+azar()*.35;
    const tam=1.74+azar()*1.55;
    sombra(x+.17,y,tam*.52,tam*.2);
    poner(12,x,y-tam*.37,tam);
  }
  // Follaje del exterior: sólo asoman las copas por el marco.
  for (const y of [0,h]) {
    for (const lado of [0,w]) {
      const fondo=2+azar()*8;
      for (let j=0;j<fondo;j+=.95+azar()*.93) {
        const x=lado===0 ? j : w-j;
        if (t.casillas[t.indice(x*4,y*4)]!==SUELO) continue;
        const tam=2.38+azar()*1.35;
        poner(12,x,y+(y===0 ? -1:1)*(j/fondo+.25),tam);
      }
    }
  }
  const viñeta=ctx.createRadialGradient(w/2,h/2,h*.44,w/2,h/2,w*.57);
  viñeta.addColorStop(0,"transparent");
  viñeta.addColorStop(1,"#11280745");
  ctx.fillStyle=viñeta;
  ctx.fillRect(0,0,w,h);
  ctx.restore();
  return destellos;
}
