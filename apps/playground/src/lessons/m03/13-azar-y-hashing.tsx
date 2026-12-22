'use client'
import { Dot, Plot2D, Polygon, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { f32, fract, length, mix3, smoothstep } from '@/lib/glsl'
import { useRef, useState } from 'react'
import { defineLesson, type DemoProps } from '../types'
import { ink } from './12-patrones'
import { useVisibleFrames } from '@/components/viz/frames'

type Hash = 'linear' | 'uint'
type Use = 'gray' | 'truchet' | 'dots'
type S = { hash: Hash; use: Use; n: number; seed: number; focus: string }
const initial: S = { hash: 'linear', use: 'gray', n: 8, seed: 0, focus: '' }
const ASPECT = 1.5

/** lowbias32 de Chris Wellons: xor, corrimientos y multiplicaciones de 32 bits. Exacto en JS con Math.imul. */
export function lowbias32(x: number) {
  x >>>= 0
  x ^= x >>> 16
  x = Math.imul(x, 0x7feb352d) >>> 0
  x ^= x >>> 15
  x = Math.imul(x, 0x846ca68b) >>> 0
  x ^= x >>> 16
  return x >>> 0
}
/** El número "al azar" de la celda (ix, iy), en [0, 1]. */
export function hash(h: Hash, ix: number, iy: number, seed: number) {
  if (h === 'linear') return fract(f32(f32(f32(ix * f32(0.1731)) + f32(iy * f32(0.4127))) + f32(seed * f32(0.3183))))
  return f32(f32(lowbias32(ix ^ lowbias32(iy + seed))) / 4294967295)
}

const HASH_GLSL: Record<Hash, string> = {
  linear: `float hash(vec2 id) {  //@hash
  return fract(id.x * 0.1731 + id.y * 0.4127 + uSeed * 0.3183);  //@hash
}  //@hash`,
  uint: `uint lowbias32(uint x) {  //@hash
  x ^= x >> 16; x *= 0x7feb352du;  //@hash
  x ^= x >> 15; x *= 0x846ca68bu;  //@hash
  x ^= x >> 16;  //@hash
  return x;  //@hash
}  //@hash
float hash(vec2 id) {  //@hash
  uvec2 q = uvec2(id);  //@hash
  return float(lowbias32(q.x ^ lowbias32(q.y + uint(uSeed)))) / 4294967295.0;  //@hash
}  //@hash`,
}
const USE_GLSL: Record<Use, string> = {
  gray: `  vec3 col = mix(vec3(0.08, 0.10, 0.16), vec3(0.98, 0.86, 0.55), h);  //@use`,
  truchet: `  if (h > 0.5) f.x = 1.0 - f.x;  //@use
  float d = min(abs(length(f) - 0.5), abs(length(f - 1.0) - 0.5));  //@use
  float ink = 1.0 - smoothstep(0.09 - px, 0.09 + px, d);  //@use
  vec3 col = mix(vec3(0.97, 0.95, 0.90), vec3(0.07, 0.30, 0.35), ink);  //@use`,
  dots: `  float r = 0.08 + 0.36 * h;  //@use
  float ink = 1.0 - smoothstep(r - px, r + px, length(f - 0.5));  //@use
  vec3 col = mix(vec3(0.97, 0.95, 0.90), vec3(0.75, 0.25, 0.15), ink);  //@use`,
}
const DARK = [0.08, 0.1, 0.16], GOLD = [0.98, 0.86, 0.55], BG = [0.97, 0.95, 0.9], TEAL = [0.07, 0.3, 0.35], RED = [0.75, 0.25, 0.15]

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
uniform float uCells;
uniform float uSeed;

${HASH_GLSL[s.hash]}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vUv * vec2(aspect, 1.0) * uCells;
  vec2 id = floor(p);
  vec2 f = fract(p);
  float px = uCells / uResolution.y;
  float h = hash(id);  //@h
${USE_GLSL[s.use]}
  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uCells: s.n, uSeed: s.seed }),
  twin: (s) => (u, v, res) => {
    const x = u * (res[0] / res[1]) * s.n, y = v * s.n
    const h = hash(s.hash, Math.floor(x), Math.floor(y), s.seed)
    const fx = fract(x), fy = fract(y), px = s.n / res[1]
    if (s.use === 'gray') return mix3(DARK, GOLD, h)
    if (s.use === 'truchet') return mix3(BG, TEAL, ink('arcs', h > 0.5 ? 1 - fx : fx, fy, px))
    const r = 0.08 + 0.36 * h
    return mix3(BG, RED, 1 - smoothstep(r - px, r + px, length(fx - 0.5, fy - 0.5)))
  },
}

const whole = (x: number) => Math.round(x)

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  return <ShaderStage def={shader} s={{ ...s, n: whole(s.n), seed: whole(s.seed) }} target={target} />
}

/** Pares (h de una celda, h de la vecina de la derecha): un buen hash llena el cuadrado. */
function Pairs({ s }: { s: S }) {
  const pts = Array.from({ length: 360 }, (_, i) => [hash(s.hash, i % 60, Math.floor(i / 60), whole(s.seed)), hash(s.hash, (i % 60) + 1, Math.floor(i / 60), whole(s.seed))])
  return (
    <Plot2D view={{ x: [-0.04, 1.04], y: [-0.12, 1.14] }} width={300} height={316} grid={false} axes={false} ariaLabel="Pares de valores vecinos">
      <Polygon points={[[0, 0], [1, 0], [1, 1], [0, 1]]} stroke="#d4d4d8" width={1} />
      {pts.map((p, i) => <Dot key={i} at={p as [number, number]} r={1.8} color={s.hash === 'uint' ? '#0f766e' : '#c2410c'} />)}
      <Text at={[1, -0.09]} anchor="end" size={10.5} color="#71717a" weight={400}>hash(celda) →</Text>
      <Text at={[0, 1.07]} size={10.5} color="#71717a" weight={400}>↑ hash(celda de al lado)</Text>
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const sv = { ...s, n: whole(s.n), seed: whole(s.seed) }
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(sv)} focus={s.focus} uniforms={shader.uniforms(sv)} />
      </PanelSection>
      <PanelSection title="Función de hash">
        <Segmented value={s.hash} onChange={(hash) => set({ hash, focus: 'hash' })} size="sm" options={[{ value: 'linear', label: 'cuenta lineal' }, { value: 'uint', label: 'lowbias32 (bits)' }]} />
        <Pairs s={s} />
        <p className="text-[12px] leading-relaxed text-zinc-500">
          Cada punto es (valor de una celda, valor de la de al lado). {s.hash === 'linear' ? 'Los valores se reparten parejo de 0 a 1 (sobre cada eje no quedan huecos), pero caen sobre rectas: el vecino es predecible.' : 'Llenan el cuadrado: el vecino no dice nada.'}
        </p>
      </PanelSection>
      <PanelSection title="El hash de internet">
        <code className="block font-mono text-[11.5px] text-zinc-700">fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453)</code>
        <p className="text-[12px] leading-relaxed text-zinc-500">
          Es el más copiado. Toma el seno de un número grande, lo multiplica por 43758 y se queda con los decimales: justo los últimos bits, que cada GPU calcula con su propia precisión (lección 03.10). Puede dar otra imagen en otra GPU. Por eso acá usamos enteros: exactos en todos lados.
        </p>
      </PanelSection>
      <PanelSection title="Uso">
        <Segmented value={s.use} onChange={(use) => set({ use, focus: 'use' })} size="sm" options={[{ value: 'gray', label: 'brillo' }, { value: 'truchet', label: 'Truchet' }, { value: 'dots', label: 'radio' }]} />
        <Slider label="uSeed (semilla)" value={s.seed} min={0} max={9} step={1} format={(v) => fmt(whole(v), 0)} onChange={(seed) => set({ seed, focus: 'hash' })} />
        <Slider label="uCells" value={s.n} min={3} max={16} step={1} format={(v) => fmt(whole(v), 0)} onChange={(n) => set({ n })} />
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */


const GRAIN_BODY = `
uniform float uFrame;
uniform float uAmount;
uint lowbias32(uint x) {
  x ^= x >> 16; x *= 0x7feb352du;
  x ^= x >> 15; x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}
void main() {
  // la "foto": cielo, sol y colinas
  float aspect = uResolution.x / uResolution.y;
  vec3 col = mix(vec3(0.95, 0.66, 0.45), vec3(0.22, 0.28, 0.50), vUv.y);
  float sun = length((vUv - vec2(0.68, 0.58)) * vec2(aspect, 1.0));
  col = mix(col, vec3(1.0, 0.92, 0.75), 1.0 - smoothstep(0.11, 0.115, sun));
  float hill = 0.3 + 0.07 * sin(vUv.x * 9.0) + 0.03 * sin(vUv.x * 23.0 + 1.0);
  col = mix(col, vec3(0.13, 0.14, 0.22), step(vUv.y, hill));
  // grano: un número al azar por píxel y por frame
  uvec2 q = uvec2(gl_FragCoord.xy);
  float h = float(lowbias32(q.x ^ lowbias32(q.y ^ lowbias32(uint(uFrame))))) / 4294967295.0;
  col += (h - 0.5) * uAmount;
  outColor = vec4(col, 1.0);
}`

/** Grano de película: el hash del píxel y del número de frame. */
function FilmGrain() {
  const ref = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState(0)
  const [live, setLive] = useState(true)
  const [amount, setAmount] = useState(0.22)
  const liveRef = useRef(live)
  liveRef.current = live
  useVisibleFrames(ref, (t) => {
    if (!liveRef.current) return
    const f = Math.floor(t * 24)
    setFrame((old) => (old === f ? old : f))
  })
  return (
    <div ref={ref}>
      <div role="img" aria-label="Imagen con grano de película">
        <LiveShader body={GRAIN_BODY} uniforms={{ uFrame: live ? frame : 0, uAmount: amount }} width={560} height={250} />
      </div>
      <div className="grid gap-3 px-4 pt-3 sm:grid-cols-2">
        <Slider label="uAmount" value={amount} min={0} max={0.5} step={0.01} onChange={setAmount} />
        <Toggle label="Otra semilla en cada frame" value={live} onChange={setLive} />
      </div>
      <DemoNote>con la semilla fija el grano parece mugre en la pantalla; con una por frame (24 por segundo) parece película</DemoNote>
    </div>
  )
}

const TREES = 19

/** Un bosque: un solo árbol, y el hash del número de instancia decide alto, ancho, lugar y color. */
function HashForest() {
  const [seed, setSeed] = useState(4)
  const [vary, setVary] = useState(true)
  const W = 560, H = 230, GROUND = 205
  const trees = Array.from({ length: TREES }, (_, i) => {
    const h = (k: number) => (vary ? hash('uint', i, k, seed) : 0.5)
    const x = 18 + i * 28.5 + (h(0) - 0.5) * 16
    const ht = 60 + 120 * h(1)
    const w = 30 + 26 * h(2)
    const g = h(3)
    const col = `rgb(${Math.round(30 + 40 * g)}, ${Math.round(95 + 60 * g)}, ${Math.round(70 + 20 * g)})`
    return { x, ht, w, col, i }
  }).sort((a, b) => a.ht - b.ht)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Bosque donde cada árbol varía según un hash">
        <rect width={W} height={H} fill="#eef4ee" />
        <rect y={GROUND} width={W} height={H - GROUND} fill="#cfe0c8" />
        {trees.map((t) => (
          <g key={t.i}>
            <rect x={(t.x - 3).toFixed(1)} y={GROUND - 16} width={6} height={16} fill="#7c5a3c" />
            <polygon points={`${(t.x - t.w / 2).toFixed(1)},${GROUND - 12} ${(t.x + t.w / 2).toFixed(1)},${GROUND - 12} ${t.x.toFixed(1)},${(GROUND - 12 - t.ht).toFixed(1)}`} fill={t.col} />
          </g>
        ))}
      </svg>
      <div className="grid gap-3 px-4 pt-3 sm:grid-cols-2">
        <Slider label="uSeed" value={seed} min={0} max={30} step={1} format={(v) => fmt(v, 0)} onChange={(v) => setSeed(Math.round(v))} />
        <Toggle label="Variar con hash(instancia)" value={vary} onChange={setVary} />
      </div>
      <DemoNote>{TREES} árboles, una sola malla · volvé a una semilla y sale el mismo bosque: no hay nada que guardar</DemoNote>
    </div>
  )
}

const norm = (s: S): S => ({ ...s, n: whole(s.n), seed: whole(s.seed) })
const diffTo = (t: Partial<S>) => (s: S) => stateDiff(shader, norm(s), { ...initial, ...t })
const pixelChallenge = (id: string, goal: React.ReactNode, setup: Partial<S>, t: Partial<S>, hints: string[], solution: Partial<S>) => ({
  id,
  goal,
  setup,
  target: { state: t },
  score: (s: S) => 1 - diffTo(t)(s),
  solved: (s: S) => diffTo(t)(s) < 0.01,
  readout: (s: S) => <>{fmt((1 - diffTo(t)(s)) * 100, 1)}% de los píxeles iguales</>,
  hints,
  solution,
})

export default defineLesson<S>({
  id: 'm03.13',
  module: 'm03',
  slug: 'azar-y-hashing',
  number: '03.13',
  title: 'Azar y hashing',
  intro: (
    <>
      GLSL no tiene <code>random()</code>: cada píxel corre solo y sin memoria. El "azar" se fabrica con una <b>función de hash</b>: mezcla los bits de la posición hasta que el resultado parece al azar, pero da siempre lo mismo para la misma entrada.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un <code>Math.random()</code> guarda un estado que avanza en cada llamada; en la GPU miles de píxeles corren a la vez sin memoria compartida, así que no hay dónde guardarlo. Queremos un número al azar por celda que salga solo del id. Primer intento: una cuenta lineal.</>, state: { ...initial, focus: 'hash' }, duration: 8 },
    { caption: <>Los valores se reparten parejo entre 0 y 1, pero se ven diagonales: celdas vecinas dan valores relacionados. El gráfico lo confirma: los pares caen sobre rectas.</>, state: { focus: 'hash' }, duration: 6.5 },
    { caption: <>Un hash de verdad mezcla los bits del id (xor, corrimientos, multiplicaciones). Ya no queda relación visible: los pares llenan el cuadrado.</>, state: { hash: 'uint' }, duration: 7 },
    { caption: <>En internet vas a ver <code>fract(sin(dot(p, …)) * 43758.5453)</code>. Anda, pero se queda con los últimos decimales de un seno de un número grande, y esos bits cada GPU los calcula a su manera: la imagen puede cambiar de GPU a GPU. Con enteros es exacto.</>, state: { focus: 'hash' }, duration: 8 },
    { caption: <>Es <b>determinista</b>: mismo id y misma semilla, mismo número, en cada frame y en cada GPU. Otra semilla es otra tirada.</>, state: { seed: 3, focus: 'h' }, duration: 6 },
    { caption: <>Con un número por celda, la baldosa de Truchet de la lección anterior se vuelve un laberinto.</>, state: { use: 'truchet', focus: 'use' }, duration: 6 },
    { caption: <>Con la cuenta lineal, el laberinto delata su patrón.</>, state: { hash: 'linear', focus: 'hash' }, duration: 5 },
    { caption: <>Otro uso del mismo hash: un radio distinto por celda.</>, state: { hash: 'uint', use: 'dots', n: 10, focus: 'use' }, duration: 5 },
  ],
  comparisons: [
    { id: 'hash', label: 'Rompelo', options: [{ label: 'Hash de bits', state: { hash: 'uint' } }, { label: 'Cuenta lineal', state: { hash: 'linear' } }] },
    { id: 'use', label: 'Uso', options: [{ label: 'Brillo', state: { use: 'gray' } }, { label: 'Truchet', state: { use: 'truchet' } }, { label: 'Radio', state: { use: 'dots' } }] },
  ],
  challenges: [
    pixelChallenge('fix', <>Este laberinto tiene <b>rayas</b> que no deberían estar. Arreglalo.</>, { hash: 'linear', use: 'truchet', n: 8 }, { hash: 'uint', use: 'truchet', n: 8 }, ['Las rayas vienen de que vecinos dan valores parecidos.', 'Cambiá la función de hash por la de bits.'], { hash: 'uint' }),
    pixelChallenge('seed', <>Mismo hash, misma grilla: <b>¿qué semilla</b> da el objetivo?</>, { hash: 'uint', use: 'gray', n: 8, seed: 0 }, { hash: 'uint', use: 'gray', n: 8, seed: 6 }, ['El resultado es determinista: con la semilla justa sale idéntico, píxel por píxel.', 'Está entre 5 y 7.'], { seed: 6 }),
    pixelChallenge('dots', <>Con el mismo azar, hacé el objetivo: <b>otro uso</b> y otra cantidad de celdas.</>, { hash: 'uint', use: 'gray', n: 6, seed: 2 }, { hash: 'uint', use: 'dots', n: 12, seed: 2 }, ['Son círculos de radio distinto.', 'Contá las celdas de alto: 12.'], { use: 'dots', n: 12 }),
  ],
  questions: [
    {
      id: 'why',
      prompt: '¿Por qué un shader usa un hash de la posición en vez de un generador al azar?',
      step: 0,
      options: [
        { id: 'state', label: 'Porque cada píxel corre aparte y sin memoria compartida; el hash solo necesita la entrada', correct: true, why: 'Un generador necesita estado que avanza; miles de hilos en paralelo no pueden compartirlo.' },
        { id: 'has', label: 'GLSL tiene random(), pero es lento', why: 'GLSL no trae ninguna función de azar.' },
        { id: 'pretty', label: 'Porque el hash da números más grandes', why: 'Da números en el rango que quieras; la razón es que no necesita estado.' },
      ],
    },
    {
      id: 'same',
      prompt: '¿Qué pasa si llamás hash(id) dos veces con el mismo id y la misma semilla?',
      step: 4,
      options: [
        { id: 'same', label: 'Da exactamente lo mismo', correct: true, why: 'Es una función: misma entrada, misma salida. Por eso la imagen no titila.' },
        { id: 'diff', label: 'Da otro valor cada vez', why: 'Eso sería un generador con estado; un hash no tiene.' },
        { id: 'frame', label: 'Cambia en cada frame', why: 'Solo si le pasás algo que cambie, como el tiempo.' },
      ],
    },
    {
      id: 'spread',
      prompt: 'Una cuenta lineal da todos los valores de 0 a 1 igual de seguido. ¿Alcanza para que parezca al azar?',
      step: 1,
      options: [
        { id: 'no', label: 'No: además los vecinos no tienen que estar relacionados', correct: true, why: 'La cuenta lineal reparte bien, pero el vecino es predecible: se ven rayas.' },
        { id: 'yes', label: 'Sí, con eso alcanza', why: 'Mirá el gráfico de pares: caen sobre rectas, y en la imagen se ven.' },
        { id: 'faster', label: 'No, porque es más lenta', why: 'Es más barata; el problema es el patrón.' },
      ],
    },
    {
      id: 'sin',
      prompt: 'El clásico fract(sin(dot(p, …)) * 43758.5453) puede dar imágenes distintas en distintas GPU. ¿Por qué?',
      step: 3,
      options: [
        { id: 'prec', label: 'sin de números grandes y la multiplicación pierden precisión de forma distinta en cada GPU', correct: true, why: 'Es el problema de la lección de precisión: fract amplifica los últimos bits, que cada GPU calcula a su manera.' },
        { id: 'rand', label: 'Porque sin tiene una parte al azar', why: 'sin es determinista; lo que varía es su precisión.' },
        { id: 'never', label: 'No puede: siempre da lo mismo', why: 'En la práctica cambia entre GPU. Por eso acá usamos un hash de enteros, exacto en todos lados.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Grano de película',
      body: (
        <>
          El grano que le da textura analógica a un hero o a un post-procesado es un hash del píxel <b>y del número de frame</b>: un valor nuevo por píxel 24 veces por segundo, sumado al color. Sin el frame en la entrada, el grano queda quieto.
        </>
      ),
      code: 'uvec2 q = uvec2(gl_FragCoord.xy);\nuint n = lowbias32(q.x ^ lowbias32(q.y ^ uint(uFrame)));\ncol += (float(n) / 4294967295.0 - 0.5) * uAmount;',
      Demo: FilmGrain,
    },
    {
      tag: 'Motores 3D',
      title: 'Mil árboles distintos con una malla',
      body: (
        <>
          Con instancing se dibuja una sola malla miles de veces en un draw call. Para que no sean clones, el vertex shader hashea el número de instancia (<code>gl_InstanceID</code>) y saca de ahí alto, giro y color. Es determinista: el bosque es el mismo en cada frame.
        </>
      ),
      code: 'uint h = lowbias32(uint(gl_InstanceID));\nfloat height = 0.6 + 0.8 * float(h & 0xFFFFu) / 65535.0;',
      Demo: HashForest,
    },
    {
      tag: 'Web',
      title: 'Dithering contra las bandas',
      body: (
        <>
          Un degradé oscuro de fondo se ve en <b>escalones</b>: con 8 bits por canal hay solo 256 niveles. Sumar un hash por píxel de ±medio nivel antes de escribir el color rompe los bordes de cada banda y el ojo ve un degradé liso.
        </>
      ),
      code: 'col += (hash(floor(gl_FragCoord.xy)) - 0.5) / 255.0;',
    },
  ],
  video: { title: 'Random', source: 'The Book of Shaders, cap. 10 (en inglés)', url: 'https://thebookofshaders.com/10/' },
  links: [{ label: 'Chris Wellons: Prospecting for hash functions (de donde sale lowbias32)', url: 'https://nullprogram.com/blog/2018/07/31/' }],
})
