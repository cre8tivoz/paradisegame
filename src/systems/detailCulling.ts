import { Box3, type Mesh, type Object3D, type Vector3 } from 'three'

interface Detail {
  readonly object: Object3D
  readonly box: Box3
  /** Dressings on the outside of the house: only drawn from outside. */
  readonly facade: boolean
  /** Left out at the moment. */
  left: boolean
  /** Put away by the story. Nothing here brings it back. */
  gone: boolean
}

/** Walls hide anything further off than this. Metres from Miller. */
const REACH = 8.5
/** More than this above or below him, and there is a floor in the way. */
const STOREY_GAP = 1.6

/**
 * Leaves out furniture Miller could not see: rooms down the hall, the floor
 * above, the inside of the house from across the road. It works on the groups,
 * and the cutaway works on the meshes in them, so the two never argue.
 */
export class DetailCulling {
  private readonly details: Detail[] = []

  constructor(roots: readonly Object3D[], people: readonly Object3D[] = []) {
    for (const object of people) this.details.push({ object, box: new Box3().setFromObject(object), facade: false, left: false, gone: false })
    for (const root of roots) {
      root.updateMatrixWorld(true)
      root.traverse((object) => {
        if (object === root || object.children.length === 0 || (object as Mesh).isMesh) return
        const meshes = object.children.filter((child) => (child as Mesh).isMesh) as Mesh[]
        if (meshes.length === 0 || meshes.length !== object.children.length) return
        const facade = object.name.startsWith('facade.')
        const fixed = meshes.some((mesh) => ['wall', 'floor', 'ceiling', 'scenery', 'proxy'].includes(mesh.userData.kind as string))
        const flight = object.name.startsWith('flight.')
        // Something already hidden belongs to whoever hid it.
        if ((!facade && (fixed || flight)) || !object.visible) return
        this.details.push({ object, box: new Box3().setFromObject(object), facade, left: false, gone: false })
      })
    }
  }

  /** Take something out of the scene for good, or put it back. */
  putAway(object: Object3D, away: boolean): void {
    const detail = this.details.find((entry) => entry.object === object)
    if (detail === undefined) {
      object.visible = !away
      return
    }
    if (detail.gone === away) return
    detail.gone = away
    object.visible = !away && !detail.left
  }

  update(miller: Vector3, outdoors: boolean, all: boolean): void {
    for (const detail of this.details) {
      if (detail.gone) continue
      const { object, box, facade } = detail
      let shown = true
      if (facade) shown = all || outdoors
      else if (!all) {
        const gap = Math.max(box.min.y - (miller.y + 1.8), miller.y - box.max.y, 0)
        const dx = Math.max(box.min.x - miller.x, miller.x - box.max.x, 0)
        const dz = Math.max(box.min.z - miller.z, miller.z - box.max.z, 0)
        shown = gap < STOREY_GAP && Math.hypot(dx, dz) < REACH
      }
      if (shown !== detail.left) continue
      // Only bring back what was left out here. Evidence he has picked up stays gone.
      detail.left = !shown
      object.visible = shown
    }
  }
}
