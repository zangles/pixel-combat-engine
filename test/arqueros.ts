/** node test/arqueros.ts [arqueros por bloque] [semillas por mapa] [primera semilla]. Se alternan los lados. */
import { crearAzar } from "../src/azar.ts";
import { COSTOS_CREATIVO as COSTOS, formar } from "../src/despliegue.ts";
import { ARQUERO, AZUL, Batalla, CABALLERIA, CONFIG, INFANTERIA, MAGO, ROJO, type Config, type Tipo } from "../src/motor.ts";
import { MAPAS } from "../src/terreno.ts";
import { NOMBRES } from "../src/unidades.ts";

const cantidad = Number(process.argv[2] ?? CONFIG.soldadosPorBloque[ARQUERO]);
const semillas = Number(process.argv[3] ?? 3);
const inicio = Number(process.argv[4] ?? 0);
if (!Number.isSafeInteger(inicio) || inicio < 0) throw new Error("Semilla inicial inválida");
if (![cantidad, semillas].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error("Usá enteros positivos");
const cfg: Config = { ...CONFIG, soldadosPorBloque: [...CONFIG.soldadosPorBloque] };
cfg.soldadosPorBloque[ARQUERO] = cantidad;

// En el cruce mixto, ambos lados tienen la misma primera línea. Solo cambia el apoyo.
const linea = (tipo: Tipo, x: number) => [28.8, 56, 83.2].map((y): [Tipo, number, number] => [tipo, x, y]);
const ejercito = (tipo: Tipo, mixto: boolean) =>
  mixto ? [...linea(INFANTERIA, 43.6), ...linea(tipo, 30.8)] : linea(tipo, 43.6);

let ganadas = 0, total = 0;
console.log(cantidad, "arqueros por bloque. Victorias por mapa:", Object.keys(MAPAS).join(", "));
for (const mixto of [false, true]) {
  for (const rival of [INFANTERIA, CABALLERIA, MAGO] as const) {
    if (COSTOS[rival] !== COSTOS[ARQUERO]) throw new Error("Presupuestos distintos");
    let empates = 0;
    const victorias = Object.values(MAPAS).map(crearMapa => {
      const terreno = crearMapa(cfg.ancho, cfg.alto);
      let gana = 0;
      for (let k = 0; k < semillas; k++) for (const lado of [AZUL, ROJO] as const) {
        const azul = formar(AZUL, ejercito(lado === AZUL ? ARQUERO : rival, mixto), cfg);
        const rojo = formar(ROJO, ejercito(lado === ROJO ? ARQUERO : rival, mixto), cfg);
        const batalla = new Batalla([azul, rojo], cfg, crearAzar("arqueros-" + (inicio + k)), terreno);
        while (batalla.resultado === null) batalla.avanzar();
        if (batalla.resultado === lado) gana++;
        if (batalla.resultado === "empate") empates++;
      }
      return gana;
    });
    const suma = victorias.reduce((a, b) => a + b, 0);
    const batallas = semillas * 2 * victorias.length;
    ganadas += suma;
    total += batallas;
    console.log(mixto ? "Apoyo" : "Puros", NOMBRES[rival], victorias.join(" "), "=", suma, "de", batallas, "empates", empates);
  }
}
console.log(`Victorias de los arqueros: ${ganadas}/${total} (${(100 * ganadas / total).toFixed(1)} %)`);
