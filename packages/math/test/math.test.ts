import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  clamp, damp, degToRad, derivative, ease, gradient2D, inverseLerp, lerp, mat3, mat4, quat, remap,
  signedArea2D, smoothstep, triangleArea, vec2, vec3, winding2D, wrapAngle, barycentric2D,
} from '../src/index.ts'

const close = (a: ArrayLike<number>, b: ArrayLike<number>, eps = 1e-5) => {
  expect(a.length).toBe(b.length)
  for (let i = 0; i < a.length; i++) expect(a[i]).toBeCloseTo(b[i], -Math.log10(eps))
}
const rand = (() => {
  let s = 1234567
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
})()

describe('escalares', () => {
  it('lerp / inverseLerp / remap son coherentes', () => {
    expect(lerp(2, 10, 0.25)).toBe(4)
    expect(inverseLerp(2, 10, 4)).toBe(0.25)
    expect(inverseLerp(3, 3, 3)).toBe(0)
    for (let i = 0; i < 50; i++) {
      const v = rand() * 10
      expect(remap(remap(v, -10, 10, 0, 1), 0, 1, -10, 10)).toBeCloseTo(v, 9)
    }
  })
  it('clamp y smoothstep en los bordes', () => {
    expect(clamp(5, 0, 1)).toBe(1)
    expect(smoothstep(0, 1, -1)).toBe(0)
    expect(smoothstep(0, 1, 0.5)).toBe(0.5)
    expect(smoothstep(0, 1, 2)).toBe(1)
  })
  it('damp es independiente del frame rate', () => {
    const twoSteps = damp(damp(0, 10, 5, 1 / 30), 10, 5, 1 / 30)
    const oneStep = damp(0, 10, 5, 1 / 15)
    expect(twoSteps).toBeCloseTo(oneStep, 10)
  })
  it('wrapAngle queda en (-π, π]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI)
    expect(wrapAngle(-Math.PI / 2 - 4 * Math.PI)).toBeCloseTo(-Math.PI / 2)
  })
  it('easings: extremos y gain(0.5) = 0.5', () => {
    for (const f of [ease.easeInQuad, ease.easeOutQuad, ease.easeInOutCubic, ease.linear]) {
      expect(f(0)).toBeCloseTo(0)
      expect(f(1)).toBeCloseTo(1)
    }
    expect(ease.gain(0.5, 3)).toBeCloseTo(0.5)
    expect(ease.expImpulse(1 / 4, 4)).toBeCloseTo(1)
    expect(ease.parabola(0.5, 2)).toBeCloseTo(1)
  })
})

describe('vec2 / vec3', () => {
  it('normalize: largo 1 y el cero no da NaN', () => {
    for (let i = 0; i < 20; i++) expect(vec3.length(vec3.normalize([0, 0, 0], [rand(), rand(), rand()]))).toBeCloseTo(1)
    expect(Array.from(vec2.normalize([9, 9], [0, 0]))).toEqual([0, 0])
  })
  it('dot y cross coinciden con three', () => {
    for (let i = 0; i < 20; i++) {
      const a = new THREE.Vector3(rand(), rand(), rand()), b = new THREE.Vector3(rand(), rand(), rand())
      expect(vec3.dot(a.toArray(), b.toArray())).toBeCloseTo(a.dot(b))
      close(vec3.cross([0, 0, 0], a.toArray(), b.toArray()), a.clone().cross(b).toArray())
      expect(vec3.angle(a.toArray(), b.toArray())).toBeCloseTo(a.angleTo(b), 4)
    }
  })
  it('cross es anticonmutativo y perpendicular', () => {
    const a = [1, 2, 3], b = [-2, 0.5, 4]
    const ab = vec3.cross([0, 0, 0], a, b), ba = vec3.cross([0, 0, 0], b, a)
    close(ab, vec3.negate([0, 0, 0], ba))
    expect(vec3.dot(ab, a)).toBeCloseTo(0)
    expect(vec3.dot(ab, b)).toBeCloseTo(0)
  })
  it('ángulo con signo 2D', () => {
    expect(vec2.signedAngle([1, 0], [0, 1])).toBeCloseTo(Math.PI / 2)
    expect(vec2.signedAngle([1, 0], [0, -1])).toBeCloseTo(-Math.PI / 2)
  })
  it('polar ↔ cartesiano ida y vuelta en los 4 cuadrantes', () => {
    for (const t of [0.3, 2, -2, -0.4]) {
      const p = vec2.fromPolar([0, 0], 2, t)
      close(vec2.toPolar([0, 0], p), [2, t])
    }
  })
  it('rotate 90° y proyección', () => {
    close(vec2.rotate([0, 0], [1, 0], Math.PI / 2), [0, 1])
    close(vec2.project([0, 0], [3, 4], [1, 0]), [3, 0])
  })
})

describe('mat4 (oráculo: three.Matrix4)', () => {
  it('layout column-major: la traslación vive en m[12..14]', () => {
    const m = mat4.fromTranslation(mat4.create(), [7, 8, 9])
    expect([m[12], m[13], m[14]]).toEqual([7, 8, 9])
    expect(mat4.getElement(m, 0, 3)).toBe(7)
    close(m, new THREE.Matrix4().makeTranslation(7, 8, 9).elements)
  })
  it('rotaciones, escala y multiply = three', () => {
    close(mat4.fromRotationX(mat4.create(), 0.7), new THREE.Matrix4().makeRotationX(0.7).elements)
    close(mat4.fromRotationY(mat4.create(), -1.2), new THREE.Matrix4().makeRotationY(-1.2).elements)
    close(mat4.fromRotationZ(mat4.create(), 2.1), new THREE.Matrix4().makeRotationZ(2.1).elements)
    const a = new THREE.Matrix4().makeRotationY(0.4).setPosition(1, 2, 3)
    const b = new THREE.Matrix4().makeScale(2, 3, 0.5)
    close(mat4.multiply(mat4.create(), a.elements, b.elements), a.clone().multiply(b).elements)
  })
  it('compose(T, q, S) e invert = three', () => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -0.8, 1.1))
    const t = new THREE.Vector3(1, -2, 0.5), s = new THREE.Vector3(2, 0.5, 1.5)
    const ref = new THREE.Matrix4().compose(t, q, s)
    const m = mat4.compose(mat4.create(), t.toArray(), q.toArray(), s.toArray())
    close(m, ref.elements)
    close(mat4.invert(mat4.create(), m)!, ref.clone().invert().elements, 1e-4)
    expect(mat4.determinant(m)).toBeCloseTo(ref.determinant(), 4)
    const id = mat4.multiply(mat4.create(), m, mat4.invert(mat4.create(), m)!)
    close(id, mat4.create(), 1e-4)
  })
  it('fromEulerXYZ = three Euler XYZ', () => {
    close(mat4.fromEulerXYZ(mat4.create(), 0.3, -0.8, 1.1), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.3, -0.8, 1.1)).elements)
  })
  it('matriz singular → null', () => {
    expect(mat4.invert(mat4.create(), mat4.fromScaling(mat4.create(), [1, 0, 1]))).toBeNull()
  })
  it('lookAt y perspective = cámara de three', () => {
    const cam = new THREE.PerspectiveCamera(50, 1.5, 0.1, 100)
    cam.position.set(3, 2, 5)
    cam.lookAt(0, 0.5, 0)
    cam.updateMatrixWorld()
    close(mat4.lookAt(mat4.create(), [3, 2, 5], [0, 0.5, 0], [0, 1, 0]), cam.matrixWorldInverse.elements, 1e-4)
    close(mat4.perspective(mat4.create(), degToRad(50), 1.5, 0.1, 100), cam.projectionMatrix.elements, 1e-4)
  })
  it('punto (w=1) vs dirección (w=0)', () => {
    const m = mat4.fromTranslation(mat4.create(), [10, 0, 0])
    close(vec3.transformMat4([0, 0, 0], [1, 1, 1], m), [11, 1, 1])
    close(vec3.transformMat4Direction([0, 0, 0], [1, 1, 1], m), [1, 1, 1])
  })
})

describe('mat3 2D', () => {
  it('T·R ≠ R·T (el orden importa)', () => {
    const T = mat3.fromTranslation(mat3.create(), [2, 0]), R = mat3.fromRotation(mat3.create(), Math.PI / 2)
    const TR = mat3.transformPoint2([0, 0], mat3.multiply(mat3.create(), T, R), [1, 0])
    const RT = mat3.transformPoint2([0, 0], mat3.multiply(mat3.create(), R, T), [1, 0])
    close(TR, [2, 1])
    close(RT, [0, 3])
  })
  it('inversa', () => {
    const m = mat3.multiply(mat3.create(), mat3.fromRotation(mat3.create(), 0.7), mat3.fromScaling(mat3.create(), [2, 3]))
    close(mat3.multiply(mat3.create(), m, mat3.invert(mat3.create(), m)!), mat3.create())
  })
})

describe('quat (oráculo: three.Quaternion)', () => {
  it('axis-angle, euler, multiply, rotate', () => {
    const axis = new THREE.Vector3(1, 2, -1).normalize()
    close(quat.fromAxisAngle(quat.create(), axis.toArray(), 1.3), new THREE.Quaternion().setFromAxisAngle(axis, 1.3).toArray())
    const e = new THREE.Euler(0.3, -0.8, 1.1)
    const q = quat.fromEulerXYZ(quat.create(), e.x, e.y, e.z)
    close(q, new THREE.Quaternion().setFromEuler(e).toArray())
    const q2 = quat.fromAxisAngle(quat.create(), [0, 1, 0], 0.5)
    const ref = new THREE.Quaternion().setFromEuler(e).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5))
    close(quat.multiply(quat.create(), q, q2), ref.toArray())
    const v = new THREE.Vector3(0.2, -1, 3)
    close(vec3.transformQuat([0, 0, 0], v.toArray(), q), v.clone().applyQuaternion(new THREE.Quaternion().setFromEuler(e)).toArray())
    close(mat4.fromQuat(mat4.create(), q), new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromEuler(e)).elements)
  })
  it('slerp = three y siempre unitario', () => {
    const a = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.2, 0.3))
    const b = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1, 2, 0.5))
    for (const t of [0, 0.25, 0.5, 0.9, 1]) {
      const q = quat.slerp(quat.create(), a.toArray(), b.toArray(), t)
      close(q, a.clone().slerp(b, t).toArray(), 1e-4)
      expect(quat.length(q)).toBeCloseTo(1)
    }
  })
  it('gimbal lock: con y = 90°, rotar en x o en z da el mismo resultado', () => {
    const y = Math.PI / 2
    const m1 = mat4.fromEulerXYZ(mat4.create(), 0.5, y, 0)
    const m2 = mat4.fromEulerXYZ(mat4.create(), 0, y, 0.5)
    close(m1, m2, 1e-5)
  })
})

describe('cálculo y geometría', () => {
  it('d/dx sin = cos', () => {
    for (const x of [0, 0.5, 2, -3]) expect(derivative(Math.sin, x)).toBeCloseTo(Math.cos(x), 6)
  })
  it('gradiente de x² + 3y', () => {
    close(gradient2D([0, 0], (x, y) => x * x + 3 * y, 2, 5), [4, 3], 1e-4)
  })
  it('área, winding y baricéntricas', () => {
    expect(triangleArea([0, 0, 0], [2, 0, 0], [0, 2, 0])).toBeCloseTo(2)
    expect(signedArea2D([0, 0], [1, 0], [0, 1])).toBeCloseTo(0.5)
    expect(winding2D([0, 0], [0, 1], [1, 0])).toBe('cw')
    const b = barycentric2D([0, 0, 0], [0.25, 0.25], [0, 0], [1, 0], [0, 1])
    close(b, [0.5, 0.25, 0.25])
  })
})
