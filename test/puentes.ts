import assert from "node:assert/strict";
import { abertura } from "../src/vano.ts";
import { codificar, decodificar } from "../src/codigo.ts";
import { construir } from "../src/edificios.ts";
import { generar } from "../src/generador.ts";
import { Batalla, CONFIG, DT, TIPOS } from "../src/motor.ts";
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
    if (valor===PUENTE) assert.ok(natural.casillas[j]===SUELO || natural.casillas[j]===RIO);
    else assert.equal(valor,natural.casillas[j],"Cauce de "+i);
  }
  const plantas=mapa.puentes();
  assert.equal(plantas.reduce((s,p)=>s+p.largo*p.ancho,0),mapa.casillas.filter(c=>c===PUENTE).length);
  for (const p of plantas) {
    const vano=abertura(mapa,p);
    assert.ok(vano);
    for (let f=0; f<vano.profundidad; f++) {
      for (let c=Math.floor(vano.centro-vano.ancho/2+1e-6); c<vano.centro+vano.ancho/2-1e-6; c++) {
        const j=(p.y+p.ancho+f)*mapa.columnas+p.x+c;
        assert.equal(mapa.casillas[j],RIO);
        assert.equal(natural.casillas[j],RIO);
      }
    }
  }
  if (i===44 || i===123) {
    assert.equal(plantas[0].largo,5);
    assert.equal(plantas[0].ancho,3);
  }
}
// Restaurar un puente antiguo escalonado. Un hueco de agua queda intacto.
const antiguo=new Terreno(16,12,Uint8Array.from([
  PUENTE, PUENTE, SUELO, SUELO,
  SUELO, PUENTE, PUENTE, PUENTE,
  RIO, RIO, RIO, RIO,
]));
antiguo.rectificarPuentes(true);
assert.deepEqual(antiguo.puentes(),[{x:0,y:0,largo:4,ancho:2}]);
antiguo.casillas[1]=RIO;
antiguo.rectificarPuentes(true);
assert.equal(antiguo.casillas[1],RIO);
assert.equal(antiguo.casillas.filter(c=>c===PUENTE).length,4);
assert.equal(antiguo.puentes().length,1);

// Dos puentes se tocan al rellenar una esquina.
const vecinos=new Terreno(12,8,Uint8Array.from([PUENTE, SUELO, PUENTE, PUENTE, PUENTE, SUELO]));
vecinos.rectificarPuentes(true);
assert.deepEqual(vecinos.puentes(),[{x:0,y:0,largo:2,ancho:2}]);
assert.equal(vecinos.casillas[2],SUELO);

// Mismo infante, en un tablero de tres filas y en el agua bajo el arco.
const manual=rio();
manual.pintarPuente(110,58,90,50);
assert.deepEqual(manual.puentes(),[{x:22,y:12,largo:6,ancho:3}]);
const avance=(y:number)=>{
  const unidad=(x:number)=>({x,y,tipo:0 as const,comportamiento:"asalto" as const,soldados:1});
  const b=new Batalla([[unidad(100)],[unidad(160)]],CONFIG,()=>.5,manual);
  b.x.set([100,160]);
  b.y.fill(y);
  b.avanzar();
  return Math.hypot(b.x[0]-100,b.y[0]-y)/DT;
};
assert.ok(Math.abs(avance(54)-6)<1e-6);
assert.ok(Math.abs(avance(62)-2.1)<1e-6);
manual.pintar(90,50,1,RIO);
assert.equal(manual.casillas[manual.indice(90,50)],RIO);
assert.equal(manual.puentes().length,1);
assert.equal(abertura(new Terreno(ancho,alto),manual.puentes()[0]),null);
console.log("Puentes explícitos, pasos de tierra, velocidades, repeticiones y 250 semillas verificados.");
