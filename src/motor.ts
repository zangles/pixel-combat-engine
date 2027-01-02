/**
 * Motor de combate. TypeScript puro: no conoce Canvas, DOM ni las reglas de Anverso.
 * Unidades: distancia en "metros" de mapa, tiempo en segundos.
 */
import { largo, type AzarConEstado } from "./azar.ts";
import { COMPORTAMIENTOS, type Comportamiento, type IdComportamiento } from "./comportamientos.ts";
import { aplicarModificadores, TODO_DESBLOQUEADO, type AtributosEnBatalla, type Modificador } from "./modificadores.ts";
import { calcularFlujo, regiones, type Flujo } from "./rutas.ts";
import { ALTURA_MAXIMA, alcanceDesde, CASILLA, DESNIVEL_QUE_GOLPEA, ritmoCuesta, Terreno } from "./terreno.ts";
import { ARQUERO, TRAMOS_MAXIMOS, type PorTipo, type Tipo } from "./tipos.ts";

export * from "./tipos.ts";

export interface Atributos {
  vida: number;
  danio: number;
  velocidad: number; // metros por segundo
  alcance: number; // distancia entre centros a la que puede golpear
  cadencia: number; // segundos entre golpes
  embestida?: number; // danio del primer golpe si llega corriendo sin que nada lo frene
  radio?: number; // el ataque alcanza a todos los rivales a esta distancia del blanco
}

export interface Config {
  ancho: number;
  alto: number;
  soldadosPorBloque: PorTipo<number>;
  filasPorBloque: PorTipo<number>; // soldados a lo largo del frente de cada bloque
  espaciado: number; // distancia entre soldados al desplegar
  separacion: number; // distancia minima entre dos soldados cualesquiera
  estorbo: number; // fraccion de la velocidad con un aliado justo adelante (1 = lo atraviesa empujando)
  atributos: PorTipo<Atributos>;
}

export interface Tropa {
  tipo: Tipo;
  soldados: number;
}

/** Un punto de la ruta y como se llega hasta el. */
export interface Tramo {
  x: number;
  y: number;
  /** marchar: ignora a todos hasta llegar. pelear: ataca a quien se cruce y despues sigue. */
  modo: "marchar" | "pelear";
}

/** Un grupo de soldados que se coloca junto. Solo existe en el despliegue: al empezar, cada soldado actua por su cuenta. */
export interface Bloque extends Tropa {
  x: number; // centro
  y: number;
  comportamiento: IdComportamiento;
  /** Por donde va antes de actuar segun su comportamiento. Valen tantos puntos como permita el modificador `ruta`: sin el, ninguno. */
  ruta?: Tramo[];
}
/** Bloques de cada bando, indexado por Bando. */
export type Despliegue = [Bloque[], Bloque[]];

/** Subirla cuando un cambio de reglas o de atributos haga que las batallas viejas ya no salgan iguales. */
export const VERSION_MOTOR = 8;
/** Las repeticiones de la versión 7 conservan los rodeos por terreno lento. */
export const versionReproducible = (v: number) => v === VERSION_MOTOR || v === 7;

export const CONFIG: Config = {
  ancho: 200,
  alto: 112,
  soldadosPorBloque: [125, 65, 60, 40],
  filasPorBloque: [17, 17, 9, 8],
  espaciado: 1.6,
  separacion: 1.1,
  estorbo: 0.2,
  atributos: [
    { vida: 100, danio: 10, velocidad: 6, alcance: 1.5, cadencia: 1 },
    { vida: 60, danio: 10, velocidad: 7, alcance: 30, cadencia: 2 },
    { vida: 200, danio: 9, velocidad: 14, alcance: 1.8, cadencia: 1, embestida: 65 },
    { vida: 40, danio: 20, velocidad: 4.5, alcance: 24, cadencia: 4, radio: 2.5 },
  ],
};

export const AZUL = 0;
export const ROJO = 1;
export type Bando = typeof AZUL | typeof ROJO;
export type Resultado = Bando | "empate" | null; // null = sigue en curso

/** Paso fijo: la velocidad de reproduccion cambia cuantos pasos se corren, nunca su duracion. */
export const DT = 1 / 30;
/** Con menos vida que esto esta muerto: absorbe los restos infinitesimales que deja el punto flotante. */
const VIDA_MINIMA = 1e-6;
/** Cada cuantos pasos un soldado reconsidera cual es su enemigo mas cercano. */
const PASOS_REBUSQUEDA = 6;
/** Desde este alcance el ataque se considera un disparo. */
const A_DISTANCIA = 5;
/** Metros que hay que correr sin freno para embestir. */
const CARRERA = 10;
/** Segundos sin accion hasta que las guardias salen a buscar al rival. */
const PACIENCIA = 5;
/** Segundos sin accion, y sin un solo golpe, hasta dar la batalla por empatada. */
const EMPATE_QUIETOS = 12;
const EMPATE_SIN_GOLPES = 90;
/** Tope de cualquier batalla, por si dos bandos se curan mas de lo que se hieren. */
const EMPATE_POR_TIEMPO = 600;
/** Segundos sin recibir danio para empezar a regenerar. */
const DESCANSO = 3;
/** Segundos que una guardia persigue a quien le dispara desde afuera de su zona, contados desde el ultimo disparo recibido o golpe dado. */
const REACCION = 10;
/** A menos de un metro del puesto se considera que el soldado ya esta en posicion. */
const RADIO_PUESTO = 1;
/** Alcanza con pasar a esta distancia de un punto de la ruta, salvo del ultimo si es para montar guardia. */
const RADIO_PASO = 4;
/** Si a menos de estos metros del punto no logra acercarse mas en CONFORME segundos, da el tramo por cumplido. */
const CERCA_DEL_PUNTO = 8;
const CONFORME = 3;
/** En un tramo peleando, a que distancia se desvia hacia un enemigo que todavia no puede atacar. */
const ALERTA = 15;
/** Cada cuantos pasos se recalculan los caminos. */
const PASOS_FLUJO = 15;
/** Metros que se suman al camino hacia un enemigo por cada punto de recargo de su comportamiento. */
const DESVIO_POR_RECARGO = 20;
/** Mas cerca que esto se va derecho al rival. */
const DERECHO = 6;
/** Lo mismo si alguien persigue pero nadie consigue golpear. Mas que la marcha mas larga posible. */
const PACIENCIA_SIN_GOLPES = 40;

/** Segundos a pasos, sin el ruido del ultimo decimal: 1 s son 30 pasos y no 30,000000000000004. */
const enPasos = (segundos: number): number => Math.round((segundos / DT) * 1e6) / 1e6;

export type Instantanea = ReturnType<Batalla["snapshot"]>;

export class Batalla {
  readonly total: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly vida: Float64Array;
  readonly bando: Uint8Array;
  readonly tipo: Uint8Array;
  /** Flechas y hechizos lanzados en el ultimo paso: [tirador, blanco]. El danio es inmediato; sirve para dibujarlas. */
  disparos: [number, number][] = [];
  /** Golpes dados por cada soldado. En 0 al final = nunca llego a pelear. */
  readonly golpes: Uint32Array;
  readonly vivos: [number, number];
  /** Atributos de cada bando y tipo, con sus modificadores ya aplicados. */
  readonly atributos: [PorTipo<AtributosEnBatalla>, PorTipo<AtributosEnBatalla>];
  private readonly cura: Float64Array;
  /** Golpes de este paso que roban vida: [atacante, victima, danio]. */
  private robos: [number, number, number][] = [];
  private readonly ultimaHerida: Float64Array;
  /** Cuanto se estiran los plazos de espera cuando las tropas son mas lentas de lo normal. */
  private readonly calma: number;
  paso = 0;
  resultado: Resultado = null;

  private readonly objetivo: Int32Array;
  /**
   * Pasos que faltan para poder atacar. Se cuenta en pasos y no en segundos porque restar 1 es exacto y restar 1/30
   * no. Puede quedar entre -1 y 0: esa fraccion se descuenta del proximo ataque, asi el ritmo medio es el justo.
   */
  private readonly espera: Float64Array;
  private readonly dx: Float64Array;
  private readonly dy: Float64Array;
  private readonly herida: Float64Array;
  /** Cada soldado hereda el de su batallon. */
  private readonly comportamiento: Comportamiento[] = [];
  /** Indice del batallon de cada soldado, para compartir el camino a su puesto. */
  private readonly batallon: Uint16Array;
  /** Por batallon: hasta que paso persigue sin limite de zona, porque le estan disparando desde afuera. */
  private readonly provocado: Float64Array;
  /** Camino a cada punto de la ruta, por batallon y tramo. */
  private readonly marchas = new Map<number, Flujo>();
  /** Adonde va o que lugar defiende: el punto del tramo actual o, terminada la ruta, el ultimo. */
  private readonly puestoX: Float64Array;
  private readonly puestoY: Float64Array;
  /** Ruta de cada batallon, y el lugar de cada soldado en cada punto: conserva su lugar en la formacion. */
  private readonly rutas: Tramo[][] = [];
  private readonly puntosX: Float64Array;
  private readonly puntosY: Float64Array;
  /** Tramo que esta recorriendo cada soldado. Igual al largo de la ruta cuando ya la termino. */
  private readonly tramo: Uint8Array;
  /** Lo mas cerca que estuvo del punto actual, y en que paso fue. */
  private readonly masCerca: Float64Array;
  private readonly pasoMasCerca: Uint32Array;
  /** Segundos que puede llevar la ruta mas larga. Se suman a los plazos de una batalla sin golpes. */
  private demoraRutas = 0;
  /** 1 si esta firme en su puesto: los aliados que avanzan pasan entre medio. Se decide para el paso siguiente. */
  private firme: Uint8Array;
  private firmeLuego: Uint8Array;
  /** Pasos seguidos sin que nadie de un golpe. */
  private sinGolpes = 0;
  /** Pasos seguidos en que nadie ataca ni persigue. */
  private quietud = 0;
  /** Las guardias dejaron su puesto porque ya nadie avanzaba. Evita batallas que no terminan. */
  sinGuardias = false;
  private readonly corrido: Float64Array;
  private activos: number[] = [];
  readonly cfg: Config;
  readonly terreno: Terreno;
  private readonly llano: boolean;
  private readonly rutasDirectas: boolean;
  /** Altura bajo cada soldado en este paso. */
  private readonly nivel: Uint8Array;
  private readonly regiones: (Int32Array | undefined)[] = [];
  private readonly flujos = new Map<string, { paso: number; metas: Map<number, number>; campo?: Flujo }>();
  private readonly azar?: AzarConEstado;

  /**
   * Con `modificadores`, cada batallon obedece solo las ordenes que su bando tiene desbloqueadas.
   * `azar` solo interviene en el despliegue. Pasar un PRNG con semilla alcanza para repetir una batalla.
   */
  constructor(despliegue: Despliegue, cfg: Config = CONFIG, azar: () => number = Math.random, terreno = new Terreno(cfg.ancho, cfg.alto), modificadores: [Modificador[], Modificador[]] = [TODO_DESBLOQUEADO, TODO_DESBLOQUEADO], version = VERSION_MOTOR) {
    this.cfg = cfg;
    this.rutasDirectas = version !== 7;
    if ("snapshot" in azar && "restore" in azar) this.azar = azar as AzarConEstado;
    const aDistancia = (a: Atributos) => a.alcance > A_DISTANCIA;
    this.atributos = [aplicarModificadores(cfg.atributos, modificadores[AZUL], aDistancia), aplicarModificadores(cfg.atributos, modificadores[ROJO], aDistancia)];
    this.calma = Math.max(1, ...this.atributos.flatMap((lado) => lado.map((a, t) => cfg.atributos[t].velocidad / a.velocidad)));
    this.terreno = terreno;
    this.llano = terreno.llano;
    const contar = (bloques: Bloque[]) => bloques.reduce((s, b) => s + b.soldados, 0);
    this.vivos = [contar(despliegue[AZUL]), contar(despliegue[ROJO])];
    const n = (this.total = this.vivos[AZUL] + this.vivos[ROJO]);
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.vida = new Float64Array(n);
    this.bando = new Uint8Array(n);
    this.tipo = new Uint8Array(n);
    this.golpes = new Uint32Array(n);
    this.objetivo = new Int32Array(n).fill(-1);
    this.espera = new Float64Array(n);
    this.dx = new Float64Array(n);
    this.dy = new Float64Array(n);
    this.herida = new Float64Array(n);
    this.corrido = new Float64Array(n);
    this.firme = new Uint8Array(n);
    this.firmeLuego = new Uint8Array(n);
    this.cura = new Float64Array(n);
    this.ultimaHerida = new Float64Array(n).fill(-Infinity);
    this.nivel = new Uint8Array(n);
    this.batallon = new Uint16Array(n);
    this.provocado = new Float64Array(despliegue[AZUL].length + despliegue[ROJO].length);
    this.puestoX = new Float64Array(n);
    this.puestoY = new Float64Array(n);
    this.puntosX = new Float64Array(n * TRAMOS_MAXIMOS);
    this.puntosY = new Float64Array(n * TRAMOS_MAXIMOS);
    this.tramo = new Uint8Array(n);
    this.masCerca = new Float64Array(n).fill(Infinity);
    this.pasoMasCerca = new Uint32Array(n);
    this.desplegar(despliegue, azar);
  }

  get tiempo(): number {
    return this.paso * DT;
  }

  /** Estado entre dos pasos. El terreno, las rutas originales y los atributos son fijos para este combate. */
  snapshot() {
    return {
      paso: this.paso, resultado: this.resultado, vivos: [...this.vivos] as [number, number],
      azar: this.azar?.snapshot(), sinGolpes: this.sinGolpes, quietud: this.quietud, sinGuardias: this.sinGuardias,
      activos: Uint32Array.from(this.activos), // El orden desempata objetivos a igual distancia.
      disparos: this.disparos.map(([i, j]): [number, number] => [i, j]),
      robos: this.robos.map(([i, j, d]): [number, number, number] => [i, j, d]),
      datos: {
        x: this.x.slice(), y: this.y.slice(), vida: this.vida.slice(), golpes: this.golpes.slice(),
        objetivo: this.objetivo.slice(), espera: this.espera.slice(), ultimaHerida: this.ultimaHerida.slice(),
        provocado: this.provocado.slice(), corrido: this.corrido.slice(), firme: this.firme.slice(),
        puestoX: this.puestoX.slice(), puestoY: this.puestoY.slice(), tramo: this.tramo.slice(),
        masCerca: this.masCerca.slice(), pasoMasCerca: this.pasoMasCerca.slice(),
        dx: this.dx.slice(), dy: this.dy.slice(), herida: this.herida.slice(), cura: this.cura.slice(),
        nivel: this.nivel.slice(), firmeLuego: this.firmeLuego.slice(),
      },
      // Un flujo puede seguir vigente aunque ya se hayan movido sus blancos.
      // Conservar sus destinos en orden permite regenerarlo sin guardar una grilla por tipo y segundo.
      flujos: Array.from(this.flujos, ([clave, { paso, metas }]) => ({
        clave, paso, casillas: Uint32Array.from(metas.keys()), costos: Float64Array.from(metas.values()),
      })),
    };
  }

  /** Restaura en una batalla con el mismo despliegue y configuración, sin tomar posesión de los datos. */
  restore(s: Instantanea): void {
    if (s.datos.x.length !== this.total || s.datos.provocado.length !== this.provocado.length) {
      throw new Error("La instantánea pertenece a otro despliegue");
    }
    if (s.azar) this.azar?.restore(s.azar);
    this.paso = s.paso;
    this.resultado = s.resultado;
    [this.vivos[0], this.vivos[1]] = s.vivos;
    this.sinGolpes = s.sinGolpes;
    this.quietud = s.quietud;
    this.sinGuardias = s.sinGuardias;
    this.activos = Array.from(s.activos);
    this.disparos = s.disparos.map(([i, j]) => [i, j]);
    this.robos = s.robos.map(([i, j, d]) => [i, j, d]);
    for (const k of Object.keys(s.datos) as (keyof typeof s.datos)[]) this[k].set(s.datos[k]);
    this.flujos.clear();
    for (const { clave, paso, casillas, costos } of s.flujos) {
      const metas = new Map<number, number>();
      casillas.forEach((c, i) => metas.set(c, costos[i]));
      this.flujos.set(clave, { paso, metas });
    }
    // Los caminos a puestos fijos y las regiones dependen solo del mapa y del despliegue.
  }

  /** Cada bloque es un rectangulo que mira al rival, con un leve desorden para que no choquen en filas perfectas. */
  private desplegar(despliegue: Despliegue, azar: () => number): void {
    const { filasPorBloque, espaciado } = this.cfg;
    let i = 0;
    let batallon = 0;
    for (const bando of [AZUL, ROJO] as const) {
      const haciaAtras = bando === AZUL ? -1 : 1;
      for (const bloque of despliegue[bando]) {
        const { tramos, marcha, conductas } = this.atributos[bando][bloque.tipo];
        const ruta = (bloque.ruta ?? []).slice(0, tramos).map((t): Tramo => (marcha ? t : { ...t, modo: "pelear" }));
        this.rutas.push(ruta);
        const filas = filasPorBloque[bloque.tipo];
        const columnas = Math.ceil(bloque.soldados / filas);
        for (let k = 0; k < bloque.soldados; k++, i++) {
          const columna = Math.floor(k / filas) - (columnas - 1) / 2; // la primera es la del frente
          const fila = (k % filas) - (filas - 1) / 2;
          this.bando[i] = bando;
          this.tipo[i] = bloque.tipo;
          this.comportamiento.push(COMPORTAMIENTOS[conductas[bloque.comportamiento] ? bloque.comportamiento : "asalto"]);
          this.vida[i] = this.atributos[bando][bloque.tipo].vida;
          this.x[i] = bloque.x + haciaAtras * columna * espaciado + (azar() - 0.5) * 0.5;
          this.y[i] = bloque.y + fila * espaciado + (azar() - 0.5) * 0.5;
          this.puestoX[i] = this.x[i];
          this.puestoY[i] = this.y[i];
          ruta.forEach((t, k) => {
            [this.puntosX[i * TRAMOS_MAXIMOS + k], this.puntosY[i * TRAMOS_MAXIMOS + k]] =
              this.accesible(i, this.x[i] + t.x - bloque.x, this.y[i] + t.y - bloque.y);
          });
          if (ruta.length) this.irAlPunto(i);
          this.batallon[i] = batallon;
          this.espera[i] = azar() * enPasos(this.atributos[bando][bloque.tipo].cadencia); // que no golpeen todos en el mismo paso
          this.activos.push(i);
        }
        let metros = 0;
        ruta.forEach((t, k) => {
          const desde = k ? ruta[k - 1] : bloque;
          metros += largo(t.x - desde.x, t.y - desde.y);
        });
        // El doble de la linea recta, por los rodeos y el terreno.
        this.demoraRutas = Math.max(this.demoraRutas, (2 * metros) / this.atributos[bando][bloque.tipo].velocidad);
        batallon++;
      }
    }
  }

  /** El lugar mas cercano a (x, y) al que el soldado `i` puede llegar caminando. */
  private accesible(i: number, x: number, y: number): [number, number] {
    const { terreno, cfg } = this;
    const px = Math.min(cfg.ancho - 1, Math.max(1, x));
    const py = Math.min(cfg.alto - 1, Math.max(1, y));
    if (this.llano) return [px, py];
    const tipo = this.tipo[i] as Tipo;
    const region = this.regiones[tipo] ??= regiones(terreno, tipo);
    const propia = region[terreno.indice(this.x[i], this.y[i])];
    if (region[terreno.indice(px, py)] === propia) return [px, py];
    let mejor = Infinity;
    let lugar: [number, number] = [this.x[i], this.y[i]];
    region.forEach((r, c) => {
      if (r !== propia) return;
      const cx = ((c % terreno.columnas) + 0.5) * CASILLA;
      const cy = (Math.floor(c / terreno.columnas) + 0.5) * CASILLA;
      const d = largo(cx - px, cy - py);
      if (d < mejor) {
        mejor = d;
        lugar = [cx, cy];
      }
    });
    return lugar;
  }

  /** Le queda ruta por delante? */
  private enRuta(i: number): boolean {
    return this.tramo[i] < this.rutas[this.batallon[i]].length;
  }

  private marcha(i: number): boolean {
    return this.enRuta(i) && this.rutas[this.batallon[i]][this.tramo[i]].modo === "marchar";
  }

  private irAlPunto(i: number): void {
    const k = i * TRAMOS_MAXIMOS + this.tramo[i];
    this.puestoX[i] = this.puntosX[k];
    this.puestoY[i] = this.puntosY[k];
    this.masCerca[i] = Infinity;
    this.pasoMasCerca[i] = this.paso;
  }

  /** Si llego al punto del tramo pasa al siguiente. Cada soldado avanza por su cuenta, sin esperar al resto. */
  private revisarRuta(i: number): void {
    const { x, y, puestoX, puestoY, masCerca, pasoMasCerca } = this;
    const ruta = this.rutas[this.batallon[i]];
    const d = largo(puestoX[i] - x[i], puestoY[i] - y[i]);
    if (d < masCerca[i] - 0.3) {
      masCerca[i] = d;
      pasoMasCerca[i] = this.paso;
    }
    const ultimo = this.tramo[i] === ruta.length - 1;
    const radio = ultimo && this.comportamiento[i].zona !== undefined ? RADIO_PUESTO : RADIO_PASO;
    const llego = d < radio && (this.llano || this.terreno.pasable(x[i], y[i], puestoX[i], puestoY[i], this.tipo[i] as Tipo));
    // Por ejemplo, si un enemigo ocupa justo su lugar.
    const conforme = d < CERCA_DEL_PUNTO && (this.paso - pasoMasCerca[i]) * DT >= CONFORME;
    if (!llego && !conforme) return;
    this.tramo[i]++;
    this.objetivo[i] = -1; // vuelve a elegir, ahora con lo que toca hacer
    if (!ultimo) this.irAlPunto(i);
  }

  /** Avanza un paso. Todos deciden mirando el mismo estado y los cambios se aplican juntos al final. */
  avanzar(): void {
    if (this.resultado !== null) return;
    this.dx.fill(0);
    this.dy.fill(0);
    this.herida.fill(0);
    this.cura.fill(0);
    this.robos = [];
    this.disparos = [];
    this.ordenar();
    this.buscarObjetivos();
    this.moverYAtacar();
    this.separar();
    this.aplicar();
    this.paso++;
  }

  /** Mantiene `activos` ordenado por y. Casi no cambia entre pasos, asi que insertar es barato. */
  private ordenar(): void {
    const { activos, y } = this;
    if (!this.llano) for (const i of activos) this.nivel[i] = this.terreno.altura(this.x[i], y[i]);
    for (let a = 1; a < activos.length; a++) {
      const i = activos[a];
      let b = a - 1;
      while (b >= 0 && y[activos[b]] > y[i]) activos[b + 1] = activos[b--];
      activos[b + 1] = i;
    }
  }

  private buscarObjetivos(): void {
    const { activos, objetivo, vida, bando, tipo, x, y, nivel } = this;
    const n = activos.length;
    for (let a = 0; a < n; a++) {
      const i = activos[a];
      if (this.enRuta(i)) this.revisarRuta(i);
      if (this.marcha(i)) continue;
      const actual = objetivo[i];
      const vigente = actual >= 0 && vida[actual] > 0;
      if (vigente && (this.paso + i) % PASOS_REBUSQUEDA !== 0) continue;
      // De camino le da igual quien sea; las preferencias son para cuando termine la ruta.
      const conducta = this.enRuta(i) ? COMPORTAMIENTOS.asalto : this.comportamiento[i];
      const cuerpoACuerpo = this.atributos[bando[i]][tipo[i]].alcance <= A_DISTANCIA;
      let mejor = -1;
      let mejorD = Infinity;
      // Recorre hacia cada lado y corta cuando la sola diferencia en y ya supera al mejor.
      for (const sentido of [-1, 1]) {
        for (let b = a + sentido; b >= 0 && b < n; b += sentido) {
          const j = activos[b];
          const ey = y[j] - y[i];
          if (ey * ey >= mejorD) break;
          if (bando[j] === bando[i]) continue;
          const ex = x[j] - x[i];
          const recargo = conducta.recargo(tipo[j] as Tipo);
          let d = (ex * ex + ey * ey) * recargo * recargo;
          // Quien pelea cuerpo a cuerpo evita elegir a uno que tiene cerca pero del otro lado de un barranco.
          if (cuerpoACuerpo && Math.abs(nivel[i] - nivel[j]) > DESNIVEL_QUE_GOLPEA) d *= 16;
          if (d < mejorD) {
            mejorD = d;
            mejor = j;
          }
        }
      }
      objetivo[i] = mejor;
      // En llano, si el mas cercano no esta a tiro, los demas tampoco. Con alturas o arboles puede que si.
      if (mejor >= 0 && !this.llano && !cuerpoACuerpo && !this.aTiro(i, mejor)) objetivo[i] = this.otroATiro(a, mejor);
    }
  }

  /** Puede dispararle ahora mismo, contando alturas y arboles? */
  private aTiro(i: number, j: number): boolean {
    const { x, y, nivel, tipo } = this;
    const d = largo(x[j] - x[i], y[j] - y[i]);
    if (d > alcanceDesde(this.atributos[this.bando[i]][tipo[i]].alcance, nivel[i], nivel[j])) return false;
    return tipo[i] !== ARQUERO || d <= DERECHO || this.terreno.tiroLibre(x[i], y[i], x[j], y[j]);
  }

  /**
   * El rival a tiro mas cercano para `activos[a]`, cuando su `preferido` no lo esta. Respeta el comportamiento: no
   * cambia una presa por otra que le interesa menos. Si no hay ninguno, sigue con el preferido.
   */
  private otroATiro(a: number, preferido: number): number {
    const { activos, bando, tipo, x, y } = this;
    const i = activos[a];
    const { recargo } = this.enRuta(i) ? COMPORTAMIENTOS.asalto : this.comportamiento[i];
    const interes = recargo(tipo[preferido] as Tipo);
    // Lo mas lejos que podria llegar, tirando desde la altura maxima al suelo.
    const tope = alcanceDesde(this.atributos[bando[i]][tipo[i]].alcance, ALTURA_MAXIMA, 0);
    const candidatos: [distancia: number, j: number][] = [];
    for (const sentido of [-1, 1]) {
      for (let b = a + sentido; b >= 0 && b < activos.length; b += sentido) {
        const j = activos[b];
        if (Math.abs(y[j] - y[i]) > tope) break;
        if (bando[j] === bando[i] || j === preferido || recargo(tipo[j] as Tipo) > interes) continue;
        const d = largo(x[j] - x[i], y[j] - y[i]);
        if (d <= tope) candidatos.push([d * recargo(tipo[j] as Tipo), j]);
      }
    }
    candidatos.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    return candidatos.find(([, j]) => this.aTiro(i, j))?.[1] ?? preferido;
  }

  private moverYAtacar(): void {
    const { activos, objetivo, x, y, espera, dx, dy, golpes, tipo, bando, corrido, puestoX, puestoY, nivel, atributos } = this;
    const { estorbo } = this.cfg;
    let hayAccion = false;
    let hayGolpe = false;
    this.firmeLuego.fill(0);
    for (let a = 0; a < activos.length; a++) {
      const i = activos[a];
      const { velocidad, alcance, danio, cadencia, embestida, dominio } = atributos[bando[i]][tipo[i]];
      if (espera[i] > 0) espera[i] -= 1;
      const suelo = this.llano ? 1 : this.terreno.velocidad(x[i], y[i], tipo[i] as Tipo, dominio);
      const enRuta = this.enRuta(i);
      if (this.marcha(i)) {
        if (this.volver(a, velocidad * suelo * DT, suelo)) hayAccion = true;
        continue;
      }
      const j = objetivo[i];
      if (j < 0) continue;
      const ex = x[j] - x[i];
      const ey = y[j] - y[i];
      const d = Math.sqrt(ex * ex + ey * ey);
      const aDistancia = alcance > A_DISTANCIA;
      const llega = aDistancia ? alcanceDesde(alcance, nivel[i], nivel[j]) : alcance;
      // Lo tiene a mano pero no puede atacarlo: arboles en el medio, o demasiado desnivel para un golpe.
      const impedido =
        !this.llano && d <= llega &&
        (aDistancia
          ? tipo[i] === ARQUERO && d > DERECHO && !this.terreno.tiroLibre(x[i], y[i], x[j], y[j])
          : !this.terreno.sinPared(this.terreno.indice(x[i], y[i]), this.terreno.indice(x[j], y[j]), DESNIVEL_QUE_GOLPEA));
      if (d > llega || impedido) {
        // En un tramo peleando solo se desvia si lo tiene cerca y sin una pared en el medio.
        if (enRuta && (d > ALERTA || (!this.llano && !this.terreno.pasable(x[i], y[i], x[j], y[j], tipo[i] as Tipo)))) {
          if (this.volver(a, velocidad * suelo * DT, suelo)) hayAccion = true;
          continue;
        }
        const zona = enRuta || this.sinGuardias || this.provocado[this.batallon[i]] > this.paso ? undefined : this.comportamiento[i].zona;
        if (zona !== undefined && largo(x[j] - puestoX[i], y[j] - puestoY[i]) > zona) {
          if (this.volver(a, velocidad * suelo * DT, suelo)) hayAccion = true;
          continue;
        }
        let ux = ex / d;
        let uy = ey / d;
        // En ruta ya comprobamos que el rival cercano es accesible en línea recta.
        // Buscar un atajo hacia cualquier enemigo aquí podría abandonar la ruta.
        if (!(enRuta && this.rutasDirectas) && !this.llano && zona === undefined && !this.recto(i, j, d)) {
          const flujo = this.flujo(i);
          const c = this.terreno.indice(x[i], y[i]);
          if (flujo.dx[c] !== 0 || flujo.dy[c] !== 0) [ux, uy] = [flujo.dx[c], flujo.dy[c]];
          else if (!aDistancia && flujo.costo[c] === Infinity) continue; // no hay camino: espera
        }
        hayAccion = true;
        const ritmo = suelo * this.cuesta(i, ux, uy);
        const frenado = this.tapado(a, ux, uy);
        const avance = Math.min(velocidad * ritmo * (frenado ? estorbo : 1) * DT, d - (impedido ? 0 : llega) + 0.15);
        corrido[i] = frenado || ritmo < 1 ? 0 : corrido[i] + avance;
        dx[i] += ux * avance;
        dy[i] += uy * avance;
        continue;
      }
      hayAccion = true;
      if (espera[i] <= 0) {
        this.herir(i, j, embestida !== undefined && corrido[i] >= CARRERA ? embestida : danio);
        golpes[i]++;
        hayGolpe = true;
        // Si salio a responder, no deja la pelea a medias.
        if (this.provocado[this.batallon[i]] > this.paso) this.provocado[this.batallon[i]] = this.paso + REACCION / DT;
        if (alcance > A_DISTANCIA) {
          this.disparos.push([i, j]);
          const defiende = this.comportamiento[j].zona;
          if (!this.enRuta(j) && defiende !== undefined && largo(x[i] - puestoX[j], y[i] - puestoY[j]) > defiende) {
            this.provocado[this.batallon[j]] = this.paso + REACCION / DT;
          }
        }
        espera[i] += enPasos(cadencia);
        corrido[i] = 0;
      }
    }
    this.quietud = hayAccion ? 0 : this.quietud + 1;
    this.sinGolpes = hayGolpe ? 0 : this.sinGolpes + 1;
    if (this.quietud * DT >= PACIENCIA || this.sinGolpes * DT >= PACIENCIA_SIN_GOLPES * this.calma + this.demoraRutas) this.sinGuardias = true;
    if (this.quietud * DT >= EMPATE_QUIETOS || this.sinGolpes * DT >= EMPATE_SIN_GOLPES * this.calma + this.demoraRutas || this.tiempo >= EMPATE_POR_TIEMPO) this.resultado = "empate";
    [this.firme, this.firmeLuego] = [this.firmeLuego, this.firme];
  }

  /** Puede ir derecho del soldado `i` al `j`? De lejos, solo si nada lo demora; de cerca, alcanza con que pueda pasar. */
  private recto(i: number, j: number, d: number): boolean {
    const { x, y, terreno } = this;
    const tipo = this.tipo[i] as Tipo;
    return d > DERECHO ? terreno.caminoLibre(x[i], y[i], x[j], y[j], tipo, this.atributos[this.bando[i]][tipo].dominio) : terreno.pasable(x[i], y[i], x[j], y[j], tipo);
  }

  /** Fraccion de la velocidad segun lo que sube hacia adelante. */
  private cuesta(i: number, ux: number, uy: number): number {
    if (this.llano) return 1;
    const adelante = this.terreno.altura(this.x[i] + ux * CASILLA, this.y[i] + uy * CASILLA);
    return ritmoCuesta(adelante - this.nivel[i]);
  }

  /** Caminos hacia los rivales para el bando, tipo y comportamiento del soldado `i`. */
  private flujo(i: number): Flujo {
    const { activos, bando, tipo, x, y } = this;
    const conducta = this.comportamiento[i];
    const clave = `${bando[i]}-${tipo[i]}-${conducta.nombre}`;
    const dominio = this.atributos[bando[i]][tipo[i]].dominio;
    const previo = this.flujos.get(clave);
    if (previo && this.paso - previo.paso < PASOS_FLUJO) {
      return previo.campo ??= calcularFlujo(this.terreno, tipo[i] as Tipo, previo.metas, dominio);
    }
    const metas = new Map<number, number>();
    for (const j of activos) {
      if (bando[j] === bando[i]) continue;
      const c = this.terreno.indice(x[j], y[j]);
      const costo = (conducta.recargo(tipo[j] as Tipo) - 1) * DESVIO_POR_RECARGO;
      metas.set(c, Math.min(costo, metas.get(c) ?? Infinity));
    }
    const nuevo = calcularFlujo(this.terreno, tipo[i] as Tipo, metas, dominio);
    this.flujos.set(clave, { paso: this.paso, metas, campo: nuevo });
    return nuevo;
  }

  /** Lleva al soldado `activos[a]` a su puesto, rodeando si hace falta. Devuelve si todavia esta en camino. */
  private volver(a: number, paso: number, suelo: number): boolean {
    const { puestoX, puestoY, x, y, terreno } = this;
    const i = this.activos[a];
    const ex = puestoX[i] - x[i];
    const ey = puestoY[i] - y[i];
    const d = largo(ex, ey);
    const enRuta = this.enRuta(i);
    if (!enRuta) {
      this.corrido[i] = 0;
      if (d < RADIO_PUESTO) this.firmeLuego[i] = 1;
    }
    if (d < 0.1) return false;
    let ux = ex / d;
    let uy = ey / d;
    const tipo = this.tipo[i] as Tipo;
    // Una orden explícita elige por dónde cruzar, aunque el terreno sea lento.
    // Solo se optimiza el tiempo al regresar a un puesto sin ruta pendiente.
    const seguirLinea = enRuta && this.rutasDirectas;
    const recto = this.llano || (!seguirLinea && d > DERECHO
      ? terreno.caminoLibre(x[i], y[i], puestoX[i], puestoY[i], tipo, this.atributos[this.bando[i]][tipo].dominio)
      : terreno.pasable(x[i], y[i], puestoX[i], puestoY[i], tipo));
    if (!recto) {
      const flujo = this.caminoAlPuesto(i, seguirLinea);
      const c = terreno.indice(x[i], y[i]);
      if (flujo.dx[c] !== 0 || flujo.dy[c] !== 0) [ux, uy] = [flujo.dx[c], flujo.dy[c]];
      else if (flujo.costo[c] === Infinity) return false;
    }
    const cuesta = this.cuesta(i, ux, uy);
    paso *= cuesta;
    // Cerca del puesto se acomoda sin esperar a los de adelante.
    const frenado = d > DERECHO && this.tapado(a, ux, uy);
    const avance = Math.min(frenado ? paso * this.cfg.estorbo : paso, d);
    // En ruta va tomando carrera: la caballeria llega lista para embestir.
    if (enRuta) this.corrido[i] = frenado || suelo * cuesta < 1 ? 0 : this.corrido[i] + avance;
    this.dx[i] += ux * avance;
    this.dy[i] += uy * avance;
    return d >= RADIO_PUESTO;
  }

  /** Camino del batallon del soldado `i` a su puesto o al punto de su tramo. No cambia durante la batalla. */
  private caminoAlPuesto(i: number, seguirLinea: boolean): Flujo {
    const id = this.batallon[i];
    const cuantos = this.rutas[id].length;
    const k = Math.min(this.tramo[i], cuantos - 1);
    // La marcha y el regreso de una guardia pueden compartir destino, pero usan criterios distintos.
    const clave = (id * TRAMOS_MAXIMOS + Math.max(0, k)) * 2 + Number(seguirLinea);
    let flujo = this.marchas.get(clave);
    if (!flujo) {
      const metas = new Map<number, number>();
      for (let j = 0; j < this.total; j++) {
        if (this.batallon[j] !== id) continue;
        // Sin ruta, el puesto es donde lo desplegaron.
        const [px, py] = cuantos ? [this.puntosX[j * TRAMOS_MAXIMOS + k], this.puntosY[j * TRAMOS_MAXIMOS + k]] : [this.puestoX[j], this.puestoY[j]];
        metas.set(this.terreno.indice(px, py), 0);
      }
      // Si un flanco de la formación tropieza con un risco, minimizar el rodeo.
      flujo = calcularFlujo(this.terreno, this.tipo[i] as Tipo, metas, this.atributos[this.bando[i]][this.tipo[i]].dominio, seguirLinea ? "distancia" : "tiempo");
      this.marchas.set(clave, flujo);
    }
    return flujo;
  }

  /** Con radio, alcanza por igual a todos los del bando del blanco que esten cerca. No hay fuego amigo. */
  private herir(atacante: number, blanco: number, danio: number): void {
    const { activos, bando, x, y } = this;
    const { radio } = this.atributos[bando[atacante]][this.tipo[atacante]];
    if (!radio) return this.golpear(atacante, blanco, danio);
    for (const k of activos) {
      if (bando[k] === bando[blanco] && largo(x[k] - x[blanco], y[k] - y[blanco]) <= radio) this.golpear(atacante, k, danio);
    }
  }

  private golpear(atacante: number, victima: number, danio: number): void {
    const { bando, tipo, herida, atributos } = this;
    const a = atributos[bando[atacante]][tipo[atacante]];
    const v = atributos[bando[victima]][tipo[victima]];
    const hecho = danio / v.defensa;
    herida[victima] += hecho;
    if (a.vampirismo > 0) this.robos.push([atacante, victima, hecho]);
    // Las espinas ignoran la defensa y no generan otras espinas.
    if (a.alcance <= A_DISTANCIA) herida[atacante] += hecho * v.espinas;
  }

  /** Hay un aliado pegado en la direccion (ux, uy)? `a` es la posicion en `activos`. */
  private tapado(a: number, ux: number, uy: number): boolean {
    const { activos, x, y, bando } = this;
    const i = activos[a];
    const lejos = this.cfg.separacion * 1.25;
    for (const sentido of [-1, 1]) {
      for (let b = a + sentido; b >= 0 && b < activos.length; b += sentido) {
        const j = activos[b];
        const ey = y[j] - y[i];
        if (Math.abs(ey) >= lejos) break;
        if (bando[j] !== bando[i] || this.firme[j]) continue;
        const ex = x[j] - x[i];
        const d2 = ex * ex + ey * ey;
        if (d2 > 0 && d2 < lejos * lejos && ex * ux + ey * uy > 0.7 * Math.sqrt(d2)) return true;
      }
    }
    return false;
  }

  /** Empuja a cada par demasiado junto, sea aliado o rival. Es lo que hace aparecer un frente. */
  private separar(): void {
    const { activos, x, y, dx, dy, bando, firme } = this;
    const min = this.cfg.separacion;
    const min2 = min * min;
    for (let a = 0; a < activos.length; a++) {
      const i = activos[a];
      for (let b = a + 1; b < activos.length; b++) {
        const j = activos[b];
        const ey = y[j] - y[i];
        if (ey >= min) break; // estan ordenados por y
        if (firme[i] !== firme[j] && bando[i] === bando[j]) continue;
        const ex = x[j] - x[i];
        const d2 = ex * ex + ey * ey;
        if (d2 >= min2 || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const empuje = ((min - d) / d) * 0.25;
        dx[i] -= ex * empuje;
        dy[i] -= ey * empuje;
        dx[j] += ex * empuje;
        dy[j] += ey * empuje;
      }
    }
  }

  /**
   * Se cura segun la vida que de verdad saco, no segun el danio del golpe. Si entre varios hicieron mas danio del que
   * quedaba, se reparten la vida que habia en proporcion a lo que pego cada uno.
   */
  private repartirRobos(): void {
    const { vida, herida, cura, bando, tipo, atributos } = this;
    for (const [atacante, victima, danio] of this.robos) {
      const sacado = danio * Math.min(1, vida[victima] / herida[victima]);
      cura[atacante] += sacado * atributos[bando[atacante]][tipo[atacante]].vampirismo;
    }
  }

  private aplicar(): void {
    this.repartirRobos();
    const { activos, x, y, dx, dy, vida, herida, cura, ultimaHerida, bando, vivos } = this;
    const { ancho, alto } = this.cfg;
    let bajas = false;
    for (const i of activos) {
      let nx = Math.min(ancho, Math.max(0, x[i] + dx[i]));
      let ny = Math.min(alto, Math.max(0, y[i] + dy[i]));
      if (!this.llano) {
        // Nadie atraviesa un barranco, ni empujado: resbala a lo largo del borde.
        const t = this.terreno;
        const aca = t.indice(x[i], y[i]);
        const pasa = (px: number, py: number) => t.comunica(aca, t.indice(px, py), this.tipo[i] as Tipo);
        if (!pasa(nx, ny)) {
          if (pasa(nx, y[i])) ny = y[i];
          else if (pasa(x[i], ny)) nx = x[i];
          else [nx, ny] = [x[i], y[i]];
        }
      }
      x[i] = nx;
      y[i] = ny;
      const { vida: maxima, regeneracion } = this.atributos[bando[i]][this.tipo[i]];
      if (herida[i] > 0) ultimaHerida[i] = this.paso;
      if (regeneracion < 0) herida[i] -= regeneracion * DT;
      else if (regeneracion > 0 && (this.paso - ultimaHerida[i]) * DT >= DESCANSO) cura[i] += regeneracion * DT;
      vida[i] -= herida[i];
      if (vida[i] < VIDA_MINIMA) vida[i] = 0;
      // La cura llega despues del danio: no salva de un golpe mortal.
      if (vida[i] > 0 && cura[i] > 0) vida[i] = Math.min(maxima, vida[i] + cura[i]);
      if (vida[i] <= 0) {
        vivos[bando[i]]--;
        bajas = true;
      }
    }
    if (!bajas) return;
    this.activos = activos.filter((i) => vida[i] > 0);
    const [azules, rojos] = vivos;
    if (azules === 0 && rojos === 0) this.resultado = "empate";
    else if (rojos === 0) this.resultado = AZUL;
    else if (azules === 0) this.resultado = ROJO;
  }
}
