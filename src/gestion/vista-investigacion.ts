import { nodoDe } from "../arbol/arbol.ts";
import { ISLAS, NOMBRE_ISLA, contenido, type Nodo } from "../arbol/nodos.ts";
import { AZUL, type Bando } from "../motor.ts";
import type { Config } from "./config.ts";
import { barra, boton, h } from "./elementos.ts";
import { cierresDisponibles, preverCompra, cotizar, duracionCola, restantes, type Orden } from "./investigacion.ts";
import { ingresos, type Estado } from "./partida.ts";

const turnos = (cantidad: number) => cantidad === 1 ? "1 turno" : cantidad + " turnos";

/** La campaña conserva el estado y ejecuta las órdenes. La vista solo presenta cotizaciones. */
export function vistaInvestigacion(e: Estado, bando: Bando, n: Nodo | null, cfg: Config, mensajePI: string, ejecutar: (orden: Orden) => void) {
  const i = e.investigacion[bando];
  const p = i.activo;
  const lectura = bando !== e.activo || e.fase !== "turno";
  const saldo = `${i.pi} PI · +${ingresos(e, bando, cfg).pi}/t`;
  const panel = h("div", "datos-pi", h("h3", "", "Investigación"), h("b", "", saldo + " · " + e.reinos[bando].oro + " oro"));
  const ficha = h("div", "datos-pi");
  const comprar = (cantidad: number) => ejecutar({ tipo: "comprarPI", bando, cantidad });
  if (lectura) panel.append(h("small", "", "Solo lectura"));
  else {
    const campo = document.createElement("input");
    campo.type = "number";
    campo.min = campo.step = campo.value = "1";
    campo.setAttribute("aria-label", "Cantidad de PI");
    const total = h("small", "");
    const pagar = boton("oro", () => comprar(campo.valueAsNumber), undefined, "Comprar PI");
    const calcular = () => {
      const t = preverCompra(e, bando, campo.valueAsNumber, cfg);
      total.textContent = t.error ?? `Total ${t.oro} oro · ${saldoPosterior(t)}`;
      pagar.disabled = !!t.error;
    };
    campo.oninput = calcular;
    calcular();
    panel.append(h("div", "acciones", campo, pagar), total);
  }
  panel.append(h("h4", "", p ? nodoDe(p.nodo)!.nombre : "Sin proyecto activo"));
  if (p) panel.append(barra(p.progreso, p.necesario, "amarilla"),
    h("small", "", `${p.progreso}/${p.necesario} · ${turnos(restantes(i, cfg))} para terminar`));
  if (i.excedente) panel.append(h("small", "", "Progreso guardado · " + i.excedente));
  panel.append(h("h4", "", `En espera · ${i.cola.length}/${cfg.investigacion.esperas}`));
  for (const [k, nodo] of i.cola.entries()) {
    const x = nodoDe(nodo)!;
    const fila = h("div", "fila-pi", h("span", "", x.nombre));
    panel.append(fila);
    if (lectura) continue;
    for (const d of [-1, 1]) {
      const posicion = k + d;
      const mover = boton("", () => ejecutar({ tipo: "mover", bando, nodo, posicion }),
        posicion < 0 || posicion >= i.cola.length ? "" : undefined, d < 0 ? "↑" : "↓");
      mover.setAttribute("aria-label", (d < 0 ? "Subir " : "Bajar ") + x.nombre);
      fila.append(mover);
    }
    fila.append(boton("", () => ejecutar({ tipo: "quitar", bando, nodo }), undefined, "Quitar"));
    if (!p && k === 0) {
      const t = cotizar(e, bando, x, cfg, true);
      if (t.error) panel.append(h("small", "alerta", "En pausa · " + t.error));
      if (t.faltaPI) panel.append(faltante(t.faltaPI));
    }
  }
  const disponibles = cierresDisponibles(e, cfg);
  if (!lectura && duracionCola(i, bando, cfg) > disponibles) {
    panel.append(h("small", "alerta", "Quedará trabajo pendiente si hay duelo al terminar esta vuelta."));
  }
  panel.append(h("h4", "", "Conocimiento " + (bando === AZUL ? "umbral" : "astral")),
    h("small", "", ISLAS.map((id) => NOMBRE_ISLA[id] + " " + (i.conocimiento[id] ?? 0)).join(" · ")));
  if (!lectura && mensajePI) panel.append(h("small", "estado", mensajePI));
  if (n) mostrarFicha(n);
  return { saldo, panel, ficha };

  function mostrarFicha(n: Nodo) {
    if (e.arbol.sabe[bando].includes(n.id)) {
      if (contenido(n) === "paso") ficha.append(h("small", "", "Paso de prueba · Sin beneficio"));
      return;
    }
    const t = cotizar(e, bando, n, cfg);
    const paso = contenido(n) === "paso";
    if (contenido(n) === "pendiente") {
      ficha.append(h("small", "alerta", "Pendiente · Investigación desactivada."));
      return;
    }
    ficha.append(h("b", "", paso ? "Paso de prueba · Gratis" :
      `${t.pi} PI · ${t.necesario ? turnos(t.turnos) : "Instantánea"}`));
    if (t.requisito) ficha.append(h("small", "", `Requiere ${t.requisito} de conocimiento ${n.rama} de ${NOMBRE_ISLA[n.isla]} · Tenés ${i.conocimiento[n.isla] ?? 0}${paso ? " (se conserva)" : ""}.`));
    if (lectura) {
      ficha.append(h("small", "", "Solo lectura"));
      return;
    }
    if (t.error) ficha.append(h("small", "estado", t.error));
    if (i.cola.includes(n.id)) {
      ficha.append(h("small", "", "Abrí el saldo de PI para gestionar la cola."));
      return;
    }
    if (p?.nodo === n.id) {
      ficha.append(h("small", "", `${p.progreso}/${p.necesario} · ${turnos(restantes(i, cfg))} para terminar`));
      return;
    }
    if (t.turnos > t.disponibles) ficha.append(h("small", "alerta", "No terminará antes del posible duelo."));
    if (t.faltaPI) ficha.append(faltante(t.faltaPI));
    ficha.append(h("div", "acciones",
      boton("oro", () => ejecutar({ tipo: "investigar", bando, nodo: n.id }), t.error, paso ? "Dar paso" : "Investigar"),
      boton("", () => ejecutar({ tipo: "encolar", bando, nodo: n.id }), t.espera, "Encolar")));
  }

  function saldoPosterior(t: ReturnType<typeof preverCompra>) {
    const cola = t.saldo !== t.disponible ? " tras iniciar la cola" : "";
    return `Quedan ${t.resto} oro y ${t.disponible} PI${cola}.`;
  }

  function faltante(cantidad: number) {
    const t = preverCompra(e, bando, cantidad, cfg);
    return h("div", "datos-pi", boton("", () => comprar(cantidad), t.error, `Comprar ${cantidad} PI por ${t.oro} oro`),
      h("small", "", t.error ?? saldoPosterior(t)));
  }
}
