import atlas from "./arte/figuras.png";
import suelos from "./arte/terreno.jpg";
import paisajes from "./arte/zonas.jpg";

export async function imagen(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

export function lienzo(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const [figuras, texturas, vistas] = await Promise.all([imagen(atlas), imagen(suelos), imagen(paisajes)]);
export function recorte(img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const c = lienzo(w,h);
  c.getContext("2d")!.drawImage(img, x,y,w,h, 0,0,w,h);
  return c;
}

// Infantería, arqueros, caballería y magos de cada bando. Después, heráldica y paisaje.
export const sprites = [
  [62,32,214,258], [350,43,250,247], [645,14,260,276], [975,43,236,248],
  [62,349,214,256], [350,360,250,246], [645,331,260,275], [975,360,236,246],
  [61,662,188,244], [379,662,188,244], [652,653,235,265], [990,660,226,258],
  [9,941,296,288], [344,1034,254,175], [648,1034,245,175], [941,1014,313,196],
].map(([x,y,w,h]) => recorte(figuras,x,y,w,h));
const flores = lienzo(sprites[14].width,sprites[14].height);
const petalos = flores.getContext("2d")!;
petalos.drawImage(sprites[14],0,0);
const color=petalos.getImageData(0,0,flores.width,flores.height);
for (let i=0;i<color.data.length;i+=4) {
  const p=color.data;
  if (p[i]>180 && p[i]>p[i+1] && p[i+2]<115) {
    p[i+2]=175;
    p[i+1]*=.45;
  }
}
petalos.putImageData(color,0,0);
sprites.push(flores);
export const materiales = [0,1,2,3].map(i => recorte(texturas, 3 + (i%2)*627, 3 + (i>>1)*627,620,620));

export function retrato(id: number) {
  return retratoDe(sprites[id], id >= 4 && id < 8);
}

export function retratoDe(s: HTMLCanvasElement | HTMLImageElement, invertir = false) {
  const c = lienzo(120,120);
  const ctx = c.getContext("2d")!;
  const w = 120 * s.width / s.height;
  ctx.imageSmoothingQuality = "high";
  if (invertir) ctx.setTransform(-1,0,0,1,120,0);
  ctx.drawImage(s,(120-w)/2,0,w,120);
  c.setAttribute("aria-hidden","true");
  return c;
}

export function panorama(zona: string) {
  const i = ["Valdepuente", "Albor", "Fresneda", "Risco Alto", "Umbra"].indexOf(zona);
  const n = i < 0 ? 5 : i;
  return recorte(vistas, 512*(n%3)+3, 512*Math.floor(n/3)+48, 506, 416);
}
