# Anverso · Valdepuente

Abrí **dist/index.html** en el navegador. El HTML contiene todas las imágenes y se puede usar sin conexión.

La primera vez aparece Valdepuente (semilla 418404) con una formación roja editable de 96 PR. Usá **Empezar** para probarla o **Vaciar rojos** para crear la tuya. **Generar encuentro** mantiene el comportamiento habitual y deja libre el sector rojo. Los guardados de esta edición usan el prefijo `valdepuente-` en el navegador.

[Despliegue](capturas/despliegue.png) · [Combate](capturas/combate.png)

La simulación conserva sus reglas. El paisaje se genera a partir de las casillas. Las copas pueden sobresalir de los bosques y los adornos del borde no frenan a los soldados. El generador, el edificio **Puente** y el pincel **Puente** crean calzadas rectangulares. El pincel **Suelo** y los caminos dejan tierra al cruzar un río. Tanto la tierra como los puentes permiten avanzar a velocidad normal.

## Puentes

El edificio **Puente** abre una calzada de 3 filas en nivel 1, de 4 en nivel 2 y de 6 en nivel 3. Al generar el mapa, busca un tramo cercano donde el río cruce de frente y haya espacio para ampliar la obra sin unirla a otro puente. Si el río dobla, el arco sigue la salida del agua y los muros completan el frente. Los puentes rectangulares guardados conservan su posición.

[Comparar los tres niveles en el mismo mapa](capturas/niveles-puente.png) · [Ver un cruce guardado y el mapa regenerado](capturas/curvas-puente.png)

En **Modo creativo**, elegí **Pintar terreno** y **Puente**. Arrastrá desde una esquina hasta la opuesta para definir la calzada. Al volver a **Mover tropas** aparece el arco de piedra sobre el agua que tiene delante. Esas casillas siguen siendo río y frenan a las tropas. La piedra se vuelve translúcida alrededor de los soldados que pasan por debajo.

Al cargar un puente antiguo con escalones, se completan las esquinas si son de tierra. Si hay agua o bosque en el medio, se conserva el mayor rectángulo de piedra y el resto de las losas pasa a tierra. Los pasos guardados como tierra siguen siendo tierra.

- `src/arte/` contiene las láminas de figuras, paisajes y texturas. `src/arte.ts` define los recortes.
- `src/paisaje.ts` crea el fondo de cada mapa y `src/tropas.ts` dibuja las miniaturas durante la batalla.
- `src/corte.css` define los paneles y controles. `build.mjs` integra estilos, motor e imágenes en el archivo final.

[Prueba visual de cruces](capturas/puentes.png). De arriba abajo se ven un estrechamiento del río, un paso de tierra y tres puentes de 1, 3 y 5 filas. En el puente del medio hay una fila de infantería sobre la calzada y otra en el río. Es un escenario de prueba armado a mano.

## Relieve

En **Mover tropas** y en combate, las mesetas tienen paredes proporcionales al desnivel. La pared se vuelve translúcida cerca de soldados que pasan por detrás. Pasá el cursor por la cima para leer su altura. En **Pintar terreno** se muestra la proyección plana con colores y números para que el pincel coincida con las casillas. La lógica del combate usa las alturas originales.

[Ejemplo con una cresta de nivel 5 y dos terrazas de niveles 2 y 3](capturas/relieve.png)

## Rutas

Tocá un batallón y elegí **Trazar ruta**. Cada toque en el mapa suma un punto, hasta tres. **Listo**, o el tercer punto, abre el menú para elegir qué hace al llegar: Asalto, Cacería o Guardia.

- **Línea punteada:** marcha e ignora a todos hasta llegar. Así empieza cada tramo.
- **Línea continua:** avanza peleando. Ataca a quien se cruce y después sigue.

Tocá una línea para cambiar el modo y arrastrá un punto para moverlo. En el menú también se cambian y se borran. Sin ruta, el batallón actúa desde el principio.

Las tropas siguen la línea marcada aunque atraviese agua, bosque o una pendiente transitable. Conservan las penalizaciones de velocidad. Cada soldado intenta llegar a su lugar en la formación y puede desviarse por un obstáculo, por empujones o al avanzar peleando. Para flanquear sin detenerse a combatir, elegí **Marcha** hasta el último punto detrás del enemigo.

El editor comprueba el recorrido del centro del batallón según el tipo de tropa. Si un tramo cruza un risco infranqueable, elegí otro punto para rodearlo. Si movés un punto y el nuevo tramo es imposible, se conserva el anterior. Si después cambia el relieve o la posición del batallón, el tramo afectado aparece en rojo con una exclamación. Los soldados buscan el rodeo más corto posible y, si el destino está aislado, se acercan hasta donde pueden.

## Órdenes desbloqueables

Cada orden depende de un modificador. Vale para todo el bando o para nadie: no se puede dar a una sola tropa.

| Modificador | Qué habilita |
|---|---|
| (ninguno) | Asalto |
| `ruta`, de 0 a 3 | Esa cantidad de puntos, con tramos que avanzan peleando |
| `marcha` | Tramos que ignoran a los enemigos |
| `caceria` | El comportamiento Cacería |
| `guardia` | El comportamiento Guardia |

Lo que no está habilitado no aparece en el menú, y el motor lo reemplaza por Asalto o por avanzar peleando. Se cambian en Efectos, en el **Modo creativo**. Al empezar salen de `MEJORAS_JUGADOR` y `MEJORAS_IA` (`src/encuentro.ts`), hasta que exista el árbol de tecnología.

La orden vive en `Bloque.ruta` (`src/motor.ts`). Reemplaza a Tomar posición y a la bandera de Guardia. Los despliegues y códigos anteriores se convierten al cargarlos.

## Gestión

Abrí **Campaña** junto a los modos del simulador. En una partida nueva se muestra Valdepuente con el puente seleccionado. Elegir una región cambia la vista. Para mover al personaje y terminar el turno, usá **Viajar acá**.

[Mapa de campaña en una partida de prueba](capturas/campania.png)

Cada región distribuye sus cinco lugares según el paisaje. En Albor están entre trigales, en Fresneda alrededor del estanque y sobre el muelle, en Risco Alto sobre tres terrazas y en Umbra a ambos lados de la lava. El puente identifica el lugar central de Valdepuente. Sus estandartes muestran el bando y la ficha indica qué edificio tiene, si lo hay. El mapa de campaña y el terreno de cada batalla son independientes.

En **Cuartel** podés comprar PR. **Glosario** resume las reglas y **Legado** muestra los dominios de ambos bandos. **Simulador** sale de la campaña y conserva la partida guardada.

El código de campaña se encuentra en `src/gestion/`.

- `edificios.ts`: los 32 edificios y uno en reserva, con su grupo, precio y efectos.
- `sinergias.ts`: las 71 parejas y lo que suma cada una por nivel.
- `partida.ts`: las reglas. `crearPartida` y `aplicar(estado, accion, config)`, que devuelve el estado nuevo y lo que pasó, o un error sin cambiar nada. Una partida es su semilla y sus acciones.
- `config.ts`: todos los números, provisorios.
- `pelea.ts`: arma la batalla de campaña y la juega sin dibujar. `armar` devuelve la misma batalla lista para mostrarla.
- `final.ts`: la batalla que cierra la era y el ejército que arma la IA para pelearla.
- `personajes.ts`: los nombres y la personalidad de quienes pelean cada era.
- `cronica.ts`: elige qué contar de una era. No tiene textos.
- `libro.ts`: arma la historia del mundo en un solo archivo HTML.
- `estrategia.ts`: un jugador automático simple.
- `pantalla.ts` dibuja el mapa y convierte los toques en acciones.
- `arte.ts` y `campania.css` componen la escena y la interfaz a partir de las [ilustraciones de campaña](src/arte/campania.md).

Cinco zonas con cinco lugares cada una, que empiezan ocupados por goblins. Viajar o esperar cierra el turno; atacar, construir y comprar, no. Al terminar sus 20 turnos, el personaje vuelve a su cuartel. La barra superior muestra solo al que se está usando: el héroe a la izquierda y el villano, espejado, a la derecha.

- **Conquistar:** cada lugar se gana con una batalla. Los PR que se pueden mandar tienen un tope; si se tienen menos, se pelea con lo que haya. Contra goblins depende del lugar. Contra un edificio son los de su guarnición, así quien defiende nunca tiene menos que quien ataca. Los PR que se mandan se gastan enteros, gane o pierda. Vencer a los goblins deja el lugar limpio, que es de quien construya primero.
- **Construir:** cuesta oro y una guarnición en PR, que depende del porte del edificio (chico, mediano o grande) y de su nivel. Esos PR lo defienden. Ampliar paga la diferencia.
- **Influencia:** un edificio tiene hasta cinco niveles y cada uno recuerda quién lo pagó. En cada nivel, también en el primero, se elige entre la mejora base y la propia, astral para el héroe y umbral para el villano. El edificio se ve como el del bando con más influencia; si empatan, como el de su dueño. Las mejoras quedan aunque cambie de manos, y las aprovecha quien lo tenga.
- **Grupos:** los comunes los construyen los dos. Hay ocho exclusivos del héroe y ocho del villano, que el otro solo consigue conquistándolos. Cada zona tiene uno regional. Sobre el río de Valdepuente solo va el Puente. Los tres híbridos ya tienen dibujo, pero quedan para el endgame. El Almacén está en reserva: no se puede construir.
- **Goblins:** defienden igual en todas las zonas.
- **Atacar un edificio rival:** su guarnición pelea con un bono de defensa por nivel. Si aguanta queda completa y si cae se pierde. El que gana lo toma, pagando otra guarnición, o lo destruye por oro y deja el lugar limpio.
- **Beneficios:** los de todos los edificios y sinergias se suman, también los de copias en distintas zonas.
- **Sinergias:** dos edificios de una pareja, terminados, en la misma zona y del mismo dueño, dan un beneficio extra. Se descubren al terminar una obra o al tomar un edificio, y se anuncian una vez. Cada zona que las tiene suma 1 de EXP al cerrar el turno propio, y el beneficio crece del nivel 1 al 5. Lo aprendido es del jugador, no del personaje: vale para los dos bandos, no se pierde al romper la pareja y pasa a la era siguiente. Las consultas están en la ficha de cada edificio, en la de la zona y en el Glosario.
- **Batalla final:** al completar una vuelta se puede cerrar la era. Se elige con quién pelear y la IA maneja al otro. Cada uno usa los PR que ahorró, hasta 100, con su nivel de tropa y sus mejoras. El campo sale de la semilla de la era y el empate es de la IA. Después se elige entre una era nueva, que conserva las sinergias, o terminar el mundo.
- **Tumbas:** cada era trae un héroe y un villano con nombre nuevo. El que pierde la batalla final queda en la piedra azul de la región donde cayó. Ahí se ve con qué llegó, la crónica que cuenta el vencedor y su última batalla, que se puede volver a mirar si la versión guardada es compatible.
- **Crónicas:** se guarda lo que pasó, nunca el texto. `cronica.ts` elige hasta cuatro momentos de la era y `src/textos/` los pone en palabras con la voz del vencedor: orgulloso el héroe, cruel el villano. Dentro de un mundo no se repite una forma de contar algo hasta haberlas usado todas.
- **Nombres de las eras:** una era es Astral si la gana el héroe y Umbral si la gana el villano. Cada bando numera las suyas: Era Astral, Era Astral II. Mientras se juega está en disputa.
- **Mundo:** al empezar una partida se le pone nombre, con uno al azar por defecto. Lo conserva en todas sus eras.
- **Fin del mundo:** al terminarlo se pueden leer o descargar sus crónicas. Es un HTML que se abre sin conexión, narrado por un historiador que no toma partido, con un capítulo por era, el epitafio que dejó cada vencedor y cómo quedó cada región.
- **Ruinas:** al empezar otra era, en cada región queda en ruinas uno de los edificios que tuvo, en su mismo lugar y tapado por goblins. Se sortea entre todos los que existieron, también los demolidos. Conserva sus niveles, mejoras e influencia. Una vez limpio, cualquiera de los dos bandos puede reconstruirlo, por la mitad del oro que costó y su guarnición completa, o levantar otra cosa y perderlo.
- **Memoria:** `hechos` anota las obras, batallas, demoliciones y sinergias de la era en curso. Al cerrarla pasan a `eras`, junto con cómo llegó cada bando, la batalla final completa y la versión del motor que la resolvió.
- **Batallones:** tienen cinco niveles y el quinto es el completo del simulador. En una batalla chica se usan los del mayor nivel en el que entren tres de infantería.

En campaña, elegí **Ver batalla** para jugar en vivo o **Resolver batalla** para ir al resultado. En el simulador, **Empezar** inicia la batalla en vivo salvo que marques **Omitir batalla**. La primera vista mantiene el campo clásico, la pausa y las velocidades 1×, 2× y 4×. Mientras mirás se registra el combate. Si elegís **Saltar al final** en campaña, se simula solamente lo que falta.

Al terminar, el resumen muestra la duración, los sobrevivientes, las bajas y los ataques por bando. El reproductor con barra temporal aparece cuando pedís una repetición, también al cargar un código o ver una final guardada.

**Volver al mapa** aplica una vez las consecuencias del combate original, incluido el valor de las bajas en PR. En campaña el empate favorece al defensor. Mirar la batalla, volver a verla, adelantarla o consultar una final histórica no gasta PR adicionales.

Si una sinergia depende de una tecnología, se descubre recién cuando están los dos edificios y la tecnología. Hoy hay 18 así, y otras 2 que esperan las incursiones goblins: no se anuncian ni suman EXP. En `sinergias.ts` son las que usan `espera`.

**Falta definir** cómo se mide el poder de cada bando. Hoy `poder`, en `cronica.ts`, es provisorio: solo elige el tono del epitafio. Con esa medida se van a poder calificar los personajes y las batallas finales.

**Para el balance fino.** Los números de `config.ts` solo sirven para probar las mecánicas. Lo que hay que revisar:

- Con los mismos PR y sin otras ventajas, un ejército típico tomó 6 de 24 edificios de nivel 1, 3 de 24 de nivel 2 y 1 de 72 de nivel 3 a 5. El bono de defensa, de 15 % por nivel, pesa demasiado.
- El nivel de tropa va a depender de la tecnología y no se compra con oro. Hoy queda en 1. Falta decidir qué da: agrandar los batallones encarece igual, así que solo no suma fuerza.
- No hacer nada durante una cara deja 100 PR y 260 de oro, que compran otros 65 PR. Hoy es casi lo mismo que salir a conquistar.
- Un edificio rinde igual en una zona fácil que en una difícil, así que no hay motivo para pagar los goblins más caros.
- Ahorrando los últimos turnos, los dos bandos llegan a la final con PR parecidos aunque el primero pierda el mapa. Con el tope de 100, además, no hacer nada ya alcanza para pelearla completa.

    npm run gestion            # reglas de la campaña
    npm run cronica -- --leer  # nombres, momentos y voces; con --leer cuenta tres eras
    npm run gestion-lotes -- 3 1   # campañas enteras jugadas solas: semillas y vueltas

### Árbol tecnológico

Se abre con **Tecnología**. Se arrastra, se acerca con la rueda, con dos dedos o con los botones, y tocar la moneda cambia de personaje. El árbol rival es de solo lectura. El saldo de PI abre la compra, el proyecto activo, la cola y el conocimiento capturado.

**Primera investigación.** Abrí `dist/index.html`, elegí **Campaña** y empezá con cualquiera de los dos personajes. Con el primer cobro tenés 1 PI. En **Tecnología → Economía**, elegí **Encolar** para Comercio. Abrí el saldo de PI y comprá el punto faltante por 5 de oro. La cola arranca sola, Comercio se aprende al instante y en el próximo turno cobrarás 12 de oro en lugar de 10 si no hay otros efectos.

- Cada apertura propia da 1 PI del cuartel, 1 más con Estudios y la renta de los edificios terminados. Un laboratorio común da 2 PI, la biblioteca y el laboratorio alquímico dan 1 cada uno. Una ampliación conserva la renta sin multiplicarla.
- Las iniciales cuestan 2 PI. Los menores cuestan 3 y tardan un turno, los mayores 6 y dos turnos, y las convergencias 12 y tres turnos. Hay un proyecto pagado por personaje y hasta tres esperas sin reserva. Las iniciales y los **Pasos de prueba** se pueden aprender mientras otro proyecto avanza.
- Viajar o finalizar el turno suma 100 de progreso al proyecto. El excedente se conserva. El último cierre cuenta para el duelo y deja la cola sin cobrar hasta la próxima apertura. Cambiar de era borra la economía de investigación y conserva los descubrimientos y la experiencia de las sinergias.
- Para la otra rama hace falta conocimiento de esa isla. Cada nivel hecho por el rival lo otorga una sola vez al tomar el edificio. Liberar una ruina o reclamarla libre mediante reconstrucción da 1 PI y, si queda influencia rival, un punto especializado. La recompensa es única para ambos personajes en esa era.

Las reglas, las asignaciones de edificios y los resultados de balance están en [Investigación](investigacion.md).

- `src/arbol/nodos.ts`: todo el contenido. Cada nodo tiene isla, rama, tamaño, posición, de qué nodos sale y visibilidad (`oculto`, `silueta` o `visible`). El camino toma la visibilidad de sus puntas, salvo que se le ponga una propia.
- `src/arbol/arbol.ts`: las reglas. Un nodo se puede investigar si tiene al lado uno investigado; uno de convergencia, si tiene todos los que pide, y hasta entonces no se ve. Las convergencias descubiertas pasan a la era siguiente en silueta.
- `src/arbol/condiciones.ts`: lo único que el árbol sabe del juego, una lista de condiciones con nombre y número. No sabe de dónde salen, igual que el combate con sus modificadores.
- `src/gestion/condiciones.ts`: traduce la partida a esa lista (Grandeza, regiones, edificios por nivel, sinergias e historia de la era). Para que un nodo pueda pedir algo nuevo alcanza con agregar una línea acá.
- `src/arbol/vista.ts`: el dibujo y el manejo. En **Condiciones → Modo de prueba** podés cambiar los números y marcar o quitar nodos sobre una copia que se descarta al salir.

**La salida** es otra lista, la de bonus, y el árbol tampoco sabe quién la usa:

- `src/arbol/bonus.ts`: qué es un bonus (nombre, número, tipo de tropa y, si hace falta, una condición que lo multiplica) y la suma de todo lo investigado.
- `DA`, en `nodos.ts`: lo que da cada nodo. El que no figura ahí todavía es una idea y no hace nada.
- `src/gestion/bonus.ts`: los traduce a los mismos efectos que dan los edificios y las sinergias. `oro`, `pr` y `pi` son por turno, `combate/...` lleva un atributo de `modificadores.ts` y `regla/...`, un ajuste de `edificios.ts`. Para un efecto nuevo se agrega el ajuste y se lo usa donde corresponda.

Lo que da el árbol no suma Grandeza: si no, investigar agrandaría solo el horizonte.

Un nodo usa las condiciones de dos maneras: `pide`, lo que hace falta para investigarlo, y `revela`, lo que hace falta para que aparezca. En una lista se cumplen todas, y `{ alguno: [...] }` se cumple con cualquiera. Se miran solo al investigar: perder el edificio después no quita lo aprendido. La Grandeza que cuenta es la mayor que se alcanzó en la era, y todavía no suma equipo ni investigación.

**El horizonte del conocimiento** es el círculo que limita lo que se puede saber en la era. Crece con la Grandeza conjunta y es el mismo para los dos personajes. Lo que queda afuera no se ve ni se puede investigar: solo asoma el camino que lleva hacia ahí. Se configura en una línea, `HORIZONTE` en `nodos.ts`: la condición que mira, el radio inicial y cuántos hexágonos crece por cada tanto. Los números de hoy son provisorios.

Las posiciones se escriben una vez, como si la isla saliera hacia la derecha, y cada isla se gira a su lado. `npm run arbol` revisa que ningún nodo ni camino se pise o se cruce.

### Agregar un idioma

Las eras, las tumbas, las crónicas y el libro del mundo ya toman sus textos de `src/textos/`. Para sumar otro idioma se copia `es.ts`, se traduce y se agrega en `index.ts`. Cada frase es completa, para que cada idioma arme su propia gramática, y si falta alguna no compila. El resto del juego todavía tiene sus textos en el código, en español.

## Cómo decide la IA

1. **Lee el mapa** (`src/lectura.ts`): pasos obligados, alturas que dominan lo que tienen adelante y flancos por donde puede pasar la caballería.
2. **Propone planes** (`src/jugadas.ts` y las formaciones de `src/encuentro.ts`) solo con las órdenes que tiene desbloqueadas.
3. **Los prueba en miniatura** (`src/simulacro.ts`), con un soldado de cada cuatro, contra cuatro ejércitos típicos. Nunca ve el del jugador.
4. **Elige** entre los que quedan casi empatados arriba. La semilla decide cuál, así que un encuentro se repite igual.

| Jugada | Necesita en el mapa | Órdenes |
| --- | --- | --- |
| Golpe a la retaguardia | Un flanco | 1 punto |
| Pinza de caballería | Los dos flancos | 1 punto |
| Yunque y martillo | Un flanco | 1 punto y Guardia |
| Cerrar el paso | Un paso obligado | 1 punto y Guardia |
| Avance en dos columnas | Dos pasos | 1 punto |
| Tomar la altura | Una altura | Guardia, y 1 punto si está lejos |

Con más órdenes, cada jugada mejora: con dos puntos la caballería da la vuelta completa, con Marcha no se detiene a pelear y con Cacería busca tiradores. Lo que tiene desbloqueado la IA es lo que su bando tenga en Efectos; empieza con `MEJORAS_IA`, en `src/encuentro.ts`. Si cambia su forma de elegir, hay que subir `VERSION_IA`.

Las pruebas corren en Workers (`src/cuadrilla.ts` y `src/obrero.ts`), empaquetados dentro del mismo archivo. Si el navegador no los permite, corren en la página. Mientras se juega se prepara el próximo encuentro.

La IA siempre piensa como azul: para jugar de rojo mira el mapa espejado y después espeja su plan. Una jugada nueva sirve para los dos lados.

En modo creativo, **Ver cómo lee el mapa la IA** marca lo que encontró. La IA juega en cualquier mapa, también en uno pintado a mano, con las órdenes que su bando tenga en Efectos.

## Espionaje

Antes de empezar, cada bando ve del rival según su nivel de `espionaje` (0 a 4) y el del otro: `propio − rival / 2`. Está en `src/espionaje.ts` y solo decide qué se muestra: el motor no lo usa.

| Nivel efectivo | Suma |
| --- | --- |
| −2 | Posiciones, con estandartes iguales |
| −1 | Tipo de tropa |
| 0 | Efectos del rival, incluidas sus órdenes desbloqueadas |
| 1 | Comportamiento |
| 2 | Primer movimiento |
| 3 | Segundo movimiento |
| 4 | Planificación completa |

Con medio nivel, la mitad de los batallones se ve con el de arriba y el resto con el de abajo. La semilla del encuentro decide cuáles. Lo que no se sabe se marca con «?», también cuando no hay nada más que esconder, salvo que los efectos conocidos lo descarten.

Después de pelear un encuentro, su formación queda revelada. Los niveles se cambian en Efectos. Con los que se empieza son provisorios y están en `src/encuentro.ts`.

## Reproductor de batalla

El motor 8 aplica las rutas directas a los combates nuevos. Los códigos y las finales del motor 7 se reproducen con su criterio original de búsqueda de caminos.

La barra temporal permite elegir un instante y deja la reproducción en pausa. Los botones laterales saltan cinco segundos o un paso del motor (1/30 s) en cada dirección. Hay seis velocidades, desde 0,25× hasta 8×. **Resultado** abre el resumen de la batalla completa desde cualquier instante. La cruz vuelve al campo en pausa. El reproductor ocupa la ventana y permite pasar a pantalla completa cuando el navegador lo admite.

`Reproductor` registra el paso 0, cada múltiplo de 30 y el final exacto. Para saltar usa la instantánea anterior y calcula hasta 29 pasos. El registro se libera al volver al despliegue o al mapa. `Batalla.snapshot()` copia los datos mutables y `restore()` los repone sobre la misma configuración, terreno y despliegue inicial. Los caminos dinámicos conservan las metas y costos originales en orden para reconstruir la grilla al necesitarla. El generador de `crearAzar` expone también `snapshot()` y `restore()`.

### Memoria del registro

Prueba con Node.js, Valdepuente 418404 y semilla de combate 42. Cada bando desplegó de uno a cuatro grupos de 125 infantes, 65 arqueros y 60 jinetes. Los tiempos son simulados. Cada tamaño se midió en un proceso nuevo.

| Soldados totales | Duración | Capturas | Media por captura | Datos binarios | Incremento de memoria |
|---:|---:|---:|---:|---:|---:|
| 500 | 68,90 s | 70 | 62,4 KiB | 4,26 MiB | 5,74 MiB |
| 1.000 | 94,43 s | 96 | 122,7 KiB | 11,51 MiB | 13,19 MiB |
| 2.000 | 108,77 s | 110 | 244,1 KiB | 26,22 MiB | 28,00 MiB |

Los datos binarios suman las matrices tipadas del registro. El incremento estima la diferencia de `heapUsed + arrayBuffers` entre la batalla recién creada y el final con el registro en memoria, tras recolectar basura. Incluye objetos y cachés del motor y puede variar entre ejecuciones. La medición excluye la interfaz, los recursos gráficos y los picos transitorios. Para comparar partidas de distinta duración, conviene usar la media binaria por captura.

## Compilar y probar

    npm install
    npm run build      # genera dist/index.html, se abre directo en el navegador
    npm run reproductor  # compara estados completos, saltos, velocidades y resolución en campaña
    npm run memoria-reproductor  # mide 500, 1.000 y 2.000 soldados
    npm run interfaz-batalla  # abrir la URL /batalla indicada en la consola
    npm run espejo     # 200 batallas sin dibujar (npm run espejo -- 1000 para más)
    npm run laboratorio  # cruza ocho formaciones entre sí y muestra cuáles son viables
    npm run unidades   # cada tipo contra cada tipo, con tres batallones por bando
    npm run arqueros -- 65 5   # 65 por bloque, 5 semillas por mapa, desde ambos lados
    npm run terreno-arqueros -- 20   # arqueros contra caballería en 15 escenarios, 1 vs. 1 y 3 vs. 3
    npm run terreno-arqueros -- --codigos curva4   # códigos para repetir el paso con curva en el navegador
    npm run composiciones -- ejercitos 6   # seis batallones por bando en creativo (o "conductas")
    npm run precios -- final 2   # torneo de ocho ejércitos con hasta 100 PR, dos semillas por mapa
    node test/puentes.ts # puentes, tierra y agua en mapas y repeticiones
    node test/relieve.ts # proyección y lectura de cotas en pantalla
    npm run alturas    # comprueba las reglas de altura
    npm run esquinas   # comprueba los pasos diagonales, empujones y golpes entre barrancos
    npm run rutas      # marcha, pelea en camino, llegada, embestida y puntos inaccesibles
    npm run encuentros # comprueba el despliegue de la IA y el límite de PR en modo jugador
    npm run semillas   # misma semilla, mismo mapa y misma batalla; cada zona cumple su receta
    npm run zonas      # batallas completas en mapas generados
    npm run edificios  # cada edificio, en cada nivel y zona, deja un mapa jugable
    npm run modificadores  # cada ventaja ayuda y cada desventaja perjudica
    npm run precision  # golpes para matar y ritmo de ataque contra la cuenta exacta
    npm run objetivos  # elección de objetivo y robo de vida, en situaciones armadas
    npm run espionaje  # qué se conoce del rival en cada nivel
    npm run ia         # lectura del mapa y planes según las órdenes desbloqueadas
    npm run check      # tipos

Requiere Node 22.18 o superior.

Hay una sola partida: el mapa, los ejércitos y los efectos son los mismos en las dos vistas.

- **Modo jugador** y **Modo creativo** solo cambian qué paneles se ven. El creativo suma terreno, edificios, efectos y códigos.
- **Sin IA**, **IA azul** e **IA roja**, en el creativo, deciden qué bando maneja la IA. El azul siempre sale de la izquierda y el rojo de la derecha. La IA despliega su bando, que no se puede tocar y se ve según el espionaje, y las tropas de los dos cuestan su precio real. Sin IA manejás los dos bandos y cada batallón cuesta 1 PR. Al cambiar, el bando que deja la IA recupera lo que habías armado; si no había nada, quedan sus tropas.

Si cambia el mapa o lo que la IA tiene desbloqueado, su plan queda viejo y se ofrece **Que la IA vuelva a desplegar**. **Revelar a la IA** muestra su plan completo. Cargar un código apaga la IA, porque trae los dos ejércitos.

**Generar encuentro** cambia el terreno y el ejército de la IA, y conserva los efectos y los edificios. La IA elige su formación antes de que coloques tus tropas. Ambos bandos tienen 100 PR. Cada batallón de caballería cuesta 15 PR, infantería 16, arqueros 22 y magos 42. Consultá las [pruebas de precios](precios.md) para ver las formaciones y los resultados.

**Vaciar** permite probar otra respuesta contra el mismo rival. El navegador guarda la partida.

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
- `src/espionaje.ts`: qué se conoce del despliegue rival.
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
