'use client'
import { Plot2D, Polygon, Segment, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { fract, length, mix3, mod, smoothstep } from '@/lib/glsl'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type Motif = 'diag' | 'arcs' | 'tri'
type Rule = 'same' | 'cols' | 'rows' | 'checker'
type S = { n: number; motif: Motif; rule: Rule; grid: boolean; focus: string }
const initial: S = { n: 4, motif: 'diag', rule: 'same', grid: true, focus: '' }
const ASPECT = 1.5
const W = 0.09

const RULE: Record<Rule, { glsl: string; ts: (x: number, y: number) => number; label: string }> = {
  same: { glsl: '0.0', ts: () => 0, label: 'ninguna' },
  cols: { glsl: 'mod(id.x, 2.0)', ts: (x) => mod(x, 2), label: 'columnas' },
  rows: { glsl: 'mod(id.y, 2.0)', ts: (_, y) => mod(y, 2), label: 'filas' },
  checker: { glsl: 'mod(id.x + id.y, 2.0)', ts: (x, y) => mod(x + y, 2), label: 'tablero' },
}
const MOTIF: Record<Motif, { glsl: string; label: string }> = {
  diag: { glsl: `  float d = abs(f.x - f.y) * 0.7071;  //@motif
  float ink = 1.0 - smoothstep(${W} - px, ${W} + px, d);  //@motif`, label: 'diagonal' },
  arcs: { glsl: `  float d = min(abs(length(f) - 0.5), abs(length(f - 1.0) - 0.5));  //@motif
  float ink = 1.0 - smoothstep(${W} - px, ${W} + px, d);  //@motif`, label: 'arcos (Truchet)' },
  tri: { glsl: `  float d = (f.y - f.x) * 0.7071;  //@motif
  float ink = 1.0 - smoothstep(-px, px, d);  //@motif`, label: 'triángulo' },
}
/** Cuánta tinta hay en las coordenadas locales f (ya espejadas). */
export function ink(m: Motif, fx: number, fy: number, px: number) {
  if (m === 'tri') return 1 - smoothstep(-px, px, (fy - fx) * 0.7071)
  const d = m === 'diag' ? Math.abs(fx - fy) * 0.7071 : Math.min(Math.abs(length(fx, fy) - 0.5), Math.abs(length(fx - 1, fy - 1) - 0.5))
  return 1 - smoothstep(W - px, W + px, d)
}
const BG = [0.97, 0.95, 0.9], INK = [0.07, 0.3, 0.35]

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
uniform float uCells;

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vUv * vec2(aspect, 1.0) * uCells;  //@grid
  vec2 id = floor(p);  //@grid
  vec2 f = fract(p);  //@grid
  float flip = ${RULE[s.rule].glsl};  //@flip
  if (flip > 0.5) f.x = 1.0 - f.x;  //@flip
  float px = uCells / uResolution.y;
${MOTIF[s.motif].glsl}
  outColor = vec4(mix(vec3(0.97, 0.95, 0.90), vec3(0.07, 0.30, 0.35), ink), 1.0);
}`,
  uniforms: (s) => ({ uCells: s.n }),
  twin: (s) => (u, v, res) => {
    const x = u * (res[0] / res[1]) * s.n, y = v * s.n
    const ix = Math.floor(x), iy = Math.floor(y)
    let fx = fract(x)
    const fy = fract(y)
    if (RULE[s.rule].ts(ix, iy) > 0.5) fx = 1 - fx
    return mix3(BG, INK, ink(s.motif, fx, fy, s.n / res[1]))
  },
}

const cells = (n: number) => Math.round(n)

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const n = s.n
  const cols = Math.ceil(ASPECT * n), rows = Math.ceil(n)
  const show = s.grid && !target
  const overlay = show ? (
    <Plot2D view={{ x: [0, ASPECT * n], y: [0, n] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Celdas y sus id">
      {Array.from({ length: cols }, (_, ix) =>
        Array.from({ length: rows }, (_, iy) => {
          const flip = RULE[s.rule].ts(ix, iy) > 0.5
          return (
            <g key={`${ix}-${iy}`}>
              {flip && <Polygon points={[[ix, iy], [ix + 1, iy], [ix + 1, iy + 1], [ix, iy + 1]]} fill="rgba(234,88,12,0.12)" stroke="none" />}
              {n <= 6.5 && (
                <Text at={[ix + 0.5, iy + 0.5]} anchor="middle" dy={4} size={n <= 4.5 ? 12 : 10.5} color={flip ? '#c2410c' : '#52525b'} weight={600} halo="rgba(255,255,255,0.85)">
                  {`(${ix}, ${iy})${flip ? ' ↔' : ''}`}
                </Text>
              )}
            </g>
          )
        }),
      )}
      {Array.from({ length: cols + 1 }, (_, i) => <Segment key={`v${i}`} a={[i, 0]} b={[i, n]} color="#a1a1aa" width={1} dashed />)}
      {Array.from({ length: rows + 1 }, (_, i) => <Segment key={`h${i}`} a={[0, i]} b={[ASPECT * n, i]} color="#a1a1aa" width={1} dashed />)}
    </Plot2D>
  ) : null
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

/** El motivo en una celda, tal cual y espejado. */
function Tile({ motif, flip }: { motif: Motif; flip: boolean }) {
  const S = 64
  const X = (x: number) => (flip ? 1 - x : x) * S
  const Y = (y: number) => (1 - y) * S
  const stroke = { stroke: '#134e4a', strokeWidth: W * 2 * S, fill: 'none', strokeLinecap: 'butt' as const }
  return (
    <svg viewBox={`-2 -2 ${S + 4} ${S + 4}`} className="h-16 w-16" role="img" aria-label={flip ? 'Motivo espejado' : 'Motivo'}>
      <defs>
        <clipPath id={`clip-${motif}-${flip}`}>
          <rect x={0} y={0} width={S} height={S} />
        </clipPath>
      </defs>
      <rect x={0} y={0} width={S} height={S} fill="#f7f2e6" stroke="#d4d4d8" />
      <g clipPath={`url(#clip-${motif}-${flip})`}>
        {motif === 'diag' && <line x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(1)} {...stroke} />}
        {motif === 'tri' && <polygon points={`${X(0)},${Y(0)} ${X(1)},${Y(0)} ${X(1)},${Y(1)}`} fill="#134e4a" />}
        {motif === 'arcs' && (
          <>
            <circle cx={X(0)} cy={Y(0)} r={S / 2} {...stroke} />
            <circle cx={X(1)} cy={Y(1)} r={S / 2} {...stroke} />
          </>
        )}
      </g>
    </svg>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="Motivo: lo que va en cada celda">
        <Segmented value={s.motif} onChange={(motif) => set({ motif, focus: 'motif' })} size="sm" options={(Object.keys(MOTIF) as Motif[]).map((m) => ({ value: m, label: MOTIF[m].label }))} />
        <div className="flex items-center gap-4 text-[12px] text-zinc-500">
          <div className="flex flex-col items-center gap-1">
            <Tile motif={s.motif} flip={false} />
            <span className="font-mono">f</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <Tile motif={s.motif} flip />
            <span className="font-mono">f.x = 1 − f.x</span>
          </div>
        </div>
      </PanelSection>
      <PanelSection title="Regla: qué celdas se espejan">
        <Segmented value={s.rule} onChange={(rule) => set({ rule, focus: 'flip' })} size="sm" options={(Object.keys(RULE) as Rule[]).map((r) => ({ value: r, label: RULE[r].label }))} />
        <Slider label="uCells (celdas de alto)" value={s.n} min={2} max={12} step={1} format={(v) => fmt(cells(v), 0)} onChange={(n) => set({ n, focus: 'grid' })} />
        <Toggle label="Mostrar celdas e id" value={s.grid} onChange={(grid) => set({ grid })} />
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const TT = 40, TCOLS = 14, TROWS = 6

/** Una identidad con baldosas de Truchet: una regla por id, y tocar una baldosa la espeja a mano. */
function TruchetBrand() {
  const [rule, setRule] = useState<Rule>('checker')
  const [manual, setManual] = useState<Set<string>>(() => new Set(['3,2', '4,2', '9,3', '10,1']))
  const r = TT / 2
  return (
    <div>
      <svg viewBox={`0 0 ${TCOLS * TT} ${TROWS * TT}`} className="block w-full select-none" role="img" aria-label="Patrón de baldosas de Truchet">
        <rect width={TCOLS * TT} height={TROWS * TT} fill="#f7f2e6" />
        {Array.from({ length: TCOLS * TROWS }, (_, i) => {
          const ix = i % TCOLS, iy = Math.floor(i / TCOLS)
          // id con y hacia arriba, como en el shader
          const id = TROWS - 1 - iy
          const key = `${ix},${iy}`
          const flip = (RULE[rule].ts(ix, id) > 0.5) !== manual.has(key)
          return (
            <g
              key={key}
              transform={flip ? `translate(${(ix + 1) * TT} ${iy * TT}) scale(-1 1)` : `translate(${ix * TT} ${iy * TT})`}
              className="cursor-pointer"
              onClick={() =>
                setManual((m) => {
                  const n = new Set(m)
                  if (!n.delete(key)) n.add(key)
                  return n
                })
              }
            >
              <rect width={TT} height={TT} fill={manual.has(key) ? '#fde9d4' : 'transparent'} />
              <path d={`M ${r} ${TT} A ${r} ${r} 0 0 0 0 ${r} M ${r} 0 A ${r} ${r} 0 0 0 ${TT} ${r}`} fill="none" stroke="#134e4a" strokeWidth={7} />
            </g>
          )
        })}
      </svg>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-2">
        <Segmented value={rule} onChange={(v) => { setRule(v); setManual(new Set()) }} size="sm" options={(Object.keys(RULE) as Rule[]).map((k) => ({ value: k, label: RULE[k].label }))} />
      </div>
      <DemoNote>elegí una regla y tocá baldosas para espejarlas a mano (quedan marcadas) · flip = {RULE[rule].glsl}</DemoNote>
    </div>
  )
}

const diffTo = (t: Partial<S>) => (s: S) => stateDiff(shader, s, { ...initial, ...t })
const pixelChallenge = (id: string, goal: React.ReactNode, setup: Partial<S>, t: Partial<S>, hints: string[], solution: Partial<S>) => ({
  id,
  goal,
  setup: { grid: false, ...setup },
  target: { state: { grid: false, ...t } },
  score: (s: S) => 1 - diffTo({ grid: false, ...t })(s),
  solved: (s: S) => diffTo({ grid: false, ...t })(s) < 0.02,
  readout: (s: S) => <>{fmt((1 - diffTo({ grid: false, ...t })(s)) * 100, 1)}% de los píxeles iguales</>,
  hints,
  solution,
})

export default defineLesson<S>({
  id: 'm03.12',
  module: 'm03',
  slug: 'patrones',
  number: '03.12',
  title: 'Patrones procedurales',
  intro: (
    <>
      Un patrón es un <b>motivo</b> repetido en celdas más una <b>regla</b> que, mirando el número de cada celda (<code>floor(p)</code>), decide qué variante va ahí. Con dos motivos y tres reglas ya salen dibujos que no parecen baldosas.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <><code>floor(p)</code> numera las celdas (id) y <code>fract(p)</code> da las coordenadas adentro de cada una, de 0 a 1.</>, state: { ...initial, focus: 'grid' }, duration: 6 },
    { caption: <>En cada celda el mismo motivo, una diagonal. Todas iguales: rayas.</>, state: { focus: 'motif' }, duration: 4.5 },
    { caption: <>Con el id, cada celda decide: en las columnas impares se espeja <code>f.x</code>. Las rayas se vuelven zigzag.</>, state: { rule: 'cols', focus: 'flip' }, duration: 6 },
    { caption: <>Con <code>mod(id.x + id.y, 2)</code> se alternan como un tablero: rombos.</>, state: { rule: 'checker' }, duration: 5 },
    { caption: <>Otro motivo: dos cuartos de círculo en esquinas opuestas, la baldosa de <b>Truchet</b>. Todas iguales dan ondas.</>, state: { motif: 'arcs', rule: 'same', focus: 'motif' }, duration: 6 },
    { caption: <>La misma regla de tablero, con este motivo, arma círculos.</>, state: { rule: 'checker', focus: 'flip' }, duration: 5 },
    { caption: <>Un triángulo relleno con la misma regla da otro dibujo. Motivo por regla: patrón.</>, state: { motif: 'tri', focus: 'motif' }, duration: 5.5 },
    { caption: <>Sin la grilla y con más celdas ya no se ven baldosas: se ve el patrón.</>, state: { motif: 'arcs', grid: false, n: 10, focus: 'grid' }, duration: 6, tween: 3 },
  ],
  comparisons: [
    { id: 'rule', label: 'Regla', options: [{ label: 'Ninguna', state: { rule: 'same' } }, { label: 'Columnas', state: { rule: 'cols' } }, { label: 'Tablero', state: { rule: 'checker' } }] },
    { id: 'motif', label: 'Motivo', options: [{ label: 'Diagonal', state: { motif: 'diag' } }, { label: 'Arcos', state: { motif: 'arcs' } }, { label: 'Triángulo', state: { motif: 'tri' } }] },
  ],
  challenges: [
    pixelChallenge('diamonds', <>Con el mismo motivo, armá los <b>rombos</b> del objetivo.</>, { motif: 'diag', rule: 'same' }, { motif: 'diag', rule: 'checker' }, ['El motivo es el mismo: cambia qué celdas se espejan.', 'Cada celda alterna con sus cuatro vecinas: tablero.'], { rule: 'checker' }),
    pixelChallenge('waves', <>Reproducí el objetivo: <b>cuántas</b> celdas y <b>qué regla</b>.</>, { motif: 'arcs', rule: 'same', n: 3 }, { motif: 'arcs', rule: 'rows', n: 6 }, ['Contá las celdas de alto: cada arco ocupa media celda.', 'Son 6 de alto, y las filas alternan.'], { rule: 'rows', n: 6 }),
    pixelChallenge('zigzag', <>Hacé el <b>zigzag</b> del objetivo.</>, { motif: 'diag', rule: 'checker', n: 4 }, { motif: 'tri', rule: 'cols', n: 4 }, ['Está relleno: no es una línea.', 'Triángulo, y se espejan las columnas impares.'], { motif: 'tri', rule: 'cols' }),
  ],
  questions: [
    {
      id: 'id',
      prompt: 'Con p = vUv · 4, en vUv = (0.6, 0.3), ¿cuánto vale floor(p)?',
      step: 0,
      options: [
        { id: 'ok', label: '(2, 1)', correct: true, why: 'p = (2.4, 1.2) y floor se queda con la parte entera.' },
        { id: 'fr', label: '(0.4, 0.2)', why: 'Eso es fract(p): la posición adentro de la celda.' },
        { id: 'raw', label: '(2.4, 1.2)', why: 'Eso es p; floor redondea para abajo.' },
      ],
    },
    {
      id: 'why',
      prompt: '¿Para qué sirve el id de la celda?',
      step: 2,
      options: [
        { id: 'vary', label: 'Para que cada celda decida algo distinto con el mismo código', correct: true, why: 'El shader es uno solo; el id es lo único que cambia de celda a celda.' },
        { id: 'pos', label: 'Para saber dónde está el píxel adentro de la celda', why: 'Eso lo da fract(p).' },
        { id: 'speed', label: 'Para que corra más rápido', why: 'No cambia el costo: es para variar el resultado.' },
      ],
    },
    {
      id: 'checker',
      prompt: '¿Qué celdas tienen mod(id.x + id.y, 2.0) = 1?',
      step: 3,
      options: [
        { id: 'chk', label: 'Las negras de un tablero de ajedrez', correct: true, why: 'Al moverte una celda en x o en y, la suma cambia de paridad (de par a impar, o al revés).' },
        { id: 'col', label: 'Las columnas impares', why: 'Eso es mod(id.x, 2.0).' },
        { id: 'diag', label: 'Solo las de la diagonal', why: 'Las de la diagonal tienen id.x = id.y y suma par: dan 0.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Una identidad con una sola baldosa',
      body: (
        <>
          Muchas identidades visuales generativas son <b>una baldosa y una regla</b>: Truchet para fondos, packaging o el header de un sitio. Cambiar la regla (o tocar baldosas sueltas) da piezas distintas con el mismo sistema, y en un shader se dibuja a cualquier tamaño.
        </>
      ),
      Demo: TruchetBrand,
    },
    {
      tag: 'Web',
      title: 'Rayas que se mueven: "cargando"',
      body: (
        <>
          La barra de progreso con rayas diagonales que avanzan es <code>fract</code> de una coordenada inclinada, cortada en dos con <code>step</code>. Sumar el tiempo corre las rayas sin mover nada más.
        </>
      ),
      code: 'float stripes = step(0.5, fract((p.x + p.y) * 8.0 - uTime));\nvec3 col = mix(uColorA, uColorB, stripes);',
    },
    {
      tag: 'Motores 3D',
      title: 'La grilla del piso en un editor',
      body: (
        <>
          El piso cuadriculado de un editor 3D (o de un configurador de productos) no es una textura: es <code>fract(p)</code> en cada píxel. Cerca de 0 o de 1 estás sobre una línea. Las versiones pulidas usan <code>fwidth</code> para que la línea mida lo mismo en píxeles de cerca y de lejos.
        </>
      ),
      code: 'vec2 f = abs(fract(p) - 0.5);           // 0.5 sobre las líneas\nfloat line = step(0.48, max(f.x, f.y));',
    },
  ],
  video: { title: 'Patterns', source: 'The Book of Shaders, cap. 9 (en inglés)', url: 'https://thebookofshaders.com/09/' },
  links: [{ label: 'Wikipedia: Truchet tiles (en inglés)', url: 'https://en.wikipedia.org/wiki/Truchet_tiles' }],
})
