# Graphics Playground

Un playground para aprender gráficos por computadora **mirando y tocando**: cada concepto es
una demo interactiva, al estilo de los explicadores de Bartosz Ciechanowski, Red Blob Games o
The Book of Shaders. Sin ejercicios de "completá el código": arrastrás, ves los números
cambiar, rompés cosas a propósito y confirmás que lo entendiste.

## Cómo correrlo

```bash
pnpm install        # también instala Chromium para los tests en navegador
pnpm dev            # http://localhost:3000
pnpm test           # unit (node) + navegador (Chromium headless, WebGL por SwiftShader)
pnpm typecheck
pnpm build          # build estático de producción
```

Requiere Node 26 (`.nvmrc`) y pnpm 10.

## Cómo es una lección

Cada lección tiene, en este orden:

1. **Una o dos oraciones** que dicen de qué se trata.
2. **La demo**: se arrastra, tiene sliders y toggles, y al lado está la matemática o el
   código con los valores en vivo.
3. **Modo play** ("Ver la explicación"): un recorrido animado paso a paso, como un video.
   Tiene timeline con scrub, play/pausa, anterior/siguiente y subtítulos. En cualquier
   momento podés **tomar el control** y seguir tocando desde ahí.
4. **Comparaciones**: antes/después y toggles de "rompelo" (por ejemplo `atan` vs `atan2`, o
   sin depth test).
5. **Desafíos**: un objetivo en una frase (por ejemplo "arrastrá B para que a·b = 0" o
   "arreglá el triángulo sin apagar el culling"). Se chequean solos con tolerancia, tienen un
   medidor de "qué tan cerca estás", pistas progresivas y un botón **Mostrame** que anima la
   solución.
6. **Preguntas rápidas**: multiple choice, varias visuales. Si te equivocás, te dice por qué y
   te lleva al paso del modo play que lo explica.
7. **Un video, artículo o recurso interactivo** curado (todos los links están verificados).

El progreso (preguntas acertadas y desafíos completados) se guarda en `localStorage` y aparece
como "conceptos confirmados" en la barra lateral y en la home.

## Qué hay

| Módulo | Lecciones |
| --- | --- |
| 01 · Fundamentos matemáticos | 14: vectores, magnitud, producto punto, producto cruz, distancias y ángulos, trigonometría, lerp, remap, funciones no lineales, matrices, composición, cambio de base, Euler y cuaterniones, derivadas y gradientes |
| 02 · GPU y pipeline gráfico | 11: el pipeline paso a paso, rasterización, un triángulo en WebGL2, un cubo con depth y culling, clipping contra el plano near, interpolación con corrección de perspectiva, blending y transparencia, buffers/VAOs/draw calls, paralelismo CPU vs GPU, índices y element buffers, reproducir un frame (diff de píxeles) |
| 03 · GLSL y shaders | 16: coordenadas UV, swizzling, step/smoothstep/mix, fract y mod, shaping functions, SDF formas básicas, vertex vs fragment, attributes/uniforms/varyings, tipos y constructores, precisión highp/mediump, SDF avanzadas (contorno, glow, smooth min), patrones procedurales, azar y hashing, value y gradient noise, fBm, transformar el dominio (warping) |
| 04–08 | Planificados (se ven en la home como "Próximamente") |

En total son 41 lecciones, 117 desafíos y 135 preguntas.

### Lecciones de shaders (módulo 03)

El shader corre de verdad en la GPU (`LiveShader`: un triángulo de pantalla completa). Al lado
está el código, con los valores vivos de cada uniform; en el modo play se resaltan las líneas
de las que habla cada paso (marcas `//@tag` en el GLSL). Los desafíos son de **reproducir un
objetivo**: tu shader y el objetivo se ven lado a lado con el porcentaje de píxeles iguales.

Cada shader tiene un **gemelo en TypeScript** (`src/lib/glsl.ts` tiene `step`, `smoothstep`,
`mix`, `fract` y `mod` con la definición de GLSL). Los desafíos se puntúan con el gemelo, así
se pueden testear en Node, y un test de navegador verifica que la GPU y el gemelo dan la misma
imagen en cada paso y en cada desafío.

Algunas piezas que aparecieron en la segunda mitad del módulo:

- **Geometría en vivo** (`MeshStage`, en `components/viz/mesh.tsx`): vertex + fragment shader
  sobre una malla propia, con gemelo por software (`@pg/gl/soft`) y culling opcional. Lo usan
  03.07, 03.08 y 02.10.
- **El compilador de verdad** (`compileErrors` en `shader.tsx`): 03.09 compila cada variante en
  un contexto WebGL2 oculto y muestra el mensaje real, con la línea subrayada en el código. Un
  test verifica que lo que la lección dice que compila coincide con el compilador.
- **`mediump` emulado bit a bit** (`lib/glsl.ts`: `f32`, `mediump`, `ulp`), para que el
  artefacto de precisión se vea igual en cualquier GPU.
- **Hash, ruido y fBm compartidos**: `lowbias32` (exacto en GLSL `uint` y en JS con
  `Math.imul`), gradient noise quíntico y fBm se exportan de 03.13–03.15 y se reusan en las
  lecciones siguientes.

## Estructura

```
packages/math     @pg/math — vectores, matrices, cuaterniones, easing, derivadas (column-major, API out-param)
packages/gl       @pg/gl — WebGL2 crudo (shaders con errores por línea, VAOs, uniforms, readPixels)
                  @pg/gl/soft — el pipeline por software: clipping, ÷w, viewport, edge functions,
                  regla top-left, interpolación con perspectiva, depth y blend
apps/playground   Next.js (App Router) + Tailwind
  src/lessons/    una lección = un archivo .tsx con demo, pasos, comparaciones, desafíos, preguntas y video
  src/components/ motor de lecciones (play, desafíos, preguntas) y visualizaciones (Plot2D, Scene3D, GLCanvas, LiveShader)
  src/lib/glsl.ts funciones de GLSL en TS para los gemelos de los shaders y el diff de píxeles
tests/            datos de lecciones (unit) y smoke test de cada lección en Chromium
scripts/          register-lessons.py (regenera registry.ts y routes.ts), shot.mjs (screenshots)
```

### Agregar una lección

1. Crear `apps/playground/src/lessons/mXX/NN-slug.tsx` que exporte `defineLesson<S>({...})`.
2. Desde `apps/playground`: `python3 ../../scripts/register-lessons.py`.
3. `pnpm test`. Los tests verifican que cada pregunta tenga exactamente una opción correcta y
   un "por qué" en todas, que cada desafío no arranque resuelto y que su solución pase su
   propio chequeo, y que la demo renderice en cada paso.

## Tests

- **`@pg/math`**: three.js como oráculo (matrices, cuaterniones, lookAt, perspectiva, slerp).
- **`@pg/gl`**: el rasterizador por software se compara contra la GPU real (cobertura de
  píxeles y un cubo con depth test). También cubre la regla top-left, el clipping y los errores
  de shader.
- **Lecciones**: datos (preguntas, desafíos, rutas) y un smoke test de render por paso y por
  desafío.
- **Shaders y mallas (M02/M03)**: en Chromium, la salida de la GPU coincide con el gemelo en
  TS (≤ 1 % de píxeles con más de 3/255 de diferencia, por bordes que caen justo en el
  límite). La lección 02.11 enseña justamente cómo se calibra ese test.
