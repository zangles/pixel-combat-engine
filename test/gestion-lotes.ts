/** Campanias enteras jugadas solas. node test/gestion-lotes.ts [semillas] [vueltas] */
import { CONFIG_GESTION as cfg, ZONAS } from "../src/gestion/config.ts";
import { jugarCara, type Politica } from "../src/gestion/estrategia.ts";
import { aplicar, crearPartida, duenioDeZona, ingresos, VERDE, type Estado } from "../src/gestion/partida.ts";
import { AZUL, ROJO, type Bando } from "../src/motor.ts";

const semillas = Number(process.argv[2] ?? 3);
const vueltas = Number(process.argv[3] ?? 1);
const POLITICAS: Record<string, Politica> = {
  equilibrada: { bendicion: "supremacia", obras: ["mercado", "cuartel", "granero", "herreria", "arqueria"], reserva: 30, ahorro: 0, cierre: 5 },
  militar: { bendicion: "supremacia", obras: ["cuartel", "granero", "herreria", "arqueria", "mercado"], reserva: 60, ahorro: 0, cierre: 10 },
  economica: { bendicion: "prosperidad", obras: ["mercado", "granero", "cuartel", "herreria", "arqueria"], reserva: 15, ahorro: 0, cierre: 3 },
};
const lugares = (e: Estado, f: number) => Object.values(e.zonas).flat().filter((l) => l.duenio === f).length;
const media = (xs: number[]) => (xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)).toFixed(2);

for (const [nombre, politica] of Object.entries(POLITICAS)) {
  const caras: Record<string, number[]>[] = Array.from({ length: vueltas * 2 }, () => ({}));
  const t0 = performance.now();
  for (let s = 0; s < semillas; s++) for (const primero of [AZUL, ROJO] as const) {
    let estado = crearPartida(cfg, String(s), primero).estado;
    for (const cara of caras) {
      if (estado.fase === "decision") estado = aplicar(estado, { tipo: "seguir" }, cfg).estado;
      const yo: Bando = estado.activo;
      const r = jugarCara(estado, cfg, politica);
      estado = r.estado;
      const batallas = r.eventos.flatMap((e) => (e.tipo === "batalla" ? [e] : []));
      const anotar = (k: string, v: number) => (cara[k] ??= []).push(v);
      const rival = yo === AZUL ? ROJO : AZUL;
      anotar("propios", lugares(estado, yo));
      anotar("rival", lugares(estado, rival));
      anotar("goblins", lugares(estado, VERDE));
      const contra = (f: number) => batallas.filter((b) => (b.contra === VERDE) === (f === VERDE));
      for (const [n, f] of [["goblins", VERDE], ["rival", rival]] as const) {
        const b = contra(f);
        if (b.length) anotar(`PR por PR vs ${n}`, b.reduce((x, y) => x + y.gasto, 0) / b.reduce((x, y) => x + (y.gana ? y.defensa : 0), 0));
      }
      anotar("zonas", ZONAS.filter((z) => duenioDeZona(estado.zonas[z]) === yo).length);
      anotar("batallas", batallas.length);
      anotar("ganadas %", (100 * batallas.filter((b) => b.gana).length) / Math.max(1, batallas.length));
      anotar("minutos a 2x", batallas.reduce((x, b) => x + b.segundos, 0) / 120);
      anotar("PR gastado", batallas.reduce((x, b) => x + b.gasto, 0));
      anotar("PR final", estado.reinos[yo].pr);
      anotar("oro/turno", ingresos(estado, yo, cfg).oro);
      anotar("turnos viajando", r.acciones.filter((a) => a.tipo === "viajar").length);
      anotar("ultima batalla", Math.max(0, ...r.eventos.flatMap((e, i) => (e.tipo === "batalla" ? [r.eventos.slice(0, i).filter((x) => x.tipo === "turno").length] : []))));
    }
  }
  console.log(`\n${nombre} (${semillas * 2} partidas, ${((performance.now() - t0) / 1000).toFixed(0)} s)`);
  console.table(Object.fromEntries([...new Set(caras.flatMap((c) => Object.keys(c)))].map((k) => [k, Object.fromEntries(caras.map((c, i) => [`cara ${i + 1}`, media(c[k] ?? [])]))])));
}
