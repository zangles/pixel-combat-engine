import { DT, type Batalla, type Instantanea } from "./motor.ts";

export const PASOS_POR_SEGUNDO = Math.round(1 / DT);
export const VELOCIDADES = [0.25, 0.5, 1, 2, 4, 8] as const;

/** La vista descarta efectos al saltar y puede interpolar los pasos que se reproducen. */
interface Vista {
  restaurar(b: Batalla): void;
  antes(b: Batalla): void;
  despues(b: Batalla): void;
}

/** Registra la primera batalla, en vivo o por tandas. Después el motor recorre ese mismo registro. */
export class Reproductor {
  readonly batalla: Batalla;
  private readonly registro: Instantanea[];
  private definitivo?: Instantanea;
  private fraccion = 0;
  private ritmo = 1;
  private enMarcha = false;
  vista?: Vista;

  constructor(batalla: Batalla) {
    if (batalla.paso !== 0) throw new Error("El registro debe empezar en el paso cero");
    this.batalla = batalla;
    this.registro = [batalla.snapshot()];
  }

  get instantaneas(): readonly Instantanea[] { return this.registro; }
  get resuelta(): boolean { return this.definitivo !== undefined; }
  get final(): Instantanea {
    if (!this.definitivo) throw new Error("Falta resolver la batalla");
    return this.definitivo;
  }
  get reproduciendo(): boolean { return this.enMarcha; }
  get velocidad(): number { return this.ritmo; }
  set velocidad(v: number) {
    if (!VELOCIDADES.some(permitida => permitida === v)) throw new RangeError("Velocidad inválida");
    this.ritmo = v;
  }
  get interpolacion(): number { return this.enMarcha ? this.fraccion : 1; }

  /** El presupuesto de tiempo permite repartir la resolución entre varios turnos de la interfaz. */
  resolver(milisegundos = Infinity): boolean {
    if (this.resuelta) return true;
    this.pausar();
    const hasta = performance.now() + milisegundos;
    do {
      this.registrarPaso();
      if (this.resuelta) return true;
    } while (performance.now() < hasta);
    return false;
  }

  private registrarPaso(): void {
    const b = this.batalla;
    b.avanzar();
    if (b.paso % PASOS_POR_SEGUNDO === 0 || b.resultado !== null) this.registro.push(b.snapshot());
    if (b.resultado !== null) this.definitivo = this.registro[this.registro.length - 1];
  }

  private avanzar(): void {
    if (this.batalla.resultado !== null) throw new Error("La reproducción terminó antes que el registro");
    this.vista?.antes(this.batalla);
    if (this.resuelta) this.batalla.avanzar();
    else this.registrarPaso();
    this.vista?.despues(this.batalla);
  }

  /** Una búsqueda siempre queda pausada sobre el paso solicitado, con un máximo de 29 pasos por calcular. */
  irAPaso(paso: number): void {
    if (!Number.isFinite(paso)) throw new RangeError("Paso inválido");
    const destino = Math.max(0, Math.min(this.final.paso, Math.round(paso)));
    this.pausar();
    const base = destino === this.final.paso ? this.final : this.registro[Math.floor(destino / PASOS_POR_SEGUNDO)];
    const b = this.batalla;
    if (destino === b.paso + 1) {
      // Al cruzar de segundo paso a paso se conservan las animaciones en curso.
      this.avanzar();
      return;
    }
    if (b.paso > destino || b.paso < base.paso) {
      b.restore(base);
      this.vista?.restaurar(b);
    }
    while (b.paso < destino) this.avanzar();
  }

  irA(segundos: number): void { this.irAPaso(segundos * PASOS_POR_SEGUNDO); }
  saltar(segundos: number): void { this.irAPaso(this.batalla.paso + segundos * PASOS_POR_SEGUNDO); }
  paso(direccion: -1 | 1): void { this.irAPaso(this.batalla.paso + direccion); }

  reproducir(): void {
    if (this.resuelta && this.batalla.paso === this.final.paso) this.irAPaso(0);
    this.enMarcha = true;
  }

  pausar(): void {
    this.enMarcha = false;
    this.fraccion = 0;
  }

  /** El reloj modifica la cantidad de pasos, nunca el intervalo fijo del motor. */
  actualizar(segundos: number): void {
    if (!this.enMarcha || segundos <= 0 || !Number.isFinite(segundos)) return;
    this.fraccion += segundos * this.ritmo * PASOS_POR_SEGUNDO;
    while (this.fraccion >= 1) {
      this.avanzar();
      this.fraccion--;
      if (this.batalla.resultado !== null) {
        this.pausar();
        break;
      }
    }
  }
}
