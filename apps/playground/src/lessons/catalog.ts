/** Módulos del plan de estudios y los temas que todavía no tienen lección. Sin JSX: se usa en server components. */
export interface ModuleInfo {
  id: string
  number: string
  title: string
  blurb: string
  stack: string
  /** Temas del plan que aún no tienen lección interactiva. */
  planned: string[]
}

export const MODULES: ModuleInfo[] = [
  { id: 'm01', number: '01', title: 'Fundamentos matemáticos', blurb: 'Vectores, matrices, ángulos, interpolación, cuaterniones y derivadas: el idioma de todo lo demás.', stack: 'TypeScript · @pg/math', planned: [] },
  { id: 'm02', number: '02', title: 'GPU y pipeline gráfico', blurb: 'Qué pasa de verdad cuando llamás a renderer.render(): de vértices a píxeles.', stack: 'WebGL2 crudo · @pg/gl', planned: ['Clipping en 3D y el plano near', 'Interpolación con corrección de perspectiva', 'Blending y transparencia', 'Buffers, VAOs e índices', 'Attributes, uniforms y varyings'] },
  { id: 'm03', number: '03', title: 'GLSL y shaders', blurb: 'Formas, patrones, ruido y animación, todo procedural.', stack: 'GLSL ES 3.00', planned: ['Sintaxis y tipos', 'Attributes, uniforms y varyings', 'Vertex vs fragment', 'Coordenadas UV', 'Swizzling', 'Funciones built-in', 'Shaping functions', 'step, smoothstep, mix, fract, mod', 'Distance fields', 'Patrones procedurales', 'Aleatoriedad y hashing', 'Ruido', 'Transformaciones de dominio', 'Precisión'] },
  { id: 'm04', number: '04', title: 'Geometría y espacios', blurb: 'Local → mundo → vista → clip → NDC → pantalla, y la geometría que viaja por esa cadena.', stack: 'WebGL2 · mini-renderer', planned: ['Local y world space', 'View space y lookAt', 'Proyección perspectiva y ortográfica', 'Clip, NDC y screen space', 'Matrices MVP', 'De pantalla a mundo', 'Geometría indexada y no indexada', 'Normales de cara y de vértice', 'Tangentes y tangent space', 'BufferGeometry', 'Coordenadas baricéntricas'] },
  { id: 'm05', number: '05', title: 'Luz y materiales', blurb: 'Lambert, Phong, Fresnel, color lineal, tone mapping y PBR.', stack: 'three.js · ShaderMaterial', planned: ['Cómo interactúa la luz', 'Lambert', 'Phong y Blinn-Phong', 'Atenuación', 'Reflexión y refracción', 'Fresnel', 'Lineal vs sRGB', 'Corrección gamma', 'HDR y tone mapping', 'PBR', 'BRDF'] },
  { id: 'm06', number: '06', title: 'Texturas y sampling', blurb: 'Téxeles, filtrado, mipmaps, normal maps y aliasing.', stack: 'three.js', planned: ['Píxeles vs téxeles', 'UV mapping', 'Sampling', 'Filtrado', 'Mipmapping', 'Wrapping', 'Canales y formatos', 'Texturas float', 'Normal mapping', 'Bump y displacement', 'Cube maps', 'Aliasing'] },
  { id: 'm07', number: '07', title: 'Render targets y post', blurb: 'Framebuffers, pasadas múltiples, depth, blending y post-procesado propio.', stack: 'three.js sin EffectComposer', planned: ['Color, depth y stencil', 'Framebuffers', 'Render targets', 'Render-to-texture', 'Múltiples pasadas', 'Linealizar depth', 'Alpha compositing', 'Modos de blending', 'Fullscreen triangle', 'Post-procesado', 'Kernels de convolución', 'Antialiasing'] },
  { id: 'm08', number: '08', title: 'Simulación y performance', blurb: 'Integradores, timestep fijo, partículas en GPU y cómo medir.', stack: 'three.js · Studio', planned: ['Posición, velocidad, aceleración', 'Fuerzas y masa', 'Delta time', 'Euler y Verlet', 'Timestep fijo vs variable', 'Feedback loops', 'Partículas en CPU', 'Datos en la GPU', 'Ciclo del frame', 'Cuellos de botella', 'Draw calls y overdraw', 'Memoria', 'Profiling'] },
]
