import { crearAzar } from "./azar.ts";
import { lienzo, sprites } from "./arte.ts";
import { CASILLA, PUENTE, type Terreno } from "./terreno.ts";
import { elevar } from "./relieve.ts";
import { abertura, PIEDRA } from "./vano.ts";

type Contexto = CanvasRenderingContext2D;
export type Arco = { x: number; y: number; frente: HTMLCanvasElement; velo: HTMLCanvasElement };

// Cuando el arco no abarca el frente completo, prolongar la mampostería
// con hiladas a matajunta y un remate en el extremo del acceso.
function muro(g: Contexto, desde: number, largo: number, alto: number, lado: number) {
  if (largo < .28) return;
  const piedra = sprites[15];
  g.save();
  g.translate(desde, 0);
  g.scale(lado, 1);
  const h = Math.min(1.7, alto);
  const unidad = h / 4;
  const w = largo + unidad * .7;
  g.beginPath();
  g.rect(0, -unidad, w, h + unidad);
  g.clip();
  g.fillStyle = "#28191a";
  g.fillRect(0, 0, w, h * .87);
  for (let fila = 0; fila < 3; fila++) {
    const paso = unidad * 1.75;
    for (let u = -(fila % 2) * paso / 2; u < w; u += paso) {
      g.drawImage(piedra, 20, 108, 29, 20, u, unidad * (.38 + fila), paso - .035, unidad - .03);
    }
  }
  const sombra = g.createLinearGradient(0, 0, 0, h);
  sombra.addColorStop(0, "#191025a0");
  sombra.addColorStop(.55, "#38222b10");
  sombra.addColorStop(1, "#180f0edb");
  g.fillStyle = sombra;
  g.fillRect(0, 0, w, h * .88);
  for (let u = 0; u < w; u += unidad * 2) {
    g.drawImage(piedra, 138, 19, 32, 24, u, -unidad, unidad * 2 + .01, unidad * 1.53);
  }
  if (largo > unidad * 1.8) {
    g.drawImage(piedra, 6, 70, 52, 120, -.04, -unidad, unidad * 2.45, h + unidad);
  }
  g.restore();
}

// Encuentro del adoquín con las dos orillas, sin escalones en la calzada.
// Las losas de los accesos se desvanecen sobre la hierba.
function tablero(ctx: Contexto, calzada: CanvasPattern, largo: number, ancho: number, borde: number) {
  const azar = crearAzar("adoquines");
  const limite = Math.min(.48, largo * .15);
  const inicio = borde * .22;
  ctx.fillStyle = calzada;
  ctx.fillRect(limite, inicio, largo - 2 * limite, ancho - inicio);
  for (const lado of [-1, 1]) {
    ctx.save();
    ctx.translate(lado < 0 ? largo : 0, 0);
    ctx.scale(lado, 1);
    for (let y = inicio; y < ancho; y += .26) {
      const x = azar() * limite * .42;
      const h = Math.min(.275, ancho - y);
      ctx.globalAlpha = .8 + .2 * azar();
      ctx.fillRect(x, y, limite - x + .02, h);
    }
    ctx.globalAlpha = 1;
    const paso = Math.min(.48, ancho / 3);
    for (let y = inicio; y < ancho; y += paso) {
      ctx.drawImage(sprites[15], 140, 22, 27, 8, limite, y, .24, Math.min(paso, ancho - y));
      ctx.fillStyle = "#49251360";
      ctx.fillRect(limite, y, .24, .045);
      ctx.fillRect(limite + .24, y, .06, Math.min(paso, ancho - y));
    }
    ctx.restore();
  }
  const luz = ctx.createLinearGradient(0, 0, largo, 0);
  luz.addColorStop(0, "#4a260b68");
  luz.addColorStop(.21, "#672f0b10");
  luz.addColorStop(.48, "#ffdf9e55");
  luz.addColorStop(.79, "#672f0b10");
  luz.addColorStop(1, "#4a260b68");
  ctx.fillStyle = luz;
  ctx.fillRect(0, inicio, largo, ancho - inicio);
  const sombra = ctx.createLinearGradient(0, 0, 0, ancho);
  sombra.addColorStop(0, "#301923ce");
  sombra.addColorStop(.25, "#fff2c120");
  sombra.addColorStop(.68, "#fff3cb28");
  sombra.addColorStop(1, "#301722a8");
  ctx.fillStyle = sombra;
  ctx.fillRect(0, inicio, largo, ancho - inicio);
}

export function dibujarPuentes(ctx: Contexto, t: Terreno, l: number, calzada: CanvasPattern, editor: boolean) {
  const arcos: Arco[] = [];
  const piedra = sprites[15];
  for (const p of t.puentes()) {
    const vano = abertura(t, p);
    const centro = vano?.centro ?? p.largo / 2;
    const z = editor ? 0 : t.alturas[(p.y + p.ancho - 1) * t.columnas + p.x + Math.floor(centro)];
    const [x, y] = elevar(p.x, p.y, z);
    const fondo = y + p.ancho;
    const margen = Math.min(.36, p.largo * .1);
    const largo = p.largo + 2 * margen;
    const borde = Math.min(.85, p.ancho * .44, largo * .17);
    ctx.save();
    ctx.translate(x, y);
    tablero(ctx, calzada, p.largo, p.ancho, borde);
    // El pretil posterior no depende de la posición de la salida del río.
    ctx.drawImage(piedra, 0, 0, 310, 51, -margen, -borde * .55, largo, borde * 1.55);

    const escala = vano ? vano.ancho / PIEDRA.luz : largo / 310;
    const radio = PIEDRA.eje * escala;
    const alto = PIEDRA.alto * escala;
    const inicio = centro - radio;
    const fin = centro + radio;
    const remate = Math.min(borde, 36 * escala);
    // Dibujar las mismas juntas a ambos lados del corte entre calzada y frente.
    function fachada(g: Contexto) {
      muro(g, 0, inicio + 14 * escala, alto, 1);
      muro(g, p.largo, p.largo - fin + 14 * escala, alto, -1);
      g.drawImage(piedra, 0, 51, 310, 36, inicio, -remate, 2 * radio, remate + .01);
      g.drawImage(piedra, 0, PIEDRA.corte, 310, PIEDRA.alto, inicio, 0, 2 * radio, alto);
    }
    ctx.translate(0, p.ancho);
    ctx.beginPath();
    ctx.rect(-margen, -borde, largo, borde);
    ctx.clip();
    fachada(ctx);
    ctx.restore();

    // Sólo la parte que sobresale del tablero se interpone ante los soldados.
    if (vano && !editor) {
      const frente = lienzo(largo * l, alto * l);
      const g = frente.getContext("2d")!;
      g.scale(frente.width / largo, frente.height / alto);
      g.translate(margen, 0);
      const penumbra = g.createLinearGradient(0, 0, 0, alto);
      penumbra.addColorStop(0, "#041425ce");
      penumbra.addColorStop(1, "#00152600");
      g.fillStyle = penumbra;
      g.fillRect(0, 0, p.largo, alto);
      fachada(g);
      arcos.push({ x: Math.round((x - margen) * l), y: Math.round(fondo * l), frente, velo: lienzo(frente.width, frente.height) });
    }
  }
  return arcos;
}

// Evitar que las piedras ornamentales de la orilla obstruyan el vano.
export function juntoAlPuente(t: Terreno, x: number, y: number) {
  const i = t.indice(x * CASILLA, y * CASILLA);
  for (let k = -2; k <= 1; k++) {
    if (t.casillas[i + k * t.columnas] === PUENTE) return true;
  }
  return false;
}
