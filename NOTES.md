# Notas: supuestos y desvíos

## Cambios de dirección durante la construcción

1. **Sin ejercicios de código.** El plan original tenía stubs con `TODO`, soluciones
   escondidas, tests "en los dos sentidos" y un modo tutor en `AGENTS.md`. Se sacó todo eso:
   las lecciones se aprenden mirando y tocando (demo, modo play y comparaciones). No hay
   archivos para completar ni soluciones ocultas.
2. **Preguntas multiple choice** (2 a 4 por lección, de 3 o 4 opciones, varias visuales),
   con feedback inmediato y un salto al paso que lo explica.
3. **Desafíos interactivos**: manipular la demo hasta cumplir un objetivo, chequeado en vivo.
   Son datos tipados junto a cada lección, con tests de que la solución cumple su propio
   chequeo.

Los tests quedaron solo para verificar que la matemática y el render de las demos son
correctos, no para evaluar al que aprende.

## Desvíos respecto del plan

- **`@joycostudio/studio` no se integró.** Está publicado en npm (0.6.2), pero los
  controles son parte del explicador: van al lado de la fórmula, con colores que coinciden con
  el dibujo y animados por el modo play. Un panel flotante genérico rompía eso. Queda como
  opción para el módulo 08 (performance), donde un inspector sí tiene sentido.
- **No hay `@pg/harness`.** Su rol era correr los tests de los ejercicios del que aprende, y
  esos ejercicios ya no existen. Lo que sí hacía falta (renderizar a píxeles y comparar) vive
  en `@pg/gl` (`readPixels`, `comparePixels`) y en los tests de navegador.
- **El reparto de lecciones no es 1:1 con las 15 entradas del plan del módulo 01.** Quedaron
  14 lecciones: algunas entradas se juntaron (por ejemplo, escalares/vectores/matrices como
  datos) porque una demo por concepto se entendía mejor así.
- **Módulo 02 completo** (11 lecciones, con índices y "reproducir un frame").
- **Módulo 03 completo** (17 lecciones). "Funciones built-in" quedó al final y como una sola
  demo (la rueda de color HSB del plan), no como un catálogo de funciones sueltas.
- **Módulo 04**: el plan tenía 13 entradas más la práctica; quedaron 9 lecciones. La cadena
  de espacios es **una** demo multivista (04.01) en lugar de una lección por espacio, y el
  puente a three (04.13 en el plan) es 04.07. 04.06 no repite 02.10 (memoria, caché,
  winding): se centra en que un vértice es la tupla entera (costuras de uv, bordes duros). Y
  04.08 no repite 02.02 (edge functions): trata las baricéntricas como coordenadas (grilla,
  ejes, pesos negativos, wireframe).
- **04.03 y la regla de los bordes**: SwiftShader ajusta los bordes a subpíxeles, y un borde
  horizontal del piso que caía justo en una fila de centros de píxel daba filas enteras
  distintas entre la GPU y el gemelo. La cámara tiene un giro chico (0.16 rad) y el piso un
  corrimiento no redondo; con eso el peor caso bajó a 31 px de 6144.
- **04.03, la ortográfica como límite**: con perspectiva y fov → 0 (cámara lejísimos) la
  imagen converge despacio a la ortográfica (fov 1° da 6.6 % de píxeles distintos, 0.4° da
  3.6 %). El desafío acepta < 5 %.
- **04.05 (tangent space)**: el relieve es una función suave (almohadillas sin²) con su
  derivada exacta, no un mapa con bordes duros: con juntas finas, la GPU y el gemelo diferían
  en > 1 % de píxeles. Con uv espejadas, las dos mitades tienen vértices propios en la
  costura (si se comparten, se promedian tangentes opuestas).
- **04.07 y 04.09 usan three.js de verdad** para el render, así que no tienen gemelo: los
  cubre el smoke test en Chromium, y los desafíos se chequean con el estado (rango de
  índices, IoU de la cobertura por muestreo). En 04.07 la "copia en la GPU" es parte del
  estado (no un buffer persistente) para que el scrub del modo play sea determinístico. El
  itemSize solo ofrece 3 y 2: con 4 el index buffer apunta a vértices que no existen, y qué
  hace WebGL2 ahí depende del driver.
- **03.10 (precisión)** emula `mediump` redondeando la mantisa a 10 bits (el mismo truco con
  `floatBitsToUint` en GLSL y con `Float32Array`/`Uint32Array` en TS). Así el artefacto se ve
  igual en cualquier GPU; en desktop `mediump` real suele ser `highp`.
- **03.09 (tipos)** no tiene un editor libre: cada línea se elige de un menú de variantes (100
  combinaciones), y un test verifica contra el compilador real que la lección sabe cuáles
  compilan.
- **02.11 (reproducir un frame)** usa el pipeline por software para las tres imágenes. "Otra
  GPU" se simula corriendo el viewport 0.2 × 0.15 px y sumando ±2/255 de redondeo. Da 0.7 % de
  píxeles distintos en bordes, como pasa entre GPUs reales.
- **02.08 (draw calls)** usa un **modelo de costo** ilustrativo (~12 µs de CPU por draw call)
  para la animación y el desafío. Está aclarado en la demo, y al lado hay un botón que **mide
  de verdad** en el navegador (N draw calls contra uno por material). En Chromium headless con
  SwiftShader dio ~36 ms contra ~2 ms para 2000 objetos.
- **02.09 (CPU vs GPU)** también es un modelo: 1 ciclo por píxel en un núcleo de CPU, 4 en un
  lane de GPU, warps de 32 y divergencia que paga las dos ramas. Los números son para dar la
  intuición, no para predecir un hardware real.
- **Video en 02.09 y M03**: el oEmbed de YouTube respondió 403 en esta sesión, así que no se
  pudo verificar ningún video nuevo. En su lugar van artículos verificados (Fabian Giesen,
  The Book of Shaders en español cuando existe, Íñigo Quílez).
- **TypeScript 5.9** (la línea estable de `tsc` en JS) en lugar de 7: se eligió por
  compatibilidad con las herramientas del stack. TS 7 no se probó.
- **`apps/playground/AGENTS.md`** lo genera `next dev` (reglas de Next para agentes). No es el
  modo tutor del plan original; se dejó porque Next lo regenera.

## Decisiones técnicas

- **`@pg/math` es la implementación real**: column-major como WebGL/three y API out-param
  como gl-matrix. Acepta arrays comunes, así el estado de React puede ser `number[]`.
  three.js se usa solo como oráculo en los tests.
- **`@pg/gl/soft`**: el pipeline por software (clipping en clip space, ÷w, viewport, edge
  functions con regla top-left, interpolación con corrección de perspectiva, depth, blend)
  alimenta las visualizaciones del módulo 02 y se compara contra la GPU real en Chromium. La
  cobertura de píxeles coincide (≤ 2 px de diferencia en bordes exactos) y un cubo con depth
  difiere en menos del 1 % de los píxeles.
- **Motor de lecciones**: el estado de la demo es un objeto plano. Los pasos del modo play
  son "patches" que se interpolan: números y arrays se tweenean, booleanos y strings cambian
  al inicio del paso. `stateAt(t)` permite hacer scrub. "Mostrame" usa la misma interpolación
  hacia la solución, y una solución mostrada no cuenta como completada.
- **Hidratación**: Node y Chromium difieren en los últimos dígitos de `Math.sin/cos`, y eso
  rompía la hidratación de SVGs con coordenadas largas. `Plot2D` y `Scene3D` redondean a
  1/100 de píxel.
- **WebGL y StrictMode**: `GLCanvas` no llama a `loseContext()` al desmontar. En dev, React
  monta dos veces y el segundo `getContext` devolvería el contexto ya perdido.
- **Shaders con gemelo**: cada lección de M03 define el GLSL, sus uniforms y una función TS
  equivalente. El cuerpo del shader se arma según el estado (por ejemplo, la línea de
  `fract` aparece solo si está activada), así el código que se ve es exactamente el que corre.
  Se recompila al cambiar y se cachea por fuente.
- **Diff de píxeles**: los desafíos de M03 comparan el gemelo del estado actual contra el del
  objetivo a 72 px de ancho, con tolerancia de 10/255 por canal. Resuelto con < 2 % de píxeles
  distintos (< 1 % en swizzling, donde la respuesta es exacta).
- **smoothstep con bordes al revés** (`edge0 > edge1`) no está definido en GLSL ES 3.00; la
  lección 03.03 invierte con `1.0 − smoothstep(...)` y lo explica.
- **Enteros en el modo play**: los pasos interpolan números, así que un valor entero (núcleos,
  materiales, stride) pasa por decimales durante la transición. Las demos los redondean para
  dibujar y mostrar.
- **Orden de las opciones** en las preguntas: pseudoaleatorio pero determinístico (semilla =
  id de lección/pregunta), igual en servidor y cliente.

## Links y videos

- Todos los IDs de YouTube se verificaron con oEmbed (3Blue1Brown, Freya Holmér, Squirrel
  Eiserloh, Branch Education).
- iquilezles.org responde 404 a clientes sin User-Agent de navegador, pero funciona en un
  navegador.
- Khronos (especificación y wiki) responde 403 a clientes automáticos; en 03.02 se usó
  webgl2fundamentals.
- The Book of Shaders tiene traducción al español de los capítulos 2, 3, 5, 6 y 7; los
  capítulos 9, 10, 11 y 13 (patrones, azar, ruido, fBm) se enlazan en inglés y está aclarado en
  el link.
- El paper de JCGT sobre hashes en GPU es una página que se arma con JS y no se pudo
  verificar; en 03.13 se usó el artículo de Chris Wellons (de donde sale `lowbias32`).
- 02.11 enlaza pixelmatch (Mapbox) y la guía de comparación visual de Playwright, las dos en
  inglés.
- three.js manual: los links viejos `#en/...` redirigen; se usa `#custom-buffergeometry`
  (verificado contra `manual/pages/custom-buffergeometry.html`).
- docs.gl reemplaza a las páginas de referencia de Khronos (403) en 03.17.
- Scratchapixel respondió 403 o timeout para algunas páginas, así que en esas lecciones se usó
  otro recurso (Fabian Giesen, LearnOpenGL, webgl2fundamentals).
