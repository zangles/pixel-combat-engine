# Precios de batallones · Motor 6

Presupuesto de 100 PR por bando en modo jugador. La IA y el jugador pagan lo mismo. El costo es fijo, por lo que quitar una unidad devuelve lo que costó.

| Batallón | Soldados | PR |
|---|---:|---:|
| Caballería (C) | 60 | 15 |
| Infantería (I) | 125 | 16 |
| Arqueros (A) | 65 | 22 |
| Magos (M) | 40 | 42 |

## Qué cambia al subir el precio de los magos

Con la infantería a 16 PR, estos son tres precios posibles para los magos. Se midió el efecto de la **máxima escolta de infantería** que cabe con dos batallones de magos.

| PR por batallón de magos | PR por dos | Formación | PR usados | Victorias |
|---:|---:|---|---:|---:|
| 34 | 68 | 2 infanterías y 2 magos | 100 | 44/48 |
| 42 | 84 | 1 infantería y 2 magos | 100 | 28/48 |
| 45 | 90 | Solo 2 magos | 90 | 0/48 |

Los seis rivales de referencia fueron IIIAA, IIAAC, IIACC, IIICC, IIAAA y CCCC. Se usó la semilla 1 en ambos sentidos en los cuatro mapas de ejemplo. Para reproducir estas tres filas, ejecutá `npm run precios -- IIMM`, `npm run precios -- IMM` y `npm run precios -- MM`. Cada resultado incluye el rival, las victorias del ejército probado y los empates. Son pruebas de composición. El precio determina qué tropas se pueden comprar y no altera el combate.

## Torneo con los precios elegidos

Ejecutá `npm run precios -- final 2`. Cada ejército se enfrenta a los otros siete en Albor, Valdepuente, Fresneda y Risco Alto. Se alternan los lados para las semillas 1 y 2. Son 448 combates en total, 112 por ejército. No hubo empates.

| Ejército | PR | Victorias | Porcentaje |
|---|---:|---:|---:|
| 3 infanterías y 1 mago | 90 | 85 | 75,9 % |
| 2 infanterías, 1 arquero y 1 mago | 96 | 81 | 72,3 % |
| 2 infanterías y 3 arqueros | 98 | 77 | 68,8 % |
| 1 infantería y 2 magos | 100 | 54 | 48,2 % |
| 2 infanterías, 1 caballería y 1 mago | 89 | 53 | 47,3 % |
| 1 infantería, 1 mago y 2 caballerías | 88 | 45 | 40,2 % |
| 6 caballerías | 90 | 36 | 32,1 % |
| 1 infantería, 2 arqueros y 2 caballerías | 90 | 17 | 15,2 % |

Cada número cuenta batallones. Las formaciones usan infantería al frente, tiradores detrás y caballería en los flancos o en línea cuando está sola. Las conductas son las predeterminadas. Los resultados describen estas posiciones y rivales. Cambiar las órdenes, las posiciones o la frecuencia de cada mapa puede alterar el equilibrio.

La caballería pura venció las 16 veces a dos infanterías con tres arqueros, pero perdió las 16 contra tres infanterías con un mago. El segundo batallón de magos deja exactamente 16 PR para un batallón de infantería. La combinación de tres infanterías y un mago merece seguimiento en mapas generados.
