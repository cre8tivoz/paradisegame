import { asset } from '../core/asset.ts'
import * as THREE from 'three'
import { POLICE } from '../materials/palette.ts'
import type { WalkableRegion } from './collision.ts'
import { aabb, chamfered, mat, slab, unlit, walk } from './kit.ts'

/**
 * St Kilda Police Station, the after-hours squad room. Chapter 2 opening.
 *
 * A small kit-built diorama in the same language as the lodge: one room, three
 * walls, the terminal desk at the centre and the night window behind it. The
 * camera sits square on the front, so the monitor faces the player and the
 * characters read either side of it.
 *
 * Everything is a primitive against the POLICE palette. The only generated
 * textures are the CRT screen, the station sign, the lino and the night view
 * through the blinds.
 */

export type TerminalStage = 0 | 1 | 2 | 3

export interface PoliceStation {
  readonly group: THREE.Group
  readonly solids: THREE.Box3[]
  readonly floors: WalkableRegion[]
  readonly spawn: THREE.Vector3
  readonly spawnYaw: number
  readonly props: {
    readonly terminal: THREE.Object3D
    readonly files: THREE.Object3D
    readonly board: THREE.Object3D
    readonly window: THREE.Object3D
    readonly printer: THREE.Object3D
    readonly clock: THREE.Object3D
    readonly mug: THREE.Object3D
    readonly complaint: THREE.Object3D
  }
  setTerminalStage(stage: TerminalStage): void
  /** Switch the window and the overnight printout between night and morning. */
  setMorning(morning: boolean): void
  update(elapsed: number): void
}

const X0 = -5.4
const X1 = 5.4
const Z0 = -3.4
const Z1 = 3.8
const H = 3.2
const WALL = 0.14

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    draw(ctx)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function linoTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#5d6b62'
    ctx.fillRect(0, 0, 256, 256)
    // Two-tone checker, worn and low contrast under fluorescent light.
    ctx.fillStyle = '#526057'
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        if ((x + y) % 2 === 0) {
          ctx.fillRect(x * 64, y * 64, 64, 64)
        }
      }
    }
    ctx.strokeStyle = 'rgba(150, 165, 155, 0.18)'
    ctx.lineWidth = 1
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i, 256)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, i)
      ctx.lineTo(256, i)
      ctx.stroke()
    }
    // Scuffs near the desk.
    ctx.fillStyle = 'rgba(22, 26, 24, 0.12)'
    for (let i = 0; i < 20; i += 1) {
      ctx.beginPath()
      ctx.ellipse(20 + ((i * 53) % 216), 30 + ((i * 97) % 196), 8 + (i % 5) * 2, 2, i * 0.4, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 4)
  return tex
}

function nightTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 384, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 384)
    sky.addColorStop(0, '#16294a')
    sky.addColorStop(1, '#2b4567')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 384)
    // Rooftops across the street.
    ctx.fillStyle = '#0c1624'
    ctx.fillRect(0, 250, 512, 134)
    ctx.fillRect(40, 210, 110, 50)
    ctx.fillRect(300, 190, 150, 70)
    ctx.fillRect(360, 172, 24, 18)
    // A few lit windows.
    ctx.fillStyle = 'rgba(255, 210, 140, 0.35)'
    ctx.fillRect(66, 226, 14, 18)
    ctx.fillRect(104, 226, 14, 18)
    ctx.fillRect(330, 208, 16, 20)
    ctx.fillRect(400, 208, 16, 20)
    // Streetlamp haze.
    const glow = ctx.createRadialGradient(420, 150, 4, 420, 150, 150)
    glow.addColorStop(0, 'rgba(255, 222, 164, 0.95)')
    glow.addColorStop(0.3, 'rgba(255, 198, 120, 0.42)')
    glow.addColorStop(1, 'rgba(255, 190, 110, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(260, 0, 252, 330)
    ctx.fillStyle = '#1a1a1a'
    ctx.fillRect(416, 150, 6, 160)
    ctx.fillRect(408, 142, 22, 8)
    // Fine rain streaks against the glass.
    ctx.strokeStyle = 'rgba(190, 210, 230, 0.14)'
    ctx.lineWidth = 1
    for (let i = 0; i < 40; i += 1) {
      const x = (i * 67) % 512
      const y = (i * 41) % 320
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - 6, y + 26)
      ctx.stroke()
    }
  })
}

/** The next morning: cold sky, a low sun, rooftops across Fitzroy Street. */
function morningTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 384, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 384)
    sky.addColorStop(0, '#b3c6d8')
    sky.addColorStop(0.6, '#e7e3d8')
    sky.addColorStop(0.82, '#f7d7a8')
    sky.addColorStop(1, '#f3c894')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 384)
    // Low cloud bands.
    ctx.fillStyle = 'rgba(250, 244, 230, 0.5)'
    ctx.fillRect(0, 100, 512, 18)
    ctx.fillRect(140, 148, 300, 14)
    // Sun rising low on the left, behind the roofs.
    const sunGlow = ctx.createRadialGradient(100, 290, 6, 100, 290, 150)
    sunGlow.addColorStop(0, 'rgba(255, 248, 220, 0.98)')
    sunGlow.addColorStop(0.22, 'rgba(255, 231, 176, 0.75)')
    sunGlow.addColorStop(0.55, 'rgba(255, 214, 150, 0.32)')
    sunGlow.addColorStop(1, 'rgba(255, 205, 140, 0)')
    ctx.fillStyle = sunGlow
    ctx.fillRect(0, 130, 270, 254)
    ctx.fillStyle = 'rgba(255, 246, 216, 0.95)'
    ctx.beginPath()
    ctx.arc(100, 292, 22, 0, Math.PI * 2)
    ctx.fill()
    // Rooftops across the street, lower than the night view so the sky shows.
    ctx.fillStyle = '#44556b'
    ctx.fillRect(0, 306, 512, 78)
    ctx.fillRect(48, 286, 104, 28)
    ctx.fillRect(308, 276, 140, 38)
    ctx.fillRect(366, 260, 22, 16)
    // A few dark windows on the roofs.
    ctx.fillStyle = 'rgba(24, 32, 44, 0.65)'
    for (const [x, y] of [
      [66, 320],
      [110, 320],
      [150, 320],
      [330, 300],
      [372, 300],
      [414, 300],
    ] as const) {
      ctx.fillRect(x, y, 16, 20)
    }
  })
}

/** The overnight printout on Miller's desk: Crystal's 1993 complaint. */
function printoutTexture(): THREE.CanvasTexture {
  return canvasTexture(384, 512, (ctx) => {
    ctx.fillStyle = '#e8e1ca'
    ctx.fillRect(0, 0, 384, 512)
    ctx.strokeStyle = 'rgba(26, 22, 19, 0.3)'
    ctx.lineWidth = 2
    ctx.strokeRect(8, 8, 368, 496)
    ctx.fillStyle = '#1a1613'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = '700 24px "Courier New", monospace'
    ctx.fillText('VICTORIA POLICE', 26, 48)
    ctx.font = '600 15px "Courier New", monospace'
    ctx.fillText('STATEMENT OF COMPLAINT', 26, 74)
    ctx.fillStyle = 'rgba(26, 22, 19, 0.6)'
    ctx.fillRect(26, 88, 332, 2)
    ctx.fillStyle = '#1a1613'
    ctx.font = '16px "Courier New", monospace'
    const lines = [
      'Complainant: Crystal',
      'Other party: V. Rakov',
      'Date: 14 August 1993',
      "Place: Mahoney's Bar",
      'Fitzroy Street, St Kilda',
    ]
    let y = 122
    for (const line of lines) {
      ctx.fillText(line, 26, y)
      y += 28
    }
    ctx.fillStyle = 'rgba(26, 22, 19, 0.72)'
    const widths = [330, 300, 326, 250, 318, 280, 190]
    for (let i = 0; i < widths.length; i += 1) {
      ctx.fillRect(26, y + 10 + i * 20, widths[i]!, 2)
    }
    // Withdrawn stamp, angled across the lower right.
    ctx.save()
    ctx.translate(232, 436)
    ctx.rotate(-0.14)
    ctx.strokeStyle = 'rgba(150, 38, 30, 0.8)'
    ctx.lineWidth = 4
    ctx.strokeRect(-96, -28, 192, 56)
    ctx.fillStyle = 'rgba(150, 38, 30, 0.85)'
    ctx.font = '700 27px "Courier New", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('WITHDRAWN', 0, 1)
    ctx.restore()
  })
}

function signTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 160, (ctx) => {
    ctx.fillStyle = '#1b3a6b'
    ctx.fillRect(0, 0, 1024, 160)
    ctx.strokeStyle = 'rgba(240, 238, 220, 0.75)'
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, 1004, 140)
    ctx.fillStyle = '#f2eedd'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 64px "Segoe UI", Arial, sans-serif'
    ctx.fillText('ST KILDA POLICE STATION', 512, 84)
  })
}

export function buildPoliceStation(): PoliceStation {
  const group = new THREE.Group()
  group.name = 'police-station'
  const solids: THREE.Box3[] = []
  const floors: WalkableRegion[] = []

  // --- Materials ---

  const lino = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: linoTexture(),
    roughness: 0.82,
  })
  const wall = mat(POLICE.wall, 0.94)
  const wainscot = mat(POLICE.wainscot, 0.9)
  const trim = mat(POLICE.trim, 0.82)
  const deskMat = mat(POLICE.desk, 0.78)
  const deskEdge = mat(POLICE.deskEdge, 0.8)
  const metal = mat(POLICE.metal, 0.55, 0.35)
  const cabinetMat = mat(POLICE.cabinet, 0.7, 0.2)
  const beige = mat(POLICE.beige, 0.68)
  const beigeDark = mat(POLICE.beigeDark, 0.7)
  const dark = mat(0x1a1816, 0.72)
  const chairMat = mat(POLICE.chair, 0.85)
  const paper = mat(POLICE.paper, 0.94)
  const cork = mat(POLICE.cork, 0.95)
  const brass = mat(0xb08a4a, 0.42, 0.55)
  const greenDoor = mat(0x3e564b, 0.84)
  const binMat = mat(POLICE.bin, 0.65, 0.25)
  const copBlue = mat(POLICE.copBlue, 0.86)
  const lampGreen = mat(POLICE.lampGreen, 0.55)
  const glassMat = new THREE.MeshStandardMaterial({
    color: POLICE.glass,
    roughness: 0.35,
    transparent: true,
    opacity: 0.45,
  })

  // --- Room shell ---

  slab(group, lino, X0, X1, -0.12, 0, Z0, Z1).receiveShadow = true
  walk(floors, 'floorboard', X0 + 0.35, X1 - 0.35, Z0 + 0.35, Z1 - 0.35, 0)

  // Back wall, two-tone with a dark dado.
  slab(group, wall, X0, X1, 1.05, H, Z1 - WALL, Z1)
  slab(group, wainscot, X0, X1, 0, 1.05, Z1 - WALL - 0.01, Z1 - WALL + 0.03)
  slab(group, trim, X0, X1, 1.02, 1.08, Z1 - WALL - 0.04, Z1 - WALL + 0.04)
  slab(group, trim, X0, X1, 0, 0.13, Z1 - WALL - 0.04, Z1 - WALL)
  solids.push(aabb(X0, X1, 0, H, Z1 - WALL, Z1))

  // Side walls.
  slab(group, wall, X0, X0 + WALL, 1.05, H, Z0, Z1)
  slab(group, wainscot, X0 + WALL - 0.03, X0 + WALL + 0.01, 0, 1.05, Z0, Z1)
  slab(group, trim, X0 + WALL - 0.04, X0 + WALL + 0.04, 1.02, 1.08, Z0, Z1)
  slab(group, trim, X0 + WALL, X0 + WALL + 0.04, 0, 0.13, Z0, Z1)
  solids.push(aabb(X0, X0 + WALL, 0, H, Z0, Z1))

  slab(group, wall, X1 - WALL, X1, 1.05, H, Z0, Z1)
  slab(group, wainscot, X1 - WALL - 0.01, X1 - WALL + 0.03, 0, 1.05, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.04, 1.02, 1.08, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL, 0, 0.13, Z0, Z1)
  solids.push(aabb(X1 - WALL, X1, 0, H, Z0, Z1))

  // A kicked-in front skirting line so the floor has an edge.
  slab(group, trim, X0, X1, -0.1, -0.02, Z0 - 0.04, Z0 + 0.04)

  // Right-wall door, shut, with a frosted pane.
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.02, 0, 2.22, 0.55, 0.67)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.02, 0, 2.22, 1.82, 1.94)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.02, 2.12, 2.22, 0.55, 1.94)
  slab(group, greenDoor, X1 - WALL - 0.035, X1 - WALL + 0.0, 0.02, 2.12, 0.68, 1.82)
  slab(group, glassMat, X1 - WALL - 0.05, X1 - WALL - 0.04, 1.22, 1.9, 0.82, 1.68)
  slab(group, brass, X1 - WALL - 0.08, X1 - WALL - 0.03, 0.98, 1.06, 0.77, 0.85)

  // Wall-mounted fluorescent bar, high on the back wall.
  slab(group, metal, -3.85, -1.25, 3.0, 3.1, Z1 - WALL - 0.1, Z1 - WALL)
  unlit(
    group,
    new THREE.MeshBasicMaterial({ color: 0xf6ffe9, toneMapped: false }),
    -3.75,
    -1.35,
    2.96,
    3.04,
    Z1 - WALL - 0.105,
    Z1 - WALL - 0.09,
  )

  // --- Back-wall furniture: window, noticeboard, clock, sign ---

  // Window: night outside, timber frame, slatted blinds.
  const windowGroup = new THREE.Group()
  windowGroup.name = 'ps-window'
  group.add(windowGroup)
  const WX0 = -4.35
  const WX1 = -2.75
  const WY0 = 1.32
  const WY1 = 2.62
  const WZ = Z1 - WALL - 0.02
  const nightTex = nightTexture()
  const morningTex = morningTexture()
  const windowMat = new THREE.MeshBasicMaterial({ map: nightTex, toneMapped: false })
  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(WX1 - WX0 - 0.12, WY1 - WY0 - 0.12), windowMat)
  windowPane.position.set((WX0 + WX1) / 2, (WY0 + WY1) / 2, WZ)
  windowPane.rotation.y = Math.PI
  windowGroup.add(windowPane)
  // Frame.
  slab(windowGroup, trim, WX0 - 0.08, WX0, WY0 - 0.06, WY1 + 0.08, WZ - 0.06, WZ + 0.02)
  slab(windowGroup, trim, WX1, WX1 + 0.08, WY0 - 0.06, WY1 + 0.08, WZ - 0.06, WZ + 0.02)
  slab(windowGroup, trim, WX0, WX1, WY1, WY1 + 0.08, WZ - 0.06, WZ + 0.02)
  slab(windowGroup, trim, WX0, WX1, WY0 - 0.1, WY0, WZ - 0.06, WZ + 0.02)
  slab(windowGroup, metal, WX0 + 0.06, WX1 - 0.06, (WY0 + WY1) / 2 - 0.025, (WY0 + WY1) / 2 + 0.025, WZ - 0.045, WZ - 0.02)
  slab(windowGroup, metal, (WX0 + WX1) / 2 - 0.025, (WX0 + WX1) / 2 + 0.025, WY0, WY1, WZ - 0.045, WZ - 0.02)
  // Sill, proud of the wall.
  slab(windowGroup, trim, WX0 - 0.14, WX1 + 0.14, WY0 - 0.14, WY0 - 0.06, WZ - 0.16, WZ + 0.02)
  // Venetian slats across the top third, tilted open so the street shows.
  const slatMat = mat(0xd8d1bd, 0.86)
  for (let i = 0; i < 5; i += 1) {
    const y = WY1 - 0.1 - i * 0.105
    const slat = slab(windowGroup, slatMat, WX0 + 0.04, WX1 - 0.04, y - 0.014, y + 0.014, WZ - 0.16, WZ - 0.132)
    slat.rotation.x = -0.5
  }
  slab(windowGroup, slatMat, WX0 + 0.02, WX1 - 0.02, WY1 - 0.04, WY1, WZ - 0.17, WZ - 0.125)
  // Pull cord hanging on the right side of the blind.
  slab(windowGroup, slatMat, WX1 - 0.14, WX1 - 0.125, WY0 + 0.1, WY1 - 0.06, WZ - 0.145, WZ - 0.13)

  // Noticeboard with pinned sheets.
  const boardGroup = new THREE.Group()
  boardGroup.name = 'ps-board'
  group.add(boardGroup)
  const BX0 = -2.15
  const BX1 = -0.55
  const BY0 = 1.5
  const BY1 = 2.46
  slab(boardGroup, trim, BX0 - 0.06, BX1 + 0.06, BY0 - 0.06, BY1 + 0.06, Z1 - WALL - 0.04, Z1 - WALL + 0.01)
  slab(boardGroup, cork, BX0, BX1, BY0, BY1, Z1 - WALL - 0.05, Z1 - WALL - 0.035)
  const sheets: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-1.95, 1.72, 0.42, 0.5, -0.06],
    [-1.42, 2.02, 0.36, 0.3, 0.04],
    [-0.98, 1.72, 0.34, 0.46, 0.07],
    [-1.86, 2.16, 0.28, 0.2, 0.02],
  ]
  for (const [x, y, w, h, tilt] of sheets) {
    const sheet = slab(boardGroup, paper, x, x + w, y, y + h, Z1 - WALL - 0.064, Z1 - WALL - 0.056)
    sheet.rotation.z = tilt
  }
  // Pins and a couple of attached photos.
  for (const [x, y] of [
    [-1.76, 2.2],
    [-1.24, 2.3],
    [-0.82, 2.16],
    [-1.85, 1.88],
  ] as const) {
    slab(boardGroup, mat(0xb23a32, 0.5), x - 0.022, x + 0.022, y - 0.022, y + 0.022, Z1 - WALL - 0.085, Z1 - WALL - 0.06)
  }
  for (const [x, y, w, h] of [
    [-1.32, 1.66, 0.28, 0.22],
    [-0.74, 2.05, 0.2, 0.26],
  ] as const) {
    slab(boardGroup, mat(0x2e3238, 0.55), x, x + w, y, y + h, Z1 - WALL - 0.068, Z1 - WALL - 0.058)
    slab(boardGroup, mat(0x6f6a60, 0.7), x + 0.025, x + w - 0.025, y + 0.03, y + h - 0.03, Z1 - WALL - 0.072, Z1 - WALL - 0.066)
  }

  // Wall clock, stopped at ten past ten.
  const clockGroup = new THREE.Group()
  clockGroup.name = 'ps-clock'
  group.add(clockGroup)
  const clockX = 0.42
  const clockY = 2.58
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 28), beige)
  face.rotation.x = Math.PI / 2
  face.position.set(clockX, clockY, Z1 - WALL - 0.035)
  face.castShadow = true
  clockGroup.add(face)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.035, 10, 28), dark)
  rim.position.set(clockX, clockY, Z1 - WALL - 0.055)
  clockGroup.add(rim)
  const faceMat = new THREE.MeshBasicMaterial({ color: 0xe9e5d6, toneMapped: false })
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.235, 28), faceMat)
  dial.position.set(clockX, clockY, Z1 - WALL - 0.057)
  dial.rotation.y = Math.PI
  clockGroup.add(dial)
  // Hands: ten past ten.
  const handMat = mat(0x1e1c19, 0.6)
  const hourHand = slab(clockGroup, handMat, clockX - 0.018, clockX + 0.018, clockY - 0.02, clockY + 0.14, Z1 - WALL - 0.07, Z1 - WALL - 0.058)
  hourHand.rotation.z = -0.96
  const minuteHand = slab(clockGroup, handMat, clockX - 0.014, clockX + 0.014, clockY - 0.02, clockY + 0.2, Z1 - WALL - 0.073, Z1 - WALL - 0.06)
  minuteHand.rotation.z = 1.05
  const pinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 12), brass)
  pinMesh.rotation.x = Math.PI / 2
  pinMesh.position.set(clockX, clockY, Z1 - WALL - 0.07)
  clockGroup.add(pinMesh)

  // Station sign.
  const signPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 0.43),
    new THREE.MeshBasicMaterial({ map: signTexture(), toneMapped: false }),
  )
  signPlane.position.set(2.52, 2.8, Z1 - WALL - 0.03)
  signPlane.rotation.y = Math.PI
  group.add(signPlane)

  // --- Filing cabinets along the left wall ---

  const filesGroup = new THREE.Group()
  filesGroup.name = 'ps-files'
  group.add(filesGroup)
  const cabinetZ0 = 0.45
  const cabinetZ1 = 2.25
  const cabinetX0 = -5.16
  const cabinetX1 = -4.66
  for (let i = 0; i < 3; i += 1) {
    const z0 = cabinetZ0 + i * 0.6
    const z1 = z0 + 0.58
    slab(filesGroup, cabinetMat, cabinetX0, cabinetX1, 0, 1.38, z0, z1)
    for (let d = 0; d < 4; d += 1) {
      const y0 = 0.08 + d * 0.32
      slab(filesGroup, mat(0x5c6862, 0.7, 0.2), cabinetX1, cabinetX1 + 0.018, y0, y0 + 0.28, z0 + 0.04, z1 - 0.04)
      slab(filesGroup, brass, cabinetX1 + 0.018, cabinetX1 + 0.045, y0 + 0.15, y0 + 0.2, (z0 + z1) / 2 - 0.06, (z0 + z1) / 2 + 0.06)
      slab(filesGroup, beige, cabinetX1 + 0.018, cabinetX1 + 0.022, y0 + 0.07, y0 + 0.12, (z0 + z1) / 2 - 0.07, (z0 + z1) / 2 + 0.07)
    }
  }
  solids.push(aabb(cabinetX0, cabinetX1 + 0.05, 0, 1.4, cabinetZ0, cabinetZ1))
  // A couple of folders left on top.
  slab(filesGroup, paper, -5.02, -4.76, 1.38, 1.43, 0.75, 1.12).rotation.y = 0.1
  slab(filesGroup, mat(0x9a6a4a, 0.85), -5.0, -4.74, 1.38, 1.445, 0.8, 1.15).rotation.y = -0.06

  // --- Main desk and terminal ---

  const DESK_X0 = 0.15
  const DESK_X1 = 2.85
  const DESK_Z0 = 1.75
  const DESK_Z1 = 2.65
  const DESK_Y = 0.8
  slab(group, deskMat, DESK_X0, DESK_X1, 0.74, DESK_Y, DESK_Z0, DESK_Z1)
  slab(group, deskEdge, DESK_X0 - 0.03, DESK_X1 + 0.03, 0.8, 0.84, DESK_Z0 - 0.04, DESK_Z1 + 0.02)
  slab(group, deskMat, DESK_X0 + 0.03, DESK_X0 + 0.11, 0, 0.74, DESK_Z0 + 0.05, DESK_Z1 - 0.04)
  slab(group, deskMat, DESK_X1 - 0.11, DESK_X1 - 0.03, 0, 0.74, DESK_Z0 + 0.05, DESK_Z1 - 0.04)
  slab(group, deskMat, DESK_X0 + 0.03, DESK_X1 - 0.03, 0.22, 0.68, DESK_Z1 - 0.09, DESK_Z1 - 0.03)
  // Drawer pedestal under the right end, faces the camera.
  slab(group, deskMat, 2.18, 2.76, 0.06, 0.72, DESK_Z0 + 0.08, DESK_Z1 - 0.08)
  for (let d = 0; d < 3; d += 1) {
    const y0 = 0.11 + d * 0.2
    slab(group, deskEdge, 2.22, 2.72, y0, y0 + 0.16, DESK_Z0 + 0.055, DESK_Z0 + 0.085)
    slab(group, brass, 2.39, 2.55, y0 + 0.075, y0 + 0.1, DESK_Z0 + 0.035, DESK_Z0 + 0.06)
  }
  solids.push(aabb(DESK_X0 - 0.03, DESK_X1 + 0.03, 0, 0.9, DESK_Z0 - 0.04, DESK_Z1))

  // Terminal group: CRT, system unit, keyboard, screen.
  const terminalGroup = new THREE.Group()
  terminalGroup.name = 'ps-terminal'
  group.add(terminalGroup)
  const TX = 1.12
  const TZ = 2.18
  // Monitor base and body.
  slab(terminalGroup, beigeDark, TX - 0.25, TX + 0.25, DESK_Y, DESK_Y + 0.07, TZ - 0.17, TZ + 0.2)
  chamfered(terminalGroup, beige, 0.64, 0.5, 0.52, 0.02).position.set(TX, DESK_Y + 0.32, TZ + 0.08)
  // Front bezel, with the tube sunk into it.
  slab(terminalGroup, beigeDark, TX - 0.33, TX + 0.33, DESK_Y + 0.08, DESK_Y + 0.57, TZ - 0.185, TZ - 0.165)
  // Screen.
  let mugshot: HTMLImageElement | null = null
  new THREE.TextureLoader().load(asset('textures/victor-record.jpg'), (tex) => {
    const image = tex.image as HTMLImageElement | undefined
    if (image !== undefined) {
      mugshot = image
      drawScreen()
    }
  })
  let stageValue: TerminalStage = 0
  const drawScreen = (): void => {
    const ctx = screenCanvas.getContext('2d')
    if (ctx === null) {
      return
    }
    const W = screenCanvas.width
    const Hh = screenCanvas.height
    ctx.fillStyle = '#03140b'
    ctx.fillRect(0, 0, W, Hh)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    // Phosphor glow frame.
    ctx.strokeStyle = 'rgba(110, 240, 150, 0.4)'
    ctx.lineWidth = 4
    ctx.strokeRect(10, 10, W - 20, Hh - 20)
    ctx.fillStyle = '#8dff9e'
    ctx.shadowColor = '#4dff88'
    ctx.shadowBlur = 8
    if (stageValue === 2 && mugshot !== null) {
      // Green-phosphor record photo, cropped square and cropped to fit.
      ctx.globalAlpha = 0.9
      ctx.drawImage(mugshot, 0, 0, 1024, 1024, 120, 42, 400, 400)
      ctx.globalAlpha = 1
      ctx.fillStyle = 'rgba(3, 32, 14, 0.3)'
      ctx.fillRect(120, 42, 400, 400)
      ctx.fillStyle = '#03140b'
      ctx.fillRect(18, 428, W - 36, 42)
      ctx.fillStyle = '#8dff9e'
      ctx.font = '700 30px "Courier New", monospace'
      ctx.fillText('V. RAKOV   VICPOL 1993', 32, 460)
      ctx.font = '600 22px "Courier New", monospace'
      ctx.fillText('ASSAULT / ARMED ROBBERY', 112, 32)
    } else {
      ctx.font = '700 28px "Courier New", monospace'
      let lines: string[]
      if (stageValue === 0) {
        lines = ['VICPOL RECORDS', 'ST KILDA', '', '> SEARCH: CRYSTAL', 'NO PRIORS', 'NO LICENCE', 'NO INDEX MATCH', '', 'READY _']
      } else if (stageValue === 1) {
        lines = ['VICPOL RECORDS', 'ST KILDA', '', '> SEARCH: V. RAKOV', 'RECORD FOUND', 'PULLING FILE...', '', 'PLEASE WAIT _']
      } else if (stageValue === 3) {
        lines = ['VICPOL RECORDS', 'ST KILDA', '', '> CROSS-REF: V. RAKOV', 'ASSOCIATE: CRYSTAL', "PLACE: MAHONEY'S BAR", 'FITZROY ST', '', 'READY _']
      } else {
        lines = ['VICPOL RECORDS', 'ST KILDA', '', '> SEARCH: V. RAKOV', 'RECORD FOUND', 'PULLING FILE...', '', 'PLEASE WAIT _']
      }
      let y = 72
      for (const line of lines) {
        ctx.fillText(line, 38, y)
        y += 40
      }
    }
    // Scanlines.
    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)'
    for (let y = 0; y < Hh; y += 4) {
      ctx.fillRect(0, y, W, 2)
    }
    screenTex.needsUpdate = true
  }
  const screenCanvas = document.createElement('canvas')
  screenCanvas.width = 640
  screenCanvas.height = 480
  const screenTex = new THREE.CanvasTexture(screenCanvas)
  screenTex.colorSpace = THREE.SRGBColorSpace
  screenTex.anisotropy = 4
  drawScreen()
  const screenPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.345),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }),
  )
  screenPlane.position.set(TX, DESK_Y + 0.34, TZ - 0.188)
  screenPlane.rotation.y = Math.PI
  terminalGroup.add(screenPlane)
  // A faint green wash on the desk in front of the monitor.
  const screenGlow = new THREE.PointLight(0x66ff99, 1.6, 2.6, 2)
  screenGlow.position.set(TX, DESK_Y + 0.35, TZ - 0.5)
  group.add(screenGlow)

  // System unit to the right of the monitor.
  chamfered(terminalGroup, beige, 0.42, 0.44, 0.5, 0.015).position.set(1.9, DESK_Y + 0.22, TZ + 0.05)
  slab(terminalGroup, dark, 1.74, 2.06, DESK_Y + 0.3, DESK_Y + 0.33, TZ - 0.205, TZ - 0.198)
  slab(terminalGroup, dark, 1.8, 1.94, DESK_Y + 0.19, DESK_Y + 0.22, TZ - 0.205, TZ - 0.198)
  // Power LED.
  unlit(
    terminalGroup,
    new THREE.MeshBasicMaterial({ color: 0x6dff8f, toneMapped: false }),
    1.99,
    2.02,
    DESK_Y + 0.125,
    DESK_Y + 0.15,
    TZ - 0.207,
    TZ - 0.2,
  )

  // Keyboard.
  slab(terminalGroup, beige, 0.8, 1.46, DESK_Y, DESK_Y + 0.035, DESK_Z0 + 0.06, DESK_Z0 + 0.24)
  slab(terminalGroup, beigeDark, 0.84, 1.42, DESK_Y + 0.035, DESK_Y + 0.043, DESK_Z0 + 0.085, DESK_Z0 + 0.215)
  slab(terminalGroup, dark, 0.87, 1.39, DESK_Y + 0.043, DESK_Y + 0.05, DESK_Z0 + 0.105, DESK_Z0 + 0.125)
  slab(terminalGroup, dark, 0.87, 1.39, DESK_Y + 0.043, DESK_Y + 0.05, DESK_Z0 + 0.145, DESK_Z0 + 0.165)
  slab(terminalGroup, dark, 0.87, 1.39, DESK_Y + 0.043, DESK_Y + 0.05, DESK_Z0 + 0.185, DESK_Z0 + 0.2)

  // Desk lamp, left end.
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.035, 16), brass)
  lampBase.position.set(0.42, DESK_Y + 0.018, 2.36)
  lampBase.castShadow = true
  terminalGroup.add(lampBase)
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 10), brass)
  lampStem.position.set(0.42, DESK_Y + 0.22, 2.36)
  lampStem.castShadow = true
  terminalGroup.add(lampStem)
  slab(terminalGroup, lampGreen, 0.26, 0.58, DESK_Y + 0.4, DESK_Y + 0.52, 2.24, 2.44)
  // Paper stack and phone on the desk.
  slab(terminalGroup, paper, 0.23, 0.61, DESK_Y, DESK_Y + 0.02, 2.1, 2.3)
  slab(terminalGroup, paper, 0.25, 0.6, DESK_Y + 0.02, DESK_Y + 0.038, 2.12, 2.31).rotation.y = 0.08
  slab(terminalGroup, dark, 2.36, 2.66, DESK_Y, DESK_Y + 0.06, 2.02, 2.36)
  slab(terminalGroup, dark, 2.4, 2.62, DESK_Y + 0.06, DESK_Y + 0.1, 2.06, 2.16)
  slab(terminalGroup, dark, 2.39, 2.63, DESK_Y + 0.055, DESK_Y + 0.095, 2.2, 2.3)

  // Coffee mug. Separate group so it can be looked at.
  const mug = new THREE.Group()
  mug.name = 'ps-mug'
  group.add(mug)
  const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.16, 16), mat(0xdcd5c2, 0.62))
  mugBody.position.set(0.66, DESK_Y + 0.1, 1.92)
  mugBody.castShadow = true
  mug.add(mugBody)
  const mugCoffee = new THREE.Mesh(new THREE.CircleGeometry(0.062, 16), mat(0x2c1d12, 0.35))
  mugCoffee.position.set(0.66, DESK_Y + 0.182, 1.92)
  mugCoffee.rotation.x = -Math.PI / 2
  mug.add(mugCoffee)
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 14, Math.PI * 1.25), mat(0xdcd5c2, 0.62))
  mugHandle.position.set(0.745, DESK_Y + 0.1, 1.92)
  mugHandle.rotation.y = Math.PI / 2
  mugHandle.rotation.z = -0.4
  mug.add(mugHandle)

  // Spare chair left of the desk.
  const chair = new THREE.Group()
  chair.name = 'ps-chair'
  chair.position.set(-0.58, 0, 2.3)
  chair.rotation.y = 0.55
  group.add(chair)
  slab(chair, chairMat, -0.24, 0.24, 0.42, 0.49, -0.22, 0.22)
  slab(chair, chairMat, -0.24, 0.24, 0.49, 0.95, 0.17, 0.24)
  slab(chair, trim, -0.2, 0.2, 0, 0.42, -0.18, -0.14)
  slab(chair, trim, -0.2, 0.2, 0, 0.42, 0.14, 0.18)
  slab(chair, trim, -0.2, -0.16, 0, 0.42, -0.15, 0.16)
  slab(chair, trim, 0.16, 0.2, 0, 0.42, -0.15, 0.16)
  solids.push(aabb(-0.95, -0.21, 0, 0.95, 1.98, 2.62))

  // Desk chair, tucked behind the desk.
  const deskChair = new THREE.Group()
  deskChair.name = 'ps-desk-chair'
  deskChair.position.set(1.15, 0, 3.02)
  group.add(deskChair)
  slab(deskChair, chairMat, -0.25, 0.25, 0.43, 0.5, -0.24, 0.22)
  slab(deskChair, chairMat, -0.25, 0.25, 0.5, 1.06, 0.14, 0.22)
  slab(deskChair, trim, -0.03, 0.03, 0.08, 0.43, -0.03, 0.03)
  slab(deskChair, trim, -0.25, 0.25, 0.04, 0.1, -0.2, 0.16)
  for (const [lx, lz] of [
    [-0.22, -0.18],
    [0.22, -0.18],
    [-0.22, 0.14],
    [0.22, 0.14],
  ] as const) {
    slab(deskChair, trim, lx - 0.03, lx + 0.03, 0, 0.08, lz - 0.03, lz + 0.03)
  }
  solids.push(aabb(0.86, 1.44, 0, 1.06, 2.76, 3.28))

  // --- Printer cabinet, right of the desk ---

  slab(group, cabinetMat, 3.35, 4.98, 0, 0.72, 3.0, 3.62)
  slab(group, deskEdge, 3.31, 5.02, 0.72, 0.78, 2.96, 3.64)
  for (const dx of [3.72, 4.58]) {
    slab(group, mat(0x5c6862, 0.7, 0.2), dx - 0.36, dx + 0.36, 0.14, 0.62, 2.975, 3.0)
    slab(group, brass, dx - 0.06, dx + 0.06, 0.36, 0.42, 2.95, 2.978)
  }
  solids.push(aabb(3.31, 5.02, 0, 0.8, 2.96, 3.64))

  const printerGroup = new THREE.Group()
  printerGroup.name = 'ps-printer'
  group.add(printerGroup)
  chamfered(printerGroup, beige, 0.86, 0.28, 0.5, 0.02).position.set(4.0, 0.92, 3.28)
  slab(printerGroup, beigeDark, 3.64, 4.36, 1.02, 1.075, 3.03, 3.05)
  slab(printerGroup, dark, 3.75, 4.25, 0.98, 1.035, 3.02, 3.045)
  // Paper tractor feed standing up at the back.
  slab(printerGroup, paper, 3.78, 4.22, 1.06, 1.46, 3.47, 3.5)
  slab(printerGroup, paper, 3.76, 4.24, 0.8, 1.0, 3.03, 3.06).rotation.x = -0.65
  // Folders on the right of the cabinet.
  for (let i = 0; i < 4; i += 1) {
    slab(printerGroup, mat(i % 2 === 0 ? 0x9a6a4a : 0x6e7a5e, 0.9), 4.58, 4.92, 0.78 + i * 0.035, 0.81 + i * 0.035, 3.04, 3.4).rotation.y = -0.05 + i * 0.025
  }

  // The overnight printout: Crystal's 1993 complaint propped on the desk,
  // facing the camera, morning only.
  const complaintGroup = new THREE.Group()
  complaintGroup.name = 'ps-complaint'
  complaintGroup.visible = false
  complaintGroup.position.set(1.95, DESK_Y, 1.88)
  complaintGroup.rotation.x = 0.18
  group.add(complaintGroup)
  slab(complaintGroup, mat(0x8a6a44, 0.86), -0.23, 0.23, 0, 0.58, -0.01, 0.012)
  const complaintSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.533),
    new THREE.MeshBasicMaterial({ map: printoutTexture(), toneMapped: false }),
  )
  complaintSheet.rotation.y = Math.PI
  complaintSheet.position.set(0, 0.29, -0.012)
  complaintGroup.add(complaintSheet)

  // A waste bin under the right end of the desk.
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.36, 14), binMat)
  bin.position.set(3.04, 0.18, 2.55)
  bin.castShadow = true
  bin.receiveShadow = true
  group.add(bin)

  // --- Coat stand by the door ---

  const coatStand = new THREE.Group()
  coatStand.name = 'ps-coat-stand'
  coatStand.position.set(4.82, 0, 1.85)
  group.add(coatStand)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.75, 10), trim)
  pole.position.y = 0.875
  pole.castShadow = true
  coatStand.add(pole)
  const coatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 14), trim)
  coatBase.position.y = 0.025
  coatBase.castShadow = true
  coatStand.add(coatBase)
  slab(coatStand, copBlue, -0.19, 0.13, 0.95, 1.55, -0.07, 0.1).rotation.y = 0.3
  slab(coatStand, trim, -0.28, 0.28, 1.68, 1.73, -0.04, 0.04).rotation.y = 0.4
  slab(coatStand, trim, -0.04, 0.04, 1.68, 1.73, -0.28, 0.28).rotation.y = 0.4
  solids.push(aabb(4.54, 5.1, 0, 1.75, 1.57, 2.13))

  // --- Return station handle and props lookup ---

  const props = {
    terminal: terminalGroup,
    files: filesGroup,
    board: boardGroup,
    window: windowGroup,
    printer: printerGroup,
    clock: clockGroup,
    mug,
    complaint: complaintGroup,
  }

  return {
    group,
    solids,
    floors,
    spawn: new THREE.Vector3(0.55, 0, 1.26),
    spawnYaw: 0,
    props,
    setTerminalStage(stage: TerminalStage): void {
      stageValue = stage
      drawScreen()
    },
    setMorning(morning: boolean): void {
      windowMat.map = morning ? morningTex : nightTex
      windowMat.needsUpdate = true
      complaintGroup.visible = morning
    },
    update(elapsed: number): void {
      // The tube is not perfectly steady. A slow, shallow flicker.
      const pulse = 0.94 + Math.sin(elapsed * 17.0) * 0.035 + Math.sin(elapsed * 4.3) * 0.025
      screenGlow.intensity = 1.5 * pulse
    },
  }
}
