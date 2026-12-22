'use client'
import { Dot, Plot2D, Polygon, Text } from '@/components/viz/plot2d'
import { PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { f32, fract, length, mix3, smoothstep } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'
import { ink } from './12-patrones'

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
          Cada punto es (valor de una celda, valor de la de al lado). {s.hash === 'linear' ? 'Caen sobre rectas: el vecino es predecible.' : 'Llenan el cuadrado: el vecino no dice nada.'}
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
    { caption: <>Queremos un número al azar por celda. Primer intento: una cuenta lineal con el id de la celda.</>, state: { ...initial, focus: 'hash' }, duration: 5.5 },
    { caption: <>Se ven diagonales: celdas vecinas dan valores relacionados. El gráfico lo confirma: los pares caen sobre rectas.</>, state: { focus: 'hash' }, duration: 6 },
    { caption: <>Un hash de verdad mezcla los bits del id (xor, corrimientos, multiplicaciones). Ya no queda relación visible: los pares llenan el cuadrado.</>, state: { hash: 'uint' }, duration: 7 },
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
      step: 3,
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
      step: 2,
      options: [
        { id: 'prec', label: 'sin de números grandes y la multiplicación pierden precisión de forma distinta en cada GPU', correct: true, why: 'Es el problema de la lección de precisión: fract amplifica los últimos bits, que cada GPU calcula a su manera.' },
        { id: 'rand', label: 'Porque sin tiene una parte al azar', why: 'sin es determinista; lo que varía es su precisión.' },
        { id: 'never', label: 'No puede: siempre da lo mismo', why: 'En la práctica cambia entre GPU. Por eso acá usamos un hash de enteros, exacto en todos lados.' },
      ],
    },
  ],
  video: { title: 'Random', source: 'The Book of Shaders, cap. 10 (en inglés)', url: 'https://thebookofshaders.com/10/' },
  links: [{ label: 'Chris Wellons: Prospecting for hash functions (de donde sale lowbias32)', url: 'https://nullprogram.com/blog/2018/07/31/' }],
})
