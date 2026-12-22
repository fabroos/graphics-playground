'use client'
import { Arrow, Dot, Plot2D } from '@/components/viz/plot2d'
import { PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { mix3, mod, smoothstep } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'
import { fbm as fbmOf } from './15-fbm'

type Op = 'none' | 'rotate' | 'wave' | 'warp' | 'warp2'
type Pattern = 'checker' | 'marble'
type S = { op: Op; pattern: Pattern; angle: number; k: number; arrows: boolean; focus: string }
const initial: S = { op: 'none', pattern: 'checker', angle: 0.5, k: 0.15, arrows: true, focus: '' }
const ASPECT = 1.5

const FBM4 = { octaves: 4, gain: 0.5, lac: 2, view: 'gray', focus: '' } as const
/** fBm de 4 octavas, corrido para que las coordenadas queden positivas (el hash usa enteros sin signo). */
const fbm = (x: number, y: number) => fbmOf(FBM4, x + 10, y + 10)
/** Desplazamiento con ruido: un vector de dos fBm distintos, centrado en 0. */
const disp = (x: number, y: number): [number, number] => [(fbm(x, y) - 0.5) * 2, (fbm(x + 5.2, y + 1.3) - 0.5) * 2]

/** A dónde va a leer el patrón el píxel p. */
export function domain(s: S, x: number, y: number): [number, number] {
  switch (s.op) {
    case 'none':
      return [x, y]
    case 'rotate': {
      const c = Math.cos(s.angle), sn = Math.sin(s.angle)
      return [c * x - sn * y, sn * x + c * y]
    }
    case 'wave':
      return [x + s.k * Math.sin(y * 4), y]
    case 'warp': {
      const d = disp(x, y)
      return [x + s.k * d[0], y + s.k * d[1]]
    }
    case 'warp2': {
      const d1 = disp(x, y)
      const d2 = disp(x + s.k * d1[0], y + s.k * d1[1])
      return [x + s.k * d2[0], y + s.k * d2[1]]
    }
  }
}
const CREAM = [0.97, 0.94, 0.86], TEAL = [0.1, 0.36, 0.4], DEEP = [0.05, 0.07, 0.16], ORANGE = [0.85, 0.42, 0.15]
export function pattern(s: S, qx: number, qy: number) {
  if (s.pattern === 'checker') return mod(Math.floor(qx * 4) + Math.floor(qy * 4), 2) > 0.5 ? TEAL : CREAM
  const n = fbm(qx * 1.5, qy * 1.5)
  return mix3(mix3(DEEP, ORANGE, smoothstep(0.3, 0.6, n)), CREAM, smoothstep(0.58, 0.8, n))
}

const OP_GLSL: Record<Op, string> = {
  none: `  vec2 q = p;  //@op`,
  rotate: `  float c = cos(uAngle), s = sin(uAngle);  //@op
  vec2 q = mat2(c, s, -s, c) * p;  //@op`,
  wave: `  vec2 q = p + vec2(uK * sin(p.y * 4.0), 0.0);  //@op`,
  warp: `  vec2 q = p + uK * disp(p);  //@op`,
  warp2: `  vec2 q = p + uK * disp(p + uK * disp(p));  //@op`,
}
const PATTERN_GLSL: Record<Pattern, string> = {
  checker: `  float k = mod(floor(q.x * 4.0) + floor(q.y * 4.0), 2.0);  //@pattern
  vec3 col = k > 0.5 ? vec3(0.10, 0.36, 0.40) : vec3(0.97, 0.94, 0.86);  //@pattern`,
  marble: `  float n = fbm(q * 1.5);  //@pattern
  vec3 col = mix(vec3(0.05, 0.07, 0.16), vec3(0.85, 0.42, 0.15), smoothstep(0.30, 0.60, n));  //@pattern
  col = mix(col, vec3(0.97, 0.94, 0.86), smoothstep(0.58, 0.80, n));  //@pattern`,
}

const NOISE_GLSL = `uint lowbias32(uint x) {
  x ^= x >> 16; x *= 0x7feb352du;
  x ^= x >> 15; x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}
float hash(vec2 i) {
  uvec2 q = uvec2(i);
  return float(lowbias32(q.x ^ lowbias32(q.y))) / 4294967295.0;
}
vec2 grad(vec2 i) {
  float a = 6.2831853 * hash(i);
  return vec2(cos(a), sin(a));
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(grad(i), f);
  float b = dot(grad(i + vec2(1, 0)), f - vec2(1, 0));
  float c = dot(grad(i + vec2(0, 1)), f - vec2(0, 1));
  float d = dot(grad(i + vec2(1, 1)), f - vec2(1, 1));
  return 0.5 + 0.7071 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// fBm de 4 octavas (lección anterior), corrido a coordenadas positivas
float fbm(vec2 p) {
  p += 10.0;
  float v = 0.5, amp = 1.0, freq = 1.0;
  for (int i = 0; i < 4; i++) {
    v += amp * (noise(p * freq + vec2(17.0, 31.0) * float(i)) - 0.5);
    amp *= 0.5;
    freq *= 2.0;
  }
  return v;
}
vec2 disp(vec2 p) {  //@disp
  return (vec2(fbm(p), fbm(p + vec2(5.2, 1.3))) - 0.5) * 2.0;  //@disp
}  //@disp`

const usesNoise = (s: S) => s.pattern === 'marble' || s.op === 'warp' || s.op === 'warp2'

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
uniform float uAngle;
uniform float uK;
${usesNoise(s) ? `\n${NOISE_GLSL}\n` : ''}
void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);  //@p
${OP_GLSL[s.op]}
${PATTERN_GLSL[s.pattern]}
  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uAngle: s.angle, uK: s.k }),
  twin: (s) => (u, v, res) => {
    const [qx, qy] = domain(s, (u * 2 - 1) * (res[0] / res[1]), v * 2 - 1)
    return pattern(s, qx, qy)
  },
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const pts: Array<[number, number]> = []
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) pts.push([-1.2 + i * 0.3, -0.75 + j * 0.3])
  const dark = s.pattern === 'marble'
  const overlay =
    !target && s.arrows && s.op !== 'none' ? (
      <Plot2D view={{ x: [-ASPECT, ASPECT], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="De dónde lee cada píxel">
        {pts.map((p, i) => {
          const q = domain(s, p[0], p[1])
          const long = Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.02
          return (
            <g key={i}>
              {long && <Arrow from={p} to={q} color={dark ? '#fde68a' : '#be123c'} width={1.6} />}
              <Dot at={p} r={2.6} color={dark ? '#fff' : '#18181b'} />
            </g>
          )
        })}
      </Plot2D>
    ) : null
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="Transformación de p → q">
        <Segmented
          value={s.op}
          onChange={(op) => set({ op, focus: 'op' })}
          size="sm"
          options={[
            { value: 'none', label: 'nada' },
            { value: 'rotate', label: 'rotar' },
            { value: 'wave', label: 'onda' },
            { value: 'warp', label: 'ruido' },
            { value: 'warp2', label: 'ruido ×2' },
          ]}
        />
        {s.op === 'rotate' && <Slider label="uAngle (rad)" value={s.angle} min={-1.5} max={1.5} step={0.05} onChange={(angle) => set({ angle, focus: 'op' })} />}
        {(s.op === 'wave' || s.op === 'warp' || s.op === 'warp2') && <Slider label="uK (cuánto se desplaza)" value={s.k} min={0} max={1.2} step={0.05} onChange={(k) => set({ k, focus: 'op' })} />}
        <Toggle label="Ver de dónde lee cada píxel" value={s.arrows} onChange={(arrows) => set({ arrows })} hint="Punto: el píxel p · punta de la flecha: q, donde lee el patrón" />
      </PanelSection>
      <PanelSection title="Patrón (lee en q)">
        <Segmented value={s.pattern} onChange={(pattern) => set({ pattern, focus: 'pattern' })} size="sm" options={[{ value: 'checker', label: 'tablero' }, { value: 'marble', label: 'fBm' }]} />
        <p className="text-[12px] leading-relaxed text-zinc-500">El patrón no cambia: cambia de dónde lee. Por eso la misma transformación sirve para cualquier patrón.</p>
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

export default defineLesson<S>({
  id: 'm03.16',
  module: 'm03',
  slug: 'transformar-el-dominio',
  number: '03.16',
  title: 'Transformar el dominio (warping)',
  intro: (
    <>
      Un patrón solo lee coordenadas. Si antes de leer se <b>transforman las coordenadas</b> (rotarlas, ondularlas, correrlas con ruido), cambia el dibujo entero sin tocar el patrón. Con ruido se llama <b>domain warping</b>, y de ahí salen mármol, humo y fuego.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>El tablero no sabe nada de la pantalla: solo lee la coordenada que le pasan. Hasta ahora, la del píxel: <code>q = p</code>.</>, state: { ...initial, focus: 'p op' }, duration: 5.5 },
    { caption: <>Rotar <code>p</code> antes de leer rota el dibujo… al revés. Cada flecha va del píxel al lugar donde lee.</>, state: { op: 'rotate', angle: 0.5, focus: 'op' }, duration: 6.5 },
    { caption: <>Una onda: cada fila se corre en x según <code>sin(p.y · 4)</code>. Las rectas se ondulan.</>, state: { op: 'wave', k: 0.15 }, duration: 6 },
    { caption: <>Con <b>ruido</b>: cada píxel lee de un lugar corrido por un fBm. El tablero se deforma como tela.</>, state: { op: 'warp', k: 0.15, focus: 'op disp' }, duration: 6.5 },
    { caption: <>Ahora el patrón es un fBm, leído sin deformar.</>, state: { op: 'none', pattern: 'marble', arrows: false, focus: 'pattern' }, duration: 4.5 },
    { caption: <>El mismo fBm leído en coordenadas corridas por otro fBm: aparecen vetas.</>, state: { op: 'warp', k: 0.8, focus: 'op' }, duration: 6 },
    { caption: <>Y deformando lo ya deformado: mármol, humo. Es la receta de Íñigo Quílez: <code>f(p + f(p + f(p)))</code>.</>, state: { op: 'warp2' }, duration: 7 },
  ],
  comparisons: [
    { id: 'op', label: 'Transformación', options: [{ label: 'Nada', state: { op: 'none' } }, { label: 'Ruido', state: { op: 'warp' } }, { label: 'Ruido ×2', state: { op: 'warp2' } }] },
    { id: 'pattern', label: 'Patrón', options: [{ label: 'Tablero', state: { pattern: 'checker' } }, { label: 'fBm', state: { pattern: 'marble' } }] },
  ],
  challenges: [
    pixelChallenge('tilt', <>Inclinalo como el <b>objetivo</b>, transformando solo las coordenadas.</>, { op: 'none', arrows: false }, { op: 'rotate', angle: 0.6, arrows: false }, ['Es una rotación.', 'Rotar p un ángulo positivo gira el dibujo en sentido horario: 0.6 rad.'], { op: 'rotate', angle: 0.6 }),
    pixelChallenge('wave', <>Mismo tablero, <b>más ondulado</b>.</>, { op: 'wave', k: 0.05, arrows: false }, { op: 'wave', k: 0.2, arrows: false }, ['uK es cuánto se corre cada fila.', 'uK = 0.2.'], { k: 0.2 }),
    pixelChallenge('marble', <>Del fBm con vetas al <b>mármol</b> del objetivo, sin tocar uK.</>, { pattern: 'marble', op: 'warp', k: 0.9, arrows: false }, { pattern: 'marble', op: 'warp2', k: 0.9, arrows: false }, ['El objetivo tiene vetas dentro de las vetas.', 'Deformá dos veces: ruido ×2.'], { op: 'warp2' }),
  ],
  questions: [
    {
      id: 'rot',
      prompt: 'Si rotás p un ángulo a antes de leer el patrón, ¿qué le pasa al dibujo?',
      step: 1,
      options: [
        { id: 'neg', label: 'Rota −a', correct: true, why: 'El píxel lee de donde estaba el dibujo antes: el efecto es la transformación inversa.' },
        { id: 'pos', label: 'Rota a', why: 'Transformar las coordenadas mueve "la lectura", no el dibujo: el dibujo va al revés.' },
        { id: 'none', label: 'Nada: rotar no cambia un tablero', why: 'Un tablero rotado se ve inclinado; solo 90° lo dejaría igual.' },
      ],
    },
    {
      id: 'warp',
      prompt: '¿Qué es domain warping?',
      step: 3,
      options: [
        { id: 'def', label: 'Correr las coordenadas de entrada con una función (como ruido) antes de evaluar el patrón', correct: true, why: 'Se deforma el dominio, no la imagen: el patrón lee de otro lado.' },
        { id: 'post', label: 'Deformar la imagen ya dibujada', why: 'No hay imagen previa: cada píxel calcula de dónde leer.' },
        { id: 'mesh', label: 'Mover los vértices de la malla', why: 'Eso sería en el vertex shader; acá todo es por píxel.' },
      ],
    },
    {
      id: 'cost',
      prompt: 'Con fBm de 4 octavas, ¿cuántas evaluaciones de noise hace por píxel el mármol con ruido ×2?',
      step: 6,
      options: [
        { id: '20', label: '20', correct: true, why: 'Cada disp son 2 fBm (8 noise) y hay dos disp: 16. Más el fBm del patrón: 4. Total 20.' },
        { id: '4', label: '4', why: 'Eso es un solo fBm; el warping agrega varios más.' },
        { id: '8', label: '8', why: 'Eso es un solo disp. Hay dos, y además el patrón.' },
      ],
    },
  ],
  video: { title: 'Domain warping', source: 'Íñigo Quílez (artículo, en inglés)', url: 'https://iquilezles.org/articles/warp/' },
  links: [{ label: 'The Book of Shaders: fBm y domain warping (cap. 13, en inglés)', url: 'https://thebookofshaders.com/13/' }],
})
