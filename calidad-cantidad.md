# ¿Cuándo puede la tecnología compensar la inferioridad numérica?

**Sí. Con 200 infantes contra 300, aprender Escudos altos cambió 147 derrotas en victorias en 200 combates emparejados.** El requisito decisivo fue la combinación previa de ocho edificios y sus sinergias. Con esa preparación se pasó del 13 % al 86,5 % de victorias porque cada soldado resistió un golpe más. Con siete edificios se ganó el 13 % tanto antes como después de investigar.

**La decisión económica ya depende de la situación.** Con 25 de oro y 24 PR convino reclutar. Con 28 PR convino investigar. Con 32 PR, la mejor opción combinó las dos cosas. El tamaño de batallón y el daño por golpe producen saltos grandes y difíciles de prever.

**En Anverso, la tecnología por sí sola rara vez compensa un 50 % más de enemigos.** Con todos los beneficios directos del árbol, el ejército chico ganó 12 de 500 batallas (2,4 %). Sin ellos ganó 8 (1,6 %). En cambio, a igualdad de efectivos, esos beneficios elevaron la tasa del 49 % al 82,2 %. La diferencia entre invertir y reclutar se juega sobre todo al completar un batallón o lograr que cada soldado aguante otro golpe.

## La decisión de gastar oro

Ambos personajes llegan al último turno propio con la misma reserva indicada en cada fila, sin PI disponibles, edificios ni tecnologías previas. El rival siempre convierte todo el oro posible en PR. Se usa solo infantería y se despliega el máximo de batallones enteros. Cada celda muestra **victorias de 100 y soldados desplegados** por quien toma la decisión. Los empates no cuentan como victorias.

| Reserva por lado | Rival | Guardar oro | Solo reclutar | Tropa veterana y reclutas | Tropa veterana y Escudos altos |
|---|---:|---:|---:|---:|---:|
| 16 PR y 32 oro | 150 | 0 % · 100 | 48 % · 150 | **67 % · 150** | 0 % · 100 |
| 24 PR y 25 oro | 175 | 0 % · 150 | **48 % · 175** | 0 % · 150 | 5 % · 150 |
| 28 PR y 25 oro | 200 | 0 % · 175 | 48 % · 200 | 61 % · 200 | **95 % · 200** |
| 32 PR y 25 oro | 225 | 0 % · 200 | 48 % · 225 | **96 % · 250** | 23 % · 200 |

**Cómo leer los saltos.** Un PR cuesta 4 de oro y un PI cuesta 5. Tropa veterana consume 2 PI y se aplica al instante. Con Escudos altos se gastan 5 PI en total y se gana 4 % de defensa de infantería al cierre. Todo sobrante que alcance para PR se usa en reclutar, salvo en la estrategia de ahorro.

- **Con 24 PR**, reclutar suma 6 PR. Los 30 disponibles permiten siete batallones de 25 a 4 PR cada uno. Invertir los 25 de oro en las dos tecnologías deja 24 PR, suficientes para tres batallones de 50 a 7 PR. Se pelea con 25 soldados menos.
- **Con 28 PR**, se pueden pagar cuatro batallones de 50 aun gastando todo el oro en ciencia. A los mismos 200 soldados, el plan de nivel solo ganó 61 veces y al añadir Escudos ganó 95. Un infante de 100 de vida cae al décimo golpe de 10. Con 4 % de defensa recibe 10 / 1,04 por golpe y cae al undécimo.
- **Con 32 PR**, el plan mixto gasta 10 de oro en Tropa veterana y 12 en 3 PR. Esos 35 PR pagan cinco batallones de 50. Gastar todo en Escudos deja cuatro.
- **Con 16 PR y 32 de oro**, el plan mixto alcanza 21 PR, el mínimo para usar nivel 2 en la final. Escudos deja 17 PR y el motor reduce la tropa a nivel 1. Los 100 soldados pierden contra 150 aun con la defensa adicional.

Los dos planes que reúnen 200 hombres pueden formar cuatro batallones de 50 u ocho de 25. Esta diferencia de despliegue importa. La comparación económica utiliza el nivel y la formación reales. Para medir solo el efecto de los modificadores se los mantuvo fijos en el ensayo siguiente.

## Qué consigue el árbol por sí solo

Se extrajeron los cinco efectos directos con `mejoras()` del catálogo actual. Escudos altos y Forja de armas dan 4 % de defensa y ataque a infantería. Medicina regenera 0,5 % de vida por segundo después del descanso. Sed devuelve el 5 % del daño efectivo y Canalización amplía el radio de los hechizos un 5 %. Se concedieron juntos como escenario favorable, incluso los de la rama rival. Esta comparación aísla atributos sin cobrar PI, exigir capturas ni activar órdenes, edificios o mejoras de nivel.

| Ventaja numérica del rival | Sin mejoras | Con árbol | Ganancia | Empates con árbol |
|---|---:|---:|---:|---:|
| Igual número | 245/500 · 49 % | 411/500 · 82,2 % | +33,2 puntos | 9 |
| 25 % más | 18/400 · 4,5 % | 36/400 · 9 % | +4,5 puntos | 7 |
| 50 % más | 8/500 · 1,6 % | 12/500 · 2,4 % | +0,8 puntos | 4 |
| El doble | 4/500 · 0,8 % | 6/500 · 1,2 % | +0,4 puntos | 4 |

Se usaron cuatro batallones de nivel 1 frente a cuatro, cinco, seis u ocho de la misma clase. El perfil mixto combina infantería y arqueros en partes iguales por batallón. Se omitió en el 25 % por no poder repartir cinco batallones en partes iguales. Cada perfil pesa lo mismo. Contando solo los cuatro perfiles puros en todos los escalones, el árbol consiguió 81 %, 9 %, 3 % y 1,5 % respectivamente.

**Una victoria que se puede repetir.** En Risco Alto, semilla 1, lado rojo, 32 magos contra 48, el control perdió y quedaron 9 rivales. Con las mejoras sobrevivieron 8 magos propios y la pelea terminó a los 24,8 segundos. Las cuatro victorias adicionales contra 50 % más enemigos fueron de magos. En los otros ocho triunfos el ejército pequeño ya ganaba sin las mejoras.

## Qué fuerza haría falta frente a 50 % más soldados

En el laboratorio se reemplazaron los efectos del árbol por el mismo aumento porcentual de ataque y defensa para todas las tropas del ejército chico. La defensa divide el daño entrante por 1 más el porcentaje expresado como fracción. Por ejemplo, +40 % de defensa convierte un impacto de 10 en uno de 7,14. Los encabezados +10 a +50 son **escenarios hipotéticos**.

| Fuerzas | Control | Árbol | +10 % | +20 % | +30 % | +40 % | +50 % |
|---|---:|---:|---:|---:|---:|---:|---:|
| Infantería 100 vs. 150 | 0 % | 0 % | 0 % | 0 % | 72 % | 96 % | 98 % |
| Arqueros 52 vs. 78 | 1 % | 1 % | 1 % | 14 % | 14 % | 30 % | 91 % |
| Caballería 48 vs. 72 | 0 % | 0 % | 0 % | 0 % | 5 % | 96 % | 96 % |
| Magos 32 vs. 48 | 7 % | 11 % | 36 % | 36 % | 36 % | 36 % | 36 % |
| Mixto 76 vs. 114 | 0 % | 0 % | 0 % | 2 % | 4 % | 5 % | 90 % |
| **Media** | **1,6 %** | **2,4 %** | **7,4 %** | **10,4 %** | **26,2 %** | **52,6 %** | **82,2 %** |

El +40 % promedia una pelea pareja y esconde extremos de 5 % y 96 %. Los saltos son coherentes con la cantidad de impactos necesaria para matar. Un mago tiene 40 de vida y hace 20 de daño. En todo el intervalo de +10 a +50 % necesita dos impactos para matar a un mago básico y resiste hasta el tercero. El mismo porcentaje cambia los umbrales de otras tropas en puntos distintos.

## Qué aporta el desarrollo del reino

Se enfrentaron **200 contra 300 infantes**, ambos con Tropa veterana de nivel 2. El héroe tiene un hospital de base, 200 de Grandeza máxima y 17 PI al comenzar el turno 17. El rival carece de bonificaciones de combate. Se fijaron los presupuestos finales en 28 y 42 PR. En esta prueba los territorios ya estaban desarrollados, por lo que el costo histórico de ambos reinos es diferente.

En cada región desarrollada hay una herrería, un granero, un cuartel, una academia militar y una biblioteca, todos de nivel 1. Granero y cuartel eligen la mejora astral, los demás la base. Los efectos de edificios y sinergias de nivel 1 suman por región 9 % de ataque, 9 % de defensa, 7 % de vida y 4 % de cadencia para la infantería. El costo indicado excluye hospital, conquista y tiempo.

| Regiones desarrolladas | Obras y guarnición | Solo desarrollo | Con Escudos y Medicina | Con esas mejoras y Guardia |
|---|---|---:|---:|---:|
| 0 | 0 oro, 0 PR | 0 % | 0 % | 0 % |
| 1 | 130 oro, 45 PR | 0 % | 0 % | 0 % |
| 2 | 260 oro, 90 PR | 94 % | 94 % | 86 % |
| 3 | 390 oro, 135 PR | 98 % | 98 % | 98 % |

Las columnas con investigación comprueban el aprendizaje y las condiciones con el motor. En la última, el héroe aprende Guardia y la usa en todos sus batallones. El 94 % con dos regiones ya se obtiene sin las investigaciones adicionales. Con una región, Escudos y Medicina reducen los supervivientes rivales de 88,4 a 62,8 de media, pero el bando menor sigue sin ganar.

### El punto de inflexión de Escudos altos

Para explicar el salto entre una y dos regiones añadí en orden los edificios de la segunda. Repetí cada variante con y sin **una única tecnología adicional**, Escudos altos. Mantengo 200 contra 300, los mismos mapas, el mismo nivel y la orden Asalto. Cada celda suma 200 enfrentamientos. Los costos son acumulados para las obras, antes de valorar la investigación.

| Edificios adicionales en la segunda región | Oro y PR previos | Sin Escudos altos | Con Escudos altos | Cambio |
|---|---|---:|---:|---:|
| Herrería | 155 oro, 54 PR | 0,5 % | 13 % | +12,5 puntos |
| También granero | 170 oro, 60 PR | 13 % | 13 % | 0 puntos |
| También cuartel | 195 oro, 72 PR | **13 %** | **86,5 %** | **+73,5 puntos** |
| También academia militar | 230 oro, 84 PR | 44,5 % | 96,5 % | +52 puntos |

Con ocho edificios, cada infante del héroe ya tiene 114 de vida, +14 % de ataque, +14 % de defensa y +4 % de cadencia. El golpe básico enemigo hace 10 de daño. La defensa sube de 14 % a 18 % al aprender Escudos altos.

| Estado | Daño recibido después de 13 golpes | Golpes para caer |
|---|---:|---:|
| Antes | 130 / 1,14 = 114,04 | 13 |
| Después | 130 / 1,18 = 110,17 | 14 |

Este es un caso en que **3 PI y un cierre propio cambian el resultado**. Se convirtieron 147 derrotas en victorias, no se perdió ninguna victoria previa y se mantuvieron cuatro empates. En Albor, semilla 10, lado azul, la derrota con 37 rivales vivos pasó a victoria con 15 infantes propios vivos. Con solo siete edificios, el mismo +4 % de defensa no alcanzó a cambiar el número de impactos letales ni la tasa de victorias.

El efecto se mantuvo al separar las diez semillas originales (14 % → 85 %) de las diez nuevas (12 % → 88 %). Por región, con Escudos se ganó el 95 % en Albor, 87,5 % en Fresneda, 85 % en Valdepuente, 80 % en Risco Alto y 85 % en Umbra. Es un punto de inflexión concreto, no una predicción general para cualquier ejército.

## Recomendación de balance

1. **Conservar el intercambio actual para otra ronda de pruebas.** Con 25 de oro y 24 PR rindió reclutar. Con 28 PR rindió investigar y con 32 PR rindió combinar. Un cambio global de tarifas podría borrar esas alternativas.
2. **Mostrar en la interfaz el ejército que quedaría después de comprar.** Conviene ver cuántos batallones completos entran, qué nivel se aplica y cuántos PR quedan. Las decisiones que parecen equivalentes con el saldo bruto tienen resultados muy distintos.
3. **Probar una progresión más gradual antes de aumentar todos los atributos.** Revisaría el salto de daño por golpe, la acumulación de bonificaciones por copias de edificios y el valor marginal de defensa frente a vida y cadencia. Una siguiente prueba útil sería una composición mixta frente a contrincantes distintos, con aperturas que también paguen las obras y conquistas. Los porcentajes de laboratorio no son una propuesta de bonificación universal.

## Método, alcance y reproducción

Se simularon **11.600 combates** en el motor 7 sin interfaz ni reducción de soldados. Se usaron `armar()` y `Batalla.avanzar()` hasta un resultado terminal. La campaña proporciona las mejoras mediante `mejoras()` y, en las pruebas de presupuesto y desarrollo, las acciones de `aplicar()` y los ejércitos de `encargoFinal()`. Los escenarios de atributos sintéticos pasan por el mismo sistema de modificadores. No se modificó el juego.

- Se utilizaron Albor, Fresneda, Valdepuente, Risco Alto y Umbra con el generador habitual. En cada zona se usaron las semillas 0 a 9, y 0 a 19 en la prueba de la segunda región. El mapa se identifica por `calidad/{zona}/{semilla}` y la batalla añade `/batalla`. Cada fuerza evaluada jugó a izquierda y derecha. Las comparaciones conservan semilla, rival y zona.
- El despliegue fue automático y la orden Asalto salvo la columna Guardia. No hubo control humano, rutas manuales, espionaje, contraselección de tropas ni ventaja de guarnición. Los empates se registran aparte y permanecen en el denominador. En el duelo jugable el desempate favorece al defensor.
- Cada configuración principal aporta 50 mapas por dos orientaciones. El mismo mapa reaparece en varios escenarios. Para medir la sensibilidad se remuestrearon 5.000 veces los mapas dentro de cada zona, conservando juntos lados y variantes emparejadas. Los percentiles 2,5 y 97,5 de la diferencia con y sin árbol frente a 50 % más soldados fueron +0,2 y +1,6 puntos. Para Escudos con ocho edificios fueron +66,5 y +80 puntos. Estos intervalos describen variación entre los mapas ensayados.
- Los escenarios fijan los recursos previos. En la prueba económica los dos bandos parten de 0 PI por supuesto de gasto anterior. El cuartel genera PI gratis, por lo que el costo de oportunidad de acelerar una tecnología depende de cuánto haya ahorrado el personaje. Se midió una batalla y no el retorno acumulado de una era.
- Se comprobaron el tamaño de cada grupo, la ausencia de claves duplicadas y la coherencia entre ganador y supervivientes. Hubo 211 empates en total.

### Material y comandos

[Simulación en TypeScript](test/calidad-cantidad.ts). Los CSV registran un combate por fila. `lado` es 0 para azul y 1 para rojo. V, E y D indican victoria, empate y derrota del ejército evaluado. En los escenarios económicos `perfil` es la reserva inicial de PR. En desarrollo es el número de regiones completas y en frontera, los edificios añadidos a la segunda.

| Archivo | Combates | Contenido |
|---|---:|---|
| [Principal](resultados/calidad/principal.csv) | 8.400 | 7.200 de atributos y 1.200 con 25 de oro |
| [Escasez](resultados/calidad/escasez.csv) | 400 | 16 PR y 32 de oro |
| [Campaña](resultados/calidad/campania.csv) | 1.200 | Edificios, sinergias, investigación y órdenes |
| [Frontera](resultados/calidad/frontera.csv) | 1.600 | Efecto marginal de Escudos altos |

Desde la raíz del proyecto, con Node 24. Los parámetros son semillas por zona, hilos y lote. Cada comando regenera el CSV de su lote.

```powershell
node test/calidad-cantidad.ts 10 6 principal
node test/calidad-cantidad.ts 10 2 escasez
node test/calidad-cantidad.ts 10 4 campania
node test/calidad-cantidad.ts 20 7 frontera
```
