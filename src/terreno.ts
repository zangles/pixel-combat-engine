/** Grilla de terreno: un tipo y una altura por casilla. Puro, igual que el motor. */
import { largo } from "./azar.ts";
import type { PorTipo, Tipo } from "./tipos.ts";

export const SUELO = 0;
export const RIO = 1;
export const BOSQUE = 2;
// El código del terreno se guarda en los mapas y en las repeticiones.
// Un puente se pisa como suelo, pero no se deduce de una interrupción del río.
export const PUENTE = 3;
export const TERRENOS = [SUELO, RIO, BOSQUE, PUENTE] as const;
export type TipoTerreno = typeof TERRENOS[number];

/** Lado de una casilla, en metros. */
export const CASILLA = 4;

/** Fraccion de la velocidad normal: [infanteria, arqueros, caballeria, magos]. Provisorios. */
export const VELOCIDAD: [suelo: PorTipo<number>, rio: PorTipo<number>, bosque: PorTipo<number>, puente: PorTipo<number>] = [
  [1, 1, 1, 1],
  [0.35, 0.35, 0.4, 1],
  [0.7, 0.8, 0.25, 0.7],
  [1, 1, 1, 1],
];
/** Metros de bosque que una flecha atraviesa como mucho. Los hechizos no se frenan. */
export const BOSQUE_QUE_CRUZA_UNA_FLECHA = 8;

export const ALTURA_MAXIMA = 5;
/** Desnivel que cada tipo puede subir o bajar entre dos casillas vecinas. Con mas que eso es una pared. */
export const DESNIVEL_QUE_PASA: PorTipo<number> = [2, 2, 1, 2];
/** Desnivel maximo para golpear cuerpo a cuerpo. */
export const DESNIVEL_QUE_GOLPEA = 2;
/** Cuanto cambia el alcance a distancia por cada nivel de diferencia con el objetivo. */
const ALCANCE_POR_NIVEL = 0.1;
/** Cuanto cuesta subir: con 0.6, trepar un nivel lleva 1.6 veces mas tiempo que caminar en llano. */
const ESFUERZO_POR_NIVEL = 0.6;

export const alcanceDesde = (base: number, alturaAtacante: number, alturaObjetivo: number): number =>
  base * (1 + ALCANCE_POR_NIVEL * (alturaAtacante - alturaObjetivo));
/** Fraccion de la velocidad al pasar a una casilla `desnivel` niveles mas alta. Bajar no cuesta ni ayuda. */
export const ritmoCuesta = (desnivel: number): number => 1 / (1 + ESFUERZO_POR_NIVEL * Math.max(0, desnivel));

/** Un edificio que dejo su huella en el mapa. Solo informa: el efecto ya esta en las casillas. */
export interface Marca {
  nombre: string;
  bando: 0 | 1;
  x: number;
  y: number;
}

/** Fraccion de la velocidad en un terreno. `dominio`: parte del freno que se ignora; negativo, frena mas. */
export const ritmoEn = (t: TipoTerreno, tipo: Tipo, dominio = 0): number =>
  dominio === 0 ? VELOCIDAD[t][tipo] : Math.max(0.05, 1 - (1 - VELOCIDAD[t][tipo]) * (1 - dominio));

/** Planta transitable, en casillas. El arco no forma parte de esta superficie. */
export interface Puente {
  x: number;
  y: number;
  largo: number;
  ancho: number;
}

export class Terreno {
  readonly columnas: number;
  readonly filas: number;
  readonly casillas: Uint8Array;
  readonly alturas: Uint8Array;
  marcas: Marca[] = [];
  /** Cambia con cada pincelada, para saber cuando volver a dibujar. */
  version = 0;

  constructor(ancho: number, alto: number, casillas?: Uint8Array, alturas?: Uint8Array) {
    this.columnas = Math.ceil(ancho / CASILLA);
    this.filas = Math.ceil(alto / CASILLA);
    this.casillas = casillas ?? new Uint8Array(this.columnas * this.filas);
    this.alturas = alturas ?? new Uint8Array(this.columnas * this.filas);
    if (this.casillas.length !== this.columnas * this.filas || this.alturas.length !== this.casillas.length) throw new Error("La grilla no coincide con el mapa");
  }

  /** El mismo mapa visto desde el otro lado: izquierda y derecha cambiadas. Sin las marcas de los edificios. */
  espejado(): Terreno {
    const girar = (de: Uint8Array) => de.map((_, i) => de[i - (i % this.columnas) + this.columnas - 1 - (i % this.columnas)]);
    return new Terreno(this.columnas * CASILLA, this.filas * CASILLA, girar(this.casillas), girar(this.alturas));
  }

  get llano(): boolean {
    return this.casillas.every((c) => c === SUELO || c === PUENTE) && this.alturas.every((h) => h === this.alturas[0]);
  }

  indice(x: number, y: number): number {
    const c = Math.min(this.columnas - 1, Math.max(0, Math.floor(x / CASILLA)));
    const f = Math.min(this.filas - 1, Math.max(0, Math.floor(y / CASILLA)));
    return f * this.columnas + c;
  }

  velocidad(x: number, y: number, tipo: Tipo, dominio = 0): number {
    return ritmoEn(this.casillas[this.indice(x, y)] as TipoTerreno, tipo, dominio);
  }

  altura(x: number, y: number): number {
    return this.alturas[this.indice(x, y)];
  }

  /** Se puede pasar de una casilla a su vecina? Vale igual para subir y para bajar. */
  comunica(desde: number, hasta: number, tipo: Tipo): boolean {
    return this.sinPared(desde, hasta, DESNIVEL_QUE_PASA[tipo]);
  }

  /** Entre vecinas diagonales deben estar abiertos los dos caminos por los lados del vertice. */
  sinPared(desde: number, hasta: number, limite: number): boolean {
    if (desde === hasta) return true;
    const { alturas, columnas } = this;
    const a = alturas[desde], b = alturas[hasta];
    if (Math.abs(a - b) > limite) return false;
    const dx = (hasta % columnas) - (desde % columnas);
    const dy = hasta - desde - dx;
    if (Math.abs(dx) > 1 || Math.abs(dy) > columnas) return false;
    if (dx === 0 || dy === 0) return true;
    const lateralX = alturas[desde + dx], lateralY = alturas[desde + dy];
    return Math.abs(a - lateralX) <= limite && Math.abs(b - lateralX) <= limite &&
      Math.abs(a - lateralY) <= limite && Math.abs(b - lateralY) <= limite;
  }

  /** Recorre un segmento cada 2 m y corta apenas `ver` devuelve false. */
  private recorrer(x0: number, y0: number, x1: number, y1: number, ver: (casilla: number, previa: number, metros: number) => boolean): boolean {
    const d = largo(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / 2));
    let previa = this.indice(x0, y0);
    for (let k = 1; k <= n; k++) {
      const casilla = this.indice(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
      if (!ver(casilla, previa, d / n)) return false;
      previa = casilla;
    }
    return true;
  }

  /** Se puede ir en linea recta, aunque sea lento? */
  pasable(x0: number, y0: number, x1: number, y1: number, tipo: Tipo): boolean {
    return this.recorrer(x0, y0, x1, y1, (c, previa) => this.comunica(previa, c, tipo));
  }

  /** Se puede ir en linea recta sin pisar nada que frene a este tipo ni subir? */
  caminoLibre(x0: number, y0: number, x1: number, y1: number, tipo: Tipo, dominio = 0): boolean {
    return this.recorrer(
      x0, y0, x1, y1,
      (c, previa) =>
        ritmoEn(this.casillas[c] as TipoTerreno, tipo, dominio) >= 1 && this.alturas[c] <= this.alturas[previa] && this.comunica(previa, c, tipo),
    );
  }

  /** Una flecha entre estos dos puntos llega, o la frenan los arboles? */
  tiroLibre(x0: number, y0: number, x1: number, y1: number): boolean {
    let bosque = 0;
    return this.recorrer(x0, y0, x1, y1, (c, _previa, metros) => {
      if (this.casillas[c] === BOSQUE) bosque += metros;
      return bosque <= BOSQUE_QUE_CRUZA_UNA_FLECHA;
    });
  }

  /**
   * Lleva un circulo a `nivel`. Con `suave`, las casillas de alrededor se acomodan para que quede una ladera de un
   * nivel por casilla; sin eso, el borde puede quedar como barranco.
   */
  pintarAltura(x: number, y: number, radio: number, nivel: number, suave: boolean): void {
    const centro = x >= 0 && y >= 0 && x < this.columnas * CASILLA && y < this.filas * CASILLA ? this.indice(x, y) : -1;
    for (let f = 0; f < this.filas; f++) for (let c = 0; c < this.columnas; c++) {
      const i = f * this.columnas + c;
      const lejos = i === centro ? 0 : Math.max(0, largo((c + 0.5) * CASILLA - x, (f + 0.5) * CASILLA - y) - radio);
      if (lejos === 0) this.alturas[i] = nivel;
      else if (suave) {
        const margen = Math.ceil(lejos / CASILLA);
        this.alturas[i] = Math.min(ALTURA_MAXIMA, nivel + margen, Math.max(0, nivel - margen, this.alturas[i]));
      }
    }
    this.version++;
  }

  /** Componentes conexas del terreno indicado dentro de una franja de filas. */
  private grupos(tipo: TipoTerreno, desde = 0, hasta = this.filas) {
    const vistos = new Uint8Array(this.casillas.length);
    const plantas: { planta: Puente; indices: number[] }[] = [];
    const w = this.columnas;
    for (let i=desde*w; i<hasta*w; i++) {
      if (this.casillas[i]!==tipo || vistos[i]) continue;
      let x=i%w, fin=x, y=Math.floor(i/w), sur=y;
      const cola = [i];
      vistos[i]=1;
      for (const j of cola) {
        const c=j%w, f=Math.floor(j/w);
        x=Math.min(x,c);
        fin=Math.max(fin,c);
        sur=Math.max(sur,f);
        for (const k of [j-w,j+w,c>0 ? j-1 : -1,c<w-1 ? j+1 : -1]) {
          if (k<desde*w || k>=hasta*w || this.casillas[k]!==tipo || vistos[k]) continue;
          vistos[k]=1;
          cola.push(k);
        }
      }
      plantas.push({planta:{x,y,largo:fin-x+1,ancho:sur-y+1}, indices:cola});
    }
    return plantas;
  }

  /** Límites de cada tramo de río para emplazar el edificio Puente. */
  cauces(y: number, ancho: number): Puente[] {
    return this.grupos(RIO, y, y + ancho).map(({planta}) => planta);
  }

  /** Sólo se dibujan rectángulos marcados explícitamente como puente. */
  puentes(): Puente[] {
    return this.grupos(PUENTE)
      .filter(({planta,indices})=>planta.largo*planta.ancho===indices.length)
      .map(({planta})=>planta);
  }

  /** Al generar, completar las esquinas sobre tierra firme. Si el jugador recorta
   * un puente o hay agua intermedia, conservar sólo el mayor rectángulo intacto.
   * Las losas sobrantes pasan a tierra, sin alterar su velocidad. */
  rectificarPuentes(completar: boolean): void {
    if (!this.casillas.includes(PUENTE)) return;
    const w=this.columnas;
    let extendido = false;
    for (const {planta:p,indices} of this.grupos(PUENTE)) {
      if (indices.length===p.largo*p.ancho) continue;
      const grupo=new Set(indices);
      const fin=p.x+p.largo, sur=p.y+p.ancho;
      let firme=true;
      for (let f=p.y; f<sur; f++) for (let c=p.x; c<fin; c++) {
        const tipo=this.casillas[f*w+c];
        if (!grupo.has(f*w+c) && tipo!==SUELO) firme=false;
      }
      this.version++;
      if (completar && firme) {
        extendido = true;
        for (let f=p.y; f<sur; f++) this.casillas.fill(PUENTE,f*w+p.x,f*w+fin);
        continue;
      }
      let mejor:Puente={x:0,y:0,largo:0,ancho:0};
      for (let y=p.y; y<sur; y++) {
        const libres=new Uint8Array(p.largo).fill(1);
        for (let f=y; f<sur; f++) {
          let inicio=p.x;
          for (let c=p.x; c<fin; c++) {
            if (!grupo.has(f*w+c)) libres[c-p.x]=0;
            if (!libres[c-p.x]) inicio=c+1;
            const largo=c-inicio+1, ancho=f-y+1;
            if (largo*ancho>mejor.largo*mejor.ancho) mejor={x:inicio,y,largo,ancho};
          }
        }
      }
      for (let f=p.y; f<sur; f++) for (let c=p.x; c<fin; c++) {
        if (c>=mejor.x && c<mejor.x+mejor.largo && f>=mejor.y && f<mejor.y+mejor.ancho) continue;
        if (grupo.has(f*w+c)) this.casillas[f*w+c]=SUELO;
      }
    }
    // Al completar esquinas se pueden tocar dos puentes antes separados.
    if (extendido) this.rectificarPuentes(false);
  }

  /** El pincel de puente se arrastra de una esquina a la opuesta. */
  pintarPuente(x0:number,y0:number,x1:number,y1:number):void {
    const w=this.columnas;
    const a=this.indice(Math.min(x0,x1),Math.min(y0,y1));
    const b=this.indice(Math.max(x0,x1),Math.max(y0,y1));
    for (let f=Math.floor(a/w);f<=Math.floor(b/w);f++) this.casillas.fill(PUENTE,f*w+a%w,f*w+b%w+1);
    this.rectificarPuentes(false);
    this.version++;
  }

  /** Pinta un circulo de casillas alrededor de un punto del mapa. */
  pintar(x: number, y: number, radio: number, t: TipoTerreno): void {
    if (t===PUENTE) return this.pintarPuente(x,y,x,y);
    for (let f = 0; f < this.filas; f++) for (let c = 0; c < this.columnas; c++) {
      if (largo((c + 0.5) * CASILLA - x, (f + 0.5) * CASILLA - y) <= radio) this.casillas[f * this.columnas + c] = t;
    }
    if (x >= 0 && y >= 0 && x < this.columnas * CASILLA && y < this.filas * CASILLA) this.casillas[this.indice(x, y)] = t;
    this.rectificarPuentes(false);
    this.version++;
  }
}

/** Mapas de ejemplo. Espejados de izquierda a derecha, para no favorecer a un bando. */
export const MAPAS: Record<string, (ancho: number, alto: number) => Terreno> = {
  Albor: (ancho, alto) => new Terreno(ancho, alto),
  Valdepuente: (ancho, alto) => {
    const t = new Terreno(ancho, alto);
    for (let f = 0; f < t.filas; f++) {
      const puente = Math.abs(f + 0.5 - t.filas / 2) < 2;
      const medioAncho = 2.2 + 0.9 * Math.sin(f * 0.9);
      for (let c = 0; c < t.columnas; c++) if (Math.abs(c + 0.5 - t.columnas / 2) < medioAncho) t.casillas[f * t.columnas + c] = puente ? PUENTE : RIO;
    }
    t.rectificarPuentes(true);
    for (const g of [0, 1]) t.pintar(g ? ancho - 70 : 70, 20, 12, BOSQUE);
    return t;
  },
  Fresneda: (ancho, alto) => {
    const t = new Terreno(ancho, alto);
    t.pintar(ancho / 2, alto / 2, 15, BOSQUE);
    for (const [x, y, r] of [[72, 16, 15], [68, 88, 12]]) {
      t.pintar(x, y, r, BOSQUE);
      t.pintar(ancho - x, y, r, BOSQUE);
    }
    return t;
  },
  "Risco Alto": (ancho, alto) => {
    const t = new Terreno(ancho, alto);
    for (const [x, y] of [[74, 56], [62, 98]]) for (const cx of [x, ancho - x]) t.pintarAltura(cx, y, 7, 3, true);
    // Una cresta con dos pasos: por el resto no se puede trepar.
    for (let f = 0; f < t.filas; f++) {
      const paso = [6, 21].some((p) => Math.abs(f + 0.5 - p) < 2);
      for (const c of [23, 24, 25, 26]) t.alturas[f * t.columnas + c] = paso ? 1 : 5;
    }
    return t;
  },
};
