import type { Arco } from "./puentes.ts";
import { proyectar } from "./relieve.ts";
import { sprites } from "./arte.ts";
import { paisaje, type Brillo } from "./paisaje.ts";
import { Tropas } from "./tropas.ts";
import { COMPORTAMIENTOS, type Comportamiento } from "./comportamientos.ts";
import { medidas, sector, tramoTransitable } from "./despliegue.ts";
import type { Lectura } from "./lectura.ts";
import type { Visto } from "./espionaje.ts";
import { AZUL, CONFIG, INFANTERIA, MAGO, ROJO, type Bando, type Batalla, type Bloque, type Config, type Despliegue, type Tramo } from "./motor.ts";
import { CASILLA, DESNIVEL_QUE_GOLPEA, PUENTE, type Terreno } from "./terreno.ts";
import { COLORES, COLORES_GOBLIN, ICONOS, RUTA } from "./unidades.ts";

/** Pasos que tarda en verse volar una flecha. Es solo visual: el danio ya se aplico. */
const VUELO = 7;
/** Pasos que dura en pantalla la explosion de un hechizo. */
const ESTALLIDO = 8;

/** Dibuja el estado; nunca lo modifica. */
export class Dibujo {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly lienzo: HTMLCanvasElement;
  private readonly pendonGoblin: HTMLCanvasElement;
  private readonly tropas = new Tropas();
  private arcos: Arco[] = [];
  private brillos: Brillo[] = [];
  private flechas: { x: number; y: number; hx: number; hy: number; bando: number; tipo: number; paso: number }[] = [];
  private relieve: Terreno|null = null;
  private readonly plano = document.createElement("canvas");
  private readonly fondo = { editor:false, lienzo: document.createElement("canvas"), terreno: null as Terreno | null, version: -1 };
  private antesX = new Float64Array(0);
  private antesY = new Float64Array(0);

  private get densidad() {
    return Math.min(2, Math.max(window.devicePixelRatio, 1.5));
  }

  /** Muestra a un bando como goblins. */
  set goblins(bando: Bando | null) {
    this.tropas.goblins = bando;
  }

  get goblins() {
    return this.tropas.goblins;
  }

  colores(bando: Bando) {
    return bando === this.goblins ? COLORES_GOBLIN : COLORES[bando];
  }

  private bandera(bando: Bando) {
    return bando === this.goblins ? this.pendonGoblin : sprites[8 + bando];
  }

  private fondoInsignia(bando: Bando) {
    return bando === this.goblins ? "#102509" : bando === AZUL ? "#061522" : "#220e0a";
  }

  constructor(lienzo: HTMLCanvasElement, pendonGoblin: HTMLCanvasElement) {
    this.lienzo = lienzo;
    this.pendonGoblin = pendonGoblin;
    this.ctx = lienzo.getContext("2d")!;
  }

  /** Guarda las posiciones previas al paso, para suavizar el movimiento entre pasos. */
  recordar(b: Batalla): void {
    if (this.antesX.length !== b.total) {
      this.antesX = new Float64Array(b.total);
      this.antesY = new Float64Array(b.total);
    }
    this.antesX.set(b.x);
    this.antesY.set(b.y);
  }

  reiniciar(b: Batalla, ocultos?: Set<number>): void {
    this.tropas.preparar(b, ocultos);
    this.flechas = [];
  }

  /** Suma las flechas del ultimo paso. Llamar despues de cada avanzar(). */
  anotarFlechas(b: Batalla): void {
    this.flechas = this.flechas.filter((f) => b.paso - f.paso < VUELO + ESTALLIDO);
    this.tropas.avanzar(b);
    if (b.resultado !== null) {
      this.flechas = [];
      return;
    }
    for (const [i, j] of b.disparos) {
      const [x,y]=proyectar(b.terreno,b.x[i],b.y[i]);
      const [hx,hy]=proyectar(b.terreno,b.x[j],b.y[j]);
      this.flechas.push({ x,y,hx,hy, bando: b.bando[i], tipo: b.tipo[i], paso: b.paso });
    }
  }

  /** `alfa` va de 0 (paso anterior) a 1 (paso actual). */
  pintar(b: Batalla, alfa: number, editor:boolean): void {
    const { lienzo, ctx } = this;
    const w = Math.max(1, Math.round(lienzo.clientWidth * this.densidad));
    const h = Math.round((w * b.cfg.alto) / b.cfg.ancho);
    if (lienzo.width !== w || lienzo.height !== h) {
      lienzo.width = w;
      lienzo.height = h;
    }
    const escala = w / b.cfg.ancho;
    this.pintarTerreno(b.terreno, escala, editor);
    const l = escala * CASILLA;
    ctx.fillStyle="#e6ffff";
    for (const {x,y,fase} of this.brillos) {
      const brillo = Math.sin((b.paso+alfa)*.14+fase);
      if (brillo<.35) continue;
      ctx.globalAlpha=brillo*.8;
      ctx.fillRect(x*l,y*l,brillo*l*.28,.058*l);
      if (brillo>.92) ctx.fillRect((x+.1)*l,(y-.07)*l,.055*l,.2*l);
    }
    ctx.globalAlpha=1;
    this.tropas.pintar(ctx,b,escala,alfa,this.antesX,this.antesY,this.relieve,this.plano);
    this.tropas.pintarArcos(ctx,this.arcos,escala);
    // Una flecha es un trazo corto que recorre el camino entre el tirador y el blanco.
    ctx.lineWidth = Math.max(1, 0.3 * escala);
    for (const f of this.flechas) {
      const t = (b.paso - f.paso + alfa) / VUELO;
      const color = this.colores(f.bando as Bando)[f.tipo as 0 | 1 | 2 | 3];
      if (f.tipo === MAGO) {
        // Una bola que viaja y al llegar estalla marcando el area afectada.
        const s = ((t - 1) * VUELO) / ESTALLIDO;
        if (s >= 1) continue;
        const radio = b.atributos[f.bando as 0 | 1][MAGO].radio ?? 1;
        const u = Math.min(1,t);
        const x=(f.x+(f.hx-f.x)*u)*escala;
        const y=(f.y+(f.hy-f.y)*u-7*u*(1-u))*escala;
        const r=(t<1 ? 1.3 : radio*(.6+.4*s))*escala;
        const luz=ctx.createRadialGradient(x,y,0,x,y,r);
        luz.addColorStop(0,"#ffffff");
        luz.addColorStop(.38,color);
        luz.addColorStop(1,color+"00");
        ctx.fillStyle=luz;
        ctx.globalAlpha=t<1 ? 1 : .8*(1-s);
        ctx.fillRect(x-r,y-r,r*2,r*2);
        if (t>=1) {
          ctx.strokeStyle=color;
          ctx.beginPath();
          ctx.arc(x,y,r,0,Math.PI*2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        continue;
      }
      if (t >= 1) continue;
      const cola = Math.max(0, t - 0.15);
      const arco = (u:number) => (f.y+(f.hy-f.y)*u-12*u*(1-u))*escala;
      const punta = (f.x+(f.hx-f.x)*t)*escala;
      ctx.strokeStyle = "#281820";
      ctx.beginPath();
      ctx.moveTo((f.x+(f.hx-f.x)*cola)*escala,arco(cola));
      ctx.lineTo(punta,arco(t));
      ctx.stroke();
      ctx.fillStyle=color;
      ctx.fillRect(punta-.2*escala,arco(t)-.2*escala,.5*escala,.5*escala);
    }
  }

  /** El terreno se dibuja una vez y se reutiliza hasta que cambia el mapa o el tamanio. */
  private pintarTerreno(t: Terreno, e: number, editor:boolean): void {
    const { width, height } = this.lienzo;
    const f = this.fondo;
    if (f.editor !== editor || f.terreno !== t || f.version !== t.version || f.lienzo.width !== width || f.lienzo.height !== height) {
      f.lienzo.width = width;
      f.lienzo.height = height;
      f.terreno = t;
      f.version = t.version;
      f.editor = editor;
      this.relieve = !editor && t.alturas.some(h=>h>0) ? t : null;
      const mapa = paisaje(f.lienzo.getContext("2d")!, t, e, this.plano, editor);
      this.brillos=mapa.destellos;
      this.arcos=mapa.arcos;
    }
    this.ctx.drawImage(f.lienzo, 0, 0);
  }

  /** La grilla y el pincel solo se ven al editar el terreno. */
  pintarGrilla(t: Terreno, cfg: Config, pincel: { x: number; y: number; radio: number } | null): void {
    const { ctx, lienzo } = this;
    const e = lienzo.width / cfg.ancho;
    ctx.strokeStyle = "#ffffff1c";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < t.columnas; c++) ctx.rect(Math.round(c * CASILLA * e), 0, 0, lienzo.height);
    for (let f = 1; f < t.filas; f++) ctx.rect(0, Math.round(f * CASILLA * e), lienzo.width, 0);
    ctx.stroke();
    // En el editor, superponer las casillas exactas y los cortes infranqueables:
    // las copas y las orillas del paisaje ilustrado sobresalen de sus casillas.
    const l = CASILLA * e;
    ctx.beginPath();
    for (let i=0; i<t.casillas.length; i++) {
      const c=i%t.columnas, x=c*l, y=Math.floor(i/t.columnas)*l;
      ctx.fillStyle=["#fffcdd12","#14dfff60","#043f1b88","#ffd88244"][t.casillas[i]];
      ctx.fillRect(x,y,l,l);
      if (c+1<t.columnas && Math.abs(t.alturas[i]-t.alturas[i+1])>DESNIVEL_QUE_GOLPEA) {
        ctx.moveTo(x+l,y);
        ctx.lineTo(x+l,y+l);
      }
      if (i+t.columnas<t.alturas.length && Math.abs(t.alturas[i]-t.alturas[i+t.columnas])>DESNIVEL_QUE_GOLPEA) {
        ctx.moveTo(x,y+l);
        ctx.lineTo(x+l,y+l);
      }
    }
    ctx.lineWidth=l*.22;
    ctx.strokeStyle="#271b12";
    ctx.stroke();
    // El numero de altura, si la casilla es lo bastante grande para leerlo.
    if (l >= 13 * this.densidad) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#16210b";
      ctx.lineWidth = this.densidad*2;
      ctx.font = `${Math.round(l * 0.55)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      t.alturas.forEach((h, i) => {
        if (!h) return;
        const x=((i%t.columnas)+.5)*l, y=(Math.floor(i/t.columnas)+.55)*l;
        ctx.strokeText(String(h), x, y);
        ctx.fillText(String(h), x, y);
      });
    }
    if (!pincel) return;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5 * this.densidad;
    ctx.beginPath();
    if (pincel.radio === 0) {
      const i = t.indice(pincel.x, pincel.y);
      ctx.rect((i % t.columnas) * l, Math.floor(i / t.columnas) * l, l, l);
    } else ctx.arc(pincel.x * e, pincel.y * e, pincel.radio * e, 0, 7);
    ctx.stroke();
  }

  /** Nombre de cada edificio sobre el lugar que modifico. */
  pintarMarcas(t: Terreno, cfg: Config): void {
    const { ctx, lienzo } = this;
    const e = lienzo.width / cfg.ancho;
    const alto = 18 * this.densidad;
    ctx.font = `600 ${12 * this.densidad}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const puestas: [number, number, number][] = [];
    for (const m of t.marcas) {
      if (m.nombre === "Puente" && t.casillas[t.indice(m.x,m.y)] !== PUENTE) continue;
      const [mx,my]=proyectar(this.relieve,m.x,m.y);
      const w = ctx.measureText(m.nombre).width + 12 * this.densidad;
      const x = Math.min(lienzo.width - w / 2, Math.max(w / 2, mx * e));
      let y = Math.min(lienzo.height - alto / 2, Math.max(alto / 2, my * e));
      // Si cae sobre otra etiqueta, baja una linea.
      while (puestas.some(([ox, oy, ow]) => Math.abs(ox - x) < (ow + w) / 2 && Math.abs(oy - y) < alto)) y += alto;
      puestas.push([x, y, w]);
      ctx.fillStyle = "#15110ee0";
      ctx.fillRect(x - w / 2, y - alto / 2, w, alto);
      ctx.fillStyle = this.colores(m.bando)[INFANTERIA];
      ctx.fillRect(x - w / 2, y + alto / 2 - 2 * this.densidad, w, 2 * this.densidad);
      ctx.fillStyle = "#fff";
      ctx.fillText(m.nombre, x, y);
    }
  }

  /** Lo que la IA encontro en el mapa: pasos, alturas y flancos. Con el rojo, la lectura viene espejada. */
  pintarLectura({ pasos, alturas, flancos }: Lectura, bando: Bando): void {
    const lado = (x: number) => (bando === AZUL ? x : CONFIG.ancho - x);
    const { ctx, densidad } = this;
    const e = this.lienzo.width / CONFIG.ancho;
    ctx.save();
    ctx.lineWidth = 3 * densidad;
    ctx.strokeStyle = "#ffcf49";
    ctx.setLineDash([8 * densidad, 6 * densidad]);
    for (const { lado: borde, medio, fondo } of flancos) {
      ctx.beginPath();
      for (const p of [{ x: 44, y: borde === "norte" ? 12 : CONFIG.alto - 12 }, medio, fondo]) {
        const [x, y] = proyectar(this.relieve, lado(p.x), p.y);
        ctx.lineTo(x * e, y * e);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const etiqueta = (p: { x: number; y: number }, texto: string) => {
      const [x, y] = proyectar(this.relieve, lado(p.x), p.y);
      ctx.font = `600 ${13 * densidad}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const w = ctx.measureText(texto).width + 14 * densidad;
      const cx = Math.min(this.lienzo.width - w / 2, Math.max(w / 2, x * e));
      ctx.fillStyle = "#061522ee";
      ctx.fillRect(cx - w / 2, y * e - 11 * densidad, w, 22 * densidad);
      ctx.fillStyle = "#ffcf49";
      ctx.fillText(texto, cx, y * e);
    };
    for (const p of pasos) etiqueta(p, `Paso, ${p.ancho} m`);
    for (const a of alturas) etiqueta(a, `Altura, +${a.ventaja.toLocaleString("es", { maximumFractionDigits: 1 })}`);
    for (const f of flancos) etiqueta(f.medio, f.demora < 1.1 ? "Flanco libre" : `Flanco, ${Math.round((f.demora - 1) * 100)} % más lento`);
    ctx.restore();
  }

  /** Sectores y contornos de los bloques, encima de lo ya pintado. `espiado`: lo que se conoce de los batallones de un bando, si no es todo. */
  pintarDespliegue(d: Despliegue, cfg: Config, elegido: object | null, espiado: { bando: Bando; vistos: Visto[] } | null): void {
    const { ctx } = this;
    const e = this.lienzo.width / cfg.ancho;
    for (const bando of [AZUL, ROJO] as const) {
      const [izq, der] = sector(bando, cfg);
      const limite = (bando === AZUL ? der : izq) * e;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = bando === this.goblins ? COLORES_GOBLIN[INFANTERIA] : bando === AZUL ? "#22afff" : "#ff3828";
      ctx.lineWidth = e * .57;
      ctx.setLineDash([e*2.15,e*1.12]);
      ctx.beginPath();
      // El límite también sube por el terreno, como los soldados del sector.
      for (let y=0;y<=cfg.alto;y++) {
        const [u,v]=proyectar(this.relieve,limite/e,y);
        ctx.lineTo(u*e,v*e);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [k, b] of d[bando].entries()) {
        const visto = bando === espiado?.bando ? espiado.vistos[k] : undefined;
        if (visto && !visto.tipo) {
          this.sinIdentificar(b, bando);
          continue;
        }
        ctx.fillStyle = ctx.strokeStyle = this.colores(bando)[b.tipo];
        const { mx, my } = medidas(b, cfg);
        const [bx,by]=proyectar(this.relieve,b.x,b.y);
        const caja = [(bx - mx) * e, (by - my) * e, mx * 2 * e, my * 2 * e] as const;
        ctx.globalAlpha = 1;
        if (b === elegido) {
          ctx.fillStyle="#fff6cb44";
          ctx.strokeStyle="#fff6cb";
          ctx.lineWidth=.35*e;
          ctx.fillRect(...caja);
          ctx.strokeRect(...caja);
        }
        const ancho = 5.8*e;
        const xBandera=Math.max(0, Math.min(this.lienzo.width-ancho, caja[0]-.6*e));
        ctx.drawImage(this.bandera(bando),xBandera,Math.max(.25*e,caja[1]-5.4*e),ancho,7.4*e);
        if (visto && !(visto.rutaCompleta && visto.comportamiento)) {
          // La marca del batallon dice lo que se sabe: que va a hacer, o nada.
          const tam = Math.min(32 * this.densidad, mx * 1.7 * e);
          if (visto.comportamiento) this.icono(ICONOS[b.comportamiento], bx * e, by * e, tam, bando, b.comportamiento === "asalto", "#fff3ca");
          else this.letra("?", bx * e, by * e, tam, bando, "#fff3ca");
          continue;
        }
        const final = b.ruta?.at(-1);
        const zona = (COMPORTAMIENTOS[b.comportamiento] as Comportamiento).zona;
        if (b === elegido && zona !== undefined) {
          ctx.setLineDash([6 * this.densidad, 5 * this.densidad]);
          ctx.beginPath();
          const punto = final ?? b;
          const [x,y]=proyectar(this.relieve,punto.x,punto.y);
          ctx.roundRect((x - mx - zona) * e, (y - my - zona) * e, (mx + zona) * 2 * e, (my + zona) * 2 * e, zona * e);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        this.icono(final ? RUTA : ICONOS[b.comportamiento], bx * e, by * e, Math.min(32 * this.densidad, mx * 1.7 * e), bando, final !== undefined || b.comportamiento === "asalto", "#fff3ca");
      }
    }
    // Las rutas van al final para que ningun batallon las tape.
    for (const bando of [AZUL, ROJO] as const) {
      for (const [k, b] of d[bando].entries()) {
        const visto = bando === espiado?.bando ? espiado.vistos[k] : undefined;
        if (!visto) {
          if (b.ruta?.length) this.pintarRuta(b, b.ruta, bando, b === elegido);
        } else if (visto.comportamiento && (visto.ruta.length || !visto.rutaCompleta)) this.pintarRuta(b, visto.ruta, bando, true, !visto.rutaCompleta);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Un estandarte igual para todos: el tamanio del batallon delataria que tropa es. */
  private sinIdentificar(b: Bloque, bando: 0 | 1): void {
    const e = this.lienzo.width / CONFIG.ancho;
    const [x, y] = proyectar(this.relieve, b.x, b.y);
    const ancho = 11 * e;
    const alto = ancho * 7.4 / 5.8;
    this.ctx.globalAlpha = 1;
    this.ctx.drawImage(this.bandera(bando), x * e - ancho / 2, Math.max(0, y * e - alto * .75), ancho, alto);
    this.letra("?", x * e, y * e, Math.max(7 * e, 24 * this.densidad), bando, "#fff3ca");
  }

  /** Punteado: marcha sin pelear. Continuo: pelea en el camino. El ultimo punto muestra que hace al llegar, o "?" si `sigue` y no se sabe. */
  private pintarRuta(b: Bloque, ruta: Tramo[], bando: 0 | 1, elegida: boolean, sigue = false): void {
    const { ctx, densidad } = this;
    const e = this.lienzo.width / CONFIG.ancho;
    const color = this.colores(bando)[b.tipo];
    const alfa = elegida ? 1 : 0.7;
    ctx.lineCap = "round";
    let [ax, ay] = proyectar(this.relieve, b.x, b.y);
    for (const [k, t] of ruta.entries()) {
      const [px, py] = proyectar(this.relieve, t.x, t.y);
      const cortado = this.relieve && !tramoTransitable(this.relieve, b.tipo, ruta[k - 1] ?? b, t);
      // Un borde oscuro debajo, para que se lea sobre el pasto y sobre el agua.
      for (const [tinta, grosor] of [["#0b0f14", 6], [cortado ? "#ff534a" : color, 3]] as const) {
        ctx.globalAlpha = alfa;
        ctx.strokeStyle = tinta;
        ctx.lineWidth = grosor * densidad;
        ctx.setLineDash(t.modo === "marchar" ? [1 * densidad, 9 * densidad] : []);
        ctx.beginPath();
        ctx.moveTo(ax * e, ay * e);
        ctx.lineTo(px * e, py * e);
        ctx.stroke();
      }
      if (cortado) this.letra("!", (ax + px) * e / 2, (ay + py) * e / 2, 20 * densidad, bando, "#ff534a");
      [ax, ay] = [px, py];
    }
    if (sigue && !ruta.length) {
      // Todavia no se conoce ningun movimiento: el "?" va pegado a la marca del batallon.
      const lado = Math.min(32 * densidad, medidas(b, CONFIG).mx * 1.7 * e) * .55;
      this.letra("?", ax * e + lado, ay * e - lado, 18 * densidad, bando, "#fff3ca");
    } else if (sigue) {
      // Apunta siempre hacia el rival y mide lo mismo: no dice nada de lo que falta.
      const hasta = Math.min(CONFIG.ancho - 4, Math.max(4, ax + (bando === AZUL ? 15 : -15)));
      ctx.setLineDash([5 * densidad, 5 * densidad]);
      for (const [tinta, grosor] of [["#0b0f14", 5], ["#fff3ca", 2]] as const) {
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = tinta;
        ctx.lineWidth = grosor * densidad;
        ctx.beginPath();
        ctx.moveTo(ax * e, ay * e);
        ctx.lineTo(hasta * e, ay * e);
        ctx.stroke();
      }
      this.letra("?", hasta * e, ay * e, 22 * densidad, bando, "#fff3ca");
    }
    ctx.setLineDash([]);
    ctx.lineCap = "butt";
    ruta.forEach((t, k) => {
      const [px, py] = proyectar(this.relieve, t.x, t.y);
      if (k === ruta.length - 1 && !sigue) {
        this.icono(ICONOS[b.comportamiento], px * e, py * e, 30 * densidad, bando, b.comportamiento === "asalto", color);
        return;
      }
      this.letra(String(k + 1), px * e, py * e, 22 * densidad, bando, color);
    });
  }

  /** Un numero o un "?" dentro de un circulo. */
  private letra(texto: string, x: number, y: number, tam: number, bando: 0 | 1, borde: string): void {
    const { ctx, densidad } = this;
    ctx.save();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.fondoInsignia(bando);
    ctx.strokeStyle = borde;
    ctx.lineWidth = 2 * densidad;
    ctx.beginPath();
    ctx.arc(x, y, tam / 2, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${tam * .6}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(texto, x, y);
    ctx.restore();
  }

  private icono(trazo: string, x: number, y: number, tam: number, bando: 0 | 1, orientar: boolean, borde?: string): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.translate(x, y);
    ctx.fillStyle = this.fondoInsignia(bando) + "ef";
    ctx.beginPath();
    ctx.arc(0, 0, tam / 2, 0, 7);
    ctx.fill();
    if (borde) {
      ctx.strokeStyle = borde;
      ctx.lineWidth = tam * .045;
      ctx.stroke();
    }
    ctx.scale((tam * 0.68) / 24, (tam * 0.68) / 24);
    ctx.translate(-12, -12);
    // La flecha de Asalto mira al rival.
    if (orientar && bando === ROJO) ctx.transform(-1, 0, 0, 1, 24, 0);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2.6;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.stroke(new Path2D(trazo));
    ctx.restore();
  }
}
