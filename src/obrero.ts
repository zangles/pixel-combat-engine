/** Corre en un Worker: juega las batallas en miniatura de la IA sin frenar la pagina. */
import { jugarPrueba, type Prueba } from "./encuentro.ts";
import type { Modificador } from "./modificadores.ts";
import { CONFIG } from "./motor.ts";
import { Terreno } from "./terreno.ts";

export interface Encargo { tanda: number; casillas: Uint8Array; alturas: Uint8Array; mejoras: Modificador[]; prueba: Prueba }

// El mapa se conserva entre pruebas de la misma tanda, con sus caminos ya calculados.
let actual: { tanda: number; terreno: Terreno } | undefined;
self.onmessage = ({ data }: MessageEvent<Encargo>) => {
  const { tanda, casillas, alturas, mejoras, prueba } = data;
  if (actual?.tanda !== tanda) actual = { tanda, terreno: new Terreno(CONFIG.ancho, CONFIG.alto, casillas, alturas) };
  (self as unknown as { postMessage(puntos: number): void }).postMessage(jugarPrueba({ terreno: actual.terreno, mejoras }, prueba));
};
