/** Rutas de lecciones (sin JSX, para server components): módulo + slug → id. Un test valida que coincida con el registry. */
export const ROUTES: Array<{ id: string; module: string; slug: string; title: string }> = [
  { id: 'm01.01', module: 'm01', slug: 'vectores', title: 'Escalares, vectores y matrices' },
  { id: 'm01.02', module: 'm01', slug: 'magnitud-y-normalizacion', title: 'Magnitud y normalización' },
  { id: 'm01.03', module: 'm01', slug: 'producto-punto', title: 'Producto punto' },
  { id: 'm01.04', module: 'm01', slug: 'producto-cruz', title: 'Producto cruz' },
  { id: 'm01.05', module: 'm01', slug: 'distancia-direccion-angulos', title: 'Distancia, dirección y ángulos' },
  { id: 'm01.06', module: 'm01', slug: 'trigonometria', title: 'Trigonometría: sin, cos, tan y radianes' },
  { id: 'm01.07', module: 'm01', slug: 'lerp', title: 'Interpolación lineal (lerp)' },
  { id: 'm01.08', module: 'm01', slug: 'inverse-lerp-remap-clamp', title: 'Inverse lerp, remap y clamp' },
  { id: 'm01.09', module: 'm01', slug: 'funciones-no-lineales', title: 'Funciones lineales y no lineales' },
  { id: 'm01.10', module: 'm01', slug: 'matrices-como-transformaciones', title: 'Matrices como transformaciones' },
  { id: 'm01.11', module: 'm01', slug: 'componer-transformaciones', title: 'Componer transformaciones: el orden importa' },
  { id: 'm01.12', module: 'm01', slug: 'cambio-de-base', title: 'Cambio de base' },
  { id: 'm01.13', module: 'm01', slug: 'euler-y-cuaterniones', title: 'Ángulos de Euler y cuaterniones' },
  { id: 'm01.14', module: 'm01', slug: 'derivadas-y-gradientes', title: 'Derivadas y gradientes' },
]
