import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const r = await build({ entryPoints: ["src/main.ts"], bundle: true, loader: { ".jpg": "dataurl", ".png": "dataurl" }, format: "esm", target: "es2022", charset: "utf8", write: false });
mkdirSync("dist", { recursive: true });
const html = readFileSync("src/index.html", "utf8").replace("/*ESTILO*/", () => readFileSync("src/corte.css", "utf8")).replace("/*MOTOR*/", () => r.outputFiles[0].text);
writeFileSync("dist/index.html", html);
