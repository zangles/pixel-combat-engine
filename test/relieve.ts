import assert from "node:assert/strict";
import { cota, proyectar, suelo, tapado } from "../src/relieve.ts";
import { ALTURA_MAXIMA, CASILLA, Terreno } from "../src/terreno.ts";

const mapa = new Terreno(200,112);
for (let z=0; z<=ALTURA_MAXIMA; z++) {
  mapa.alturas.fill(z);
  for (let x=2; x<200; x+=CASILLA) for (let y=2; y<112; y+=CASILLA) {
    const [u,v]=proyectar(mapa,x,y);
    assert.ok(u>=0 && v>=0 && u<=x && v<=y);
    const [px,py]=suelo(mapa,u,v);
    assert.ok(Math.abs(px-x)<1e-6 && Math.abs(py-y)<1e-6);
    assert.equal(tapado(mapa,u,v,z),false);
  }
}
mapa.alturas.fill(0);
mapa.pintarAltura(66,50,6,5,false);
const alturas=mapa.alturas.slice();
assert.equal(cota(mapa,66,43.9),0);
assert.equal(cota(mapa,66,44.1),5);
assert.equal(tapado(mapa,66,42,0),true);
assert.equal(tapado(mapa,66,30,0),false);
assert.deepEqual(mapa.alturas,alturas);
mapa.pintarAltura(136,50,16,2,false);
mapa.pintarAltura(136,50,7,3,false);
assert.equal(cota(mapa,136,50),3);
assert.equal(cota(mapa,136,62),2);
assert.equal(cota(mapa,136,56),2.5);
console.log("Proyección, selección, oclusión y laderas verificadas.");
