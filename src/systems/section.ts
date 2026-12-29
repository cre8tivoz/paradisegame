import { Color, DoubleSide, FrontSide, type Material, type Mesh, MeshStandardMaterial } from 'three'

/**
 * Cutting things off level, the way an architect's model is cut.
 *
 * Everything in a `Section` is clipped above one height. What would be hollow
 * inside a cut frame or door is filled with the colour of the cut.
 */

/** What a sawn-through wall looks like: dark, so the plan of the house reads at a glance. */
const CUT_COLOUR = new Color(0x2b231c)

/** Lies on top of every cut wall. */
export const cutFace = new MeshStandardMaterial({ color: CUT_COLOUR, roughness: 0.92, envMapIntensity: 0.4 })

/** Above everything: not cut at all. */
export const UNCUT = 1e3

export class Section {
  /** World height of the cut. */
  readonly height = { value: UNCUT }
  private readonly parts: { readonly mesh: Mesh; readonly whole: Material | Material[]; readonly casts: boolean; readonly bottom: number; readonly top: number; readonly shared: boolean; hid: boolean }[] = []
  private readonly copies = new Map<Material, Material>()

  /** @param shared The story hides and shows it too, so only bring back what was hidden here. */
  add(mesh: Mesh, bottom: number, top: number, shared = false): void {
    this.parts.push({ mesh, whole: mesh.material, casts: mesh.castShadow, bottom, top, shared, hid: false })
  }

  get meshes(): Mesh[] {
    return this.parts.map((part) => part.mesh)
  }

  /** Put every mesh in its cut material. Returns a way to put them back. */
  dressCut(): () => void {
    const worn = this.parts.map(({ mesh }) => mesh.material)
    for (const { mesh, whole } of this.parts) mesh.material = this.copy(whole)
    return () => this.parts.forEach(({ mesh }, i) => (mesh.material = worn[i]!))
  }

  /** Cut at `height`. Whatever is wholly above it is left out, whatever is wholly below is untouched. */
  cutAt(height: number): void {
    this.height.value = height
    for (const part of this.parts) {
      const { mesh, whole, casts, bottom, top } = part
      const shown = bottom < height - 0.002
      if (!part.shared) mesh.visible = shown
      else if (part.hid === shown) {
        part.hid = !shown && mesh.visible
        mesh.visible = shown
      }
      const cut = mesh.visible && top > height + 0.002
      mesh.castShadow = casts && !cut
      mesh.material = cut ? this.copy(whole) : whole
    }
  }

  private copy(whole: Material | Material[]): Material | Material[] {
    if (Array.isArray(whole)) return whole.map((material) => this.copy(material) as Material)
    let copy = this.copies.get(whole)
    if (copy === undefined) {
      copy = clipped(whole, this.height)
      this.copies.set(whole, copy)
    }
    return copy
  }
}

/** What a sign or a lamp changes as it flickers or is switched on. */
const LIVE = ['opacity', 'map', 'color', 'emissive', 'emissiveIntensity'] as const

/** Keep a cut copy in step with the original, so lights still work on something that is cut. */
function follow(copy: Material, source: Material): void {
  const original = source as unknown as Record<string, unknown>
  for (const key of LIVE) {
    if (!(key in source)) continue
    Object.defineProperty(copy, key, {
      get: () => original[key],
      set: (value: unknown) => {
        original[key] = value
      },
      enumerable: true,
      configurable: true,
    })
  }
}

/** The same material, but gone above a height. */
function clipped(source: Material, height: { value: number }): Material {
  const copy = source.clone()
  follow(copy, source)
  // The far side of something hollow shows through the cut: paint it as solid.
  const filled = source.side === FrontSide && !source.transparent
  if (filled) copy.side = DoubleSide
  copy.shadowSide = source.shadowSide ?? FrontSide
  copy.onBeforeCompile = (shader) => {
    shader.uniforms.cutHeight = height
    shader.uniforms.cutColour = { value: CUT_COLOUR }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCutHeight;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCutHeight = (modelMatrix * vec4(transformed, 1.0)).y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCutHeight;\nuniform float cutHeight;\nuniform vec3 cutColour;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (vCutHeight > cutHeight) discard;
        ${
          filled
            ? `// Sawn-through insides are one flat colour, so none of the lighting is worked out for them.
        if (!gl_FrontFacing) {
          gl_FragColor = vec4(cutColour * 0.8, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
          return;
        }`
            : ''
        }`,
      )
  }
  copy.customProgramCacheKey = () => `cut:${filled}`
  return copy
}
