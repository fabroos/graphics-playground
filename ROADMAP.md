# Roadmap

## Hecho

- **Base**: monorepo pnpm, TS strict, Next.js App Router y Vitest (node + Chromium con
  WebGL por SwiftShader).
- **`@pg/math`** completo para el módulo 01, con three.js como oráculo.
- **`@pg/gl`**: WebGL2 crudo + pipeline por software verificado contra la GPU.
- **Motor de lecciones**: demo, modo play con timeline, comparaciones, desafíos con medidor,
  pistas y "Mostrame", preguntas con salto al paso, progreso en localStorage.
- **Módulo 01 completo** (14 lecciones).
- **Módulo 02 completo** (11 lecciones): pipeline, rasterización, triángulo, cubo, clipping
  near, interpolación con perspectiva, blending, buffers/VAOs/draw calls, CPU vs GPU, índices
  y element buffers, reproducir un frame (diff de píxeles).
- **Módulo 03** (16 lecciones): UV, swizzling, step/smoothstep/mix, fract y mod, shaping
  functions, SDF básicas, vertex vs fragment, attributes/uniforms/varyings, tipos y
  constructores (con el compilador real), precisión highp/mediump, SDF avanzadas (contorno,
  glow, smin), patrones procedurales, azar y hashing, value/gradient noise, fBm y warping.

## Próximo

### Módulo 03 · GLSL y shaders (lo que queda)
- **Funciones built-in** (sigue en la home como "Próximamente"): un recorrido por `length`,
  `dot`, `normalize`, `clamp`, `sign`, `atan`… cada una con su gráfico. Casi todas ya aparecen
  dentro de otras lecciones, así que se dejó para el final.
- Repetición de dominio con SDF (`mod` sobre `p` + vecinos) y ruido de Voronoi/celular.
- Shaders editables: el overlay de error por línea ya existe (`ShaderCode` con `error`), falta
  un editor.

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
  de ancho). Con fBm y warping doble (03.15, 03.16) el gemelo es lo más caro de la
  página (no se midió en mobile); si crece, conviene hacerlo en la GPU con `readPixels` o en un worker.
- Las demos SVG recalculan todo en cada render. Alcanza para el tamaño actual; la grilla del
  mapa de alturas (01.14) es la más pesada.
- Falta probar a fondo en mobile. El layout colapsa a una columna, pero el arrastre fino en
  pantallas chicas no se probó en un dispositivo real.
