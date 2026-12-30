import assert from "node:assert/strict";
import { codificar, decodificar } from "../src/codigo.ts";
import { construir } from "../src/edificios.ts";
import { generar } from "../src/generador.ts";
import { CONFIG, TIPOS } from "../src/motor.ts";
import { CASILLA, PUENTE, RIO, SUELO, TERRENOS, Terreno } from "../src/terreno.ts";

const { ancho, alto } = CONFIG;
const rio = () => {
  const t = new Terreno(ancho,alto);
  for (let f=0; f<t.filas; f++) {
    const fila=f*t.columnas;
    t.casillas.fill(RIO,fila+22,fila+28);
  }
  return t;
};

// Una sola casilla de agua en la fila del cruce. Suelo no crea puente.
const t=rio();
const x=25.5*CASILLA, y=14.5*CASILLA;
for (let c=22; c<28; c++) if (c!==25) t.pintar((c+.5)*CASILLA,y,1,SUELO);
assert.equal(t.casillas.includes(PUENTE),false);
assert.equal(t.velocidad(x,y,0),.35);
t.pintar(x,y,1,SUELO);
assert.equal(t.casillas.includes(PUENTE),false);
t.pintar(x,y,1,PUENTE);
assert.equal(t.casillas.filter(c=>c===PUENTE).length,1);
for (const tipo of TIPOS) assert.equal(t.velocidad(x,y,tipo),1);
assert.ok(TERRENOS.includes(PUENTE));
const foto=await decodificar(await codificar({tipos:t.casillas.join("")})) as {tipos:string};
assert.deepEqual(Uint8Array.from(foto.tipos,Number),t.casillas);
t.pintar(x,y,1,RIO);
assert.equal(t.casillas.includes(PUENTE),false);

// Puentes de edificio de 3, 4 y 6 filas sobre un río recto de seis columnas.
for (const [i,filas] of [3,4,6].entries()) {
  const mapa=rio();
  construir(mapa,{puente:[i+1,0]},"obra",()=>true);
  assert.equal(mapa.casillas.filter(v=>v===PUENTE).length,6*filas);
  assert.equal(mapa.casillas.filter(v=>v===RIO).length,6*(mapa.filas-filas));
}
const camino=rio();
construir(camino,{mercado:[3,0]},"camino",()=>true);
assert.ok(camino.casillas.filter(v=>v===RIO).length<6*camino.filas);
assert.equal(camino.casillas.includes(PUENTE),false);
const fallido=rio();
construir(fallido,{puente:[3,0]},"rechazado",()=>false);
assert.deepEqual(fallido.casillas,rio().casillas);

// Contrastar con el mismo cauce sin pasos. Incluye las curvas de 44 y 123.
for (let i=0; i<250; i++) {
  const pedido={zona:"Valdepuente",semilla:String(i),exigencias:{bosque:false}};
  const natural=generar(ancho,alto,{...pedido,exigencias:{...pedido.exigencias,puente:false}});
  assert.ok(!natural.casillas.includes(PUENTE));
  const mapa=generar(ancho,alto,pedido);
  for (const [j,valor] of mapa.casillas.entries()) {
    assert.equal(valor===PUENTE ? RIO : valor,natural.casillas[j],"Cauce de "+i);
  }
  if (i===44 || i===123) assert.equal(mapa.casillas.filter(c=>c===PUENTE).length,9);
}
console.log("Puentes explícitos, pasos de tierra, velocidades, repeticiones y 250 semillas verificados.");
