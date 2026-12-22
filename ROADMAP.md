# Roadmap

## Hecho

- **Base**: monorepo pnpm, TS strict, Next.js App Router y Vitest (node + Chromium con
  WebGL por SwiftShader).
- **`@pg/math`** completo para el módulo 01, con three.js como oráculo.
- **`@pg/gl`**: WebGL2 crudo + pipeline por software verificado contra la GPU.
- **Motor de lecciones**: demo, modo play con timeline, comparaciones, desafíos con medidor,
  pistas y "Mostrame", preguntas con salto al paso, progreso en localStorage.
- **Módulo 01 completo** (14 lecciones).
- **Módulo 02**: pipeline, rasterización, triángulo en WebGL2, cubo con depth y culling.

## Próximo

### Módulo 02 (completar)
- Clipping en 3D y el plano near, mostrado con w < 0 (un triángulo que cruza la cámara).
- Interpolación con corrección de perspectiva: comparación lineal vs correcta sobre un
  plano con textura de damero (`interpolateLinear` vs `interpolatePerspective` ya existen).
- Blending y transparencia: orden de dibujo, premultiplied alpha, aditivo.
- Buffers, VAOs e índices: ver la memoria del buffer y cómo la lee `vertexAttribPointer`.
- Desafío de "reproducir este frame" con diff de píxeles (`comparePixels`).

### Módulo 03 · GLSL y shaders
- Un componente de shader en vivo: uniforms como sliders, overlay de error por línea
  (`formatShaderLog` ya existe), vista de un píxel con sus valores.
- Desafíos con **diff de píxeles**: ajustar uniforms o bordes de `step` y `smoothstep` para
  reproducir un patrón objetivo. El score sale de `comparePixels`.
- Temas: UV, swizzling, shaping functions, SDF 2D, patrones, hash, ruido, warping, precisión.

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
- Las demos SVG recalculan todo en cada render. Alcanza para el tamaño actual; la grilla del
  mapa de alturas (01.14) es la más pesada.
- Falta probar a fondo en mobile. El layout colapsa a una columna, pero el arrastre fino en
  pantallas chicas no se probó en un dispositivo real.
