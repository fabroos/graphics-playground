# Roadmap

## Hecho

- **Base**: monorepo pnpm, TS strict, Next.js App Router y Vitest (node + Chromium con
  WebGL por SwiftShader).
- **`@pg/math`** completo para el módulo 01, con three.js como oráculo.
- **`@pg/gl`**: WebGL2 crudo + pipeline por software verificado contra la GPU.
- **Motor de lecciones**: demo, modo play con timeline, comparaciones, desafíos con medidor,
  pistas y "Mostrame", preguntas con salto al paso, progreso en localStorage.
- **Módulo 01 completo** (14 lecciones).
- **Módulo 02 completo** (9 lecciones): pipeline, rasterización, triángulo, cubo, clipping
  near, interpolación con perspectiva, blending, buffers/VAOs/draw calls, CPU vs GPU.
- **Módulo 03** (6 lecciones): UV, swizzling, step/smoothstep/mix, fract y mod, shaping
  functions, SDF formas básicas. Con `LiveShader`, código resaltado por paso, gemelos en TS y
  desafíos de reproducir un objetivo por diff de píxeles.

## Próximo

### Módulo 02 (pendientes chicos)
- Índices y element buffers (`drawElements`, reuso de vértices).
- Desafío de "reproducir este frame" con diff de píxeles (`comparePixels`) sobre el cubo.

### Módulo 03 · GLSL y shaders (seguir)
- SDF avanzadas: contornos con `abs(d)`, glow, `smin` (unión suave), repetición de dominio.
- Patrones procedurales (truchet, rotación por celda).
- Aleatoriedad y hashing: de `fract(sin(x) * 43758.5)` a hashes enteros, y por qué el primero
  falla en algunas GPUs (precisión).
- Ruido: value noise → gradient noise → fBm, con el desafío de reproducir una textura.
- Transformaciones de dominio (warping) y precisión (`mediump` vs `highp`, con el artefacto
  visible).
- Lecciones "de concepto" que todavía no tienen demo: sintaxis y tipos, attributes/uniforms/
  varyings, vertex vs fragment (va a necesitar una variante de `LiveShader` con geometría).
- Un overlay de error por línea en `LiveShader` (`formatShaderLog` ya existe) para cuando
  haya shaders editables.

### Módulos 04–08
- 04 Geometría y espacios: un mini-renderer propio, de local a pantalla y vuelta (picking).
- 05 Luz y materiales: Lambert → Blinn-Phong → Fresnel → PBR, con lineal vs sRGB lado a lado.
- 06 Texturas: téxeles visibles, filtrado y mipmaps con zoom, normal mapping.
- 07 Render targets y post: framebuffers, multipass, linealizar depth, kernels.
- 08 Simulación y performance: integradores con timestep fijo y variable, partículas en GPU,
  medición (ahí podría entrar Studio como inspector).

## Deuda técnica conocida
- `scripts/register-lessons.py` genera el registro parseando el código. Si las lecciones
  crecen mucho, conviene reemplazarlo por un `import.meta.glob` o un plugin.
- `ShaderStage` calcula el diff de píxeles con el gemelo en cada render de un desafío (72 px
  de ancho, unos pocos ms). Si los shaders se vuelven caros (ruido, fBm) conviene hacerlo en
  la GPU con `readPixels`.
- Las demos SVG recalculan todo en cada render. Alcanza para el tamaño actual; la grilla del
  mapa de alturas (01.14) es la más pesada.
- Falta probar a fondo en mobile. El layout colapsa a una columna, pero el arrastre fino en
  pantallas chicas no se probó en un dispositivo real.
