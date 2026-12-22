/**
 * La cadena de espacios del módulo 04 (lib/spaces.ts), con three.js como oráculo.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { chain, drawnAt, eyeOf, modelMatrix, projMatrix, TARGET, viewMatrix, type Rig } from '@/lib/spaces'

const rig: Rig = { rotY: 0.7, tx: 0.8, ty: -0.3, scale: 1.4, camDist: 6, camYaw: 0.5, camPitch: 0.35, fov: 45, near: 1, far: 10, W: 320, H: 200 }
const close = (a: ArrayLike<number>, b: ArrayLike<number>, eps = 1e-5) => Array.from(a).forEach((v, i) => expect(v).toBeCloseTo(b[i], -Math.log10(eps)))

function threeCamera(r: Rig) {
  const cam = r.ortho ? new THREE.OrthographicCamera(-(r.orthoH! / 2) * (r.W / r.H), (r.orthoH! / 2) * (r.W / r.H), r.orthoH! / 2, -r.orthoH! / 2, r.near, r.far) : new THREE.PerspectiveCamera(r.fov, r.W / r.H, r.near, r.far)
  cam.position.set(...eyeOf(r))
  cam.lookAt(...TARGET)
  cam.updateMatrixWorld()
  cam.updateProjectionMatrix()
  return cam
}

describe('cadena de espacios', () => {
  for (const r of [rig, { ...rig, ortho: true, orthoH: 4 }]) {
    const cam = threeCamera(r)
    it(`${r.ortho ? 'orto' : 'perspectiva'}: vista y proyección = three`, () => {
      close(viewMatrix(r), cam.matrixWorldInverse.elements)
      close(projMatrix(r), cam.projectionMatrix.elements)
    })
    it(`${r.ortho ? 'orto' : 'perspectiva'}: NDC = Vector3.project`, () => {
      const obj = new THREE.Object3D()
      obj.position.set(r.tx, r.ty, 0)
      obj.rotation.y = r.rotY
      obj.scale.setScalar(r.scale)
      obj.updateMatrixWorld()
      close(modelMatrix(r), obj.matrixWorld.elements)
      for (const p of [[0.5, 1.5, 0], [-0.5, 0, 0.5], [0.2, 0.7, -0.4]]) {
        const v = new THREE.Vector3(...p).applyMatrix4(obj.matrixWorld).project(cam)
        close(chain(r, p).ndc, [v.x, v.y, v.z])
      }
    })
  }
  it('las etapas dibujadas coinciden con cada espacio', () => {
    const p = [0.5, 1.5, 0]
    const c = chain(rig, p)
    close(drawnAt(rig, p, 0), p)
    close(drawnAt(rig, p, 1), c.world.slice(0, 3))
    close(drawnAt(rig, p, 2), c.view.slice(0, 3))
    close(drawnAt(rig, p, 3), [c.ndc[0], c.ndc[1], -c.ndc[2]])
  })
})
