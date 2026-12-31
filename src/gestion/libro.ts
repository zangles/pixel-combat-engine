/** El libro del mundo: una sola pagina HTML que se lee sin conexion ni juego. */
import { AZUL, ROJO, type Bando } from "../motor.ts";
import { nombreDeEra, narrar, textos } from "../textos/index.ts";
import { avatar, panoramaFinal } from "./arte.ts";
import { crearAzar } from "../azar.ts";
import { ZONAS } from "./config.ts";
import { relatar, resumir } from "./cronica.ts";
import type { Estado } from "./partida.ts";

const limpio = (t: string): string => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const p = (t: string, clase = ""): string => `<p${clase && ` class="${clase}"`}>${limpio(t)}</p>`;

/** Como se llama el archivo: solo letras, numeros, espacios y guiones, para que cualquier sistema lo acepte. */
export const archivoDe = (mundo: string): string => `Anverso - ${textos().mundo.titulo(mundo).replace(/[^\p{L}\p{N} _-]/gu, "").trim()}.html`;

export function libro({ mundo: nombreDelMundo, eras, zonas, sinergias }: Estado): string {
  const t = textos();
  const m = t.mundo;
  const titulo = m.titulo(nombreDelMundo);
  const mundo = resumir(nombreDelMundo, eras, Object.keys(sinergias).length);
  const una = <T>(formas: T[], para: string): T => formas[Math.floor(crearAzar(mundo.semilla, `libro/${para}`)() * formas.length)];
  const caras = ([AZUL, ROJO] as const).map((b) => avatar(b).toDataURL());
  const retrato = (b: Bando, nombre: string, rol: string, cayo: boolean) =>
    `<figure class="${cayo ? "caido" : ""}"><img src="${caras[b]}" alt=""><figcaption><b>${limpio(nombre)}</b><small>${limpio(rol)}</small></figcaption></figure>`;

  // El heroe siempre a la izquierda y el villano a la derecha, como en el juego: el color dice quien vencio.
  const capitulos = eras.map((era, i) => {
    const { vencedor, nombres } = era;
    const caido: Bando = vencedor === AZUL ? ROJO : AZUL;
    const quienes = { yo: nombres[vencedor], rival: nombres[caido] };
    const grabado = narrar(relatar(eras, i), quienes).at(-1)!;
    return `<section class="era ${vencedor === AZUL ? "astral" : "umbral"}"><h2>${limpio(nombreDeEra(eras, i))}</h2>
<div class="rivales">${([AZUL, ROJO] as const).map((b) => retrato(b, nombres[b], b === vencedor ? m.vencedor : m.caido, b === caido)).join("")}</div>
${narrar(relatar(eras, i, true), quienes).map((f) => p(f)).join("\n")}
<blockquote>${p(m.enLaPiedra(nombres[vencedor]), "grabo")}${p(`«${grabado}»`)}</blockquote></section>`;
  });

  const [a, u] = mundo.eras;
  const regiones = ZONAS.map((zona) => {
    // Los dos bandos pueden tener el mismo edificio en una region: se nombra una vez.
    const edificios = [...new Set(zonas[zona].flatMap((l) => (l.edificio ? [l.edificio.tipo] : [])))];
    const caidos = eras.flatMap((e, i) => (e.final.encargo.zona === zona ? [`${e.nombres[e.vencedor === AZUL ? ROJO : AZUL]} (${nombreDeEra(eras, i)})`] : []));
    return `<figure class="region"><img src="${panoramaFinal(zona, zonas[zona])}" alt=""><figcaption><h3>${limpio(zona)}</h3>${p(edificios.length ? m.enPie(edificios) : m.vacia)}${caidos.length ? p(m.cayeron(caidos)) : ""}</figcaption></figure>`;
  });

  return `<!doctype html>
<html lang="${m.idioma}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${limpio(titulo)}</title><style>
:root{color-scheme:light;--papel:#f3e7cb;--tinta:#33261a;--oro:#a8792c;--tono:#a8792c}
*{box-sizing:border-box}
body{margin:0;background:#120d09;color:var(--tinta);font:1.12rem/1.72 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif}
main{max-width:50rem;margin:0 auto;background:var(--papel);box-shadow:0 0 5rem #000;padding:0 clamp(1.2rem,8vw,6rem) 4rem}
h1,h2,h3{font-weight:normal;line-height:1.15;text-wrap:balance}
header{min-height:92vh;display:grid;align-content:center;justify-items:center;text-align:center;gap:1.4rem}
h1{font-size:clamp(2.4rem,8.5vw,4.4rem);margin:0;overflow-wrap:anywhere}
header p{margin:0;font-style:italic;font-size:1.3rem;color:var(--oro)}
.escudos{display:flex;align-items:center;gap:1.4rem}
.escudos img{height:6.5rem;image-rendering:pixelated}
.escudos i{width:1px;height:5rem;background:var(--oro)}
.prologo{font-size:1.2rem;font-style:italic;padding-bottom:3rem}
.era{padding:3.4rem 0 1rem;border-top:1px solid #a8792c66}
.astral{--tono:#245f9c}.umbral{--tono:#9c2430}
h2{margin:0 0 1.6rem;text-align:center;font-size:2.5rem;color:var(--tono)}
.rivales{display:flex;justify-content:center;gap:clamp(1.5rem,8vw,5rem);margin-bottom:2rem}
figure{margin:0;text-align:center}
.rivales img{height:6.5rem;image-rendering:pixelated}
.rivales b{display:block;font-size:1.3rem;font-weight:normal}
.rivales figure{flex:0 1 11rem}
.rivales small{color:var(--tono);font-style:italic;font-size:1rem}
.caido img{filter:grayscale(1) opacity(.62)}
.caido small{color:inherit}
.era>p{margin:0 0 1rem}
.era>.rivales+p{display:flow-root}
.era>.rivales+p::first-letter{float:left;font-size:3.7em;line-height:.82;padding:.06em .1em 0 0;color:var(--tono)}
blockquote{margin:2rem 0 1.4rem;padding:1.1rem 1.6rem;border:1px solid #a8792c88;background:#e8d8b4;text-align:center;font-style:italic}
blockquote p{margin:0}
.grabo{font-style:normal;font-size:.95rem;color:var(--tono);margin-bottom:.4rem}
.mundo{border-top:1px solid #a8792c66;padding-top:3.4rem}
.mundo h2{color:var(--oro)}
.region{margin:0 0 2.6rem;break-inside:avoid}
.region img{width:100%;height:auto;display:block;border:1px solid var(--tinta)}
.region h3{margin:.9rem 0 .2rem;font-size:1.6rem}
.region p{margin:0;font-size:1.05rem}
.fin{font-size:1.2rem;font-style:italic;border-top:1px solid #a8792c66;padding-top:2.4rem}
.fin p:last-child{text-align:right;color:var(--oro)}
@media print{body,main{background:none;box-shadow:none}main{max-width:none;padding:0}header{min-height:0;height:85vh}.era,.mundo{break-before:page;border:0}*{print-color-adjust:exact}}
</style></head><body><main>
<header><div class="escudos"><img src="${caras[AZUL]}" alt=""><i></i><img src="${caras[ROJO]}" alt=""></div><h1>${limpio(titulo)}</h1>${p(m.subtitulo(mundo))}</header>
<div class="prologo">${p(una(m.prologo, "prologo")(mundo))}</div>
${capitulos.join("\n")}
<section class="mundo"><h2>${limpio(m.comoQuedo)}</h2>${regiones.join("\n")}</section>
<div class="fin">${p(una(m.cierre[a > u ? "astral" : u > a ? "umbral" : "pareja"], "cierre")(mundo))}${mundo.cementerio ? p(una(m.cementerio, "cementerio")(mundo.cementerio)) : ""}${p(una(m.despedida, "despedida")(mundo))}${p(`— ${m.firma}`)}</div>
</main></body></html>`;
}
