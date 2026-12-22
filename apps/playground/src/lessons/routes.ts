/** Rutas de lecciones (sin JSX, para server components): módulo + slug → id. Se valida en tests contra el registry. */
export const ROUTES: Array<{ id: string; module: string; slug: string; title: string }> = [
  { id: 'm01.03', module: 'm01', slug: 'producto-punto', title: 'Producto punto' },
]
