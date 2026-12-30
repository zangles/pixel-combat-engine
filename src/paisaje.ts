import { crearAzar } from "./azar.ts";
import { materiales, sprites, lienzo } from "./arte.ts";
import { elevar, DX, DY, type Punto } from "./relieve.ts";
import { ALTURA_MAXIMA, BOSQUE, CASILLA, PUENTE, RIO, SUELO, type Terreno } from "./terreno.ts";

type Contexto = CanvasRenderingContext2D;
type Frente = { perfil: Punto[]; luz: number; base: number; cima: number };

// La planta del puente es exactamente la unión de sus casillas. Los pretiles
// quedan dentro de la superficie transitable, incluso en curvas o pasos de una fila.
function pintarPuentes(ctx:Contexto, t:Terreno, calzada:CanvasPattern) {
  const ancho=t.columnas;
  const piso=new Path2D();
  const pretiles: { x:number; y:number; largo:number; sur:boolean; fino:boolean }[]=[];
  for (let i=0; i<t.casillas.length; i++) {
    if (t.casillas[i]!==PUENTE) continue;
    const x=i%ancho, y=Math.floor(i/ancho);
    piso.rect(x,y,1,1);
    for (const lado of [-1,1]) {
      const exterior=i+lado*ancho;
      if (t.casillas[exterior]===PUENTE) continue;
      const fino=t.casillas[i-lado*ancho]!==PUENTE;
      if (x>0 && t.casillas[i-1]===PUENTE && t.casillas[exterior-1]!==PUENTE &&
          (t.casillas[i-1-lado*ancho]!==PUENTE)===fino) continue;
      let largo=1;
      while (x+largo<ancho && t.casillas[i+largo]===PUENTE && t.casillas[exterior+largo]!==PUENTE &&
             (t.casillas[i+largo-lado*ancho]!==PUENTE)===fino) largo++;
      pretiles.push({x,y,largo,sur:lado>0,fino});
    }
  }
  if (!pretiles.length) return;
  ctx.save();
  ctx.clip(piso);
  ctx.fillStyle=calzada;
  ctx.fill(piso);
  // Losas claras en el tablero y bloques de piedra en los bordes.
  ctx.fillStyle="#ffdfad57";
  ctx.fill(piso);
  const piedra=sprites[15];
  for (const {x,y,largo,sur,fino} of pretiles) {
    const alto=fino ? .26 : sur ? .74 : .43;
    const arriba=sur ? y+1-alto : y;
    ctx.fillStyle="#41271db3";
    ctx.fillRect(x,arriba+.06,largo,alto-.06);
    if (sur && !fino && largo>=2) {
      // Frente de piedra bajo el tablero. Nunca se extiende sobre el río.
      ctx.drawImage(piedra,11,69,292,100,x,arriba,largo,alto);
    } else {
      for (let k=0;k<largo;k++) ctx.drawImage(piedra,114,21,86,30,x+k,arriba+.03,1,alto-.04);
    }
    ctx.fillStyle="#ffefc6";
    ctx.fillRect(x,arriba+.025,largo,.035);
    const pilar=fino ? .27 : .45;
    for (const u of [x,x+largo-pilar]) {
      ctx.drawImage(piedra,13,13,41,55,u,sur ? y+1-pilar*1.24 : y,pilar,pilar*1.24);
    }
  }
  ctx.restore();
}

// Interpola el contorno entre centros de casilla. Devuelve una máscara continua
// y los segmentos de orilla por separado para aplicar relieve sin marcar la grilla.
function forma(t: Terreno, dentro: (i:number)=>boolean, nivel=0) {
  const caras:Frente[] = [];
  const punto = ([x,y]:Punto) => elevar(x,y,nivel);
  const area = new Path2D(), borde = new Path2D();
  const tramos: [Punto,Punto][] = [];
  const azar=crearAzar("contornos");
  const valor = (x:number,y:number) => !(nivel && (x>=t.columnas || y>=t.filas)) && dentro(
    Math.max(0,Math.min(t.filas-1,y))*t.columnas + Math.max(0,Math.min(t.columnas-1,x)));
  for (let y=0;y<=t.filas;y++) for (let x=0;x<=t.columnas;x++) {
    const v = [valor(x-1,y-1),valor(x,y-1),valor(x,y),valor(x-1,y)];
    if (!v.some(Boolean)) continue;
    const esquinas:Punto[] = [[x-.5,y-.5],[x+.5,y-.5],[x+.5,y+.5],[x-.5,y+.5]];
    const medios:Punto[] = [[x,y-.5],[x+.5,y],[x,y+.5],[x-.5,y]];
    // En diagonales se mantienen las dos islas separadas.
    const inicio = v.indexOf(false);
    if (inicio === -1) {
      const [x0,y0]=punto(esquinas[0]), [x1,y1]=punto(esquinas[2]);
      area.rect(x0,y0,x1-x0,y1-y0);
      continue;
    }
    let entrada:Punto = [0,0];
    for (let j=0;j<4;j++) {
      const k = (inicio+j)%4;
      if (!v[k] && v[(k+1)%4]) {
        entrada = medios[k];
        area.moveTo(...punto(entrada));
      }
      if (v[k]) {
        area.lineTo(...punto(esquinas[k]));
        if (!v[(k+1)%4]) {
          const salida=medios[k];
          borde.moveTo(...punto(entrada));
          const perfil:Punto[]=[entrada];
          const dx=salida[0]-entrada[0], dy=salida[1]-entrada[1];
          for (let n=1;n<=6;n++) {
            // Misma grieta entre dos cornisas de un mismo barranco.
            const semilla=Math.imul(92821*entrada[0]+743*entrada[1]+97*n,1597334677)>>>0;
            const ruido=n===6 ? 0 : nivel ? (semilla/2**32-.5)*.14 : (azar()-.5)*.26;
            const x=entrada[0]+n*dx/6-dy*ruido;
            const y=entrada[1]+n*dy/6+dx*ruido;
            perfil.push([x,y]);
            const p=punto([x,y]);
            borde.lineTo(...p);
          }
          if (nivel && dx*DY-dy*DX>0) {
            // Si varias cotas comparten arista, es una sola pared de roca.
            let base=0, cima=ALTURA_MAXIMA;
            for (const [u,v] of esquinas) {
              const altura=u>=t.columnas || v>=t.filas ? 0 : t.altura(u*CASILLA,v*CASILLA);
              if (altura<nivel) base=Math.max(base,altura);
              else cima=Math.min(cima,altura);
            }
            caras.push({perfil,luz:dx+dy*.45,base,cima});
          }
          for (let n=perfil.length-1;n>=0;n--) area.lineTo(...punto(perfil[n]));
          area.closePath();
          tramos.push([entrada,salida]);
        }
      }
    }
  }
  return {area,borde,tramos,caras};
}

export type Brillo = { x:number; y:number; fase:number };

export function paisaje(ctx:Contexto, t:Terreno, e:number, plano:HTMLCanvasElement, editor:boolean): Brillo[] {
  const l = CASILLA * e;
  const azar = crearAzar("Valdepuente","ornamentos");
  const w = t.columnas, h = t.filas;
  const destellos:Brillo[] = [];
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
    // Dejar el agua visible en los cauces de una sola casilla.
    const f=Math.floor((y+v)/2), c=Math.round((x+u)/2);
    const rioEn=(col:number)=>col>=0 && col<w && t.casillas[f*w+col]===RIO;
    const angosto=(rioEn(c) && !rioEn(c-1) && !rioEn(c+1)) ||
                  (rioEn(c-1) && !rioEn(c-2) && !rioEn(c));
    const escala=angosto ? .42 : 1;
    if (k<.77) poner(13,x,y,(.62+azar()*.98)*escala);
    else if (k<.98) poner(14,(x+u)/2,(y+v)/2,(.45+azar()*.55)*escala);
  }
  pintarPuentes(ctx,t,camino);

  // El llano se conserva para ver el paso por detrás de las cimas.
  const niveles = Math.min(ALTURA_MAXIMA, t.alturas.reduce((a,b)=>Math.max(a,b),0));
  if (niveles && !editor) {
    plano.width=ctx.canvas.width;
    plano.height=ctx.canvas.height;
    plano.getContext("2d")!.drawImage(ctx.canvas,0,0);
  }
  const tonos = ["transparent","#aad84538","#d7e94c57","#ffdb4980","#ffbc4488","#ff9d388a"];
  for (let z=1;z<=niveles;z++) {
    if (editor && !t.alturas.includes(z)) continue;
    if (editor) {
      ctx.fillStyle=tonos[z];
      ctx.fill(forma(t,i=>t.alturas[i]===z).area);
      continue;
    }
    const {area,borde,caras} = forma(t,i=>t.alturas[i]>=z,z);
    // La sombra cae al pie de cada escalón, sobre el nivel anterior.
    ctx.save();
    ctx.translate(DX+.11,DY+.14);
    trazar(borde,"#12180c28",.69);
    trazar(borde,"#12120655",.34);
    ctx.fillStyle="#14170357";
    ctx.fill(area);
    ctx.restore();

    // La pared une ambas cotas siguiendo el mismo perfil irregular. Dibujarla
    // en un solo trazado evita juntas claras entre dos segmentos contiguos.
    const roca = new Path2D();
    const sombras = new Path2D();
    const grietas = new Path2D();
    const pies = new Path2D();
    const hierba = new Path2D();
    const detritos:Punto[]=[];
    const musgo=crearAzar("cornisa",String(z));
    for (const {perfil,luz,base,cima} of caras) {
      const cara = new Path2D();
      const alto = perfil.map(([x,y])=>elevar(x,y,z));
      const bajo = perfil.map(([x,y])=>elevar(x,y,base));
      if (z===cima && cima-base>1 && musgo()<.28) detritos.push(bajo[3]);
      cara.moveTo(...alto[0]);
      for (const p of alto) cara.lineTo(...p);
      pies.moveTo(...bajo[0]);
      for (const p of bajo) pies.lineTo(...p);
      for (let k=bajo.length-1;k>=0;k--) cara.lineTo(...bajo[k]);
      cara.closePath();
      roca.addPath(cara);
      if (luz<.5) sombras.addPath(cara);
      if (cima-base===1) hierba.addPath(cara);
      grietas.moveTo(...alto[0]);
      grietas.lineTo(...bajo[0]);
    }
    trazar(pies,"#241c14",.08);
    ctx.fillStyle=piedra;
    ctx.fill(roca);
    ctx.fillStyle="#75801c85";
    ctx.fill(hierba);
    ctx.fillStyle="#2b19315c";
    ctx.fill(sombras);
    trazar(grietas,"#231317a0",.065);
    trazar(pies,"#2e202071",.08);
    // Tapa de césped y delgado borde de tierra bajo el pasto.
    trazar(borde,"#37260e",.14,.045);
    trazar(borde,"#6f7212",.1,.015);
    ctx.save();
    ctx.clip(area);
    ctx.drawImage(plano,-DX*z,-DY*z,w,h);
    ctx.fillStyle=tonos[z];
    ctx.fillRect(0,0,w,h);
    trazar(borde,"#a0b928a3",.35);
    trazar(borde,"#fff993de",.135);
    ctx.restore();
    for (const [x,y] of detritos) poner(13,x,y,.47+musgo()*.45);
    // Motas de pasto que rompen el filo uniforme de la cornisa.
    for (const {perfil,cima} of caras) {
      if (cima!==z) continue;
      for (let k=0;k<5;k++) {
        const [x,y]=elevar(...perfil[k],z);
        ctx.fillStyle=["#698517","#acb92b","#e4e657","#faff9c"][Math.floor(musgo()*4)];
        ctx.fillRect(x-.075,y-musgo()*.12,.08+musgo()*.14,.08+musgo()*.14);
      }
    }
  }
  const nivelDe = (i:number) => editor ? 0 : t.alturas[i];
  ctx.fillStyle="#1b4209a8";
  for (let z=0;z<=(editor ? 0 : niveles);z++) {
    ctx.fill(forma(t,i=>t.casillas[i]===BOSQUE && nivelDe(i)===z,z).area);
  }
  for (let i=0;i<t.casillas.length;i++) {
    const [x,y]=elevar(i%w+.18+azar()*.64,Math.floor(i/w)+.18+azar()*.64,nivelDe(i));
    if (t.casillas[i]===RIO) {
      destellos.push({x,y,fase:azar()*7});
      if (azar()<.055 && i%w>0 && i%w<w-1 && t.casillas[i-1]===RIO && t.casillas[i+1]===RIO) {
        sombra(x,y+.14,.55,.19,"#d1ffffcc");
        poner(13,x,y,1);
      }
    } else if (t.casillas[i]===SUELO) {
      const k=azar();
      if (k<.049) {
        const tam=.72+azar()*.97;
        const id=azar()<.5 ? 14 : 16;
        poner(id,x,y,tam);
        if (azar()<.35) poner(id,x+.73,y-.33,tam*.6);
      } else if (k<.056) poner(13,x,y,.61+azar()*.94);
    }
  }
  // Copas a distintas escalas, en orden de profundidad. El sotobosque delimita la zona lenta.
  for (let i=0;i<t.casillas.length;i++) {
    if (t.casillas[i]!==BOSQUE) continue;
    const [x,y]=elevar(i%w+.5+(azar()-.5)*.48,Math.floor(i/w)+.52+azar()*.35,nivelDe(i));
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
