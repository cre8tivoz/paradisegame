import * as THREE from 'three'

/**
 * Billboard sprite — a character cut from a reference sheet, always facing the
 * camera (the classic 2.5D trick). Supports swapping between up to three cut
 * views (front / three-quarter / profile) based on the camera's yaw relative
 * to the character's facing, so a character turning reads as turning.
 *
 * Views are loaded once via a shared texture cache keyed by sprite id, so the
 * whole cast shares a handful of textures instead of one per instance.
 */

export interface SpriteViews {
  front: string
  threequarter: string
  profile: string
}

export const SPRITE_PATHS: Record<string, SpriteViews> = {
  // Miller and Moretti use clean cut-outs of the same sheets: the grey paper
  // band along the top and bottom edges is keyed out so the sprites sit on
  // dark interiors without a torn-paper backdrop.
  miller: {
    front: '/sprites/miller-front-clean.png',
    threequarter: '/sprites/miller-threequarter-clean.png',
    profile: '/sprites/miller-profile-clean.png',
  },
  moretti: {
    front: '/sprites/moretti-front-clean.png',
    threequarter: '/sprites/moretti-threequarter-clean.png',
    profile: '/sprites/moretti-profile-clean.png',
  },
  // Rosie and Mark use clean cut-outs too, so the torn-paper corners of the
  // sheets do not show in the lodge lobby. Rosie's glasses on top of her head
  // are kept.
  rosie: {
    front: '/sprites/rosie-front-clean.png',
    threequarter: '/sprites/rosie-threequarter-clean.png',
    profile: '/sprites/rosie-profile-clean.png',
  },
  crystal: {
    front: '/sprites/crystal-front.webp',
    threequarter: '/sprites/crystal-threequarter.webp',
    profile: '/sprites/crystal-profile.webp',
  },
  mark: {
    front: '/sprites/mark-front-clean.png',
    threequarter: '/sprites/mark-threequarter-clean.png',
    profile: '/sprites/mark-profile-clean.png',
  },
  // Sterling uses a clean cut-out too: the torn-paper corners and the grey
  // strip under his shoes are keyed out so he sits on the dark office floor.
  sterling: {
    front: '/sprites/sterling-front-clean.png',
    threequarter: '/sprites/sterling-threequarter-clean.png',
    profile: '/sprites/sterling-profile-clean.png',
  },
  victor: {
    front: '/sprites/victor-front.webp',
    threequarter: '/sprites/victor-threequarter.webp',
    profile: '/sprites/victor-profile.webp',
  },
  // The barman at Mahoney's Bar. One front-facing cut, used for every view:
  // he stays behind the counter looking out at the room.
  barman: {
    front: '/sprites/barman-front.png',
    threequarter: '/sprites/barman-front.png',
    profile: '/sprites/barman-front.png',
  },
  // Mr Barrow, the branch manager at the National Bank. One front-facing cut,
  // used for every view: he stays behind the counter looking out at the room.
  barrow: {
    front: '/sprites/barrow-front.png',
    threequarter: '/sprites/barrow-front.png',
    profile: '/sprites/barrow-front.png',
  },
}

const textureCache = new Map<string, THREE.Texture>()

function loadTexture(path: string): Promise<THREE.Texture> {
  const cached = textureCache.get(path)
  if (cached !== undefined) return Promise.resolve(cached)
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      path,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        tex.minFilter = THREE.LinearFilter
        tex.magFilter = THREE.LinearFilter
        textureCache.set(path, tex)
        resolve(tex)
      },
      undefined,
      (err) => reject(err),
    )
  })
}

export class Billboard {
  readonly root: THREE.Group
  readonly mesh: THREE.Mesh
  private readonly materials: {
    front: THREE.MeshBasicMaterial
    threequarter: THREE.MeshBasicMaterial
    profile: THREE.MeshBasicMaterial
  }

  /** World-space facing in radians (0 = facing +Z). Drives view selection. */
  facing = 0
  /** Height of the sprite in world units. Width derives from aspect. */
  height = 1.8
  /** Shadow disc under the figure, so a sprite reads as standing on the floor. */
  readonly shadow: THREE.Mesh

  private scaleFactor = 1
  private poseBob = 0
  private poseCrouch = 0

  private constructor(
    _views: SpriteViews,
    front: THREE.MeshBasicMaterial,
    threequarter: THREE.MeshBasicMaterial,
    profile: THREE.MeshBasicMaterial,
    shadowMat: THREE.MeshBasicMaterial,
  ) {
    this.materials = { front, threequarter, profile }

    this.root = new THREE.Group()
    this.root.name = 'billboard'

    // Root sits at foot level. The plane is raised by half its height so the
    // feet rest on y = 0 of the root, not the middle of the sprite.
    const geom = new THREE.PlaneGeometry(1, 1)
    const mesh = new THREE.Mesh(geom, front)
    mesh.name = 'sprite-plane'
    mesh.position.y = this.height / 2
    mesh.renderOrder = 10
    this.mesh = mesh
    this.root.add(mesh)

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 20),
      shadowMat,
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.02
    shadow.renderOrder = 5
    this.shadow = shadow
    this.root.add(shadow)
  }

  static async create(spriteId: string, opts: { height?: number; scale?: number } = {}): Promise<Billboard> {
    const views = SPRITE_PATHS[spriteId]
    if (views === undefined) throw new Error(`Unknown sprite "${spriteId}"`)
    const [front, threequarter, profile] = await Promise.all([
      loadTexture(views.front),
      loadTexture(views.threequarter),
      loadTexture(views.profile),
    ])
    const mk = (tex: THREE.Texture): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, depthWrite: false })
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })
    const bb = new Billboard(views, mk(front), mk(threequarter), mk(profile), shadowMat)
    bb.height = opts.height ?? bb.height
    bb.setScale(opts.scale ?? 1)
    return bb
  }

  setScale(s: number): void {
    const mat = this.materials.front
    const img = mat.map?.image
    let aspect = 0.5
    if (img && typeof img === 'object' && 'width' in img && 'height' in img) {
      aspect = (img as { width: number; height: number }).width / (img as { width: number; height: number }).height
    }
    const w = this.height * aspect * s
    this.scaleFactor = s
    this.mesh.scale.set(w, this.height * s, 1)
    this.shadow.scale.set(s, s, s)
    this.shadow.position.y = 0.02
    this.applyPlaneHeight()
  }

  /**
   * Small procedural pose for walking and crouching. `bob` lifts the plane a
   * little; `crouch` in 0..1 squashes it from the feet without sinking the
   * shadow below the floor.
   */
  setPose(bob: number, crouch: number): void {
    this.poseBob = bob
    this.poseCrouch = THREE.MathUtils.clamp(crouch, 0, 1)
    this.applyPlaneHeight()
  }

  private applyPlaneHeight(): void {
    const h = this.height * this.scaleFactor
    const squash = 1 - this.poseCrouch * 0.14
    this.mesh.scale.y = h * squash
    this.mesh.position.y = (h * squash) / 2 + this.poseBob
  }

  setPosition(x: number, y: number, z: number): void {
    this.root.position.set(x, y, z)
  }

  /**
   * Pick the view that best matches the camera angle relative to the
   * character's facing. 0 = facing the camera (front view), ±90 = side
   * (profile), in between = three-quarter.
   */
  update(cameraYaw: number): void {
    // Relative angle of camera to character facing
    let rel = cameraYaw - this.facing
    // Normalise to [-π, π]
    while (rel > Math.PI) rel -= Math.PI * 2
    while (rel < -Math.PI) rel += Math.PI * 2
    // Billboard plane itself always faces camera: set the plane's yaw so the
    // texture's "front" (character facing forward in the image) points the
    // right way. Plane faces +Z by default; rotate to face the camera.
    this.mesh.rotation.y = cameraYaw + Math.PI
    // Select view by how close the camera is to the character's facing
    const abs = Math.abs(rel)
    let mat: THREE.MeshBasicMaterial
    if (abs > Math.PI * 0.62) {
      mat = this.materials.profile
    } else if (abs > Math.PI * 0.3) {
      mat = this.materials.threequarter
    } else {
      mat = this.materials.front
    }
    if (this.mesh.material !== mat) {
      this.mesh.material = mat
    }
    // Mirror for the "other side" — the cut sheets only have left views.
    // When the camera is to the character's right, flip the plane so the
    // three-quarter/profile view reads from the correct side.
    const flip = rel < 0 ? -1 : 1
    this.mesh.scale.x = Math.abs(this.mesh.scale.x) * flip
  }
}
