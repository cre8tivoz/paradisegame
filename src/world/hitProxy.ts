import { BoxGeometry, Mesh, MeshBasicMaterial, type Object3D } from 'three'

export type Storey = 0 | 1

/**
 * Invisible hit volumes. The material never renders, but the mesh stays in the
 * scene so a ray can find it. Generous boxes keep mouse and touch selection
 * reliable on small props.
 */

const proxyMaterial = new MeshBasicMaterial({ visible: false })

export function createHitProxy(
  id: string,
  size: readonly [number, number, number],
  position: readonly [number, number, number],
  storey: Storey,
  parent: Object3D,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(size[0], size[1], size[2]), proxyMaterial)
  mesh.position.set(position[0], position[1], position[2])
  mesh.name = `hit:${id}`
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.userData = { kind: 'proxy', storey, interactableId: id }
  parent.add(mesh)
  return mesh
}
