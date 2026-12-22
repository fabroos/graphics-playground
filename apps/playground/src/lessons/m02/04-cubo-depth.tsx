'use client'
import { useState } from 'react'
import { createProgram, createVAO, cube, setUniform } from '@pg/gl'
import { mat4, vec4 } from '@pg/math'
import { GLCanvas } from '@/components/viz/glcanvas'
import { Plot2D, Polygon, Text } from '@/components/viz/plot2d'
import { DemoNote, Eq, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type S = { yaw: number; pitch: number; fov: number; depth: boolean; cull: boolean; second: boolean; order: 'big' | 'small' }
const W = 720, H = 480
const initial: S = { yaw: 0.65, pitch: 0.45, fov: 50, depth: true, cull: true, second: true, order: 'big' }

const VS = `#version 300 es
in vec3 aPos;
in vec3 aNormal;
in vec3 aColor;
uniform mat4 uMVP;
uniform mat4 uModel;
out vec3 vColor;
out vec3 vNormal;
void main() {
  vColor = aColor;
  vNormal = mat3(uModel) * aNormal;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`
const FS = `#version 300 es
precision mediump float;
in vec3 vColor;
in vec3 vNormal;
uniform vec3 uTint;
out vec4 outColor;
void main() {
  float light = 0.62 + 0.38 * max(dot(normalize(vNormal), normalize(vec3(0.4, 0.9, 0.5))), 0.0);
  outColor = vec4(vColor * uTint * light, 1.0);
}`

const CUBE = cube()
const BIG = mat4.fromScaling(mat4.create(), [1.3, 1.3, 1.3])
const SMALL = (() => {
  const m = mat4.fromTranslation(mat4.create(), [0.7, 0.35, 0.55])
  mat4.multiply(m, m, mat4.fromRotationY(mat4.create(), 0.6))
  return mat4.multiply(m, m, mat4.fromScaling(mat4.create(), [0.85, 0.85, 0.85]))
})()

export function camera(s: Pick<S, 'yaw' | 'pitch' | 'fov'>) {
  const d = 5.2
  const eye = [d * Math.cos(s.pitch) * Math.sin(s.yaw), d * Math.sin(s.pitch), d * Math.cos(s.pitch) * Math.cos(s.yaw)]
  const view = mat4.lookAt(mat4.create(), eye, [0.15, 0.1, 0.1], [0, 1, 0])
  const proj = mat4.perspective(mat4.create(), (s.fov * Math.PI) / 180, W / H, 0.1, 50)
  return { view, proj, vp: mat4.multiply(mat4.create(), proj, view) }
}

function init(gl: WebGL2RenderingContext) {
  const prog = createProgram(gl, VS, FS)
  const { vao } = createVAO(gl, prog, { aPos: { data: CUBE.positions, size: 3 }, aNormal: { data: CUBE.normals, size: 3 }, aColor: { data: CUBE.colors, size: 3 } }, CUBE.indices)
  return { prog, vao }
}

/** Silueta (envolvente convexa en píxeles) del cubo grande con la cámara dada. */
function silhouette(s: Pick<S, 'yaw' | 'pitch' | 'fov'>) {
  const { vp } = camera(s)
  const mvp = mat4.multiply(mat4.create(), vp, BIG)
  const pts: [number, number][] = []
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
    const c = vec4.transformMat4([0, 0, 0, 0], [x, y, z, 1], mvp)
    pts.push([(c[0] / c[3] * 0.5 + 0.5) * W, (c[1] / c[3] * 0.5 + 0.5) * H])
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: [number, number][] = [], upper: [number, number][] = []
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p) }
  for (const p of pts.slice().reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p) }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const draw = (gl: WebGL2RenderingContext, g: ReturnType<typeof init>) => {
    const { vp } = camera(s)
    gl.viewport(0, 0, W, H)
    gl.clearColor(0.965, 0.965, 0.955, 1)
    gl.clearDepth(1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (s.depth) gl.enable(gl.DEPTH_TEST)
    else gl.disable(gl.DEPTH_TEST)
    if (s.cull) gl.enable(gl.CULL_FACE)
    else gl.disable(gl.CULL_FACE)
    gl.useProgram(g.prog)
    gl.bindVertexArray(g.vao)
    const objects: [ArrayLike<number>, number[]][] = [[BIG, [1, 1, 1]]]
    if (s.second) {
      const small: [ArrayLike<number>, number[]] = [SMALL, [1, 0.78, 0.5]]
      if (s.order === 'big') objects.push(small)
      else objects.unshift(small)
    }
    for (const [model, tint] of objects) {
      setUniform(gl, g.prog, 'uMVP', mat4.multiply(mat4.create(), vp, model))
      setUniform(gl, g.prog, 'uModel', model)
      setUniform(gl, g.prog, 'uTint', tint)
      gl.drawElements(gl.TRIANGLES, CUBE.indices.length, gl.UNSIGNED_SHORT, 0)
    }
  }
  const ghost = challenge?.id === 'fov' ? silhouette({ ...s, fov: 30 }) : null
  return (
    <GLCanvas width={W} height={H} init={init} draw={draw} overlayInteractive={false} onPointer={(dx, dy) => set({ yaw: s.yaw - dx * 0.008, pitch: Math.max(-1.3, Math.min(1.3, s.pitch + dy * 0.008)) })}>
      {ghost && (
        <Plot2D view={{ x: [0, W], y: [0, H] }} width={W} height={H} grid={false} axes={false} transparent ariaLabel="Objetivo">
          <Polygon points={ghost} stroke={C.d} width={2.5} dashed />
          <Text at={[16, H - 24]} color={C.d} size={12}>objetivo: la silueta naranja</Text>
        </Plot2D>
      )}
    </GLCanvas>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const f = 1 / Math.tan((s.fov * Math.PI) / 360)
  const line = (code: string, on = true) => <div className={on ? 'text-zinc-800' : 'text-zinc-400 line-through decoration-zinc-300'}>{code}</div>
  return (
    <div className="space-y-4">
      <PanelSection title="Lo que se ejecuta">
        <pre className="overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11.5px] leading-[1.65] ring-1 ring-inset ring-zinc-200/70">
          {line('gl.clear(COLOR_BUFFER_BIT | DEPTH_BUFFER_BIT)')}
          {line('gl.enable(gl.DEPTH_TEST)', s.depth)}
          {line('gl.enable(gl.CULL_FACE)', s.cull)}
          {line(`// por cada cubo (${s.second ? (s.order === 'big' ? 'grande, chico' : 'chico, grande') : 'solo el grande'}):`)}
          {line('gl.uniformMatrix4fv(uMVP, false, P·V·M)')}
          {line('gl.drawElements(gl.TRIANGLES, 36, ...)')}
        </pre>
      </PanelSection>
      <PanelSection title="Estado">
        <Toggle label="DEPTH_TEST" value={s.depth} onChange={(depth) => set({ depth })} hint="Gana el fragmento más cercano." />
        <Toggle label="CULL_FACE" value={s.cull} onChange={(cull) => set({ cull })} hint="Descarta caras de espaldas." />
        <Toggle label="Segundo cubo" value={s.second} onChange={(second) => set({ second })} />
        {s.second && <Segmented value={s.order} onChange={(order) => set({ order })} size="sm" options={[{ value: 'big', label: 'Grande primero' }, { value: 'small', label: 'Chico primero' }]} />}
      </PanelSection>
      <PanelSection title="Cámara">
        <Slider label="fov" value={s.fov} min={15} max={110} step={0.5} format={(v) => `${v.toFixed(1)}°`} onChange={(fov) => set({ fov })} />
        <Eq>
          P[1][1] = 1 / tan(fov/2) = {fmt(f, 2)}
        </Eq>
        <Slider label="girar" value={s.yaw} min={-3.14} max={3.14} step={0.01} onChange={(yaw) => set({ yaw })} />
        <Slider label="altura" value={s.pitch} min={-1.3} max={1.3} step={0.01} onChange={(pitch) => set({ pitch })} />
        <p className="text-[12px] text-zinc-500">También podés arrastrar sobre el canvas para orbitar.</p>
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

type Side = 'front' | 'back' | 'double'
const CARDS = 8, RING = 2.3
const EYE = [0, 2.4, 7.2]
/** Base de la cámara (mira al centro del anillo). */
const CAM = (() => {
  const f = [-EYE[0], -EYE[1] + 0.2, -EYE[2]]
  const fl = Math.hypot(f[0], f[1], f[2])
  const fwd = f.map((v) => v / fl)
  const right = [-fwd[2], 0, fwd[0]].map((v, _, a) => v / Math.hypot(a[0], a[2]))
  const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]]
  return { fwd, right, up }
})()
const project = (p: number[]): [number, number, number] => {
  const d = [p[0] - EYE[0], p[1] - EYE[1], p[2] - EYE[2]]
  const dot = (a: number[]) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2]
  const z = dot(CAM.fwd)
  return [dot(CAM.right) / z, dot(CAM.up) / z, z]
}

/** Las cartas del carrusel, proyectadas y ordenadas de atrás hacia adelante. */
function carousel(rot: number) {
  return Array.from({ length: CARDS }, (_, i) => {
    const th = ((rot + (i * 360) / CARDS) * Math.PI) / 180
    const c = [RING * Math.sin(th), 0, RING * Math.cos(th)]
    const t = [Math.cos(th), 0, -Math.sin(th)]
    const corner = (sx: number, sy: number) => [c[0] + t[0] * 0.8 * sx, c[1] + 1.05 * sy, c[2] + t[2] * 0.8 * sx]
    const pts = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)].map(project)
    let area = 0
    for (let k = 0; k < 4; k++) area += pts[k][0] * pts[(k + 1) % 4][1] - pts[(k + 1) % 4][0] * pts[k][1]
    return { i, pts: pts.map((p) => [p[0], p[1]] as [number, number]), front: area > 0, depth: project(c)[2], center: project(c) }
  }).sort((a, b) => b.depth - a.depth)
}

/** material.side en un carrusel de cartas: con FrontSide, las de atrás se descartan antes de rasterizar. */
function CardCarousel() {
  const [rot, setRot] = useState(14)
  const [side, setSide] = useState<Side>('front')
  const cards = carousel(rot)
  const drawn = cards.filter((c) => side === 'double' || (side === 'front') === c.front)
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-1 pt-3">
        <Segmented size="sm" value={side} onChange={setSide} options={[{ value: 'front', label: 'FrontSide' }, { value: 'back', label: 'BackSide' }, { value: 'double', label: 'DoubleSide' }]} />
        <span className="font-mono text-[12px] text-zinc-600">
          dibujadas {drawn.length} de {CARDS}
        </span>
      </div>
      <Plot2D view={{ x: [-0.6, 0.6], y: [-0.35, 0.25] }} width={560} height={280} grid={false} axes={false} ariaLabel="Un carrusel de cartas: las de espaldas se descartan">
        {cards.map((c) => {
          const visible = side === 'double' || (side === 'front') === c.front
          if (!visible) return <Polygon key={c.i} points={c.pts} stroke="#d4d4d8" width={1} dashed />
          return (
            <g key={c.i}>
              <Polygon points={c.pts} fill={c.front ? `hsl(${(c.i * 45 + 210) % 360} 62% 62%)` : '#e4e4e7'} stroke={c.front ? C.ink : '#71717a'} width={1.25} />
              <Text at={[c.center[0], c.center[1]]} anchor="middle" dy={4} size={11} color={c.front ? '#fff' : '#52525b'} halo="none" weight={700} mono={false}>
                {c.front ? `${c.i + 1}` : 'dorso'}
              </Text>
            </g>
          )
        })}
      </Plot2D>
      <div className="px-4">
        <Slider label="girar el carrusel" value={rot} min={0} max={360} step={1} format={(v) => `${v.toFixed(0)}°`} onChange={setRot} />
      </div>
      <DemoNote>girá y cambiá el side · FrontSide: las cartas de espaldas (punteadas) se descartan sin rasterizar un solo píxel</DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.04',
  module: 'm02',
  slug: 'cubo-y-depth',
  number: '02.04',
  title: 'Un cubo: profundidad y culling',
  intro: (
    <>
      En 3D, varios triángulos caen en el mismo píxel. ¿Cuál se ve? El <b>depth buffer</b> guarda, por píxel, la distancia del fragmento más cercano; el <b>culling</b> descarta las caras de espaldas antes de rasterizar. Todo en WebGL2 real.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un cubo son 12 triángulos. La matriz <code>P · V · M</code> los lleva de su espacio a la pantalla.</>, state: { ...initial, second: false }, duration: 4.5 },
    { caption: <>Cambiando la vista (V), la cámara gira alrededor.</>, state: { yaw: 1.9 }, duration: 4.5, tween: 3.5 },
    { caption: <>Apaguemos depth test y culling: cada triángulo pisa al anterior, en el <b>orden del buffer</b>. Las caras de atrás tapan a las de adelante.</>, state: { depth: false, cull: false }, duration: 5.5 },
    { caption: <>Con <b>culling</b>, las caras de espaldas se descartan. El cubo es <b>convexo</b> (sin entrantes ni huecos): sus caras de frente nunca se tapan entre sí, así que para un solo objeto así, alcanza.</>, state: { cull: true }, duration: 6 },
    { caption: <>Pero con dos objetos que se cruzan, gana <b>el último dibujado</b>, esté adelante o atrás.</>, state: { second: true, order: 'big', yaw: 0.85 }, duration: 5, tween: 2 },
    { caption: <>Con el <b>depth test</b>, cada píxel guarda su profundidad y gana el más cercano, sin importar el orden. Mirá dónde se cruzan.</>, state: { depth: true }, duration: 5.5 },
    { caption: <>El <b>fov</b> es el ángulo de visión. Más grande: más perspectiva, todo más chico.</>, state: { fov: 95 }, duration: 4, tween: 2.5 },
    { caption: <>Más chico: zoom de teleobjetivo, casi sin perspectiva.</>, state: { fov: 24 }, duration: 4, tween: 2.5 },
    { caption: <>Arrastrá sobre el canvas para orbitar y probá romperlo.</>, state: { fov: 50, yaw: 0.65 }, duration: 4, tween: 2 },
  ],
  comparisons: [
    { id: 'depth', label: 'Rompelo', options: [{ label: 'Depth test', state: { depth: true, second: true } }, { label: 'Sin depth test', state: { depth: false, second: true } }] },
    { id: 'order', label: 'Sin depth, el orden manda', options: [{ label: 'Grande primero', state: { depth: false, second: true, order: 'big' } }, { label: 'Chico primero', state: { depth: false, second: true, order: 'small' } }] },
  ],
  challenges: [
    {
      id: 'fix',
      goal: <>Los cubos se pisan mal. <b>Arreglalo con el estado de GL</b> (sin sacar el segundo cubo).</>,
      setup: { depth: false, cull: false, second: true, order: 'big', fov: 50, yaw: 0.65, pitch: 0.45 },
      score: (s) => (!s.second ? 0 : s.depth ? 1 : s.cull ? 0.4 : 0.1),
      solved: (s) => s.second && s.depth,
      readout: (s) => <>{s.depth ? 'depth test activo' : 'sin depth test'}</>,
      hints: ['El problema es qué fragmento gana cuando dos caen en el mismo píxel.', 'Activá DEPTH_TEST. Culling solo no alcanza con dos objetos.'],
      solution: { depth: true, cull: true },
    },
    {
      id: 'fov',
      goal: <>Ajustá el <b>fov</b> para que el cubo grande coincida con la silueta naranja.</>,
      setup: { fov: 75, depth: true, cull: true, second: false, yaw: 0.65, pitch: 0.45 },
      score: (s) => 1 - Math.min(1, Math.abs(s.fov - 30) / 60),
      solved: (s) => Math.abs(s.fov - 30) < 1,
      readout: (s) => <>fov = {fmt(s.fov, 1)}°</>,
      hints: ['La silueta es más grande: hay que hacer zoom.', 'Bajar el fov acerca. Probá alrededor de 30°.'],
      solution: { fov: 30 },
    },
    {
      id: 'convex',
      goal: <>Con <b>depth test apagado</b> y un solo cubo, hacé que se vea bien.</>,
      setup: { depth: false, cull: false, second: false, fov: 50, yaw: 1.9, pitch: 0.45 },
      score: (s) => (s.depth || s.second ? 0 : s.cull ? 1 : 0.2),
      solved: (s) => !s.depth && !s.second && s.cull,
      readout: (s) => <>{s.cull ? 'culling activo' : 'sin culling'}</>,
      hints: ['Las caras que se ven mal son las de atrás.', 'En un objeto convexo, las caras de frente nunca se tapan entre sí.'],
      solution: { cull: true },
    },
  ],
  questions: [
    {
      id: 'depth',
      prompt: '¿Qué guarda el depth buffer?',
      step: 5,
      options: [
        { id: 'z', label: 'La profundidad del fragmento más cercano en cada píxel', correct: true, why: 'Un fragmento nuevo pasa solo si está más cerca que lo guardado.' },
        { id: 'order', label: 'El orden en que hay que dibujar los triángulos', why: 'Justamente evita tener que ordenarlos (para objetos opacos).' },
        { id: 'color', label: 'Un color por píxel para el fondo', why: 'Ese es el color buffer.' },
      ],
    },
    {
      id: 'convex',
      prompt: 'Un solo cubo se ve bien sin depth test si activás culling. ¿Por qué?',
      step: 3,
      options: [
        { id: 'convex', label: 'En un objeto convexo, las caras de frente nunca se tapan entre sí', correct: true, why: 'Al descartar las de atrás, lo que queda no se superpone.' },
        { id: 'depth', label: 'Porque el culling también escribe profundidad', why: 'El culling no toca el depth buffer: descarta antes de rasterizar.' },
        { id: 'luck', label: 'Por el orden en que se listan los vértices del cubo', why: 'Con culling, cualquier orden funciona para un convexo.' },
      ],
    },
    {
      id: 'fov',
      prompt: 'Si bajás el fov de la proyección…',
      step: 7,
      options: [
        { id: 'zoom', label: 'Los objetos se ven más grandes y con menos perspectiva', correct: true, why: 'Es un teleobjetivo: ángulo de visión más chico.' },
        { id: 'far', label: 'Los objetos se alejan de la cámara', why: 'La cámara no se mueve; cambia cuánto del mundo entra en pantalla.' },
        { id: 'clip', label: 'Se recortan los objetos cercanos', why: 'Eso depende del plano near (el corte más cercano de la cámara), no del fov.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Un carrusel de cartas: material.side',
      body: (
        <>
          En una galería 3D de cartas en anillo, las de atrás quedan de espaldas. Con <code>FrontSide</code> (el default de three.js) se descartan por culling y no gastan píxeles; si querés ver el dorso, <code>DoubleSide</code> apaga el culling para ese material.
        </>
      ),
      code: 'card.material.side = THREE.DoubleSide // el default es FrontSide',
      Demo: CardCarousel,
    },
    {
      tag: 'Motores 3D',
      title: 'z-fighting: un afiche pegado a la pared',
      body: (
        <>
          Un decal (un afiche, una mancha) a la <b>misma profundidad</b> que la pared: el depth test no tiene un ganador claro y, píxel a píxel, el redondeo elige uno u otro. Salen rayas que titilan al mover la cámara. Se separa un poquito o se corre su profundidad con polygonOffset.
        </>
      ),
      code: 'decal.material.polygonOffset = true\ndecal.material.polygonOffsetFactor = -1 // gana el depth test',
    },
    {
      tag: 'Web',
      title: 'Hotspots que no tapa el modelo',
      body: (
        <>
          En un configurador de producto, los puntos clickeables tienen que verse aunque queden detrás de la pieza. Se les apaga el depth test y se dibujan al final, encima de todo.
        </>
      ),
      code: 'hotspot.material.depthTest = false\nhotspot.renderOrder = 999 // se dibuja último',
    },
  ],
  video: { title: 'Depth testing', source: 'LearnOpenGL (artículo)', url: 'https://learnopengl.com/Advanced-OpenGL/Depth-testing' },
  links: [{ label: 'WebGL2 Fundamentals — perspectiva 3D', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-3d-perspective.html' }],
})
