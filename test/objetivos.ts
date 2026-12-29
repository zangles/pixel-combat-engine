/** Eleccion de objetivo y robo de vida, en situaciones armadas a mano. Muestra todo lo que falla. */
import type { IdComportamiento } from "../src/comportamientos.ts";
import type { Modificador } from "../src/modificadores.ts";
import { ARQUERO, Batalla, CONFIG, INFANTERIA, MAGO, type Bloque, type Config, type Tipo } from "../src/motor.ts";
import { BOSQUE, Terreno } from "../src/terreno.ts";

const cfg: Config = { ...CONFIG, soldadosPorBloque: [1, 1, 1, 1], filasPorBloque: [1, 1, 1, 1] };
const uno = (tipo: Tipo, x: number, y: number, comportamiento: IdComportamiento = "asalto"): Bloque => ({ tipo, x, y, soldados: 1, comportamiento });
let fallas = 0;
const ver = (que: string, dio: unknown, esperado: unknown) => {
  const bien = JSON.stringify(dio) === JSON.stringify(esperado);
  if (!bien) fallas++;
  console.log(`${bien ? "bien" : "MAL "}  ${que}${bien ? "" : `: dio ${JSON.stringify(dio)}, se esperaba ${JSON.stringify(esperado)}`}`);
};
/** Un paso de batalla. Devuelve a quien le tiro el soldado 0, o null si no tiro. */
function primerTiro(yo: Bloque, enemigos: Bloque[], preparar: (t: Terreno) => void): number | null {
  const t = new Terreno(cfg.ancho, cfg.alto);
  preparar(t);
  const b = new Batalla([[yo], enemigos], cfg, () => 0.5, t);
  (b as unknown as { espera: Float64Array }).espera.fill(0);
  b.avanzar();
  return b.disparos.find(([i]) => i === 0)?.[1] ?? null;
}
const altura = (x: number, y: number, h: number) => (t: Terreno) => (t.alturas[t.indice(x, y)] = h);

// A (soldado 1) a 26 m y 2 niveles arriba queda fuera de alcance; B (soldado 2) a 28 m y a nivel, no.
ver("arquero tira al que alcanza aunque haya otro mas cerca y mas alto", primerTiro(uno(ARQUERO, 50, 50), [uno(INFANTERIA, 76, 50), uno(INFANTERIA, 50, 78)], altura(76, 50, 2)), 2);
ver("mago, igual", primerTiro(uno(MAGO, 50, 50), [uno(INFANTERIA, 71, 50), uno(INFANTERIA, 50, 73)], altura(71, 50, 2)), 2);
ver("arquero tira al despejado aunque haya otro mas cerca tras los arboles", primerTiro(uno(ARQUERO, 50, 50), [uno(INFANTERIA, 74, 50), uno(INFANTERIA, 50, 76)], (t) => t.pintar(62, 50, 8, BOSQUE)), 2);
ver("si los dos estan a tiro, al mas cercano", primerTiro(uno(ARQUERO, 50, 50), [uno(INFANTERIA, 70, 50), uno(INFANTERIA, 50, 76)], altura(150, 100, 1)), 1);
ver("en Caceria, a un arquero a tiro antes que a una infanteria mas cerca", primerTiro(uno(ARQUERO, 50, 50, "caceria"), [uno(INFANTERIA, 65, 50), uno(ARQUERO, 50, 78)], altura(150, 100, 1)), 2);
ver("en Caceria, sigue a su presa y no se distrae con infanteria a tiro", primerTiro(uno(ARQUERO, 50, 50, "caceria"), [uno(INFANTERIA, 65, 50), uno(ARQUERO, 50, 82)], altura(150, 100, 1)), null);

// Robo de vida: atacante con 50, victima con 1, golpe de 10.
function robo(atacantes: number, tipo: Tipo, vidaVictima: number, victimas: number): number[] {
  const mods: [Modificador[], Modificador[]] = [[{ atributo: "vampirismo", valor: 100 }, { atributo: "vida", valor: 300 }], []];
  const b = new Batalla(
    [Array.from({ length: atacantes }, (_, k) => uno(tipo, 50, 50 + k * 1.2)), Array.from({ length: victimas }, (_, k) => uno(INFANTERIA, 51.2, 50.6 + k * 0.3))],
    cfg, () => 0.5, undefined, mods,
  );
  const espera = (b as unknown as { espera: Float64Array }).espera.fill(1e9);
  for (let k = 0; k < atacantes; k++) [espera[k], b.vida[k]] = [0, 50];
  for (let k = atacantes; k < b.total; k++) b.vida[k] = vidaVictima;
  b.avanzar();
  return [...b.vida.slice(0, atacantes)].map((v) => Math.round((v - 50) * 1000) / 1000);
}
ver("recupera solo la vida que habia", robo(1, INFANTERIA, 1, 1), [1]);
ver("si el golpe no mata, recupera todo el danio", robo(1, INFANTERIA, 90, 1), [10]);
ver("dos que rematan juntos se la reparten", robo(2, INFANTERIA, 1, 1), [0.5, 0.5]);
ver("un hechizo suma lo que saco a cada uno", robo(1, MAGO, 3, 4), [12]);
if (fallas) process.exit(1);
