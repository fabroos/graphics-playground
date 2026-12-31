/**
 * El reproductor de la explicación narrada en un navegador real, sobre la demo de 01.01: abre,
 * maneja la demo, marca puntos, se controla con mouse y teclado, se pausa si tocás la demo y al
 * terminar queda guardado como "vista".
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'
import { act, useMemo } from 'react'
import { findLesson } from '@/lessons/registry'
import { WALKTHROUGHS } from '@/lessons/walkthroughs'
import { useLessonEngine } from '@/components/lesson/useLessonEngine'
import { useWalkthrough } from '@/components/lesson/useWalkthrough'
import { Walkthrough } from '@/components/lesson/Walkthrough'
import { GuideContext } from '@/components/viz/guide-context'
import { store } from '@/lib/progress'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const ID = 'm01.01'
const { lesson } = findLesson(ID)!
const script = WALKTHROUGHS[ID]

/** Lo mismo que arma LessonView, sin el resto de la página. */
function Harness() {
  const engine = useLessonEngine(lesson)
  const w = useWalkthrough(lesson, script, engine)
  const ctx = useMemo(() => ({ ...w.highlight, reduced: w.reduced }), [w.highlight, w.reduced])
  const { Demo, Panel } = lesson
  const props = { state: engine.state, set: engine.set, mode: engine.mode, challenge: engine.challenge, step: engine.step }
  return (
    <div style={{ width: 1000 }}>
      <Walkthrough player={w} watched={!!store.get().progress[ID]?.watched} />
      <GuideContext.Provider value={ctx}>
        <div data-demo="">
          <Demo {...props} />
        </div>
        {Panel && <Panel {...props} />}
      </GuideContext.Provider>
      <button type="button" data-touch="" onClick={() => engine.set({ k: 2 })}>tocar la demo</button>
      <output data-mode="">{engine.mode}</output>
    </div>
  )
}

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  store.resetAll()
})

function mount() {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  act(() => root!.render(<Harness />))
  return host
}
const $ = <T extends Element = HTMLElement>(sel: string) => host!.querySelector<T & HTMLElement>(sel)
const button = (name: string | RegExp) =>
  [...host!.querySelectorAll('button')].find((b) => (typeof name === 'string' ? b.getAttribute('aria-label') === name || b.textContent?.trim() === name : name.test(b.getAttribute('aria-label') ?? b.textContent ?? '')))!
const click = (el: HTMLElement) => act(() => el.click())
const key = (el: HTMLElement, k: string) => act(() => void el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })))
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))
const subtitle = () => $('[data-subtitle]')?.textContent ?? ''

describe('explicación narrada (01.01)', () => {
  it('arranca con "▶ Explicación" y maneja la demo de la lección', async () => {
    mount()
    expect($('[role=region]')).toBeNull()
    click(button(/^Explicación/))
    expect($('[role=region]')?.dataset.walkthrough).toBe('playing')
    expect($('[data-mode]')!.textContent).toBe('guide')
    expect(script.steps[0].say.startsWith(subtitle().trim().slice(0, 20))).toBe(true)
    // el foco pasa al botón de pausa
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Pausa')
  })

  it('anterior / siguiente: la demo y los resaltados siguen al paso', async () => {
    mount()
    click(button(/^Explicación/))
    click(button('Pausa'))
    for (let i = 0; i < 3; i++) click(button('Paso siguiente'))
    expect($('[role=region]')!.textContent).toContain('paso 4 de 8')
    // el paso 4 marca b con un anillo (hasta "Ponés")
    expect($('[data-demo] [data-guide-spots]')).not.toBeNull()
    expect(subtitle()).toMatch(/^Sumar es encadenar/)
    click(button('Paso anterior'))
    expect($('[role=region]')!.textContent).toContain('paso 3 de 8')
    // el paso 3 arranca con lo que dejó el 2: las componentes de a a la vista
    expect($('[data-demo]')!.textContent).toContain('x = 2')
    expect($('[data-demo] [data-guide-spots]')).toBeNull()
    click(button('Paso 8 de 8'))
    expect($('[role=region]')!.textContent).toContain('paso 8 de 8')
  })

  it('teclado: ← → cambian de paso, M silencia, espacio pausa, Esc cierra', async () => {
    mount()
    click(button(/^Explicación/))
    const region = $('[role=region]')!
    key(region, 'ArrowRight')
    expect(region.textContent).toContain('paso 2 de 8')
    key(region, 'ArrowLeft')
    expect(region.textContent).toContain('paso 1 de 8')
    key(region, 'm')
    expect(button('Activar la voz').getAttribute('aria-pressed')).toBe('true')
    expect(store.get().prefs['guide.muted']).toBe(true)
    expect(region.textContent).toContain('solo subtítulos')
    key($('[data-subtitle]')!, ' ')
    expect($('[role=region]')!.dataset.walkthrough).toBe('paused')
    key(region, 'Escape')
    expect($('[role=region]')).toBeNull()
    expect($('[data-mode]')!.textContent).toBe('free')
    expect(button(/Explicación|Seguir la explicación/)).toBeTruthy()
  })

  it('velocidad 1× / 1,25× / 1,5× (se guarda)', () => {
    mount()
    click(button(/^Explicación/))
    expect(button('Velocidad 1×').getAttribute('aria-pressed')).toBe('true')
    click(button('Velocidad 1,5×'))
    expect(button('Velocidad 1,5×').getAttribute('aria-pressed')).toBe('true')
    expect(store.get().prefs['guide.rate']).toBe(1.5)
  })

  it('el reloj avanza y las acciones llegan a la demo (silenciado: solo subtítulos)', async () => {
    store.setPref('guide.muted', true)
    mount()
    click(button(/^Explicación/))
    click(button('Paso 2 de 8')) // "Cada número es un componente…": muestra las componentes en "componente"
    expect($('[data-demo]')!.textContent).not.toContain('x = 2')
    // "componente" se dice a ~1.3 s del inicio del paso
    for (let i = 0; i < 30 && !$('[data-demo]')!.textContent!.includes('x = 2'); i++) await wait(100)
    expect($('[data-demo]')!.textContent).toContain('x = 2')
    expect($('[data-guide-focus]')?.dataset.section).toBe('Vectores')
    // las palabras dichas se marcan en el subtítulo
    expect($('[data-subtitle] .text-white')).not.toBeNull()
  })

  it('si tocás la demo, la explicación se pausa', async () => {
    mount()
    click(button(/^Explicación/))
    click($('[data-touch]')!)
    expect($('[role=region]')!.dataset.walkthrough).toBe('paused')
    expect($('[role=region]')!.textContent).toContain('tocaste la demo')
    click(button('Reproducir'))
    expect($('[role=region]')!.dataset.walkthrough).toBe('playing')
  })

  it('al terminar queda como vista en el progreso, y se puede repetir', async () => {
    store.setPref('guide.muted', true)
    store.setPref('guide.rate', 1.5)
    mount()
    click(button(/^Explicación/))
    click(button('Paso 8 de 8'))
    const last = script.steps.length - 1
    expect(last).toBe(7)
    for (let i = 0; i < 40 && $('[role=region]')!.dataset.walkthrough !== 'ended'; i++) await wait(250)
    expect($('[role=region]')!.dataset.walkthrough).toBe('ended')
    expect(store.get().progress[ID]?.watched).toBe(true)
    expect($('[data-mode]')!.textContent).toBe('free')
    expect($('[data-demo]')!.querySelector('[data-guide-spots]')).toBeNull()
    click(button('Repetir'))
    expect($('[role=region]')!.textContent).toContain('paso 1 de 8')
  }, 20000)
})
