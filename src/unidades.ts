import type { IdComportamiento } from "./comportamientos.ts";
import type { TipoTerreno } from "./terreno.ts";
import type { PorTipo } from "./tipos.ts";

/** Como se muestra cada unidad. Cada bando conserva su familia de color: frios contra calidos. */
export const NOMBRES: PorTipo<string> = ["Infantería", "Arqueros", "Caballería", "Magos"];
export const COLORES: [PorTipo<string>, PorTipo<string>] = [
  ["#3f9bff", "#c4e3ff", "#25d9c4", "#a98bff"],
  ["#ff4a36", "#ffc9a3", "#ffa81f", "#ff6fc3"],
];
export const COLORES_GOBLIN: PorTipo<string> = ["#9ee65c", "#cbffa1", "#61dc86", "#b9e846"];
/** Tamanio del dibujo respecto de un infante. */
export const ESCALAS: PorTipo<number> = [1, 1, 1.45, 1.15];
/** Trazos en una caja de 24 x 24. Se usan en el campo y en el menu. */
export const ICONOS: Record<IdComportamiento, string> = {
  asalto: "M4 12H19M13 6L19 12L13 18",
  caceria: "M12 5A7 7 0 1 0 12 19A7 7 0 1 0 12 5M12 2V8M12 16V22M2 12H8M16 12H22",
  guardia: "M12 3L19 6V12C19 16.5 16 19.5 12 21C8 19.5 5 16.5 5 12V6Z",
};

export const VISTA_TERRENO: Record<TipoTerreno, { nombre: string; efecto: string; color: string; detalle: string }> = {
  0: { nombre: "Suelo", efecto: "Tierra firme. Si la pintás sobre el río, queda un paso de tierra.", color: "#859b27", detalle: "#a5b843" },
  1: { nombre: "Río", efecto: "Frena mucho a todos, menos a los magos.", color: "#007887", detalle: "#25c8d3" },
  3: { nombre: "Puente", efecto: "Arrastrá de una esquina a la opuesta para trazar el puente. La calzada es seca. El agua bajo el arco frena a las tropas.", color: "#957354", detalle: "#e8c79a" },
  2: { nombre: "Bosque", efecto: "Frena un poco a pie y casi detiene a la caballería. Las flechas no atraviesan más de dos casillas.", color: "#1f3018", detalle: "#3a5a2b" },
};
/** Insignia de un batallon que tiene una ruta por delante. */
export const RUTA = "M5 20A2 2 0 1 0 5 16A2 2 0 1 0 5 20M7 18H15A3.5 3.5 0 0 0 15 11H9A3.5 3.5 0 0 1 9 4H19M16 1L19 4L16 7";

/** Colores de las seis cotas en el selector de altura. */
export const tonoAltura = (h:number):string => ["#667f1f","#91af2c","#bdbe36","#dcb23a","#d18b29","#c56621"][h];
