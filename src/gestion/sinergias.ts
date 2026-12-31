/**
 * Catalogo de sinergias: 71 parejas de edificios que dan algo mas cuando estan juntos en la misma zona.
 * Los valores son provisorios y son lo que suma cada nivel. Las reglas estan en partida.ts.
 */
import { ARQUERO as A, CABALLERIA as C, INFANTERIA as I, MAGO as M } from "../tipos.ts";
import { ajuste, oro, pelea, pr, type Efecto, type IdEdificio } from "./edificios.ts";

/** Lo que le falta al juego para que una sinergia se pueda descubrir, ademas de sus edificios. */
export type Requisito = "tecnologia" | "incursiones";
export interface FichaSinergia {
  nombre: string;
  partes: [IdEdificio, IdEdificio];
  /** Sin esto no se descubre, no suma EXP y no hace nada, aunque esten los dos edificios. */
  requiere?: Requisito;
  /** Lo que va a dar cuando tenga su requisito. */
  beneficio?: string;
  /** Lo que suma cada nivel, por cada zona que la tiene. */
  efectos: Efecto[];
}
const da = (nombre: string, a: IdEdificio, b: IdEdificio, ...efectos: Efecto[]): FichaSinergia => ({ nombre, partes: [a, b], efectos });
const espera = (nombre: string, a: IdEdificio, b: IdEdificio, requiere: Requisito, beneficio: string): FichaSinergia => ({ nombre, partes: [a, b], efectos: [], requiere, beneficio });

/** La letra del id dice el grupo: Comun, Astral, Umbral, Regional o cruzada (X). */
export const SINERGIAS = {
  C01: da("Abastecimiento", "mercado", "granero", oro(3)),
  C02: da("Suministros militares", "granero", "herreria", pelea("vida", 4, I)),
  C03: da("Acero templado", "herreria", "academia-militar", pelea("ataque", 4, I)),
  C04: da("Formación profesional", "academia-militar", "cuartel", pr(1)),
  C05: da("Caballería real", "cuartel", "establo", pelea("vida", 4, C)),
  C06: da("Arqueros montados", "establo", "campo-de-tiro", pelea("velocidad", 4, A)),
  C07: da("Posición elevada", "campo-de-tiro", "torre", pelea("alcance", 3, A)),
  C08: espera("Red de vigilancia", "torre", "gremio-de-espias", "tecnologia", "Contraespionaje"),
  C09: espera("Robo intelectual", "gremio-de-espias", "laboratorio", "tecnologia", "PI por conquistas"),
  C10: da("Ingeniería avanzada", "laboratorio", "taller", ajuste("ritmo", 20)),
  C11: da("Producción artesanal", "taller", "mercado", ajuste("ampliar", 5)),

  A01: da("Misericordia divina", "catedral", "hospital", ajuste("bajas", 10)),
  A02: da("Nutrición sagrada", "hospital", "granero", pelea("vida", 3)),
  A03: da("Muralla inexpugnable", "bastion", "torre", ajuste("muralla", 5)),
  A04: da("Armadura bendita", "bastion", "herreria", pelea("defensa", 3)),
  A05: espera("Sabiduría celestial", "santuario-solar", "laboratorio", "tecnologia", "PI por turno"),
  A06: da("Gracia solar", "santuario-solar", "catedral", pelea("regeneracion", 0.3)),
  A07: da("Doctrina militar", "biblioteca", "academia-militar", pelea("defensa", 4, I)),
  A08: espera("Archivos secretos", "biblioteca", "gremio-de-espias", "tecnologia", "Contraespionaje"),
  A09: da("Cruzada sagrada", "orden-de-paladines", "establo", pelea("defensa", 4, C)),
  A10: da("Juramento de lealtad", "orden-de-paladines", "cuartel", pr(1)),
  A11: da("Flechas de luz", "prisma-astral", "campo-de-tiro", pelea("cadencia", 4, A)),
  A12: da("Concentración celestial", "prisma-astral", "santuario-solar", pelea("alcance", 3, M)),
  A13: da("Día de celebración", "campanario", "mercado", oro(3)),
  A14: espera("Llamado de auxilio", "campanario", "hospital", "incursiones", "PR para defenderse de los goblins"),
  A15: espera("Revelación", "biblioteca", "prisma-astral", "tecnologia", "Investigaciones más baratas"),
  A16: espera("Llamado a las armas", "campanario", "orden-de-paladines", "incursiones", "Defensa ante incursiones"),

  U01: da("Legión eterna", "necropolis", "cuartel", ajuste("cosecha", 10)),
  U02: da("Pacto de los muertos", "necropolis", "altar-de-sangre", pelea("vampirismo", 2)),
  U03: da("Tributo de carne", "altar-de-sangre", "granero", pelea("vida", 3)),
  U04: da("Acero sangriento", "altar-de-sangre", "herreria", pelea("vampirismo", 3, I)),
  U05: espera("Conocimiento prohibido", "santuario-lunar", "laboratorio", "tecnologia", "PI por turno"),
  U06: da("Noche eterna", "santuario-lunar", "nido-de-sombras", pelea("ataque", 4, M)),
  U07: da("Industria infernal", "fundicion-infernal", "taller", ajuste("ritmo", 20)),
  U08: da("Legión ardiente", "fundicion-infernal", "academia-militar", pelea("ataque", 4, I)),
  U09: espera("Flechas envenenadas", "laboratorio-alquimico", "campo-de-tiro", "tecnologia", "Las flechas envenenan"),
  U10: espera("Peste negra", "laboratorio-alquimico", "necropolis", "tecnologia", "El rival se cura menos"),
  U11: da("Ojos en la oscuridad", "gremio-de-asesinos", "gremio-de-espias", pelea("espionaje", 1)),
  U12: da("Mercado negro", "gremio-de-asesinos", "mercado", ajuste("botin", 2)),
  U13: da("Emboscada", "nido-de-sombras", "torre", ajuste("emboscada", 5)),
  U14: espera("Golpe silencioso", "nido-de-sombras", "gremio-de-asesinos", "tecnologia", "Probabilidad de golpe crítico"),
  U15: da("Jinetes del apocalipsis", "foso-de-entrenamiento", "establo", pelea("ataque", 4, C)),
  U16: da("Bautismo de fuego", "foso-de-entrenamiento", "fundicion-infernal", pelea("cadencia", 4, I)),

  R01: da("Cosecha abundante", "molino", "granero", pr(1)),
  R02: da("Exportación agrícola", "molino", "mercado", oro(3)),
  R03: da("Tierra prometida", "molino", "catedral", pelea("vida", 3)),
  R04: da("Reclutamiento forzoso", "molino", "foso-de-entrenamiento", ajuste("reclutar", 5)),
  R05: da("Maestros carpinteros", "aserradero", "taller", ajuste("construir", 5)),
  R06: da("Madera flexible", "aserradero", "campo-de-tiro", pelea("ataque", 4, A)),
  R07: espera("Producción de papel", "aserradero", "biblioteca", "tecnologia", "PI por turno"),
  R08: espera("Extractos naturales", "aserradero", "laboratorio-alquimico", "tecnologia", "Efectos negativos más fuertes"),
  R09: da("Ruta comercial", "puente", "mercado", oro(3)),
  R10: da("Paso fortificado", "puente", "torre", ajuste("muralla", 5)),
  R11: da("Puerta del reino", "puente", "bastion", pelea("defensa", 4, I)),
  R12: da("Peaje clandestino", "puente", "gremio-de-asesinos", ajuste("botin", 2)),
  R13: da("Mineral refinado", "mina", "herreria", pelea("ataque", 3)),
  R14: da("Herramientas de precisión", "mina", "taller", ajuste("ampliar", 5)),
  // Potencia magica: por ahora, el area de los hechizos, para que no repita el ataque de magos.
  R15: da("Cristales puros", "mina", "prisma-astral", pelea("area", 4)),
  R16: espera("Metal maldito", "mina", "fundicion-infernal", "tecnologia", "Los golpes ignoran parte de la defensa"),
  R17: da("Armas volcánicas", "forja-volcanica", "academia-militar", pelea("ataque", 4, I)),
  R18: espera("Investigación geotérmica", "forja-volcanica", "laboratorio", "tecnologia", "PI por turno"),
  R19: espera("Prueba de fe", "forja-volcanica", "orden-de-paladines", "tecnologia", "Resistencia a la magia"),
  R20: da("Corazón del abismo", "forja-volcanica", "santuario-lunar", pelea("ataque", 4, M)),

  X01: espera("Ciclo eterno", "catedral", "necropolis", "tecnologia", "Probabilidad de evitar una muerte, una vez por soldado"),
  X02: da("Fortaleza infernal", "bastion", "fundicion-infernal", pelea("espinas", 4)),
  X03: da("Eclipse", "santuario-solar", "santuario-lunar", pelea("ataque", 3, M), pelea("alcance", 2, M)),
  X04: da("Transfusión", "hospital", "altar-de-sangre", pelea("vampirismo", 2)),
  X05: espera("Sabiduría prohibida", "biblioteca", "laboratorio-alquimico", "tecnologia", "Investigaciones más baratas"),
  X06: espera("Justicia implacable", "orden-de-paladines", "gremio-de-asesinos", "tecnologia", "Daño de los golpes críticos"),
  X07: espera("Luz negra", "prisma-astral", "nido-de-sombras", "tecnologia", "Los golpes ignoran parte de la defensa"),
  X08: da("Marcha del juicio", "campanario", "foso-de-entrenamiento", pelea("velocidad", 3), pelea("cadencia", 3)),
} satisfies Record<string, FichaSinergia>;
export type IdSinergia = keyof typeof SINERGIAS;
export const IDS_SINERGIAS = Object.keys(SINERGIAS) as IdSinergia[];

/** Las parejas en las que participa un edificio. */
export const sinergiasDe = (id: IdEdificio): IdSinergia[] => IDS_SINERGIAS.filter((s) => (SINERGIAS[s].partes as IdEdificio[]).includes(id));
