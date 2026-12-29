import { COMPORTAMIENTOS, type Comportamiento } from "./comportamientos.ts";
import { medidas, sector } from "./despliegue.ts";
import { AZUL, INFANTERIA, MAGO, ROJO, TIPOS, type Batalla, type Config, type Despliegue } from "./motor.ts";
import { BOSQUE, CASILLA, DESNIVEL_QUE_GOLPEA, RIO, type Terreno, type TipoTerreno } from "./terreno.ts";
import { BANDERA, COLORES, ESCALAS, ICONOS, tonoAltura, VISTA_TERRENO } from "./unidades.ts";

/** Pasos que tarda en verse volar una flecha. Es solo visual: el danio ya se aplico. */
const VUELO = 7;
/** Pasos que dura en pantalla la explosion de un hechizo. */
const ESTALLIDO = 8;

/** Dibuja el estado; nunca lo modifica. */
export class Dibujo {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly lienzo: HTMLCanvasElement;
  private flechas: { x: number; y: number; hx: number; hy: number; bando: number; tipo: number; paso: number }[] = [];
  private readonly fondo = { lienzo: document.createElement("canvas"), terreno: null as Terreno | null, version: -1 };
  private antesX = new Float64Array(0);
  private antesY = new Float64Array(0);

  constructor(lienzo: HTMLCanvasElement) {
    this.lienzo = lienzo;
    this.ctx = lienzo.getContext("2d")!;
  }

  /** Guarda las posiciones previas al paso, para suavizar el movimiento entre pasos. */
  recordar(b: Batalla): void {
    this.antesX = b.x.slice();
    this.antesY = b.y.slice();
  }

  olvidarFlechas(): void {
    this.flechas = [];
  }

  /** Suma las flechas del ultimo paso. Llamar despues de cada avanzar(). */
  anotarFlechas(b: Batalla): void {
    this.flechas = this.flechas.filter((f) => b.paso - f.paso < VUELO + ESTALLIDO);
    if (b.resultado !== null) return this.olvidarFlechas(); // que no queden congeladas en el aire
    for (const [i, j] of b.disparos) {
      this.flechas.push({ x: b.x[i], y: b.y[i], hx: b.x[j], hy: b.y[j], bando: b.bando[i], tipo: b.tipo[i], paso: b.paso });
    }
  }

  /** `alfa` va de 0 (paso anterior) a 1 (paso actual). */
  pintar(b: Batalla, alfa: number): void {
    const { lienzo, ctx } = this;
    const w = Math.round(lienzo.clientWidth * devicePixelRatio);
    const h = Math.round((w * b.cfg.alto) / b.cfg.ancho);
    if (lienzo.width !== w || lienzo.height !== h) {
      lienzo.width = w;
      lienzo.height = h;
    }
    const escala = w / b.cfg.ancho;
    this.pintarTerreno(b.terreno, escala);
    const lado = Math.max(1, b.cfg.separacion * 0.85 * escala);
    for (const bando of [AZUL, ROJO] as const) {
      for (const tipo of TIPOS) {
        ctx.fillStyle = COLORES[bando][tipo];
        const l = lado * ESCALAS[tipo];
        for (let i = 0; i < b.total; i++) {
          if (b.bando[i] !== bando || b.tipo[i] !== tipo || b.vida[i] <= 0) continue;
          const x = this.antesX[i] + (b.x[i] - this.antesX[i]) * alfa;
          const y = this.antesY[i] + (b.y[i] - this.antesY[i]) * alfa;
          ctx.fillRect(x * escala - l / 2, y * escala - l / 2, l, l);
        }
      }
    }
    // Una flecha es un trazo corto que recorre el camino entre el tirador y el blanco.
    ctx.lineWidth = Math.max(1, 0.3 * escala);
    for (const f of this.flechas) {
      const t = (b.paso - f.paso + alfa) / VUELO;
      const color = COLORES[f.bando as 0 | 1][f.tipo as 0 | 1 | 2 | 3];
      if (f.tipo === MAGO) {
        // Una bola que viaja y al llegar estalla marcando el area afectada.
        const s = ((t - 1) * VUELO) / ESTALLIDO;
        if (s >= 1) continue;
        const radio = b.atributos[f.bando as 0 | 1][MAGO].radio ?? 1;
        ctx.fillStyle = color;
        ctx.globalAlpha = t < 1 ? 1 : 0.5 * (1 - s);
        ctx.beginPath();
        const u = Math.min(1, t);
        ctx.arc((f.x + (f.hx - f.x) * u) * escala, (f.y + (f.hy - f.y) * u) * escala, (t < 1 ? 0.7 : radio) * escala, 0, 7);
        ctx.fill();
        ctx.globalAlpha = 1;
        continue;
      }
      if (t >= 1) continue;
      const cola = Math.max(0, t - 0.15);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo((f.x + (f.hx - f.x) * cola) * escala, (f.y + (f.hy - f.y) * cola) * escala);
      ctx.lineTo((f.x + (f.hx - f.x) * t) * escala, (f.y + (f.hy - f.y) * t) * escala);
      ctx.stroke();
    }
  }

  /** El terreno se dibuja una vez y se reutiliza hasta que cambia el mapa o el tamanio. */
  private pintarTerreno(t: Terreno, e: number): void {
    const { width, height } = this.lienzo;
    const f = this.fondo;
    if (f.terreno !== t || f.version !== t.version || f.lienzo.width !== width || f.lienzo.height !== height) {
      f.lienzo.width = width;
      f.lienzo.height = height;
      f.terreno = t;
      f.version = t.version;
      this.trazarTerreno(f.lienzo.getContext("2d")!, t, e);
    }
    this.ctx.drawImage(f.lienzo, 0, 0);
  }

  private trazarTerreno(ctx: CanvasRenderingContext2D, t: Terreno, e: number): void {
    const l = CASILLA * e;
    for (let i = 0; i < t.casillas.length; i++) {
      const tipo = t.casillas[i] as TipoTerreno;
      const x = Math.floor((i % t.columnas) * l);
      const y = Math.floor(Math.floor(i / t.columnas) * l);
      const lado = Math.ceil(l) + 1;
      ctx.fillStyle = VISTA_TERRENO[tipo].color;
      ctx.fillRect(x, y, lado, lado);
      // Detalle fijo por casilla: copas de arboles u olas.
      const azar = ((i * 2654435761) >>> 0) / 2 ** 32;
      ctx.fillStyle = VISTA_TERRENO[tipo].detalle;
      if (tipo === BOSQUE) {
        ctx.beginPath();
        ctx.arc(x + l * (0.3 + azar * 0.15), y + l * 0.35, l * 0.24, 0, 7);
        ctx.arc(x + l * 0.72, y + l * (0.6 + azar * 0.15), l * 0.2, 0, 7);
        ctx.fill();
      } else if (tipo === RIO) {
        ctx.fillRect(x + l * azar * 0.5, y + l * 0.3, l * 0.4, Math.max(1, l * 0.08));
        ctx.fillRect(x + l * (0.5 - azar * 0.4), y + l * 0.7, l * 0.4, Math.max(1, l * 0.08));
      }
      // Cuanto mas alto, mas claro.
      if (t.alturas[i]) {
        ctx.fillStyle = tonoAltura(t.alturas[i]);
        ctx.fillRect(x, y, Math.floor(((i % t.columnas) + 1) * l) - x, Math.floor((Math.floor(i / t.columnas) + 1) * l) - y);
      }
    }
    // Bordes entre alturas: linea fina en las laderas, gruesa donde la infanteria ya no pasa.
    const borde = (a: number, b: number, x0: number, y0: number, x1: number, y1: number) => {
      const salto = Math.abs(t.alturas[a] - t.alturas[b]);
      if (!salto) return;
      const pared = salto > DESNIVEL_QUE_GOLPEA;
      ctx.strokeStyle = pared ? "#0b0806" : "#0000003d";
      ctx.lineWidth = Math.max(1, l * (pared ? 0.26 : 0.06 * salto));
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    ctx.lineCap = "square";
    for (let f = 0; f < t.filas; f++) for (let c = 0; c < t.columnas; c++) {
      const i = f * t.columnas + c;
      if (c + 1 < t.columnas) borde(i, i + 1, (c + 1) * l, f * l, (c + 1) * l, (f + 1) * l);
      if (f + 1 < t.filas) borde(i, i + t.columnas, c * l, (f + 1) * l, (c + 1) * l, (f + 1) * l);
    }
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
    // El numero de altura, si la casilla es lo bastante grande para leerlo.
    const l = CASILLA * e;
    if (l >= 13 * devicePixelRatio) {
      ctx.fillStyle = "#ffffffb0";
      ctx.font = `${Math.round(l * 0.55)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      t.alturas.forEach((h, i) => {
        if (h) ctx.fillText(String(h), ((i % t.columnas) + 0.5) * l, (Math.floor(i / t.columnas) + 0.55) * l);
      });
    }
    if (!pincel) return;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5 * devicePixelRatio;
    ctx.beginPath();
    ctx.arc(pincel.x * e, pincel.y * e, pincel.radio * e, 0, 7);
    ctx.stroke();
  }

  /** Nombre de cada edificio sobre el lugar que modifico. */
  pintarMarcas(t: Terreno, cfg: Config): void {
    const { ctx, lienzo } = this;
    const e = lienzo.width / cfg.ancho;
    const alto = 18 * devicePixelRatio;
    ctx.font = `600 ${12 * devicePixelRatio}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const puestas: [number, number, number][] = [];
    for (const m of t.marcas) {
      const w = ctx.measureText(m.nombre).width + 12 * devicePixelRatio;
      const x = Math.min(lienzo.width - w / 2, Math.max(w / 2, m.x * e));
      let y = Math.min(lienzo.height - alto / 2, Math.max(alto / 2, m.y * e));
      // Si cae sobre otra etiqueta, baja una linea.
      while (puestas.some(([ox, oy, ow]) => Math.abs(ox - x) < (ow + w) / 2 && Math.abs(oy - y) < alto)) y += alto;
      puestas.push([x, y, w]);
      ctx.fillStyle = "#15110ee0";
      ctx.fillRect(x - w / 2, y - alto / 2, w, alto);
      ctx.fillStyle = COLORES[m.bando][INFANTERIA];
      ctx.fillRect(x - w / 2, y + alto / 2 - 2 * devicePixelRatio, w, 2 * devicePixelRatio);
      ctx.fillStyle = "#fff";
      ctx.fillText(m.nombre, x, y);
    }
  }

  /** Sectores y contornos de los bloques, encima de lo ya pintado. */
  pintarDespliegue(d: Despliegue, cfg: Config, elegido: object | null): void {
    const { ctx } = this;
    const e = this.lienzo.width / cfg.ancho;
    for (const bando of [AZUL, ROJO] as const) {
      const [izq, der] = sector(bando, cfg);
      ctx.fillStyle = COLORES[bando][INFANTERIA];
      ctx.globalAlpha = 0.09;
      ctx.fillRect(izq * e, 0, (der - izq) * e, cfg.alto * e);
      for (const b of d[bando]) {
        ctx.fillStyle = ctx.strokeStyle = COLORES[bando][b.tipo];
        const { mx, my } = medidas(b, cfg);
        const caja = [(b.x - mx) * e, (b.y - my) * e, mx * 2 * e, my * 2 * e] as const;
        ctx.globalAlpha = b === elegido ? 0.35 : 0.12;
        ctx.fillRect(...caja);
        ctx.globalAlpha = b === elegido ? 1 : 0.6;
        ctx.lineWidth = devicePixelRatio * (b === elegido ? 2 : 1);
        ctx.strokeRect(...caja);
        const zona = (COMPORTAMIENTOS[b.comportamiento] as Comportamiento).zona;
        if (b === elegido && zona !== undefined) {
          ctx.setLineDash([6 * devicePixelRatio, 5 * devicePixelRatio]);
          ctx.beginPath();
          const { x, y } = b.puesto ?? b;
          ctx.roundRect((x - mx - zona) * e, (y - my - zona) * e, (mx + zona) * 2 * e, (my + zona) * 2 * e, zona * e);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        this.icono(ICONOS[b.comportamiento], b.x * e, b.y * e, Math.min(26 * devicePixelRatio, mx * 1.7 * e), bando, b.comportamiento === "asalto");
      }
    }
    // Las banderas van al final para que ningun batallon las tape.
    for (const bando of [AZUL, ROJO] as const) {
      for (const b of d[bando]) {
        if (!b.puesto) continue;
        ctx.strokeStyle = COLORES[bando][b.tipo];
        ctx.globalAlpha = b === elegido ? 1 : 0.55;
        ctx.lineWidth = 1.5 * devicePixelRatio;
        ctx.setLineDash([3 * devicePixelRatio, 4 * devicePixelRatio]);
        ctx.beginPath();
        ctx.moveTo(b.x * e, b.y * e);
        ctx.lineTo(b.puesto.x * e, b.puesto.y * e);
        ctx.stroke();
        ctx.setLineDash([]);
        this.icono(BANDERA, b.puesto.x * e, b.puesto.y * e, 28 * devicePixelRatio, bando, false, COLORES[bando][b.tipo]);
      }
    }
    ctx.globalAlpha = 1;
  }

  private icono(trazo: string, x: number, y: number, tam: number, bando: 0 | 1, orientar: boolean, borde?: string): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.translate(x, y);
    ctx.fillStyle = bando === AZUL ? "#10243a" : "#3a1410";
    ctx.beginPath();
    ctx.arc(0, 0, tam / 2, 0, 7);
    ctx.fill();
    if (borde) {
      ctx.strokeStyle = borde;
      ctx.lineWidth = 2 * devicePixelRatio;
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
