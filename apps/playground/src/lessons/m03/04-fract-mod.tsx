'use client'
import { Handle, Plot2D, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { useState } from 'react'
import { fract, length, mix3, mod, smoothstep, step } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'
import { useTime } from '@/components/viz/frames'

type S = { tiles: number; radius: number; fract: boolean; circle: boolean; checker: boolean; brick: boolean; probe: number[]; focus: string }
const initial: S = { tiles: 4, radius: 0.3, fract: true, circle: true, checker: false, brick: false, probe: [0.42, 0.55], focus: '' }
const ASPECT = 1.5

/** Lo que calcula el shader en un píxel (gemelo). */
export function pixel(s: S, u: number, v: number, res: readonly [number, number]) {
  const st = [u * (res[0] / res[1]) * s.tiles, v * s.tiles]
  if (s.brick) st[0] += step(1, mod(st[1], 2)) * 0.5
  const cell = [Math.floor(st[0]), Math.floor(st[1])]
  const f = s.fract ? [fract(st[0]), fract(st[1])] : st
  let col = [f[0], f[1], 0]
  if (s.checker) {
    const k = mod(cell[0] + cell[1], 2)
    col = col.map((c) => c * (0.55 + 0.45 * k))
  }
  if (s.circle) col = mix3(col, [1, 1, 1], 1 - smoothstep(s.radius, s.radius + 0.02, length(f[0] - 0.5, f[1] - 0.5)))
  return { st, cell, f, col }
}

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
uniform float uTiles;
uniform float uRadius;

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 st = vUv * vec2(aspect, 1.0) * uTiles;  //@scale
${s.brick ? '  st.x += step(1.0, mod(st.y, 2.0)) * 0.5;  //@brick\n' : ''}${s.checker ? '  vec2 cell = floor(st);  //@checker\n' : ''}  vec2 f = ${s.fract ? 'fract(st)' : 'st'};  //@fract
  vec3 col = vec3(f, 0.0);  //@fract
${s.checker ? '  float k = mod(cell.x + cell.y, 2.0);  //@checker\n  col *= 0.55 + 0.45 * k;  //@checker\n' : ''}${s.circle ? '  float d = length(f - 0.5);  //@circle\n  col = mix(col, vec3(1.0), 1.0 - smoothstep(uRadius, uRadius + 0.02, d));  //@circle\n' : ''}  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uTiles: s.tiles, uRadius: s.radius }),
  twin: (s) => (u, v, res) => pixel(s, u, v, res).col,
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const { st } = pixel(s, s.probe[0], s.probe[1], [720, 480])
  const overlay = target ? null : (
    <Plot2D view={{ x: [0, 1], y: [0, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="fract y mod">
      <Text at={s.probe} dx={s.probe[0] > 0.6 ? -14 : 14} dy={-14} anchor={s.probe[0] > 0.6 ? 'end' : 'start'} color="#fff" halo="rgba(0,0,0,0.7)" size={12.5} weight={600}>
        st = ({fmt(st[0], 2)}, {fmt(st[1], 2)})
      </Text>
      <Handle at={s.probe} color="#18181b" r={8} onChange={(q) => set({ probe: [Math.max(0, Math.min(1, q[0])), Math.max(0, Math.min(1, q[1]))] })} />
    </Plot2D>
  )
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

function Panel({ state: s, set }: DemoProps<S>) {
  const { st, cell, f } = pixel(s, s.probe[0], s.probe[1], [720, 480])
  const v2 = (a: number[], d = 2) => `(${fmt(a[0], d)}, ${fmt(a[1], d)})`
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="En el píxel marcado">
        <div className="font-mono text-[12px] leading-6 text-zinc-700">
          <div>st = {v2(st)}</div>
          <div>floor(st) = {v2(cell, 0)} ← la celda</div>
          <div>fract(st) = {v2([fract(st[0]), fract(st[1])])} ← dónde, dentro de la celda</div>
          {s.checker && <div>mod(cell.x + cell.y, 2.0) = {fmt(mod(cell[0] + cell[1], 2), 0)}</div>}
          {!s.fract && <div className="text-zinc-400">(sin fract, f = st = {v2(f)})</div>}
        </div>
      </PanelSection>
      {s.checker && <PanelSection title="mod con negativos">
        <table className="w-full font-mono text-[12px] tabular-nums">
          <thead>
            <tr className="text-left text-[11px] text-zinc-400">
              <th className="font-normal">x</th>
              <th className="font-normal">mod(x, 2.0)</th>
              <th className="font-normal">x % 2 (JS)</th>
            </tr>
          </thead>
          <tbody className="text-zinc-700">
            {[-2.5, -1, -0.5, 0.5, 1, 2.5].map((x) => (
              <tr key={x} className={x < 0 ? 'font-semibold' : ''}>
                <td>{fmt(x, 1)}</td>
                <td>{fmt(mod(x, 2), 1)}</td>
                <td>{fmt(x % 2, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[12.5px] leading-snug text-zinc-500">GLSL: mod(x, y) = x − y·floor(x / y). Con y &gt; 0 nunca es negativo.</p>
      </PanelSection>}
      <PanelSection title="Controles">
        <Slider label="uTiles" value={s.tiles} min={1} max={10} step={1} format={(v) => fmt(v, Number.isInteger(v) ? 0 : 2)} onChange={(tiles) => set({ tiles, focus: 'scale' })} />
        <Slider label="uRadius" value={s.radius} min={0.05} max={0.6} step={0.01} onChange={(radius) => set({ radius, focus: 'circle' })} />
        <Toggle label="fract(st)" value={s.fract} onChange={(v) => set({ fract: v, focus: 'fract' })} />
        <Toggle label="Círculo por celda" value={s.circle} onChange={(circle) => set({ circle, focus: 'circle' })} />
        <Toggle label="Tablero: mod(cell.x + cell.y, 2)" value={s.checker} onChange={(checker) => set({ checker, focus: 'checker' })} />
        <Toggle label="Ladrillos: correr filas impares" value={s.brick} onChange={(brick) => set({ brick, focus: 'brick' })} />
      </PanelSection>
    </div>
  )
}

const diffTo = (t: Partial<S>) => (s: S) => stateDiff(shader, s, { ...initial, ...t })
const pixelChallenge = (id: string, goal: React.ReactNode, setup: Partial<S>, t: Partial<S>, hints: string[], solution: Partial<S>) => ({
  id,
  goal,
  setup,
  target: { state: t },
  score: (s: S) => 1 - diffTo(t)(s),
  solved: (s: S) => diffTo(t)(s) < 0.02,
  readout: (s: S) => <>{fmt((1 - diffTo(t)(s)) * 100, 1)}% de los píxeles iguales</>,
  hints,
  solution,
})

const OFF = { fract: true, circle: false, checker: false, brick: false }

/* ---------- ¿Dónde se usa? ---------- */


const STRIPES = `
uniform float uTime;
uniform float uCount;
uniform float uSpeed;
uniform float uFract;

void main() {
  float aspect = uResolution.x / uResolution.y;
  float x = (vUv.x * aspect + vUv.y) * uCount / aspect - uTime * uSpeed;
  float f = uFract > 0.5 ? fract(x) : x;
  vec3 col = mix(vec3(0.24, 0.39, 0.87), vec3(0.50, 0.64, 1.00), step(0.5, f));
  outColor = vec4(col, 1.0);
}`

/** Barra de carga "indeterminada": rayas que avanzan para siempre gracias a fract. */
function StripesLoader() {
  const t = useTime()
  const [count, setCount] = useState(9)
  const [speed, setSpeed] = useState(1.2)
  const [useFract, setUseFract] = useState(true)
  return (
    <div>
      <div className="px-6 pb-3 pt-6">
        <div className="mb-2 flex justify-between text-[13px] text-zinc-600">
          <span className="font-medium">Subiendo archivos…</span>
          <span className="font-mono text-[12px] tabular-nums text-zinc-400">uTime = {fmt(t, 1)}</span>
        </div>
        <div role="img" aria-label="Barra de carga con rayas animadas" className="overflow-hidden rounded-full ring-1 ring-zinc-200">
          <LiveShader body={STRIPES} uniforms={{ uTime: t, uCount: count, uSpeed: speed, uFract: useFract ? 1 : 0 }} width={560} height={40} />
        </div>
      </div>
      <div className="grid gap-3 px-4 sm:grid-cols-2">
        <Slider label="uCount (rayas)" value={count} min={2} max={20} step={1} format={(v) => fmt(v, 0)} onChange={setCount} />
        <Slider label="uSpeed" value={speed} min={0} max={3} step={0.1} format={(v) => fmt(v, 1)} onChange={setSpeed} />
      </div>
      <div className="px-4">
        <Toggle label="fract(x)" value={useFract} onChange={setUseFract} />
      </div>
      <DemoNote>{useFract ? 'step(0.5, fract(x)): el tiempo crece sin parar, fract lo vuelve a 0..1 una y otra vez' : 'sin fract, x se va a negativo y queda un solo corte que se escapa: la barra se apaga'}</DemoNote>
    </div>
  )
}

const GW = 560, GH = 220, GS = 28
const TONE = [C.b, C.d, '#a1a1aa']

/** Lienzo infinito: los puntos salen de fract(p + offset); la columna, de floor y mod. */
function InfiniteGrid() {
  const [o, setO] = useState<[number, number]>([-6.4, -2.3])
  const [jsMod, setJsMod] = useState(false)
  const [drag, setDrag] = useState<[number, number] | null>(null)
  const fx = fract(o[0]), fy = fract(o[1])
  const dots = []
  for (let j = 0; j <= GH / GS + 1; j++)
    for (let i = 0; i <= GW / GS + 1; i++) {
      const cx = Math.floor(o[0]) + i, cy = Math.floor(o[1]) + j
      const k = jsMod ? cx % 3 : mod(cx, 3)
      dots.push({ key: `${i}.${j}`, x: (i - fx) * GS + GS / 2, y: (j - fy) * GS + GS / 2, color: TONE[k] ?? C.a, big: k < 0 || k === 0 })
    }
  const zeroX = (-o[0]) * GS
  return (
    <div>
      <svg
        viewBox={`0 0 ${GW} ${GH}`}
        className="block w-full cursor-grab touch-none select-none active:cursor-grabbing"
        role="img"
        aria-label="Lienzo infinito de puntos que se arrastra"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setDrag([e.clientX, e.clientY])
        }}
        onPointerMove={(e) => {
          if (!drag) return
          const k = GW / e.currentTarget.getBoundingClientRect().width / GS
          setO([o[0] - (e.clientX - drag[0]) * k, o[1] - (e.clientY - drag[1]) * k])
          setDrag([e.clientX, e.clientY])
        }}
        onPointerUp={() => setDrag(null)}
      >
        <rect width={GW} height={GH} fill="#fff" />
        {zeroX > 0 && zeroX < GW && (
          <>
            <line x1={zeroX} x2={zeroX} y1={0} y2={GH} stroke={C.ink} strokeDasharray="4 4" opacity={0.4} />
            <text x={zeroX - 6} y={14} fontSize={11} textAnchor="end" fill={C.muted} fontFamily="var(--font-mono)">celdas &lt; 0</text>
            <text x={zeroX + 6} y={14} fontSize={11} fill={C.muted} fontFamily="var(--font-mono)">celdas ≥ 0</text>
          </>
        )}
        {dots.map((d) => (
          <circle key={d.key} cx={d.x} cy={d.y} r={d.big ? 4.5 : 2.5} fill={d.color} />
        ))}
      </svg>
      <div className="px-4 pt-2">
        <Toggle label="Usar el % de JavaScript en vez de mod" value={jsMod} onChange={setJsMod} />
      </div>
      <DemoNote>
        arrastrá el lienzo · offset = ({fmt(o[0], 2)}, {fmt(o[1], 2)}) → fract = ({fmt(fx, 2)}, {fmt(fy, 2)}) · color = {jsMod ? 'cx % 3: a la izquierda del 0 da negativos y el patrón se rompe' : 'mod(cx, 3.0): azul, naranja, gris, también en negativo'}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm03.04',
  module: 'm03',
  slug: 'fract-mod',
  number: '03.04',
  title: 'fract y mod: repetir',
  intro: (
    <>
      Multiplicá las coordenadas y quedate con la parte decimal: <code>fract(uv * n)</code> parte la pantalla en celdas que van cada una de 0 a 1. Lo que dibujes en una celda aparece en todas. <code>floor</code> dice en qué celda estás y <code>mod</code> alterna.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Empezamos con las coordenadas de siempre, de 0 a 1: el gradiente rojo-verde.</>, state: { ...initial, tiles: 1, fract: false, circle: false, focus: 'scale', probe: [0.42, 0.55] }, duration: 4.5 },
    { caption: <>Multiplicadas por 4, <code>st</code> va de 0 a 4. Pasado 1 el color se satura: casi todo amarillo.</>, state: { tiles: 4 }, duration: 5 },
    { caption: <><code>fract(st)</code> se queda con la parte decimal: 0 → 1, 0 → 1… El gradiente se repite en cada celda.</>, state: { fract: true, focus: 'fract' }, duration: 5.5 },
    { caption: <>Cada píxel solo ve su <code>f</code>, que va de 0 a 1 en cada celda. Un círculo en (0.5, 0.5) aparece en <b>todas</b> las celdas a la vez.</>, state: { circle: true, focus: 'circle' }, duration: 6 },
    { caption: <><code>floor(st)</code> es el número de celda. <code>mod(cell.x + cell.y, 2.0)</code> alterna 0 y 1: un tablero.</>, state: { checker: true, focus: 'checker' }, duration: 6 },
    { caption: <><code>mod(x, y)</code> = x − y·floor(x / y). Con negativos, floor redondea hacia abajo: <code>mod(−1.0, 2.0)</code> = −1 − 2·(−1) = <b>1.0</b>. El <code>%</code> de JavaScript da −1. Por eso el patrón no se rompe cuando las coordenadas pasan a negativo (tabla en el panel).</>, state: { focus: 'checker' }, duration: 7.5 },
    { caption: <>En las filas impares <code>mod(st.y, 2.0)</code> es ≥ 1: correrlas media celda da ladrillos.</>, state: { brick: true, focus: 'brick' }, duration: 5.5 },
    { caption: <>Todo escala con un solo número.</>, state: { tiles: 8, radius: 0.22, focus: 'scale' }, duration: 4.5 },
  ],
  comparisons: [
    { id: 'fract', label: 'Rompelo', options: [{ label: 'Con fract', state: { fract: true } }, { label: 'Sin fract', state: { fract: false } }] },
    { id: 'pattern', label: 'Patrón', options: [{ label: 'Círculos', state: { circle: true, checker: false, brick: false } }, { label: 'Tablero', state: { circle: false, checker: true, brick: false } }, { label: 'Ladrillos', state: { circle: false, checker: true, brick: true } }] },
  ],
  challenges: [
    pixelChallenge('count', <>Reproducí el objetivo: la misma grilla de círculos, con <b>otra cantidad de celdas</b>.</>, { ...OFF, tiles: 2, radius: 0.3, circle: true }, { ...OFF, tiles: 5, radius: 0.3, circle: true }, ['Contá cuántas filas de círculos hay en el objetivo.', 'uTiles es la cantidad de filas.'], { tiles: 5 }),
    pixelChallenge('dots', <>Reproducí el objetivo: <b>puntos chicos</b> sobre un tablero.</>, { ...OFF, tiles: 3, radius: 0.4, circle: true }, { ...OFF, tiles: 3, radius: 0.15, circle: true, checker: true }, ['Hay dos diferencias: el tamaño de los círculos y el fondo.', 'El fondo alterna celdas claras y oscuras: el tablero. El radio es chico, cerca de 0.15.'], { radius: 0.15, checker: true }),
    pixelChallenge('brick', <>Reproducí la <b>pared de ladrillos</b> del objetivo.</>, { ...OFF, tiles: 4 }, { ...OFF, tiles: 4, checker: true, brick: true }, ['Las celdas alternan claro y oscuro.', 'Además, una fila de cada dos está corrida media celda.'], { checker: true, brick: true }),
  ],
  questions: [
    {
      id: 'fract',
      prompt: '¿Cuánto vale fract(2.75)?',
      step: 2,
      options: [
        { id: 'ok', label: '0.75', correct: true, why: 'La parte decimal: 2.75 − floor(2.75).' },
        { id: 'int', label: '2.0', why: 'Eso es floor(2.75).' },
        { id: 'round', label: '3.0', why: 'Eso sería redondear hacia arriba (ceil).' },
      ],
    },
    {
      id: 'neg',
      prompt: 'En GLSL, ¿cuánto vale mod(-1.0, 2.0)?',
      step: 5,
      options: [
        { id: 'one', label: '1.0', correct: true, why: 'GLSL define mod(x, y) = x − y·floor(x/y) = −1 − 2·(−1) = 1.' },
        { id: 'minus', label: '−1.0', why: 'Eso da el % de JavaScript o de C. El mod de GLSL nunca es negativo si y > 0.' },
        { id: 'zero', label: '0.0', why: '−1 no es múltiplo de 2.' },
      ],
    },
    {
      id: 'why',
      prompt: '¿Por qué el código de UN círculo dibuja muchos?',
      step: 3,
      options: [
        { id: 'local', label: 'Porque cada píxel usa fract(st), que repite las mismas coordenadas (0 a 1) en cada celda', correct: true, why: 'El shader no dibuja "en un lugar": responde por cada píxel, y muchos píxeles ven la misma f.' },
        { id: 'loop', label: 'Porque el shader tiene un for que recorre las celdas', why: 'No hay ningún loop: la repetición sale de fract.' },
        { id: 'gpu', label: 'Porque la GPU copia el resultado de una celda a las demás', why: 'Cada píxel se calcula por separado; nadie copia nada.' },
      ],
    },
    {
      id: 'floor',
      prompt: '¿Para qué sirve floor(st) en un patrón?',
      step: 4,
      options: [
        { id: 'id', label: 'Para saber en qué celda está el píxel (y variar algo por celda)', correct: true, why: 'Es el índice de la celda: con él alternás colores, ladrillos, etc.' },
        { id: 'aa', label: 'Para suavizar los bordes', why: 'Para eso se usa smoothstep.' },
        { id: 'rep', label: 'Para repetir el patrón', why: 'La repetición la da fract; floor da el número de celda.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'La barra de carga con rayas',
      body: <>Una barra "indeterminada" no sabe cuánto falta: muestra rayas que avanzan para siempre. El tiempo crece sin límite, pero <code>fract</code> lo vuelve a 0..1 en cada raya, así que el patrón nunca se termina. Lo mismo vale para marquesinas y fondos que se desplazan.</>,
      code: 'float x = (vUv.x + vUv.y) * uCount - uTime * uSpeed;\nfloat s = step(0.5, fract(x));\noutColor = vec4(mix(colA, colB, s), 1.0);',
      Demo: StripesLoader,
    },
    {
      tag: 'Creative dev',
      title: 'Un lienzo infinito',
      body: <>Los fondos de puntos de las herramientas de diseño (y los pisos con grilla en 3D) no guardan puntos: cada píxel hace <code>fract(p + offset)</code> y sabe dónde está dentro de su celda. <code>floor</code> da la celda y <code>mod</code> alterna colores, incluso con coordenadas negativas.</>,
      code: 'vec2 g = (vUv * uResolution + uOffset) / 28.0;\nfloat pt = 1.0 - step(0.1, length(fract(g) - 0.5));\nfloat tone = mod(floor(g.x), 3.0);',
      Demo: InfiniteGrid,
    },
    {
      tag: 'Juegos',
      title: 'Un sprite sheet en loop',
      body: <>Un personaje que camina son 8 cuadros en fila dentro de una sola textura. <code>floor(uTime * 12.0)</code> cuenta cuadros a 12 por segundo y <code>mod(…, 8.0)</code> vuelve a empezar después del último: el shader corre la uv al cuadro que toca.</>,
      code: 'float frame = mod(floor(uTime * 12.0), 8.0);\nvec2 uv = vec2((vUv.x + frame) / 8.0, vUv.y);\noutColor = texture(uSheet, uv);',
    },
  ],
  video: { title: 'Patterns: fract, floor y mod', source: 'The Book of Shaders, cap. 9 (en inglés)', url: 'https://thebookofshaders.com/09/' },
  links: [{ label: 'The Book of Shaders, cap. 5: funciones (en español)', url: 'https://thebookofshaders.com/05/?lan=es' }],
})
