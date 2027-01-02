export type Hijo = Node | string | null | false | undefined;
export function h(etiqueta: string, clase: string, ...hijos: Hijo[]): HTMLElement {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  e.append(...hijos.filter((x): x is Node | string => !!x));
  return e;
}
export function boton(clase: string, alTocar: () => void, motivo: string | undefined, ...hijos: Hijo[]): HTMLButtonElement {
  const b = h("button", clase, ...hijos) as HTMLButtonElement;
  b.disabled = motivo !== undefined;
  if (motivo) b.title = motivo;
  b.addEventListener("click", alTocar);
  return b;
}
export function barra(actual: number, max: number, clase = "") {
  const relleno = h("i", "");
  relleno.style.width = Math.min(100, actual / max * 100) + "%";
  const b = h("div", "avance " + clase, relleno);
  b.setAttribute("aria-label", actual + " de " + max);
  return b;
}
