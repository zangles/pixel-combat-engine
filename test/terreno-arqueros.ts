/** node test/terreno-arqueros.ts [semillas | --codigos] [escenario] [primera semilla] */
import { crearAzar } from "../src/azar.ts";
import { codificar } from "../src/codigo.ts";
import { formar } from "../src/despliegue.ts";
import { ARQUERO, AZUL, Batalla, CABALLERIA, CONFIG, ROJO, VERSION_MOTOR, type Bando, type Tipo } from "../src/motor.ts";
import { calcularFlujo } from "../src/rutas.ts";
import { BOSQUE, CASILLA, RIO, Terreno } from "../src/terreno.ts";

const escenarios = {
  asalto: { asalto: true },
  llano: {},
  colina: { altura: 5 },
  bosque: { bosque: 4 },
  rio: { rio: 16 },
  combinado: { altura: 5, rio: 20 },
  paso: { paso: 8 },
  vado: { paso: 8, rio: 16 },
  fortin: { paso: 8, rio: 20, altura: 5 },
  estrecho: { paso: 4, rio: 20, altura: 5 },
  garganta: { paso: 4, rio: 32, altura: 5, largo: 32 },
  desfiladero: { paso: 4, rio: 32, largo: 32 },
  curva4: { paso: 4, rio: 32, altura: 5, largo: 32, curva: 4 },
  curva8: { paso: 4, rio: 32, altura: 5, largo: 32, curva: 8 },
  curva12: { paso: 4, rio: 32, altura: 5, largo: 32, curva: 12 },
};
type Escenario = { asalto?: boolean; altura?: number; bosque?: number; rio?: number; paso?: number; largo?: number; curva?: number };

// Distancias desde el borde de los arqueros. La subida siempre es de un nivel por casilla.
function mapa(lado: Bando, { altura = 0, rio = 0, bosque = 0, paso = 0, largo = 16, curva = 0 }: Escenario) {
  const t = new Terreno(CONFIG.ancho, CONFIG.alto);
  for (let i = 0; i < t.alturas.length; i++) {
    const c = i % t.columnas;
    const x = (lado === AZUL ? c : t.columnas - 1 - c) * CASILLA;
    const y = (Math.floor(i / t.columnas) + 0.5) * CASILLA;
    t.alturas[i] = Math.max(0, altura - Math.max(0, (x - 44) / CASILLA));
    if (x >= 48 && x < 48 + rio) t.casillas[i] = RIO;
    if (x >= 48 && x < 48 + bosque) t.casillas[i] = BOSQUE;
    const centro = CONFIG.alto / 2 - (paso === 4 ? 2 : 0);
    // El cauce cambia de lado al pie de la rampa, sin saltos de altura en el camino.
    const abierto = x < 64 ? Math.abs(y - centro + curva) <= paso / 2
      : x < 68 ? Math.abs(y - centro) <= paso / 2 + curva : Math.abs(y - centro - curva) <= paso / 2;
    if (paso && x >= 48 && x < 48 + largo && !abierto) {
      t.alturas[i] = altura ? (x < 56 ? 0 : 5) : 5;
    }
  }
  return t;
}

const codigos = process.argv[2] === "--codigos";
const n = codigos ? 1 : Number(process.argv[2] ?? 20);
const inicio = Number(process.argv[4] ?? 1);
if (!Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(inicio)) throw new Error("Semillas inválidas");
if (process.argv[3] && !Object.hasOwn(escenarios, process.argv[3])) throw new Error("Escenario desconocido");
for (const [nombre, escenario] of Object.entries<Escenario>(escenarios)) {
  if (process.argv[3] && nombre !== process.argv[3]) continue;
  for (const grupos of [1, 3]) {
    const ys = grupos === 1 ? [56] : [28.8, 56, 83.2];
    let victorias = 0, empates = 0, bajas = 0, quedan = 0;
    for (const lado of [AZUL, ROJO] as const) {
      const terreno = mapa(lado, escenario);
      const tropas = (b: Bando) => {
        const tipo = lado === b ? ARQUERO : CABALLERIA;
        const bloques = formar(b, ys.map((y): [Tipo, number, number] => [tipo, 43.6, y]), CONFIG);
        if (tipo === ARQUERO && !escenario.asalto) for (const bloque of bloques) bloque.comportamiento = "guardia";
        return bloques;
      };
      const [meta] = tropas(lado);
      const ruta = calcularFlujo(terreno, CABALLERIA, new Map([[terreno.indice(meta.x, meta.y), 0]]));
      for (const b of [...tropas(AZUL), ...tropas(ROJO)]) {
        if (!Number.isFinite(ruta.costo[terreno.indice(b.x, b.y)])) throw new Error("Caballería sin acceso en " + nombre);
      }
      if (codigos) {
        if (lado === AZUL) {
          const codigo = await codificar({
            v: VERSION_MOTOR, semilla: String(inicio), despliegue: [tropas(AZUL), tropas(ROJO)], efectos: [[], []],
            tipos: terreno.casillas.join(""), alturas: terreno.alturas.join(""), marcas: [],
          });
          console.log(nombre, grupos, codigo);
        }
        continue;
      }
      for (let k = inicio; k < inicio + n; k++) {
        const batalla = new Batalla([tropas(AZUL), tropas(ROJO)], CONFIG, crearAzar(String(k), "combate"), terreno);
        const inicial = [...batalla.vivos];
        while (batalla.resultado === null) batalla.avanzar();
        if (batalla.resultado === lado) victorias++;
        if (batalla.resultado === "empate") empates++;
        bajas += 1 - batalla.vivos[1 - lado] / inicial[1 - lado];
        quedan += batalla.vivos[lado] / inicial[lado];
      }
    }
    if (codigos) continue;
    const porcentaje = (suma: number) => (100 * suma / (2 * n)).toFixed(1) + "%";
    console.log(nombre, grupos, "victorias", victorias, "/", 2 * n, "empates", empates,
      "bajas de caballería", porcentaje(bajas), "arqueros vivos", porcentaje(quedan));
  }
}
