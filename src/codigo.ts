/** Convierte datos en un texto corto para copiar y pegar, y al reves. */
const PREFIJO = "ANV-";

const pasar = async (datos: Uint8Array<ArrayBuffer>, por: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await new Response(new Blob([datos]).stream().pipeThrough(por)).arrayBuffer());

export async function codificar(datos: unknown): Promise<string> {
  const bytes = await pasar(new TextEncoder().encode(JSON.stringify(datos)), new CompressionStream("deflate-raw"));
  return PREFIJO + btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function decodificar(codigo: string): Promise<unknown> {
  const limpio = codigo.replace(/\s/g, "");
  if (!limpio.startsWith(PREFIJO)) throw new Error("No es un codigo de combate");
  const texto = atob(limpio.slice(PREFIJO.length).replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = await pasar(Uint8Array.from(texto, (c) => c.charCodeAt(0)), new DecompressionStream("deflate-raw"));
  return JSON.parse(new TextDecoder().decode(bytes));
}
