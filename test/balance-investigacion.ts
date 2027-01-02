/** Mismas semillas y reglas de combate que la campaña. npm run balance-investigacion */
import assert from "node:assert/strict";
import { ajena, nodoDe } from "../src/arbol/arbol.ts";
import { contenido, NODOS } from "../src/arbol/nodos.ts";
import { CONFIG_GESTION as cfg } from "../src/gestion/config.ts";
import { jugarCara, type Politica } from "../src/gestion/estrategia.ts";
import { cotizar } from "../src/gestion/investigacion.ts";
import { crearPartida, grandeza } from "../src/gestion/partida.ts";

const estrategias = {
  baja: { islas: ["guerra", "tactica"], limiteOro: 0, final: false },
  equilibrada: { islas: ["economia", "guerra", "tactica", "quimica"], limiteOro: 20, final: false },
  cientifica: { islas: ["quimica", "economia", "guerra", "tactica", "inteligencia", "mistica"], limiteOro: 80, final: false },
  comercioPrimero: { islas: ["economia", "quimica", "guerra", "tactica", "inteligencia", "mistica"], limiteOro: 80, final: false },
  troncosAlFinal: { islas: ["economia", "guerra", "tactica", "quimica", "inteligencia", "mistica"], limiteOro: 0, final: true },
};

for (const [nombre, { islas, limiteOro, final }] of Object.entries(estrategias)) {
  const filas: (Record<string, number> & { bando: 0 | 1 })[] = [];
  for (let s = 0; s < 10; s++) {
    const inicio = crearPartida(cfg, String(s), s % 2 ? 1 : 0);
    let e = inicio.estado;
    for (let cara = 0; cara < 2; cara++) {
      const bando = e.activo;
      let oro = 0, ocio = 0;
      const lista = NODOS.filter((n) => islas.includes(n.isla) && !ajena(n, bando) && contenido(n) !== "pendiente")
        .sort((a, b) => islas.indexOf(a.isla) - islas.indexOf(b.isla));
      const politica: Politica = {
        obras: limiteOro === 80 ? ["laboratorio", "mercado", "cuartel", "granero", "herreria"] : ["mercado", "cuartel", "granero", "herreria", "campo-de-tiro"],
        reserva: 30, ahorro: 0, cierre: 5,
        investigar(leer, hacer) {
          const local = (leer().turno - 1) % cfg.turnosPorCara + 1;
          for (const n of lista) {
            if (final && (local !== cfg.turnosPorCara || n.rama !== "tronco")) continue;
            const actual = leer();
            if (actual.arbol.sabe[bando].includes(n.id)) continue;
            const t = cotizar(actual, bando, n, cfg);
            if (t.bloqueo) continue;
            const precio = t.faltaPI * cfg.investigacion.precio;
            if (precio && (oro + precio > limiteOro || !hacer({ tipo: "comprarPI", bando, cantidad: t.faltaPI }))) continue;
            oro += precio;
            assert.ok(hacer({ tipo: "investigar", bando, nodo: n.id }));
            // Una decisión de pago por apertura, salvo la estrategia de cierre.
            if (t.pi && !final) break;
          }
          if (!leer().investigacion[bando].activo) ocio++;
        },
      };
      const r = jugarCara(e, cfg, politica);
      e = r.estado;
      const eventos = cara ? r.eventos : [...inicio.eventos, ...r.eventos];
      const i = e.investigacion[bando];
      const hechos = eventos.flatMap((x) => x.tipo === "aprendizaje" ? [x] : []);
      const iniciales = hechos.filter((x) => nodoDe(x.nodo)!.rama === "tronco").length;
      const pasos = hechos.filter((x) => !x.pi).length;
      const generados = eventos.reduce((s, x) => s + (x.tipo === "turno" || x.tipo === "recompensa" ? x.pi : 0), 0);
      const comprados = eventos.reduce((s, x) => s + (x.tipo === "compraPI" ? x.pi : 0), 0);
      const gastados = eventos.reduce((s, x) => s + (x.tipo === "inicio" ? x.pi : 0), 0);
      assert.equal(generados + comprados - gastados, i.pi);
      assert.equal(eventos.filter((x) => x.tipo === "turno").length, 20);
      filas.push({ bando, generados, comprados, gastados, saldo: i.pi, oro, ocio, iniciales, pasos,
        proyectos: hechos.length - iniciales - pasos, pagadas: hechos.length - pasos, pendientes: Number(!!i.activo), grandeza: grandeza(e, bando, cfg) });
    }
    // Ambos reinos al mismo instante, antes del duelo.
    for (const fila of filas.slice(-2)) fila.grandeza = grandeza(e, fila.bando, cfg);
  }
  console.log(nombre);
  console.table([0, 1].map((b) => {
    const grupo = filas.filter((f) => f.bando === b);
    return Object.fromEntries((Object.keys(grupo[0]) as (keyof typeof grupo[number])[]).map((k) =>
      [k, grupo.reduce((s, f) => s + f[k], 0) / grupo.length]));
  }));
}
