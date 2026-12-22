// import.meta.glob lo resuelve Vite al transformar el test (no hace falta vite/client entero).
interface ImportMeta {
  glob<T>(pattern: string, options: { eager: true }): Record<string, T>
}
