# Investigación en campaña

Para probar Comercio en el primer turno, seguí la [guía del árbol](README.md#árbol-tecnológico). El juego se guarda en el navegador. Los guardados previos conservan lo aprendido y arrancan con 0 PI sin repetir el cobro. Si un ID quedó fuera del catálogo, la recuperación explica qué descartó.

## Reglas y contenido

- `CONFIG_GESTION.investigacion` reúne tarifas, producción, precio de compra, recompensas, capacidad y velocidad. En `src/arbol/nodos.ts`, `DA` define los efectos, incluido el +1 PI de Estudios. Las excepciones de costo por ID prevalecen sobre convergencia, tronco y tamaño. Especialización y legendaria quedan tarifadas sin asignar.
- Hay 28 tecnologías con beneficio, 14 pasos gratuitos que permiten alcanzarlas y 36 nodos pendientes desactivados. La prueba recorre las 42 rutas habilitadas con ambos bandos en un escenario avanzado que incluye capturas y reconstrucción. Ningún nodo con efecto queda desconectado. Arqueología necesita una ruina de otra era.
- Los pasos provisionales piden la afinidad de su clase sin gastarla. Los proyectos rivales con efecto consumen 1 punto en menores, 2 en mayores y 3 en especializaciones o legendarias. La única convergencia con efecto, Mercado gris, pide las dos ramas y cuesta 12 PI sin afinidad adicional.
- Cada personaje solo captura la afinidad contraria. El registro de cada era distingue receptor, edificio y posición del nivel, incluso cuando la mejora es base. Toda influencia rival en una ruina da el punto especializado, aunque sea minoritaria. El primer conquistador agota la recompensa en ese solar para ambos bandos.
- El progreso se calcula en enteros. Con `velocidad: 20` se suman 120 por cierre propio. Las condiciones se comprueban al pagar. La cola revalida el primero tras completar, cobrar, comprar PI, cambiar el orden o adquirir recursos de conquista. El oro nunca se gasta automáticamente en PI.
- El horizonte sigue usando la suma de máximos individuales de Grandeza de la era. **El último umbral de 485 queda por debajo del máximo teórico individual de 700.** No se cambió la escala.

### Asignación provisional de edificios

| Isla | Edificios |
|---|---|
| Economía | Mercado, granero, almacén (reserva), molino, aserradero y mina |
| Guerra | Cuartel, herrería, campo de tiro, fundición infernal, forja volcánica, orden de paladines y foso de entrenamiento |
| Táctica | Torre, establo, academia militar, bastión, puente y taller |
| Inteligencia | Biblioteca, gremios de espías y de asesinos, campanario y nido de sombras |
| Química | Laboratorios común y alquímico, hospital |
| Mística | Catedral, santuarios solar y lunar, prisma astral, necrópolis y altar de sangre |

## Pruebas

- `npm run investigacion` prueba las reglas sin interfaz. Las regresiones se ejecutan con `npm run check`, `npm run arbol`, `npm run gestion` y `npm run cronica`.
- `npm run interfaz-investigacion` compila y sirve durante cinco minutos una prueba local. Abrí la URL que imprime. Usa un puerto independiente, comprueba compra, pausa, copia de prueba, recarga y cambio de bando, y elimina su propio guardado.
- `npm run balance-investigacion` simula 50 campañas con el motor de combate completo. Puede tardar varios minutos. `npm run build` regenera el archivo autónomo en `dist`.

## Balance de la primera vuelta

Semillas 0 a 9 para cada estrategia, con el héroe abriendo las pares y el villano las impares. Ambos usan la misma política durante 20 turnos propios. Antes de atacar o construir eligen por orden de isla y catálogo, solo troncos y rama propia. Pueden hacer varios pasos gratuitos y una elección pagada por apertura, salvo el experimento de cierre. Compran solo el faltante dentro del presupuesto. No usan la cola.

Se usa la estrategia de mapa de `jugarCara`, con reserva de 30 PR para ampliar y conversión de oro sobrante a PR en el tramo final. La prioridad normal de obras es mercado, cuartel, granero, herrería y campo de tiro. Las dos políticas científicas anteponen laboratorio y dejan fuera campo de tiro.

- **Baja** prioriza Guerra y Táctica, sin comprar PI.
- **Equilibrada** recorre Economía, Guerra, Táctica y Química con hasta 20 de oro.
- **Científica** recorre Química, Economía, Guerra, Táctica, Inteligencia y Mística con hasta 80 de oro.
- **Comercio primero** invierte las dos primeras islas de la científica.
- **Troncos al final** ahorra los PI y compra las seis iniciales en la última apertura, sin convertir oro.

Medias por bando. Las cuatro primeras columnas numéricas son PI. El oro mide compras de PI y excluye obras. El ocio cuenta cierres sin proyecto. Las pagadas son iniciales más proyectos con duración completados, sin pasos gratuitos ni pendientes. La Grandeza se mide justo antes del duelo para ambos.

| Política | Bando | Generados | Comprados | Gastados | Saldo | Oro | Ocio | Iniciales | Pasos | Proyectos | Pagadas | Pendientes | Grandeza |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Baja | Héroe | 20 | 0 | 15,1 | 4,9 | 0 | 16,3 | 2 | 2,7 | 2,7 | 4,7 | 0 | 268,2 |
| Baja | Villano | 20 | 0 | 13,6 | 6,4 | 0 | 16,8 | 2 | 1 | 2,2 | 4,2 | 0 | 285,4 |
| Equilibrada | Héroe | 33 | 4 | 28,4 | 8,6 | 20 | 13,3 | 4 | 2,6 | 4,9 | 8,9 | 0,1 | 285 |
| Equilibrada | Villano | 33 | 4 | 25,7 | 11,3 | 20 | 14,1 | 4 | 2 | 4,4 | 8,4 | 0 | 281,8 |
| Científica | Héroe | 128,8 | 2 | 30,6 | 100,2 | 10 | 14,1 | 6 | 3,3 | 4,2 | 10,2 | 0,3 | 193,4 |
| Científica | Villano | 130,8 | 2 | 26,1 | 106,7 | 10 | 15,6 | 6 | 3,1 | 3,1 | 9,1 | 0,3 | 204,4 |
| Comercio primero | Héroe | 125,8 | 4 | 30,6 | 99,2 | 20 | 14,2 | 6 | 3,2 | 4,1 | 10,1 | 0,4 | 195,2 |
| Comercio primero | Villano | 128,2 | 4 | 26,1 | 106,1 | 20 | 15,7 | 6 | 3,1 | 3 | 9 | 0,4 | 200,6 |
| Troncos al final | Héroe | 20 | 0 | 12 | 8 | 0 | 20 | 6 | 0 | 0 | 6 | 0 | 277,8 |
| Troncos al final | Villano | 20 | 0 | 12 | 8 | 0 | 20 | 6 | 0 | 0 | 6 | 0 | 296,8 |

Las políticas baja y equilibrada entran en sus bandas de 3–5 y 7–10. La científica queda por debajo de 12–15 con más de 100 PI de saldo medio y al menos 14 cierres ociosos por bando. Antes de subir la producción conviene probar rutas que construyan los requisitos y combinen ramas. El horizonte y las condiciones limitan las opciones de esta política.

En la comparación científica, abrir con Estudios ahorró 10 de oro por personaje y completó 0,1 tecnologías más en promedio. Comercio primero obtuvo algo más de Grandeza para el héroe y menos para el villano. Las elecciones iniciales están fijadas por política, así que el ensayo no demuestra una apertura óptima universal.

Comprar los seis troncos al cierre supera a la inversión baja en cantidad y Grandeza en ambos bandos. Frente a la equilibrada da menos tecnologías y solo supera su Grandeza con el villano. Es una opción competitiva. La simulación termina antes del duelo y no mide tasas de victoria. Se mantienen los valores de prueba.
