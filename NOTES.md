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
- **Módulo 02 parcial**: 4 lecciones (pipeline, rasterización, triángulo, cubo). Lo pendiente
  está en `ROADMAP.md` y en la home como "Próximamente".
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
- **Orden de las opciones** en las preguntas: pseudoaleatorio pero determinístico (semilla =
  id de lección/pregunta), igual en servidor y cliente.

## Links y videos

- Todos los IDs de YouTube se verificaron con oEmbed (3Blue1Brown, Freya Holmér, Squirrel
  Eiserloh, Branch Education).
- iquilezles.org responde 404 a clientes sin User-Agent de navegador, pero funciona en un
  navegador.
- Scratchapixel respondió 403 o timeout para algunas páginas, así que en esas lecciones se usó
  otro recurso (Fabian Giesen, LearnOpenGL, webgl2fundamentals).
