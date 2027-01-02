/** Origen local independiente para el guardado de la prueba, sin exponer el repositorio. */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const servidor = createServer((req, res) => {
  const ruta = req.url === "/" ? "test/interfaz-investigacion.html" : req.url === "/batalla" ? "test/interfaz-batalla.html" : req.url === "/dist/index.html" ? "dist/index.html" : null;
  if (!ruta) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  res.end(readFileSync(ruta));
});
servidor.listen(0, "127.0.0.1", () => {
  const direccion = servidor.address();
  if (direccion && typeof direccion === "object") {
    const origen = "http://127.0.0.1:" + direccion.port;
    console.log("Investigación " + origen + "/\nBatallas " + origen + "/batalla");
  }
});
setTimeout(() => servidor.close(), 300_000);
