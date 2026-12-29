# Anverso · Motor de combate

Terreno plano: cada bando se arma arrastrando bloques de infantería, arqueros, caballería o magos. Combaten hasta la eliminación.

    npm install
    npm run build      # genera dist/index.html, se abre directo en el navegador
    npm run espejo     # 200 batallas sin dibujar (npm run espejo -- 1000 para más)
    npm run laboratorio  # cruza ocho formaciones entre sí y muestra cuáles son viables
    npm run unidades   # cada tipo contra cada tipo, a igual costo en PR
    npm run composiciones -- ejercitos 6   # ejércitos del mismo costo (o "conductas"); admite un mapa al final
    npm run alturas    # comprueba las reglas de altura
    npm run semillas   # misma semilla, mismo mapa y misma batalla; cada zona cumple su receta
    npm run zonas      # batallas completas en mapas generados
    npm run edificios  # cada edificio, en cada nivel y zona, deja un mapa jugable
    npm run modificadores  # cada ventaja ayuda y cada desventaja perjudica
    npm run precision  # golpes para matar y ritmo de ataque contra la cuenta exacta
    npm run objetivos  # elección de objetivo y robo de vida, en situaciones armadas
    npm run check      # tipos

Requiere Node 22.18 o superior.

- `src/motor.ts`: la simulación. No conoce Canvas ni DOM. Los valores para ajustar están en `CONFIG`.
- `src/tipos.ts`: tipos de unidad.
- `src/comportamientos.ts`: qué objetivo elige y cuándo avanza cada batallón. Independiente del tipo de unidad.
- `src/modificadores.ts`: ventajas y desventajas de cada bando. Los atributos están en `ATRIBUTOS`.
- `src/despliegue.ts`: presupuesto (`PRESUPUESTO` y `COSTOS`, en PR), sectores, bloques y reglas para ubicarlos.
- `src/terreno.ts`: grilla con tipo y altura, sus efectos y mapas de ejemplo.
- `src/generador.ts`: mapas por zona y semilla. Las recetas están en `ZONAS` y los pasos, en `PASOS`.
- `src/edificios.ts`: qué le hace cada edificio al mapa. Se configura en la tabla `EDIFICIOS`.
- `src/codigo.ts`: código para copiar y repetir un combate completo.
- `src/azar.ts`: azar con semilla.
- `src/rutas.ts`: camino más rápido hacia el enemigo según la unidad.
- `src/unidades.ts`: nombre, color y tamaño de cada unidad.
- `src/dibujo.ts`: pinta el estado en Canvas 2D.
- `src/main.ts`: controles y bucle de reproducción.
- `test/espejo.ts`: comprueba que ningún bando tenga ventaja y que ninguna batalla se trabe.

## Configurar un edificio

Cada edificio es una entrada de `EDIFICIOS` con uno o más efectos. Un número vale para todos los niveles; una lista de tres, uno por nivel.

    torre: {
      nombre: "Torre",
      descripcion: "Una altura en tu sector",
      efectos: [{ tipo: "elevar", altura: [2, 3, 4], radio: [1, 1.5, 2], donde: "sector" }],
    },

Efectos: `elevar`, `hundir`, `muro`, `obstaculos`, `cubrir`, `talar`, `camino` y `puente`.
Lugares (`donde`): `sector`, `frente`, `centro`, `mitad` y `mapa`.
