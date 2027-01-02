/**
 * Todo el contenido del arbol tecnologico. Para cambiarlo alcanza con este archivo: el dibujo y las reglas lo leen.
 * Los nombres, bonus y requisitos son de ejemplo. Lo que da un nodo esta en DA; el que no figura ahi todavia no hace nada.
 *
 * Cada isla se describe acostada, como si saliera de la moneda hacia la derecha, y despues se gira a su lado.
 * `en: [adelante, costado]` cuenta hexagonos. Adelante se aleja de la moneda. El costado va en diagonal: positivo
 * para la rama astral y negativo para la umbral.
 */
import type { Bonus } from "./bonus.ts";
import type { Requisito } from "./condiciones.ts";

export type Rama = "tronco" | "astral" | "umbral" | "convergencia";
export type Tamanio = "chico" | "grande";
/** oculto: no existe para el jugador hasta cumplir lo que pide. silueta: se ve que hay algo. visible: se ve entero. */
export type Visibilidad = "oculto" | "silueta" | "visible";
export type Dibujo = "oro" | "casco" | "libro" | "escudo" | "armas" | "pergamino" | "laurel" | "reloj" | "martillo" | "trigo" | "balanza";

export interface Nodo {
  id: string;
  nombre: string;
  /** La idea de lo que hace. Con `da`, en pantalla se lee lo que da de verdad. */
  efecto: string;
  da?: Bonus[];
  isla: IdIsla;
  rama: Rama;
  tamanio: Tamanio;
  en: [adelante: number, costado: number];
  /** De que nodos sale. A uno de convergencia le hacen falta todos; a los demas, cualquiera. */
  desde: string[];
  visibilidad: Visibilidad;
  /** Solo si el camino que llega tiene que verse distinto de lo que dicen sus dos puntas. */
  camino?: Visibilidad;
  dibujo?: Dibujo;
  /** Lo que hace falta para investigarlo, ademas de haber llegado. Una vez investigado no se pierde. */
  pide?: Requisito[];
  /** Lo que hace falta para que aparezca. Hasta entonces no existe; despues se recuerda, tambien en otras eras. */
  revela?: Requisito[];
}

export const ISLAS = ["economia", "guerra", "tactica", "inteligencia", "quimica", "mistica"] as const;
export type IdIsla = (typeof ISLAS)[number];
export const NOMBRE_ISLA: Record<IdIsla, string> = { economia: "Economía", guerra: "Guerra", tactica: "Táctica", inteligencia: "Inteligencia", quimica: "Química", mistica: "Mística" };

type Fila = [nombre: string, efecto: string, dibujo?: Dibujo];
/** Cinco nodos: chico, grande, chico, grande y un desvio. */
type Tramo = [Fila, Fila, Fila, Fila, Fila];
interface Isla { tronco: Fila; astral: Tramo; umbral: Tramo; convergencia: [Fila, Fila]; /** De cual de los dos grandes sale el desvio. */ desvio: 1 | 2 }

const INICIO = 6;
const LADO = 3;
const id = (isla: IdIsla, nombre: string): string => `${isla}/${nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, "-")}`;

/** La forma basica que hoy comparten las seis islas. Para una distinta se puede escribir su lista de nodos a mano. */
function armar(isla: IdIsla, { tronco, astral, umbral, convergencia, desvio }: Isla): Nodo[] {
  const nodo = ([nombre, efecto, dibujo]: Fila, rama: Rama, tamanio: Tamanio, en: [number, number], desde: string[]): Nodo =>
    ({ id: id(isla, nombre), nombre, efecto, isla, rama, tamanio, en, desde, visibilidad: rama === "convergencia" ? "oculto" : "visible", ...(dibujo ? { dibujo } : {}) });
  const raiz = nodo(tronco, "tronco", "grande", [INICIO, 0], []);
  const lado = (rama: "astral" | "umbral", filas: Tramo): Nodo[] => {
    const s = rama === "astral" ? 1 : -1;
    const [a, b, c, d, e] = filas;
    const nodos = [
      nodo(a, rama, "chico", [INICIO, LADO * s], [raiz.id]),
      nodo(b, rama, "grande", [INICIO + 2, LADO * s], [id(isla, a[0])]),
      nodo(c, rama, "chico", [INICIO + 4, LADO * s], [id(isla, b[0])]),
      nodo(d, rama, "grande", [INICIO + 6, LADO * s], [id(isla, c[0])]),
    ];
    const salida = nodos[desvio === 1 ? 1 : 3];
    return [...nodos, nodo(e, rama, "chico", [salida.en[0], (LADO + 2) * s], [salida.id])];
  };
  const [ast, umb] = [lado("astral", astral), lado("umbral", umbral)];
  const cruce = nodo(convergencia[0], "convergencia", "chico", [INICIO + 4 + LADO, 0], [ast[2].id, umb[2].id]);
  return [raiz, ...ast, ...umb, cruce, nodo(convergencia[1], "convergencia", "grande", [INICIO + 6 + LADO, 0], [cruce.id])];
}

const CONTENIDO: Record<IdIsla, Isla> = {
  economia: {
    desvio: 2,
    tronco: ["Comercio", "+2 de oro por turno.", "oro"],
    astral: [
      ["Caminos reales", "+1 de oro por turno por cada región dominada."],
      ["Administración", "Permite dos obras a la vez en cada región.", "martillo"],
      ["Graneros comunes", "+1 PR por turno."],
      ["Grandes obras", "Habilita los niveles 4 y 5 de los edificios.", "balanza"],
      ["Arqueología", "Reconstruir una ruina cuesta la mitad de oro."],
    ],
    umbral: [
      ["Tributo", "+3 de oro por batalla ganada."],
      ["Saqueo", "Destruir un edificio rival da el doble de oro.", "oro"],
      ["Trabajo forzado", "Las obras tardan un turno menos, con mínimo uno."],
      ["Expolio", "Demoler un edificio propio devuelve la mitad de su oro.", "martillo"],
      ["Excavación", "Una ruina se puede vaciar a cambio de puntos de investigación."],
    ],
    convergencia: [["Mercado gris", "Los PR cuestan 1 de oro menos."], ["Economía de guerra", "Las guarniciones se pueden pagar con oro.", "casco"]],
  },
  guerra: {
    desvio: 1,
    tronco: ["Tropa veterana", "Nivel de tropa 2.", "casco"],
    astral: [
      ["Escudos altos", "+4 % de defensa para la infantería."],
      ["Muro de escudos", "La infantería en Guardia recibe menos daño de flechas.", "escudo"],
      ["Relevo", "Una guarnición que resiste gana un bono hasta el turno siguiente."],
      ["Guardia real", "Nivel de tropa 3.", "casco"],
      ["Puntería paciente", "Los arqueros que no se movieron pegan más fuerte."],
    ],
    umbral: [
      ["Forja de armas", "+4 % de ataque para la infantería."],
      ["Golpe certero", "Los golpes pueden ser críticos.", "armas"],
      ["Puntas templadas", "Los golpes ignoran parte del bono de defensa."],
      ["Ejecución", "Los críticos rematan a quien tiene poca vida.", "armas"],
      ["Carga brutal", "La embestida de la caballería empuja al primer enemigo."],
    ],
    convergencia: [["Duelistas", "Un batallón por batalla puede elegir a qué rival buscar."], ["Maestros de armas", "Permite combinar dos tipos de tropa en un batallón.", "laurel"]],
  },
  tactica: {
    desvio: 2,
    tronco: ["Señales de ruta", "Un punto de ruta.", "pergamino"],
    astral: [
      ["Voz de mando", "Los batallones esperan una señal antes de avanzar."],
      ["Guardia", "Habilita el comportamiento Guardia.", "escudo"],
      ["Rutas encadenadas", "Dos puntos de ruta."],
      ["Gran maniobra", "Tres puntos de ruta.", "pergamino"],
      ["Formación cerrada", "Permite angostar o ensanchar un batallón."],
    ],
    umbral: [
      ["Rastreo", "Marca en el mapa los flancos que dejó libres el rival."],
      ["Cacería", "Habilita el comportamiento Cacería.", "armas"],
      ["Paso ligero", "Dos puntos de ruta."],
      ["Marcha forzada", "Habilita tramos que ignoran al enemigo.", "reloj"],
      ["Emboscada", "Un batallón escondido en el bosque no se ve hasta que ataca."],
    ],
    convergencia: [["Doble intención", "Un batallón puede cambiar de comportamiento una vez."], ["Yunque y martillo", "Si un batallón resiste de frente, el que ataca por detrás pega más.", "armas"]],
  },
  inteligencia: {
    desvio: 1,
    tronco: ["Informantes", "+1 de espionaje.", "libro"],
    astral: [
      ["Vigías", "Avisa qué región prefiere atacar el rival."],
      ["Contrainteligencia", "Resta 1 al espionaje del rival.", "escudo"],
      ["Archivos sellados", "El rival no ve tus sinergias."],
      ["Ojo que todo lo ve", "+2 de espionaje.", "libro"],
      ["Mensajeros", "Las obras se pueden ordenar desde cualquier región."],
    ],
    umbral: [
      ["Susurros", "Muestra los PR que tiene guardados el rival."],
      ["Saqueo de archivos", "Tomar un edificio da puntos de investigación.", "pergamino"],
      ["Falsos rumores", "El rival ve un batallón que no existe."],
      ["Agentes dobles", "+1 de espionaje y resta 1 al del rival.", "libro"],
      ["Sabotaje", "Una obra rival tarda un turno más."],
    ],
    convergencia: [["Red cruzada", "Muestra una tecnología que investigó el rival."], ["Teatro de sombras", "El rival ve tu despliegue espejado hasta que empieza la batalla.", "balanza"]],
  },
  quimica: {
    desvio: 1,
    tronco: ["Estudios", "+1 punto de investigación por turno.", "trigo"],
    astral: [
      ["Medicina", "La tropa recupera vida cuando no pelea."],
      ["Antídotos", "La tropa se cura del veneno al salir del combate.", "trigo"],
      ["Ungüentos", "Se recupera parte de los PR caídos en cada batalla."],
      ["Último aliento", "Cada soldado puede sobrevivir una vez a un golpe mortal.", "laurel"],
      ["Método", "Investigar cuesta menos."],
    ],
    umbral: [
      ["Toxinas", "Las flechas envenenan."],
      ["Heridas abiertas", "El rival se cura menos.", "armas"],
      ["Ácidos", "Los hechizos bajan la defensa de quien alcanzan."],
      ["Alquimia de guerra", "El veneno y las heridas son más fuertes.", "martillo"],
      ["Contagio", "Un soldado envenenado que cae contagia al de al lado."],
    ],
    convergencia: [["Dosis justa", "El veneno que hacés también cura a los tuyos."], ["Archivo prohibido", "Habilita el edificio híbrido Archivo prohibido.", "libro"]],
  },
  mistica: {
    desvio: 2,
    tronco: ["Canalización", "+5 % de área para los hechizos.", "laurel"],
    astral: [
      ["Plegaria", "Los magos protegen a la tropa que tienen adelante."],
      ["Guardas arcanas", "La tropa recibe menos daño de hechizos.", "escudo"],
      ["Luz serena", "Los hechizos no lastiman si caen sobre los tuyos."],
      ["Amanecer", "En la batalla final, tu tropa se cura mientras pelea.", "laurel"],
      ["Intuición arquitectónica", "Muestra pistas de las sinergias sin descubrir."],
    ],
    umbral: [
      ["Ofrenda", "Perder un batallón fortalece a los que quedan."],
      ["Sed", "Toda la tropa roba vida.", "armas"],
      ["Eco de los caídos", "Se ganan PR por las bajas enemigas."],
      ["Noche sin fin", "En la batalla final, tu tropa ataca más rápido.", "reloj"],
      ["Pacto", "Se puede entregar un edificio a cambio de PR."],
    ],
    convergencia: [["Penumbra", "Los magos pueden alternar entre dañar y proteger."], ["Eclipse", "Habilita el edificio híbrido Templo del eclipse.", "balanza"]],
  },
};

/**
 * El horizonte del conocimiento: el circulo que limita lo que se puede saber en esta era. Crece parejo con una condicion.
 * Las medidas van en hexagonos desde la moneda. Con `inicio` 8.5 empieza a la vista lo primero de cada rama, y todo
 * el arbol entra en 15.8. Con estos numeros, 100 de Grandeza conjunta agrandan el circulo un hexagono y medio.
 */
export const HORIZONTE = { de: "grandeza-conjunta", inicio: 8.5, cada: 100, crece: 1.5 };

const tener = (edificio: string, min = 1): Requisito => ({ de: `edificio/${edificio}`, min });
const llegar = (de: string, min = 1): Requisito => ({ de, min });
/** Los nombres de las condiciones estan en src/gestion/condiciones.ts. */
const PIDE: Record<string, Requisito[]> = {
  "guerra/forja-de-armas": [{ alguno: [tener("herreria"), tener("forja-volcanica")] }],
  "guerra/puntas-templadas": [tener("herreria", 2)],
  "guerra/guardia-real": [tener("cuartel", 3), tener("herreria")],
  "guerra/carga-brutal": [tener("establo")],
  "economia/administracion": [llegar("regiones")],
  "economia/grandes-obras": [tener("taller", 2), llegar("regiones", 2)],
  "tactica/gran-maniobra": [tener("academia-militar", 2)],
  "inteligencia/contrainteligencia": [{ alguno: [tener("gremio-de-espias"), tener("campanario")] }],
  "inteligencia/saqueo-de-archivos": [llegar("conquistas")],
  "quimica/medicina": [tener("hospital")],
  "quimica/toxinas": [tener("laboratorio-alquimico")],
  "quimica/ultimo-aliento": [tener("hospital", 3), llegar("grandeza", 200)],
  "mistica/plegaria": [{ alguno: [tener("catedral"), tener("santuario-solar")] }],
  "mistica/ofrenda": [{ alguno: [tener("necropolis"), tener("altar-de-sangre")] }],
  "mistica/eclipse": [tener("santuario-solar"), tener("santuario-lunar")],
};
const da = (id: string, valor: number, resto: Partial<Bonus> = {}): Bonus => ({ id, valor, ...resto });
const INFANTERIA = 0;
/** Los nombres de los bonus estan en src/gestion/bonus.ts. */
const DA: Record<string, Bonus[]> = {
  "economia/comercio": [da("oro", 2)],
  "economia/caminos-reales": [da("oro", 1, { por: "regiones" })],
  "economia/administracion": [da("regla/obras", 1)],
  "economia/graneros-comunes": [da("pr", 1)],
  "economia/arqueologia": [da("regla/reconstruir", 50)],
  "economia/tributo": [da("regla/botin", 3)],
  "economia/trabajo-forzado": [da("regla/apuro", 1)],
  "economia/mercado-gris": [da("regla/reclutar", 25)],
  "guerra/tropa-veterana": [da("regla/tropa", 1)],
  "guerra/escudos-altos": [da("combate/defensa", 4, { tropa: INFANTERIA })],
  "guerra/guardia-real": [da("regla/tropa", 1)],
  "guerra/forja-de-armas": [da("combate/ataque", 4, { tropa: INFANTERIA })],
  "tactica/senales-de-ruta": [da("combate/ruta", 1)],
  "tactica/guardia": [da("combate/guardia", 1)],
  "tactica/rutas-encadenadas": [da("combate/ruta", 1)],
  "tactica/gran-maniobra": [da("combate/ruta", 1)],
  "tactica/caceria": [da("combate/caceria", 1)],
  "tactica/paso-ligero": [da("combate/ruta", 1)],
  "tactica/marcha-forzada": [da("combate/marcha", 1)],
  "inteligencia/informantes": [da("combate/espionaje", 1)],
  "inteligencia/ojo-que-todo-lo-ve": [da("combate/espionaje", 2)],
  "inteligencia/agentes-dobles": [da("combate/espionaje", 1)],
  "quimica/estudios": [da("pi", 1)],
  "quimica/medicina": [da("combate/regeneracion", 0.5)],
  "quimica/unguentos": [da("regla/bajas", 10)],
  "mistica/canalizacion": [da("combate/area", 5)],
  "mistica/sed": [da("combate/vampirismo", 5)],
  "mistica/eco-de-los-caidos": [da("regla/cosecha", 10)],
};
const REVELA: Record<string, Requisito[]> = {
  "economia/arqueologia": [llegar("ruinas")],
  "inteligencia/sabotaje": [llegar("perdidos")],
  "mistica/intuicion-arquitectonica": [llegar("sinergias", 5)],
};
/** Para que las pruebas avisen si quedo un id mal escrito. */
export const CON_DATOS = [...Object.keys(PIDE), ...Object.keys(REVELA), ...Object.keys(DA)];

export const NODOS: Nodo[] = ISLAS.flatMap((isla) => armar(isla, CONTENIDO[isla])).map((n) => ({
  ...n,
  ...(DA[n.id] ? { da: DA[n.id] } : {}),
  ...(PIDE[n.id] ? { pide: PIDE[n.id] } : {}),
  ...(REVELA[n.id] ? { revela: REVELA[n.id] } : {}),
}));

export type ClaseCosto = "inicial" | "menor" | "mayor" | "especializacion" | "convergencia" | "legendaria";
const EXCEPCIONES: Record<string, ClaseCosto> = {};
export const claseCosto = (n: Nodo): ClaseCosto => EXCEPCIONES[n.id] ??
  (n.rama === "convergencia" ? "convergencia" : n.rama === "tronco" ? "inicial" : n.tamanio === "chico" ? "menor" : "mayor");

// Solo habilitamos pasos sin efecto si conducen a contenido jugable.
const ruta = new Set<string>();
const pendientes = NODOS.filter((n) => n.da?.length);
while (pendientes.length) {
  const n = pendientes.pop()!;
  if (ruta.has(n.id)) continue;
  ruta.add(n.id);
  pendientes.push(...NODOS.filter((p) => n.desde.includes(p.id)));
}
export const contenido = (n: Nodo) => n.da?.length ? "real" : ruta.has(n.id) ? "paso" : "pendiente";
