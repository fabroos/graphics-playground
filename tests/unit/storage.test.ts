import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BACKUP_KEY,
  LEGACY_KEY,
  SCHEMA_VERSION,
  STORAGE_KEY,
  createStore,
  emptyData,
  parseData,
  restoreState,
  stateSignature,
  type LessonSession,
  type StorageLike,
} from '@/lib/storage'

/** localStorage de mentira: un Map, con cupo opcional en caracteres. */
function fakeStorage(init: Record<string, string> = {}, quota = Infinity) {
  const map = new Map(Object.entries(init))
  const calls = { set: 0 }
  const used = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0)
  const s: StorageLike & { map: Map<string, string>; calls: typeof calls } = {
    map,
    calls,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      calls.set++
      const prev = map.get(k)
      map.set(k, v)
      if (used() > quota) {
        if (prev === undefined) map.delete(k)
        else map.set(k, prev)
        throw new DOMException('cupo lleno', 'QuotaExceededError')
      }
    },
    removeItem: (k) => void map.delete(k),
  }
  return s
}

const session = (at: number, extra: Partial<LessonSession> = {}): Omit<LessonSession, 'at'> & { at?: number } => ({
  sig: 'abc',
  state: { x: at, pad: 'x'.repeat(200) },
  mode: 'free',
  t: 0,
  challenge: null,
  ...extra,
})

describe('parseData: versiones y datos rotos', () => {
  it('vacío → datos vacíos', () => {
    expect(parseData(null)).toEqual({ data: emptyData(), result: 'empty' })
  })

  it('la versión actual se lee tal cual', () => {
    const d = { ...emptyData(), progress: { a: { q: { q1: { pick: 'b', ok: true } }, c: { c1: true }, visited: true } }, last: { lessonId: 'a', at: 5 } }
    const r = parseData(JSON.stringify(d))
    expect(r.result).toBe('ok')
    expect(r.data).toEqual(d)
  })

  it('guarda "vio la explicación narrada" y las preferencias del reproductor (y descarta valores raros)', () => {
    const d = { ...emptyData(), progress: { a: { q: {}, c: {}, watched: true as const } }, prefs: { 'guide.rate': 1.25, 'guide.muted': true } }
    expect(parseData(JSON.stringify(d)).data).toEqual(d)
    const raro = { ...d, progress: { a: { q: {}, c: {}, watched: 'sí' } }, prefs: { 'guide.rate': { x: 1 } } }
    expect(parseData(JSON.stringify(raro)).data.progress.a).toEqual({ q: {}, c: {} })
    expect(parseData(JSON.stringify(raro)).data.prefs).toEqual({})
  })

  it('migra el progreso de la versión 1 (clave vieja)', () => {
    const v1 = { 'm01-x': { q: { q1: { pick: 'a', ok: true } }, c: { c1: true }, played: true } }
    const r = parseData(null, JSON.stringify(v1))
    expect(r.result).toBe('migrated')
    expect(r.data.v).toBe(SCHEMA_VERSION)
    expect(r.data.progress).toEqual(v1)
    expect(r.data.sessions).toEqual({})
  })

  it('migra un objeto guardado con v: 1', () => {
    const r = parseData(JSON.stringify({ v: 1, progress: { a: { q: {}, c: { c2: true } } } }))
    expect(r.result).toBe('migrated')
    expect(r.data.progress.a.c).toEqual({ c2: true })
  })

  it('una versión más nueva que la conocida arranca de cero', () => {
    const r = parseData(JSON.stringify({ v: SCHEMA_VERSION + 1, progress: { a: { q: {}, c: { c1: true } } } }))
    expect(r.result).toBe('version')
    expect(r.data).toEqual(emptyData())
  })

  it.each([['{no es json'], ['"texto"'], ['[1,2]'], ['null'], ['{"v":"2"}'], ['{"v":0}'], ['{"v":1.5}']])('JSON roto o sin versión válida (%s) → vacío', (raw) => {
    const r = parseData(raw)
    expect(r.result).toBe('corrupt')
    expect(r.data).toEqual(emptyData())
  })

  it('descarta solo las entradas inválidas', () => {
    const raw = {
      v: SCHEMA_VERSION,
      progress: {
        ok: { q: { q1: { pick: 'a', ok: true }, roto: { pick: 3, ok: true } }, c: { c1: true, c2: 'sí' } },
        mal: 'no soy un objeto',
      },
      sessions: {
        bien: { sig: 's', state: { a: 1 }, mode: 'challenge', t: 0, challenge: { id: 'c1', hints: 2, shown: false }, at: 1 },
        modoRaro: { sig: 's', state: {}, mode: 'turbo', t: 0, challenge: null, at: 1 },
        sinEstado: { sig: 's', mode: 'free', t: 0, challenge: null, at: 1 },
        desafioRoto: { sig: 's', state: {}, mode: 'challenge', t: 0, challenge: { id: 4 }, at: 1 },
      },
      last: { lessonId: 7 },
      prefs: { tema: 'claro', n: 2, malo: { x: 1 } },
    }
    const { data, result } = parseData(JSON.stringify(raw))
    expect(result).toBe('ok')
    expect(data.progress).toEqual({ ok: { q: { q1: { pick: 'a', ok: true } }, c: { c1: true } } })
    expect(Object.keys(data.sessions)).toEqual(['bien'])
    expect(data.last).toBeNull()
    expect(data.prefs).toEqual({ tema: 'claro', n: 2 })
  })
})

describe('estrellas de los juegos (campo g, sin cambiar la versión)', () => {
  it('guarda solo estrellas válidas (1 a 3) y no agrega g si no hay', () => {
    const raw = { v: SCHEMA_VERSION, progress: { a: { q: {}, c: {}, g: { l1: 3, l2: 0, l3: 4, l4: '2', l5: 1 } }, b: { q: {}, c: {} } }, sessions: {}, last: null, prefs: {} }
    const { data, result } = parseData(JSON.stringify(raw))
    expect(result).toBe('ok')
    expect(data.progress.a.g).toEqual({ l1: 3, l5: 1 })
    expect('g' in data.progress.b).toBe(false)
  })
  it('lo guardado antes de los juegos se sigue leyendo igual', () => {
    const raw = { v: SCHEMA_VERSION, progress: { a: { q: { q1: { pick: 'x', ok: true } }, c: {} } }, sessions: {}, last: null, prefs: {} }
    expect(parseData(JSON.stringify(raw)).data.progress).toEqual(raw.progress)
  })
  it('la mejor marca no baja', () => {
    const store = createStore({ storage: () => fakeStorage(), debounceMs: 0 })
    const save = (n: 1 | 2 | 3) => store.updateProgress('x', (p) => ((p.g?.l1 ?? 0) >= n ? p : { ...p, g: { ...p.g, l1: n } }))
    save(2)
    save(1)
    expect(store.get().progress.x.g).toEqual({ l1: 2 })
    save(3)
    expect(store.get().progress.x.g).toEqual({ l1: 3 })
  })
})

describe('createStore', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('lee lo guardado y migra la clave vieja (y la borra)', () => {
    const s = fakeStorage({ [LEGACY_KEY]: JSON.stringify({ a: { q: {}, c: { c1: true } } }) })
    const store = createStore({ storage: () => s })
    expect(store.get().progress.a.c.c1).toBe(true)
    expect(store.lastLoad()).toBe('migrated')
    expect(s.map.has(LEGACY_KEY)).toBe(false)
    expect(JSON.parse(s.map.get(STORAGE_KEY)!).v).toBe(SCHEMA_VERSION)
  })

  it('JSON roto: no tira, arranca vacío y respalda lo que había', () => {
    const s = fakeStorage({ [STORAGE_KEY]: '{"v":2,"progress":' })
    const store = createStore({ storage: () => s })
    expect(store.get()).toEqual(emptyData())
    expect(store.lastLoad()).toBe('corrupt')
    expect(s.map.get(BACKUP_KEY)).toBe('{"v":2,"progress":')
  })

  it('versión futura: respalda y arranca vacío; la próxima escritura usa la versión actual', () => {
    const future = JSON.stringify({ v: 99, algo: 1 })
    const s = fakeStorage({ [STORAGE_KEY]: future })
    const store = createStore({ storage: () => s, debounceMs: 10 })
    expect(store.lastLoad()).toBe('version')
    expect(s.map.get(BACKUP_KEY)).toBe(future)
    store.visit('a')
    vi.advanceTimersByTime(10)
    expect(JSON.parse(s.map.get(STORAGE_KEY)!).v).toBe(SCHEMA_VERSION)
  })

  it('las escrituras se agrupan (debounce): muchas actualizaciones, un solo setItem', () => {
    const s = fakeStorage()
    const store = createStore({ storage: () => s, debounceMs: 300 })
    store.get()
    for (let i = 0; i < 50; i++) store.setSession('a', session(i))
    store.visit('a')
    expect(s.calls.set).toBe(0)
    vi.advanceTimersByTime(299)
    expect(s.calls.set).toBe(0)
    vi.advanceTimersByTime(1)
    expect(s.calls.set).toBe(1)
    const saved = JSON.parse(s.map.get(STORAGE_KEY)!)
    expect(saved.sessions.a.state.x).toBe(49)
    expect(saved.last.lessonId).toBe('a')
  })

  it('flush escribe ya lo pendiente (al ocultar la página)', () => {
    const s = fakeStorage()
    const store = createStore({ storage: () => s, debounceMs: 1000 })
    store.visit('a')
    store.flush()
    expect(s.calls.set).toBe(1)
    vi.advanceTimersByTime(2000)
    expect(s.calls.set).toBe(1)
  })

  it('las sesiones avisan en silencio; el progreso avisa a los suscriptores', () => {
    const store = createStore({ storage: () => fakeStorage() })
    const l = vi.fn()
    store.subscribe(l)
    store.setSession('a', session(1))
    expect(l).not.toHaveBeenCalled()
    store.updateProgress('a', (p) => ({ ...p, c: { c1: true } }))
    expect(l).toHaveBeenCalledTimes(1)
  })

  it('cupo lleno: tira las sesiones más viejas, guarda el progreso', () => {
    const s = fakeStorage({}, 1200)
    let now = 0
    const store = createStore({ storage: () => s, debounceMs: 10, now: () => ++now })
    store.updateProgress('a', (p) => ({ ...p, c: { c1: true } }))
    for (const id of ['s1', 's2', 's3', 's4', 's5', 's6']) store.setSession(id, session(1))
    vi.advanceTimersByTime(10)
    expect(store.status()).toBe('ok')
    const saved = JSON.parse(s.map.get(STORAGE_KEY)!)
    expect(saved.progress.a.c.c1).toBe(true)
    // entraron solo las 3 más nuevas
    expect(Object.keys(saved.sessions).sort()).toEqual(['s4', 's5', 's6'])
    expect(Object.keys(store.get().sessions).sort()).toEqual(['s4', 's5', 's6'])
  })

  it('cupo lleno aunque se tiren todas las sesiones: estado "full", sigue en memoria', () => {
    const s = fakeStorage({}, 40)
    const store = createStore({ storage: () => s, debounceMs: 10 })
    const l = vi.fn()
    store.subscribe(l)
    store.updateProgress('a', (p) => ({ ...p, c: { c1: true } }))
    expect(() => vi.advanceTimersByTime(10)).not.toThrow()
    expect(store.status()).toBe('full')
    expect(l).toHaveBeenCalledTimes(2) // el cambio y el aviso de "full"
    expect(store.get().progress.a.c.c1).toBe(true)
    expect(s.map.has(STORAGE_KEY)).toBe(false)
  })

  it('sin storage (el getter tira, como con cookies bloqueadas): funciona en memoria', () => {
    const store = createStore({
      storage: () => {
        throw new DOMException('denegado', 'SecurityError')
      },
      debounceMs: 10,
    })
    expect(store.get()).toEqual(emptyData())
    expect(store.status()).toBe('unavailable')
    store.visit('a')
    expect(() => vi.advanceTimersByTime(10)).not.toThrow()
    expect(store.get().last?.lessonId).toBe('a')
  })

  it('getItem que tira: estado "unavailable", sin romper', () => {
    const store = createStore({
      storage: () => ({
        getItem: () => {
          throw new Error('roto')
        },
        setItem: () => {},
        removeItem: () => {},
      }),
    })
    expect(store.get()).toEqual(emptyData())
    expect(store.status()).toBe('unavailable')
  })

  it('setItem que tira algo que no es de cupo: "unavailable"', () => {
    const store = createStore({
      storage: () => ({ getItem: () => null, setItem: () => { throw new Error('???') }, removeItem: () => {} }),
      debounceMs: 10,
    })
    store.visit('a')
    vi.advanceTimersByTime(10)
    expect(store.status()).toBe('unavailable')
  })

  it('sin backend (servidor): todo vacío y sin errores', () => {
    const store = createStore({ storage: () => null })
    store.visit('a')
    store.flush()
    expect(store.status()).toBe('ok')
    expect(store.get().last?.lessonId).toBe('a')
  })

  it('resetLesson borra el progreso y la sesión de una lección y escribe ya', () => {
    const s = fakeStorage()
    const store = createStore({ storage: () => s, debounceMs: 1000 })
    store.updateProgress('a', (p) => ({ ...p, c: { c1: true } }))
    store.updateProgress('b', (p) => ({ ...p, c: { c1: true } }))
    store.setSession('a', session(1))
    store.resetLesson('a')
    const saved = JSON.parse(s.map.get(STORAGE_KEY)!)
    expect(saved.progress.a).toBeUndefined()
    expect(saved.sessions.a).toBeUndefined()
    expect(saved.progress.b.c.c1).toBe(true)
  })

  it('resetAll borra todo, también el respaldo', () => {
    const s = fakeStorage({ [STORAGE_KEY]: '{roto', [BACKUP_KEY]: 'x' })
    const store = createStore({ storage: () => s })
    store.get()
    store.updateProgress('a', (p) => ({ ...p, c: { c1: true } }))
    store.resetAll()
    expect(JSON.parse(s.map.get(STORAGE_KEY)!)).toEqual(emptyData())
    expect(s.map.has(BACKUP_KEY)).toBe(false)
  })

  it('reload toma lo que escribió otra pestaña', () => {
    const s = fakeStorage()
    const store = createStore({ storage: () => s })
    store.get()
    s.map.set(STORAGE_KEY, JSON.stringify({ ...emptyData(), last: { lessonId: 'z', at: 1 } }))
    store.reload()
    expect(store.get().last?.lessonId).toBe('z')
  })
})

describe('restoreState', () => {
  const initial = { a: 1, mode: 'x', on: true, v: [0, 0], pts: [[0, 0]], list: [] as number[], nested: { k: 1 } }

  it('toma solo las claves conocidas con la misma forma', () => {
    const saved = { a: 5, mode: 'y', on: false, v: [1, 2, 3], pts: [[1, 2], [3, 4]], list: [7, 8], nested: { k: 3 }, extra: 9 }
    const { extra: _, ...known } = saved
    expect(restoreState(initial, saved)).toEqual(known)
  })

  it('ignora valores con otro tipo o forma (y NaN)', () => {
    const saved = { a: 'cinco', mode: 3, on: 'true', v: [1, 'dos'], pts: [1, 2], list: [{}], nested: { k: 'x' } }
    expect(restoreState(initial, saved)).toEqual(initial)
    expect(restoreState(initial, { a: Number.NaN }).a).toBe(1)
  })

  it('lo que falta queda como al principio', () => {
    expect(restoreState(initial, { a: 3 })).toEqual({ ...initial, a: 3 })
  })
})

describe('stateSignature', () => {
  it('cambia si cambia el estado inicial de la lección, no por ruido numérico', () => {
    expect(stateSignature({ a: 1, b: [0.1, 0.2] })).toBe(stateSignature({ a: 1, b: [0.1, 0.2 + 1e-12] }))
    expect(stateSignature({ a: 1 })).not.toBe(stateSignature({ a: 2 }))
    expect(stateSignature({ a: 1 })).not.toBe(stateSignature({ a: 1, b: 0 }))
  })
})
