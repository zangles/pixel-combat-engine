const botones = [...document.querySelectorAll("button")];
const sitios = document.querySelectorAll("section img:not(.referencia)");
botones.forEach((boton, indice) => boton.onclick = () => {
  botones.forEach(b => b.setAttribute("aria-pressed", String(b === boton)));
  sitios.forEach((sitio, i) => {
    const variante = botones[(i + indice) % botones.length];
    sitio.src = variante.querySelector("img").src;
    sitio.alt = variante.textContent;
  });
});
