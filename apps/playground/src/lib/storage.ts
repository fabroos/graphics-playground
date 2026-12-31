/**
 * Capa de persistencia: un solo objeto tipado y versionado en localStorage.
 *
 * - **Versión y migraciones**: `v` dice qué forma tienen los datos. Lo viejo se migra paso a paso
 *   (`MIGRATIONS`); algo de una versión desconocida (más nueva) o JSON roto se respalda en
 *   `BACKUP_KEY` y se arranca de cero, sin romper la app.
 * - **Validación**: cada parte se revisa por separado; una entrada inválida se descarta sin tirar
 *   el resto.
 * - **Escrituras con debounce**: los cambios se aplican en memoria al instante y se escriben al
 *   rato (y al ocultar o cerrar la página).
 * - **Sin storage o lleno**: si `localStorage` no existe o tira (modo privado, cookies
 *   bloqueadas), todo sigue funcionando en memoria. Si se llena, primero se tiran las sesiones de
 *   demo más viejas (el progreso es lo último que se pierde).
 *
 * No depende de React ni de `window`: el backend se inyecta, así se prueba en Node.
 */

export const STORAGE_KEY = 'pg.store'
export const BACKUP_KEY = 'pg.store.backup'
/** Donde vivía el progreso antes de esta capa (versión 1). */
export const LEGACY_KEY = 'pg.progress.v1'
export const SCHEMA_VERSION = 2

/* ---------------- Forma de los datos (versión 2) ---------------- */

export interface LessonProgress {
  /** id de pregunta → opción elegida y si fue correcta */
  q: Record<string, { pick: string; ok: boolean }>
  /** id de desafío → completado */
  c: Record<string, true>
  /** vio el modo play completo */
  played?: true
  /** escuchó la explicación narrada hasta el final */
  watched?: true
  visited?: true
  /**
   * Juego de la lección: id de nivel → mejores estrellas (1 a 3). Campo opcional agregado sin
   * cambiar `SCHEMA_VERSION`: lo viejo no lo tiene y sigue siendo válido.
   */
  g?: Record<string, GameStars>
}
export type GameStars = 1 | 2 | 3
export type Progress = Record<string, LessonProgress>

export type SessionMode = 'free' | 'play' | 'challenge'
/** Valores de la demo: lo mismo que el estado de una lección (objeto plano). */
export type DemoState = Record<string, unknown>

/** Dónde quedó el usuario dentro de una lección. */
export interface LessonSession {
  /** Firma del estado inicial de la lección: si la lección cambia, la sesión vieja se ignora. */
  sig: string
  state: DemoState
  mode: SessionMode
  /** Tiempo del modo play (en segundos). */
  t: number
  challenge: { id: string; hints: number; shown: boolean } | null
  at: number
}

/** Preferencias de interfaz (por ejemplo, velocidad y silencio de la explicación narrada). */
export type Prefs = Record<string, string | number | boolean>

export interface StoreData {
  v: typeof SCHEMA_VERSION
  progress: Progress
  sessions: Record<string, LessonSession>
  last: { lessonId: string; at: number } | null
  prefs: Prefs
}

export type StorageStatus = 'ok' | 'unavailable' | 'full'
export type LoadResult = 'empty' | 'ok' | 'migrated' | 'corrupt' | 'version'

export const emptyData = (): StoreData => ({ v: SCHEMA_VERSION, progress: {}, sessions: {}, last: null, prefs: {} })

/* ---------------- Validación ---------------- */

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

function cleanProgress(x: unknown): Progress {
  const out: Progress = {}
  if (!isObj(x)) return out
  for (const [id, p] of Object.entries(x)) {
    if (!isObj(p)) continue
    const q: LessonProgress['q'] = {}
    if (isObj(p.q))
      for (const [qid, a] of Object.entries(p.q)) if (isObj(a) && typeof a.pick === 'string' && typeof a.ok === 'boolean') q[qid] = { pick: a.pick, ok: a.ok }
    const c: LessonProgress['c'] = {}
    if (isObj(p.c)) for (const [cid, v] of Object.entries(p.c)) if (v === true) c[cid] = true
    out[id] = { q, c, ...(p.played === true ? { played: true } : {}), ...(p.watched === true ? { watched: true } : {}), ...(p.visited === true ? { visited: true } : {}) }
  }
  return out
}

function cleanSessions(x: unknown): Record<string, LessonSession> {
  const out: Record<string, LessonSession> = {}
  if (!isObj(x)) return out
  for (const [id, s] of Object.entries(x)) {
    if (!isObj(s) || typeof s.sig !== 'string' || !isObj(s.state) || !isNum(s.t) || !isNum(s.at)) continue
    if (s.mode !== 'free' && s.mode !== 'play' && s.mode !== 'challenge') continue
    let challenge: LessonSession['challenge'] = null
    if (s.challenge !== null && s.challenge !== undefined) {
      const c = s.challenge
      if (!isObj(c) || typeof c.id !== 'string' || !isNum(c.hints) || typeof c.shown !== 'boolean') continue
      challenge = { id: c.id, hints: Math.max(0, Math.floor(c.hints)), shown: c.shown }
    }
    out[id] = { sig: s.sig, state: s.state, mode: s.mode, t: Math.max(0, s.t), challenge, at: s.at }
  }
  return out
}

/** Las estrellas de los juegos (`g`): solo valores de 1 a 3; si no queda ninguna, el campo no va. */
function addStars(out: Progress, x: unknown): Progress {
  if (!isObj(x)) return out
  for (const [id, p] of Object.entries(x)) {
    if (!out[id] || !isObj(p) || !isObj(p.g)) continue
    const g: Record<string, GameStars> = {}
    for (const [lid, v] of Object.entries(p.g)) if (v === 1 || v === 2 || v === 3) g[lid] = v
    if (Object.keys(g).length) out[id].g = g
  }
  return out
}

function cleanPrefs(x: unknown): Prefs {
  const out: Prefs = {}
  if (!isObj(x)) return out
  for (const [k, v] of Object.entries(x)) if (typeof v === 'string' || typeof v === 'boolean' || isNum(v)) out[k] = v
  return out
}

function cleanData(x: Record<string, unknown>): StoreData {
  const last = isObj(x.last) && typeof x.last.lessonId === 'string' && isNum(x.last.at) ? { lessonId: x.last.lessonId, at: x.last.at } : null
  return { v: SCHEMA_VERSION, progress: addStars(cleanProgress(x.progress), x.progress), sessions: cleanSessions(x.sessions), last, prefs: cleanPrefs(x.prefs) }
}

/* ---------------- Migraciones ---------------- */

/** MIGRATIONS[n] lleva datos de la versión n a la n + 1. */
const MIGRATIONS: Record<number, (d: Record<string, unknown>) => Record<string, unknown>> = {
  // v1: solo progreso (lo que guardaba `pg.progress.v1`).
  1: (d) => ({ v: 2, progress: d.progress, sessions: {}, last: null, prefs: {} }),
}

/**
 * Lee lo guardado: JSON → versión → migraciones → validación. Nunca tira.
 * `legacy` es el contenido de `LEGACY_KEY` (se usa solo si no hay nada en `STORAGE_KEY`).
 */
export function parseData(raw: string | null, legacy: string | null = null): { data: StoreData; result: LoadResult } {
  if (raw === null) {
    if (legacy === null) return { data: emptyData(), result: 'empty' }
    try {
      const old = JSON.parse(legacy) as unknown
      if (!isObj(old)) return { data: emptyData(), result: 'corrupt' }
      return { data: migrate({ v: 1, progress: old }), result: 'migrated' }
    } catch {
      return { data: emptyData(), result: 'corrupt' }
    }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { data: emptyData(), result: 'corrupt' }
  }
  if (!isObj(parsed) || !isNum(parsed.v) || !Number.isInteger(parsed.v) || parsed.v < 1) return { data: emptyData(), result: 'corrupt' }
  if (parsed.v > SCHEMA_VERSION) return { data: emptyData(), result: 'version' }
  if (parsed.v === SCHEMA_VERSION) return { data: cleanData(parsed), result: 'ok' }
  return { data: migrate(parsed), result: 'migrated' }
}

function migrate(d: Record<string, unknown>): StoreData {
  let cur = d
  while (isNum(cur.v) && cur.v < SCHEMA_VERSION) {
    const step = MIGRATIONS[cur.v]
    if (!step) return emptyData()
    cur = step(cur)
  }
  return cleanData(cur)
}

/* ---------------- El store ---------------- */

/** Lo mínimo de `Storage` que se usa (así un test puede pasar un mapa). */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface StoreOptions {
  /** Devuelve el backend, o null si no hay (servidor). Puede tirar (storage bloqueado). */
  storage: () => StorageLike | null
  debounceMs?: number
  now?: () => number
  /** Cuántas sesiones de demo se guardan como máximo (las más viejas se tiran). */
  maxSessions?: number
}

const isQuota = (e: unknown) =>
  e instanceof Error && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || (e as { code?: number }).code === 22 || (e as { code?: number }).code === 1014)

export function createStore(opts: StoreOptions) {
  const debounceMs = opts.debounceMs ?? 400
  const now = opts.now ?? Date.now
  const maxSessions = opts.maxSessions ?? 60
  let data: StoreData | null = null
  let status: StorageStatus = 'ok'
  let lastLoad: LoadResult = 'empty'
  let timer: ReturnType<typeof setTimeout> | null = null
  let dirty = false
  const listeners = new Set<() => void>()

  const backend = (): StorageLike | null => {
    try {
      return opts.storage()
    } catch {
      status = 'unavailable'
      return null
    }
  }

  function load(): StoreData {
    const s = backend()
    if (!s) return emptyData()
    let raw: string | null = null
    let legacy: string | null = null
    try {
      raw = s.getItem(STORAGE_KEY)
      if (raw === null) legacy = s.getItem(LEGACY_KEY)
    } catch {
      status = 'unavailable'
      return emptyData()
    }
    const { data: d, result } = parseData(raw, legacy)
    lastLoad = result
    try {
      if ((result === 'corrupt' || result === 'version') && raw !== null) s.setItem(BACKUP_KEY, raw)
      if (result === 'migrated' && legacy !== null) {
        s.setItem(STORAGE_KEY, JSON.stringify(d))
        s.removeItem(LEGACY_KEY)
      }
    } catch {
      /* no se pudo respaldar o migrar en disco: los datos igual quedan en memoria */
    }
    return d
  }

  const get = (): StoreData => (data ??= load())

  const emit = () => listeners.forEach((l) => l())

  /** Las sesiones más recientes primero, hasta `n`. */
  const keepSessions = (d: StoreData, n: number): StoreData => {
    const entries = Object.entries(d.sessions).sort((a, b) => b[1].at - a[1].at).slice(0, n)
    return { ...d, sessions: Object.fromEntries(entries) }
  }

  function flush() {
    if (timer) clearTimeout(timer)
    timer = null
    if (!dirty || !data) return
    const s = backend()
    if (!s) return
    const attempts = [data, keepSessions(data, 3), keepSessions(data, 0)]
    for (const [i, d] of attempts.entries()) {
      try {
        s.setItem(STORAGE_KEY, JSON.stringify(d))
        if (i > 0) data = d // se tiraron sesiones para que entre
        dirty = false
        if (status !== 'ok') {
          status = 'ok'
          emit()
        }
        return
      } catch (e) {
        if (!isQuota(e)) {
          status = 'unavailable'
          emit()
          return
        }
      }
    }
    status = 'full'
    emit()
  }

  function schedule() {
    dirty = true
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, debounceMs)
  }

  /**
   * Cambia los datos. `silent`: no avisa a los suscriptores (para lo que cambia muy seguido y no
   * se dibuja en ningún lado, como la sesión de la demo).
   */
  function update(fn: (d: StoreData) => StoreData, { silent = false } = {}) {
    const next = fn(get())
    if (next === data) return
    data = Object.keys(next.sessions).length > maxSessions ? keepSessions(next, maxSessions) : next
    schedule()
    if (!silent) emit()
  }

  return {
    get,
    status: () => (get(), status),
    lastLoad: () => (get(), lastLoad),
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    update,
    flush,
    /** Vuelve a leer del backend (por ejemplo, si otra pestaña escribió). */
    reload() {
      if (timer) clearTimeout(timer)
      timer = null
      dirty = false
      data = load()
      emit()
    },
    setSession(lessonId: string, session: Omit<LessonSession, 'at'> | null) {
      update(
        (d) => {
          if (!session) {
            if (!(lessonId in d.sessions)) return d
            const { [lessonId]: _, ...rest } = d.sessions
            return { ...d, sessions: rest }
          }
          return { ...d, sessions: { ...d.sessions, [lessonId]: { ...session, at: now() } } }
        },
        { silent: true },
      )
    },
    visit(lessonId: string) {
      update((d) => {
        const p = d.progress[lessonId] ?? { q: {}, c: {} }
        return { ...d, last: { lessonId, at: now() }, progress: p.visited ? d.progress : { ...d.progress, [lessonId]: { ...p, visited: true } } }
      })
    },
    updateProgress(lessonId: string, fn: (p: LessonProgress) => LessonProgress) {
      update((d) => {
        const cur = d.progress[lessonId] ?? { q: {}, c: {} }
        const next = fn(cur)
        return next === cur ? d : { ...d, progress: { ...d.progress, [lessonId]: next } }
      })
    },
    setPref(key: string, value: string | number | boolean) {
      update((d) => ({ ...d, prefs: { ...d.prefs, [key]: value } }))
    },
    /** Borra el progreso y la sesión de una lección. */
    resetLesson(lessonId: string) {
      update((d) => {
        const { [lessonId]: _p, ...progress } = d.progress
        const { [lessonId]: _s, ...sessions } = d.sessions
        return { ...d, progress, sessions }
      })
      flush()
    },
    /** Borra todo (y lo escribe ya, sin esperar el debounce). */
    resetAll() {
      data = emptyData()
      dirty = true
      flush()
      try {
        backend()?.removeItem(BACKUP_KEY)
      } catch {
        /* nada */
      }
      emit()
    },
  }
}
export type Store = ReturnType<typeof createStore>

/* ---------------- Estado de la demo ---------------- */

/** ¿b tiene la misma forma que a? (mismos tipos; arrays con elementos de la forma del primero de a) */
function sameShape(a: unknown, b: unknown): boolean {
  if (typeof a === 'number') return isNum(b)
  if (typeof a === 'string' || typeof a === 'boolean') return typeof b === typeof a
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return false
    if (a.length === 0) return b.every((x) => isNum(x))
    return b.every((x) => sameShape(a[0], x))
  }
  if (isObj(a)) return isObj(b) && Object.keys(a).every((k) => sameShape(a[k], b[k]))
  return a === b
}

/**
 * El estado guardado, mezclado sobre el inicial de la lección: solo se toman las claves que la
 * lección conoce y que tienen la misma forma. Así un dato viejo o raro no rompe la demo.
 */
export function restoreState<S extends DemoState>(initial: S, saved: DemoState): S {
  const out: DemoState = { ...initial }
  for (const k of Object.keys(initial)) if (k in saved && sameShape(initial[k], saved[k])) out[k] = saved[k]
  return out as S
}

/** Firma del estado inicial de una lección (si la lección cambia, cambia la firma). */
export function stateSignature(initial: DemoState): string {
  const s = JSON.stringify(initial, (_k, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v))
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}
