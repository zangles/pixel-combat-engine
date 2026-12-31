/** La descarga que une dos edificios cuando se descubre su sinergia. Se detiene sola al salir de la pantalla. */
import { lienzo } from "../arte.ts";

export type Tono = "comun" | "astral" | "umbral" | "regional" | "cruzada";
/** Color de la punta izquierda y de la derecha. */
const COLORES: Record<Tono, [string, string]> = {
  comun: ["#ffc83d", "#fff0a8"],
  astral: ["#3ea6ff", "#aee9ff"],
  umbral: ["#ff3f4f", "#ffa06b"],
  regional: ["#4fdc6a", "#d6ff8f"],
  cruzada: ["#ff4a5c", "#48b0ff"],
};

export function energia(tono: Tono): HTMLCanvasElement {
  const c = lienzo(320, 160);
  c.className = "energia";
  c.setAttribute("aria-hidden", "true");
  const g = c.getContext("2d")!;
  const color = g.createLinearGradient(0, 0, c.width, 0);
  COLORES[tono].forEach((k, i) => color.addColorStop(i, k));
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const medio = c.height / 2;

  function rayo(ancho: number, alto: number): void {
    const n = 14;
    const borde = 14;
    g.beginPath();
    g.moveTo(borde, medio);
    for (let i = 1; i < n; i++) g.lineTo(borde + ((c.width - 2 * borde) * i) / n, medio + (Math.random() * 2 - 1) * alto * Math.sin((Math.PI * i) / n));
    g.lineTo(c.width - borde, medio);
    for (const [grosor, tinta, brillo] of [[ancho * 3, color, 0.3], [ancho, color, 1], [ancho * 0.4, "#ffffff", 1]] as const) {
      g.globalAlpha = brillo;
      g.lineWidth = grosor;
      g.strokeStyle = tinta;
      g.stroke();
    }
  }
  function pintar(t: number): void {
    g.globalAlpha = 1;
    g.clearRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "lighter";
    g.lineJoin = "round";
    // Un nucleo que late y tres rayos que cambian todo el tiempo.
    const radio = 40 + 7 * Math.sin(t / 170);
    const halo = g.createRadialGradient(c.width / 2, medio, 0, c.width / 2, medio, radio);
    halo.addColorStop(0, "#ffffff");
    halo.addColorStop(0.25, COLORES[tono][1]);
    halo.addColorStop(1, "transparent");
    g.globalAlpha = 0.75;
    g.fillStyle = halo;
    g.fillRect(0, 0, c.width, c.height);
    rayo(3, 52);
    rayo(3, 38);
    rayo(6, 16);
    // Chispas que van de las puntas al centro.
    for (let i = 0; i < 16; i++) {
      const p = (t / 900 + i / 16) % 1;
      const lado = i % 2 ? 1 : -1;
      g.globalAlpha = 1 - p * 0.6;
      g.fillStyle = color;
      g.fillRect(c.width / 2 + lado * (1 - p) * 140, medio + Math.sin(i * 7 + p * 5) * 34 * Math.sin(Math.PI * p), 4, 4);
    }
    g.globalCompositeOperation = "source-over";
  }
  let ultimo = 0;
  function cuadro(t: number): void {
    if (!c.isConnected) return;
    if (t - ultimo > 55) {
      pintar(t);
      ultimo = t;
    }
    requestAnimationFrame(cuadro);
  }
  pintar(0);
  if (!quieto) requestAnimationFrame(cuadro);
  return c;
}
