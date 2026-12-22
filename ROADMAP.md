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
- **Módulo 03 completo** (17 lecciones): UV, swizzling, step/smoothstep/mix, fract y mod,
  shaping functions, SDF básicas, vertex vs fragment, attributes/uniforms/varyings, tipos y
  constructores (con el compilador real), precisión highp/mediump, SDF avanzadas (contorno,
  glow, smin), patrones procedurales, azar y hashing, value/gradient noise, fBm, warping y
  funciones built-in.
- **Módulo 04 completo** (9 lecciones): la cadena de espacios en una sola demo multivista,
  coordenadas homogéneas, perspectiva vs ortográfica, normales (flat vs suave), tangent space
  (TBN), indexada vs no indexada, BufferGeometry/BufferAttribute (entra three.js), coordenadas
  baricéntricas y un editor para construir una geometría desde cero.

## Próximo

### Módulo 03 · extras posibles
- Repetición de dominio con SDF (`mod` sobre `p` + vecinos) y ruido de Voronoi/celular.
- Shaders editables: el overlay de error por línea ya existe (`ShaderCode` con `error`), falta
  un editor.

### Módulo 04 · extras posibles
- El camino de vuelta: de un píxel a un rayo en el mundo (picking), con la inversa de la
  cadena de 04.01 y el rayo contra triángulo de 04.08.
- La práctica 04.P del plan (mini-renderer con scene graph y cámara orbital, comparado con
  three) no se hizo como lección aparte: sus piezas están repartidas en 04.01–04.09.

### Módulos 05–08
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
