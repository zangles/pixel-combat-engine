import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

// El Worker va como texto adentro de la pagina: asi sigue siendo un solo archivo.
const obrero = await build({ entryPoints: ["src/obrero.ts"], bundle: true, minify: true, format: "iife", target: "es2022", charset: "utf8", write: false });
const r = await build({ define: { OBRERO: JSON.stringify(obrero.outputFiles[0].text) }, entryPoints: ["src/main.ts"], bundle: true, loader: { ".jpg": "dataurl", ".png": "dataurl", ".webp": "dataurl" }, format: "esm", target: "es2022", charset: "utf8", write: false });
mkdirSync("dist", { recursive: true });
const html = readFileSync("src/index.html", "utf8").replace("/*ESTILO*/", () => ["src/corte.css", "src/gestion/campania.css"].map(f => readFileSync(f, "utf8")).join("\n")).replace("/*MOTOR*/", () => r.outputFiles[0].text);
writeFileSync("dist/index.html", html);
