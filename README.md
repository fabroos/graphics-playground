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
pnpm e2e            # después del build: lo guardado sobrevive a recargar (Playwright)
./scripts/check.sh  # todo lo anterior junto
pnpm gen:voice      # genera la voz de las explicaciones narradas (necesita una clave, ver abajo)
```

Requiere Node 26 (`.nvmrc`) y pnpm 10.

## Cómo es una lección

Cada lección tiene, en este orden:

0. **▶ Explicación** (por ahora en el módulo 01): una explicación narrada de 30 a 90 segundos que
   maneja la demo de verdad (no es un video), con subtítulos sincronizados a la voz. Ver
   [Explicaciones narradas](#explicaciones-narradas).
1. **Una o dos oraciones** que dicen de qué se trata.
2. **La demo**: se arrastra, tiene sliders y toggles, y al lado está la matemática o el
   código con los valores en vivo.
3. **Modo play** ("Ver la explicación"): un recorrido animado paso a paso, como un video.
   Tiene timeline con scrub, play/pausa, anterior/siguiente y subtítulos. En cualquier
   momento podés **tomar el control** y seguir tocando desde ahí.
4. **Comparaciones**: antes/después y toggles de "rompelo" (por ejemplo `atan` vs `atan2`, o
   sin depth test).
5. **¿Dónde se usa?**: 2 o 3 casos reales (juegos, web, creative dev, motores 3D), cada uno
   con una frase concreta y, en al menos uno, una demo chiquita para tocar (el enemigo más
   cercano, el cono de visión de un guardia, una cámara que sigue al jugador, el scroll que
   anima un valor, partículas aditivas, un hero con noise…).
6. **Desafíos**: un objetivo en una frase (por ejemplo "arrastrá B para que a·b = 0" o
   "arreglá el triángulo sin apagar el culling"). Se chequean solos con tolerancia, tienen un
   medidor de "qué tan cerca estás", pistas progresivas y un botón **Mostrame** que anima la
   solución.
7. **Preguntas rápidas**: multiple choice, varias visuales. Si te equivocás, te dice por qué y
   te lleva al paso del modo play que lo explica.
8. **Un video, artículo o recurso interactivo** curado (todos los links están verificados).

Todo se guarda en `localStorage` para seguir exactamente donde quedaste: el progreso
(preguntas acertadas y desafíos completados, que aparecen como "conceptos confirmados"), la
última lección abierta (la home ofrece "Continuar donde quedaste") y, por lección, cómo dejaste
la demo: sliders, puntos arrastrados, toggles y comparaciones, el paso del modo play (en pausa) y
el desafío en curso con sus pistas reveladas. Cada lección tiene "Reiniciar lección" y la home
"Borrar progreso", los dos con confirmación.

`src/lib/storage.ts` es la capa: un solo objeto bajo `pg.store` con versión de esquema y
migraciones (la v1 era `pg.progress.v1`, solo progreso), validación por entrada, escrituras con
debounce (y al ocultar la página), y sin romper nada si el storage no existe (queda en memoria,
con aviso) o se llena (primero se descartan las demos guardadas más viejas). Si los datos están
rotos o son de una versión futura, se respaldan en `pg.store.backup` y se arranca de cero. Los
hooks leen después de montar (`useSyncExternalStore` con snapshot vacío en el servidor), así
que no hay diferencias de hidratación. Si el estado inicial de una lección cambia, la demo
guardada de esa lección se ignora (el progreso queda).

## Explicaciones narradas

Arriba de la demo, **▶ Explicación** reproduce un guion paso a paso: la voz explica y, en el
momento en que dice cada palabra clave, la demo reacciona (anima valores, mueve vectores, marca un
punto con un anillo o resalta una sección del panel). Controles: play/pausa, paso anterior y
siguiente, repetir, velocidad 1× / 1,25× / 1,5× y silencio (quedan los subtítulos). Con el foco en
el reproductor: espacio o K, ← →, M y Esc. Respeta `prefers-reduced-motion` (sin transiciones ni
anillos animados). Si tocás la demo, la explicación se pausa; al terminar, la demo queda como la
dejó y la lección se marca como vista (`watched` en el progreso de `localStorage`).

- **Guiones**: uno por lección, junto a ella: `src/lessons/m01/NN-slug.walkthrough.ts`. Cada paso
  tiene la narración (`say`, texto plano en español) y acciones: `set` (animar parte del estado),
  `spot` (un punto: coordenadas, una clave del estado o una función) y `focus` (`'demo'`,
  `'panel'` o el título de una sección del panel). Cada acción arranca en `at`: un segundo, o una
  palabra de la narración (arranca cuando la voz la dice). El formato, la validación y la
  matemática del reproductor están en `src/lib/walkthrough.ts`; el registro, en
  `src/lessons/walkthroughs.ts`.
- **Voz**: se genera al construir, nunca en el navegador. `pnpm gen:voice` lee los guiones, llama a
  un TTS y escribe un MP3 por paso en `public/voice/<lección>/` más los tiempos de cada palabra en
  `src/voice/manifest.json` (los dos se commitean: el sitio estático no necesita ninguna clave).
  Cada audio se identifica por un hash de texto + voz, así que solo se regenera lo que cambió.
  Proveedores: **ElevenLabs** (preferido; `eleven_multilingual_v2`, con tiempos exactos por
  palabra) u **OpenAI** (`gpt-4o-mini-tts`, tiempos estimados). Se usa la clave que haya:

  ```bash
  export ELEVENLABS_API_KEY=...   # o OPENAI_API_KEY=... (también sirve un .env en la raíz, ignorado por git)
  pnpm gen:voice --estimate       # caracteres y costo estimado, sin llamar a nada
  pnpm gen:voice                  # genera M01 (lo aprobado); --only m01.03 para una lección, --force para rehacer
  pnpm gen:voice --voices         # voces en español de ElevenLabs, para elegir ELEVENLABS_VOICE_ID
  ```

  Sin audio generado (o si un paso cambió y todavía no se regeneró), el reproductor usa la voz en
  español del navegador (Web Speech), y si no hay ninguna, solo subtítulos.
- **Tests**: el guion se valida contra el estado y el panel de su lección, dura entre 30 y 90 s, sus
  puntos existen, y la narración pasa por el test de términos (ningún término sin presentar). El
  manifest tiene que estar al día con la narración (si cambia un texto, `pnpm gen:voice`). El
  reproductor se prueba en Chromium (pasos, teclado, velocidad, silencio, pausa al tocar la demo,
  "vista" al terminar) y el generador con un `fetch` de mentira.

## Qué hay

| Módulo | Lecciones |
| --- | --- |
| 01 · Fundamentos matemáticos | 14: vectores, magnitud, producto punto, producto cruz, distancias y ángulos, trigonometría, lerp, remap, funciones no lineales, matrices, composición, cambio de base, Euler y cuaterniones, derivadas y gradientes |
| 02 · GPU y pipeline gráfico | 11: el pipeline paso a paso, rasterización, un triángulo en WebGL2, un cubo con depth y culling, clipping contra el plano near, interpolación con corrección de perspectiva, blending y transparencia, buffers/VAOs/draw calls, paralelismo CPU vs GPU, índices y element buffers, reproducir un frame (diff de píxeles) |
| 03 · GLSL y shaders | 17: coordenadas UV, swizzling, step/smoothstep/mix, fract y mod, shaping functions, SDF formas básicas, vertex vs fragment, attributes/uniforms/varyings, tipos y constructores, precisión highp/mediump, SDF avanzadas (contorno, glow, smooth min), patrones procedurales, azar y hashing, value y gradient noise, fBm, transformar el dominio (warping), funciones built-in (rueda de color) |
| 04 · Geometría y espacios | 9: la cadena de espacios (local → mundo → vista → clip → NDC → pantalla), coordenadas homogéneas, perspectiva y ortográfica, normales de cara y de vértice, tangentes y tangent space, geometría indexada y no indexada, BufferGeometry y BufferAttribute (three.js), coordenadas baricéntricas, construir una geometría desde cero |
| 05–08 | Planificados (se ven en la home como "Próximamente") |

En total son 51 lecciones, 147 desafíos y 174 preguntas.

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

### Geometría y espacios (módulo 04)

- **La cadena de espacios** (`src/lib/spaces.ts`): model, view (= `lookAt`) y projection
  propias, `chain()` que devuelve el vértice en cada espacio y `drawnAt()` para el morph
  continuo entre etapas de 04.01. Un test las compara con `matrixWorldInverse`,
  `projectionMatrix` y `Vector3.project` de three.
- **Mallas** (`src/lib/meshes.ts`): cajas, piso a cuadros, sopas de triángulos (esfera,
  cilindro, cubo), normales con ángulo de corte y `computeTangents` (con el signo w), con
  tests propios.
- **`MeshStage` con depth test**: la GPU y el gemelo por software usan el mismo depth buffer
  (LESS, limpio en 1), así 04.03–04.06 son escenas 3D comparadas píxel a píxel.
- **Matrices en vivo** (`components/viz/matrix.tsx`: `Mat4View`, `VecRow`).
- **three.js entra en 04.07**: el render de esa lección y del editor de 04.09 es three de
  verdad (`BufferGeometry`, `setIndex`, `setDrawRange`, `needsUpdate`, `toNonIndexed`,
  `computeVertexNormals`), con cada llamada al lado de su equivalente en `@pg/gl`.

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
  src/lib/spaces.ts, meshes.ts  la cadena de espacios y las mallas del módulo 04
  src/lib/storage.ts, progress.ts  persistencia versionada en localStorage y sus hooks
tests/            datos de lecciones y storage (unit) y smoke test de cada lección en Chromium
scripts/          register-lessons.py (regenera registry.ts y routes.ts), shot.mjs (screenshots),
                  e2e.mjs (persistencia contra el build de producción), check.sh
```

### Agregar una lección

1. Crear `apps/playground/src/lessons/mXX/NN-slug.tsx` que exporte `defineLesson<S>({...})`.
2. Desde `apps/playground`: `python3 ../../scripts/register-lessons.py`.
3. `pnpm test`. Los tests verifican que ningún término se use antes de presentarlo, que cada
   pregunta tenga exactamente una opción correcta y un "por qué" en todas, que cada desafío no
   arranque resuelto y que su solución pase su propio chequeo, y que la demo renderice en cada
   paso.

## Tests

- **`@pg/math`**: three.js como oráculo (matrices, cuaterniones, lookAt, perspectiva, slerp).
- **`@pg/gl`**: el rasterizador por software se compara contra la GPU real (cobertura de
  píxeles y un cubo con depth test). También cubre la regla top-left, el clipping y los errores
  de shader.
- **Lecciones**: datos (preguntas, desafíos, rutas) y un smoke test de render por paso y por
  desafío. Cada lección trae 2 o 3 casos de "¿Dónde se usa?" con títulos únicos y al menos
  una demo, y cada demo renderiza en Chromium sin errores de GL.
- **Términos presentados antes de usarse** (`tests/unit/terms.test.ts`): todo término técnico
  de una pregunta, un desafío o un caption tiene que aparecer antes en el material de esa
  lección o de una anterior (intro, captions, comparaciones y el texto del panel y la demo en
  cada paso, renderizados en node), o explicarse ahí mismo entre paréntesis. Detecta tokens de
  código (camelCase, `fn(`, `gl_x`, siglas) sin lista previa, y además un glosario curado de
  jerga (column-major, stride, baricéntricas, shadow map...). Para un término nuevo de jerga,
  sumarlo a `GLOSSARY`.
- **Persistencia**: `storage.ts` en unit (migración, versión futura, JSON roto, entradas
  inválidas, debounce, cupo lleno, storage bloqueado) y `scripts/e2e.mjs` contra el build: demo,
  desafío con pistas y paso del play sobreviven a recargar; "Continuar", "Reiniciar lección" y
  "Borrar progreso" funcionan; datos rotos o sin storage no rompen la página.
- **Espacios y mallas (M04)**: la cadena de espacios contra three (oráculo) y las normales y
  tangentes de `lib/meshes`.
- **Shaders y mallas (M02–M04)**: en Chromium, la salida de la GPU coincide con el gemelo en
  TS (≤ 1 % de píxeles con más de 3/255 de diferencia, por bordes que caen justo en el
  límite). La lección 02.11 enseña justamente cómo se calibra ese test.

## Licencia

[MIT](LICENSE) © 2026 Fabrizio Signoretta.
