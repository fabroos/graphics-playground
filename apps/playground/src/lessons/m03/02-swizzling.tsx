'use client'
import { Handle, Plot2D, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { useState } from 'react'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { defineLesson, type DemoProps } from '../types'

type Names = 'rgba' | 'xyzw'
type S = { sw: string; names: Names; probe: number[]; focus: string }
const initial: S = { sw: 'rgb', names: 'rgba', probe: [0.78, 0.3], focus: '' }

const IDX: Record<string, number> = { r: 0, g: 1, b: 2 }
/** El swizzle escrito con el set de nombres elegido (rgb ↔ xyz). */
export const written = (s: S) => (s.names === 'rgba' ? s.sw : s.sw.replace(/[rgb]/g, (c) => 'xyz'[IDX[c]]))
export const base = (u: number, v: number) => [u, v, 1 - u]
export const swizzle = (c: readonly number[], sw: string) => sw.split('').map((ch) => c[IDX[ch]])

export const shader: ShaderDef<S> = {
  aspect: 1.5,
  body: (s) => `
void main() {
  vec3 col = vec3(vUv.x, vUv.y, 1.0 - vUv.x);  //@base
  outColor = vec4(col.${written(s)}, 1.0);  //@out
}`,
  uniforms: () => ({}),
  twin: (s) => (u, v) => swizzle(base(u, v), s.sw),
}

const swatch = (c: readonly number[]) => `rgb(${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255)).join(',')})`
const CH = ['#ef4444', '#22c55e', '#3b82f6']

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const out = swizzle(base(s.probe[0], s.probe[1]), s.sw)
  const overlay = target ? null : (
    <Plot2D view={{ x: [0, 1], y: [0, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Swizzling">
      <Text at={s.probe} dx={s.probe[0] > 0.6 ? -14 : 14} dy={-14} anchor={s.probe[0] > 0.6 ? 'end' : 'start'} color="#fff" halo="rgba(0,0,0,0.7)" size={12.5} weight={600}>
        col.{written(s)} = ({out.map((x) => fmt(x, 2)).join(', ')})
      </Text>
      <Handle at={s.probe} color="#18181b" r={8} onChange={(q) => set({ probe: [Math.max(0, Math.min(1, q[0])), Math.max(0, Math.min(1, q[1]))] })} />
    </Plot2D>
  )
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

/** De qué componente de col sale cada canal de la salida. */
function Wiring({ s }: { s: S }) {
  const c = base(s.probe[0], s.probe[1])
  const names = s.names === 'rgba' ? 'rgb' : 'xyz'
  const y = (i: number) => 22 + i * 46
  return (
    <svg viewBox="0 0 320 150" className="block w-full" role="img" aria-label="Qué componente va a cada canal">
      <text x={8} y={10} fontSize={10.5} fill="#a1a1aa" fontFamily="var(--font-mono)">col</text>
      <text x={312} y={10} fontSize={10.5} fill="#a1a1aa" textAnchor="end" fontFamily="var(--font-mono)">salida</text>
      {s.sw.split('').map((ch, j) => (
        <path key={j} d={`M 112 ${y(IDX[ch]) + 14} C 160 ${y(IDX[ch]) + 14}, 160 ${y(j) + 14}, 208 ${y(j) + 14}`} fill="none" stroke={CH[IDX[ch]]} strokeWidth={2.5} />
      ))}
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={8} y={y(i)} width={104} height={28} rx={7} fill="#fafafa" stroke="#e4e4e7" />
          <text x={18} y={y(i) + 18.5} fontSize={12} fill={CH[i]} fontFamily="var(--font-mono)" fontWeight={700}>.{names[i]}</text>
          <text x={102} y={y(i) + 18.5} fontSize={12} fill="#52525b" textAnchor="end" fontFamily="var(--font-mono)">{fmt(c[i], 2)}</text>
          <rect x={208} y={y(i)} width={104} height={28} rx={7} fill="#fafafa" stroke="#e4e4e7" />
          <text x={218} y={y(i) + 18.5} fontSize={12} fill={CH[i]} fontFamily="var(--font-mono)" fontWeight={700}>{'rgb'[i]}</text>
          <text x={302} y={y(i) + 18.5} fontSize={12} fill="#52525b" textAnchor="end" fontFamily="var(--font-mono)">{fmt(c[IDX[s.sw[i]]], 2)}</text>
        </g>
      ))}
    </svg>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const c = base(s.probe[0], s.probe[1])
  const setAt = (i: number, ch: string) => set({ sw: s.sw.slice(0, i) + ch + s.sw.slice(i + 1), focus: 'out' })
  const names = s.names === 'rgba' ? 'rgb' : 'xyz'
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} />
      </PanelSection>
      <PanelSection title={`col.${written(s)}, cable por cable`}>
        <Wiring s={s} />
        <p className="text-[12.5px] leading-snug text-zinc-500">
          Tres letras dan un vec3. Con dos (<code className="font-mono">col.{written(s).slice(0, 2)}</code>) sería un vec2 = ({[0, 1].map((i) => fmt(c[IDX[s.sw[i]]], 2)).join(', ')}); con una, un float.
        </p>
        <div className="flex items-center gap-2 font-mono text-[12px] text-zinc-600">
          <span className="h-4 w-4 rounded ring-1 ring-black/10" style={{ background: swatch(c) }} /> →
          <span className="h-4 w-4 rounded ring-1 ring-black/10" style={{ background: swatch(swizzle(c, s.sw)) }} />
          <span>en el píxel marcado</span>
        </div>
      </PanelSection>
      <PanelSection title="Swizzle">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="w-14 font-mono text-[12px]" style={{ color: CH[i] }}>salida.{'rgb'[i]}</span>
            <Segmented value={s.sw[i]} onChange={(ch) => setAt(i, ch)} size="sm" options={['r', 'g', 'b'].map((ch) => ({ value: ch, label: `.${names[IDX[ch]]}` }))} />
          </div>
        ))}
        <Segmented value={s.names} onChange={(n) => set({ names: n, focus: 'out' })} size="sm" options={[{ value: 'rgba', label: 'nombres rgba' }, { value: 'xyzw', label: 'nombres xyzw' }]} />
      </PanelSection>
    </div>
  )
}

const diffTo = (sw: string) => (s: S) => stateDiff(shader, s, { ...initial, sw })
const challenge = (id: string, sw: string, goal: React.ReactNode, hints: string[]) => ({
  id,
  goal,
  setup: { sw: 'rgb' },
  target: { state: { sw } },
  score: (s: S) => 1 - diffTo(sw)(s),
  solved: (s: S) => diffTo(sw)(s) < 0.01,
  readout: (s: S) => <>{fmt((1 - diffTo(sw)(s)) * 100, 1)}% de los píxeles iguales</>,
  hints,
  solution: { sw },
})

/* ---------- ¿Dónde se usa? ---------- */

const OC = 28, OR = 12, CELL = 20
/** Una textura ORM de un piso de placas: r = oclusión (AO), g = rugosidad, b = metal. */
function orm(i: number, j: number) {
  const tx = Math.floor(i / 7), ty = Math.floor(j / 4)
  const metal = (tx + ty) % 2 === 0 ? 1 : 0
  const edge = Math.min(i % 7, 6 - (i % 7), j % 4, 3 - (j % 4))
  const ao = edge === 0 ? 0.45 : edge === 1 ? 0.8 : 1
  const scratch = (i + 2 * j) % 9 === 0
  const rough = metal ? (scratch ? 0.85 : 0.2) : 0.7 + 0.1 * Math.sin(i * 1.7 + j * 2.3)
  return [ao, rough, metal]
}
type Ch = 'rgb' | 'r' | 'g' | 'b'
const CH_NAME = { r: 'aoMap (oclusión)', g: 'roughnessMap (rugosidad)', b: 'metalnessMap (metal)' }

/** Una sola textura, tres mapas: cada uno lee su canal con un swizzle. */
function OrmChannels() {
  const [ch, setCh] = useState<Ch>('g')
  const [hover, setHover] = useState<[number, number]>([9, 5])
  const px = orm(hover[0], hover[1])
  const shown = (c: number[]) => (ch === 'rgb' ? c : [c[IDX[ch]], c[IDX[ch]], c[IDX[ch]]])
  return (
    <div>
      <svg
        viewBox={`0 0 ${OC * CELL} ${OR * CELL}`}
        className="block w-full touch-none select-none"
        role="img"
        aria-label="Textura ORM: tres datos empaquetados en los canales r, g y b"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const i = Math.floor(((e.clientX - r.left) / r.width) * OC), j = Math.floor(((e.clientY - r.top) / r.height) * OR)
          if (i >= 0 && i < OC && j >= 0 && j < OR) setHover([i, j])
        }}
      >
        {Array.from({ length: OC * OR }, (_, k) => {
          const i = k % OC, j = Math.floor(k / OC)
          return <rect key={k} x={i * CELL} y={j * CELL} width={CELL + 0.5} height={CELL + 0.5} fill={swatch(shown(orm(i, j)))} />
        })}
        <rect x={hover[0] * CELL} y={hover[1] * CELL} width={CELL} height={CELL} fill="none" stroke={C.a} strokeWidth={2.5} />
      </svg>
      <div className="flex flex-wrap items-center gap-3 px-4 pt-3">
        <Segmented value={ch} onChange={setCh} size="sm" options={[{ value: 'rgb', label: 'tex.rgb' }, { value: 'r', label: 'tex.rrr' }, { value: 'g', label: 'tex.ggg' }, { value: 'b', label: 'tex.bbb' }]} />
        <span className="font-mono text-[12px] text-zinc-600">{ch === 'rgb' ? 'los tres datos juntos: colores sin sentido' : CH_NAME[ch]}</span>
      </div>
      <DemoNote>
        pasá el cursor · píxel = (r {fmt(px[0], 2)}, g {fmt(px[1], 2)}, b {fmt(px[2], 2)}) → oclusión, rugosidad y metal en un solo texel
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm03.02',
  module: 'm03',
  slug: 'swizzling',
  number: '03.02',
  title: 'Swizzling',
  intro: (
    <>
      Después del punto de un vector podés elegir <b>qué componentes leer y en qué orden</b>: <code>col.bgr</code>, <code>p.yx</code>, <code>c.rrr</code>. Es gratis en la GPU y es la forma normal de reordenar, repetir o recortar vectores.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <><code>col</code> tiene tres componentes: r = u, g = v, b = 1 − u. Por eso las esquinas son azul, rojo, cian y amarillo.</>, state: { ...initial, focus: 'base' }, duration: 5.5 },
    { caption: <>Después del punto elegís qué componentes leer. <code>col.rgb</code> es <code>col</code> tal cual: cada cable va derecho. El resultado tiene <b>tantas componentes como letras</b>: <code>col.rg</code> es un vec2 y <code>col.r</code>, un float.</>, state: { focus: 'out' }, duration: 6.5 },
    { caption: <><code>col.bgr</code> cruza el rojo con el azul. Mismo dibujo, colores intercambiados.</>, state: { sw: 'bgr' }, duration: 5 },
    { caption: <><code>col.gbr</code> rota los tres canales.</>, state: { sw: 'gbr' }, duration: 4.5 },
    { caption: <>Se pueden repetir: <code>col.rrr</code> pone el rojo en los tres canales. Ves el canal rojo solo, en gris.</>, state: { sw: 'rrr' }, duration: 5.5 },
    { caption: <><b>rgba</b> y <b>xyzw</b> son alias: <code>col.zyx</code> es exactamente <code>col.bgr</code>. Lo que no se puede es mezclarlos (<code>col.rgz</code> no compila).</>, state: { sw: 'bgr', names: 'xyzw' }, duration: 6 },
  ],
  comparisons: [
    { id: 'sw', label: 'Swizzle', options: [{ label: '.rgb', state: { sw: 'rgb' } }, { label: '.bgr', state: { sw: 'bgr' } }, { label: '.rrr', state: { sw: 'rrr' } }] },
    { id: 'names', label: 'Nombres', options: [{ label: 'rgba', state: { names: 'rgba' } }, { label: 'xyzw', state: { names: 'xyzw' } }] },
  ],
  challenges: [
    challenge('swap', 'bgr', <>Reproducí el <b>objetivo</b> cambiando solo el swizzle.</>, ['Mirá las esquinas: ¿dónde quedó el rojo?', 'El rojo y el azul cambiaron de lugar; el verde quedó igual.']),
    challenge('gray', 'ggg', <>El objetivo es una imagen en <b>grises</b>. ¿Qué canal de col muestra?</>, ['En gris, r = g = b: el mismo componente repetido tres veces.', 'Se aclara de abajo hacia arriba, como v.']),
    challenge('rot', 'brg', <>Reproducí el objetivo: los tres canales <b>rotados</b>.</>, ['Ningún canal quedó en su lugar.', 'Abajo a la izquierda col vale (0, 0, 1) y en el objetivo se ve rojo: el rojo sale de .b.']),
  ],
  questions: [
    {
      id: 'zyx',
      prompt: 'Si v = vec3(1.0, 2.0, 3.0), ¿cuánto vale v.zyx?',
      step: 5,
      options: [
        { id: 'ok', label: 'vec3(3.0, 2.0, 1.0)', correct: true, why: 'z = 3, y = 2, x = 1, en ese orden.' },
        { id: 'same', label: 'vec3(1.0, 2.0, 3.0)', why: 'El orden de las letras es el orden del resultado.' },
        { id: 'err', label: 'Error: solo se puede leer en orden', why: 'Se puede leer en cualquier orden, y repetir.' },
      ],
    },
    {
      id: 'type',
      prompt: 'Si c es un vec4, ¿de qué tipo es c.xy?',
      step: 1,
      options: [
        { id: 'v2', label: 'vec2', correct: true, why: 'Dos letras, dos componentes.' },
        { id: 'v4', label: 'vec4', why: 'El swizzle devuelve tantos componentes como letras.' },
        { id: 'f', label: 'float', why: 'float sería con una sola letra, como c.x.' },
      ],
    },
    {
      id: 'mix',
      prompt: '¿Cuál de estos swizzles NO compila?',
      step: 5,
      options: [
        { id: 'rgz', label: 'col.rgz', correct: true, why: 'Mezcla el set rgba con el xyzw.' },
        { id: 'rrr', label: 'col.rrr', why: 'Repetir está permitido (al leer).' },
        { id: 'zyx', label: 'col.zyx', why: 'Es un set solo (xyzw), en otro orden: vale.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Motores 3D',
      title: 'Una textura, tres mapas',
      body: <>Los modelos glTF guardan oclusión, rugosidad y metal en <b>una sola textura</b> (ORM): un dato por canal, un tercio de las lecturas y de la memoria. En three.js, el material lee la rugosidad de <code>.g</code> y el metal de <code>.b</code>.</>,
      code: 'material.roughnessMap = material.metalnessMap = orm\n// three.js por dentro (simplificado):\nroughnessFactor *= texture(roughnessMap, vUv).g;\nmetalnessFactor *= texture(metalnessMap, vUv).b;',
      Demo: OrmChannels,
    },
    {
      tag: 'Creative dev',
      title: 'Partículas guardadas en una textura',
      body: <>Para mover 65 000 partículas en la GPU (GPGPU), cada píxel de una textura de 256 × 256 es una partícula: <code>.xyz</code> es su posición y <code>.w</code>, la vida que le queda. Un swizzle separa los datos sin costo.</>,
      code: 'vec4 data = texture(uPositions, uv);\nvec3 pos = data.xyz;\nfloat life = data.w;',
    },
    {
      tag: 'Juegos',
      title: 'El piso es xz',
      body: <>En 3D el piso es el plano xz (y apunta para arriba). Para leer la altura de un terreno o dibujar una grilla en el suelo, el shader toma <code>worldPos.xz</code> como si fueran uv.</>,
      code: 'float h = texture(uHeightMap, worldPos.xz / uSize).r;',
    },
  ],
  video: { title: 'Color: vectores, swizzle y mezclas', source: 'The Book of Shaders, cap. 6 (en español)', url: 'https://thebookofshaders.com/06/?lan=es' },
  links: [{ label: 'WebGL2 Fundamentals: shaders y GLSL (incluye swizzle)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-shaders-and-glsl.html' }],
})
